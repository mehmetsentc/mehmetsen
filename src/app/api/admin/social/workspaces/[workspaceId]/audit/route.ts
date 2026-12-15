/** GET /api/admin/social/workspaces/[workspaceId]/audit — workspace audit trail (audit:view). */
import { requireWorkspace } from '@/lib/social/workspace/guard'
import { listWorkspaceAudit } from '@/lib/social/workspace/store'
import { db, wsJson, type Ctx } from '@/lib/social/workspace/routeKit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'audit:view', { mutation: false })
  if ('response' in g) return g.response
  return wsJson({ entries: await listWorkspaceAudit(db(), g.access.workspace.id, 100) })
}
