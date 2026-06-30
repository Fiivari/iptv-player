import { Film } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { Vod } from '../../types/iptv'

interface MovieCardProps {
  vod: Vod
  // No-op in this phase (no FavoriteButton/progress bar exists yet) — wired
  // up in Phase 4 without needing to change this component's signature.
  favorited?: boolean
  progress?: number
}

export default function MovieCard({ vod }: MovieCardProps) {
  const navigate = useNavigate()

  return (
    <button
      onClick={() => navigate(`/movies/${vod.id}`)}
      className="w-full flex flex-col text-left rounded-lg overflow-hidden border border-transparent hover:border-accent/50 transition-colors"
    >
      <div className="w-full aspect-[2/3] rounded-lg bg-bg-elevated flex items-center justify-center overflow-hidden">
        {vod.cover_url ? (
          <img
            src={vod.cover_url}
            alt=""
            className="w-full h-full object-cover"
            loading="lazy"
            onError={(e) => {
              ;(e.currentTarget as HTMLImageElement).style.display = 'none'
            }}
          />
        ) : (
          <Film size={32} className="text-muted" />
        )}
      </div>
      <div className="pt-2">
        <p className="text-sm text-white/80 truncate">{vod.title}</p>
        <p className="text-xs text-muted truncate">
          {[vod.year, vod.rating ? `★ ${vod.rating}` : null].filter(Boolean).join(' · ')}
        </p>
      </div>
    </button>
  )
}
