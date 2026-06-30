import type { Episode } from '../../types/iptv'
import { usePlayerStore } from '../../store/playerStore'
import { formatDuration } from '../../lib/format'

interface EpisodeRowProps {
  episode: Episode
}

export default function EpisodeRow({ episode }: EpisodeRowProps) {
  const { currentEpisode, setCurrentEpisode } = usePlayerStore()
  const isActive = currentEpisode?.id === episode.id

  return (
    <button
      onClick={() => setCurrentEpisode(episode)}
      className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-colors ${
        isActive ? 'bg-accent/20 border border-accent/50' : 'hover:bg-bg-elevated border border-transparent'
      }`}
    >
      <span className="text-xs text-muted shrink-0">E{episode.episode}</span>
      <span className={`flex-1 truncate text-sm ${isActive ? 'text-white font-medium' : 'text-white/80'}`}>
        {episode.title || `Episode ${episode.episode}`}
      </span>
      {episode.duration && <span className="text-xs text-muted shrink-0">{formatDuration(episode.duration)}</span>}
      {isActive && <span className="w-2 h-2 rounded-full bg-live shrink-0 animate-pulse" />}
    </button>
  )
}
