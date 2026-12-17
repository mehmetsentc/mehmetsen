/**
 * GET /api/admin/social/studio/comments?accountId=&filter=all|awaiting|answered|hidden&limit=
 *
 * Comments on NaHaber-published posts (collected by the engagement worker), with the post's
 * headline, image and links — never a bare news id. `accountId` limits the Firestore query to
 * that account; an unknown or customer-workspace account answers 404.
 * Central social managers only (comments are personal data). Reply / hide / AI draft use the
 * existing POST /api/admin/social/inbox/comments; NaHaber site approval stays a separate action
 * (/api/admin/social/comments).
 */
import { json, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { centralAccountExists, listStudioComments, type CommentFilter } from '@/lib/social/studio/library'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const FILTERS: CommentFilter[] = ['all', 'awaiting', 'answered', 'hidden']

export async function GET(request: Request) {
  const auth = await requireAccountManager(request, { mutation: false })
  if ('response' in auth) return auth.response
  const q = new URL(request.url).searchParams
  const accountId = q.get('accountId')
  const filter = (FILTERS as string[]).includes(q.get('filter') ?? '') ? (q.get('filter') as CommentFilter) : 'all'
  const limit = Math.min(Math.max(Number(q.get('limit')) || 100, 10), 300)
  if (accountId !== null && !(await centralAccountExists(accountId))) return json({ error: 'Hesap bulunamadı', code: 'not_found' }, 404)
  const now = Date.now()
  const r = await listStudioComments({ accountId, filter, limit, now })
  return json({ accountId, filter, generatedAt: now, ...r })
}
