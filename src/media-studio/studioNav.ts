/**
 * MEDYA STÜDYOSU V2 KABUĞU — menü, «+ Yeni proje» ve adres → ekran eşlemesinin tek kaynağı.
 * Saf modül (React yok): yan menü, üst çubuk, mobil şerit ve testler aynı listeyi kullanır.
 * Yeni adres tanımlamaz; hepsi bugün çalışan sayfalardır.
 */
import type { CmsPermission } from '@/types/cms'
import type { AiJobType } from '@/lib/aiStudio/model'
import { isMediaStudioEnabled } from './featureFlag'

export type StudioSectionId = 'genel' | 'projeler' | 'kaydedilenler' | 'kutuphane' | 'sablonlar' | 'ai' | 'uretimler' | 'takvim' | 'ayarlar'

export interface StudioTab {
  href: string
  label: string
  requiredPermissions: CmsPermission[]
  exact?: boolean
  enabled?: () => boolean
}
export interface StudioSection {
  id: StudioSectionId
  label: string
  href: string
  requiredPermissions: CmsPermission[]
  enabled?: () => boolean
  /** Beş ana bölüm dışındaki ekran: sekme satırının sonundaki «Diğer» menüsünde durur. */
  more?: boolean
  /** Bu ekran açıkken menüde yanan ana bölüm. */
  parent?: StudioSectionId
  tabs?: StudioTab[]
}

export const STUDIO_ROOT_LABEL = 'Medya Stüdyosu'
/** Planlananlar haber masasının da sayfası: stüdyo menüsünden açılınca bu işaretle stüdyo kabuğunda kalır. */
export const STUDIO_CALENDAR_HREF = '/admin/planlananlar?studyo=1'
export const STUDIO_REELS_HREF = '/admin/media-studio/reels'
/** Kaydedilen (hazırlanmış / paylaşılmış) reels videoları: Reels ekranının «Kaydedilenler» sekmesi, tek tıkla. */
export const STUDIO_SAVED_REELS_HREF = `${STUDIO_REELS_HREF}?mode=library`
/** Sosyal Medya'nın kendi sayfası. İşaret yalnız «stüdyoya dön» şeridini gösterir; sayfa ve Sosyal Medya menüsü değişmez. */
const HANDOFF_PATH = '/admin/social/gorsel'
export const STUDIO_HANDOFF_HREF = `${HANDOFF_PATH}?donus=studyo`
export const isStudioHandoff = (pathname: string, search: string) => pathname === HANDOFF_PATH && new URLSearchParams(search).get('donus') === 'studyo'

const SOCIAL: CmsPermission[] = ['social:view']
const VIDEO: CmsPermission[] = ['video:read']

/** Üretim merkezi stüdyonun içinde açılır; aynı ekranın Operasyon › Görev Merkezi adresi de çalışır. */
export const STUDIO_JOBS_HREF = '/admin/video?sekme=uretimler'

/**
 * Beş ana bölüm (Master Talimat s.4): Başlangıç, Projeler, Kütüphane, Şablonlar, Üretimler. Kalan ekranlar silinmez;
 * «Diğer» menüsünde ve «+ Yeni proje» penceresinde açık kalır.
 */
