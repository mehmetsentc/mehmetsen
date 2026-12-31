/**
 * UI-OS-1 — NaHaber Newsroom OS çalışma alanları (tek kaynak).
 *
 * Yönetim panelindeki sayfalar 9 çalışma alanında toplanır (MERCEK bayrağı kapalıyken 8'i görünür). Bu modül yalnız SUNUMDUR:
 * rota, yetki, bayrak ya da API değiştirmez. CMS kenar çubuğu, Medya Stüdyosu ve Sosyal Stüdyo
 * kabukları aynı tanımı okuyarak aynı çalışma alanı seçicisini ve başlık konumunu gösterir.
 * Envanter: docs/ui-os/ROUTE_ENVANTERI.md
 */
import type { CmsPermission } from '@/types/cms'

export type WorkspaceId = 'operasyon' | 'haber' | 'medya' | 'sosyal' | 'rehber' | 'kaynak' | 'organizasyon' | 'sistem' | 'mercek'

export interface Workspace {
  id: WorkspaceId
  label: string
  /** Seçicide ad altında görünen kısa açıklama */
  description: string
  /** Çalışma alanının giriş sayfası */
  home: string
  /** Bunlardan biri varsa çalışma alanı seçicide görünür (asıl yetki her zaman sayfa ve API'de) */
  anyOf?: CmsPermission[]
  /** Bu çalışma alanına ait yol önekleri (tam yol ya da `önek/` altı) */
  paths: string[]
}

export const WORKSPACES: readonly Workspace[] = [
  {
    id: 'operasyon',
    label: 'Operasyon Merkezi',
    description: 'Dashboard, canlı akış, görevler ve analitik',
    home: '/admin',
    paths: ['/admin/dashboard', '/admin/live-center', '/admin/analytics', '/admin/gorev-merkezi', '/admin/newsroom', '/admin/most-read', '/admin/reports', '/admin/menu'],
  },
  {
    id: 'haber',
    label: 'Haber Masası',
    description: 'Haberler, onay, taslak, plan, arşiv ve mail',
    home: '/admin/news',
    anyOf: ['news:read'],
    paths: ['/admin/news', '/admin/approvals', '/admin/posts', '/admin/quick', '/admin/planlananlar', '/admin/submissions', '/admin/inbox', '/admin/archive', '/admin/ai/news', '/admin/authors', '/admin/editors', '/admin/newsletter'],
  },
  {
    id: 'medya',
    label: 'Medya Stüdyosu',
    description: 'Video, Reels, kütüphane, şablonlar, ses ve müzik',
    home: '/admin/video',
    anyOf: ['social:view', 'video:read'],
    paths: ['/admin/video', '/admin/videos', '/admin/media-studio', '/admin/social/reels', '/admin/kaydedilen-reels', '/admin/reklam-studyosu', '/admin/liste-studyosu', '/admin/teknoloji-studyosu', '/admin/etkinlik-studyosu', '/admin/karakter-studyosu', '/admin/ai-studyo', '/admin/kart-studyosu', '/admin/ai/video'],
  },
  {
    id: 'sosyal',
    label: 'Sosyal Medya',
    description: 'Hesaplar, paylaşım, gelen kutusu, yorum, takvim ve analiz',
    home: '/admin/social/overview',
    anyOf: ['social:view'],
    paths: ['/admin/sosyal', '/admin/social', '/admin/hesap-merkezi', '/admin/smm', '/social-studio'],
  },
  {
    id: 'rehber',
    label: 'Şehir Rehberi',
    description: 'Etkinlikler, nöbetçi eczaneler ve iş ilanları',
    home: '/admin/events',
    anyOf: ['news:read', 'news:publish'],
    paths: ['/admin/events', '/admin/eczaneler', '/admin/is-ilanlari', '/admin/job-classifieds'],
  },
  {
    id: 'kaynak',
    label: 'AI Yönetimi',
    description: 'Crawler, kaynaklar, AI ekip, görev, hafıza ve maliyet',
    home: '/admin/crawler',
    anyOf: ['news:read', 'ai:use', 'agents:manage'],
    paths: ['/admin/crawler', '/admin/ai-org', '/admin/ai-agents', '/admin/ai-editors', '/admin/ai-instructions', '/admin/ai-memory', '/admin/ai-learning', '/admin/ai-tasks', '/admin/ai-usage', '/admin/ai-logs', '/admin/ai-models', '/admin/ai-performance', '/admin/feed-quality'],
  },
  {
    id: 'mercek',
    label: 'NaHaber MERCEK',
    description: 'Araştırmacı Gazetecilik Merkezi',
    home: '/admin/mercek',
    anyOf: ['mercek:read'],
    paths: ['/admin/mercek'],
  },
  {
    id: 'organizasyon',
    label: 'Yayıncı ve İl Ağı',
    description: 'Yayıncılar, yayın hakları, 81 il, ekipler ve roller',
    home: '/admin/publishers',
    anyOf: ['system:settings', 'news:edit', 'locations:manage', 'users:read', 'users:assign_role', 'roles:manage'],
    paths: ['/admin/publishers', '/admin/canonical-drafts', '/admin/locations', '/admin/ekip', '/admin/users', '/admin/roles'],
  },
  {
    id: 'sistem',
    label: 'Sistem Yönetimi',
    description: 'Ayarlar, kategoriler, dizilim, algoritma, reklam, sağlık ve API',
    home: '/admin/settings',
    anyOf: ['system:settings', 'pages:manage', 'algorithm:view', 'seo:edit', 'cron:read', 'logs:view', 'system:api_keys'],
    paths: ['/admin/settings', '/admin/categories', '/admin/page-controls', '/admin/global-layout', '/admin/feed-algorithm', '/admin/ads', '/admin/system-health', '/admin/cron', '/admin/audit-logs', '/admin/api-merkezi', '/admin/api-management', '/admin/seo', '/admin/v1c2a-native-validation'],
  },
] as const

const BY_ID = new Map(WORKSPACES.map((w) => [w.id, w]))

export function getWorkspace(id: WorkspaceId): Workspace {
  return BY_ID.get(id) as Workspace
}

function matches(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

/**
 * Yolun ait olduğu çalışma alanı. En uzun eşleşen önek kazanır (ör. /admin/social/reels → Medya,
 * /admin/social/inbox → Sosyal). /admin kökü Operasyon Merkezi'dir. Eşleşmezse null.
 */
export function workspaceForPath(pathname: string | null | undefined): Workspace | null {
  const p = (pathname ?? '').split('?')[0].replace(/\/+$/, '') || '/'
  if (p === '/admin') return getWorkspace('operasyon')
  let best: { w: Workspace; len: number } | null = null
  for (const w of WORKSPACES) {
    for (const prefix of w.paths) {
      if (matches(p, prefix) && (!best || prefix.length > best.len)) best = { w, len: prefix.length }
    }
  }
  return best?.w ?? null
}

/** Seçicide gösterilecek çalışma alanları (yetki yalnız görünürlük içindir). */
export function visibleWorkspaces(can: (p: CmsPermission) => boolean): Workspace[] {
  return WORKSPACES.filter((w) => !w.anyOf || w.anyOf.some((p) => can(p)))
}

/**
 * Sosyal Medya'nın giriş sayfası bayrağa göre değişir: V3 açıkken yeni Sosyal Stüdyo, değilse eski genel bakış.
 * Bayrak değeri okunur, değiştirilmez.
 */
export function workspaceHome(w: Workspace, opts: { socialV3?: boolean } = {}): string {
  if (w.id === 'sosyal' && opts.socialV3) return '/admin/sosyal'
  return w.home
}
