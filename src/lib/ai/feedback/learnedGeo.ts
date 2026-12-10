/**
 * Gölge editör — konum düzeltmelerinden ÖĞRENME.
 *
 * Editör bir ilçe önerisini «Yoksay» dediğinde ya da AI haberindeki ilçeyi silip/değiştirdiğinde
 * o ilçe bir «ret» alır; öneriyi uyguladığında «kabul» alır. Ret ≥ 2 ve ret > 2 × kabul olunca
 * ilçe öğrenilmiş kural olur: konum motoru o ilçeyi yalnızca açık «X ilçesi» kanıtıyla kabul eder,
 * il de yalnızca o ilçeden çıkarıldıysa (metinde il geçmiyorsa) düşer.
 * Örnek: «9 Aralık» → Iğdır/Aralık iki kez reddedilince bir daha önerilmez.
 *
 * Kayıt: Firestore `aiLearned/geo` (yalnız sunucu yazar). Model yeniden eğitilmez; kural dosyası büyür.
 */
import { FieldValue, type Firestore } from 'firebase-admin/firestore'
import { DISTRICT_DISPLAY_NAMES, DISTRICT_TO_PROVINCE_SLUG } from '@/constants/cities'

export const LEARNED_GEO_COLLECTION = 'aiLearned'
export const LEARNED_GEO_DOC = 'geo'
export const LEARN_MIN_REJECTS = 2

export type GeoFeedbackKind = 'reject' | 'accept'
export interface DistrictCounts {
  rejected?: number
  accepted?: number
}
export interface LearnedGeoDoc {
  districts?: Record<string, DistrictCounts>
}

const SLUG_RE = /^[a-z0-9-]{2,60}$/

export function isLearnableDistrict(slug: string): boolean {
  return SLUG_RE.test(slug) && Boolean(DISTRICT_TO_PROVINCE_SLUG[slug])
}

/** Öğrenilmiş (engellenen) ilçeler — saf fonksiyon. */
export function blockedDistrictsOf(doc: LearnedGeoDoc | null | undefined): Set<string> {
  const out = new Set<string>()
  for (const [slug, c] of Object.entries(doc?.districts ?? {})) {
    const r = Number(c?.rejected) || 0
    const a = Number(c?.accepted) || 0
    if (r >= LEARN_MIN_REJECTS && r > 2 * a) out.add(slug)
  }
  return out
}

/** Fire-and-forget; hata akışı engellemez. */
export async function recordDistrictFeedback(db: Firestore, slug: string, kind: GeoFeedbackKind): Promise<boolean> {
  if (!isLearnableDistrict(slug)) return false
  try {
    await db
      .collection(LEARNED_GEO_COLLECTION)
      .doc(LEARNED_GEO_DOC)
      .set(
        {
          districts: { [slug]: { [kind === 'reject' ? 'rejected' : 'accepted']: FieldValue.increment(1) } },
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      )
    cache = null
    return true
  } catch (err) {
    console.warn('[learnedGeo] yazılamadı', err instanceof Error ? err.message : err)
    return false
  }
}

let cache: { at: number; blocked: Set<string> } | null = null
const TTL_MS = 10 * 60 * 1000

export async function loadBlockedDistricts(db: Firestore): Promise<Set<string>> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.blocked
  try {
    const snap = await db.collection(LEARNED_GEO_COLLECTION).doc(LEARNED_GEO_DOC).get()
    cache = { at: Date.now(), blocked: blockedDistrictsOf(snap.data() as LearnedGeoDoc | undefined) }
  } catch {
    cache = { at: Date.now(), blocked: cache?.blocked ?? new Set() }
  }
  return cache.blocked
}

/** Testler için. */
export function resetLearnedGeoCache(): void {
  cache = null
}

function norm(s: string): string {
  return s
    .toLocaleLowerCase('tr-TR')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function hasIlceEvidence(text: string, slug: string): boolean {
  const name = norm(DISTRICT_DISPLAY_NAMES[slug] ?? slug)
  return new RegExp(`(?<![a-z0-9])${esc(name)}\\s+ilce`).test(norm(text))
}

function hasProvinceEvidence(text: string, provinceSlug: string): boolean {
  const t = norm(text)
  const p = esc(provinceSlug.replace(/-/g, ' '))
  return new RegExp(`(?<![a-z0-9])${p}(?:['’]?(?:da|de|ta|te|dan|den|tan|ten|nin|nun|in|un|a|e)|\\s+ili)?(?![a-z0-9])`).test(t)
}

export interface GeoLike {
  city: string | null
  district: string | null
  citySlug: string
  districtSlug: string
}

/**
 * Öğrenilmiş kuralı konum sonucuna uygular. `learned` boş değilse neyin düştüğünü söyler.
 */
export function applyLearnedGeo<T extends GeoLike>(
  geo: T,
  blocked: ReadonlySet<string>,
  evidenceText: string,
): { geo: T; learned: string | null } {
  const slug = geo.districtSlug
  if (!slug || !blocked.has(slug) || hasIlceEvidence(evidenceText, slug)) return { geo, learned: null }
  const province = DISTRICT_TO_PROVINCE_SLUG[slug]
  const next: T = { ...geo, district: null, districtSlug: '' }
  if (province && geo.citySlug === province && !hasProvinceEvidence(evidenceText, province)) {
    next.city = null
    next.citySlug = ''
  }
  return { geo: next, learned: `öğrenilen kural: ${DISTRICT_DISPLAY_NAMES[slug] ?? slug} ilçesi editörce reddedildi` }
}
