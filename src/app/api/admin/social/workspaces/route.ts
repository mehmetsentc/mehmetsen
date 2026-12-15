/**
 * GET  /api/admin/social/workspaces — the caller's workspaces (selector).
 *      Only VERIFIED memberships: explicit ACTIVE memberships + the legacy
 *      workspaces the caller already has rights in (corporate / publisher /
 *      personal, derived from the existing CMS / publisher roles).
 * POST /api/admin/social/workspaces — create an explicit workspace.
 *      Faz 02: platform super admin only (customer self-service stays off).
 */
import { requireSignedInUser, isPlatformSuperAdmin } from '@/lib/social/workspace/guard'
import { isWorkspacesEnabled, isWorkspaceOnboardingEnabled } from '@/lib/social/workspace/flags'
import { createWorkspace, getWorkspace, listActiveMembershipsForUser } from '@/lib/social/workspace/store'
import { isExplicitWorkspaceKind, NAHABER_WORKSPACE_ID, personalWorkspaceId, publisherWorkspaceId } from '@/lib/social/workspace/types'
import { db, readBody, storeResult, wsJson } from '@/lib/social/workspace/routeKit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await requireSignedInUser(request, { mutation: false })
  if ('response' in auth) return auth.response
  const uid = auth.user.uid
  const { resolveSocialActorForUid } = await import('@/lib/social/accounts/actor')
  const actor = await resolveSocialActorForUid(uid)
  if (!actor) return wsJson({ error: 'Giriş gerekli', code: 'unauthorized' }, 401)
  const items: Array<{ id: string; name: string; kind: string; role: string; source: 'legacy' | 'explicit'; isTest: boolean }> = []
  if (actor.central || actor.provinces.length > 0) {
    items.push({ id: NAHABER_WORKSPACE_ID, name: 'NaHaber (kurumsal)', kind: 'corporate', role: actor.central ? 'WORKSPACE_ADMIN' : 'SOCIAL_MEDIA_MANAGER', source: 'legacy', isTest: false })
  }
  for (const pid of new Set([...actor.publisherManage, ...actor.publisherPublish])) {
    items.push({ id: publisherWorkspaceId(pid), name: actor.publisherNames?.[pid] ?? pid, kind: 'publisher', role: actor.publisherManage.includes(pid) ? 'WORKSPACE_ADMIN' : 'CONTENT_EDITOR', source: 'legacy', isTest: false })
  }
  items.push({ id: personalWorkspaceId(uid), name: 'Kişisel hesaplarım', kind: 'personal', role: 'WORKSPACE_OWNER', source: 'legacy', isTest: false })
  if (isWorkspacesEnabled()) {
    const memberships = await listActiveMembershipsForUser(db(), uid)
    for (const m of memberships) {
      if (!actor.workspaceRoles?.[m.workspaceId]) continue // workspace inactive / expired
      const ws = await getWorkspace(db(), m.workspaceId)
      if (ws) items.push({ id: ws.id, name: ws.name, kind: ws.kind, role: m.role, source: 'explicit', isTest: ws.isTest })
    }
  }
  return wsJson({ workspaces: items, enabled: isWorkspacesEnabled(), onboarding: isWorkspaceOnboardingEnabled(), platformAdmin: await isPlatformSuperAdmin(uid) })
}

export async function POST(request: Request) {
  const auth = await requireSignedInUser(request, { mutation: true })
  if ('response' in auth) return auth.response
  if (!isWorkspacesEnabled()) return wsJson({ error: 'Özellik kapalı', code: 'feature_disabled' }, 404)
  if (!(await isPlatformSuperAdmin(auth.user.uid))) return wsJson({ error: 'Bu işlem için yetkiniz yok', code: 'forbidden' }, 403)
  const body = await readBody(request)
  if (!isExplicitWorkspaceKind(body.kind)) return wsJson({ error: 'Çalışma alanı türü geçersiz', code: 'invalid_kind' }, 400)
  if (body.kind === 'reviewer') return wsJson({ error: 'İnceleme alanı «Meta inceleyici erişimi» bölümünden açılır', code: 'invalid_kind' }, 400)
  const ownerUid = typeof body.ownerUid === 'string' && body.ownerUid.trim() ? body.ownerUid.trim() : auth.user.uid
  // Faz 02: only synthetic / test workspaces may be created (no real customer onboarding).
  if (!isWorkspaceOnboardingEnabled() && body.isTest !== true) {
    return wsJson({ error: 'Gerçek müşteri çalışma alanı açılışı kapalı; yalnız test çalışma alanı oluşturulabilir', code: 'onboarding_disabled' }, 403)
  }
  return storeResult(
    await createWorkspace(db(), {
      name: typeof body.name === 'string' ? body.name : '',
      kind: body.kind,
      ownerUid,
      createdBy: auth.user.uid,
      isTest: body.isTest === true,
    }),
  )
}
