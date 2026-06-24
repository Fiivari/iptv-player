import crypto from 'crypto'
import { getDb } from '../db/schema'

interface CredentialInput {
  m3u_url?: string
  xtream_host?: string
  xtream_user?: string
  xtream_pass?: string
}

interface SourceFields {
  name: string
  type: 'm3u' | 'xtream'
  m3u_url_encrypted?: string | null
  xtream_host?: string | null
  xtream_user?: string | null
  xtream_pass_encrypted?: string | null
  epg_url?: string | null
}

interface ResolveResult {
  profileId: number
  sourceId: number
  isNewProfile: boolean
}

export function hashCredentials(input: CredentialInput): string {
  const canonical = input.m3u_url
    ? `m3u|${input.m3u_url.trim()}`
    : `xtream|${input.xtream_host}|${input.xtream_user}|${input.xtream_pass}`
  return crypto.createHash('sha256').update(canonical).digest('hex')
}

function insertSource(
  db: ReturnType<typeof getDb>,
  profileId: number,
  fields: SourceFields,
  credentialHash: string,
): number {
  const result = db
    .prepare(
      `INSERT INTO sources (profile_id, name, type, m3u_url, xtream_host, xtream_user, xtream_pass, epg_url, credential_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      profileId,
      fields.name,
      fields.type,
      fields.m3u_url_encrypted ?? null,
      fields.xtream_host ?? null,
      fields.xtream_user ?? null,
      fields.xtream_pass_encrypted ?? null,
      fields.epg_url ?? null,
      credentialHash,
    )
  return Number(result.lastInsertRowid)
}

export function resolveOrCreateProfile(credentialHash: string, sourceFields: SourceFields): ResolveResult {
  const db = getDb()

  const existingSource = db
    .prepare('SELECT id, profile_id FROM sources WHERE credential_hash = ?')
    .get(credentialHash) as { id: number; profile_id: number } | undefined

  if (existingSource) {
    return { profileId: existingSource.profile_id, sourceId: existingSource.id, isNewProfile: false }
  }

  const createProfileAndSource = db.transaction(() => {
    const profileResult = db.prepare('INSERT INTO profiles (label) VALUES (?)').run(sourceFields.name)
    const profileId = Number(profileResult.lastInsertRowid)
    const sourceId = insertSource(db, profileId, sourceFields, credentialHash)
    return { profileId, sourceId }
  })

  try {
    const { profileId, sourceId } = createProfileAndSource()
    return { profileId, sourceId, isNewProfile: true }
  } catch (err) {
    // Race: another request inserted the same credential_hash between our SELECT and INSERT
    const code = (err as { code?: string }).code
    if (code === 'SQLITE_CONSTRAINT_UNIQUE') {
      const winner = db
        .prepare('SELECT id, profile_id FROM sources WHERE credential_hash = ?')
        .get(credentialHash) as { id: number; profile_id: number }
      return { profileId: winner.profile_id, sourceId: winner.id, isNewProfile: false }
    }
    throw err
  }
}

export function attachSourceToProfile(
  profileId: number,
  credentialHash: string,
  sourceFields: SourceFields,
): { sourceId: number; isNew: boolean } {
  const db = getDb()

  const existingSource = db
    .prepare('SELECT id, profile_id FROM sources WHERE credential_hash = ?')
    .get(credentialHash) as { id: number; profile_id: number } | undefined

  if (existingSource) {
    if (existingSource.profile_id === profileId) {
      // Same device/profile resubmitting identical credentials (e.g. retrying
      // after a sync failure) — idempotent, not a conflict.
      return { sourceId: existingSource.id, isNew: false }
    }
    const err = new Error('Credentials already attached to a different profile') as Error & { code?: string }
    err.code = 'SQLITE_CONSTRAINT_UNIQUE'
    throw err
  }

  return { sourceId: insertSource(db, profileId, sourceFields, credentialHash), isNew: true }
}

export function issueDeviceToken(profileId: number): string {
  const raw = crypto.randomBytes(32).toString('hex')
  const tokenHash = crypto.createHash('sha256').update(raw).digest('hex')
  getDb().prepare('INSERT INTO device_tokens (profile_id, token_hash) VALUES (?, ?)').run(profileId, tokenHash)
  return raw
}

export function verifyDeviceToken(rawToken: string): number | null {
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex')
  const db = getDb()
  const row = db.prepare('SELECT profile_id FROM device_tokens WHERE token_hash = ?').get(tokenHash) as
    | { profile_id: number }
    | undefined
  if (!row) return null
  db.prepare('UPDATE device_tokens SET last_seen_at = unixepoch() WHERE token_hash = ?').run(tokenHash)
  return row.profile_id
}
