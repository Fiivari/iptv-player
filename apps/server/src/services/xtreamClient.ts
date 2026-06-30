import axios from 'axios'
import { getDb } from '../db/schema'
import { decrypt } from './crypto'

export interface XtreamCreds {
  host: string
  user: string
  pass: string
}

interface XtreamCategory {
  category_id: string | number
  category_name: string
}

interface LiveStreamItem {
  stream_id: string | number
  name: string
  stream_icon?: string
  category_id?: string | number
  epg_channel_id?: string
}

interface VodStreamItem {
  stream_id: string | number
  name: string
  stream_icon?: string
  category_id?: string | number
  container_extension?: string
  rating?: string | number
}

interface VodInfoResponse {
  info?: {
    plot?: string
    description?: string
    duration_secs?: string | number
    duration?: string
    release_date?: string
  }
}

interface SeriesItem {
  series_id: string | number
  name: string
  cover?: string
  category_id?: string | number
  plot?: string
  rating?: string | number
}

interface SeriesEpisodeItem {
  id: string | number
  episode_num?: string | number
  title?: string
  container_extension?: string
  duration_secs?: string | number
  info?: {
    duration_secs?: string | number
    duration?: string
  }
}

interface SeriesInfoResponse {
  episodes?: Record<string, SeriesEpisodeItem[]>
}

interface SourceCredsRow {
  type: string
  xtream_host: string | null
  xtream_user: string | null
  xtream_pass: string | null
}

function trimHost(host: string): string {
  return host.replace(/\/+$/, '')
}

function pathSegment(value: string | number): string {
  return encodeURIComponent(String(value))
}

function apiUrl(creds: XtreamCreds, action: string, extra: Record<string, string> = {}): string {
  const params = new URLSearchParams({ username: creds.user, password: creds.pass, action, ...extra })
  return `${trimHost(creds.host)}/player_api.php?${params.toString()}`
}

async function fetchJson<T>(url: string): Promise<T> {
  // Each sync function makes up to two sequential calls through here
  // (categories, then streams) — comfortably under the frontend's 150s
  // sync-call timeout even at this per-call worst case.
  const { data } = await axios.get<T>(url, { timeout: 45_000 })
  return data
}

async function fetchCategoryMap(creds: XtreamCreds, action: string): Promise<Map<string, string>> {
  try {
    const cats = await fetchJson<XtreamCategory[]>(apiUrl(creds, action))
    return new Map((Array.isArray(cats) ? cats : []).map((c) => [String(c.category_id), c.category_name]))
  } catch (err) {
    console.warn(`[xtreamClient] failed to fetch categories for ${action}:`, err)
    return new Map()
  }
}

// Prefers a seconds count; falls back to parsing an "HH:MM:SS" string. Returns
// null (not 0) when nothing usable is present, so callers don't store a false 0.
function parseDurationSecs(secs: unknown, hms: unknown): number | null {
  const n = Number(secs)
  if (Number.isFinite(n) && n > 0) return n
  if (typeof hms === 'string') {
    const parts = hms.split(':').map(Number)
    if (parts.length === 3 && parts.every((p) => Number.isFinite(p))) {
      const [h, m, s] = parts
      const total = h * 3600 + m * 60 + s
      return total > 0 ? total : null
    }
  }
  return null
}

function liveStreamUrl(creds: XtreamCreds, streamId: string | number): string {
  // .m3u8, not .ts — Xtream panels serve the same live stream_id as either a
  // raw/legacy MPEG-TS feed (.ts, for set-top-box-style players) or an actual
  // HLS manifest (.m3u8). The player here is hls.js-based, which only knows
  // how to parse an HLS manifest, not a continuous raw transport stream.
  return `${trimHost(creds.host)}/live/${pathSegment(creds.user)}/${pathSegment(creds.pass)}/${pathSegment(streamId)}.m3u8`
}

