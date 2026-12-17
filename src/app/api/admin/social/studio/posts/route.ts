/**
 * GET /api/admin/social/studio/posts?accountId=<id>&source=nahaber|platform[&cursor=]
 *
 *  source=nahaber  — the account's NaHaber publish ledger (published, failed, uncertain …) with
 *                    headline, image and the last metrics read by the engagement worker.
 *  source=platform — the account's own recent posts read from the platform on demand (also posts
 *                    made directly on the platform), cached 5 min; nothing is ever posted.
 * Central social managers only. Uncertain ledger rows are shown, never re-sent from here.
 */
import { json, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { centralAccountExists, listAccountLedger } from '@/lib/social/studio/library'
import { platformPosts } from '@/lib/social/studio/platformReads'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

export async function GET(request: Request) {
  const auth = await requireAccountManager(request, { mutation: false })
  if ('response' in auth) return auth.response
  const q = new URL(request.url).searchParams
  const accountId = q.get('accountId') ?? ''
  if (!(await centralAccountExists(accountId))) return json({ error: 'Hesap bulunamadı', code: 'not_found' }, 404)
  const now = Date.now()
  if (q.get('source') === 'platform') {
    const r = await platformPosts(accountId, q.get('cursor'), now)
    return json({ accountId, source: 'platform', ...r })
  }
  return json({ accountId, source: 'nahaber', generatedAt: now, items: await listAccountLedger(accountId, 120) })
}