export const STUDIO_SECTIONS: StudioSection[] = [
  { id: 'genel', label: 'Başlangıç', href: '/admin/video', requiredPermissions: ['social:view', 'video:read'] },
  { id: 'projeler', label: 'Projeler', href: '/admin/video?sekme=projeler', requiredPermissions: SOCIAL },
  {
    id: 'kutuphane',
    label: 'Kütüphane',
    href: '/admin/videos',
    requiredPermissions: VIDEO,
    tabs: [
      { href: '/admin/videos', label: 'Video Kütüphanesi', requiredPermissions: VIDEO },
      { href: '/admin/media-studio', label: 'Linkten İçe Aktar', requiredPermissions: VIDEO, exact: true, enabled: isMediaStudioEnabled },
      { href: '/admin/media-studio/jobs', label: 'İndirmeler', requiredPermissions: VIDEO, enabled: isMediaStudioEnabled },
      { href: '/admin/media-studio/library', label: 'İndirilenler', requiredPermissions: VIDEO, enabled: isMediaStudioEnabled },
      { href: '/admin/media-studio/failed', label: 'Hatalar', requiredPermissions: VIDEO, enabled: isMediaStudioEnabled },
    ],
  },
  {
    id: 'sablonlar',
    label: 'Şablonlar',
    href: '/admin/video?sekme=sablonlar',
    requiredPermissions: SOCIAL,
    tabs: [
      { href: '/admin/video?sekme=sablonlar', label: 'Tüm Şablonlar', requiredPermissions: SOCIAL },
      { href: '/admin/kart-studyosu', label: 'Haber Kartları', requiredPermissions: SOCIAL },
    ],
  },
  { id: 'uretimler', label: 'Üretimler', href: STUDIO_JOBS_HREF, requiredPermissions: SOCIAL },
  {
    id: 'ai',
    label: 'AI üretim masası',
    href: '/admin/ai-studyo',
    requiredPermissions: SOCIAL,
    more: true,
    tabs: [
      { href: '/admin/ai-studyo', label: 'Üretim masası', requiredPermissions: SOCIAL },
      { href: '/admin/karakter-studyosu', label: 'Karakterler', requiredPermissions: SOCIAL },
      { href: '/admin/media-studio/reels/ayarlar', label: 'Seslendirme stüdyosu', requiredPermissions: SOCIAL, enabled: isMediaStudioEnabled },
    ],
  },
  { id: 'kaydedilenler', label: 'Kaydedilen Reels', href: STUDIO_SAVED_REELS_HREF, requiredPermissions: SOCIAL, enabled: isMediaStudioEnabled, more: true, parent: 'projeler' },
  { id: 'takvim', label: 'Haber Yayın Planı', href: STUDIO_CALENDAR_HREF, requiredPermissions: ['news:read'], more: true },
  { id: 'ayarlar', label: 'Ayarlar', href: '/admin/media-studio/settings', requiredPermissions: VIDEO, enabled: isMediaStudioEnabled, more: true },
]

export type StudioCreateId =
  | 'haber-video' | 'reels' | 'kurgu' | 'bulten' | 'skor'
  | 'metin-video' | 'ai-video' | 'avatar' | 'ses' | 'gorsel'
  | 'etkinlik' | 'teknoloji' | 'liste' | 'reklam'
  | 'haber-karti' | 'post-karti'

export interface StudioCreateItem {
  id: StudioCreateId
  label: string
  desc: string
  href: string
  requiredPermissions: CmsPermission[]
  enabled?: () => boolean
  /** Stüdyo dışındaki bir çalışma alanında açılır. */
  external?: boolean
}

const ai = (t: AiJobType) => `/admin/ai-studyo?tur=${t}`

export const STUDIO_CREATE_GROUPS: Array<{ id: string; label: string; items: StudioCreateItem[] }> = [
  {
    id: 'video',
    label: 'Video',
    items: [
      { id: 'haber-video', label: 'Haber videosu', desc: 'Haberi seç, anlatımı hazır gelsin', href: '/admin/video?start=news', requiredPermissions: SOCIAL },
      { id: 'reels', label: 'Reels / Shorts', desc: 'Haberden hızlı dikey video', href: STUDIO_REELS_HREF, requiredPermissions: SOCIAL, enabled: isMediaStudioEnabled },
      { id: 'kurgu', label: 'Video kurgu', desc: 'Kendi videonu yükle ve düzenle', href: '/admin/video?olustur=cihaz', requiredPermissions: SOCIAL },
      { id: 'bulten', label: 'Günün bülteni', desc: '2–7 haber tek videoda', href: '/admin/video?start=digest', requiredPermissions: SOCIAL },
      { id: 'skor', label: 'Skor videosu', desc: 'Maç sonuçları ve puan durumu', href: '/admin/video?start=skor', requiredPermissions: SOCIAL },
    ],
  },
  {
    id: 'ai',
    label: 'Yapay zekâ',
    items: [
      { id: 'metin-video', label: 'Metinden video', desc: 'Konu ya da hazır metin', href: '/admin/video?start=text', requiredPermissions: SOCIAL },
      { id: 'ai-video', label: 'AI video', desc: 'Yazıdan görüntü (GPU)', href: ai('video'), requiredPermissions: SOCIAL },
      { id: 'avatar', label: 'AI avatar', desc: 'Konuşan sunucu (GPU)', href: ai('avatar'), requiredPermissions: SOCIAL },
      { id: 'ses', label: 'Seslendirme', desc: 'Metni sese çevir (GPU)', href: ai('tts'), requiredPermissions: SOCIAL },
      { id: 'gorsel', label: 'Görsel', desc: 'Yazıdan görsel (GPU)', href: ai('image'), requiredPermissions: SOCIAL },
    ],
  },
  {
    id: 'ozel',
    label: 'Özel üretimler',
    items: [
      { id: 'etkinlik', label: 'Etkinlik videosu', desc: 'Seçilen etkinliklerden', href: '/admin/etkinlik-studyosu', requiredPermissions: SOCIAL },
      { id: 'teknoloji', label: 'Teknoloji videosu', desc: 'Ürün ve Top 10', href: '/admin/teknoloji-studyosu', requiredPermissions: SOCIAL },
      { id: 'liste', label: 'Liste videosu', desc: 'Müzik, film, dizi, DJ', href: '/admin/liste-studyosu', requiredPermissions: SOCIAL },
      { id: 'reklam', label: 'Reklam videosu', desc: 'Firma, ürün, kampanya', href: '/admin/reklam-studyosu', requiredPermissions: SOCIAL },
    ],
  },
  {
    id: 'sosyal',
    label: 'Sosyal medya',
    items: [
      { id: 'haber-karti', label: 'Haber kartı ve carousel', desc: 'Tek görsel ya da kaydırmalı set', href: '/admin/kart-studyosu', requiredPermissions: SOCIAL },
      // Sosyal Medya › Kreatif Stüdyo'nun kendi sayfası: oraya götürür, kabuğu değişmez.
      { id: 'post-karti', label: 'Görsel gönderi', desc: 'Sosyal Medya bölümünde açılır', href: STUDIO_HANDOFF_HREF, requiredPermissions: ['social:manage'], external: true },
    ],
  },
]

