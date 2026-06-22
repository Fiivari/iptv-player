import { useRef } from 'react'
import { useHls } from '../../hooks/useHls'
import { usePlayerStore } from '../../store/playerStore'
import { Tv, AlertTriangle, Loader2 } from 'lucide-react'

interface VideoPlayerProps {
  streamUrl: string | null
}

export default function VideoPlayer({ streamUrl }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const { bufferingState, currentChannel } = usePlayerStore()
  useHls(videoRef, streamUrl)

  return (
    <div className="relative w-full h-full bg-black flex items-center justify-center">
      <video
        ref={videoRef}
        className="w-full h-full object-contain"
        controls
        playsInline
      />

      {!streamUrl && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-muted">
          <Tv size={48} />
          <p className="text-sm">Select a channel to start watching</p>
        </div>
      )}

      {streamUrl && bufferingState === 'buffering' && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/40">
          <Loader2 size={40} className="text-accent animate-spin" />
        </div>
      )}

      {streamUrl && bufferingState === 'error' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-red-400">
          <AlertTriangle size={40} />
          <p className="text-sm">Stream unavailable</p>
          {currentChannel && (
            <p className="text-xs text-muted">{currentChannel.name}</p>
          )}
        </div>
      )}
    </div>
  )
}
