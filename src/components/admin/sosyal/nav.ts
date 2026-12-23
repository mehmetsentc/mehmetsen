/**
 * Yeni Sosyal Stüdyo (/admin/sosyal) — menü ve adres haritası. Tek kaynak.
 * Eski /admin/social/* ekranları silinmez; bu menünün yönetim bölümündeki öğeler onların
 * işlevlerini yeni kabuğun içinde açar. `need` sunucunun ana veri için istediği izinle aynıdır:
 *  - VIEW  → /api/social/* (oturum açmış kişi, sonuç yetkiye göre süzülür)
 *  - MANAGE → requireAccountManager (merkez sosyal medya yöneticisi)
 */
import type { CmsPermission } from '@/types/cms'

export const BASE = '/admin/sosyal'
export const isSocialStudioV3Enabled = () => process.env.NEXT_PUBLIC_SOCIAL_STUDIO_V3 === '1'

export type ScreenId =
  | 'overview'
  | 'accounts'
  | 'account'
  | 'inbox'
  | 'comments'
  | 'posts'
  | 'compose'
  | 'calendar'
  | 'analytics'
  | 'automation'
  | 'network'
  | 'team'
  | 'permissions'
  | 'health'
  | 'settings'

export type NavItem = { id: ScreenId; label: string; href: string; need: CmsPermission; badge?: 'messages' | 'comments' }

const VIEW: CmsPermission = 'social:view'
const MANAGE: CmsPermission = 'system:settings'

export const MAIN_NAV: NavItem[] = [
  { id: 'overview', label: 'Genel Bakış', href: BASE, need: VIEW },
  { id: 'accounts', label: 'Hesaplarım', href: `${BASE}/hesaplar`, need: VIEW },
  { id: 'inbox', label: 'Gelen Kutusu', href: `${BASE}/gelen-kutusu`, need: MANAGE, badge: 'messages' },
  { id: 'comments', label: 'Yorumlar', href: `${BASE}/yorumlar`, need: MANAGE, badge: 'comments' },
  { id: 'posts', label: 'Paylaşımlar', href: `${BASE}/paylasimlar`, need: VIEW },
  { id: 'compose', label: 'İçerik Oluştur', href: `${BASE}/olustur`, need: VIEW },
  { id: 'calendar', label: 'Yayın Takvimi', href: `${BASE}/takvim`, need: VIEW },
  { id: 'analytics', label: 'Analizler', href: `${BASE}/analiz`, need: MANAGE },
]

export const ADMIN_NAV: NavItem[] = [
  { id: 'automation', label: 'Otomasyonlar', href: `${BASE}/otomasyonlar`, need: MANAGE },
  { id: 'network', label: 'İl ve Marka Ağı', href: `${BASE}/ag`, need: VIEW },
  { id: 'team', label: 'Ekip ve Yetkiler', href: `${BASE}/ekip`, need: VIEW },
  { id: 'permissions', label: 'Platform İzinleri', href: `${BASE}/izinler`, need: VIEW },
  { id: 'health', label: 'Sistem Sağlığı', href: `${BASE}/saglik`, need: MANAGE },
  { id: 'settings', label: 'Ayarlar', href: `${BASE}/ayarlar`, need: VIEW },
]

export const ACCOUNT_TABS = [
  { id: 'genel', label: 'Genel Bakış', need: VIEW },
  { id: 'mesajlar', label: 'Mesajlar', need: MANAGE },
  { id: 'yorumlar', label: 'Yorumlar', need: MANAGE },
  { id: 'paylasimlar', label: 'Paylaşımlar', need: VIEW },
  { id: 'takvim', label: 'Yayın Takvimi', need: VIEW },
  { id: 'analiz', label: 'Analizler', need: MANAGE },
  { id: 'otomasyon', label: 'Otomasyon', need: MANAGE },
  { id: 'ayarlar', label: 'Hesap Ayarları', need: VIEW },
] as const satisfies ReadonlyArray<{ id: string; label: string; need: CmsPermission }>

export type AccountTab = (typeof ACCOUNT_TABS)[number]['id']

const SEG: Record<string, ScreenId> = {
  hesaplar: 'accounts',
  hesap: 'account',
  'gelen-kutusu': 'inbox',
  yorumlar: 'comments',
  paylasimlar: 'posts',
  olustur: 'compose',
  takvim: 'calendar',
  analiz: 'analytics',
  otomasyonlar: 'automation',
  ag: 'network',
  ekip: 'team',
  izinler: 'permissions',
  saglik: 'health',
  ayarlar: 'settings',
}

export type Route = { screen: ScreenId; accountId?: string; tab?: AccountTab } | { screen: 'not_found' }

export function parseRoute(path: string[] | undefined): Route {
  const [first, second, third] = path ?? []
  if (!first) return { screen: 'overview' }
  const screen = SEG[first]
  if (!screen) return { screen: 'not_found' }
  if (screen === 'account') {
    if (!second || !/^[a-z]+_[A-Za-z0-9_-]{1,64}$/.test(second)) return { screen: 'not_found' }
    const tab = (ACCOUNT_TABS.find((t) => t.id === third)?.id ?? 'genel') as AccountTab
    return { screen, accountId: second, tab }
  }
  return { screen }
}

/** Genel ekran ↔ hesap sekmesi eşlemesi: hesap değiştirilince kullanıcı aynı işte kalır. */
const SCREEN_TAB: Partial<Record<ScreenId, AccountTab>> = { inbox: 'mesajlar', comments: 'yorumlar', posts: 'paylasimlar', calendar: 'takvim', analytics: 'analiz', automation: 'otomasyon' }

/** Bulunulan adrese göre, başka bir hesaba geçince açılacak sekme (hesap sayfasında aynı sekme, genel ekranda karşılığı). */
export function accountTabForPath(pathname: string): AccountTab {
  if (!pathname.startsWith(`${BASE}/`)) return 'genel'
  const r = parseRoute(pathname.slice(BASE.length + 1).split('/').filter(Boolean))
  if (r.screen === 'not_found') return 'genel'
  if (r.screen === 'account') return r.tab ?? 'genel'
  return SCREEN_TAB[r.screen] ?? 'genel'
}

export const accountHref = (id: string, tab: AccountTab = 'genel') => `${BASE}/hesap/${encodeURIComponent(id)}${tab === 'genel' ? '' : `/${tab}`}`

export const SCREEN_TITLE: Record<ScreenId, string> = Object.fromEntries([...MAIN_NAV, ...ADMIN_NAV].map((n) => [n.id, n.label])) as Record<ScreenId, string>
SCREEN_TITLE.account = 'Hesap'
