import { useEffect, useRef } from 'react'
import Hls from 'hls.js'
import { usePlayerStore } from '../store/playerStore'

export function useHls(videoRef: React.RefObject<HTMLVideoElement>, streamUrl: string | null) {
  const hlsRef = useRef<Hls | null>(null)
  const { setBufferingState } = usePlayerStore()

  useEffect(() => {
    const video = videoRef.current
    if (!video || !streamUrl) return

    const cleanup = () => {
      hlsRef.current?.destroy()
      hlsRef.current = null
    }

    cleanup()

    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 90,
      })
      hlsRef.current = hls

      hls.on(Hls.Events.MANIFEST_PARSED, () => setBufferingState('playing'))
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) setBufferingState('error')
      })

      hls.loadSource(streamUrl)
      hls.attachMedia(video)
      video.play().catch(() => {})
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = streamUrl
      video.play().catch(() => {})
    } else {
      setBufferingState('error')
    }

    return cleanup
  }, [streamUrl, videoRef, setBufferingState])
}
