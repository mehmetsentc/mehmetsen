/**
 * Social Media Token Store
 *
 * Priority: Firestore (admin config) → environment variable
 * Memory cache (5 min TTL) to avoid Firestore reads on every request.
 */
import { getAdminFirestore } from '@/lib/firebase/admin'
import { FieldValue } from 'firebase-admin/firestore'
import { decryptSecret, encryptSecret, hasSecretEncryptionKey } from '@/lib/crypto/secretCrypto'

const CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes

interface TokenCache {
  fbToken: string
  igToken: string
  fetchedAt: number
}

let _cache: TokenCache | null = null

/**
 * Faz 00.2 (S4): legacy tokens are written encrypted (`*Enc` fields, AES-256-GCM)
 * and the plaintext fields are removed on write. Older documents that still hold
 * plaintext keep working (read fallback) until the S1 migration in Faz 03.
 */
async function readTokenField(data: Record<string, unknown>, field: string): Promise<string> {
  const enc = data[`${field}Enc`]
  if (typeof enc === 'string' && enc) {
    try {
      return (await decryptSecret(enc)).trim()
    } catch {
      // Key missing/rotated or corrupt ciphertext: fall through to plaintext/env.
    }
  }
  const plain = data[field]
  return typeof plain === 'string' ? plain.trim() : ''
}

async function fetchFromFirestore(): Promise<{ fbToken: string; igToken: string }> {
  const db = getAdminFirestore()
  const doc = await db.collection('config').doc('socialMedia').get()
  const data = (doc.data() ?? {}) as Record<string, unknown>
  return {
    fbToken: await readTokenField(data, 'facebookPageToken'),
    igToken: await readTokenField(data, 'instagramToken'),
  }
}

export class LegacyTokenEncryptionUnavailableError extends Error {
  constructor() {
    super('SECRET_ENCRYPTION_KEY tanımlı değil — eski sosyal token düz metin olarak kaydedilmez')
    this.name = 'LegacyTokenEncryptionUnavailableError'
  }
}

/** Presence of the legacy tokens (encrypted or plaintext) without revealing them. */
export function legacyTokenPresence(data: Record<string, unknown>): { hasFbToken: boolean; hasIgToken: boolean } {
  const has = (f: string) =>
    (typeof data[`${f}Enc`] === 'string' && !!data[`${f}Enc`]) || (typeof data[f] === 'string' && !!data[f])
  return { hasFbToken: has('facebookPageToken'), hasIgToken: has('instagramToken') }
}

/**
 * Writes the legacy (Onyeditivi) page/IG tokens encrypted and deletes any
 * plaintext copies. Refuses (throws) when no encryption key is configured.
 */
export async function writeLegacySocialTokens(input: {
  facebookPageToken: string
  instagramToken?: string
  extra?: Record<string, unknown>
}): Promise<void> {
  if (!hasSecretEncryptionKey()) throw new LegacyTokenEncryptionUnavailableError()
  const fb = input.facebookPageToken.trim()
  const ig = input.instagramToken?.trim() ?? ''
  const ref = getAdminFirestore().collection('config').doc('socialMedia')
  const update: Record<string, unknown> = {
    ...(input.extra ?? {}),
    facebookPageTokenEnc: await encryptSecret(fb),
    facebookPageToken: FieldValue.delete(),
  }
  if (ig) {
    update.instagramTokenEnc = await encryptSecret(ig)
    update.instagramToken = FieldValue.delete()
  } else {
    // No new IG token: keep the existing one, but move a plaintext copy to the
    // encrypted field instead of leaving it (or losing it).
    const existing = ((await ref.get()).data() ?? {}) as Record<string, unknown>
    const plainIg = typeof existing.instagramToken === 'string' ? existing.instagramToken.trim() : ''
    if (plainIg) {
      if (!existing.instagramTokenEnc) update.instagramTokenEnc = await encryptSecret(plainIg)
      update.instagramToken = FieldValue.delete()
    }
  }
  await ref.set(update, { merge: true })
  invalidateTokenCache()
}

/**
 * Returns the active social media tokens.
 * Reads from Firestore if cache is stale; falls back to env vars.
 */
export async function getSocialTokens(): Promise<{ fbToken: string; igToken: string }> {
  const now = Date.now()

  // Cache hit
  if (_cache && now - _cache.fetchedAt < CACHE_TTL_MS) {
    return { fbToken: _cache.fbToken, igToken: _cache.igToken }
  }

  try {
    const { fbToken: fsFb, igToken: fsIg } = await fetchFromFirestore()

    // Prefer Firestore value; fall back to env var
    const fbToken = fsFb || process.env.FACEBOOK_PAGE_ACCESS_TOKEN?.trim() || ''
    const igToken = fsIg || process.env.INSTAGRAM_ACCESS_TOKEN?.trim() || fbToken

    _cache = { fbToken, igToken, fetchedAt: now }
    return { fbToken, igToken }
  } catch {
    // Firestore unavailable — use env vars
    const fbToken = process.env.FACEBOOK_PAGE_ACCESS_TOKEN?.trim() ?? ''
    const igToken = process.env.INSTAGRAM_ACCESS_TOKEN?.trim() || fbToken
    return { fbToken, igToken }
  }
}

/** Invalidate the in-memory cache (call after updating Firestore). */
export function invalidateTokenCache(): void {
  _cache = null
}