type Can = (p: CmsPermission) => boolean
const allowed = (x: { requiredPermissions: CmsPermission[]; enabled?: () => boolean }, can: Can) => (!x.enabled || x.enabled()) && x.requiredPermissions.some((p) => can(p))

export const visibleStudioSections = (can: Can) => STUDIO_SECTIONS.filter((s) => allowed(s, can))
export const visibleStudioTabs = (id: StudioSectionId, can: Can) => (STUDIO_SECTIONS.find((s) => s.id === id)?.tabs ?? []).filter((t) => allowed(t, can))
export const visibleCreateGroups = (can: Can) =>
  STUDIO_CREATE_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => allowed(i, can)) })).filter((g) => g.items.length > 0)

export interface StudioLocation {
  /** Üretim ekranları hiçbir kalıcı bölüme ait değildir: null olur ve `create` doludur. */
  section: StudioSectionId | null
  title: string
  create?: StudioCreateId
  /** Tam ekran editör açık: dönüş adresi olarak hatırlanmaz. */
  editor?: boolean
  /** Alt sekme satırında etkin olan adres. */
  tab?: string
}

const making = (create: StudioCreateId, title: string): StudioLocation => ({ section: null, create, title })
const START: Record<string, StudioLocation> = {
  news: making('haber-video', 'Haber videosu'),
  text: making('metin-video', 'Metinden video'),
  digest: making('bulten', 'Günün öne çıkanları'),
  skor: making('skor', 'Skor videosu'),
  upload: making('kurgu', 'Kendi videonu yükle'),
  cut: making('kurgu', 'Video kes ve böl'),
}
/** Uzun önek önce: ilk eşleşen kazanır. */
const SCREENS: Array<[prefix: string, StudioLocation]> = [
  ['/admin/media-studio/reels/ayarlar', { section: 'ai', title: 'Seslendirme stüdyosu', tab: '/admin/media-studio/reels/ayarlar' }],
  ['/admin/media-studio/reels', making('reels', 'Reels oluştur')],
  ['/admin/media-studio/jobs', { section: 'kutuphane', title: 'İndirmeler', tab: '/admin/media-studio/jobs' }],
  ['/admin/media-studio/library', { section: 'kutuphane', title: 'İndirilenler', tab: '/admin/media-studio/library' }],
  ['/admin/media-studio/workspaces', { section: 'kutuphane', title: 'Medya dosyası', tab: '/admin/media-studio/library' }],
  ['/admin/media-studio/failed', { section: 'kutuphane', title: 'Hatalar', tab: '/admin/media-studio/failed' }],
  ['/admin/media-studio/settings', { section: 'ayarlar', title: 'Ayarlar' }],
  ['/admin/media-studio', { section: 'kutuphane', title: 'Linkten İçe Aktar', tab: '/admin/media-studio' }],
  ['/admin/videos/queue', { section: 'kutuphane', title: 'AI Video Kuyruğu' }],
  ['/admin/videos', { section: 'kutuphane', title: 'Medya kütüphanesi', tab: '/admin/videos' }],
  ['/admin/kart-studyosu', { section: 'sablonlar', title: 'Görsel / sosyal post', tab: '/admin/kart-studyosu' }],
  ['/admin/ai-studyo', { section: 'ai', title: 'AI üretim masası', tab: '/admin/ai-studyo' }],
  ['/admin/karakter-studyosu', { section: 'ai', title: 'Karakterler', tab: '/admin/karakter-studyosu' }],
  ['/admin/etkinlik-studyosu', making('etkinlik', 'Etkinlik videosu')],
  ['/admin/teknoloji-studyosu', making('teknoloji', 'Teknoloji videosu')],
  ['/admin/liste-studyosu', making('liste', 'Liste videosu')],
  ['/admin/reklam-studyosu', making('reklam', 'Reklam videosu')],
  ['/admin/gorev-merkezi', { section: 'uretimler', title: 'Üretim merkezi' }],
]
const under = (pathname: string, p: string) => pathname === p || pathname.startsWith(`${p}/`)

