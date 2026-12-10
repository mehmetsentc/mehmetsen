/**
 * ŞABLON ÖNERİ MOTORU (9 Ara 2026) — saf modül (istemci + sunucu + test).
 *
 * Editörün paylaşımda seçtiği şablon kategori ve il bazında kaydedilir (templatePrefsStore).
 * Galeride «Bu haber için» bölümü şu puanla sıralanır:
 *   1. Kural (defaultTemplateFor): haberin kategorisi / son dakika / hassasiyet / malzeme  → +3
 *   2. Aynı kategoride geçmiş seçimler (30 gün yarı ömürle eskir)                            → en çok +4
 *   3. Aynı ilde geçmiş seçimler                                                              → en çok +3
 *   4. Şablon yapısı malzemeye uyuyor mu: video ister ama video yok → elenir; çok fotoğraf
 *      → slayt şablonları, ses içeren video → orijinal ses şablonları küçük artı alır
 * Konum (81 İl) kuraldan hiç önerilmez; yalnız editör onu o kategori ya da ilde en az iki kez
 * seçtiyse geçmişten gelir. Hassas haberde yalnız Kategori Kartı (ağır olay görüntüsü yok).
 */
import { defaultTemplateFor } from './reelTemplates'
import { lookIdFor } from './categoryLook'
import { GALLERY_ITEMS, type GalleryId, type GalleryItem } from './templateGallery'
import { kalipById, kalipsForNews } from './kalipCatalog'

/** Bir şablonun bir anahtardaki (kategori ya da il) kullanımı. */
export type UseStat = { n: number; at: number }
/** Firestore belgesi: cat.{kategori}.{şablon}, place.{il}.{şablon} */
export type TemplatePrefs = {
  cat?: Record<string, Record<string, UseStat>>
  place?: Record<string, Record<string, UseStat>>
}

export type SuggestNews = {
  videos: number
  photos: number
  categoryId?: string | null
  /** haberin ili / ilçesi (news.city) */
  city?: string | null
  breaking?: boolean
  sensitive?: boolean
  /** spor tasarımı seçimi (skor → Maç Sonucu, analiz → Futbol Analiz) */
  headline?: string | null
  /** kalıp şablonu alt türü için (ör. «gol», «deprem büyüklüğü») */
  summary?: string | null
}

export type Suggestion = { id: GalleryId; score: number; reasons: string[] }

const HALF_LIFE_MS = 30 * 24 * 3600 * 1000
const MIN_HISTORY_FOR_KONUM = 2

const fold = (s: string) =>
  s
    .toLocaleLowerCase('tr-TR')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ı/g, 'i')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

/** Kategori anahtarı: alt kategoriler türüne toplanır (yerel-asayiş → asayis, spor-futbol → spor). */
export function prefCategoryKey(categoryId: string | null | undefined): string {
  return lookIdFor(categoryId)
}

/** İl anahtarı: «İlkadım», «Samsun» gibi değerler sade harfe; boşsa null. */
export function prefPlaceKey(city: string | null | undefined): string | null {
  const k = fold(city ?? '').slice(0, 40)
  return k || null
}

/** Kaydedilecek şablon kimliği mi? («auto» kaydedilmez — editör seçmedi) */
export function isRecordableTemplate(id: string | null | undefined): id is Exclude<GalleryId, 'auto'> {
  return !!id && id !== 'auto' && GALLERY_ITEMS.some((g) => g.id === id)
}

/** Yarı ömürle eskiyen kullanım ağırlığı. */
export function decayedWeight(s: UseStat | undefined, now: number): number {
  if (!s || !(s.n > 0)) return 0
  const age = Math.max(0, now - (s.at || 0))
  return s.n * Math.pow(0.5, age / HALF_LIFE_MS)
}

const LABEL = new Map(GALLERY_ITEMS.map((g) => [g.id, g.label]))
const SLIDESHOW = new Set<GalleryId>(['standart', 'akis', 'kartpostal', 'rota', 'kesif', 'altyazili', 'akis_muzikli'])
const ORIGINAL = new Set<GalleryId>(['orijinal', 'altyazili_orijinal', 'temiz_orijinal', 'sahadan'])

