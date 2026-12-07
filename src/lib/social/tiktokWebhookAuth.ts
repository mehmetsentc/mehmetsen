/**
 * TikTok webhook authentication + payload parsing (no I/O, no secrets logged).
 *
 * developers.tiktok.com/doc/webhooks-verification:
 *   header  `TikTok-Signature: t=<unix seconds>,s=<hex>`
 *   s = HMAC-SHA256(key = client_secret, message = `${t}.${raw body}`), hex
 * Body (webhooks-events): { client_key, event, create_time, user_openid, content }
 * where `content` is a SERIALISED JSON string (parsed a second time here).
 *
 * Timestamp window: TikTok gives no number. Deliveries are retried for up to
 * 72 h and are «at least once», so replays are stopped by the event store's
 * idempotency key (hash of the raw body), not by a tight clock window. The
 * window below only refuses clearly stale (> 73 h) or future-dated signatures.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'

export const TIKTOK_SIGNATURE_HEADER = 'tiktok-signature'
export const TIKTOK_WEBHOOK_MAX_AGE_SEC = 73 * 3600
export const TIKTOK_WEBHOOK_MAX_SKEW_SEC = 5 * 60

export type SignatureCheck = { ok: true; timestamp: number } | { ok: false; reason: 'missing' | 'malformed' | 'mismatch' | 'stale' | 'future' }

/** `t=…,s=…` → parts (order-independent, extra elements ignored). */
export function parseTikTokSignatureHeader(header: string | null | undefined): { t: number; s: string } | null {
  if (!header) return null
  let t: number | null = null
  let s: string | null = null
  for (const part of header.split(',')) {
    const i = part.indexOf('=')
    if (i < 0) continue
    const k = part.slice(0, i).trim()
    const v = part.slice(i + 1).trim()
    if (k === 't' && /^[0-9]{9,11}$/.test(v)) t = Number(v)
    else if (k === 's' && /^[a-f0-9]{64}$/i.test(v)) s = v.toLowerCase()
  }
  return t !== null && s !== null ? { t, s } : null
}

export function verifyTikTokSignature(rawBody: string, header: string | null | undefined, clientSecret: string, nowSec = Math.floor(Date.now() / 1000)): SignatureCheck {
  if (!header) return { ok: false, reason: 'missing' }
  const parsed = parseTikTokSignatureHeader(header)
  if (!parsed || !clientSecret) return { ok: false, reason: 'malformed' }
  const want = createHmac('sha256', clientSecret).update(`${parsed.t}.${rawBody}`, 'utf8').digest()
  const got = Buffer.from(parsed.s, 'hex')
  if (want.length !== got.length || !timingSafeEqual(want, got)) return { ok: false, reason: 'mismatch' }
  if (parsed.t > nowSec + TIKTOK_WEBHOOK_MAX_SKEW_SEC) return { ok: false, reason: 'future' }
  if (nowSec - parsed.t > TIKTOK_WEBHOOK_MAX_AGE_SEC) return { ok: false, reason: 'stale' }
  return { ok: true, timestamp: parsed.t }
}

const EVENT_RE = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+){1,4}$/
const OPEN_ID_RE = /^[0-9A-Za-z_.-]{6,64}$/
const ID_RE = /^[0-9A-Za-z_.~-]{1,200}$/

export interface TikTokWebhookEvent {
  clientKey: string
  event: string
  createTime: number | null
  openId: string | null
  /** Parsed `content` (object) — only the whitelisted fields below are read. */
  content: Record<string, unknown>
}

export function parseTikTokWebhookBody(raw: string): TikTokWebhookEvent | null {
  let b: unknown
  try {
    b = JSON.parse(raw)
  } catch {
    return null
  }
  if (!b || typeof b !== 'object' || Array.isArray(b)) return null
  const o = b as Record<string, unknown>
  const event = typeof o.event === 'string' ? o.event.trim() : ''
  const clientKey = typeof o.client_key === 'string' ? o.client_key.trim() : ''
  if (!EVENT_RE.test(event) || !clientKey) return null
  let content: Record<string, unknown> = {}
  if (typeof o.content === 'string' && o.content.trim()) {
    try {
      const c = JSON.parse(o.content)
      if (c && typeof c === 'object' && !Array.isArray(c)) content = c as Record<string, unknown>
    } catch {
      content = {}
    }
  } else if (o.content && typeof o.content === 'object' && !Array.isArray(o.content)) {
    content = o.content as Record<string, unknown>
  }
  const openId = typeof o.user_openid === 'string' && OPEN_ID_RE.test(o.user_openid.trim()) ? o.user_openid.trim() : null
  const createTime = typeof o.create_time === 'number' && Number.isFinite(o.create_time) ? Math.floor(o.create_time) : null
  return { clientKey, event, createTime, openId, content }
}

/** A short safe identifier from `content` (publish_id, post_id, share_id …) or null. */
export function contentId(content: Record<string, unknown>, key: string): string | null {
  const v = content[key]
  if (typeof v === 'number' && Number.isFinite(v)) return String(v)
  return typeof v === 'string' && ID_RE.test(v.trim()) ? v.trim() : null
}

/** A short reason code from `content.reason` (string code or number) or null. */
export function contentReason(content: Record<string, unknown>): string | null {
  const v = content.reason
  if (typeof v === 'number' && Number.isInteger(v)) return String(v)
  return typeof v === 'string' && /^[A-Za-z0-9_.-]{1,80}$/.test(v.trim()) ? v.trim() : null
}

/** authorization.removed `reason` codes (webhooks-events). */
export const TIKTOK_DEAUTH_REASON_TEXT: Record<string, string> = {
  '0': 'TikTok uygulama iznini kaldırdı (neden bilinmiyor)',
  '1': 'Kullanıcı NaHaber bağlantısını TikTok uygulamasından kaldırdı',
  '2': 'TikTok hesabı silindi',
  '3': 'TikTok hesabının yaş bilgisi değişti',
  '4': 'TikTok hesabı yasaklandı',
  '5': 'Uygulama izni geliştirici tarafından iptal edildi',
}
