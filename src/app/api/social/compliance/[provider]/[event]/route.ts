/**
 * Meta compliance callbacks (registered in the Meta App Dashboard):
 *
 *   POST /api/social/compliance/facebook/deauthorize     FB Login for Business — Deauthorize callback URL
 *   POST /api/social/compliance/facebook/data-deletion   FB Login for Business — Data Deletion Request URL
 *   POST /api/social/compliance/instagram/deauthorize    Instagram business login — Deauthorize callback URL
 *   POST /api/social/compliance/instagram/data-deletion  Instagram business login — Data deletion request URL
 *   POST /api/social/compliance/threads/deauthorize      Threads — Uninstall / Deauthorize callback URL
 *   POST /api/social/compliance/threads/data-deletion    Threads — Delete / Data Deletion Requests URL
 *
 * Body: form field `signed_request`, HMAC-SHA256 signed with the app secret of
 * THAT product (see compliance/model.ts). Invalid → 400 and nothing is stored.
 * Data deletion answers `{ url, confirmation_code }` (Meta's required shape);
 * deauthorize answers `{ ok: true }`. Logs never contain the payload or ids.
 */
import { NextResponse } from 'next/server'
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rateLimit'
import { verifySignedRequest } from '@/lib/social/compliance/signedRequest'
import { PROVIDER_SPECS, isComplianceEvent, isComplianceProvider, statusUrl } from '@/lib/social/compliance/model'
import { handleVerifiedCallback } from '@/lib/social/compliance/store'
import { getSiteUrl } from '@/lib/seo'
import { socialLog } from '@/lib/social/safeLog'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_BODY = 16 * 1024
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

async function readSignedRequest(request: Request): Promise<string | null> {
  const raw = await request.text()
  if (raw.length > MAX_BODY) return null
  const ct = request.headers.get('content-type') ?? ''
  if (ct.includes('application/json')) {
    try {
      const b = JSON.parse(raw) as { signed_request?: unknown }
      return typeof b?.signed_request === 'string' ? b.signed_request : null
    } catch {
      return null
    }
  }
  return new URLSearchParams(raw).get('signed_request')
}

export async function POST(request: Request, ctx: { params: Promise<{ provider: string; event: string }> }) {
  const { provider, event } = await ctx.params
  if (!isComplianceProvider(provider) || !isComplianceEvent(event)) return json({ error: 'not_found' }, 404)
  if (!checkRateLimit(`compliance:${getClientIp(request)}`, 60, 60_000)) return rateLimitResponse()

  const secret = process.env[PROVIDER_SPECS[provider].secretEnv]
  const signed = await readSignedRequest(request)
  let v = verifySignedRequest(signed, secret)
  let signedWith: 'product' | 'meta_app' = 'product'
  // Instagram/Threads: which secret signs these callbacks is undocumented. Also
  // accept the Meta app secret and record which one matched (these callbacks
  // are record-only by default — see model.isEnforced).
  if (!v.ok && v.error === 'bad_signature' && provider !== 'facebook' && process.env.SOCIAL_FB_APP_SECRET) {
    const alt = verifySignedRequest(signed, process.env.SOCIAL_FB_APP_SECRET)
    if (alt.ok) {
      v = alt
      signedWith = 'meta_app'
    }
  }
  if (!v.ok) {
    socialLog('warn', 'cron', 'compliance_callback_rejected', { provider, event, reason: v.error })
    return json({ error: v.error === 'not_configured' ? 'not_configured' : 'invalid_request' }, v.error === 'not_configured' ? 503 : 400)
  }
  try {
    const r = await handleVerifiedCallback(provider, event, v.payload.userId, v.payload.issuedAt, Date.now(), signedWith)
    socialLog('log', 'cron', 'compliance_callback', { provider, event, status: r.status, matched: r.matched, duplicate: r.duplicate, signedWith })
    if (event === 'data-deletion') {
      return json({ url: statusUrl(getSiteUrl(), r.confirmationCode), confirmation_code: r.confirmationCode })
    }
    return json({ ok: true })
  } catch (err) {
    socialLog('error', 'cron', 'compliance_callback_error', { provider, event, error: err instanceof Error ? err.name : 'error' })
    return json({ error: 'error' }, 500)
  }
}

export function GET() {
  return json({ error: 'method_not_allowed' }, 405)
}
