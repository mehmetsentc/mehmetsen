/**
 * Müşteri paneli menüsü. `state: 'planned'` bölümler gerçekten yoktur: menüde
 * «Yakında» işaretiyle durur, sayfası ne zaman geleceğini söyler.
 * Görünürlük yalnız kolaylıktır; yetki her istekte sunucuda denetlenir.
 */
import { BarChart3, Building2, CalendarDays, Images, Inbox, LayoutDashboard, ListChecks, MessagesSquare, Newspaper, PenSquare, Settings, Share2, Users, type LucideIcon } from 'lucide-react'
import type { WorkspacePermission } from '@/lib/social/workspace/permissions'

export interface StudioNavItem {
  href: string
  label: string
  icon: LucideIcon
  /** Herhangi biri yeterlidir. */
  any: WorkspacePermission[]
  state: 'ready' | 'planned'
}

export const STUDIO_NAV: StudioNavItem[] = [
  { href: '/social-studio', label: 'Genel Bakış', icon: LayoutDashboard, any: ['workspace:view'], state: 'ready' },
  { href: '/social-studio/accounts', label: 'Hesap Merkezi', icon: Share2, any: ['accounts:view'], state: 'ready' },
  { href: '/social-studio/create', label: 'İçerik Oluştur', icon: PenSquare, any: ['content:draft'], state: 'ready' },
  { href: '/social-studio/calendar', label: 'Yayın Takvimi', icon: CalendarDays, any: ['content:schedule', 'content:publish'], state: 'planned' },
  { href: '/social-studio/queue', label: 'Yayın Kuyruğu', icon: ListChecks, any: ['workspace:view'], state: 'ready' },
  { href: '/social-studio/posts', label: 'Gönderi Merkezi', icon: Newspaper, any: ['workspace:view'], state: 'ready' },
  { href: '/social-studio/inbox', label: 'Gelen Kutusu', icon: Inbox, any: ['inbox:read'], state: 'planned' },
  { href: '/social-studio/engagement', label: 'Etkileşim Merkezi', icon: MessagesSquare, any: ['comments:read'], state: 'planned' },
  { href: '/social-studio/analytics', label: 'Analiz ve Raporlar', icon: BarChart3, any: ['analytics:view'], state: 'planned' },
  { href: '/social-studio/creative', label: 'Kreatif Stüdyo', icon: Images, any: ['media:view'], state: 'ready' },
  { href: '/social-studio/brands', label: 'Markalar', icon: Building2, any: ['brands:view'], state: 'ready' },
  { href: '/social-studio/team', label: 'Ekip ve Yetkiler', icon: Users, any: ['members:view'], state: 'ready' },
  { href: '/social-studio/settings', label: 'Ayarlar', icon: Settings, any: ['workspace:settings', 'workspace:manage', 'audit:view'], state: 'ready' },
]

export function navFor(permissions: readonly WorkspacePermission[]): StudioNavItem[] {
  return STUDIO_NAV.filter((i) => i.any.some((p) => permissions.includes(p)))
}
