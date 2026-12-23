'use client'

import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { SocialAdminNav } from '@/components/admin/social/SocialAdminNav'
import { SocialHealthDetail } from '@/components/admin/social/SocialHealthDetail'

export default function SocialHealthPage() {
  return (
    <AdminOsPageShell title="Sistem Sağlığı ve Uyum" subtitle="Platform erişimi, webhook, arka plan işçisi, belirsiz yayınlar, veri silme talepleri">
      <SocialAdminNav />
      <SocialHealthDetail />
    </AdminOsPageShell>
  )
}
