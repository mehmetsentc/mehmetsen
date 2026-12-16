/**
 * İnceleyici erişimi — yalnız platform süper yöneticisi.
 * GET  liste + ortam bayrağı
 * POST { action: 'create', email, name, days? } | { action: 'update', workspaceId, enabled?, publishing?, accountIds?, dailyPerAccount?, days? }
 *
 * «Kapat» (enabled:false) ortam bayrağından bağımsız her zaman çalışır.
 */
import { isPlatformSuperAdmin, requireSignedInUser } from '@/lib/social/workspace/guard'
import { isReviewerAccessEnabled } from '@/lib/social/workspace/reviewerGate'
import { createReviewerAccess, listReviewerAccess, updateReviewerAccess } from '@/lib/social/workspace/reviewerAdmin'
import { db, readBody, storeResult, wsJson } from '@/lib/social/workspace/routeKit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function guard(request: Request, mutation: boolean) {
  const auth = await requireSignedInUser(request, { mutation })
  if ('response' in auth) return auth
  if (!(await isPlatformSuperAdmin(auth.user.uid))) return { response: wsJson({ error: 'Bu işlem için yetkiniz yok', code: 'forbidden' }, 403) }
  return auth
}

export async function GET(request: Request) {
  const g = await guard(request, false)
  if ('response' in g) return g.response
  return wsJson({ flag: isReviewerAccessEnabled(), items: await listReviewerAccess(db()) })
}

export async function POST(request: Request) {
  const g = await guard(request, true)
  if ('response' in g) return g.response
  const body = await readBody(request)
  const closing = body.action === 'update' && body.enabled === false
  if (!isReviewerAccessEnabled() && !closing) return wsJson({ error: 'İnceleyici erişimi ortam bayrağıyla kapalı', code: 'feature_disabled' }, 409)
  if (body.action === 'update') return storeResult(await updateReviewerAccess(db(), { ...body, workspaceId: body.workspaceId, actorUid: g.user.uid }))
  if (body.action !== 'create') return wsJson({ error: 'Geçersiz işlem', code: 'invalid_action' }, 400)
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const { getAdminAuth } = await import('@/lib/firebase/admin')
  const user = email ? await getAdminAuth().getUserByEmail(email).catch(() => null) : null
  if (!user || user.disabled) return wsJson({ error: 'Bu e-postayla kayıtlı etkin kullanıcı yok. Önce normal üyelik açılmalı.', code: 'user_not_found' }, 404)
  const { resolveCmsAuthForUid } = await import('@/lib/cmsAuthServer')
  return storeResult(await createReviewerAccess(db(), { name: body.name, days: body.days, actorUid: g.user.uid, user: { uid: user.uid, isCms: !!(await resolveCmsAuthForUid(user.uid)) } }))
}
