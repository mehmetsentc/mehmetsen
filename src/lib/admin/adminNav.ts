/**
 * ADMIN-SHELL — yönetim panelinin TEK gezinme tanımı.
 *
 * Sol menü yalnız çalışma alanlarını gösterir (src/lib/admin/workspaces.ts). Seçilen alanın alt bölümleri
 * üst çubuğun altındaki tek sekme satırında durur; menü içinde menü ve üçüncü menü seviyesi yoktur.
 * Bu modül saftır (React yok) ve yalnız SUNUMDUR: rota, yetki, bayrak ya da API değiştirmez.
 * Bayrak değerleri okunur, değiştirilmez. Asıl yetki her zaman sayfada ve API'dedir.
 * Belge: docs/admin/ADMIN_TARGET_MAP.md
 */
import type { CmsPermission } from '@/types/cms'
import { ADMIN_NAV as SOSYAL_ADMIN_NAV, BASE as SOSYAL_BASE, MAIN_NAV as SOSYAL_MAIN_NAV } from '@/components/admin/sosyal/nav'
import { STUDIO_SECTIONS, studioLocation } from '@/media-studio/studioNav'
import { MERCEK_ROOT, MERCEK_SECTIONS } from '@/lib/mercek/nav'
import { findSocialStudioLocation, resolveSocialTabHref, visibleSocialStudioSections } from './socialStudioNav'
import { WORKSPACES, workspaceForPath, workspaceHome, type Workspace, type WorkspaceId } from './workspaces'

export type AdminNavCountKey = 'pending' | 'draft' | 'inbox' | 'messages' | 'comments'

export interface AdminNavTab {
  id: string
  href: string
  label: string
  /** Bunlardan biri varsa sekme görünür. Boşsa çalışma alanının izni yeter. */
  anyOf?: CmsPermission[]
  superAdminOnly?: boolean
  /** Yalnız tam yol eşleşir (alt yolları başka sekmeye ait olan kök sayfalar). */
  exact?: boolean
  /** Bu sekmeye ait diğer adresler. `yol?param=deger` biçimi de olur. */
  matches?: string[]
  countKey?: AdminNavCountKey
  /** Seyrek kullanılan ekran: sekme satırının sonundaki tek «Diğer» menüsünde durur. */
  more?: boolean
}

export interface AdminNavFlags {
  socialV3: boolean
  mediaStudio: boolean
  studioShell: boolean
  apiCenter: boolean
  mercek: boolean
}

export interface AdminNavAccess {
  can: (p: CmsPermission) => boolean
  isSuperAdmin: boolean
}

/** Sol menüdeki kısa ad (dar şerit ipucu ve telefon menüsü aynı adı kullanır). */
export const WORKSPACE_SHORT: Record<WorkspaceId, string> = {
  operasyon: 'Operasyon',
  haber: 'Haber Masası',
  medya: 'Medya Stüdyosu',
  sosyal: 'Sosyal Medya',
  rehber: 'Şehir Rehberi',
  kaynak: 'AI Yönetimi',
  organizasyon: 'Yayıncı ve İl Ağı',
  sistem: 'Sistem',
  mercek: 'MERCEK',
}

const OPERASYON: AdminNavTab[] = [
  { id: 'genel', href: '/admin', label: 'Genel Bakış', exact: true, matches: ['/admin/dashboard'] },
  { id: 'canli', href: '/admin/live-center', label: 'Canlı Merkez', anyOf: ['news:read'] },
  { id: 'gorev', href: '/admin/gorev-merkezi', label: 'Görev Merkezi', anyOf: ['social:view'] },
  { id: 'analitik', href: '/admin/analytics', label: 'Analitik', anyOf: ['analytics:read'] },
  { id: 'cok-okunan', href: '/admin/most-read', label: 'En Çok Okunanlar', anyOf: ['analytics:read'] },
  { id: 'newsroom', href: '/admin/newsroom', label: 'AI Newsroom', anyOf: ['ai:use'], more: true },
  { id: 'sikayet', href: '/admin/reports', label: 'Okur Şikâyetleri', anyOf: ['users:read'], more: true },
]

