/**
 * POST /api/admin/news/suggest — Haberler ekranı «AI önerisi»: il / ilçe / kategori önerisi.
 * Body: { items: [{ id, title, summary?, content?, categoryId?, citySlug?, districtSlug? }] } (en çok 60).
 * Haber motorunun konum kuralları (geoEngine) ve yerel alt kategori anahtar kelimeleri; ücretli model çağrısı
 * ve veritabanı okuması yok. Yalnız mevcut kayıttan farklı olan alanlar döner.
 */
import { NextResponse } from 'next/server'
import { verifyCmsToken } from '@/lib/cmsAuthServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Suggestion = { citySlug?: string; city?: string; districtSlug?: string; district?: string; categoryId?: string; reasons: string[] }

const str = (v: unknown, max = 4000) => (typeof v === 'string' ? v.slice(0, max) : '')

export async function POST(request: Request) {
  const auth = await verifyCmsToken(request, 'news:read')
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = (await request.json().catch(() => ({}))) as { items?: unknown }
  const items = (Array.isArray(body.items) ? body.items : [])
    .slice(0, 60)
    .map((x) => (x && typeof x === 'object' ? (x as Record<string, unknown>) : {}))
    .filter((x) => typeof x.id === 'string' && typeof x.title === 'string')
  const [{ geoEngine }, { inferYerelSubcategoryFromText }, learnedMod, { getAdminFirestore }] = await Promise.all([
    import('@/services/newsroom/geoEngine'),
    import('@/lib/news/yerelKeywordSubcategory'),
    import('@/lib/ai/feedback/learnedGeo'),
    import('@/lib/firebase/admin'),
  ])
  // Gölge editör: editörün reddettiği ilçeler (Yoksay / elle silme) bir daha önerilmez
  const blocked = await learnedMod.loadBlockedDistricts(getAdminFirestore()).catch(() => new Set<string>())
  const out: Record<string, Suggestion> = {}
  for (const it of items) {
    try {
      const title = str(it.title, 300)
      const summary = str(it.summary, 1200)
      const content = str(it.content).replace(/<[^>]+>/g, ' ')
      const categoryId = str(it.categoryId, 80)
      const curCity = str(it.citySlug, 60)
      const curDistrict = str(it.districtSlug, 80)
      const evidenceText = [title, summary, content].join('\n')
      const geo = learnedMod.applyLearnedGeo(
        geoEngine.enrich(
          { title, description: content, summary, city: null, district: null, country: 'Türkiye', categoryId, tags: [] } as never,
          [],
          { categoryId, evidenceText },
        ),
        blocked,
        evidenceText,
      ).geo
      const s: Suggestion = { reasons: [] }
      const yerelCat = categoryId === 'yerel-haber' || categoryId.startsWith('yerel-')
      // Ulusal kategoride il zaten seçiliyse (ör. kupa maçları, birden çok il geçen haber) il / ilçe önerilmez
      const geoAllowed = !curCity || yerelCat
      if (geoAllowed && geo.citySlug && geo.citySlug !== curCity) {
        s.citySlug = geo.citySlug
        s.city = geo.city ?? geo.citySlug
        s.reasons.push(curCity ? 'Metindeki yer başka il' : 'Metinde il geçiyor')
      }
      const targetCity = s.citySlug ?? curCity
      if (geoAllowed && geo.districtSlug && geo.districtSlug !== curDistrict && (!targetCity || geo.citySlug === targetCity)) {
        s.districtSlug = geo.districtSlug
        s.district = geo.district ?? geo.districtSlug
        s.reasons.push('Metinde ilçe geçiyor')
      }
      if (yerelCat || (!categoryId && targetCity)) {
        const sub = inferYerelSubcategoryFromText(title, `${summary} ${content}`)
        if (sub && sub !== categoryId) {
          s.categoryId = sub
          s.reasons.push('Konu anahtar kelimeleri')
        }
      }
      if (s.citySlug || s.districtSlug || s.categoryId) out[String(it.id)] = s
    } catch {
      // tek haberin hatası diğerlerini etkilemez
    }
  }
  return NextResponse.json({ suggestions: out }, { headers: { 'Cache-Control': 'no-store' } })
}
