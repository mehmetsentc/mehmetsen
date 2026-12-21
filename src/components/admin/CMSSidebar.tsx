'use client'

import { onNewsCountsChanged } from '@/lib/admin/newsCountsEvents'
import { getWorkspace, workspaceForPath, type WorkspaceId } from '@/lib/admin/workspaces'
import { WorkspaceSwitcher } from '@/components/admin/os/WorkspaceSwitcher'
import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import {
  LayoutDashboard, Newspaper, Users,
  Bot, BarChart3, Clock, Settings,
  ArrowLeft, Zap, Shield, Radio, TrendingUp, Share2,
  BrainCircuit, ChevronDown, Flame, MapPin, Landmark, Globe,
  Trophy, Cpu, Heart, FlaskConical, Palette, Star, Tag, Utensils,
  Car, CircleDot, Music, Film, Theater, PartyPopper, Swords, Plane,
  Map, ShieldAlert, CloudRain, Leaf, Calendar, Bitcoin, BarChart2,
  Mail, Inbox, Archive, FileText, Network,
  ListTodo, BookOpen, GraduationCap, ScrollText, Layers,
  LayoutGrid, Activity, SlidersHorizontal, Building2, Timer, Coins, Radar, Search, Clapperboard, Mic2, Send, PanelLeftClose, PanelLeftOpen, type LucideIcon,
  Bookmark, ListChecks, MessageSquare, MessagesSquare, FolderOpen, Home, Shapes, Sparkles,
} from 'lucide-react'
import { getAdminCategoryGroups } from '@/constants/config'
import { cn } from '@/lib/utils'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import type { CmsPermission } from '@/types/cms'
import { isMediaStudioEnabled, isStudioV2ShellEnabled } from '@/media-studio/featureFlag'
import { STUDIO_CALENDAR_HREF, STUDIO_SECTIONS, type StudioSectionId } from '@/media-studio/studioNav'
import { adminNewsService } from '@/services/adminNewsService'
import { auth } from '@/lib/firebase/auth'
import { getCachedStaffScope, scopeHasRight, subscribeStaffScope, type MyStaffScope } from '@/lib/cms/staffScopeClient'
import { ADMIN_NAV as SOSYAL_ADMIN_NAV, MAIN_NAV as SOSYAL_MAIN_NAV, isSocialStudioV3Enabled, type ScreenId as SosyalScreenId } from '@/components/admin/sosyal/nav'
import { findSocialStudioLocation, isPlannedSection, resolveSocialTabHref, visibleSocialStudioSections, type SocialStudioAccess, type SocialStudioSectionId } from '@/lib/admin/socialStudioNav'

const CATEGORY_ICON_MAP: Record<string, LucideIcon> = {
  trend: Flame,
  gundem: Newspaper,
  'yerel-haber': MapPin,
  siyaset: Landmark,
  dunya: Globe,
  asayis: ShieldAlert,
  'son-dakika': Zap,
  ekonomi: TrendingUp,
  borsa: BarChart2,
  kripto: Bitcoin,
  spor: Trophy,
  futbol: CircleDot,
  basketbol: CircleDot,
  voleybol: CircleDot,
  hentbol: CircleDot,
  atletizm: Zap,
  gures: Swords,
  'dunya-kupasi-2026': Trophy,
  teknoloji: Cpu,
  saglik: Heart,
  bilim: FlaskConical,
  yasam: Leaf,
  gastronomi: Utensils,
  turizm: Plane,
  gezi: Map,
  otomobil: Car,
  meteoroloji: CloudRain,
  kultur: Palette,
  sinema: Film,
  tiyatro: Theater,
  konser: Music,
  festival: PartyPopper,
  magazin: Star,
  etkinlikler: Calendar,
}

function buildSidebarCategories() {
  return getAdminCategoryGroups().flatMap((group) =>
    group.categories.map((cat) => ({
      id: cat.id,
      label: cat.parentId ? `↳ ${cat.name}` : cat.name,
      icon: CATEGORY_ICON_MAP[cat.id] ?? Tag,
      color: cat.parentId ? 'text-slate-400' : 'text-slate-300',
    }))
  )
}

const CATEGORIES = buildSidebarCategories()

/** Sunucuda useEffect, istemcide useLayoutEffect (boyama öncesi uygulanır). */
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

