/** PATCH /api/admin/social/workspaces/[workspaceId]/settings — security & data-processing settings. */
import { requireWorkspace } from '@/lib/social/workspace/guard'
import { roleAllows } from '@/lib/social/workspace/permissions'
import { updateWorkspaceSettings } from '@/lib/social/workspace/store'
import { allowedInboxProviders } from '@/lib/social/inbox/aiPolicy'
import { db, readBody, storeResult, type Ctx } from '@/lib/social/workspace/routeKit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function PATCH(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'workspace:settings', { mutation: true })
  if ('response' in g) return g.response
  return storeResult(
    await updateWorkspaceSettings(db(), g.access.workspace.id, g.access.uid, roleAllows(g.access.role, 'ai:policy'), await readBody(request), allowedInboxProviders()),
  )
}