function vodStreamUrl(creds: XtreamCreds, streamId: string | number, ext: string): string {
  return `${trimHost(creds.host)}/movie/${pathSegment(creds.user)}/${pathSegment(creds.pass)}/${pathSegment(streamId)}.${ext}`
}

function episodeStreamUrl(creds: XtreamCreds, episodeId: string | number, ext: string): string {
  return `${trimHost(creds.host)}/series/${pathSegment(creds.user)}/${pathSegment(creds.pass)}/${pathSegment(episodeId)}.${ext}`
}

// ---------------- Bulk syncs ----------------
// None of these touch sources.last_synced — the caller (playlist.ts) sets that
// once, centrally, after all three content types have synced.

export async function syncXtreamLive(sourceId: number, creds: XtreamCreds): Promise<number> {
  const categoryMap = await fetchCategoryMap(creds, 'get_live_categories')
  const streams = await fetchJson<LiveStreamItem[]>(apiUrl(creds, 'get_live_streams'))
  const items = Array.isArray(streams) ? streams : []

  const db = getDb()
  const deleteChannels = db.prepare('DELETE FROM channels WHERE source_id = ?')
  const insertChannel = db.prepare(`
    INSERT INTO channels (source_id, tvg_id, name, logo_url, group_title, stream_url, sort_order)
    VALUES (@source_id, @tvg_id, @name, @logo_url, @group_title, @stream_url, @sort_order)
  `)

  const syncTxn = db.transaction((rows: LiveStreamItem[]) => {
    deleteChannels.run(sourceId)
    let count = 0
    let sortOrder = 0
    for (const item of rows) {
      try {
        if (!item.stream_id || !item.name) continue
        insertChannel.run({
          source_id: sourceId,
          tvg_id: item.epg_channel_id || null,
          name: item.name,
          logo_url: item.stream_icon || null,
          group_title: categoryMap.get(String(item.category_id)) || null,
          stream_url: liveStreamUrl(creds, item.stream_id),
          sort_order: sortOrder++,
        })
        count++
      } catch (err) {
        console.warn('[xtreamClient] skipped malformed live stream item', err)
      }
    }
    return count
  })

  return syncTxn(items)
}

export async function syncXtreamVod(sourceId: number, creds: XtreamCreds): Promise<number> {
  const categoryMap = await fetchCategoryMap(creds, 'get_vod_categories')
  const streams = await fetchJson<VodStreamItem[]>(apiUrl(creds, 'get_vod_streams'))
  const items = Array.isArray(streams) ? streams : []

  const db = getDb()
  db.exec('CREATE TEMP TABLE IF NOT EXISTS temp_vod_sync_ids (ext_id TEXT PRIMARY KEY)')

  // year/plot/duration are deliberately excluded from DO UPDATE SET below —
  // get_vod_streams never supplies them (only the lazy get_vod_info backfill
  // does), so overwriting on every re-sync would null out a backfilled value.
  const upsertVod = db.prepare(`
    INSERT INTO vod (source_id, ext_id, title, cover_url, category, stream_url, rating)
    VALUES (@source_id, @ext_id, @title, @cover_url, @category, @stream_url, @rating)
    ON CONFLICT(source_id, ext_id) DO UPDATE SET
      title = excluded.title,
      cover_url = excluded.cover_url,
      category = excluded.category,
      stream_url = excluded.stream_url,
      rating = excluded.rating
  `)
  const clearSeen = db.prepare('DELETE FROM temp_vod_sync_ids')
  const markSeen = db.prepare('INSERT OR IGNORE INTO temp_vod_sync_ids (ext_id) VALUES (?)')
  const prune = db.prepare(
    'DELETE FROM vod WHERE source_id = ? AND ext_id NOT IN (SELECT ext_id FROM temp_vod_sync_ids)',
  )

  const syncTxn = db.transaction((rows: VodStreamItem[]) => {
    clearSeen.run()
    let count = 0
    for (const item of rows) {
      try {
        if (!item.stream_id || !item.name) continue
        const extId = String(item.stream_id)
        upsertVod.run({
          source_id: sourceId,
          ext_id: extId,
          title: item.name,
          cover_url: item.stream_icon || null,
          category: categoryMap.get(String(item.category_id)) || null,
          stream_url: vodStreamUrl(creds, item.stream_id, item.container_extension || 'mp4'),
          rating: item.rating != null ? String(item.rating) : null,
        })
        markSeen.run(extId)
        count++
      } catch (err) {
        console.warn('[xtreamClient] skipped malformed vod item', err)
      }
    }
    prune.run(sourceId)
    return count
  })

  return syncTxn(items)
}

