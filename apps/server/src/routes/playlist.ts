import { Router } from 'express'
import { getDb } from '../db/schema'
import { fetchAndParseM3u } from '../services/m3uParser'

const router = Router()

router.get('/sources', (_req, res) => {
  const sources = getDb().prepare('SELECT * FROM sources ORDER BY created_at DESC').all()
  res.json(sources)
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

  const result = getDb()
    .prepare(
      `INSERT INTO sources (name, type, m3u_url, xtream_host, xtream_user, xtream_pass, epg_url)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(name, type, m3u_url ?? null, xtream_host ?? null, xtream_user ?? null, xtream_pass ?? null, epg_url ?? null)

  const source = getDb()
    .prepare('SELECT * FROM sources WHERE id = ?')
    .get(result.lastInsertRowid)

  res.status(201).json(source)
})

router.delete('/sources/:id', (req, res) => {
  getDb().prepare('DELETE FROM sources WHERE id = ?').run(req.params.id)
  res.status(204).end()
})

router.post('/sources/:id/sync', async (req, res) => {
  const id = Number(req.params.id)
  const source = getDb().prepare('SELECT * FROM sources WHERE id = ?').get(id) as
    | { m3u_url?: string; type: string }
    | undefined

  if (!source) {
    res.status(404).json({ error: 'Source not found' })
    return
  }

  try {
    if (source.type === 'm3u' && source.m3u_url) {
      const count = await fetchAndParseM3u(id, source.m3u_url)
      res.json({ synced: count })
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

router.get('/sources/:id/status', (req, res) => {
  const db = getDb()
  const source = db.prepare('SELECT * FROM sources WHERE id = ?').get(req.params.id) as
    | { last_synced?: number }
    | undefined

  if (!source) {
    res.status(404).json({ error: 'Not found' })
    return
  }

  const { count } = db
    .prepare('SELECT COUNT(*) as count FROM channels WHERE source_id = ?')
    .get(req.params.id) as { count: number }

  res.json({ ...source, channel_count: count })
})

export default router
