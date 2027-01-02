/**
 * ŞABLON GALERİSİ (Aralık 2026) — «Reels oluştur»da açılan Canva tarzı şablon sayfasının verisi.
 * Saf modül (istemci + test). Kaynak: REEL_TEMPLATES (+ «Otomatik» ve «Kategori kartı»).
 * Sunucu (/api/admin/social/reels/share) aynı kimlikleri kabul eder: 'kart' | ReelTemplateId.
 */
import { REEL_TEMPLATES, defaultTemplateFor, templateHasVoice, type ReelTextStyle, type ReelTemplateId } from './reelTemplates'
import { categoryDesign, designFor, isCategoryDesign, type CategoryDesignId } from './categoryDesigns'

export type GalleryId = 'auto' | 'kart' | ReelTemplateId

/**
 * ŞABLON ÖNİZLEME (Aralık 2026): her şablonun gerçek render motorundan alınmış örnek karesi.
 * Motor değişince yeniden üretin: scripts/reels-onizleme/uret.test.ts (ücretsiz, yerel) ve PREVIEW_REV'i artırın.
 */
/** Önizlemeler yeniden üretilince artırılır: CDN dosyaları 1 yıl «immutable» saklıyor, aynı adla eski kare gelir. */
const PREVIEW_REV = '20261218c'
export const templatePreviewUrl = (id: ReelTemplateId): string => `/reels/sablonlar/${id}.jpg?v=${PREVIEW_REV}`
/** Üzerine gelince oynayan 6 sn'lik sessiz örnek (aynı render çıktısından, 288×512). */
export const templateClipUrl = (id: ReelTemplateId): string => `/reels/sablonlar/${id}.mp4?v=${PREVIEW_REV}`
/** Kategori (haber) kartı görünümünün durgun karesi ve örnek klibi */
export const lookPreviewUrl = (lookId: string, ext: 'jpg' | 'mp4' = 'jpg'): string => `/reels/kartlar/${lookId}.${ext}?v=${PREVIEW_REV}`
export type GalleryFilter = 'tumu' | 'onerilen' | 'seslendirmeli' | 'muzikli' | 'orijinal' | 'yazisiz'

/** Galeride şablonların bölümleri. Sıra = ekrandaki sıra. */
export type GalleryGroup = 'haber' | 'ekonomi' | 'yasam' | 'eglence' | 'ses' | 'montaj'

export const GALLERY_GROUPS: Array<{ id: GalleryGroup; label: string; hint: string }> = [
  { id: 'haber', label: 'Haber kategorileri', hint: 'Gündem, son dakika, yerel, asayiş, trafik kazası, yangın, sel, vefat, siyaset, dünya, deprem, hava, çerçeveli' },
  { id: 'ekonomi', label: 'Ekonomi ve iş', hint: 'Borsa, emlak, kariyer, tarım, hayvancılık, otomobil' },
  { id: 'yasam', label: 'Yaşam ve bilgi', hint: 'İnsan hikâyesi, ev, moda, aile, sağlık, eğitim, çevre, teknoloji, bilim, yemek, gezi, din, burç' },
  { id: 'eglence', label: 'Spor, kültür ve eğlence', hint: 'Spor, futbol, maç sonucu, puan durumu, transfer, oyun, magazin, müzik, sinema, dizi, festival' },
  { id: 'ses', label: 'Ses seçenekleri', hint: 'Orijinal ses, yazılı müzikli, yazısız; görünüm haberin kategorisinden gelir' },
  { id: 'montaj', label: 'Montaj tarzları', hint: 'Hızlı kesim, bölünmüş ekran, gönderi ve kaynak kartı' },
]

const DESIGN_GROUP: Record<CategoryDesignId, GalleryGroup> = {
  son_dakika: 'haber', gundem: 'haber', yerel: 'haber', asayis: 'haber', kaza: 'haber', yangin: 'haber', sel: 'haber', vefat: 'haber', sanatci_vefat: 'haber', cerceve_galeri: 'haber', cerceve_kose: 'haber', cerceve_baski: 'haber', siyaset: 'haber', dunya: 'haber', meteoroloji: 'haber', deprem: 'haber',
  ekonomi: 'ekonomi', emlak: 'ekonomi', kariyer: 'ekonomi', tarim: 'ekonomi', hayvancilik: 'ekonomi', otomobil: 'ekonomi',
  teknoloji: 'yasam', saglik: 'yasam', egitim: 'yasam', cevre: 'yasam', yasam: 'yasam', yasam_hikaye: 'yasam', yasam_ev: 'yasam', yasam_moda: 'yasam', yasam_aile: 'yasam', astroloji: 'yasam', burc: 'yasam', bilim: 'yasam', gastronomi: 'yasam', turizm: 'yasam', turizm_sektor: 'yasam', turizm_deniz: 'yasam', turizm_ucus: 'yasam', din: 'yasam',
  oyun: 'eglence', magazin: 'eglence', spor: 'eglence', futbol: 'eglence', kultur: 'eglence', muzik: 'eglence', sinema: 'eglence', transfer: 'eglence', teknik_direktor: 'eglence', mac_analizi: 'eglence', mac_sonucu: 'eglence', haftanin_maclari: 'eglence', puan_durumu: 'eglence', toplu_sonuclar: 'eglence', yorumcu: 'eglence', dizi: 'eglence', festival: 'eglence', etkinlik: 'eglence',
}

