import axios from 'axios'
import parser from 'iptv-playlist-parser'
import { getDb } from '../db/schema'

// Anchored to literal "S"+digits+"E"+digits — deliberately NOT matching a bare
// "NxM" pattern (e.g. "1x05") too: real-world testing against a large
// channels-only playlist (iptv-org's aggregate M3U) showed that fallback
// matching ordinary channel names like "2x2" (a real channel brand) and
// resolution-adjacent digit pairs, silently disappearing those channels from
// the live list. SxxEyy is a far rarer, near-unambiguous naming convention.
const SXE_REGEX = /\bS(\d{1,2})[\s.-]?E(\d{1,3})\b/i

// Requires an explicit "VOD"/"on demand" marker, NOT bare "movie"/"film"/
// "series"/"shows": the same real-world test showed that genre tags like
// "Movies" or "Series" are pervasively used on ordinary 24/7 *linear* channels
// (AMC, AXN, CSI, Baywatch, etc. are all tagged "Movies"/"Series" by genre,
// not because the entry is an on-demand file) — matching those bare keywords
// reclassified ~100 legitimate live channels as phantom vod/series entries
// and made them vanish from the channel list. "VOD"/"on demand" is a much
// rarer, much less ambiguous signal that a provider is actually using to mean
// on-demand content.
const VOD_GROUP_REGEX = /\bvod\b|on[\s-]?demand/i

interface ClassifiableEntry {
  name: string
  group?: { title?: string }
}

type ClassifiedEntry =
  | { kind: 'channel' }
  | { kind: 'vod' }
  | { kind: 'series'; seriesTitle: string; season: number; episode: number }

// Best-effort heuristic — M3U has no native live/VOD/series distinction.
// Order matters: an SxxEyy match in the name is the strongest, least ambiguous
// signal, so it's checked before any group-title keyword match. There is
// deliberately no "series" group-title fallback bucket (unlike vod) — without
// an SxxEyy match there's no way to assign a season/episode number, and a
// bare "Series" genre tag is exactly the false-positive case described above.
export function classifyEntry(item: ClassifiableEntry): ClassifiedEntry {
  const name = item.name || ''
  const group = item.group?.title || ''

  const sxe = name.match(SXE_REGEX)
  if (sxe && sxe.index !== undefined) {
    const season = Number(sxe[1])
    const episode = Number(sxe[2])
    const seriesTitle = name.slice(0, sxe.index).trim().replace(/[\s\-_.:|]+$/, '') || name.trim()
    return { kind: 'series', seriesTitle, season, episode }
  }
  if (VOD_GROUP_REGEX.test(group)) return { kind: 'vod' }
  return { kind: 'channel' }
}

export async function fetchAndParseM3u(sourceId: number, m3uUrl: string): Promise<number> {
  const response = await axios.get<string>(m3uUrl, {
    responseType: 'text',
    // A full real-provider catalog can be a large, slow-to-generate file —
    // comfortably under the frontend's 150s sync-call timeout (SetupPage.tsx/
    // SettingsPage.tsx), which exists specifically so this has room to work.
    timeout: 120_000,
    maxContentLength: 100 * 1024 * 1024, // 100 MB max
  })

  const playlist = parser.parse(response.data)
  const db = getDb()

  const deleteChannels = db.prepare('DELETE FROM channels WHERE source_id = ?')
  const deleteVod = db.prepare('DELETE FROM vod WHERE source_id = ?')
  const insertChannel = db.prepare(`
    INSERT INTO channels (source_id, tvg_id, name, logo_url, group_title, stream_url, sort_order)
    VALUES (@source_id, @tvg_id, @name, @logo_url, @group_title, @stream_url, @sort_order)
  `)
  const insertVod = db.prepare(`
    INSERT INTO vod (source_id, title, cover_url, category, stream_url)
    VALUES (@source_id, @title, @cover_url, @category, @stream_url)
  `)
  const findSeries = db.prepare('SELECT id FROM series WHERE source_id = ? AND title = ?')
  const insertSeries = db.prepare('INSERT INTO series (source_id, title, cover_url, category) VALUES (?, ?, ?, ?)')
  // M3U never carries duration data, so it's excluded from both columns and
  // the conflict update — never overwritten, never set.
  const upsertEpisode = db.prepare(`
    INSERT INTO episodes (series_id, season, episode, title, stream_url)
    VALUES (@series_id, @season, @episode, @title, @stream_url)
    ON CONFLICT(series_id, season, episode) DO UPDATE SET
      title = excluded.title,
      stream_url = excluded.stream_url
  `)
  const updateSourceSync = db.prepare('UPDATE sources SET last_synced = unixepoch() WHERE id = ?')

  // Scoped to this single sync call — avoids a SELECT per episode for series
  // that recur many times within the same playlist.
  const seriesIdCache = new Map<string, number>()

  function resolveSeriesId(title: string, coverUrl: string | null, category: string | null): number {
    const cached = seriesIdCache.get(title)
    if (cached !== undefined) return cached
    const existing = findSeries.get(sourceId, title) as { id: number } | undefined
    const id = existing ? existing.id : Number(insertSeries.run(sourceId, title, coverUrl, category).lastInsertRowid)
    seriesIdCache.set(title, id)
    return id
  }

  const insertMany = db.transaction((items: typeof playlist.items) => {
    // channels/vod are wholesale-replaced for this source; series persist
    // across syncs (found-or-created by title) so repeated syncs accumulate
    // episodes onto the same derived series instead of duplicating headers.
    // Clearing both *before* reclassifying means an entry whose group-title
    // classification flips between syncs never leaves a stale row behind in
    // the other table.
    deleteChannels.run(sourceId)
    deleteVod.run(sourceId)

    // A running counter, not the raw playlist index — once vod/series entries
    // are skipped from this branch, the raw index would leave gaps in sort_order.
    let channelSortOrder = 0

    items.forEach((item) => {
      const classified = classifyEntry(item)
      try {
        if (classified.kind === 'vod') {
          insertVod.run({
            source_id: sourceId,
            title: item.name,
            cover_url: item.tvg.logo || null,
            category: item.group.title || null,
            stream_url: item.url,
          })
        } else if (classified.kind === 'series') {
          const seriesId = resolveSeriesId(classified.seriesTitle, item.tvg.logo || null, item.group.title || null)
          upsertEpisode.run({
            series_id: seriesId,
            season: classified.season,
            episode: classified.episode,
            title: item.name,
            stream_url: item.url,
          })
        } else {
          insertChannel.run({
            source_id: sourceId,
            tvg_id: item.tvg.id || null,
            name: item.name,
            logo_url: item.tvg.logo || null,
            group_title: item.group.title || null,
            stream_url: item.url,
            sort_order: channelSortOrder++,
          })
        }
      } catch (err) {
        console.warn(`[m3uParser] skipped malformed entry "${item.name}":`, err)
      }
    })
    updateSourceSync.run(sourceId)
  })

  insertMany(playlist.items)
  return playlist.items.length
}