/** Scroll a just-opened sidebar block into view once it has rendered. */
function revealSoon(selector: string) {
  if (typeof window === 'undefined') return
  window.requestAnimationFrame(() =>
    window.requestAnimationFrame(() => {
      document.querySelector(selector)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    })
  )
}
const COLLAPSE_KEY = 'cms_nav_collapsed_groups'
/** VIDEO-MERKEZI: the whole sidebar folds to the 72 px icon rail (remembered per browser). */
const RAIL_KEY = 'cms_nav_rail'
/**
 * MEDYA STÜDYOSU YAN MENÜ AYARI (8 Ara 2026): video / Reels / AI stüdyo sayfalarında çalışma alanı geniş olsun diye
 * sol menü varsayılan olarak 72 px ikon şeridine iner. Buradaki aç/daralt tercihi ayrı anahtarda saklanır;
 * sitenin geri kalanındaki menü tercihini değiştirmez.
 */
const MEDIA_RAIL_KEY = 'cms_nav_rail_media'
const MEDIA_STUDIO_PATHS = ['/admin/video', '/admin/videos', '/admin/media-studio', '/admin/social/reels', '/admin/reklam-studyosu', '/admin/liste-studyosu', '/admin/teknoloji-studyosu', '/admin/etkinlik-studyosu', '/admin/karakter-studyosu', '/admin/ai-studyo', '/admin/kart-studyosu']
export const isMediaStudioPath = (pathname: string) => MEDIA_STUDIO_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))

interface NavItem {
  /** UI-OS-1: Medya Stüdyosu bayrağı kapalıyken sayfa 404 verir; satır gizlenir (bayrak okunur, değiştirilmez) */
  requiresMediaStudio?: boolean
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  badge?: string
  /** Live count key from sidebar counts hook */
  countKey?: 'inbox' | 'draft' | 'pending' | 'scheduled' | 'published' | 'smmQueue'
  requiredPermissions?: CmsPermission[]
  exact?: boolean
  /** ADMIN-UX-1: other paths that also highlight this entry (its sub-tabs). */
  matches?: string[]
  /** bu öneklerde etkin sayılmaz (ör. Medya Merkezi, Seslendirme Stüdyosu sayfasında yanmaz) */
  notMatches?: string[]
  /** Faz 01: Social Studio bölümü — etkinlik tek kaynaktan (socialStudioNav) hesaplanır. */
  socialSection?: SocialStudioSectionId
}

interface NavGroup {
  id: string
  label: string
  items: NavItem[]
  /** ADMIN-UX-2: yönetim grubu — altta, varsayılan kapalı (içindeki sayfa açıksa açık). */
  admin?: boolean
}