const designOf = (id: GalleryId): CategoryDesignId | null => {
  const d = id.startsWith('d_') ? id.slice(2) : null
  return isCategoryDesign(d) ? d : null
}

export function galleryGroupOf(id: GalleryId): GalleryGroup {
  const d = designOf(id)
  return d ? DESIGN_GROUP[d] : id.startsWith('montaj_') ? 'montaj' : 'ses'
}

/** Haberin kategorisine ait bölüm (galeride en üste alınır). */
export function newsGalleryGroups(s: { categoryId?: string | null; headline?: string | null; summary?: string | null; breaking?: boolean }): GalleryGroup[] {
  return [DESIGN_GROUP[designFor(s)]]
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
    tags: [t.textStyle, t.design ? `kategori şablonu ${categoryDesign(t.design).when}` : '', t.textStyle === 'scenes' ? 'altyazılı altyazı' : '', t.audioMode === 'music_only' ? 'müzik' : ''].filter(Boolean),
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

/** Kaynağın tamamını kısaltmadan kullanan şablonlar: süre hikâye sınırını aşabilir */
const FULL_LENGTH: readonly string[] = ['temiz_orijinal', 'orijinal_filigran']
/** Şablon seçilen biçime ve haberin malzemesine uymuyorsa nedeni; uyuyorsa null. */
export function videoTemplateProblem(format: 'reel' | 'video_story' | 'tiktok', item: Pick<GalleryItem, 'id' | 'needsVideo'>, videos: number): string | null {
  if (format === 'video_story' && FULL_LENGTH.includes(item.id)) return 'Videoyu kısaltmadan kullanır; hikâye süresini aşabilir'
  if (item.needsVideo && videos === 0) return 'Haberde video yok; bu şablon haberin kendi videosunu ister'
  return null
}

/** Telefon galerisinin sekmeleri: tek satır; ilk dördü editörün en sık aradıkları. */
export type PhoneGalleryTab = 'onerilen' | 'favori' | 'yerel' | 'spor' | Exclude<GalleryFilter, 'onerilen'>
export const PHONE_GALLERY_TABS: Array<{ id: PhoneGalleryTab; label: string }> = [
  { id: 'onerilen', label: 'Önerilen' },
  { id: 'favori', label: 'Favoriler' },
  { id: 'yerel', label: 'Yerel' },
  { id: 'spor', label: 'Spor' },
  { id: 'tumu', label: 'Tümü' },
  { id: 'seslendirmeli', label: 'Seslendirmeli' },
  { id: 'muzikli', label: 'Müzikli' },
  { id: 'orijinal', label: 'Orijinal ses' },
  { id: 'yazisiz', label: 'Yazısız' },
]
const LOCAL_DESIGNS: readonly CategoryDesignId[] = ['yerel', 'asayis', 'kaza', 'yangin', 'sel', 'vefat', 'meteoroloji', 'etkinlik', 'festival']
const SPORT_DESIGNS: readonly CategoryDesignId[] = ['spor', 'futbol', 'mac_sonucu', 'toplu_sonuclar', 'puan_durumu', 'haftanin_maclari', 'mac_analizi', 'transfer', 'teknik_direktor', 'yorumcu']

/** Arama yazılınca sekmeye bakılmaz: bütün şablonlarda aranır. Önerilenler ve favoriler verilen sırada gelir. */
export function phoneGallery(items: GalleryItem[], tab: PhoneGalleryTab, s: { query: string; suggested: readonly GalleryId[]; favorites: readonly string[] }): GalleryItem[] {
  if (s.query.trim()) return filterGallery(items, s.query, 'tumu')
  const byId = new Map<string, GalleryItem>(items.map((it) => [it.id, it]))
  const pick = (ids: readonly string[]) => ids.map((id) => byId.get(id)).filter((x): x is GalleryItem => !!x)
  if (tab === 'onerilen') return pick([...s.suggested, 'auto'].filter((id, i, a) => a.indexOf(id) === i))
  if (tab === 'favori') return pick(s.favorites)
  if (tab === 'yerel' || tab === 'spor') {
    const set = tab === 'yerel' ? LOCAL_DESIGNS : SPORT_DESIGNS
    return items.filter((it) => { const d = designOf(it.id); return !!d && set.includes(d) })
  }
  return filterGallery(items, '', tab)
}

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
