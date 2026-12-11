/**
 * KONUM ŞABLONU (Aralık 2026, «81 İl / Konum» tasarım yönü) — saf modül (I/O yok).
 *
 * Haberin yer bilgisinden (il ya da ilçe adı) ili bulur: plaka, görünen ad ve haritadaki konum
 * (`turkeyProvincePaths` bakış kutusu 1000×338 içinde il merkezi). İl bulunamazsa null → şablon
 * haritayı iğnesiz «TÜRKİYE» olarak açar.
 */
import { slugifyCity } from '@/lib/location'
import { DISTRICT_TO_PROVINCE_SLUG, DISTRICT_DISPLAY_NAMES } from '@/constants/cities'
import { TURKEY_PROVINCE_PATHS } from '@/constants/turkeyProvincePaths'

/** Trafik plaka kodları (il slug → kod). */
export const PROVINCE_PLATES: Readonly<Record<string, number>> = {
  adana: 1, adiyaman: 2, afyonkarahisar: 3, agri: 4, amasya: 5, ankara: 6, antalya: 7, artvin: 8, aydin: 9, balikesir: 10,
  bilecik: 11, bingol: 12, bitlis: 13, bolu: 14, burdur: 15, bursa: 16, canakkale: 17, cankiri: 18, corum: 19, denizli: 20,
  diyarbakir: 21, edirne: 22, elazig: 23, erzincan: 24, erzurum: 25, eskisehir: 26, gaziantep: 27, giresun: 28, gumushane: 29, hakkari: 30,
  hatay: 31, isparta: 32, mersin: 33, istanbul: 34, izmir: 35, kars: 36, kastamonu: 37, kayseri: 38, kirklareli: 39, kirsehir: 40,
  kocaeli: 41, konya: 42, kutahya: 43, malatya: 44, manisa: 45, kahramanmaras: 46, mardin: 47, mugla: 48, mus: 49, nevsehir: 50,
  nigde: 51, ordu: 52, rize: 53, sakarya: 54, samsun: 55, siirt: 56, sinop: 57, sivas: 58, tekirdag: 59, tokat: 60,
  trabzon: 61, tunceli: 62, sanliurfa: 63, usak: 64, van: 65, yozgat: 66, zonguldak: 67, aksaray: 68, bayburt: 69, karaman: 70,
  kirikkale: 71, batman: 72, sirnak: 73, bartin: 74, ardahan: 75, igdir: 76, yalova: 77, karabuk: 78, kilis: 79, osmaniye: 80,
  duzce: 81,
}

/** Sık geçen eski / kısa adlar. */
const ALIASES: Readonly<Record<string, string>> = {
  antep: 'gaziantep',
  urfa: 'sanliurfa',
  maras: 'kahramanmaras',
  afyon: 'afyonkarahisar',
  icel: 'mersin',
  dersim: 'tunceli',
}

export type KonumPlace = {
  slug: string
  /** İl adı (büyük harf kullanımı çizimde yapılır) */
  name: string
  /** İlçe adı (yer bilgisi ilçe ise) */
  district: string | null
  plate: number
  /** Haritada il merkezi (bakış kutusu 1000×338) */
  cx: number
  cy: number
}

const BY_SLUG = new Map(TURKEY_PROVINCE_PATHS.map((p) => [p.slug, p]))

export const plateLabel = (n: number): string => String(n).padStart(2, '0')

/** «Gaziantep», «Şehitkamil, Gaziantep», «Kadıköy / İstanbul», «antep» → il. */
export function resolveKonumPlace(place: string | null | undefined): KonumPlace | null {
  if (!place) return null
  const parts = place
    .split(/[,/|·–-]+/)
    .map((s) => slugifyCity(s))
    .filter(Boolean)
  let province: string | null = null
  let district: string | null = null
  for (const s of [...parts].reverse()) {
    const slug = ALIASES[s] ?? s
    if (BY_SLUG.has(slug)) {
      province = slug
      break
    }
  }
  for (const s of parts) {
    const p = DISTRICT_TO_PROVINCE_SLUG[s]
    if (p && !BY_SLUG.has(s)) {
      district = DISTRICT_DISPLAY_NAMES[s] ?? null
      if (!province) province = p
      if (p === province) break
    }
  }
  if (!province) {
    // tam ad parçalara bölünemediyse (ör. «Afyonkarahisar merkez»)
    const whole = slugifyCity(place)
    province = TURKEY_PROVINCE_PATHS.find((p) => whole.startsWith(p.slug))?.slug ?? null
  }
  if (!province) return null
  const p = BY_SLUG.get(province)!
  return { slug: p.slug, name: p.name, district, plate: PROVINCE_PLATES[p.slug] ?? 0, cx: p.cx, cy: p.cy }
}

/** Sol üst etiketi: «GAZİANTEP · ŞEHİTKAMİL» */
export function konumLabel(k: KonumPlace | null): string {
  if (!k) return 'TÜRKİYE'
  const n = k.name.toLocaleUpperCase('tr-TR')
  return k.district && k.district.toLocaleLowerCase('tr-TR') !== k.name.toLocaleLowerCase('tr-TR') ? `${n} · ${k.district.toLocaleUpperCase('tr-TR')}` : n
}

/** Şablonun vurgu rengi (tasarım: mercan kırmızısı; son dakikada NaHaber kırmızısı). */
export const KONUM_COLORS = {
  navy: '#0a1a33',
  navy2: '#16294a',
  coral: '#ff4d3d',
  dot: '#5c7cb8',
  dotDim: '#2c4470',
} as const