const HABER: AdminNavTab[] = [
  { id: 'haberler', href: '/admin/news', label: 'Haberler', anyOf: ['news:read'], matches: ['/admin/posts'] },
  { id: 'onay', href: '/admin/approvals', label: 'Onay Bekleyenler', anyOf: ['news:read'], matches: ['/admin/news?filter=pending'], countKey: 'pending' },
  { id: 'taslak', href: '/admin/news?filter=draft', label: 'Taslaklar', anyOf: ['news:read'], countKey: 'draft' },
  { id: 'plan', href: '/admin/planlananlar', label: 'Planlananlar', anyOf: ['news:read'] },
  { id: 'arsiv', href: '/admin/archive', label: 'Arşiv', anyOf: ['news:read'] },
  { id: 'mail', href: '/admin/inbox', label: 'Mail Kutusu', anyOf: ['news:read'], countKey: 'inbox' },
  { id: 'okur', href: '/admin/submissions', label: 'Okur Haberleri', anyOf: ['news:read'] },
  { id: 'ai-asistan', href: '/admin/ai/news', label: 'AI Haber Asistanı', anyOf: ['ai:use'], more: true },
  { id: 'hizli', href: '/admin/quick', label: 'Hızlı Haber', anyOf: ['news:create'], more: true },
  { id: 'yazarlar', href: '/admin/authors', label: 'Yazarlar', anyOf: ['authors:read'], more: true },
  { id: 'editorler', href: '/admin/editors', label: 'Editörler', anyOf: ['editors:read'], more: true },
  { id: 'bulten', href: '/admin/newsletter', label: 'E-posta Bülteni', anyOf: ['users:read'], more: true },
]

/** Veriyi zamanlı görevler toplar; bu ekranlar içerik üretimi için gösterir. İş Kariyer: kullanıcıların girdiği ilanlar. */
const REHBER: AdminNavTab[] = [
  { id: 'etkinlik', href: '/admin/events', label: 'Etkinlikler', anyOf: ['news:read'] },
  { id: 'eczane', href: '/admin/eczaneler', label: 'Eczaneler', anyOf: ['news:read'] },
  { id: 'is-ilani', href: '/admin/is-ilanlari', label: 'İş İlanları', anyOf: ['news:read'] },
  { id: 'is-kariyer', href: '/admin/job-classifieds', label: 'İş Kariyer', anyOf: ['news:publish'], more: true },
]

/** Stüdyo kabuğu kapalıyken Medya Stüdyosu'nun bugünkü sekmeleri (eski «Medya Merkezi» satırı). */
function mediaLegacy(flags: AdminNavFlags): AdminNavTab[] {
  const ms = flags.mediaStudio
  return [
    { id: 'video', href: '/admin/video', label: 'Video Üret', anyOf: ['social:view', 'video:read'], matches: ['/admin/reklam-studyosu', '/admin/liste-studyosu', '/admin/teknoloji-studyosu', '/admin/etkinlik-studyosu', '/admin/ai/video'] },
    ...(ms ? [{ id: 'reels', href: '/admin/media-studio/reels', label: 'Hızlı Reels', anyOf: ['social:view'] as CmsPermission[], matches: ['/admin/social/reels'] }] : []),
    { id: 'kaydedilen', href: '/admin/kaydedilen-reels', label: 'Kaydedilen Reels', anyOf: ['social:view'] },
    { id: 'kart', href: '/admin/kart-studyosu', label: 'Haber Kartları', anyOf: ['social:view'] },
    { id: 'kutuphane', href: '/admin/videos', label: 'Video Kütüphanesi', anyOf: ['video:read'] },
    ...(ms ? [{ id: 'ice-aktar', href: '/admin/media-studio', label: 'Linkten İçe Aktar', anyOf: ['video:read'] as CmsPermission[] }] : []),
    ...(ms ? [{ id: 'ses', href: '/admin/media-studio/reels/ayarlar', label: 'Seslendirme Stüdyosu', anyOf: ['social:view'] as CmsPermission[] }] : []),
    { id: 'ai-studyo', href: '/admin/ai-studyo', label: 'AI Stüdyo', anyOf: ['social:view'], matches: ['/admin/karakter-studyosu'] },
  ]
}

