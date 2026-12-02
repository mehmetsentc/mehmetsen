/**
 * POST /api/admin/news/{id}/reel-video { videoItemId: string | null }
 *
 * Haberin videosu YouTube / dış oynatıcıdaysa editör videonun dosyasını Video Kütüphanesi'ne
 * yükler (hakları onaylı: OWNED / LICENSED / PARTNER) ve burada habere bağlar. Reels stüdyosu
 * ve otomatik paylaşım bundan sonra bu dosyayı kullanır. null = bağlantıyı kaldırır.
 */
import { FieldValue } from 'firebase-admin/firestore'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { json, readJsonBody, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { writeSocialAudit } from '@/lib/social/accounts/audit'
import { libraryVideoForReel } from '@/lib/reels/libraryVideo'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(request: Request, { params }: Ctx) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const { id } = await params
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(id)) return json({ error: 'Haber kimliği geçersiz', code: 'invalid' }, 400)
  const body = await readJsonBody(request)
  const ref = getAdminFirestore().collection(Collections.NEWS).doc(id)
  const snap = await ref.get()
  if (!snap.exists) return json({ error: 'Haber bulunamadı', code: 'not_found' }, 404)
  const before = (snap.data() as Record<string, unknown>).reelVideoItemId ?? null
  if (body.videoItemId === null) {
    await ref.update({ reelVideoItemId: FieldValue.delete(), reelVideoTitle: FieldValue.delete(), reelVideoBy: FieldValue.delete(), reelVideoAt: FieldValue.delete() })
    await writeSocialAudit({ actorId: auth.ctx.uid, action: 'news.reel_video.bind', entityType: 'news', entityId: id, before: { videoItemId: before }, after: { videoItemId: null } })
    return json({ ok: true, videoItemId: null })
  }
  if (typeof body.videoItemId !== 'string') return json({ error: 'videoItemId gerekli', code: 'invalid' }, 400)
  const lv = await libraryVideoForReel(body.videoItemId)
  if ('error' in lv) return json({ error: lv.error, code: 'video' }, 422)
  await ref.update({ reelVideoItemId: body.videoItemId, reelVideoTitle: lv.title.slice(0, 120), reelVideoBy: auth.ctx.uid, reelVideoAt: Date.now() })
  await writeSocialAudit({ actorId: auth.ctx.uid, action: 'news.reel_video.bind', entityType: 'news', entityId: id, before: { videoItemId: before }, after: { videoItemId: body.videoItemId } })
  return json({ ok: true, videoItemId: body.videoItemId, title: lv.title })
}
