/**
 * MEDYA STÜDYOSU V2 KABUĞU — menü, «+ Yeni İçerik» ve adres → ekran eşlemesinin tek kaynağı.
 * Saf modül (React yok): yan menü, üst çubuk, mobil şerit ve testler aynı listeyi kullanır.
 * Yeni adres tanımlamaz; hepsi bugün çalışan sayfalardır.
 */
import type { CmsPermission } from '@/types/cms'
import type { AiJobType } from '@/lib/aiStudio/model'
import { isMediaStudioEnabled } from './featureFlag'

export type StudioSectionId = 'genel' | 'projeler' | 'kutuphane' | 'sablonlar' | 'ai' | 'uretimler' | 'takvim'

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
  tabs?: StudioTab[]
}

export const STUDIO_ROOT_LABEL = 'Medya Stüdyosu'
/** Planlananlar haber masasının da sayfası: stüdyo menüsünden açılınca bu işaretle stüdyo kabuğunda kalır. */
export const STUDIO_CALENDAR_HREF = '/admin/planlananlar?studyo=1'
export const STUDIO_REELS_HREF = '/admin/media-studio/reels'

const SOCIAL: CmsPermission[] = ['social:view']
const VIDEO: CmsPermission[] = ['video:read']

/** Marka Merkezi henüz yok; çalışmayan bölüm menüde gösterilmez. */
export const STUDIO_SECTIONS: StudioSection[] = [
  { id: 'genel', label: 'Genel Bakış', href: '/admin/video', requiredPermissions: ['social:view', 'video:read'] },
  { id: 'projeler', label: 'Projelerim', href: '/admin/video?sekme=projeler', requiredPermissions: SOCIAL },
  {
    id: 'kutuphane',
    label: 'Medya Kütüphanesi',
    href: '/admin/videos',
    requiredPermissions: VIDEO,
    tabs: [
      { href: '/admin/videos', label: 'Video Kütüphanesi', requiredPermissions: VIDEO },
      { href: '/admin/media-studio', label: 'Linkten İçe Aktar', requiredPermissions: VIDEO, exact: true, enabled: isMediaStudioEnabled },
      { href: '/admin/media-studio/jobs', label: 'İndirmeler', requiredPermissions: VIDEO, enabled: isMediaStudioEnabled },
      { href: '/admin/media-studio/library', label: 'İndirilenler', requiredPermissions: VIDEO, enabled: isMediaStudioEnabled },
      { href: '/admin/media-studio/failed', label: 'Hatalar', requiredPermissions: VIDEO, enabled: isMediaStudioEnabled },
      { href: '/admin/media-studio/settings', label: 'İçe Aktarma Ayarları', requiredPermissions: VIDEO, enabled: isMediaStudioEnabled },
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
  {
    id: 'ai',
    label: 'AI Araçları',
    href: '/admin/ai-studyo',
    requiredPermissions: SOCIAL,
    tabs: [
      { href: '/admin/ai-studyo', label: 'AI Stüdyo (GPU)', requiredPermissions: SOCIAL },
      { href: '/admin/karakter-studyosu', label: 'Karakterler', requiredPermissions: SOCIAL },
      { href: '/admin/media-studio/reels/ayarlar', label: 'Seslendirme', requiredPermissions: SOCIAL, enabled: isMediaStudioEnabled },
    ],
  },
  { id: 'uretimler', label: 'Üretimler', href: '/admin/gorev-merkezi', requiredPermissions: SOCIAL },
  { id: 'takvim', label: 'Yayın Takvimi', href: STUDIO_CALENDAR_HREF, requiredPermissions: ['news:read'] },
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
      { id: 'post-karti', label: 'Görsel gönderi', desc: 'Son haberlerden post kartı', href: '/admin/social/gorsel', requiredPermissions: ['social:manage'] },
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
  section: StudioSectionId
  title: string
  /** Alt sekme satırında etkin olan adres. */
  tab?: string
}

const START_TITLE: Record<string, string> = { news: 'Haber videosu', text: 'Metinden video', digest: 'Günün bülteni', skor: 'Skor videosu', upload: 'Kendi videonu yükle', cut: 'Video kes ve böl' }
/** Uzun önek önce: ilk eşleşen kazanır. */
const SCREENS: Array<[prefix: string, StudioLocation]> = [
  ['/admin/media-studio/reels/ayarlar', { section: 'ai', title: 'Seslendirme', tab: '/admin/media-studio/reels/ayarlar' }],
  ['/admin/media-studio/reels', { section: 'genel', title: 'Reels / Shorts' }],
  ['/admin/media-studio/jobs', { section: 'kutuphane', title: 'İndirmeler', tab: '/admin/media-studio/jobs' }],
  ['/admin/media-studio/library', { section: 'kutuphane', title: 'İndirilenler', tab: '/admin/media-studio/library' }],
  ['/admin/media-studio/workspaces', { section: 'kutuphane', title: 'Medya dosyası', tab: '/admin/media-studio/library' }],
  ['/admin/media-studio/failed', { section: 'kutuphane', title: 'Hatalar', tab: '/admin/media-studio/failed' }],
  ['/admin/media-studio/settings', { section: 'kutuphane', title: 'İçe Aktarma Ayarları', tab: '/admin/media-studio/settings' }],
  ['/admin/media-studio', { section: 'kutuphane', title: 'Linkten İçe Aktar', tab: '/admin/media-studio' }],
  ['/admin/videos/queue', { section: 'kutuphane', title: 'AI Video Kuyruğu' }],
  ['/admin/videos', { section: 'kutuphane', title: 'Video Kütüphanesi', tab: '/admin/videos' }],
  ['/admin/kart-studyosu', { section: 'sablonlar', title: 'Haber Kartları', tab: '/admin/kart-studyosu' }],
  ['/admin/ai-studyo', { section: 'ai', title: 'AI Stüdyo', tab: '/admin/ai-studyo' }],
  ['/admin/karakter-studyosu', { section: 'ai', title: 'Karakterler', tab: '/admin/karakter-studyosu' }],
  ['/admin/etkinlik-studyosu', { section: 'genel', title: 'Etkinlik videosu' }],
  ['/admin/teknoloji-studyosu', { section: 'genel', title: 'Teknoloji videosu' }],
  ['/admin/liste-studyosu', { section: 'genel', title: 'Liste videosu' }],
  ['/admin/reklam-studyosu', { section: 'genel', title: 'Reklam videosu' }],
  ['/admin/gorev-merkezi', { section: 'uretimler', title: 'Üretimler' }],
]
const under = (pathname: string, p: string) => pathname === p || pathname.startsWith(`${p}/`)

/** Adresin stüdyodaki yeri; stüdyo sayfası değilse null (kabuk çizilmez). */
export function studioLocation(pathname: string, search: string): StudioLocation | null {
  const q = new URLSearchParams(search)
  if (pathname === '/admin/video') {
    const start = q.get('start')
    if (q.get('news')) return { section: 'genel', title: START_TITLE.news! }
    if (start && START_TITLE[start]) return { section: 'genel', title: START_TITLE[start]! }
    const tab = q.get('sekme')
    if (tab === 'projeler') return { section: 'projeler', title: 'Projelerim' }
    if (tab === 'sablonlar') return { section: 'sablonlar', title: 'Şablonlar', tab: '/admin/video?sekme=sablonlar' }
    return { section: 'genel', title: 'Genel Bakış' }
  }
  if (pathname === '/admin/planlananlar') return q.get('studyo') === '1' ? { section: 'takvim', title: 'Yayın Takvimi' } : null
  return SCREENS.find(([p]) => under(pathname, p))?.[1] ?? null
}

/**
 * Aynı ekranın ikinci adresi → tek geçerli adres. Parametreler korunur.
 * Eski bağlantılar çalışmaya devam eder; yalnız aynı kabukta açılırlar.
 */
export function studioCanonical(pathname: string, search: string): string | null {
  const q = new URLSearchParams(search)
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
