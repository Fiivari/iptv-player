import type { Request, Response, NextFunction } from 'express'
import { verifyDeviceToken } from '../services/identity'

declare global {
  namespace Express {
    interface Request {
      profileId?: number
    }
  }
}

export function attachProfileIfPresent(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization
  let token: string | null = null
  if (header && header.startsWith('Bearer ')) {
    token = header.slice('Bearer '.length).trim()
  } else if (typeof req.query.token === 'string') {
    // <video src> (used for native playback of direct VOD/episode files, and
    // Safari's native-HLS fallback) cannot attach a custom Authorization
    // header at all — there's no API for it. The query param is the
    // standard fallback for exactly this case; verifyDeviceToken treats it
    // identically to a header-carried token.
    token = req.query.token
  }
  if (token) {
    const profileId = verifyDeviceToken(token)
    if (profileId !== null) {
      req.profileId = profileId
    }
  }
  next()
}

export function requireProfile(req: Request, res: Response, next: NextFunction): void {
  if (!req.profileId) {
    res.status(401).json({ error: 'Authentication required' })
    return
  }
  next()
}
