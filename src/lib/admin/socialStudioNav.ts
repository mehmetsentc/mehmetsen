/**
 * Faz 01 — Social Studio navigasyonunun TEK kaynağı.
 *
 * Sol menü (CMSSidebar «Sosyal Medya» grubu) ve sayfa içi sekme satırı
 * (SocialAdminNav) bu listeden üretilir; aynı sayfanın tek adı olur.
 *
 * Kurallar (MASTER_DIRECTIVE §16):
 * - Ekranlar silinmez, eski URL'ler aynen çalışır. Bu dosya yalnız menüdeki yerlerini belirler.
 * - Henüz yapılmamış ekranlar `planned` ile işaretlenir; menüde «Yakında» rozeti taşır ve
 *   açılan sayfa özelliği varmış gibi göstermez (hangi fazda geleceğini ve bugün kullanılabilen
 *   ekranları söyler).
 * - `requiredPermissions` sunucunun sayfanın ana verisi için istediği izinle aynıdır (K13);
 *   menü, kullanıcının açınca 401/403 alacağı sekmeyi göstermez.
 */

import type { CmsPermission } from '@/types/cms'

export type SocialStudioTab = {
  href: string
  label: string
  /** Herhangi biri yeterli. Boşsa bölümün izni geçerli. */
  requiredPermissions?: CmsPermission[]
  /** true: yalnız tam yol eşleşir (alt yolları başka sekmeye ait olan kök sayfalar). */
  exact?: boolean
  /** Henüz yapılmadı: sayfa yalnız durum ve bugünkü alternatifleri gösterir. */
  planned?: { phase: string }
  /** Sunucu yalnız super_admin rolüne veri veriyor (ör. /api/admin/account-center). */
  superAdminOnly?: boolean
}

export type SocialStudioSectionId =
  | 'overview'
  | 'accounts'
  | 'content'
  | 'calendar'
  | 'queue'
  | 'inbox'
  | 'engagement'
  | 'analytics'
  | 'automation'
  | 'creative'
  | 'network'
  | 'team'
  | 'health'
  | 'settings'

export type SocialStudioSection = {
  id: SocialStudioSectionId
  label: string
  /** Menüde kısa açıklama (title). */
  description: string
  tabs: SocialStudioTab[]
}

/**
 * İzinler, sayfanın ana verisini veren API'nin istediği izinle eşleştirildi (Faz 01 taraması, 15 Ara 2026):
 * - VIEW: `/api/social/*` (oturum açmış kişi, sonuç yetkiye göre süzülür) ya da `social:view` isteyen rotalar.
 * - MANAGE: `requireAccountManager` → `system:settings` + kapsamsız personel (super_admin, managing_editor).
 */
const VIEW: CmsPermission[] = ['social:view']
const MANAGE: CmsPermission[] = ['system:settings']

