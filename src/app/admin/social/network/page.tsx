'use client'

import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { ProvinceNetworkPanel } from '@/components/admin/social/ProvinceNetworkPanel'
import { SocialAdminNav } from '@/components/admin/social/SocialAdminNav'

export default function SocialNetworkPage() {
  return (
    <AdminOsPageShell title="İl Ağı" subtitle="81 il — yalnızca gerçek bağlantı, izin ve kural verisi">
      <SocialAdminNav />
      <ProvinceNetworkPanel />
    </AdminOsPageShell>
  )
}
