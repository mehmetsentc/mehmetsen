/**
 * KATEGORİ KARTI (Aralık 2026) — onaylanan tasarım tuvali:
 * https://claude.ai/artifact/VyWzERQv82L2D8uc9VriXi
 *
 * Eski kart düzeni korunur (logo, «KATEGORİ | HABER» etiketleri, büyük başlık, alt özet);
 * görsel ekranın üstten 2/3'ünü kaplar, arkası aynı görselin flu hali. Her kategori kendi
 * rengi ve tek bir imza öğesiyle ayrılır. Şablon seçilmeyen her haber (otomatik paylaşım
 * dahil) bu düzenle hazırlanır. Saf modül (I/O yok).
 */

export type PhotoPlacement = 'bant' | 'kart' | 'buyuk'

export type CategoryLookId =
  | 'gundem' | 'sondakika' | 'asayis' | 'yerel' | 'spor' | 'ekonomi' | 'siyaset' | 'dunya' | 'magazin'
  | 'teknoloji' | 'saglik' | 'egitim' | 'hava' | 'kultur' | 'tarim' | 'anma' | 'etkinlik' | 'turizm'

export type Chip = { text: string; bg: string; fg: string; border?: string; /** solda renkli şerit */ strip?: string; /** yanıp sönen nokta (son dakika) */ pulse?: boolean }

export type CategoryLook = {
  id: CategoryLookId
  placement: PhotoPlacement
  accent: string
  /** Birinci etiket (kategori adı); metni haberden gelir. */
  chip: Omit<Chip, 'text'>
  /** İkinci etiket: varsayılan kırmızı «HABER»; null = yok. «{place}» haberin iliyle dolar. */
  second: Chip | null
  /** Özetin üstündeki kısa çizgi. */
  line: string
  serif: boolean
  /** Görsel ve flu zemin gri tonlu (anma). */
  gray: boolean
  /** İmza öğeleri */
  band?: boolean // üstte kırmızı SON DAKİKA şeridi
  skew?: boolean // etiketin arkasında eğik renk şeridi (spor)
  glow?: boolean // kartın çevresinde renkli ışıltı (magazin)
  grid?: boolean // ince ızgara (teknoloji)
  ribbon?: boolean // sağ üstte siyah kurdele (anma)
  tint?: string | null // flu zemine sıcak ton (tarım)
  /** Sağ üstte il rozeti gösterilsin mi */
  placePill: boolean
  /** Birinci etiketin sabit metni (anma: «ANMA»); yoksa kategori adı */
  chipText?: string
}

const RED = '#e31b23'
/**
 * HABER PALETİ (Aralık 2026, okunurluk revizyonu): yayın kuruluşlarının dili — etiket beyaz zemin
 * üstünde siyah büyük harf, solunda kategori rengi şerit (her renkte okunur); iki renkli etiket
 * yan yana yok. Renkler koyu ve doygun (beyaz yazıyla en az 4.5:1). Son dakika: kırmızı etiket.
 */
const tag = (strip: string) => ({ bg: '#ffffff', fg: '#111111', strip })
const PLACE: Chip = { text: '{place}', bg: 'rgba(17,17,17,0.72)', fg: '#ffffff', border: 'rgba(255,255,255,0.55)' }