/**
 * Stüdyo kabuğu açıkken sekmeler stüdyonun kendi bölümleridir (studioNav.ts tek kaynak).
 * «Üretimler» stüdyonun kendi adresinde açılır (?sekme=uretimler). Haber Yayın Planı (Haber Masası › Planlananlar)
 * burada ikinci kez listelenmez: her adresin tek sahibi vardır.
 */
function mediaStudioTabs(): AdminNavTab[] {
  return STUDIO_SECTIONS.filter((s) => s.id !== 'takvim' && (!s.enabled || s.enabled())).map((s) => ({
    id: s.id,
    href: s.href,
    label: s.label,
    anyOf: s.requiredPermissions,
    more: s.more,
  }))
}

function sosyalV3(): AdminNavTab[] {
  const tab = (n: (typeof SOSYAL_MAIN_NAV)[number], more: boolean): AdminNavTab => ({
    id: n.id,
    href: n.href,
    label: n.label,
    anyOf: [n.need],
    exact: n.id === 'overview',
    matches: n.id === 'accounts' ? [`${SOSYAL_BASE}/hesap`] : undefined,
    countKey: n.badge,
    more,
  })
  return [
    ...SOSYAL_MAIN_NAV.map((n) => tab(n, false)),
    ...SOSYAL_ADMIN_NAV.map((n) => tab(n, true)),
    // Eski ekranlar silinmez; tek bağlantıyla açık kalır (uyumluluk).
    { id: 'eski', href: '/admin/social/overview', label: 'Eski ekranlar', anyOf: ['social:view'], matches: ['/admin/social', '/admin/hesap-merkezi', '/admin/smm'], more: true },
  ]
}

const SOSYAL_LEGACY_MAIN = new Set(['overview', 'accounts', 'content', 'calendar', 'queue', 'inbox', 'engagement', 'analytics'])

function sosyalLegacy(flags: AdminNavFlags, access: AdminNavAccess): AdminNavTab[] {
  return visibleSocialStudioSections(access).map((s) => ({
    id: s.id,
    href: resolveSocialTabHref(s.tabs[0].href, flags.mediaStudio),
    label: s.label,
    more: !SOSYAL_LEGACY_MAIN.has(s.id),
  }))
}

const KAYNAK: AdminNavTab[] = [
  { id: 'crawler', href: '/admin/crawler', label: 'Crawler ve Kaynaklar', anyOf: ['news:read'] },
  { id: 'org', href: '/admin/ai-org', label: 'AI Organizasyonu', anyOf: ['agents:manage'] },
  { id: 'editorler', href: '/admin/ai-editors', label: 'AI Editörler', anyOf: ['ai:use'] },
  { id: 'ajanlar', href: '/admin/ai-agents', label: 'AI Ajanlar', anyOf: ['agents:manage'] },
  { id: 'gorevler', href: '/admin/ai-tasks', label: 'AI Görevler', anyOf: ['ai:use'] },
  { id: 'talimat', href: '/admin/ai-instructions', label: 'Talimatlar', anyOf: ['ai:instructions'] },
  { id: 'hafiza', href: '/admin/ai-memory', label: 'Hafıza', anyOf: ['ai:configure'] },
  { id: 'ogrenme', href: '/admin/ai-learning', label: 'Öğrenme', anyOf: ['ai:configure'] },
  { id: 'maliyet', href: '/admin/ai-usage', label: 'AI Maliyet', anyOf: ['ai:use'] },
  { id: 'modeller', href: '/admin/ai-models', label: 'AI Modelleri', anyOf: ['ai:models', 'ai:configure'], more: true },
  { id: 'performans', href: '/admin/ai-performance', label: 'AI Performans', anyOf: ['ai:use'], more: true },
  { id: 'loglar', href: '/admin/ai-logs', label: 'AI Logları', anyOf: ['logs:view', 'ai:configure'], more: true },
  { id: 'akis-kalite', href: '/admin/feed-quality', label: 'Akış Kalitesi', anyOf: ['algorithm:view'], more: true },
]

