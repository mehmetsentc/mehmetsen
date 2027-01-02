/**
 * POST /api/admin/news/:id/story-preview { headline?, summary? } → { headline, summary, image, reason }
 *
 * Hikâyenin yayında kullanılan kartını (renderNahaberThemeCard) aynı metin kurallarıyla çizer ve JPEG'i döner.
 * Yalnız okur: depoya dosya koymaz, habere yazmaz, paylaşmaz, AI çağırmaz. Yetki elle paylaşımla aynıdır.
 * Kart bu temada çizilemiyorsa image null gelir; benzer bir görsel uydurulmaz.
 */
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { requireActor } from '@/lib/social/accounts/connect/actorRoute'
import { json, readJsonBody } from '@/lib/social/accounts/connect/routeHelpers'
import { manualTargetsForNews } from '@/lib/social/accounts/manualTargets'
import { overlayHeadlineFromTitle } from '@/lib/social/feedCaption'
import { renderNahaberThemeCard } from '@/lib/social/nahaberCard'
import { normalizeAbsoluteImageUrl } from '@/lib/social/ogImageEmbed'
import { extractImageUrl } from '@/lib/social/publishOneSocial'
import { storyPreviewSummary } from '@/lib/social/storyPreview'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireActor(request, { mutation: true })
  if ('response' in auth) return auth.response
  const id = (await params).id
  if (!/^[A-Za-z0-9_-]{4,128}$/.test(id)) return json({ error: 'Haber bulunamadı', code: 'not_found' }, 404)
  const allowed = await manualTargetsForNews(auth.actor, id, ['story'], Date.now())
  if (!allowed.ok) return json({ error: 'Bu haber için hikâye hazırlanamıyor', code: allowed.code }, allowed.status)
  // Hesabı olmayan üye taslak haberin metnini ve görselini buradan okuyamasın
  if (!allowed.options.length) return json({ error: 'Bu haber için paylaşım yetkiniz yok', code: 'forbidden' }, 403)
  const snap = await getAdminFirestore().collection(Collections.NEWS).doc(id).get()
  if (!snap.exists) return json({ error: 'Haber bulunamadı', code: 'not_found' }, 404)
  const d = snap.data() as Record<string, unknown>
  if (d.status !== 'published') return json({ error: 'Haber yayında değil', code: 'not_published' }, 409)
  const body = await readJsonBody(request)
  const title = text(d.title, 300)
  const headline = text(body.headline, 160) || overlayHeadlineFromTitle(title)
  const summary = storyPreviewSummary(text(body.summary, 400) || text(d.socialStorySummary, 400), d)
  const cover = extractImageUrl(d)
  if (!cover) return json({ headline, summary, image: null, reason: 'Haberde kapak görseli yok.' })
  const categoryId = typeof d.categoryId === 'string' ? d.categoryId : String(d.category || 'gundem')
  const jpg = await renderNahaberThemeCard(id, normalizeAbsoluteImageUrl(cover) || cover, 'story', {
    title: headline,
    summary,
    categoryId,
    isBreaking: d.isBreaking === true || categoryId === 'son-dakika',
  })
  return json({ headline, summary, image: jpg ? `data:image/jpeg;base64,${jpg.toString('base64')}` : null, reason: jpg ? null : 'Hikâye görseli çizilemedi.' })
}
