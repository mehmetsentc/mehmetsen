/**
 * POST /api/admin/news/:id/reel-preview { template } → { image, label, reason }
 *
 * Seçilen kategori tasarımını bu haberin kendi başlığı ve görseliyle tek kare olarak çizer (videonun kapağını
 * çizen motor, renderDesignCover). Yalnız okur: dosya saklamaz, video ve ses üretmez, AI çağırmaz, paylaşmaz.
 * Tasarımı olmayan (ses / montaj) şablonlarda image null gelir; ekranda örnek kare kalır.
 */
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { reelTemplate, resolveTemplateId } from '@/lib/reels/reelTemplates'
import { renderDesignCover } from '@/lib/reels/reelCover'
import { reelSourceFromDoc } from '@/lib/reels/reelService'
import { requireActor } from '@/lib/social/accounts/connect/actorRoute'
import { json, readJsonBody } from '@/lib/social/accounts/connect/routeHelpers'
import { manualTargetsForNews } from '@/lib/social/accounts/manualTargets'
import { fetchImageAsJpegBuffer } from '@/lib/social/ogImageEmbed'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireActor(request, { mutation: true })
  if ('response' in auth) return auth.response
  const id = (await params).id
  if (!/^[A-Za-z0-9_-]{4,128}$/.test(id)) return json({ error: 'Haber bulunamadı', code: 'not_found' }, 404)
  const template = resolveTemplateId((await readJsonBody(request)).template)
  if (!template) return json({ error: 'Şablon bulunamadı', code: 'template_unknown' }, 400)
  const { design, label } = reelTemplate(template)
  if (!design) return json({ image: null, label, reason: 'Bu şablonun görünümü haberin kategorisinden gelir.' })
  const allowed = await manualTargetsForNews(auth.actor, id, ['reel'], Date.now())
  if (!allowed.ok) return json({ error: 'Bu haber için video hazırlanamıyor', code: allowed.code }, allowed.status)
  if (!allowed.options.length) return json({ error: 'Bu haber için paylaşım yetkiniz yok', code: 'forbidden' }, 403)
  const snap = await getAdminFirestore().collection(Collections.NEWS).doc(id).get()
  if (!snap.exists) return json({ error: 'Haber bulunamadı', code: 'not_found' }, 404)
  const d = snap.data() as Record<string, unknown>
  if (d.status !== 'published') return json({ error: 'Haber yayında değil', code: 'not_published' }, 409)
  const src = reelSourceFromDoc(d, { alwaysUseMedia: true })
  const image = src.imageUrl ? await fetchImageAsJpegBuffer(src.imageUrl).catch(() => null) : null
  if (!image) return json({ image: null, label, reason: 'Haberin görseli okunamadı.' })
  const jpg = await renderDesignCover({ design, headline: src.headline, summary: src.summary, category: src.category, breaking: src.breaking, place: src.place, image, sourceText: src.sourceText }).catch(() => null)
  return json({ image: jpg ? `data:image/jpeg;base64,${jpg.toString('base64')}` : null, label, reason: jpg ? null : 'Önizleme çizilemedi.' })
}
