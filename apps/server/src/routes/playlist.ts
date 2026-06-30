import { Router } from 'express'
import { getDb } from '../db/schema'
import { fetchAndParseM3u } from '../services/m3uParser'
import { syncXtreamLive, syncXtreamVod, syncXtreamSeries } from '../services/xtreamClient'
import { requireProfile } from '../middleware/identity'
import { hashCredentials, resolveOrCreateProfile, attachSourceToProfile, issueDeviceToken } from '../services/identity'
import { encrypt, decrypt, redact } from '../services/crypto'

const router = Router()

router.get('/sources', requireProfile, (req, res) => {
  const sources = getDb()
    .prepare('SELECT * FROM sources WHERE profile_id = ? ORDER BY created_at DESC')
    .all(req.profileId)
  res.json(sources.map((s) => redact(s as Record<string, unknown>)))
})

router.post('/sources', (req, res) => {
  const { name, type, m3u_url, xtream_host, xtream_user, xtream_pass, epg_url } = req.body as {
    name: string
    type: 'm3u' | 'xtream'
    m3u_url?: string
    xtream_host?: string
    xtream_user?: string
    xtream_pass?: string
    epg_url?: string
  }

  if (!name || !type) {
    res.status(400).json({ error: 'name and type are required' })
    return
  }
  if (type === 'm3u' && !m3u_url) {
    res.status(400).json({ error: 'm3u_url is required for type m3u' })
    return
  }
  if (type === 'xtream' && (!xtream_host || !xtream_user || !xtream_pass)) {
    res.status(400).json({ error: 'xtream_host, xtream_user, xtream_pass are required for type xtream' })
    return
  }

  const credentialHash = hashCredentials({ m3u_url, xtream_host, xtream_user, xtream_pass })
  const sourceFields = {
    name,
    type,
    m3u_url_encrypted: m3u_url ? encrypt(m3u_url) : null,
    xtream_host: xtream_host ?? null,
    xtream_user: xtream_user ?? null,
    xtream_pass_encrypted: xtream_pass ? encrypt(xtream_pass) : null,
    epg_url: epg_url ?? null,
  }

  try {
    if (req.profileId) {
      // Device already holds a valid token — attach this new source to that profile
      // (or, if these exact credentials were already attached, return that existing one).
      const { sourceId, isNew } = attachSourceToProfile(req.profileId, credentialHash, sourceFields)
      const source = getDb().prepare('SELECT * FROM sources WHERE id = ?').get(sourceId)
      res.status(isNew ? 201 : 200).json({ ...redact(source as Record<string, unknown>), token: null })
      return
    }

    // No token presented — resolve to an existing profile via credential hash, or create one.
    const { sourceId, isNewProfile, profileId } = resolveOrCreateProfile(credentialHash, sourceFields)
    const token = issueDeviceToken(profileId)
    const source = getDb().prepare('SELECT * FROM sources WHERE id = ?').get(sourceId)
    res.status(isNewProfile ? 201 : 200).json({ ...redact(source as Record<string, unknown>), token })
  } catch (err) {
    const code = (err as { code?: string }).code
    if (code === 'SQLITE_CONSTRAINT_UNIQUE') {
      res.status(409).json({ error: 'These credentials are already attached to a different account' })
      return
    }
    throw err
  }
})

router.delete('/sources/:id', requireProfile, (req, res) => {
  getDb().prepare('DELETE FROM sources WHERE id = ? AND profile_id = ?').run(req.params.id, req.profileId)
  res.status(204).end()
})

router.post('/sources/:id/sync', requireProfile, async (req, res) => {
  const id = Number(req.params.id)
  const source = getDb()
    .prepare('SELECT * FROM sources WHERE id = ? AND profile_id = ?')
    .get(id, req.profileId) as
    | { m3u_url?: string; type: string; xtream_host?: string; xtream_user?: string; xtream_pass?: string }
    | undefined

  if (!source) {
    res.status(404).json({ error: 'Source not found' })
    return
  }

  try {
    if (source.type === 'm3u' && source.m3u_url) {
      const decryptedUrl = decrypt(source.m3u_url)
      const count = await fetchAndParseM3u(id, decryptedUrl)
      res.json({ synced: count })
    } else if (source.type === 'xtream' && source.xtream_host && source.xtream_user && source.xtream_pass) {
      const creds = { host: source.xtream_host, user: source.xtream_user, pass: decrypt(source.xtream_pass) }
      // allSettled, not all — each sync is independently transactional, so a
      // panel that e.g. doesn't support get_series shouldn't discard the two
      // syncs that already succeeded and committed.
      const [liveResult, vodResult, seriesResult] = await Promise.allSettled([
        syncXtreamLive(id, creds),
        syncXtreamVod(id, creds),
        syncXtreamSeries(id, creds),
      ])

      const channels = liveResult.status === 'fulfilled' ? liveResult.value : 0
      const vod = vodResult.status === 'fulfilled' ? vodResult.value : 0
      const series = seriesResult.status === 'fulfilled' ? seriesResult.value : 0
      const errors = [
        liveResult.status === 'rejected' ? `live: ${liveResult.reason}` : null,
        vodResult.status === 'rejected' ? `vod: ${vodResult.reason}` : null,
        seriesResult.status === 'rejected' ? `series: ${seriesResult.reason}` : null,
      ].filter((e): e is string => e !== null)

      getDb().prepare('UPDATE sources SET last_synced = unixepoch() WHERE id = ?').run(id)
      res.json({ synced: channels + vod + series, channels, vod, series, ...(errors.length ? { errors } : {}) })
    } else {
      res.status(400).json({ error: 'Unsupported source type for sync' })
    }
  } catch (err) {
    console.error(`[sync] source ${id} failed:`, err)
    // Source may have been deleted while sync was in flight — that's OK
    const code = (err as { code?: string }).code
    if (code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
      res.status(409).json({ error: 'Source was deleted before sync completed' })
    } else {
      res.status(502).json({ error: 'Failed to fetch or parse playlist' })
    }
  }
})

router.get('/sources/:id/status', requireProfile, (req, res) => {
  const db = getDb()
  const source = db
    .prepare('SELECT * FROM sources WHERE id = ? AND profile_id = ?')
    .get(req.params.id, req.profileId) as { last_synced?: number } | undefined

  if (!source) {
    res.status(404).json({ error: 'Not found' })
    return
  }

  const { count } = db
    .prepare('SELECT COUNT(*) as count FROM channels WHERE source_id = ?')
    .get(req.params.id) as { count: number }

  res.json({ ...redact(source as Record<string, unknown>), channel_count: count })
})

export default router