// UI-OS-1: 7 çalışma alanı (src/lib/admin/workspaces.ts). Günlük işler (Operasyon, Haber Masası,
// Medya Stüdyosu, Sosyal Medya) üstte ve açık; yönetim alanları (AI Yönetimi, Yayıncı ve İl Ağı,
// Sistem) altta, varsayılan kapalı. Rotalar, yetkiler ve bayraklar değişmez; yalnız menüdeki yerler ve
// adlar standartlaşır. Grup kimlikleri (overview/newsroom/media/social/ai/system) eski kayıtlı
// açık-kapalı tercihleri korunsun diye aynen kalır.
const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    label: getWorkspace('operasyon').label,
    items: [
      { href: '/admin', label: 'Dashboard', icon: LayoutDashboard, exact: true },
      { href: '/admin/live-center', label: 'Canlı Haber Merkezi', icon: Activity, requiredPermissions: ['news:read'] },
      // GÖREV MERKEZİ: verilen her işin adım adım ilerleyişi. Medya Stüdyosu menüsünde de aynı adla (eskiden «Üretim Merkezi»).
      { href: '/admin/gorev-merkezi', label: 'Görev Merkezi', icon: ListChecks, requiredPermissions: ['social:view'] },
      { href: '/admin/analytics', label: 'Analitik', icon: BarChart3, requiredPermissions: ['analytics:read'], exact: true },
    ],
  },
  {
    id: 'newsroom',
    label: getWorkspace('haber').label,
    items: [
      { href: '/admin/news', label: 'Haberler', icon: Newspaper, requiredPermissions: ['news:read'], countKey: 'published', exact: true },
      { href: '/admin/approvals', label: 'Onay Bekleyenler', icon: Clock, requiredPermissions: ['news:read'], countKey: 'pending' },
      { href: '/admin/news?filter=draft', label: 'Taslaklar', icon: FileText, requiredPermissions: ['news:read'], countKey: 'draft' },
      { href: '/admin/planlananlar', label: 'Planlananlar', icon: Calendar, requiredPermissions: ['news:read'] },
      { href: '/admin/submissions', label: 'Okur Haberleri', icon: Inbox, requiredPermissions: ['news:read'] },
      { href: '/admin/inbox', label: 'Mail Kutusu', icon: Mail, requiredPermissions: ['news:read'], countKey: 'inbox' },
      { href: '/admin/events', label: 'Etkinlikler', icon: Calendar, requiredPermissions: ['news:read'] },
      { href: '/admin/archive', label: 'Arşiv', icon: Archive, requiredPermissions: ['news:read'] },
    ],
  },
  {
    id: 'media',
    label: getWorkspace('medya').label,
    items: [
      // Video üretimi, Reels, kütüphane, içe aktarma, stüdyolar ve ayarlar sayfanın üstündeki tek sekme satırında.
      {
        href: '/admin/video',
        label: 'Projeler ve Üretim',
        icon: Clapperboard,
        requiredPermissions: ['social:view', 'video:read'],
        matches: ['/admin/video', '/admin/videos', '/admin/media-studio', '/admin/reklam-studyosu', '/admin/liste-studyosu', '/admin/teknoloji-studyosu', '/admin/etkinlik-studyosu', '/admin/karakter-studyosu', '/admin/ai-studyo', '/admin/kart-studyosu'],
        notMatches: ['/admin/media-studio/reels/ayarlar'],
      },
      { href: '/admin/kaydedilen-reels', label: 'Kaydedilen Reels', icon: Bookmark, requiredPermissions: ['social:view'], exact: true },
      // Kategori sesleri, toplu ses atama, müzik deposu. Medya Stüdyosu bayrağı kapalıyken sayfa 404 verir → satır gizlenir.
      { href: '/admin/media-studio/reels/ayarlar', label: 'Seslendirme Stüdyosu', icon: Mic2, requiredPermissions: ['social:view'], requiresMediaStudio: true },
    ],
  },
  {
    // Social Studio bölümleri tek kaynaktan (socialStudioNav.ts / sosyal/nav.ts) üretilir — bkz. buildSocialGroupItems.
    id: 'social',
    label: getWorkspace('sosyal').label,
    items: [],
  },
  {
    id: 'ai',
    label: getWorkspace('kaynak').label,
    admin: true,
    items: [
      { href: '/admin/crawler', label: 'Crawler ve Kaynaklar', icon: Radar, requiredPermissions: ['news:read'], matches: ['/admin/crawler/'] },
      { href: '/admin/ai-org', label: 'AI Ekip', icon: Network, requiredPermissions: ['agents:manage', 'ai:use'], matches: ['/admin/ai-editors', '/admin/ai-agents'] },
      { href: '/admin/ai-tasks', label: 'AI Görevler', icon: ListTodo, requiredPermissions: ['ai:use'] },
      { href: '/admin/ai-instructions', label: 'Talimatlar ve Hafıza', icon: BookOpen, requiredPermissions: ['ai:instructions', 'ai:configure'], matches: ['/admin/ai-memory', '/admin/ai-learning'] },
      { href: '/admin/ai-usage', label: 'AI Maliyet', icon: Coins, requiredPermissions: ['ai:use'] },
    ],
  },
  {
    id: 'org',
    label: getWorkspace('organizasyon').label,
    admin: true,
    items: [
      { href: '/admin/publishers', label: 'Yayıncılar', icon: Landmark, requiredPermissions: ['system:settings'] },
      { href: '/admin/canonical-drafts/rights', label: 'Yayın Hakları', icon: Shield, requiredPermissions: ['news:edit'] },
      { href: '/admin/locations', label: '81 İl ve Lokasyon', icon: Building2, requiredPermissions: ['locations:manage'] },
      { href: '/admin/ekip', label: 'İl Ekipleri', icon: Users, requiredPermissions: ['users:assign_role'] },
      // «Ekip ve Yetkiler» adı Sosyal Stüdyo'nun kendi ekip ekranında kalır; CMS kullanıcı/rol ekranı ayrı adla.
      { href: '/admin/users', label: 'Kullanıcılar ve Roller', icon: Shield, requiredPermissions: ['users:read', 'roles:manage'], matches: ['/admin/roles'] },
    ],
  },
  {
    id: 'system',
    label: getWorkspace('sistem').label,
    admin: true,
    items: [
      { href: '/admin/settings', label: 'Global Ayarlar', icon: Settings, requiredPermissions: ['system:settings'] },
      { href: '/admin/categories', label: 'Kategoriler', icon: Tag, requiredPermissions: ['news:read'] },
      { href: '/admin/page-controls', label: 'Sayfa ve Dizilim', icon: LayoutGrid, requiredPermissions: ['pages:manage'], matches: ['/admin/global-layout'] },
      { href: '/admin/feed-algorithm', label: 'Algoritma', icon: SlidersHorizontal, requiredPermissions: ['algorithm:view'] },
      // Banner reklamları: ekle / düzenle / kaldır, alanlara (slot) göre süz.
      { href: '/admin/ads', label: 'Reklam Alanları', icon: LayoutGrid, requiredPermissions: ['seo:edit'] },
      { href: '/admin/system-health', label: 'Sağlık ve Loglar', icon: Activity, requiredPermissions: ['system:settings', 'cron:read', 'logs:view'], matches: ['/admin/cron', '/admin/audit-logs'] },
      ...(process.env.NEXT_PUBLIC_API_CENTER_ADMIN_ENABLED === 'true' ? [{ href: '/admin/api-merkezi', label: 'API Merkezi', icon: Network, requiredPermissions: ['system:api_keys'] as CmsPermission[], matches: ['/admin/api-merkezi/'] }] : []),
    ],
  },
]

