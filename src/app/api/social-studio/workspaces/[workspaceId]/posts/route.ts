/** GET ?state=&platform=&account=&cursor= — Gönderi Merkezi listesi (workspace:view). */
import { requireWorkspace } from '@/lib/social/workspace/guard'
import { db, wsJson, type Ctx } from '@/lib/social/workspace/routeKit'
import { listPosts, parsePostFilter } from '@/lib/social/studio/posts'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'workspace:view', { mutation: false })
  if ('response' in g) return g.response
  const f = parsePostFilter(new URL(request.url).searchParams)
  if (!f) return wsJson({ error: 'Süzgeç geçersiz', code: 'invalid_filter' }, 400)
  return wsJson(await listPosts(db(), g.access.workspace.id, f))
}
