/**
 * Meta `signed_request` verification (Facebook Login, Instagram API with
 * Instagram Login, Threads — deauthorize / uninstall and data deletion callbacks).
 *
 *   signed_request = base64url(HMAC-SHA256(payloadPart, appSecret)) "." base64url(JSON payload)
 *
 * The HMAC is computed over the ENCODED payload part (the string after the dot),
 * with the app secret of the product that sent the callback (Facebook app,
 * Instagram app or Threads app — never one secret for all). Only HMAC-SHA256 is
 * accepted; signatures are compared in constant time. Pure, no I/O.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'

export interface SignedRequestPayload {
  /** App-scoped platform user id — always a string (ids exceed Number.MAX_SAFE_INTEGER). */
  userId: string
  algorithm: 'HMAC-SHA256'
  /** Seconds since epoch, when present. */
  issuedAt: number | null
}

export type SignedRequestError =
  | 'missing'
  | 'malformed'
  | 'bad_signature'
  | 'bad_algorithm'
  | 'no_user'
  | 'stale'
  | 'future'
  | 'not_configured'

const MAX_LEN = 8 * 1024
const B64URL = /^[A-Za-z0-9_-]+={0,2}$/
/** A delivery older than this is refused (replay window). Meta delivers within seconds. */
export const SIGNED_REQUEST_MAX_AGE_S = 24 * 60 * 60
/** Clock skew tolerance for issued_at in the future. */
export const SIGNED_REQUEST_MAX_SKEW_S = 10 * 60

function b64urlDecode(s: string): Buffer {
  return Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64')
}

/** Raw user id from the payload as a string, without losing precision. */
function userIdFromJson(json: string, parsed: Record<string, unknown>): string | null {
  // A numeric user_id beyond 2^53 is already rounded by JSON.parse → read it from the text.
  const m = /"user_id"\s*:\s*"?([0-9]{1,40})"?/.exec(json)
  if (m) return m[1]
  const v = parsed.user_id
  return typeof v === 'string' && /^[0-9]{1,40}$/.test(v) ? v : null
}

export function verifySignedRequest(
  signedRequest: string | null | undefined,
  appSecret: string | null | undefined,
  nowMs = Date.now(),
): { ok: true; payload: SignedRequestPayload } | { ok: false; error: SignedRequestError } {
  const secret = appSecret?.trim() ?? ''
  if (!secret) return { ok: false, error: 'not_configured' }
  const sr = signedRequest?.trim() ?? ''
  if (!sr) return { ok: false, error: 'missing' }
  if (sr.length > MAX_LEN) return { ok: false, error: 'malformed' }
  const parts = sr.split('.')
  if (parts.length !== 2 || !B64URL.test(parts[0]) || !B64URL.test(parts[1])) return { ok: false, error: 'malformed' }
  const [sigPart, payloadPart] = parts

  const got = b64urlDecode(sigPart)
  const want = createHmac('sha256', secret).update(payloadPart, 'utf8').digest()
  if (got.length !== want.length || !timingSafeEqual(got, want)) return { ok: false, error: 'bad_signature' }

  let json: string
  let parsed: Record<string, unknown>
  try {
    json = b64urlDecode(payloadPart).toString('utf8')
    const p = JSON.parse(json)
    if (!p || typeof p !== 'object' || Array.isArray(p)) return { ok: false, error: 'malformed' }
    parsed = p as Record<string, unknown>
  } catch {
    return { ok: false, error: 'malformed' }
  }
  if (String(parsed.algorithm ?? '').toUpperCase() !== 'HMAC-SHA256') return { ok: false, error: 'bad_algorithm' }
  const userId = userIdFromJson(json, parsed)
  if (!userId) return { ok: false, error: 'no_user' }

  let issuedAt: number | null = null
  if (parsed.issued_at != null) {
    const n = Number(parsed.issued_at)
    if (!Number.isFinite(n) || n <= 0) return { ok: false, error: 'malformed' }
    issuedAt = Math.floor(n)
    const nowS = Math.floor(nowMs / 1000)
    if (issuedAt > nowS + SIGNED_REQUEST_MAX_SKEW_S) return { ok: false, error: 'future' }
    if (nowS - issuedAt > SIGNED_REQUEST_MAX_AGE_S) return { ok: false, error: 'stale' }
  }
  return { ok: true, payload: { userId, algorithm: 'HMAC-SHA256', issuedAt } }
}

/** Test helper / documentation: how Meta builds a signed_request. */
export function buildSignedRequest(payload: Record<string, unknown> | string, appSecret: string): string {
  const json = typeof payload === 'string' ? payload : JSON.stringify(payload)
  const enc = (b: Buffer) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  const payloadPart = enc(Buffer.from(json, 'utf8'))
  const sig = enc(createHmac('sha256', appSecret).update(payloadPart, 'utf8').digest())
  return `${sig}.${payloadPart}`
}
