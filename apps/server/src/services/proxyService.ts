import type { Request, Response } from 'express'
import http from 'http'
import https from 'https'
import { URL } from 'url'
import { getDb } from '../db/schema'

export function proxyChannelStream(req: Request, res: Response): void {
  const channelId = Number(req.params.id)
  const db = getDb()

  const channel = db
    .prepare(
      `SELECT channels.stream_url FROM channels
       JOIN sources ON sources.id = channels.source_id
       WHERE channels.id = ? AND sources.profile_id = ?`,
    )
    .get(channelId, req.profileId) as { stream_url: string } | undefined

  if (!channel) {
    res.status(404).json({ error: 'Channel not found' })
    return
  }

  proxyStream(channel.stream_url, req, res)
}

export function proxySegment(req: Request, res: Response): void {
  const encoded = req.query.url

  if (typeof encoded !== 'string' || encoded.length === 0) {
    res.status(400).json({ error: 'Missing url parameter' })
    return
  }

  let upstreamUrl: string
  try {
    upstreamUrl = Buffer.from(encoded, 'base64url').toString('utf8')
    new URL(upstreamUrl) // throws on garbage
  } catch {
    res.status(400).json({ error: 'Invalid url parameter' })
    return
  }

  proxyStream(upstreamUrl, req, res)
}

function toSegmentProxyUrl(absoluteUrl: string): string {
  return `/proxy/segment?url=${Buffer.from(absoluteUrl, 'utf8').toString('base64url')}`
}

function proxyStream(upstreamUrl: string, req: Request, res: Response, redirects = 0): void {
  if (redirects > 5) {
    if (!res.headersSent) res.status(502).json({ error: 'Too many redirects' })
    return
  }

  let parsed: URL
  try {
    parsed = new URL(upstreamUrl)
  } catch {
    if (!res.headersSent) res.status(400).json({ error: 'Invalid upstream URL' })
    return
  }

  const transport = parsed.protocol === 'https:' ? https : http
  const upstreamReq = transport.request(
    {
      hostname: parsed.hostname,
      port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
      path: parsed.pathname + parsed.search,
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; IPTV-Player/1.0)',
        ...(req.headers.range ? { Range: req.headers.range as string } : {}),
      },
      timeout: 15_000,
    },
    (upstream) => {
      // Follow redirects
      if (
        upstream.statusCode &&
        upstream.statusCode >= 300 &&
        upstream.statusCode < 400 &&
        upstream.headers.location
      ) {
        upstream.resume() // drain so the socket can be reused
        const next = upstream.headers.location.startsWith('http')
          ? upstream.headers.location
          : new URL(upstream.headers.location, upstreamUrl).href
        proxyStream(next, req, res, redirects + 1)
        return
      }

      const contentType = (upstream.headers['content-type'] as string | undefined) ?? ''
      const isManifest =
        contentType.includes('mpegurl') ||
        contentType.includes('x-mpegURL') ||
        upstreamUrl.includes('.m3u8')

      res.setHeader('Access-Control-Allow-Origin', '*')
      res.setHeader('Content-Type', contentType || 'application/octet-stream')
      if (upstream.headers['accept-ranges']) res.setHeader('Accept-Ranges', upstream.headers['accept-ranges'] as string)
      if (upstream.headers['content-range']) res.setHeader('Content-Range', upstream.headers['content-range'] as string)
      if (upstream.headers['content-length'] && !isManifest) res.setHeader('Content-Length', upstream.headers['content-length'] as string)

      res.status(upstream.statusCode ?? 200)

      // When the browser abandons the request, tear down upstream too
      req.on('close', () => {
        upstreamReq.destroy()
        upstream.destroy()
      })

      // Prevent write-after-end crashes on the response
      res.on('error', () => upstream.destroy())

      if (isManifest) {
        let body = ''
        upstream.on('data', (chunk: Buffer) => { body += chunk.toString() })
        upstream.on('end', () => {
          if (res.writableEnded) return
          const base = upstreamUrl.substring(0, upstreamUrl.lastIndexOf('/') + 1)
          const rewritten = body.replace(/^(?!#)(\S.+)$/gm, (line) => {
            const absolute = line.startsWith('http') ? line : base + line
            return toSegmentProxyUrl(absolute)
          })
          res.end(rewritten)
        })
        upstream.on('error', () => { if (!res.writableEnded) res.end() })
      } else {
        upstream.on('error', () => { if (!res.writableEnded) res.end() })
        upstream.pipe(res)
      }
    },
  )

  upstreamReq.on('timeout', () => {
    upstreamReq.destroy()
    if (!res.headersSent) res.status(504).json({ error: 'Upstream timeout' })
    else if (!res.writableEnded) res.end()
  })

  upstreamReq.on('error', () => {
    if (!res.headersSent) res.status(502).json({ error: 'Upstream unavailable' })
    else if (!res.writableEnded) res.end()
  })

  upstreamReq.end()
}