/** Adresin stüdyodaki yeri; stüdyo sayfası değilse null (kabuk çizilmez). */
export function studioLocation(pathname: string, search: string): StudioLocation | null {
  const q = new URLSearchParams(search)
  if (pathname === '/admin/video') {
    const start = q.get('start')
    // Sıra VideoCenter'ın ekran önceliğiyle aynıdır. Açık proje «Projeler»e aittir.
    if (q.get('editNewsVideo')) return START.cut!
    if (q.get('e')) return { section: 'projeler', title: 'Video kurgu', editor: true }
    if (q.get('p')) return { section: 'projeler', title: 'AI video projesi', editor: true }
    if (q.get('news')) return START.news!
    if (start && Object.hasOwn(START, start)) return START[start]!
    if (q.get('eski') === '1') return making('kurgu', 'Eski Video Merkezi')
    const tab = q.get('sekme')
    if (tab === 'projeler') return { section: 'projeler', title: 'Projeler' }
    if (tab === 'uretimler') return { section: 'uretimler', title: 'Üretim merkezi' }
    if (tab === 'sablonlar') return { section: 'sablonlar', title: 'Şablonlar', tab: '/admin/video?sekme=sablonlar' }
    return { section: 'genel', title: 'Üretim merkeziniz' }
  }
  if (pathname === '/admin/ai-studyo') {
    const tur = q.get('tur') ?? ''
    const title = ['video', 'film', 'uzun', 'v2v'].includes(tur) ? 'AI video / film' : q.get('avatar') || q.get('karakter') || ['sunum', 'avatar', 'skec', 'ceviri', 'tts', 'muzik'].includes(tur) ? 'AI sunucu / anlatım' : null
    if (title) return { section: 'ai', title, tab: '/admin/ai-studyo' }
  }
  // Reels ekranının «Kaydedilenler» sekmesi menüde kendi bölümüdür; ekran düzeni (üretim tezgâhı) aynı kalır
  if (pathname === STUDIO_REELS_HREF && q.get('mode') === 'library') return { section: 'kaydedilenler', create: 'reels', title: 'Kaydedilen Reels' }
  if (pathname === '/admin/planlananlar') return q.get('studyo') === '1' ? { section: 'takvim', title: 'Haber Yayın Planı' } : null
  return SCREENS.find(([p]) => under(pathname, p))?.[1] ?? null
}

/** Ekran yüksekliğini dolduran üretim tezgâhları (sol · orta · sağ bölümler kendi içinde kayar). */
const WORK = new Set<StudioCreateId>(['reels', 'bulten', 'haber-video', 'metin-video', 'skor', 'etkinlik', 'teknoloji', 'liste', 'reklam'])
export const isStudioWork = (l: StudioLocation | null) => Boolean((l?.create && WORK.has(l.create)) || l?.title === 'Kendi videonu yükle' || l?.title === 'Görsel / sosyal post')

