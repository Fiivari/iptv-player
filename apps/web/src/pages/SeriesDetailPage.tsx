import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import client from '../api/client'
import { usePlayerStore } from '../store/playerStore'
import VideoPlayer from '../components/player/VideoPlayer'
import LoadingSpinner from '../components/shared/LoadingSpinner'
import ErrorMessage from '../components/shared/ErrorMessage'
import SeasonAccordion from '../components/series/SeasonAccordion'
import type { Series, Episode } from '../types/iptv'

export default function SeriesDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [series, setSeries] = useState<Series | null>(null)
  const [episodes, setEpisodes] = useState<Episode[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { currentEpisode } = usePlayerStore()

  useEffect(() => {
    setLoading(true)
    setError(null)
    Promise.all([client.get<Series>(`/series/${id}`), client.get<Episode[]>(`/series/${id}/episodes`)])
      .then(([seriesRes, episodesRes]) => {
        setSeries(seriesRes.data)
        setEpisodes(episodesRes.data)
      })
      .catch(() => setError('Could not load this series.'))
      .finally(() => setLoading(false))
  }, [id])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <LoadingSpinner size={32} />
      </div>
    )
  }

  if (error || !series) {
    return (
      <div className="p-6">
        <ErrorMessage message={error ?? 'Series not found'} />
      </div>
    )
  }

  const isPlaying = currentEpisode != null && episodes.some((e) => e.id === currentEpisode.id)
  const streamUrl = isPlaying ? `/proxy/stream/episode/${currentEpisode!.id}` : null

  const episodesBySeason = new Map<number, Episode[]>()
  for (const ep of episodes) {
    const list = episodesBySeason.get(ep.season) ?? []
    list.push(ep)
    episodesBySeason.set(ep.season, list)
  }
  const seasons = [...episodesBySeason.keys()].sort((a, b) => a - b)

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      {isPlaying && (
        <div className="aspect-video w-full shrink-0">
          <VideoPlayer streamUrl={streamUrl} />
        </div>
      )}
      <div className="p-6 space-y-4">
        <div className="flex flex-col sm:flex-row gap-4">
          {series.cover_url && (
            <img
              src={series.cover_url}
              alt=""
              className="w-32 aspect-[2/3] object-cover rounded-lg shrink-0 self-center sm:self-start"
            />
          )}
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold text-white">{series.title}</h1>
            {series.rating && <p className="text-sm text-muted">★ {series.rating}</p>}
            {series.plot && <p className="text-white/80 text-sm leading-relaxed max-w-2xl">{series.plot}</p>}
          </div>
        </div>
        <div className="space-y-2">
          {seasons.map((season, idx) => (
            <SeasonAccordion
              key={season}
              season={season}
              episodes={episodesBySeason.get(season)!}
              defaultOpen={idx === 0}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