/** UI-OS-1: menü grubu → çalışma alanı (varsayılan açık grup bulunulan çalışma alanınınkidir). */
const GROUP_WORKSPACE: Record<string, WorkspaceId> = {
  overview: 'operasyon', newsroom: 'haber', media: 'medya', social: 'sosyal', ai: 'kaynak', org: 'organizasyon', system: 'sistem',
}

/** Phase 2: navigation for il/ilçe/kategori editors — only their own section. */
function scopedNavGroups(scope: MyStaffScope): NavGroup[] {
  const items: NavItem[] = [
    { href: '/admin/news', label: 'Haberlerim', icon: Newspaper, requiredPermissions: ['news:read'], exact: true },
    { href: '/admin/news?filter=pending', label: 'Onay Bekleyenler', icon: Clock, requiredPermissions: ['news:read'] },
    { href: '/admin/news?filter=draft', label: 'Taslaklar', icon: FileText, requiredPermissions: ['news:read'] },
  ]
  if (scopeHasRight(scope, 'create')) {
    items.push({ href: '/admin/news/create', label: 'Yeni Haber', icon: Zap, requiredPermissions: ['news:create'] })
  }
  if (scopeHasRight(scope, 'ads') || scope.canManageStaff) {
    items.push({ href: '/admin/ads', label: 'Reklamlarım', icon: LayoutGrid, requiredPermissions: ['news:read'] })
  }
  if (scope.canManageStaff) {
    items.push({ href: '/admin/ekip', label: 'Ekibim', icon: Users, requiredPermissions: ['news:read'] })
  }
  return [{ id: 'scoped-desk', label: 'Bölümüm', items }]
}

function isActive(pathname: string, search: string, href: string, exact = false): boolean {
  const [path, query = ''] = href.split('?')
  if (exact) {
    if (pathname !== path) return false
    if (!query) {
      // Query-less exact item: inactive when another sibling owns a query on same path
      if (path === '/admin/social' && search.includes('panel=')) return false
      if (path === '/admin/analytics' && search.includes('scope=')) return false
      if (path === '/admin/news' && (search.includes('filter=') || search.includes('category='))) {
        return false
      }
      return true
    }
    return search.includes(query)
  }
  if (path === '/admin') return pathname === path
  if (pathname !== path && !pathname.startsWith(`${path}/`)) return false
  if (!query) {
    // Prefer exact query-less match when another item owns the query
    if (path === '/admin/news' && search.includes('filter=') && href === '/admin/news') return false
    if (path === '/admin/news' && search.includes('category=') && href === '/admin/news') return false
    if (path === '/admin/social' && search.includes('panel=')) return false
    if (path === '/admin/analytics' && search.includes('scope=')) return false
    // Nested child routes (e.g. /admin/smm/queue) must not activate the parent (/admin/smm)
    if (pathname.startsWith(`${path}/`)) return false
    return pathname === path
  }
  return pathname === path && search.includes(query)
}

const SOCIAL_SECTION_ICONS: Record<SocialStudioSectionId, React.ComponentType<{ className?: string }>> = {
  overview: BarChart2,
  accounts: Users,
  content: Send,
  calendar: Calendar,
  queue: ListTodo,
  inbox: MessagesSquare,
  engagement: MessageSquare,
  analytics: BarChart3,
  automation: Zap,
  creative: Clapperboard,
  network: Map,
  team: Shield,
  health: Activity,
  settings: Settings,
}

