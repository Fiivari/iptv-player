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
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim()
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
