import { Router } from 'express'
import { getDb } from '../db/schema'
import { requireProfile } from '../middleware/identity'
import { fetchVodDetail } from '../services/xtreamClient'

const router = Router()

router.get('/vod', requireProfile, (req, res) => {
  const { source, category, search, page = '1', limit = '60' } = req.query as Record<string, string>
  const db = getDb()

  let sql = `
    SELECT vod.* FROM vod
    JOIN sources ON sources.id = vod.source_id
    WHERE sources.profile_id = ?`
  const params: (string | number)[] = [req.profileId as number]

  if (source) {
    sql += ' AND vod.source_id = ?'
    params.push(Number(source))
  }
  if (category) {
    sql += ' AND vod.category = ?'
    params.push(category)
  }
  if (search) {
    sql += ' AND vod.title LIKE ?'
    params.push(`%${search}%`)
  }

  sql += ' ORDER BY vod.title ASC'
  sql += ` LIMIT ${Number(limit)} OFFSET ${(Number(page) - 1) * Number(limit)}`

  res.json(db.prepare(sql).all(...params))
})

// Registered before /vod/:id — otherwise Express's :id param matcher would
// swallow the literal "categories" segment.
router.get('/vod/categories', requireProfile, (req, res) => {
  const categories = getDb()
    .prepare(
      `SELECT DISTINCT vod.category FROM vod
       JOIN sources ON sources.id = vod.source_id
       WHERE sources.profile_id = ?
         AND vod.category IS NOT NULL AND vod.category != ''
       ORDER BY vod.category ASC`,
    )
    .all(req.profileId) as { category: string }[]

  res.json(categories.map((r) => r.category))
})

router.get('/vod/:id', requireProfile, async (req, res) => {
  const id = Number(req.params.id)
  const db = getDb()

  let item = db
    .prepare(
      `SELECT vod.* FROM vod
       JOIN sources ON sources.id = vod.source_id
       WHERE vod.id = ? AND sources.profile_id = ?`,
    )
    .get(id, req.profileId) as { duration: number | null; ext_id: string | null } | undefined

  if (!item) {
    res.status(404).json({ error: 'Not found' })
    return
  }

  if (item.duration == null && item.ext_id) {
    try {
      await fetchVodDetail(id)
      item = db.prepare('SELECT * FROM vod WHERE id = ?').get(id) as typeof item
    } catch (err) {
      // Serve what we already have rather than fail the whole request.
      console.error(`[vod] lazy backfill failed for vod ${id}:`, err)
    }
  }

  res.json(item)
})

export default router
