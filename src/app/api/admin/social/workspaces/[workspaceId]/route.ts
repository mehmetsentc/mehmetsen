/** GET/PATCH /api/admin/social/workspaces/[workspaceId] — profile (name, logo). */
import { requireWorkspace } from '@/lib/social/workspace/guard'
import { updateWorkspaceProfile } from '@/lib/social/workspace/store'
import { WORKSPACE_ROLE_PERMISSIONS } from '@/lib/social/workspace/permissions'
import { db, readBody, storeResult, wsJson, type Ctx } from '@/lib/social/workspace/routeKit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'workspace:view', { mutation: false })
  if ('response' in g) return g.response
  const { workspace, role } = g.access
  return wsJson({ workspace, role, permissions: WORKSPACE_ROLE_PERMISSIONS[role] })
}

export async function PATCH(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'workspace:manage', { mutation: true })
  if ('response' in g) return g.response
  return storeResult(await updateWorkspaceProfile(db(), g.access.workspace.id, g.access.uid, await readBody(request)))
}