/** Faz 01: Social Studio bölümleri → menü satırları (bölüm başına tek satır; sekmeler sayfanın üstünde). */
const SOSYAL_ICONS: Partial<Record<SosyalScreenId, React.ComponentType<{ className?: string }>>> = {
  overview: BarChart2, accounts: Users, inbox: MessagesSquare, comments: MessageSquare, posts: ListTodo, compose: Send,
  calendar: Calendar, analytics: BarChart3, automation: Zap, network: Map, team: Shield, permissions: Shield, health: Activity, settings: Settings,
}

/** V3 açıkken «Sosyal Medya» grubu yeni Sosyal Stüdyo'nun (/admin/sosyal) ekranlarına girer; eski ekranlar tek satırla açık kalır. */
function buildSosyalV3Items(access: SocialStudioAccess): NavItem[] {
  const items: NavItem[] = [...SOSYAL_MAIN_NAV, ...SOSYAL_ADMIN_NAV]
    .filter((n) => access.can(n.need))
    .map((n) => ({ href: n.href, label: n.label, icon: SOSYAL_ICONS[n.id] ?? BarChart2, exact: n.id === 'overview', matches: n.id === 'overview' ? undefined : [`${n.href}/`] }))
  if (access.can('social:view')) {
    items.push({ href: '/admin/social/overview', label: 'Eski Sosyal Ekranlar', icon: Clapperboard, matches: ['/admin/social/', '/admin/hesap-merkezi', '/admin/smm/'] })
  }
  return items
}

function buildSocialGroupItems(access: SocialStudioAccess): NavItem[] {
  if (isSocialStudioV3Enabled()) return buildSosyalV3Items(access)
  const media = isMediaStudioEnabled()
  return visibleSocialStudioSections(access).map((section) => ({
    href: resolveSocialTabHref(section.tabs[0].href, media),
    label: section.label,
    icon: SOCIAL_SECTION_ICONS[section.id],
    badge: isPlannedSection(section) ? 'Yakında' : undefined,
    countKey: section.id === 'queue' ? ('smmQueue' as const) : undefined,
    socialSection: section.id,
  }))
}

const STUDIO_SECTION_ICONS: Partial<Record<StudioSectionId, React.ComponentType<{ className?: string }>>> = {
  genel: Home, projeler: FolderOpen, kaydedilenler: Bookmark, kutuphane: Film, sablonlar: Shapes, ai: Sparkles, uretimler: ListChecks, takvim: Calendar,
}

/**
 * MEDYA STÜDYOSU V2: stüdyo kendi çalışma alanında (kendi menüsüyle) açılır; buradaki satırlar oraya girişlerdir.
 * Reklam banner alanları (stüdyo dışı sayfa) yerinde kalır. Bayrak kapalıyken grup aynen döner.
 */
function studioNavGroup(group: NavGroup): NavGroup {
  if (group.id !== 'media' || !isStudioV2ShellEnabled()) return group
  return {
    ...group,
    label: group.label,
    items: [
      // UI-OS-1: Görev Merkezi (Operasyon Merkezi'nde) ve Yayın Takvimi (= Haber Masası › Planlananlar)
      // CMS menüsünde ikinci kez listelenmez; stüdyonun kendi menüsünde yerinde kalır.
      ...STUDIO_SECTIONS.filter((s) => s.id !== 'uretimler' && s.id !== 'takvim').flatMap((s) => {
        const icon = STUDIO_SECTION_ICONS[s.id]
        return icon && (!s.enabled || s.enabled()) ? [{ href: s.href, label: s.label, icon, requiredPermissions: s.requiredPermissions }] : []
      }),
      ...group.items.filter((i) => i.requiresMediaStudio),
    ],
  }
}

function isItemActive(item: NavItem, pathname: string, search: string): boolean {
  if (item.href === STUDIO_CALENDAR_HREF) return false
  if (item.socialSection) {
    if (item.socialSection === 'content' && pathname === '/admin/social' && search.includes('panel=')) return false
    return findSocialStudioLocation(pathname)?.section.id === item.socialSection
  }
  if ((item.notMatches ?? []).some((m) => pathname === m || pathname.startsWith(`${m}/`))) return false
  return (
    isActive(pathname, search, item.href, item.exact) ||
    (item.matches ?? []).some((m) => (m.endsWith('/') ? pathname.startsWith(m) : pathname === m || pathname.startsWith(`${m}/`)))
  )
}

