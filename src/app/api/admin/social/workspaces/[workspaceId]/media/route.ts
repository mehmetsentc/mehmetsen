/**
 * GET ?key=workspaces/<ws>/media/<asset>/<file> → short-lived signed read URL.
 * media:view + the key must be inside THIS workspace (authorizeMediaKey);
 * knowing a key of another workspace returns 404.
 */
import { requireWorkspace } from '@/lib/social/workspace/guard'
import { authorizeMediaKey, SIGNED_URL_TTL_MS } from '@/lib/social/workspace/media'
import { wsJson, type Ctx } from '@/lib/social/workspace/routeKit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'media:view', { mutation: false })
  if ('response' in g) return g.response
  const key = new URL(request.url).searchParams.get('key')
  if (!authorizeMediaKey(key, g.access.workspace.id)) return wsJson({ error: 'Dosya bulunamadı', code: 'not_found' }, 404)
  const { getAdminStorage } = await import('@/lib/firebase/admin')
  const file = getAdminStorage().bucket().file(key!)
  const [exists] = await file.exists()
  if (!exists) return wsJson({ error: 'Dosya bulunamadı', code: 'not_found' }, 404)
  const [url] = await file.getSignedUrl({ version: 'v4', action: 'read', expires: Date.now() + SIGNED_URL_TTL_MS })
  return wsJson({ url, expiresInSec: SIGNED_URL_TTL_MS / 1000 })
}