/** Sayfa başlığının altındaki tek satır açıklama. */
const DESC: Record<string, string> = {
  'Üretim merkeziniz': 'Haberden yayına, tek çalışma alanı.',
  Projeler: 'Bütün üretimler tek listede: kurgu, AI video, bülten ve kaydedilen Reels',
  'Medya kütüphanesi': 'Kaynak → hak bilgisi → önizleme → projede kullan',
  'Günün öne çıkanları': 'Kaynak → düzenli bülten → inceleme',
  'Görsel / sosyal post': 'Proje / Kaynaklar / Düzenle / Kontrol',
  'Linkten İçe Aktar': 'Bağlantıyı yapıştırın; video ve görselleri indirin',
  İndirmeler: 'Süren ve sırada bekleyen indirmeler',
  İndirilenler: 'Bağlantıdan indirilen medya dosyaları',
  Hatalar: 'Tamamlanamayan indirmeler ve nedenleri',
  Şablonlar: 'Video, yazı ve efekt şablonları',
  'AI üretim masası': 'Fikir → plan → inceleme → kontrollü üretim',
  'AI video / film': 'Proje / Kaynaklar / Düzenle / Kontrol',
  'AI sunucu / anlatım': 'Proje / Kaynaklar / Düzenle / Kontrol',
  'Reels oluştur': 'Kaynak → plan → düzenle → kontrol',
  Karakterler: 'Özgün karakter ve sunucular',
  'Seslendirme stüdyosu': 'Ses kütüphanesi • Kategori kuralları • Telaffuz',
  'Kaydedilen Reels': 'Hazırlanan videolar; paylaşım durumu, yeniden paylaşım ve indirme',
  'Üretim merkezi': 'Taslak ayrı • kuyruk ayrı • çıktı ayrı. Son 24 saatin işleri; sosyal medya yayını burada değildir.',
  'Haber Yayın Planı': 'Planlanan haber ve paylaşımlar',
  Ayarlar: 'İçe aktarma ve üretim varsayılanları',
}
export const studioDesc = (l: StudioLocation | null) => (l ? DESC[l.title] : undefined)

/** Üretim ekranının «+ Yeni proje» penceresindeki grubu (konum satırında görünür). */
export const studioCreateGroup = (id: StudioCreateId) => STUDIO_CREATE_GROUPS.find((g) => g.items.some((i) => i.id === id))?.label ?? ''

export interface StudioBack {
  href: string
  label: string
}
export const STUDIO_HOME: StudioBack = { href: '/admin/video', label: 'Başlangıç' }
/**
 * Geri dönüş hedefi: üretim ekranından gelinen bölüme, alt sekmeden bölümün kendisine, bölümden Genel Bakış'a.
 * Genel Bakış'ta null (stüdyonun üstü yoktur).
 */
export function studioBack(location: StudioLocation | null, last: StudioBack | null): StudioBack | null {
  if (!location) return last ?? STUDIO_HOME
  if (!location.section) return last ?? STUDIO_HOME
  if (location.section === 'genel') return null
  const s = STUDIO_SECTIONS.find((x) => x.id === location.section)!
  return location.editor || (location.tab && location.tab !== s.href) ? { href: s.href, label: s.label } : STUDIO_HOME
}

/**
 * Aynı ekranın ikinci adresi → tek geçerli adres. Parametreler korunur.
 * Eski bağlantılar çalışmaya devam eder; yalnız aynı kabukta açılırlar.
 */
export function studioCanonical(pathname: string, search: string): string | null {
  const q = new URLSearchParams(search)
  // Aynı kitaplığın eski görünümü: yetkisi ve bileşeni aynı, tek ekran kalır.
  if (pathname === '/admin/kaydedilen-reels' && isMediaStudioEnabled()) {
    q.set('mode', 'library')
    return `${STUDIO_REELS_HREF}?${q}`
  }
  const reels = pathname === '/admin/social/reels' || (pathname === '/admin/video' && q.get('sekme') === 'reels')
  if (!reels || !isMediaStudioEnabled()) return null
  if (pathname === '/admin/video') q.delete('sekme')
  const rest = q.toString()
  return rest ? `${STUDIO_REELS_HREF}?${rest}` : STUDIO_REELS_HREF
}

export type CenterTarget =
  | { kind: 'edit'; id: string }
  | { kind: 'story'; id: string }
  | { kind: 'start'; src: 'news' | 'text'; news: string | null }
  | { kind: 'view'; view: 'upload' | 'digest' | 'cut' | 'skor' }
  | { kind: 'create' }
  | { kind: 'hub' }

/** /admin/video parametrelerinin gösterdiği ekran (açılışta VideoCenter'ın kullandığı öncelik sırası). */
export function centerTarget(search: string): CenterTarget {
  const q = new URLSearchParams(search)
  const e = q.get('e')
  const p = q.get('p')
  const news = q.get('news')
  const st = q.get('start')
  if (e) return { kind: 'edit', id: e }
  if (p) return { kind: 'story', id: p }
  if (news) return { kind: 'start', src: 'news', news }
  if (st === 'news' || st === 'text') return { kind: 'start', src: st, news: null }
  if (st === 'upload' || st === 'digest' || st === 'cut' || st === 'skor') return { kind: 'view', view: st }
  if (q.get('olustur') === 'cihaz') return { kind: 'create' }
  return { kind: 'hub' }
}
