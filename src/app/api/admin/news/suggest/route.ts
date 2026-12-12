/**
 * POST /api/admin/news/suggest — Haberler ekranı «AI önerisi»: il / ilçe / kategori önerisi.
 * Body: { items: [{ id, title, summary?, content?, categoryId?, citySlug?, districtSlug? }] } (en çok 60).
 * Haber motorunun konum kuralları (geoEngine) ve yerel alt kategori anahtar kelimeleri; ücretli model çağrısı
 * ve veritabanı okuması yok. Yalnız mevcut kayıttan farklı olan alanlar döner.
 *
 * KİLİT (Aralık 2026): item.lock = { category?, geo? } — editör o alanı elle değiştirdiyse ya da öneriyi
 * «Yoksay» dediyse haberin `suggestLock` alanı dolar ve o alan için bir daha öneri yapılmaz.
 * Var olan ili değiştirme önerisi yalnız yeni il BAŞLIKTA geçiyor ve mevcut il/ilçe başlıkta geçmiyorsa yapılır
 * (ör. «Finike'de… Bekir Bozdağ» haberine gövdedeki eski görev yeri yüzünden Şanlıurfa önerilmez).
 */
import { NextResponse } from 'next/server'
import { verifyCmsToken } from '@/lib/cmsAuthServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Suggestion = { citySlug?: string; city?: string; districtSlug?: string; district?: string; categoryId?: string; reasons: string[] }

const str = (v: unknown, max = 4000) => (typeof v === 'string' ? v.slice(0, max) : '')
/** Başlığı ve slug'ı aynı ASCII biçime getirir (karşılaştırma için). */
const fold = (t: string) =>
  ` ${t.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `
const slugIn = (hay: string, slug: string) => !!slug && hay.includes(` ${slug.replace(/-/g, ' ')}`)

export async function POST(request: Request) {
  const auth = await verifyCmsToken(request, 'news:read')
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = (await request.json().catch(() => ({}))) as { items?: unknown }
  const items = (Array.isArray(body.items) ? body.items : [])
    .slice(0, 60)
    .map((x) => (x && typeof x === 'object' ? (x as Record<string, unknown>) : {}))
    .filter((x) => typeof x.id === 'string' && typeof x.title === 'string')
  const [{ geoEngine }, { suggestYerelSubcategory }, learnedMod, { getAdminFirestore }] = await Promise.all([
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
      const lock = it.lock && typeof it.lock === 'object' ? (it.lock as Record<string, unknown>) : {}
      const lockCategory = !!lock.category
      const lockGeo = !!lock.geo
      const titleF = fold(title)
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
      const geoAllowed = !lockGeo && (!curCity || yerelCat)
      // Var olan il yalnız güçlü kanıtla değişir: yeni il başlıkta, mevcut il/ilçe başlıkta değil
      const cityChangeOk = !curCity || (slugIn(titleF, geo.citySlug ?? '') && !slugIn(titleF, curCity) && !slugIn(titleF, curDistrict))
      if (geoAllowed && cityChangeOk && geo.citySlug && geo.citySlug !== curCity) {
        s.citySlug = geo.citySlug
        s.city = geo.city ?? geo.citySlug
        s.reasons.push(curCity ? 'Metindeki yer başka il' : 'Metinde il geçiyor')
      }
      const targetCity = s.citySlug ?? curCity
      // Var olan ilçe başlıkta geçiyorsa değiştirilmez
      const districtChangeOk = !curDistrict || !slugIn(titleF, curDistrict)
      if (geoAllowed && districtChangeOk && geo.districtSlug && geo.districtSlug !== curDistrict && (!targetCity || geo.citySlug === targetCity)) {
        s.districtSlug = geo.districtSlug
        s.district = geo.district ?? geo.districtSlug
        s.reasons.push('Metinde ilçe geçiyor')
      }
      if (!lockCategory && (yerelCat || (!categoryId && targetCity))) {
        const sub = suggestYerelSubcategory(categoryId, title, `${summary} ${content}`)
        if (sub) {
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