function NavItemRow({
  item,
  pathname,
  search,
  counts,
}: {
  item: NavItem
  pathname: string
  search: string
  counts: Partial<Record<NonNullable<NavItem['countKey']>, number>>
}) {
  const active = isItemActive(item, pathname, search)
  const Icon = item.icon
  const count = item.countKey ? counts[item.countKey] : undefined

  return (
    <Link
      href={item.href}
      title={item.label}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group relative flex items-center gap-3 rounded-[10px] px-3 py-2 text-[13px] font-medium transition-colors duration-150 max-xl:justify-center max-xl:px-0 max-xl:py-2.5',
        active
          ? 'bg-[rgb(var(--color-brand))]/15 text-white'
          : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
      )}
    >
      {active ? (
        <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r bg-[rgb(var(--color-brand))]" />
      ) : null}
      <Icon
        className={cn(
          'h-4 w-4 shrink-0',
          active ? 'text-[rgb(var(--color-brand))]' : 'text-slate-400 group-hover:text-slate-200'
        )}
      />
      <span className="flex-1 truncate max-xl:sr-only">{item.label}</span>
      {typeof count === 'number' && count > 0 ? (
        <span className="rounded-md bg-white/10 max-xl:absolute max-xl:right-1 max-xl:top-0.5 max-xl:px-1 max-xl:text-[9px] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-200">
          {count > 999 ? '999+' : count}
        </span>
      ) : null}
      {item.badge ? (
        <span className="rounded-full bg-[rgb(var(--color-brand))] px-1.5 py-0.5 text-[10px] font-bold text-white">
          {item.badge}
        </span>
      ) : null}
    </Link>
  )
}

