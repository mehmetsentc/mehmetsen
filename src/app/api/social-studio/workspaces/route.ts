/**
 * GET — kullanıcının AÇIK (müşteri) çalışma alanları. Yalnız doğrulanmış, etkin
 * üyelikler; CMS rolünden türetilen NaHaber alanları burada listelenmez.
 */
import { hasCmsRole, requireSignedInUser } from '@/lib/social/workspace/guard'
import { isStudioReachable, isTikTokCustomerPublishingEnabled, isWorkspacesEnabled, publishOpen } from '@/lib/social/workspace/flags'
import { loadReviewerGate } from '@/lib/social/workspace/reviewerGate'
import { getWorkspace, isWorkspaceUsable, listActiveMembershipsForUser } from '@/lib/social/workspace/store'
import { WORKSPACE_ROLE_PERMISSIONS } from '@/lib/social/workspace/permissions'
import { db, wsJson } from '@/lib/social/workspace/routeKit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await requireSignedInUser(request, { mutation: false })
  if ('response' in auth) return auth.response
  if (!isStudioReachable()) return wsJson({ error: 'Özellik kapalı', code: 'feature_disabled' }, 404)
  const memberships = (await listActiveMembershipsForUser(db(), auth.user.uid)).slice(0, 50)
  const rows = await Promise.all(
    memberships.map(async (m) => {
      const ws = await getWorkspace(db(), m.workspaceId)
      if (ws?.kind !== 'reviewer') return { m, ws: isWorkspacesEnabled() ? ws : null, gate: null }
      const gate = await loadReviewerGate(db(), ws, auth.user.uid)
      return { m, ws: gate && !(await hasCmsRole(auth.user.uid)) ? ws : null, gate }
    }),
  )
  const workspaces = rows.flatMap(({ m, ws, gate }) =>
    isWorkspaceUsable(ws)
      ? [{ id: ws.id, name: ws.name, kind: ws.kind, logoUrl: ws.logoUrl, isTest: ws.isTest, expiresAt: m.expiresAt ?? ws.expiresAt, role: m.role, publishOpen: publishOpen(ws, gate), tiktokOpen: isTikTokCustomerPublishingEnabled(), approvalRequired: ws.settings.requirePublishApproval, timezone: ws.settings.timezone, permissions: WORKSPACE_ROLE_PERMISSIONS[m.role] }]
      : [],
  )
  return wsJson({ workspaces })
}
