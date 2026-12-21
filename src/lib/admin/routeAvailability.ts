/**
 * UI-OS-1: bayrağı kapalı olduğu için 404 verecek yönetim sayfalarına giden menü bağlantılarını gizler.
 * Bayrak değerleri yalnız OKUNUR; hiçbiri değiştirilmez.
 */
import { isMediaStudioEnabled } from '@/media-studio/featureFlag'

export function isAdminRouteAvailable(href: string, mediaStudioEnabled: () => boolean = isMediaStudioEnabled): boolean {
  const path = href.split('?')[0]
  // src/app/admin/media-studio/layout.tsx: bayrak kapalıyken notFound()
  if (path === '/admin/media-studio' || path.startsWith('/admin/media-studio/')) return mediaStudioEnabled()
  return true
}
