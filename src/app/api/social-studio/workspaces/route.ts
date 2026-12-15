/**
 * GET — kullanıcının AÇIK (müşteri) çalışma alanları. Yalnız doğrulanmış, etkin
 * üyelikler; CMS rolünden türetilen NaHaber alanları burada listelenmez.
 */
import { requireSignedInUser } from '@/lib/social/workspace/guard'
import { isWorkspacesEnabled, publishOpen } from '@/lib/social/workspace/flags'
import { getWorkspace, isWorkspaceUsable, listActiveMembershipsForUser } from '@/lib/social/workspace/store'
import { WORKSPACE_ROLE_PERMISSIONS } from '@/lib/social/workspace/permissions'
import { db, wsJson } from '@/lib/social/workspace/routeKit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await requireSignedInUser(request, { mutation: false })
  if ('response' in auth) return auth.response
  if (!isWorkspacesEnabled()) return wsJson({ error: 'Özellik kapalı', code: 'feature_disabled' }, 404)
  const memberships = (await listActiveMembershipsForUser(db(), auth.user.uid)).slice(0, 50)
  const rows = await Promise.all(memberships.map(async (m) => ({ m, ws: await getWorkspace(db(), m.workspaceId) })))
  const workspaces = rows.flatMap(({ m, ws }) =>
    isWorkspaceUsable(ws)
      ? [{ id: ws.id, name: ws.name, kind: ws.kind, logoUrl: ws.logoUrl, isTest: ws.isTest, expiresAt: m.expiresAt ?? ws.expiresAt, role: m.role, publishOpen: publishOpen(ws), approvalRequired: ws.settings.requirePublishApproval, permissions: WORKSPACE_ROLE_PERMISSIONS[m.role] }]
      : [],
  )
  return wsJson({ workspaces })
}
