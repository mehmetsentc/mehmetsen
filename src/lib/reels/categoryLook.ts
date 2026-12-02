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
  | 'teknoloji' | 'saglik' | 'egitim' | 'hava' | 'kultur' | 'tarim' | 'anma' | 'etkinlik'

export type Chip = { text: string; bg: string; fg: string; border?: string }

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
const HABER: Chip = { text: 'HABER', bg: RED, fg: '#ffffff' }
const solid = (bg: string, fg = '#ffffff') => ({ bg, fg })

const BASE: Record<CategoryLookId, CategoryLook> = {
  gundem: { id: 'gundem', placement: 'bant', accent: '#EF4444', chip: solid('#EF4444'), second: HABER, line: RED, serif: false, gray: false, placePill: true },
  sondakika: { id: 'sondakika', placement: 'bant', accent: RED, chip: solid(RED), second: null, line: RED, serif: false, gray: false, band: true, placePill: true },
  asayis: { id: 'asayis', placement: 'bant', accent: '#B45309', chip: solid('#B45309'), second: HABER, line: RED, serif: false, gray: false, placePill: true },
  yerel: { id: 'yerel', placement: 'buyuk', accent: '#059669', chip: solid('#059669'), second: HABER, line: RED, serif: false, gray: false, placePill: true },
  spor: { id: 'spor', placement: 'buyuk', accent: '#10B981', chip: { bg: 'transparent', fg: '#ffffff' }, second: null, line: '#10B981', serif: false, gray: false, skew: true, placePill: true },
  ekonomi: { id: 'ekonomi', placement: 'kart', accent: '#F59E0B', chip: solid('#F59E0B', '#1c1300'), second: HABER, line: '#F59E0B', serif: false, gray: false, placePill: true },
  siyaset: { id: 'siyaset', placement: 'kart', accent: '#7C3AED', chip: solid('#7C3AED'), second: null, line: '#A78BFA', serif: false, gray: false, placePill: true },
  dunya: { id: 'dunya', placement: 'kart', accent: '#475569', chip: solid('#475569'), second: { text: '{place}', bg: '#ffffff', fg: '#111111' }, line: RED, serif: false, gray: false, placePill: false },
  magazin: { id: 'magazin', placement: 'kart', accent: '#F472B6', chip: solid('#F472B6', '#3b0520'), second: null, line: '#F472B6', serif: false, gray: false, glow: true, placePill: true },
  teknoloji: { id: 'teknoloji', placement: 'kart', accent: '#3B82F6', chip: solid('#3B82F6'), second: null, line: '#60A5FA', serif: false, gray: false, grid: true, placePill: true },
  saglik: { id: 'saglik', placement: 'kart', accent: '#EC4899', chip: solid('#EC4899'), second: null, line: '#F9A8D4', serif: false, gray: false, placePill: true },
  egitim: { id: 'egitim', placement: 'bant', accent: '#2563EB', chip: solid('#2563EB'), second: null, line: '#60A5FA', serif: false, gray: false, placePill: true },
  hava: { id: 'hava', placement: 'bant', accent: '#0EA5E9', chip: solid('#0EA5E9'), second: null, line: '#38BDF8', serif: false, gray: false, placePill: true },
  kultur: { id: 'kultur', placement: 'kart', accent: '#8B5CF6', chip: solid('#8B5CF6'), second: null, line: '#A78BFA', serif: true, gray: false, placePill: true },
  tarim: { id: 'tarim', placement: 'bant', accent: '#65A30D', chip: solid('#65A30D'), second: null, line: '#A3E635', serif: false, gray: false, tint: 'rgba(120,80,0,0.18)', placePill: true },
  anma: { id: 'anma', placement: 'kart', accent: '#3f3f46', chip: { bg: 'rgba(255,255,255,0.12)', fg: '#e4e4e7', border: 'rgba(255,255,255,0.3)' }, second: null, line: '#a1a1aa', serif: true, gray: true, ribbon: true, placePill: false, chipText: 'ANMA' },
  etkinlik: { id: 'etkinlik', placement: 'buyuk', accent: '#8B5CF6', chip: solid('#8B5CF6'), second: { text: '{place}', bg: '#ffffff', fg: '#111111' }, line: '#C4B5FD', serif: false, gray: false, placePill: false },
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
  if (local) return 'yerel'
  return 'gundem'
}

export const LOOK_LABEL: Record<CategoryLookId, string> = {
  gundem: 'Gündem', sondakika: 'Son Dakika', asayis: 'Asayiş', yerel: 'Yerel', spor: 'Spor', ekonomi: 'Ekonomi', siyaset: 'Siyaset',
  dunya: 'Dünya', magazin: 'Magazin', teknoloji: 'Teknoloji', saglik: 'Sağlık', egitim: 'Eğitim', hava: 'Hava durumu', kultur: 'Kültür & Sanat',
  tarim: 'Tarım', anma: 'Anma', etkinlik: 'Etkinlik',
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
  return { ...base, accent, chip: id === 'yerel' && accent !== base.accent ? { ...base.chip, bg: accent } : base.chip, second }
}

/** Görsel alanı (1080×1920 tuvalde): ekranın 2/3'ü. */
export const PHOTO_H = 1280

export function photoRect(p: PhotoPlacement, band: boolean): { x: number; y: number; w: number; h: number; r: number } {
  if (p === 'kart') {
    const top = band ? 330 : 240 // logonun altından başlar
    return { x: 36, y: top, w: 1008, h: PHOTO_H - top, r: 44 }
  }
  if (p === 'buyuk') return { x: 0, y: 0, w: 1080, h: PHOTO_H + 90, r: 0 }
  return { x: 0, y: 0, w: 1080, h: PHOTO_H, r: 0 }
}
