/**
 * Meta app-level webhook subscription — super admin only.
 * POST → registers callback URL for 'page' and 'instagram' objects in Meta's app settings.
 *
 * Uses SOCIAL_FB_APP_ID + SOCIAL_FB_APP_SECRET (app access token = APP_ID|APP_SECRET).
 * No user data is exposed; all credentials stay server-side.
 */
import { NextResponse } from 'next/server'
import { verifyCmsToken } from '@/lib/cmsAuthServer'
import { FACEBOOK_GRAPH_BASE } from '@/lib/social/graphConfig'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const GRAPH = FACEBOOK_GRAPH_BASE
const CALLBACK_URL = 'https://www.nahaber.com/api/social/webhooks/meta'

/** Fields we want per object type */
const SUBSCRIPTION_FIELDS: Record<string, string> = {
  page: 'messages,feed,message_deliveries,message_reads,messaging_postbacks',
  instagram: 'messages,comments,mentions,story_insights,live_comments',
}

async function registerObject(appId: string, appSecret: string, verifyToken: string, object: string): Promise<{ object: string; ok: boolean; error?: string }> {
  const accessToken = `${appId}|${appSecret}`
  const body = new URLSearchParams({
    access_token: accessToken,
    object,
    callback_url: CALLBACK_URL,
    fields: SUBSCRIPTION_FIELDS[object] ?? 'messages',
    verify_token: verifyToken,
  })
  try {
    const res = await fetch(`${GRAPH}/${encodeURIComponent(appId)}/subscriptions`, {
      method: 'POST',
      body,
    })
    const data = await res.json() as Record<string, unknown>
    if (data.success === true) return { object, ok: true }
    const errMsg = (data.error as { message?: string } | undefined)?.message ?? JSON.stringify(data)
    return { object, ok: false, error: errMsg }
  } catch (e) {
    return { object, ok: false, error: String(e) }
  }
}

export async function POST(request: Request) {
  const ctx = await verifyCmsToken(request)
  if (!ctx || ctx.role !== 'super_admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const appId = process.env.SOCIAL_FB_APP_ID?.trim()
  const appSecret = process.env.SOCIAL_FB_APP_SECRET?.trim()
  const verifyToken = process.env.SOCIAL_META_WEBHOOK_VERIFY_TOKEN?.trim()

  if (!appId || !appSecret || !verifyToken) {
    return NextResponse.json(
      { error: 'SOCIAL_FB_APP_ID, SOCIAL_FB_APP_SECRET veya SOCIAL_META_WEBHOOK_VERIFY_TOKEN eksik' },
      { status: 500 },
    )
  }

  const [pageResult, igResult] = await Promise.all([
    registerObject(appId, appSecret, verifyToken, 'page'),
    registerObject(appId, appSecret, verifyToken, 'instagram'),
  ])

  const allOk = pageResult.ok && igResult.ok
  return NextResponse.json(
    { ok: allOk, results: [pageResult, igResult] },
    { status: allOk ? 200 : 207 },
  )
}
