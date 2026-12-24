import { isSocialStudioV3Enabled } from '@/components/admin/sosyal/nav'
import type { AdminNavFlags } from '@/lib/admin/adminNav'
import { isMediaStudioEnabled, isStudioV2ShellEnabled } from '@/media-studio/featureFlag'

/** Bayraklar yalnız OKUNUR; menü onlara uyar. Hiçbir bayrak burada değiştirilmez. */
export function adminNavFlags(): AdminNavFlags {
  return {
    socialV3: isSocialStudioV3Enabled(),
    mediaStudio: isMediaStudioEnabled(),
    studioShell: isStudioV2ShellEnabled(),
    apiCenter: process.env.NEXT_PUBLIC_API_CENTER_ADMIN_ENABLED === 'true',
    mercek: process.env.NEXT_PUBLIC_MERCEK_ENABLED === 'true',
  }
}
