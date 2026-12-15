/** GET 5 dakikalık imzalı adres (media:view) · DELETE (media:delete). Başka alanın dosyası «yok» yanıtı alır. */
import { getAdminStorage } from '@/lib/firebase/admin'
import { requireWorkspace } from '@/lib/social/workspace/guard'
import { db, storeResult } from '@/lib/social/workspace/routeKit'
import { deleteMedia, signMedia } from '@/lib/social/studio/media'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ workspaceId: string; assetId: string }> }

export async function GET(request: Request, { params }: Ctx) {
  const { workspaceId, assetId } = await params
  const g = await requireWorkspace(request, workspaceId, 'media:view', { mutation: false })
  if ('response' in g) return g.response
  return storeResult(await signMedia(db(), getAdminStorage().bucket(), g.access.workspace.id, assetId))
}

export async function DELETE(request: Request, { params }: Ctx) {
  const { workspaceId, assetId } = await params
  const g = await requireWorkspace(request, workspaceId, 'media:delete', { mutation: true })
  if ('response' in g) return g.response
  return storeResult(await deleteMedia(db(), getAdminStorage().bucket(), { workspaceId: g.access.workspace.id, actorUid: g.access.uid, id: assetId }))
}