export const SOCIAL_STUDIO_SECTIONS: SocialStudioSection[] = [
  {
    id: 'overview',
    label: 'Genel Bakış',
    description: 'Bağlı hesaplar, açık kurallar, son yayınlar ve dikkat gerektirenler',
    tabs: [{ href: '/admin/social/overview', label: 'Genel Bakış', requiredPermissions: VIEW }],
  },
  {
    id: 'accounts',
    label: 'Hesap Merkezi',
    description: 'Sosyal hesapların bağlantısı, izinleri ve sağlığı',
    tabs: [
      { href: '/admin/social/accounts', label: 'Sosyal Hesaplar', requiredPermissions: VIEW },
      { href: '/admin/hesap-merkezi', label: 'Site Hesapları ve Mesajlar', requiredPermissions: VIEW, superAdminOnly: true },
    ],
  },
  {
    id: 'content',
    label: 'İçerik Stüdyosu',
    description: 'Haberden gönderi hazırlama ve hesaplara paylaşma',
    tabs: [
      { href: '/admin/social/shares', label: 'Hesaplara Paylaş', requiredPermissions: VIEW },
      { href: '/admin/social', label: 'Paylaşım Masası', requiredPermissions: MANAGE, exact: true },
    ],
  },
  {
    id: 'calendar',
    label: 'Yayın Takvimi',
    description: 'Planlı paylaşımlar gün gün; saat değiştirme ve iptal',
    tabs: [{ href: '/admin/social/calendar', label: 'Planlı Paylaşımlar', requiredPermissions: VIEW }],
  },
  {
    id: 'queue',
    label: 'Yayın Kuyruğu',
    description: 'Yayın geçmişi, belirsiz sonuçlar ve eski yol kuyruğu',
    tabs: [
      { href: '/admin/social/history', label: 'Yayın Geçmişi', requiredPermissions: VIEW },
      { href: '/admin/social/uncertain', label: 'Belirsiz Yayınlar', requiredPermissions: MANAGE },
      { href: '/admin/smm/queue', label: 'Eski Yol Kuyruğu', requiredPermissions: VIEW },
    ],
  },
  {
    id: 'inbox',
    label: 'Gelen Kutusu',
    description: 'Sosyal hesaplara gelen mesajlar ve otomatik cevaplar',
    tabs: [{ href: '/admin/social/inbox', label: 'Mesajlar', requiredPermissions: MANAGE }],
  },
  {
    id: 'engagement',
    label: 'Etkileşim Merkezi',
    description: 'Yorumların onayı, yanıtı ve gizlenmesi',
    tabs: [{ href: '/admin/social/comments', label: 'Yorumlar', requiredPermissions: MANAGE }],
  },
  {
    id: 'analytics',
    label: 'Analiz ve Raporlar',
    description: 'Hesap ve gönderi metrikleri, il karşılaştırması, dışa aktarma',
    tabs: [{ href: '/admin/social/analytics', label: 'Analiz', requiredPermissions: VIEW, planned: { phase: '15' } }],
  },
  {
    id: 'automation',
    label: 'AI ve Otomasyon',
    description: 'Otomasyon kuralları, eski yol devri ve Vekil Editör',
    tabs: [
      { href: '/admin/social/automation', label: 'Otomasyon Kuralları', requiredPermissions: MANAGE },
      { href: '/admin/social/agent', label: 'Vekil Editör', requiredPermissions: MANAGE },
    ],
  },
  {
    id: 'creative',
    label: 'Kreatif Stüdyo',
    description: 'Post kartı, Reels, video ve il ses/renk profilleri',
    tabs: [
      { href: '/admin/social/gorsel', label: 'Post Kartı', requiredPermissions: MANAGE },
      { href: '/admin/social/reels', label: 'Reels', requiredPermissions: MANAGE },
      { href: '/admin/social/studio', label: 'Video Stüdyosu', requiredPermissions: MANAGE },
      { href: '/admin/social/sound', label: 'İl Ses ve Renk', requiredPermissions: MANAGE },
    ],
  },
  {
    id: 'network',
    label: 'İl ve Marka Ağı',
    description: '81 il haritası, il SMM ajanları ve konum etiketleri',
    tabs: [
      { href: '/admin/social/network', label: 'İl Ağı', requiredPermissions: VIEW },
      { href: '/admin/smm', label: 'İl SMM Ajanları', requiredPermissions: VIEW, exact: true },
      { href: '/admin/social/places', label: 'Konumlar', requiredPermissions: MANAGE },
    ],
  },
  {
    id: 'team',
    label: 'Ekip ve Yetkiler',
    description: 'Sosyal medya ekranlarına kimin erişebildiği',
    tabs: [
      { href: '/admin/social/team', label: 'Ekip ve Yetkiler', requiredPermissions: VIEW },
      { href: '/admin/social/workspace', label: 'Çalışma Alanları', requiredPermissions: VIEW },
    ],
  },
  {
    id: 'health',
    label: 'Sistem Sağlığı',
    description: 'Kuyruk, belirsiz yayınlar, otomasyon turu, webhook ve token durumu',
    tabs: [{ href: '/admin/social/health', label: 'Sistem Sağlığı ve Uyum', requiredPermissions: MANAGE }],
  },
  {
    id: 'settings',
    label: 'Ayarlar',
    description: 'Sosyal medya ayarlarının bulunduğu yerler',
    tabs: [{ href: '/admin/social/settings', label: 'Ayarlar', requiredPermissions: VIEW }],
  },
]

/** Medya Stüdyosu açıkken Reels'in tek evi orası (eski davranış korunur). */
export function resolveSocialTabHref(href: string, mediaStudioEnabled: boolean): string {
  return href === '/admin/social/reels' && mediaStudioEnabled ? '/admin/media-studio/reels' : href
}

export function tabMatchesPath(tab: SocialStudioTab, pathname: string): boolean {
  if (pathname === tab.href) return true
  return !tab.exact && pathname.startsWith(`${tab.href}/`)
}

/** Yolun ait olduğu bölüm ve sekme; Social Studio dışındaki yollar için null. */
export function findSocialStudioLocation(pathname: string): { section: SocialStudioSection; tab: SocialStudioTab } | null {
  for (const section of SOCIAL_STUDIO_SECTIONS) {
    for (const tab of section.tabs) {
      if (tabMatchesPath(tab, pathname)) return { section, tab }
    }
  }
  return null
}

export type SocialStudioAccess = { can: (p: CmsPermission) => boolean; isSuperAdmin: boolean }

export function isTabVisible(tab: SocialStudioTab, access: SocialStudioAccess): boolean {
  if (tab.superAdminOnly && !access.isSuperAdmin) return false
  return !tab.requiredPermissions || tab.requiredPermissions.some((p) => access.can(p))
}

/** Kullanıcının görebildiği bölümler; her bölümde en az bir görünür sekme olur. */
export function visibleSocialStudioSections(access: SocialStudioAccess): SocialStudioSection[] {
  return SOCIAL_STUDIO_SECTIONS.map((s) => ({ ...s, tabs: s.tabs.filter((t) => isTabVisible(t, access)) })).filter((s) => s.tabs.length > 0)
}

export function isPlannedSection(section: SocialStudioSection): boolean {
  return section.tabs.every((t) => Boolean(t.planned))
}
