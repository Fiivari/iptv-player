import { Router } from 'express'
import { getDb } from '../db/schema'
import { requireProfile } from '../middleware/identity'
import { fetchSeriesEpisodes } from '../services/xtreamClient'

const router = Router()

router.get('/series', requireProfile, (req, res) => {
  const { source, category, search, page = '1', limit = '60' } = req.query as Record<string, string>
  const db = getDb()

  let sql = `
    SELECT series.* FROM series
    JOIN sources ON sources.id = series.source_id
    WHERE sources.profile_id = ?`
  const params: (string | number)[] = [req.profileId as number]

  if (source) {
    sql += ' AND series.source_id = ?'
    params.push(Number(source))
  }
  if (category) {
    sql += ' AND series.category = ?'
    params.push(category)
  }
  if (search) {
    sql += ' AND series.title LIKE ?'
    params.push(`%${search}%`)
  }

  sql += ' ORDER BY series.title ASC'
  sql += ` LIMIT ${Number(limit)} OFFSET ${(Number(page) - 1) * Number(limit)}`

  res.json(db.prepare(sql).all(...params))
})

// Registered before /series/:id — see the same note in vod.ts.
router.get('/series/categories', requireProfile, (req, res) => {
  const categories = getDb()
    .prepare(
      `SELECT DISTINCT series.category FROM series
       JOIN sources ON sources.id = series.source_id
       WHERE sources.profile_id = ?
         AND series.category IS NOT NULL AND series.category != ''
       ORDER BY series.category ASC`,
    )
    .all(req.profileId) as { category: string }[]

  res.json(categories.map((r) => r.category))
})

router.get('/series/:id', requireProfile, (req, res) => {
  const series = getDb()
    .prepare(
      `SELECT series.* FROM series
       JOIN sources ON sources.id = series.source_id
       WHERE series.id = ? AND sources.profile_id = ?`,
    )
    .get(Number(req.params.id), req.profileId)

  if (!series) {
    res.status(404).json({ error: 'Not found' })
    return
  }

  res.json(series)
})

router.get('/series/:id/episodes', requireProfile, async (req, res) => {
  const id = Number(req.params.id)
  const db = getDb()

  const series = db
    .prepare(
      `SELECT series.* FROM series
       JOIN sources ON sources.id = series.source_id
       WHERE series.id = ? AND sources.profile_id = ?`,
    )
    .get(id, req.profileId) as { ext_id: string | null } | undefined

  if (!series) {
    res.status(404).json({ error: 'Not found' })
    return
  }

  let episodes = db.prepare('SELECT * FROM episodes WHERE series_id = ? ORDER BY season ASC, episode ASC').all(id)

  if (episodes.length === 0 && series.ext_id) {
    try {
      await fetchSeriesEpisodes(id)
      episodes = db.prepare('SELECT * FROM episodes WHERE series_id = ? ORDER BY season ASC, episode ASC').all(id)
    } catch (err) {
      console.error(`[series] lazy episode backfill failed for series ${id}:`, err)
    }
  }

  res.json(episodes)
})

export default router
