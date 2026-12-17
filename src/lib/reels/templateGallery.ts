/**
 * ŞABLON GALERİSİ (Aralık 2026) — «Reels oluştur»da açılan Canva tarzı şablon sayfasının verisi.
 * Saf modül (istemci + test). Kaynak: REEL_TEMPLATES (+ «Otomatik» ve «Kategori kartı»).
 * Sunucu (/api/admin/social/reels/share) aynı kimlikleri kabul eder: 'kart' | ReelTemplateId.
 */
import { REEL_TEMPLATES, defaultTemplateFor, templateHasVoice, type ReelTextStyle, type ReelTemplateId } from './reelTemplates'
import { KALIP_CAT_LABEL, kalipById, kalipCatsFor, type KalipCat } from './kalipCatalog'
import { lookIdFor, type CategoryLookId } from './categoryLook'

export type GalleryId = 'auto' | 'kart' | ReelTemplateId

/**
 * ŞABLON ÖNİZLEME (Aralık 2026): her şablonun gerçek render motorundan alınmış örnek karesi.
 * Motor değişince yeniden üretin: scripts/reels-onizleme/uret.test.ts (ücretsiz, yerel) ve PREVIEW_REV'i artırın.
 */
/** Önizlemeler yeniden üretilince artırılır: CDN dosyaları 1 yıl «immutable» saklıyor, aynı adla eski kare gelir. */
const PREVIEW_REV = '20261217a'
export const templatePreviewUrl = (id: ReelTemplateId): string => `/reels/sablonlar/${id}.jpg?v=${PREVIEW_REV}`
/** Üzerine gelince oynayan 6 sn'lik sessiz örnek (aynı render çıktısından, 288×512). */
export const templateClipUrl = (id: ReelTemplateId): string => `/reels/sablonlar/${id}.mp4?v=${PREVIEW_REV}`
/** Kategori (haber) kartı görünümünün durgun karesi ve örnek klibi */
export const lookPreviewUrl = (lookId: string, ext: 'jpg' | 'mp4' = 'jpg'): string => `/reels/kartlar/${lookId}.${ext}?v=${PREVIEW_REV}`
export type GalleryFilter = 'tumu' | 'onerilen' | 'seslendirmeli' | 'muzikli' | 'orijinal' | 'yazisiz'

/** Galeride şablonların bölümleri (haber türüne göre). Sıra = ekrandaki sıra. */
export type GalleryGroup = `kalip_${KalipCat}` | 'haber' | 'sondakika' | 'turizm_is' | 'turizm_guncel' | 'turizm' | 'asayis' | 'dunya' | 'kultur' | 'spor' | 'ciddi' | 'muzikli' | 'video' | 'sade'

