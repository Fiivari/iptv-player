import { Router } from 'express'
import { getDb } from '../db/schema'

const router = Router()

router.get('/channels', (req, res) => {
  const { source, group, search, page = '1', limit = '200' } = req.query as Record<string, string>
  const db = getDb()

  let sql = 'SELECT * FROM channels WHERE 1=1'
  const params: (string | number)[] = []

  if (source) {
    sql += ' AND source_id = ?'
    params.push(Number(source))
  }
  if (group) {
    sql += ' AND group_title = ?'
    params.push(group)
  }
  if (search) {
    sql += ' AND name LIKE ?'
    params.push(`%${search}%`)
  }

  sql += ' ORDER BY sort_order ASC'
  sql += ` LIMIT ${Number(limit)} OFFSET ${(Number(page) - 1) * Number(limit)}`

  res.json(db.prepare(sql).all(...params))
})

router.get('/groups', (_req, res) => {
  const groups = getDb()
    .prepare(
      `SELECT DISTINCT group_title FROM channels
       WHERE group_title IS NOT NULL AND group_title != ''
       ORDER BY group_title ASC`,
    )
    .all() as { group_title: string }[]

  res.json(groups.map((r) => r.group_title))
})

export default router
