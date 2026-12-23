'use client'

import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { SocialAdminNav } from '@/components/admin/social/SocialAdminNav'
import { SocialPlacesPanel } from '@/components/admin/social/SocialPlacesPanel'

export default function SocialPlacesPage() {
  return (
    <AdminOsPageShell title="Konumlar" subtitle="Paylaşımlarda haberin konumu (Instagram, Facebook)">
      <SocialAdminNav />
      <SocialPlacesPanel />
    </AdminOsPageShell>
  )
}