export const GALLERY_GROUPS: Array<{ id: GalleryGroup; label: string; hint: string }> = [
  { id: 'haber', label: 'Haber anlatımı', hint: 'Gündem, yerel, dünya — spiker anlatır' },
  { id: 'sondakika', label: 'Son dakika', hint: 'Flaş gelişmeler' },
  { id: 'turizm_is', label: 'Turizm · iş dünyası', hint: 'Gelir, doluluk, yatırım' },
  { id: 'turizm_guncel', label: 'Turizm · güncel', hint: 'Sezon, yeni sefer, ziyarete açılan yerler' },
  { id: 'turizm', label: 'Turizm · gezi tanıtımı', hint: 'Manzara, kartpostal, rota, polaroid, rehber, afiş' },
  { id: 'asayis', label: 'Asayiş · adliye', hint: 'Sakin, ağırbaşlı anlatım' },
  { id: 'dunya', label: 'Dünya', hint: 'Küre, canlı bağlantı, zirve, kriz masası' },
  { id: 'kultur', label: 'Magazin · kültür · sanat', hint: 'Dizi, sanatçı, konser, sinema, tiyatro' },
  { id: 'spor', label: 'Spor · magazin · müzik', hint: 'Hızlı, enerjik, vurgulu' },
  { id: 'ciddi', label: 'Siyaset · ekonomi · analiz', hint: 'Sakin tempo, müzik yorum katmaz' },
  { id: 'muzikli', label: 'Yazılı · müzikli', hint: 'Seslendirme yok; sessiz izlenene uygun' },
  { id: 'video', label: 'Orijinal video sesi', hint: 'Haberin kendi videosu ister' },
  { id: 'sade', label: 'Sade · kart', hint: 'Az malzeme ya da yazısız görüntü' },
  // KALIP ŞABLONLARI (10 Ara 2026): kategori şablonları; haberin kategorisi en üste alınır
  { id: 'kalip_asayis', label: `${KALIP_CAT_LABEL.asayis} şablonları`, hint: 'Cinayet, kaza, hırsızlık, operasyon, adliye' },
  { id: 'kalip_futbol', label: `${KALIP_CAT_LABEL.futbol} şablonları`, hint: 'Skor, gol, puan durumu, kadro, transfer, fikstür' },
  { id: 'kalip_spor', label: `${KALIP_CAT_LABEL.spor} şablonları`, hint: 'Basketbol, voleybol, tenis, motor sporları, atletizm' },
  { id: 'kalip_meteo', label: `${KALIP_CAT_LABEL.meteo} şablonları`, hint: 'Hava durumu, uyarı kodları, kar, yağmur, sıcak, fırtına' },
  { id: 'kalip_deprem', label: `${KALIP_CAT_LABEL.deprem} şablonları`, hint: 'Büyüklük, harita, artçılar, ne yapmalı' },
  { id: 'kalip_yerel', label: `${KALIP_CAT_LABEL.yerel} şablonları`, hint: 'İl gündemi, kesinti, etkinlik, mahalle' },
  { id: 'kalip_ekonomi', label: `${KALIP_CAT_LABEL.ekonomi} şablonları`, hint: 'Borsa, döviz, altın, faiz, enflasyon, cep' },
  { id: 'kalip_siyaset', label: `${KALIP_CAT_LABEL.siyaset} şablonları`, hint: 'Meclis, anket, oylama, yerel siyaset, yorum' },
  { id: 'kalip_magazin', label: `${KALIP_CAT_LABEL.magazin} şablonları`, hint: 'Sanatçı, sinema, dizi, konser, etkinlik' },
  { id: 'kalip_dunya', label: `${KALIP_CAT_LABEL.dunya} şablonları`, hint: 'Dış haber, kriz, diplomasi, Türkiye etkisi' },
  { id: 'kalip_saglik', label: `${KALIP_CAT_LABEL.saglik} şablonları`, hint: 'Uzman, belirtiler, geri çağırma, aşı, hastane' },
  { id: 'kalip_egitim', label: `${KALIP_CAT_LABEL.egitim} şablonları`, hint: 'Sınav, sonuç, tatil, tercih, burs, kayıt' },
  { id: 'kalip_trafik', label: `${KALIP_CAT_LABEL.trafik} şablonları`, hint: 'Yol durumu, akaryakıt, ücretler, uçuş, toplu taşıma' },
  { id: 'kalip_mevzuat', label: `${KALIP_CAT_LABEL.mevzuat} şablonları`, hint: 'Yeni düzenleme, maaş, harç, yürürlük' },
  { id: 'kalip_is', label: `${KALIP_CAT_LABEL.is} şablonları`, hint: 'Şirketler, bilanço, yatırım, ihracat, atama' },
  { id: 'kalip_gastronomi', label: `${KALIP_CAT_LABEL.gastronomi} şablonları`, hint: 'Tarif, besin değeri, yöresel lezzet, restoran' },
  { id: 'kalip_astroloji', label: `${KALIP_CAT_LABEL.astroloji} şablonları`, hint: 'On iki burcun her birine ayrı kart' },
  { id: 'kalip_hizmet', label: `${KALIP_CAT_LABEL.hizmet} şablonları`, hint: 'Nöbetçi eczane, kesintiler, hal ve pazar fiyatları' },
  { id: 'kalip_teknoloji', label: `${KALIP_CAT_LABEL.teknoloji} şablonları`, hint: 'Ürün, uygulama, yapay zekâ, gökyüzü, güvenlik' },
  { id: 'kalip_oyun', label: `${KALIP_CAT_LABEL.oyun} şablonları`, hint: 'Yeni oyunlar, inceleme, e-spor, turnuva' },
  { id: 'kalip_kultur', label: `${KALIP_CAT_LABEL.kultur} şablonları`, hint: 'Tiyatro, sergi, kitap, müze, festival' },
  { id: 'kalip_ozelgun', label: `${KALIP_CAT_LABEL.ozelgun} şablonları`, hint: 'Ramazan, kandil, bayram, resmî tatiller' },
  { id: 'kalip_otomotiv', label: `${KALIP_CAT_LABEL.otomotiv} şablonları`, hint: 'Yeni model, fiyat, kampanya, satış, ÖTV' },
  { id: 'kalip_emlak', label: `${KALIP_CAT_LABEL.emlak} şablonları`, hint: 'Kira, satış, m² fiyatı, kredi, TOKİ' },
  { id: 'kalip_tarim', label: `${KALIP_CAT_LABEL.tarim} şablonları`, hint: 'Hasat, baraj, kuraklık, destek, ürün fiyatları' },
  { id: 'kalip_hayvan', label: `${KALIP_CAT_LABEL.hayvan} şablonları`, hint: 'Hikâye, kayıp, sahiplendirme, barınak' },
  { id: 'kalip_teyit', label: `${KALIP_CAT_LABEL.teyit} şablonları`, hint: 'Doğru, yanlış, yanıltıcı damgaları; yöntem' },
  { id: 'kalip_ortak', label: `${KALIP_CAT_LABEL.ortak} şablonları`, hint: 'Günün özeti, olayın geçmişi, röportaj, seçim, anket' },
  { id: 'kalip_cevre', label: `${KALIP_CAT_LABEL.cevre} şablonları`, hint: 'İklim, yangın, baraj, hava kirliliği, doğa' },
]