export async function syncXtreamSeries(sourceId: number, creds: XtreamCreds): Promise<number> {
  const categoryMap = await fetchCategoryMap(creds, 'get_series_categories')
  const seriesList = await fetchJson<SeriesItem[]>(apiUrl(creds, 'get_series'))
  const items = Array.isArray(seriesList) ? seriesList : []

  const db = getDb()
  db.exec('CREATE TEMP TABLE IF NOT EXISTS temp_series_sync_ids (ext_id TEXT PRIMARY KEY)')

  // Unlike vod, get_series already returns plot/rating at full fidelity in the
  // bulk call, so nothing needs excluding from DO UPDATE SET here.
  const upsertSeries = db.prepare(`
    INSERT INTO series (source_id, ext_id, title, cover_url, category, plot, rating)
    VALUES (@source_id, @ext_id, @title, @cover_url, @category, @plot, @rating)
    ON CONFLICT(source_id, ext_id) DO UPDATE SET
      title = excluded.title,
      cover_url = excluded.cover_url,
      category = excluded.category,
      plot = excluded.plot,
      rating = excluded.rating
  `)
  const clearSeen = db.prepare('DELETE FROM temp_series_sync_ids')
  const markSeen = db.prepare('INSERT OR IGNORE INTO temp_series_sync_ids (ext_id) VALUES (?)')
  const prune = db.prepare(
    'DELETE FROM series WHERE source_id = ? AND ext_id NOT IN (SELECT ext_id FROM temp_series_sync_ids)',
  )

  const syncTxn = db.transaction((rows: SeriesItem[]) => {
    clearSeen.run()
    let count = 0
    for (const item of rows) {
      try {
        if (!item.series_id || !item.name) continue
        const extId = String(item.series_id)
        upsertSeries.run({
          source_id: sourceId,
          ext_id: extId,
          title: item.name,
          cover_url: item.cover || null,
          category: categoryMap.get(String(item.category_id)) || null,
          plot: item.plot || null,
          rating: item.rating != null ? String(item.rating) : null,
        })
        markSeen.run(extId)
        count++
      } catch (err) {
        console.warn('[xtreamClient] skipped malformed series item', err)
      }
    }
    // Cascades to episodes via episodes.series_id's ON DELETE CASCADE.
    prune.run(sourceId)
    return count
  })

  return syncTxn(items)
}

// ---------------- Lazy backfill ----------------
// Ownership is the caller route's job (it already looked the row up scoped to
// req.profileId before calling these) — these just resolve creds from the row
// itself and no-op if it isn't an Xtream-backed row with something to fetch.

export async function fetchVodDetail(vodId: number): Promise<void> {
  const db = getDb()
  const row = db
    .prepare(
      `SELECT vod.ext_id, sources.type, sources.xtream_host, sources.xtream_user, sources.xtream_pass
       FROM vod JOIN sources ON sources.id = vod.source_id
       WHERE vod.id = ?`,
    )
    .get(vodId) as ({ ext_id: string | null } & SourceCredsRow) | undefined

  if (!row || row.type !== 'xtream' || !row.ext_id || !row.xtream_host || !row.xtream_user || !row.xtream_pass) {
    return
  }

  try {
    const creds: XtreamCreds = { host: row.xtream_host, user: row.xtream_user, pass: decrypt(row.xtream_pass) }
    const detail = await fetchJson<VodInfoResponse>(apiUrl(creds, 'get_vod_info', { vod_id: row.ext_id }))
    const info = detail.info ?? {}
    const plot = info.plot || info.description || null
    const duration = parseDurationSecs(info.duration_secs, info.duration)
    const year = info.release_date ? Number(String(info.release_date).slice(0, 4)) || null : null

    db.prepare('UPDATE vod SET duration = ?, plot = ?, year = ? WHERE id = ?').run(duration, plot, year, vodId)
  } catch (err) {
    console.error(`[xtreamClient] vod detail backfill failed for vod ${vodId}:`, err)
  }
}