function CategoryMenu({ pathname }: { pathname: string }) {
  const searchParams = useSearchParams()
  const activeCategory = searchParams.get('category')
  const isNewsPage = pathname === '/admin/news'
  const [open, setOpen] = useState(Boolean(activeCategory))

  return (
    <div>
      <button
        type="button"
        onClick={() => {
          if (!open) revealSoon('[data-nav-categories]')
          setOpen((o) => !o)
        }}
        aria-expanded={open}
        className={cn(
          'group flex w-full items-center gap-3 rounded-[10px] px-3 py-2 text-[13px] font-medium transition-colors',
          isNewsPage && activeCategory
            ? 'bg-white/12 text-white'
            : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
        )}
      >
        <Tag className="h-4 w-4 shrink-0 text-slate-400" />
        <span className="flex-1 truncate text-left">Kategori Filtreleri</span>
        <ChevronDown className={cn('h-3.5 w-3.5 text-slate-500 transition-transform', open && 'rotate-180')} />
      </button>
      {open ? (
        <div data-nav-categories="" className="ml-3 mt-0.5 max-h-[min(280px,40vh)] scroll-mb-4 space-y-px overflow-y-auto border-l border-white/10 pl-2.5">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon
            const active = isNewsPage && activeCategory === cat.id
            return (
              <Link
                key={cat.id}
                href={`/admin/news?category=${cat.id}`}
                className={cn(
                  'flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors',
                  active ? 'bg-white/12 text-white' : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-200'
                )}
              >
                <Icon className={cn('h-3.5 w-3.5 shrink-0', active ? 'text-[rgb(var(--color-brand))]' : cat.color)} />
                <span className="truncate">{cat.label}</span>
              </Link>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}

export function CMSSidebar() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const search = searchParams.toString()
  const { can, isSuperAdmin, loading: authLoading, user } = useCmsAuth()
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [rail, setRail] = useState(false)
  const media = isMediaStudioPath(pathname)
  const railKey = media ? MEDIA_RAIL_KEY : RAIL_KEY
  // Kayıtlı menü tercihleri (dar/geniş, açık gruplar) çizimden ÖNCE uygulanır: useEffect ile sonradan
  // uygulanınca kenar çubuğu ilk karede yer değiştiriyor ve sayfadaki her şey kayıyordu.
  useIsoLayoutEffect(() => {
    try {
      const v = localStorage.getItem(railKey)
      // medya stüdyosunda kayıt yoksa dar şerit; başka sayfalarda geniş menü
      setRail(v === null ? media : v === '1')
    } catch {
      setRail(media)
    }
  }, [railKey, media])
  const toggleRail = () =>
    setRail((v) => {
      try {
        localStorage.setItem(railKey, v ? '0' : '1')
      } catch {
        // ignore
      }
      return !v
    })
  const [counts, setCounts] = useState<Partial<Record<NonNullable<NavItem['countKey']>, number>>>({})
  // UI-OS-1: onay/red/toplu onay sonrası rozetler sayfa yolu değişmeden de tazelenir
  const [countsTick, setCountsTick] = useState(0)
  useEffect(() => onNewsCountsChanged(() => setCountsTick((n) => n + 1)), [])

  useIsoLayoutEffect(() => {
    try {
      const raw = localStorage.getItem(COLLAPSE_KEY)
      if (raw) setCollapsed(JSON.parse(raw) as Record<string, boolean>)
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    if (authLoading) return
    let cancelled = false
    ;(async () => {
      try {
        const [navBadges, inboxUnread] = await Promise.all([
          adminNewsService.countNavBadges().catch(() => null),
          (async () => {
            try {
              if (!user) return 0
              const token = await auth.currentUser?.getIdToken()
              if (!token) return 0
              const res = await fetch('/api/admin/gmail/status', {
                headers: { Authorization: `Bearer ${token}` },
                cache: 'no-store',
              })
              if (!res.ok) return 0
              const data = (await res.json()) as { messagesUnread?: number }
              return Number(data.messagesUnread ?? 0) || 0
            } catch {
              return 0
            }
          })(),
        ])
        if (cancelled) return

        setCounts({
          published: navBadges?.published ?? 0,
          pending: navBadges?.pending ?? 0,
          draft: navBadges?.draft ?? 0,
          inbox: inboxUnread,
          scheduled: navBadges?.scheduled ?? 0,
          smmQueue: navBadges?.smmQueue ?? 0,
        })
      } catch {
        /* ignore */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [authLoading, user, pathname, countsTick])

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ delta?: number; count?: number }>).detail
      setCounts((prev) => {
        if (typeof detail?.count === 'number') {
          return { ...prev, inbox: Math.max(0, detail.count) }
        }
        const delta = Number(detail?.delta ?? 0)
        if (!delta) return prev
        return { ...prev, inbox: Math.max(0, (prev.inbox ?? 0) + delta) }
      })
    }
    window.addEventListener('nahaber:gmail-unread', handler)
    return () => window.removeEventListener('nahaber:gmail-unread', handler)
  }, [])

  // ADMIN-UX-2: yönetim grupları (Otomasyon, Ayarlar) kullanıcı açana kadar kapalı durur;
  // açık sayfa o gruptaysa grup açık gelir. Kullanıcının kendi seçimi her zaman önce gelir.
  // UI-OS-1 (final görsel kabul): kullanıcı önce bulunduğu çalışma alanının menüsünü görür. Diğer
  // çalışma alanları tek satıra kapanır (başlığa tıklayınca açılır). Rota, yetki ve bayrak değişmez;
  // kullanıcının kayıtlı açık/kapalı seçimi yine önce gelir.
  const activeWorkspace = workspaceForPath(pathname)?.id
  const isGroupCollapsed = (group: NavGroup) => {
    if (collapsed[group.id] !== undefined) return collapsed[group.id]
    if (group.items.some((item) => isItemActive(item, pathname, search))) return false
    const ws = GROUP_WORKSPACE[group.id]
    if (activeWorkspace && ws) return ws !== activeWorkspace
    return Boolean(group.admin)
  }

  const toggleGroup = (group: NavGroup) => {
    const id = group.id
    const wasCollapsed = isGroupCollapsed(group)
    // ADMIN-UX-1: a group opened at the bottom of the sidebar scrolls into view (it used to open below the fold)
    if (wasCollapsed) revealSoon(`[data-nav-group="${id}"]`)
    setCollapsed((prev) => {
      const next = { ...prev, [id]: !wasCollapsed }
      try {
        localStorage.setItem(COLLAPSE_KEY, JSON.stringify(next))
      } catch {
        /* ignore */
      }
      return next
    })
  }

  // Phase 2: scoped (il/ilçe/kategori) editors see only their own section.
  const [staffScope, setStaffScope] = useState<MyStaffScope | null>(() => getCachedStaffScope())
  useEffect(() => subscribeStaffScope(setStaffScope), [])

  const visibleGroups = useMemo(
    () =>
      (staffScope?.scoped ? scopedNavGroups(staffScope) : NAV_GROUPS.map(studioNavGroup)).map((group) => ({
        ...group,
        // Social Studio bölümleri izin süzgecinden geçmiş olarak üretilir (sekme izinleri tek kaynakta).
        items: group.id === 'social'
          ? buildSocialGroupItems({ can, isSuperAdmin })
          : group.items.filter((item) => (!item.requiresMediaStudio || isMediaStudioEnabled()) && (!item.requiredPermissions || item.requiredPermissions.some((p) => can(p)))),
      })).filter((group) => group.items.length > 0),
    [can, isSuperAdmin, staffScope]
  )

  // ADMIN-UX-1: 1024–1279 px (tablet yatay / küçük laptop) → 72 px ikon çubuğu; 1280+ tam sidebar
  return (
    <aside data-rail={rail ? '1' : undefined} className={cn('cms-sidebar flex h-screen w-[72px] shrink-0 flex-col overflow-hidden bg-[rgb(var(--admin-sidebar))] text-white transition-[width] duration-200 supports-[height:100dvh]:h-[100dvh]', !rail && 'xl:w-[248px]')}>
      {/* UI-OS-1: ortak marka + çalışma alanı seçici (Medya ve Sosyal kabuklarında da aynısı) */}
      <div className={cn('border-b border-white/[0.06] px-2.5 py-3 max-xl:px-2', rail && 'xl:px-2')}>
        <div className="max-xl:hidden">{rail ? <WorkspaceSwitcher rail /> : <WorkspaceSwitcher />}</div>
        <div className="xl:hidden"><WorkspaceSwitcher rail /></div>
      </div>

      <div className="flex items-center gap-2 border-b border-white/[0.06] px-4 py-2.5 max-xl:justify-center max-xl:px-0" title="Canlı yayın aktif">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400/70" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
        </span>
        <span className="text-[11px] font-medium text-slate-400 max-xl:hidden">Canlı yayın aktif</span>
      </div>

      <nav className="flex-1 overflow-y-auto pb-8 pt-3 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-white/10">
        {visibleGroups.map((group, index) => {
          const isCollapsed = isGroupCollapsed(group)
          const firstAdmin = Boolean(group.admin) && !visibleGroups.slice(0, index).some((g) => g.admin)
          return (
            <div key={group.id} data-nav-group={group.id} className="mb-3 scroll-mb-4 px-2.5 max-xl:px-2">
              {firstAdmin ? (
                <div className="mx-2.5 mb-3 mt-4 border-t border-white/[0.08] pt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-600 max-xl:mx-0 max-xl:text-center">
                  <span className="max-xl:hidden">Yönetim</span>
                </div>
              ) : null}
              <button
                type="button"
                onClick={() => toggleGroup(group)}
                aria-expanded={!isCollapsed}
                title={group.label}
                className="mb-1 flex w-full items-center gap-2 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 hover:text-slate-300 max-xl:justify-center max-xl:px-0"
              >
                <span className="flex-1 text-left max-xl:hidden">{group.label}</span>
                <span className="hidden h-px flex-1 bg-white/10 max-xl:block" aria-hidden="true" />
                <ChevronDown className={cn('h-3 w-3 transition-transform', isCollapsed && '-rotate-90')} />
              </button>
              {!isCollapsed ? (
                <div className="space-y-0.5">
                  {group.items.map((item) => (
                    <NavItemRow
                      key={item.href + item.label}
                      item={item}
                      pathname={pathname}
                      search={search}
                      counts={counts}
                    />
                  ))}
                  {group.id === 'newsroom' && can('news:read') ? <div className="max-xl:hidden"><CategoryMenu pathname={pathname} /></div> : null}
                </div>
              ) : null}
            </div>
          )
        })}
      </nav>

      <div className="border-t border-white/[0.06] px-2.5 py-3">
        <button
          type="button"
          onClick={toggleRail}
          title={media ? (rail ? 'Medya stüdyosunda menüyü genişlet (yalnız stüdyo sayfaları)' : 'Medya stüdyosunda menüyü daralt (yalnız stüdyo sayfaları)') : rail ? 'Menüyü genişlet' : 'Menüyü daralt'}
          aria-label={rail ? 'Menüyü genişlet' : 'Menüyü daralt'}
          aria-pressed={rail}
          className="mb-1 hidden w-full items-center gap-3 rounded-[10px] px-3 py-2 text-xs text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white max-xl:justify-center xl:flex"
        >
          {rail ? <PanelLeftOpen className="h-3.5 w-3.5" /> : <PanelLeftClose className="h-3.5 w-3.5" />}
          <span className="max-xl:hidden">{rail ? 'Menüyü genişlet' : 'Menüyü daralt'}</span>
        </button>
        <Link
          href="/"
          title="Uygulamaya Dön"
          className="flex items-center gap-3 rounded-[10px] px-3 py-2 text-xs text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white max-xl:justify-center"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span className="max-xl:hidden">Uygulamaya Dön</span>
        </Link>
      </div>
    </aside>
  )
}