const GROUP_OF: Record<GalleryId, GalleryGroup> = {
  auto: 'haber',
  standart: 'haber',
  klasik: 'haber',
  konum: 'haber',
  montaj_cizgili: 'haber',
  montaj_konusan: 'video',
  montaj_halka: 'haber',
  montaj_gonderi: 'haber',
  montaj_hizli: 'haber',
  montaj_bolunmus: 'haber',
  montaj_kaynak: 'haber',
  sosyal_haber: 'haber',
  akis: 'haber',
  sondakika: 'sondakika',
  vurgu: 'spor',
  spor: 'spor',
  vurgu_muzikli: 'spor',
  gazete: 'ciddi',
  analiz: 'ciddi',
  gazete_muzikli: 'ciddi',
  altyazili: 'muzikli',
  akis_muzikli: 'muzikli',
  daktilo: 'muzikli',
  sahadan: 'video',
  orijinal: 'video',
  altyazili_orijinal: 'video',
  temiz_orijinal: 'video',
  orijinal_filigran: 'video',
  temiz: 'sade',
  kutulu: 'haber',
  ajans: 'ciddi',
  cerceve: 'sondakika',
  bant: 'haber',
  skor: 'spor',
  magazin: 'spor',
  manset: 'ciddi',
  teknoloji: 'haber',
  kesif: 'turizm',
  kartpostal: 'turizm',
  rota: 'turizm',
  sektor_panosu: 'turizm_is',
  doluluk: 'turizm_is',
  yatirim: 'turizm_is',
  kalkis_panosu: 'turizm_guncel',
  binis_karti: 'turizm_guncel',
  turistik_tabela: 'turizm_guncel',
  polaroid: 'turizm',
  gezi_rehberi: 'turizm',
  retro_afis: 'turizm',
  dosya: 'asayis',
  olay_yeri: 'asayis',
  olay_akisi: 'asayis',
  olay_haritasi: 'asayis',
  operasyon: 'asayis',
  mahkeme: 'asayis',
  uyari: 'asayis',
  kure: 'dunya',
  canli_baglanti: 'dunya',
  zirve: 'dunya',
  neler_biliyoruz: 'dunya',
  turkiye_etkisi: 'dunya',
  kriz_masasi: 'dunya',
  paparazzi: 'kultur',
  dizi_tv: 'kultur',
  sanatci: 'kultur',
  konser: 'kultur',
  sinema: 'kultur',
  tiyatro: 'kultur',
  mac_sonucu: 'spor',
  futbol_analiz: 'spor',
  spor_flas: 'spor',
  kart: 'sade',
}

