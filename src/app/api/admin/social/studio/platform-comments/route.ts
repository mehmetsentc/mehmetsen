/**
 * Comments of a post read directly from the platform (posts not made through NaHaber included).
 *
 *   GET  ?accountId=&postId=                 → comments + replies (on demand, cached 2 min)
 *   POST { action: 'reply', accountId, postId, commentId, text, requestId, acceptUncertain? }
 *   POST { action: 'hide' | 'unhide', accountId, commentId }
 *
 * Central social managers only. Replies go through the same idempotent pipeline as the inbox
 * (same requestId → never a second reply; an uncertain result is never re-sent automatically).
 */
import { json, readJsonBody, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { centralAccountExists } from '@/lib/social/studio/library'
import { forgetPostComments, platformPostComments } from '@/lib/social/studio/platformReads'
import { hidePlatformComment, isValidRequestId, replyToPlatformComment } from '@/lib/social/inbox/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

export async function GET(request: Request) {
  const auth = await requireAccountManager(request, { mutation: false })
  if ('response' in auth) return auth.response
  const q = new URL(request.url).searchParams
  const accountId = q.get('accountId') ?? ''
  const postId = q.get('postId') ?? ''
  if (!(await centralAccountExists(accountId))) return json({ error: 'Hesap bulunamadı', code: 'not_found' }, 404)
  return json({ accountId, postId, ...(await platformPostComments(accountId, postId, Date.now())) })
}

export async function POST(request: Request) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const b = await readJsonBody(request)
  const accountId = typeof b.accountId === 'string' ? b.accountId : ''
  const commentId = typeof b.commentId === 'string' ? b.commentId : ''
  if (!(await centralAccountExists(accountId))) return json({ error: 'Hesap bulunamadı', code: 'not_found' }, 404)
  const now = Date.now()
  if (b.action === 'reply') {
    if (!isValidRequestId(b.requestId)) return json({ error: 'Geçersiz istek', code: 'invalid_request_id' }, 400)
    const postId = typeof b.postId === 'string' ? b.postId : ''
    const r = await replyToPlatformComment({ accountId, postId, commentId, text: b.text, actorUid: auth.ctx.uid, requestId: b.requestId, acceptUncertain: b.acceptUncertain === true, now })
    if (r.ok) forgetPostComments(accountId, postId)
    return r.ok ? json(r) : json({ error: r.code, code: r.code, replyId: r.replyId ?? null }, r.status)
  }
  if (b.action === 'hide' || b.action === 'unhide') {
    const r = await hidePlatformComment({ accountId, commentId, hidden: b.action === 'hide', actorUid: auth.ctx.uid, now })
    return r.ok ? json(r) : json({ error: r.code, code: r.code }, r.status)
  }
  return json({ error: 'Geçersiz işlem', code: 'invalid_action' }, 400)
}