/** Galerideki şablonları bu haber için puanlar; en iyi `limit` öneriyi döner («auto» hariç). */
export function suggestTemplates(news: SuggestNews, prefs: TemplatePrefs | null | undefined, now = Date.now(), limit = 3): Suggestion[] {
  const rule = defaultTemplateFor(news).template
  if (news.sensitive) return [{ id: 'kart', score: 10, reasons: ['Hassas haber: olay görüntüsü yerine Kategori Kartı'] }]
  const catKey = prefCategoryKey(news.categoryId)
  const placeKey = prefPlaceKey(news.city)
  const catUse = prefs?.cat?.[catKey] ?? {}
  const placeUse = placeKey ? (prefs?.place?.[placeKey] ?? {}) : {}
  const catTotal = Object.values(catUse).reduce((a, s) => a + decayedWeight(s, now), 0)
  const placeTotal = Object.values(placeUse).reduce((a, s) => a + decayedWeight(s, now), 0)
  // KALIP ŞABLONLARI (10 Ara 2026): haberin alt türüne uyan kategori şablonları (+2), yalnız kategoriye uyanlar (+0.6)
  const kalip = new Map(kalipsForNews({ categoryId: news.categoryId, headline: news.headline, summary: news.summary }).map((k) => [k.def.id as string, k]))
  const out: Suggestion[] = []
  for (const it of GALLERY_ITEMS as GalleryItem[]) {
    if (it.id === 'auto') continue
    if (it.needsVideo && news.videos < 1) continue
    if (news.videos + news.photos < 1 && it.id !== 'kart' && it.id !== 'teknoloji') continue
    const reasons: string[] = []
    let score = 0
    if (it.id === rule && it.id !== 'konum') {
      score += 3
      reasons.push(news.breaking ? 'Son dakika kuralı' : 'Kategori kuralı')
    }
    const cn = catUse[it.id]?.n ?? 0
    const cw = decayedWeight(catUse[it.id], now)
    if (cw > 0 && catTotal > 0) {
      score += 4 * (cw / catTotal) * Math.min(1, catTotal / 3)
      reasons.push(`Bu kategoride ${cn} kez seçtiniz`)
    }
    const pn = placeUse[it.id]?.n ?? 0
    const pw = decayedWeight(placeUse[it.id], now)
    if (pw > 0 && placeTotal > 0) {
      score += 3 * (pw / placeTotal) * Math.min(1, placeTotal / 2)
      reasons.push(`Bu ilde ${pn} kez seçtiniz`)
    }
    const km = kalip.get(it.id)
    if (km) {
      score += km.subMatch ? 2 : 0.6
      reasons.push(km.subMatch ? `Haberin türüne uygun: ${km.def.subLabel}` : 'Haberin kategorisine uygun')
    } else if (kalipById(it.id) && score <= 0) continue
    if (it.id === 'konum' && cn + pn < MIN_HISTORY_FOR_KONUM) continue
    if (score <= 0) continue
    // yapı uyumu: yalnız zaten aday olan şablonlara küçük artı (tek başına öneri yapmaz)
    if (news.photos >= 3 && SLIDESHOW.has(it.id)) {
      score += 0.5
      reasons.push(`${news.photos} fotoğraf slayta uygun`)
    }
    if (news.videos > 0 && ORIGINAL.has(it.id)) {
      score += 0.5
      reasons.push('Haberin videosu var')
    }
    if (news.breaking && it.id === 'sondakika') score += 1
    out.push({ id: it.id, score, reasons })
  }
  // kural şablonu her zaman listede (malzemesi uyuyorsa); geçmiş yoksa tek öneri o olur
  if (!out.some((s) => s.id === rule) && rule !== 'konum') out.push({ id: rule, score: 0.1, reasons: ['Kategori kuralı'] })
  return out.sort((a, b) => b.score - a.score || String(a.id).localeCompare(String(b.id))).slice(0, limit)
}

export const suggestionLabel = (id: GalleryId): string => LABEL.get(id) ?? String(id)
