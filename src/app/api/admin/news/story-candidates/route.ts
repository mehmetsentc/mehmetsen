/**
 * OLAYIN ÖNCEKİ HABERLERİ — öneri (10 Ara 2026).
 * «Haberi Düzenle» penceresi bu haberin daha önce yayımlanmış aynı olay haberlerini sorar;
 * pipeline'ın gelişme tespitiyle aynı kural (aynı il / kategori, son 30 gün, ayırt edici ortak kelime).
 * Maliyet: tek sınırlı sorgu (en çok 40 haber, yalnız başlık / özet / tarih alanları).
 */
import { NextResponse } from 'next/server'
import { verifyCmsToken } from '@/lib/cmsAuthServer'
import { fetchRelatedNewsCandidates } from '@/lib/ai/editorial/editorPastNews'
import { pickRelatedNews } from '@/lib/ai/editorial/followUp'

export async function POST(request: Request) {
  const auth = await verifyCmsToken(request, 'news:read', { scopeAware: true })
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  let body: { selfId?: string; title?: string; body?: string; categoryId?: string; citySlug?: string; publishedAt?: number | string | null }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }
  const title = String(body.title ?? '').trim().slice(0, 300)
  const text = String(body.body ?? '').trim().slice(0, 3000)
  if (title.length < 8) return NextResponse.json({ items: [] })
  const pub = typeof body.publishedAt === 'number' ? body.publishedAt : body.publishedAt ? Date.parse(String(body.publishedAt)) : NaN
  // yayımlanmış haberde «şimdi» = kendi yayın anı: yalnız ondan ÖNCEKİ haberler aday olur
  const now = Number.isFinite(pub) ? pub : Date.now()
  const candidates = await fetchRelatedNewsCandidates({
    citySlug: body.citySlug?.trim() || null,
    categoryId: body.categoryId?.trim() || null,
    limit: 40,
  }).catch(() => [])
  const selfId = String(body.selfId ?? '')
  const items = pickRelatedNews(
    candidates.filter((c) => c.id !== selfId),
    { title, body: text, now },
    5,
  ).map((r) => ({ id: r.id, title: r.title, slug: r.slug ?? null, publishedAt: r.publishedAt, summary: r.summary, similarity: r.similarity }))
  return NextResponse.json({ items })
}
