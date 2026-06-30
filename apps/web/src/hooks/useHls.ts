import { useEffect, useRef } from 'react'
import Hls from 'hls.js'
import mpegts from 'mpegts.js'
import { usePlayerStore } from '../store/playerStore'
import { getToken } from '../api/deviceToken'

// Xtream-sourced VOD/episode streams are direct progressive files (.mp4/.mkv/
// etc, served via the Range-aware passthrough in proxyService.ts), not HLS
// playlists — only /stream/channel/:id URLs are genuine HLS manifests.
// Feeding a direct file to hls.js (which expects to parse m3u8 text)
// downloads the whole file mistaking it for a manifest, fails to parse it,
// and never plays — it just looks like a very large failed "manifest" fetch.
function isDirectFileUrl(url: string): boolean {
  return url.includes('/proxy/stream/vod/') || url.includes('/proxy/stream/episode/')
}

// <video src> can't attach a custom Authorization header at all — there's no
// API for it — so the token has to travel as a query param instead.
// attachProfileIfPresent on the backend accepts either.
function withTokenParam(url: string): string {
  const token = getToken()
  if (!token) return url
  const separator = url.includes('?') ? '&' : '?'
  return `${url}${separator}token=${encodeURIComponent(token)}`
}

// Probe the stream URL with a minimal Range request to read content-type
// before committing to a player engine. Range: bytes=0-1023 minimises
// bandwidth and response time; the body is cancelled immediately after
// headers are read so the upstream connection is released before the real
// player connection opens (some providers have low concurrent-stream limits).
async function probeContentType(url: string): Promise<string> {
  const token = getToken()
  const headers: HeadersInit = { Range: 'bytes=0-1023' }
  if (token) headers['Authorization'] = `Bearer ${token}`
  const res = await fetch(url, { headers, cache: 'no-store' })
  const ct = res.headers.get('content-type') ?? ''
  await res.body?.cancel()
  return ct
}

export function useHls(videoRef: React.RefObject<HTMLVideoElement>, streamUrl: string | null) {
  const hlsRef = useRef<Hls | null>(null)
  const mpegtsRef = useRef<mpegts.Player | null>(null)
  const { setBufferingState } = usePlayerStore()

  useEffect(() => {
    const video = videoRef.current
    if (!video || !streamUrl) return

    // Tear down whatever the previous run set up. hlsRef/mpegtsRef persist
    // across renders (useRef), unlike the `cancelled` flag below, which is
    // local to this specific effect invocation.
    const teardown = () => {
      hlsRef.current?.destroy()
      hlsRef.current = null
      mpegtsRef.current?.destroy()
      mpegtsRef.current = null
      video.onplaying = null
      video.onerror = null
    }
    teardown()

    let cancelled = false

    function playNatively() {
      video!.onplaying = () => setBufferingState('playing')
      video!.onerror = () => setBufferingState('error')
      video!.src = withTokenParam(streamUrl as string)
      video!.play().catch(() => {})
    }

    function playWithHls() {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 90,
        // hls.js makes its own internal requests for the manifest and every
        // segment — it never goes through api/client.ts's axios instance, so
        // its bearer-token interceptor never applies here. Without this, the
        // ownership-checked /proxy/stream/* routes (requireProfile) 401 on
        // every manifest fetch. /proxy/segment is deliberately ungated, so
        // attaching the header unconditionally is harmless there.
        //
        // hls.js invokes xhrSetup(xhr, url) BEFORE calling xhr.open() itself —
        // open() must be called here first, since setRequestHeader() throws
        // InvalidStateError on an unopened XMLHttpRequest.
        xhrSetup: (xhr, url) => {
          xhr.open('GET', url, true)
          const token = getToken()
          if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)
        },
      })
      hlsRef.current = hls
      hls.on(Hls.Events.MANIFEST_PARSED, () => setBufferingState('playing'))
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) setBufferingState('error')
      })
      hls.loadSource(streamUrl as string)
      hls.attachMedia(video!)
      video!.play().catch(() => {})
    }

    function playWithMpegts() {
      const token = getToken()
      const player = mpegts.createPlayer(
        // mpegts.js's fetch loader runs inside a Web Worker (enableWorker
        // below) — a relative URL doesn't resolve there the way it does on
        // the main thread, so fetch() itself throws ("Failed to parse URL")
        // before any request is even attempted. Must be absolute.
        { type: 'mpegts', isLive: true, url: new URL(streamUrl as string, window.location.origin).href },
        {
          enableWorker: true,
          // mpegts.js's fetch/XHR loaders support custom headers directly via
          // Config.headers, so the Authorization header works as-is here —
          // no need for the token-in-query-param fallback playNatively uses.
          ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
        },
      )
      mpegtsRef.current = player
      player.on(mpegts.Events.ERROR, () => setBufferingState('error'))
      player.attachMediaElement(video!)
      player.load()
      // video.onplaying fires once the MSE buffer has enough data and frames
      // actually start rendering — the cleanest playback-started signal.
      video!.onplaying = () => setBufferingState('playing')
      video!.onerror = () => setBufferingState('error')
      video!.play().catch(() => {})
    }

    if (isDirectFileUrl(streamUrl)) {
      playNatively()
    } else if (!Hls.isSupported()) {
      // Safari: native HLS support via <video src> for .m3u8 URLs.
      playNatively()
    } else {
      // Live channel — probe content-type first to decide between hls.js
      // (real HLS manifest) and mpegts.js (raw MPEG-TS, which some Xtream
      // panels serve even when the .m3u8 extension is requested).
      void (async () => {
        let contentType = ''
        try {
          contentType = await probeContentType(streamUrl)
        } catch {
          // Probe failed (network error, provider unreachable, etc.) — fall
          // back to hls.js, the correct default for a real .m3u8 URL.
        }
        if (cancelled) return

        const isRawTs =
          contentType.includes('mp2t') ||
          (contentType.includes('video/mpeg') && !contentType.includes('mpegurl'))

        if (isRawTs && mpegts.isSupported()) {
          playWithMpegts()
        } else {
          playWithHls()
        }
      })()
    }

    return () => {
      cancelled = true
      teardown()
    }
  }, [streamUrl, videoRef, setBufferingState])
}