const BASE: Record<CategoryLookId, CategoryLook> = {
  gundem: { id: 'gundem', placement: 'bant', accent: '#D7141A', chip: tag('#D7141A'), second: null, line: RED, serif: false, gray: false, placePill: true },
  sondakika: { id: 'sondakika', placement: 'bant', accent: RED, chip: { bg: RED, fg: '#ffffff', pulse: true }, second: null, line: RED, serif: false, gray: false, placePill: true, chipText: 'SON DAKİKA' },
  asayis: { id: 'asayis', placement: 'bant', accent: '#1E3A8A', chip: tag('#1E3A8A'), second: null, line: RED, serif: false, gray: false, placePill: true },
  yerel: { id: 'yerel', placement: 'buyuk', accent: '#0E7490', chip: tag('#0E7490'), second: null, line: RED, serif: false, gray: false, placePill: true },
  spor: { id: 'spor', placement: 'buyuk', accent: '#15803D', chip: tag('#15803D'), second: null, line: '#22C55E', serif: false, gray: false, placePill: true },
  ekonomi: { id: 'ekonomi', placement: 'kart', accent: '#B45309', chip: tag('#B45309'), second: null, line: '#F59E0B', serif: false, gray: false, placePill: true },
  siyaset: { id: 'siyaset', placement: 'kart', accent: '#4C1D95', chip: tag('#4C1D95'), second: null, line: '#A78BFA', serif: false, gray: false, placePill: true },
  dunya: { id: 'dunya', placement: 'kart', accent: '#1D4ED8', chip: tag('#1D4ED8'), second: PLACE, line: RED, serif: false, gray: false, placePill: false },
  magazin: { id: 'magazin', placement: 'kart', accent: '#BE185D', chip: tag('#BE185D'), second: null, line: '#F472B6', serif: false, gray: false, placePill: true },
  teknoloji: { id: 'teknoloji', placement: 'kart', accent: '#4338CA', chip: tag('#4338CA'), second: null, line: '#818CF8', serif: false, gray: false, placePill: true },
  saglik: { id: 'saglik', placement: 'kart', accent: '#0F766E', chip: tag('#0F766E'), second: null, line: '#2DD4BF', serif: false, gray: false, placePill: true },
  egitim: { id: 'egitim', placement: 'bant', accent: '#1D4ED8', chip: tag('#1D4ED8'), second: null, line: '#60A5FA', serif: false, gray: false, placePill: true },
  hava: { id: 'hava', placement: 'bant', accent: '#0369A1', chip: tag('#0369A1'), second: null, line: '#38BDF8', serif: false, gray: false, placePill: true },
  kultur: { id: 'kultur', placement: 'kart', accent: '#7E22CE', chip: tag('#7E22CE'), second: null, line: '#C084FC', serif: true, gray: false, placePill: true },
  tarim: { id: 'tarim', placement: 'bant', accent: '#4D7C0F', chip: tag('#4D7C0F'), second: null, line: '#A3E635', serif: false, gray: false, placePill: true },
  anma: { id: 'anma', placement: 'kart', accent: '#52525B', chip: tag('#52525B'), second: null, line: '#a1a1aa', serif: true, gray: true, ribbon: true, placePill: false, chipText: 'ANMA' },
  etkinlik: { id: 'etkinlik', placement: 'buyuk', accent: '#9D174D', chip: tag('#9D174D'), second: PLACE, line: '#F472B6', serif: false, gray: false, placePill: false },
  // TURİZM (Aralık 2026): deniz turkuazı + güneş sarısı çizgi
  turizm: { id: 'turizm', placement: 'buyuk', accent: '#0F7C8A', chip: tag('#0F7C8A'), second: PLACE, line: '#FCD34D', serif: false, gray: false, placePill: false },
}

const fold = (s: string) => s.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i')

/** Kategori kimliği → görünüm (yerel alt kategorileri kendi türüne gider, il rozetiyle). */
export function lookIdFor(categoryId: string | null | undefined): CategoryLookId {
  // kimlik ya da etiket («Yerel Asayiş») — ikisi de aynı biçime getirilir
  const raw = fold(categoryId ?? '').trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  const local = raw.startsWith('yerel-') || raw === 'yerel-haber'
  const c = raw.replace(/^yerel-/, '')
  if (/^(asayis|polis|adliye)/.test(c)) return 'asayis'
  if (/spor|futbol|basketbol|voleybol|hentbol|tenis|atletizm|gures|motor|yuzme|karate/.test(c)) return 'spor'
  if (/ekonomi|finans|borsa|emlak|enerji|kariyer/.test(c)) return 'ekonomi'
  if (/siyaset/.test(c)) return 'siyaset'
  if (/^(dunya|kibris)/.test(c)) return 'dunya'
  if (/magazin|muzik/.test(c)) return 'magazin'
  if (/teknoloji|bilim|otomobil|oyun|espor/.test(c)) return 'teknoloji'
  if (/saglik/.test(c)) return 'saglik'
  if (/egitim/.test(c)) return 'egitim'
  if (/meteoroloji|hava/.test(c)) return 'hava'
  if (/kultur|sanat|sinema|tiyatro|tarih/.test(c)) return 'kultur'
  if (/tarim|cevre|iklim|hayvan/.test(c)) return 'tarim'
  if (/etkinlik|festival|konser/.test(c)) return 'etkinlik'
  if (/turizm|gezi|seyahat|tatil/.test(c)) return 'turizm'
  if (local) return 'yerel'
  return 'gundem'
}

