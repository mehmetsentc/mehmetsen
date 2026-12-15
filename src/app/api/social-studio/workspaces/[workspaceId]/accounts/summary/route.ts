/** GET — hesap sayaçları (toplama sorgusu, alan başına 60 sn önbellek). */
import { requireWorkspace } from '@/lib/social/workspace/guard'
import { db, wsJson, type Ctx } from '@/lib/social/workspace/routeKit'
import { SOCIAL_ACCOUNT_PLATFORMS } from '@/lib/social/accounts/types'
import { workspaceAccountCounts } from '@/lib/social/studio/accountPages'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'accounts:view', { mutation: false })
  if ('response' in g) return g.response
  return wsJson({ counts: await workspaceAccountCounts(db(), g.access.workspace.id, SOCIAL_ACCOUNT_PLATFORMS) })
}
