/** GET içerikler (workspace:view) · POST taslak (content:draft). */
import { requireWorkspace } from '@/lib/social/workspace/guard'
import { db, readBody, storeResult, wsJson, type Ctx } from '@/lib/social/workspace/routeKit'
import { listContent, saveContent } from '@/lib/social/studio/content'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'workspace:view', { mutation: false })
  if ('response' in g) return g.response
  return wsJson({ content: await listContent(db(), g.access.workspace.id) })
}

export async function POST(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'content:draft', { mutation: true })
  if ('response' in g) return g.response
  return storeResult(await saveContent(db(), { workspaceId: g.access.workspace.id, actorUid: g.access.uid, raw: await readBody(request) }))
}
