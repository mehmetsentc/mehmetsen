/** GET medya listesi (media:view) · POST çok parçalı yükleme (media:upload, en çok 25 MB). */
import { getAdminStorage } from '@/lib/firebase/admin'
import { requireWorkspace } from '@/lib/social/workspace/guard'
import { db, storeResult, wsJson, type Ctx } from '@/lib/social/workspace/routeKit'
import { listMedia, STUDIO_UPLOAD_MAX, uploadMedia } from '@/lib/social/studio/media'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'media:view', { mutation: false })
  if ('response' in g) return g.response
  return wsJson(await listMedia(db(), g.access.workspace.id, new URL(request.url).searchParams.get('cursor')))
}

export async function POST(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'media:upload', { mutation: true })
  if ('response' in g) return g.response
  // Gövde belleğe alınmadan önce boyut denetimi; uzunluk bildirmeyen istek kabul edilmez.
  const length = Number(request.headers.get('content-length') ?? NaN)
  if (!Number.isFinite(length)) return wsJson({ error: 'Dosya boyutu bildirilmedi', code: 'length_required' }, 411)
  if (length > STUDIO_UPLOAD_MAX + 64 * 1024) return wsJson({ error: 'Dosya 25 MB sınırını aşıyor', code: 'too_large' }, 413)
  const file = await request.formData().then((f) => f.get('file'), () => null)
  if (!(file instanceof File)) return wsJson({ error: 'Dosya bulunamadı', code: 'invalid' }, 400)
  const bytes = new Uint8Array(await file.arrayBuffer())
  return storeResult(await uploadMedia(db(), getAdminStorage().bucket(), { workspaceId: g.access.workspace.id, actorUid: g.access.uid, fileName: file.name, bytes }))
}
