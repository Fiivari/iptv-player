import { Library } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { Series } from '../../types/iptv'

interface SeriesCardProps {
  series: Series
  // No-op in this phase — see MovieCard's note.
  favorited?: boolean
  progress?: number
}

export default function SeriesCard({ series }: SeriesCardProps) {
  const navigate = useNavigate()

  return (
    <button
      onClick={() => navigate(`/series/${series.id}`)}
      className="w-full flex flex-col text-left rounded-lg overflow-hidden border border-transparent hover:border-accent/50 transition-colors"
    >
      <div className="w-full aspect-[2/3] rounded-lg bg-bg-elevated flex items-center justify-center overflow-hidden">
        {series.cover_url ? (
          <img
            src={series.cover_url}
            alt=""
            className="w-full h-full object-cover"
            loading="lazy"
            onError={(e) => {
              ;(e.currentTarget as HTMLImageElement).style.display = 'none'
            }}
          />
        ) : (
          <Library size={32} className="text-muted" />
        )}
      </div>
      <div className="pt-2">
        <p className="text-sm text-white/80 truncate">{series.title}</p>
        {series.rating && <p className="text-xs text-muted truncate">★ {series.rating}</p>}
      </div>
    </button>
  )
}
