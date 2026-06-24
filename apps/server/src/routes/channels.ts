import { Router } from 'express'
import { getDb } from '../db/schema'
import { requireProfile } from '../middleware/identity'

const router = Router()

router.get('/channels', requireProfile, (req, res) => {
  const { source, group, search, page = '1', limit = '200' } = req.query as Record<string, string>
  const db = getDb()

  let sql = `
    SELECT channels.* FROM channels
    JOIN sources ON sources.id = channels.source_id
    WHERE sources.profile_id = ?`
  const params: (string | number)[] = [req.profileId as number]

  if (source) {
    sql += ' AND channels.source_id = ?'
    params.push(Number(source))
  }
  if (group) {
    sql += ' AND channels.group_title = ?'
    params.push(group)
  }
  if (search) {
    sql += ' AND channels.name LIKE ?'
    params.push(`%${search}%`)
  }

  sql += ' ORDER BY channels.sort_order ASC'
  sql += ` LIMIT ${Number(limit)} OFFSET ${(Number(page) - 1) * Number(limit)}`

  res.json(db.prepare(sql).all(...params))
})

router.get('/groups', requireProfile, (req, res) => {
  const groups = getDb()
    .prepare(
      `SELECT DISTINCT channels.group_title FROM channels
       JOIN sources ON sources.id = channels.source_id
       WHERE sources.profile_id = ?
         AND channels.group_title IS NOT NULL AND channels.group_title != ''
       ORDER BY channels.group_title ASC`,
    )
    .all(req.profileId) as { group_title: string }[]

  res.json(groups.map((r) => r.group_title))
})

export default router
