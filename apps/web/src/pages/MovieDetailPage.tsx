import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Play } from 'lucide-react'
import client from '../api/client'
import { usePlayerStore } from '../store/playerStore'
import VideoPlayer from '../components/player/VideoPlayer'
import LoadingSpinner from '../components/shared/LoadingSpinner'
import ErrorMessage from '../components/shared/ErrorMessage'
import { formatDuration } from '../lib/format'
import type { Vod } from '../types/iptv'

export default function MovieDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [vod, setVod] = useState<Vod | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { currentVod, setCurrentVod } = usePlayerStore()

  useEffect(() => {
    setLoading(true)
    setError(null)
    client
      .get<Vod>(`/vod/${id}`)
      .then((res) => setVod(res.data))
      .catch(() => setError('Could not load this movie.'))
      .finally(() => setLoading(false))
  }, [id])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <LoadingSpinner size={32} />
      </div>
    )
  }

  if (error || !vod) {
    return (
      <div className="p-6">
        <ErrorMessage message={error ?? 'Movie not found'} />
      </div>
    )
  }

  const isPlaying = currentVod?.id === vod.id
  const streamUrl = isPlaying ? `/proxy/stream/vod/${vod.id}` : null

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      {isPlaying ? (
        <div className="aspect-video w-full shrink-0">
          <VideoPlayer streamUrl={streamUrl} />
        </div>
      ) : (
        <div className="relative aspect-video w-full shrink-0 bg-black flex items-center justify-center overflow-hidden">
          {vod.cover_url && (
            <img src={vod.cover_url} alt="" className="absolute inset-0 w-full h-full object-cover opacity-40" />
          )}
          <button
            onClick={() => setCurrentVod(vod)}
            className="z-10 flex items-center gap-2 bg-accent hover:bg-accent-hover text-white font-medium rounded-full px-6 py-3 transition-colors"
          >
            <Play size={20} />
            Play
          </button>
        </div>
      )}
      <div className="p-6 space-y-2">
        <h1 className="text-2xl font-semibold text-white">{vod.title}</h1>
        <div className="flex gap-3 text-sm text-muted">
          {vod.year && <span>{vod.year}</span>}
          {vod.rating && <span>★ {vod.rating}</span>}
          {vod.duration && <span>{formatDuration(vod.duration)}</span>}
        </div>
        {vod.plot && <p className="text-white/80 text-sm leading-relaxed max-w-2xl">{vod.plot}</p>}
      </div>
    </div>
  )
}
