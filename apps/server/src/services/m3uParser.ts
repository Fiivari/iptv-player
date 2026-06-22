import axios from 'axios'
import parser from 'iptv-playlist-parser'
import { getDb } from '../db/schema'

export async function fetchAndParseM3u(sourceId: number, m3uUrl: string): Promise<number> {
  const response = await axios.get<string>(m3uUrl, {
    responseType: 'text',
    timeout: 60_000,
    maxContentLength: 100 * 1024 * 1024, // 100 MB max
  })

  const playlist = parser.parse(response.data)
  const db = getDb()

  const deleteChannels = db.prepare('DELETE FROM channels WHERE source_id = ?')
  const insertChannel = db.prepare(`
    INSERT INTO channels (source_id, tvg_id, name, logo_url, group_title, stream_url, sort_order)
    VALUES (@source_id, @tvg_id, @name, @logo_url, @group_title, @stream_url, @sort_order)
  `)
  const updateSourceSync = db.prepare(
    'UPDATE sources SET last_synced = unixepoch() WHERE id = ?',
  )

  const insertMany = db.transaction((items: typeof playlist.items) => {
    deleteChannels.run(sourceId)
    items.forEach((item, idx) => {
      insertChannel.run({
        source_id: sourceId,
        tvg_id: item.tvg.id || null,
        name: item.name,
        logo_url: item.tvg.logo || null,
        group_title: item.group.title || null,
        stream_url: item.url,
        sort_order: idx,
      })
    })
    updateSourceSync.run(sourceId)
  })

  insertMany(playlist.items)
  return playlist.items.length
}