export function galleryGroupOf(id: GalleryId): GalleryGroup {
  const k = kalipById(id)
  if (k) return `kalip_${k.cat}`
  return GROUP_OF[id]
}

/** Kategoriye göre eski (kalıp dışı) şablon bölümleri. */
const LOOK_GROUPS: Partial<Record<CategoryLookId, GalleryGroup[]>> = {
  asayis: ['asayis'],
  spor: ['spor'],
  ekonomi: ['ciddi'],
  siyaset: ['ciddi'],
  dunya: ['dunya'],
  magazin: ['kultur'],
  kultur: ['kultur'],
  etkinlik: ['kultur'],
  turizm: ['turizm_is', 'turizm_guncel', 'turizm'],
  yerel: ['haber'],
  gundem: ['haber'],
}

/** Haberin kategorisine ait bütün şablon bölümleri (galeride en üste alınır): önce kalıp, sonra eski bölümler. */
export function newsGalleryGroups(s: { categoryId?: string | null; headline?: string | null; summary?: string | null; breaking?: boolean }): GalleryGroup[] {
  const out: GalleryGroup[] = kalipCatsFor(s).map((c) => `kalip_${c}` as GalleryGroup)
  if (s.breaking) out.push('sondakika')
  for (const g of LOOK_GROUPS[lookIdFor(s.categoryId)] ?? []) if (!out.includes(g)) out.push(g)
  return out
}

/** Bölümlere ayrılmış liste (boş bölümler atlanır). Önerilen şablon kendi bölümünde de görünür.
 *  `first`: haberin kategorisine ait bölümler en üstte. */
export function groupGallery(items: GalleryItem[], first: readonly GalleryGroup[] = []): Array<{ group: (typeof GALLERY_GROUPS)[number]; items: GalleryItem[] }> {
  const rank = (g: GalleryGroup) => {
    const i = first.indexOf(g)
    return i < 0 ? first.length : i
  }
  const order = GALLERY_GROUPS.map((g, i) => ({ g, i })).sort((a, b) => rank(a.g.id) - rank(b.g.id) || a.i - b.i).map((x) => x.g)
  return order.map((group) => ({ group, items: items.filter((it) => it.id !== 'auto' && galleryGroupOf(it.id) === group.id) })).filter((g) => g.items.length > 0)
}

export type GalleryItem = {
  id: GalleryId
  label: string
  description: string
  /** küçük resimde ekrandaki yazının görünümü */
  look: ReelTextStyle | 'kart' | 'auto'
  voice: boolean
  /** haberin kendi videosunun sesi kullanılır (video yoksa yedek şablona düşer) */
  original: boolean
  needsVideo: boolean
  tags: string[]
}

export const GALLERY_FILTERS: Array<{ id: GalleryFilter; label: string }> = [
  { id: 'tumu', label: 'Tümü' },
  { id: 'onerilen', label: 'Önerilen' },
  { id: 'seslendirmeli', label: 'Seslendirmeli' },
  { id: 'muzikli', label: 'Müzikli · seslendirmesiz' },
  { id: 'orijinal', label: 'Orijinal ses' },
  { id: 'yazisiz', label: 'Yazısız / temiz' },
]