const ORGANIZASYON: AdminNavTab[] = [
  { id: 'yayincilar', href: '/admin/publishers', label: 'Yayıncılar', anyOf: ['system:settings'] },
  { id: 'haklar', href: '/admin/canonical-drafts/rights', label: 'Yayın Hakları', anyOf: ['news:edit'], matches: ['/admin/canonical-drafts'] },
  { id: 'iller', href: '/admin/locations', label: '81 İl ve Lokasyon', anyOf: ['locations:manage'] },
  { id: 'ekip', href: '/admin/ekip', label: 'İl Ekipleri', anyOf: ['users:assign_role'] },
  { id: 'kullanicilar', href: '/admin/users', label: 'Kullanıcılar', anyOf: ['users:read'] },
  { id: 'roller', href: '/admin/roles', label: 'Roller ve Yetkiler', anyOf: ['roles:manage'] },
]

const MERCEK: AdminNavTab[] = MERCEK_SECTIONS.map((s) => ({
  id: s.id,
  href: s.href,
  label: s.short,
  anyOf: [s.need],
  exact: s.id === 'merkez',
  matches: s.id === 'arsiv' ? [`${MERCEK_ROOT}/arastirma`] : undefined,
  more: s.more,
}))

function sistem(flags: AdminNavFlags): AdminNavTab[] {
  return [
    { id: 'ayarlar', href: '/admin/settings', label: 'Global Ayarlar', anyOf: ['system:settings'] },
    { id: 'kategoriler', href: '/admin/categories', label: 'Kategoriler', anyOf: ['news:read'] },
    { id: 'sayfa', href: '/admin/page-controls', label: 'Sayfa Kontrolleri', anyOf: ['pages:manage'] },
    { id: 'dizilim', href: '/admin/global-layout', label: 'Global Dizilim', anyOf: ['pages:manage'] },
    { id: 'algoritma', href: '/admin/feed-algorithm', label: 'Algoritma', anyOf: ['algorithm:view'] },
    { id: 'reklam', href: '/admin/ads', label: 'Reklam Alanları', anyOf: ['seo:edit'] },
    ...(flags.apiCenter ? [{ id: 'api', href: '/admin/api-merkezi', label: 'API Merkezi', anyOf: ['system:api_keys'] as CmsPermission[], matches: ['/admin/api-management'] }] : []),
    { id: 'saglik', href: '/admin/system-health', label: 'Sistem Durumu', anyOf: ['system:settings'] },
    { id: 'seo', href: '/admin/seo', label: 'SEO', anyOf: ['seo:read'], more: true },
    { id: 'cron', href: '/admin/cron', label: 'Cron', anyOf: ['cron:read'], more: true },
    { id: 'log', href: '/admin/audit-logs', label: 'Denetim Kayıtları', anyOf: ['logs:view'], more: true },
    ...(flags.apiCenter ? [] : [{ id: 'api-eski', href: '/admin/api-management', label: 'API Yönetimi', anyOf: ['system:api_keys'] as CmsPermission[], more: true }]),
  ]
}

function rawTabs(id: WorkspaceId, flags: AdminNavFlags, access: AdminNavAccess): AdminNavTab[] {
  switch (id) {
    case 'operasyon':
      return OPERASYON
    case 'haber':
      return HABER
    case 'medya':
      return flags.studioShell ? mediaStudioTabs() : mediaLegacy(flags)
    case 'sosyal':
      return flags.socialV3 ? sosyalV3() : sosyalLegacy(flags, access)
    case 'rehber':
      return REHBER
    case 'kaynak':
      return KAYNAK
    case 'organizasyon':
      return ORGANIZASYON
    case 'sistem':
      return sistem(flags)
    case 'mercek':
      return flags.mercek ? MERCEK : []
  }
}

/** Kullanıcının bu çalışma alanında görebildiği sekmeler (görünürlük; yetki sayfa ve API'de). */
export function workspaceTabs(id: WorkspaceId, flags: AdminNavFlags, access: AdminNavAccess): AdminNavTab[] {
  return rawTabs(id, flags, access).filter((t) => (!t.superAdminOnly || access.isSuperAdmin) && (!t.anyOf || t.anyOf.some((p) => access.can(p))))
}