export const LOOK_LABEL: Record<CategoryLookId, string> = {
  gundem: 'Gündem', sondakika: 'Son Dakika', asayis: 'Asayiş', yerel: 'Yerel', spor: 'Spor', ekonomi: 'Ekonomi', siyaset: 'Siyaset',
  dunya: 'Dünya', magazin: 'Magazin', teknoloji: 'Teknoloji', saglik: 'Sağlık', egitim: 'Eğitim', hava: 'Hava durumu', kultur: 'Kültür & Sanat',
  tarim: 'Tarım', anma: 'Anma', etkinlik: 'Etkinlik', turizm: 'Turizm',
}

export type LookInput = {
  categoryId?: string | null
  breaking?: boolean
  /** Vefat / ölüm haberi (seslendirme kartı «vefat») */
  grave?: boolean
  place?: string | null
  /** BRAND-CITY-1 il rengi: yerel haberde kategori rengi yerine kullanılır */
  cityAccent?: string | null
}

export function categoryLook(i: LookInput): CategoryLook {
  // Ölümlü kaza / olay: «ANMA» siyah-beyaz değil — gerçek (renkli) görüntü, «HABER» etiketi, sakin kart
  // (son dakika bandı, eğik etiket, parıltı yok). «Anma» görünümü yalnız anma kategorisindeki haberde.
  const cat = lookIdFor(i.categoryId)
  const id: CategoryLookId = i.grave ? (cat === 'anma' || cat === 'sondakika' ? 'gundem' : cat) : i.breaking ? 'sondakika' : cat
  const base: CategoryLook = i.grave && cat !== 'anma' ? { ...BASE[id], chipText: 'HABER', gray: false, ribbon: false, skew: false, glow: false, band: false } : BASE[id]
  const place = (i.place ?? '').trim().toLocaleUpperCase('tr-TR')
  // {place} etiketi: il/ülke yoksa etiket çıkmaz
  const second0 = base.second && base.second.text === '{place}' ? (place ? { ...base.second, text: place } : null) : base.second
  // ağır haberde ilk etiket zaten «HABER»: ikinci «HABER» tekrarlanmaz
  const second = i.grave && second0?.text === 'HABER' ? null : second0
  const local = fold(i.categoryId ?? '').startsWith('yerel')
  const accent = local && i.cityAccent && id === 'yerel' ? i.cityAccent : base.accent
  return { ...base, accent, chip: id === 'yerel' && accent !== base.accent ? { ...base.chip, strip: accent } : base.chip, second }
}

/** Görsel alanı (1080×1920 tuvalde): ekranın 2/3'ü. */
export const PHOTO_H = 1280

export function photoRect(p: PhotoPlacement, band: boolean): { x: number; y: number; w: number; h: number; r: number } {
  if (p === 'kart') {
    // logo satırı Instagram üst arayüzünün altında (SAFE.top); kart onun altından başlar
    const top = band ? 360 : 340
    return { x: 36, y: top, w: 1008, h: PHOTO_H - top, r: 44 }
  }
  if (p === 'buyuk') return { x: 0, y: 0, w: 1080, h: PHOTO_H + 90, r: 0 }
  return { x: 0, y: 0, w: 1080, h: PHOTO_H, r: 0 }
}
