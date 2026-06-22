import { Tv } from 'lucide-react'
import type { Channel } from '../../types/iptv'
import { usePlayerStore } from '../../store/playerStore'

interface ChannelCardProps {
  channel: Channel
}

export default function ChannelCard({ channel }: ChannelCardProps) {
  const { currentChannel, setCurrentChannel } = usePlayerStore()
  const isActive = currentChannel?.id === channel.id

  return (
    <button
      onClick={() => setCurrentChannel(channel)}
      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors ${
        isActive
          ? 'bg-accent/20 border border-accent/50'
          : 'hover:bg-bg-elevated border border-transparent'
      }`}
    >
      <div className="w-8 h-8 rounded bg-bg-elevated flex items-center justify-center shrink-0 overflow-hidden">
        {channel.logo_url ? (
          <img
            src={channel.logo_url}
            alt=""
            className="w-full h-full object-contain"
            loading="lazy"
            onError={(e) => {
              ;(e.currentTarget as HTMLImageElement).style.display = 'none'
            }}
          />
        ) : (
          <Tv size={14} className="text-muted" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p
          className={`text-sm truncate ${isActive ? 'text-white font-medium' : 'text-white/80'}`}
        >
          {channel.name}
        </p>
        {channel.group_title && (
          <p className="text-xs text-muted truncate">{channel.group_title}</p>
        )}
      </div>
      {isActive && (
        <span className="w-2 h-2 rounded-full bg-live shrink-0 animate-pulse" />
      )}
    </button>
  )
}