function scoreOne(target: string, exact: boolean, pathname: string, search: string): number {
  const [path, query = ''] = target.split('?')
  if (query) {
    if (pathname !== path) return 0
    const have = new URLSearchParams(search)
    for (const [k, v] of new URLSearchParams(query)) if (have.get(k) !== v) return 0
    return 1000 + path.length
  }
  if (pathname === path) return path.length
  return !exact && path !== '/admin' && pathname.startsWith(`${path}/`) ? path.length : 0
}

/** Etkin sekme: en özgül eşleşme kazanır (sorgulu adres > uzun önek > kısa önek). Yoksa null. */
const STUDIO_LEGACY_SECTION: Record<string, string> = { '/admin/kaydedilen-reels': 'kaydedilenler', '/admin/ai/video': 'ai' }

export function activeTab(tabs: AdminNavTab[], id: WorkspaceId, pathname: string, search: string, flags: AdminNavFlags): AdminNavTab | null {
  if (id === 'medya' && flags.studioShell) {
    // Stüdyo haritasında yeri olmayan eski tekil sayfalar da bir sekmeye bağlanır (sahipsiz ekran kalmaz).
    const section = studioLocation(pathname, search)?.section ?? STUDIO_LEGACY_SECTION[pathname]
    const lit = STUDIO_SECTIONS.find((s) => s.id === section)?.parent ?? section
    return (lit && tabs.find((t) => t.id === lit)) || null
  }
  if (id === 'sosyal' && !flags.socialV3) {
    const section = findSocialStudioLocation(pathname)?.section.id
    return (section && tabs.find((t) => t.id === section)) || null
  }
  let best: AdminNavTab | null = null
  let top = 0
  for (const t of tabs) {
    const s = Math.max(scoreOne(t.href, Boolean(t.exact), pathname, search), ...(t.matches ?? []).map((m) => scoreOne(m, false, pathname, search)))
    if (s > top) (best = t), (top = s)
  }
  return best
}

export type AdminPrimaryAction = { label: string; href: string } | { label: string; create: 'studio' }

/**
 * Bağlama göre tek ana işlem (üst çubukta). Aynı düğme ikinci kez çizilmez; hedef ekranın kendisindeyken gizlenir.
 * Sosyal hesap sayfasında hesap bağlamı taşınır (?hesap=).
 */
const SOSYAL_ACCOUNT_AWARE = ['gelen-kutusu', 'yorumlar', 'paylasimlar', 'takvim', 'analiz', 'otomasyonlar', 'olustur'].map((x) => `${SOSYAL_BASE}/${x}`)

/** Sosyal Medya'da üzerinde çalışılan hesap: hesap sayfasının adresi ya da genel ekrandaki `?hesap=` süzgeci. */
export function sosyalAccountContext(pathname: string, search: string): string {
  const fromPath = pathname.startsWith(`${SOSYAL_BASE}/hesap/`) ? decodeURIComponent(pathname.split('/')[4] ?? '') : ''
  const id = fromPath || new URLSearchParams(search).get('hesap') || ''
  return /^[a-z]+_[A-Za-z0-9_-]{1,64}$/.test(id) ? id : ''
}

/**
 * Sekme bağlantısına çalışma bağlamını ekler: Sosyal Medya'da seçili hesap, hesabı okuyan ekranlara
 * (`?hesap=`) taşınır — kullanıcı ekran değiştirince aynı hesabı yeniden seçmez. Diğer bağlantılar değişmez.
 */
export function carryAccountContext(ws: WorkspaceId | null, href: string, pathname: string, search: string, flags: AdminNavFlags): string {
  if (ws !== 'sosyal' || !flags.socialV3 || !SOSYAL_ACCOUNT_AWARE.includes(href)) return href
  const id = sosyalAccountContext(pathname, search)
  return id ? `${href}?hesap=${encodeURIComponent(id)}` : href
}