export const GALLERY_ITEMS: GalleryItem[] = [
  {
    id: 'auto',
    label: 'Otomatik',
    description: 'AI medya editörü haberin video ve fotoğraflarına göre en uygun şablonu seçer.',
    look: 'auto',
    voice: true,
    original: false,
    needsVideo: false,
    tags: ['ai', 'otomatik', 'akıllı'],
  },
  ...REEL_TEMPLATES.map((t): GalleryItem => ({
    id: t.id,
    label: t.label,
    description: t.description,
    look: t.textStyle,
    voice: templateHasVoice(t),
    original: t.audioMode !== 'music_only' && t.audioMode !== 'voice_then_video',
    needsVideo: t.needsVideoAudio,
    tags: [t.textStyle, ...(kalipById(t.id) ? [KALIP_CAT_LABEL[kalipById(t.id)!.cat], kalipById(t.id)!.subLabel, 'kategori şablonu'] : []), t.textStyle === 'scenes' || t.textStyle === 'captions' ? 'altyazılı altyazı' : '', t.audioMode === 'music_only' ? 'müzik' : '', t.id === 'sondakika' ? 'son dakika flaş' : '', t.id === 'spor' ? 'maç gol' : ''].filter(Boolean),
  })),
  {
    id: 'kart',
    label: 'Kategori Kartı',
    description: 'Kategori rengindeki kartta haber fotoğrafı ve başlık; spiker seslendirir. Az malzemeli haberler için.',
    look: 'kart',
    voice: true,
    original: false,
    needsVideo: false,
    tags: ['kart', 'kategori', 'fotoğraf'],
  },
]

/** Türkçe büyük/küçük harf ve şapka duyarsız karşılaştırma için sadeleştirme. */
export function foldTr(s: string): string {
  return s
    .toLocaleLowerCase('tr-TR')
    .replace(/[âà]/g, 'a')
    .replace(/[îı]/g, 'i')
    .replace(/[ûü]/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .trim()
}

/** Bu haber için önerilen şablon — sunucudaki «Otomatik» kategori kuralıyla aynı (defaultTemplateFor). */
export function suggestedGalleryId(s: { videos: number; photos: number; sensitive?: boolean; breaking?: boolean; categoryId?: string | null }): GalleryId {
  return defaultTemplateFor(s).template
}

export function filterGallery(items: GalleryItem[], query: string, filter: GalleryFilter, suggested?: GalleryId | readonly GalleryId[] | null): GalleryItem[] {
  const words = foldTr(query).split(/\s+/).filter(Boolean)
  const sugg = new Set<GalleryId>(suggested == null ? [] : Array.isArray(suggested) ? suggested : [suggested as GalleryId])
  return items.filter((it) => {
    if (filter === 'onerilen' && !sugg.has(it.id) && it.id !== 'auto') return false
    if (filter === 'seslendirmeli' && !it.voice) return false
    if (filter === 'muzikli' && (it.voice || it.original)) return false
    if (filter === 'orijinal' && !it.original) return false
    if (filter === 'yazisiz' && it.look !== 'clean' && it.look !== 'intro') return false
    if (!words.length) return true
    const hay = foldTr([it.label, it.description, ...it.tags, it.voice ? 'seslendirmeli spiker' : 'seslendirmesiz sessiz', it.original ? 'orijinal ses video' : ''].join(' '))
    return words.every((w) => hay.includes(w))
  })
}

/** Şablon araması için metni sadeleştirir (Türkçe harf, büyük/küçük, noktalama farkı yok). */
export function foldTemplateText(t: string): string {
  return t.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
}

/**
 * Şablon galerisi süzgeci: başlık (grup) ve arama. Aramada her kelime şablon adı, açıklaması,
 * grup adı ya da grup ipucunda geçmeli («asayiş kaza», «müzikli», «polaroid»).
 */
export function filterTemplateGroups<T extends { id: string; label: string; description: string }, G extends { id: string; label: string; hint: string }>(
  groups: Array<{ g: G; items: T[] }>,
  o: { group: string; q: string },
): Array<{ g: G; items: T[] }> {
  const words = foldTemplateText(o.q).split(' ').filter(Boolean)
  const scoped = groups.filter((x) => o.group === 'tum' || x.g.id === o.group)
  if (!words.length) return scoped
  const run = (withGroup: boolean) =>
    scoped
      .map((x) => {
        const groupText = withGroup ? foldTemplateText(`${x.g.label} ${x.g.hint}`) : ''
        return { g: x.g, items: x.items.filter((t) => {
          const hay = `${foldTemplateText(`${t.label} ${t.description}`)} ${groupText}`
          return words.every((w) => hay.includes(w))
        }) }
      })
      .filter((x) => x.items.length > 0)
  // önce şablonun kendi adı / açıklaması («polaroid» → yalnız Polaroid); hiç yoksa grup adı da sayılır («asayiş»)
  const own = run(false)
  return own.length ? own : run(true)
}
