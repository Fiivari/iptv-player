export interface Source {
  id: number
  name: string
  type: 'm3u' | 'xtream'
  m3u_url?: string
  xtream_host?: string
  xtream_user?: string
  epg_url?: string
  last_synced?: number
  created_at: number
}

export interface Channel {
  id: number
  source_id: number
  tvg_id?: string
  name: string
  logo_url?: string
  group_title?: string
  stream_url: string
  sort_order: number
}

export interface Vod {
  id: number
  source_id: number
  ext_id?: string
  title: string
  cover_url?: string
  category?: string
  stream_url: string
  rating?: string
  year?: number
  plot?: string
  duration?: number // seconds; null until Xtream lazy backfill, permanently absent for m3u-derived rows
}

export interface Series {
  id: number
  source_id: number
  ext_id?: string
  title: string
  cover_url?: string
  category?: string
  plot?: string
  rating?: string
}

export interface Episode {
  id: number
  series_id: number
  season: number
  episode: number
  title?: string
  stream_url: string
  duration?: number
}

export interface SyncStatus {
  source_id: number
  channel_count: number
  last_synced?: number
  syncing: boolean
}