export function primaryAction(ws: WorkspaceId | null, pathname: string, flags: AdminNavFlags, can: (p: CmsPermission) => boolean, search = ''): AdminPrimaryAction | null {
  if (ws === 'operasyon' || ws === 'haber') {
    if (!can('news:create') || pathname === '/admin/news/create' || pathname === '/admin/quick') return null
    return { label: 'Yeni haber', href: '/admin/news/create' }
  }
  if (ws === 'medya') {
    if (!can('social:view')) return null
    return flags.studioShell ? { label: 'Yeni proje', create: 'studio' } : pathname === '/admin/video' ? null : { label: 'Yeni içerik', href: '/admin/video' }
  }
  // MERCEK: yeni dosya «Başla» ekranında açılır; oradayken düğme gizlenir (ekranın kendi ana işlemi vardır).
  if (ws === 'mercek') return can('mercek:research') && pathname !== MERCEK_ROOT ? { label: 'Yeni dosya', href: MERCEK_ROOT } : null
  if (ws === 'sosyal') {
    if (!can('social:view')) return null
    if (!flags.socialV3) return pathname === '/admin/social/shares' ? null : { label: 'İçerik oluştur', href: '/admin/social/shares' }
    if (pathname === `${SOSYAL_BASE}/olustur`) return null
    const account = sosyalAccountContext(pathname, search)
    return { label: 'İçerik oluştur', href: `${SOSYAL_BASE}/olustur${account ? `?hesap=${encodeURIComponent(account)}` : ''}` }
  }
  return null
}

/** İl / ilçe / kategori editörü: yalnız kendi bölümü (eski «Bölümüm» menüsüyle aynı öğeler). */
export function scopedTabs(rights: { create: boolean; ads: boolean; manageStaff: boolean }): AdminNavTab[] {
  return [
    { id: 'haberlerim', href: '/admin/news', label: 'Haberlerim' },
    { id: 'onay', href: '/admin/news?filter=pending', label: 'Onay Bekleyenler' },
    { id: 'taslak', href: '/admin/news?filter=draft', label: 'Taslaklar' },
    ...(rights.create ? [{ id: 'yeni', href: '/admin/news/create', label: 'Yeni Haber' }] : []),
    ...(rights.ads || rights.manageStaff ? [{ id: 'reklam', href: '/admin/ads', label: 'Reklamlarım' }] : []),
    ...(rights.manageStaff ? [{ id: 'ekip', href: '/admin/ekip', label: 'Ekibim' }] : []),
  ]
}

export function activeScopedTab(tabs: AdminNavTab[], pathname: string, search: string): AdminNavTab | null {
  let best: AdminNavTab | null = null
  let top = 0
  for (const t of tabs) {
    const s = scoreOne(t.href, false, pathname, search)
    if (s > top) (best = t), (top = s)
  }
  return best
}

export interface AdminNavEntry {
  workspace: Workspace
  href: string
  tabs: AdminNavTab[]
}

/** Sol menü + telefon menüsü + komut paleti için: görünür çalışma alanları ve sekmeleri. */
export function adminNavTree(flags: AdminNavFlags, access: AdminNavAccess): AdminNavEntry[] {
  // Alan, içinde görülebilen en az bir sekme varsa çizilir (ör. yalnız haber okuyabilen editör Sistem › Kategoriler'i görür).
  return WORKSPACES.map((workspace) => {
      const tabs = workspaceTabs(workspace.id, flags, access)
      const home = workspaceHome(workspace, { socialV3: flags.socialV3 })
      // Giriş sayfasını göremeyen kişi ilk görebildiği sekmeye gider (boş ya da yetkisiz sayfa açılmaz).
      const href = tabs.some((t) => t.href === home) || tabs.length === 0 ? home : tabs[0].href
      return { workspace, href, tabs }
  }).filter((e) => e.tabs.length > 0)
}

/** Üst çubuktaki kısa konum: çalışma alanı ve etkin sekme (yoksa stüdyo ekranının adı). */
export function adminLocation(pathname: string, search: string, flags: AdminNavFlags, access: AdminNavAccess): { workspace: Workspace | null; tabs: AdminNavTab[]; tab: AdminNavTab | null; page: string | null } {
  const workspace = workspaceForPath(pathname)
  if (!workspace) return { workspace: null, tabs: [], tab: null, page: null }
  const tabs = workspaceTabs(workspace.id, flags, access)
  const tab = activeTab(tabs, workspace.id, pathname, search, flags)
  const studio = flags.studioShell ? studioLocation(pathname, search) : null
  return { workspace, tabs, tab, page: tab?.label ?? studio?.title ?? null }
}
