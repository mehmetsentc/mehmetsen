/**
 * POST /api/social/webhooks/tiktok — TikTok Developer Portal «Webhooks» callback URL.
 *
 * - Every delivery must carry a valid `TikTok-Signature` (HMAC-SHA256 with the
 *   app's client secret) and the app's own client_key; anything else gets 403
 *   and nothing is stored.
 * - Verified events are applied idempotently (tiktokWebhook.ts) and answered 200.
 *   A storage error answers 500 so TikTok retries (up to 72 h).
 * - Unknown / unsupported event types are acknowledged with 200 (no retries).
 * - Never echoes or logs the payload; logs carry only the event name and outcome.
 */
import { NextResponse } from 'next/server'
import { tiktokClientCredentials } from '@/lib/social/accounts/connect/oauthConfig'
import { parseTikTokWebhookBody, TIKTOK_SIGNATURE_HEADER, verifyTikTokSignature } from '@/lib/social/tiktokWebhookAuth'
import { handleTikTokWebhookEvent } from '@/lib/social/tiktokWebhook'
import { socialLog } from '@/lib/social/safeLog'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_BODY = 64 * 1024

function text(body: string, status: number) {
  return new NextResponse(body, { status, headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request) {
  const creds = tiktokClientCredentials()
  if (!creds) return text('not configured', 503)
  const raw = await request.text()
  if (raw.length > MAX_BODY) return text('too large', 413)
  const sig = verifyTikTokSignature(raw, request.headers.get(TIKTOK_SIGNATURE_HEADER), creds.appSecret)
  if (!sig.ok) {
    socialLog('warn', 'tiktok', 'webhook_bad_signature', { reason: sig.reason })
    return text('forbidden', 403)
  }
  const ev = parseTikTokWebhookBody(raw)
  if (!ev) return text('bad request', 400)
  if (ev.clientKey !== creds.appId) {
    socialLog('warn', 'tiktok', 'webhook_wrong_client', {})
    return text('forbidden', 403)
  }
  try {
    await handleTikTokWebhookEvent(ev, raw)
  } catch (err) {
    socialLog('error', 'tiktok', 'webhook_error', { event: ev.event, error: err instanceof Error ? err.name : 'unknown' })
    return text('error', 500)
  }
  return text('ok', 200)
}