export async function fetchSeriesEpisodes(seriesId: number): Promise<void> {
  const db = getDb()
  const row = db
    .prepare(
      `SELECT series.ext_id, sources.type, sources.xtream_host, sources.xtream_user, sources.xtream_pass
       FROM series JOIN sources ON sources.id = series.source_id
       WHERE series.id = ?`,
    )
    .get(seriesId) as ({ ext_id: string | null } & SourceCredsRow) | undefined

  if (!row || row.type !== 'xtream' || !row.ext_id || !row.xtream_host || !row.xtream_user || !row.xtream_pass) {
    return
  }

  try {
    const creds: XtreamCreds = { host: row.xtream_host, user: row.xtream_user, pass: decrypt(row.xtream_pass) }
    const detail = await fetchJson<SeriesInfoResponse>(apiUrl(creds, 'get_series_info', { series_id: row.ext_id }))
    const episodesBySeason = detail.episodes ?? {}

    // Scratch table reused across calls (for whichever series is being synced
    // right now) — safe because clear→populate→prune all happen inside one
    // uninterrupted synchronous transaction below, with no await in between.
    db.exec(
      'CREATE TEMP TABLE IF NOT EXISTS temp_episode_sync_keys (season INTEGER, episode INTEGER, PRIMARY KEY (season, episode))',
    )
    const clearKeys = db.prepare('DELETE FROM temp_episode_sync_keys')
    const markSeen = db.prepare('INSERT OR IGNORE INTO temp_episode_sync_keys (season, episode) VALUES (?, ?)')
    const upsertEpisode = db.prepare(`
      INSERT INTO episodes (series_id, season, episode, title, stream_url, duration)
      VALUES (@series_id, @season, @episode, @title, @stream_url, @duration)
      ON CONFLICT(series_id, season, episode) DO UPDATE SET
        title = excluded.title,
        stream_url = excluded.stream_url,
        duration = excluded.duration
    `)
    const prune = db.prepare(`
      DELETE FROM episodes WHERE series_id = ?
      AND (season, episode) NOT IN (SELECT season, episode FROM temp_episode_sync_keys)
    `)

    const syncTxn = db.transaction(() => {
      clearKeys.run()
      for (const [seasonKey, episodeList] of Object.entries(episodesBySeason)) {
        const season = Number(seasonKey)
        if (!Number.isFinite(season) || !Array.isArray(episodeList)) continue
        for (const ep of episodeList) {
          try {
            const episodeNum = Number(ep.episode_num)
            if (!ep.id || !Number.isFinite(episodeNum)) continue
            const duration = parseDurationSecs(ep.info?.duration_secs ?? ep.duration_secs, ep.info?.duration)
            upsertEpisode.run({
              series_id: seriesId,
              season,
              episode: episodeNum,
              title: ep.title || null,
              stream_url: episodeStreamUrl(creds, ep.id, ep.container_extension || 'mp4'),
              duration,
            })
            markSeen.run(season, episodeNum)
          } catch (err) {
            console.warn('[xtreamClient] skipped malformed episode item', err)
          }
        }
      }
      prune.run(seriesId)
    })

    syncTxn()
  } catch (err) {
    console.error(`[xtreamClient] episode backfill failed for series ${seriesId}:`, err)
  }
}
