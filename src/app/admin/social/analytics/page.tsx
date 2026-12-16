'use client'

import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { AccountReports } from '@/components/admin/social/AccountReports'
import { SocialAdminNav } from '@/components/admin/social/SocialAdminNav'
import { SocialReportPanel } from '@/components/admin/social/SocialReportPanel'

/** Analiz ve Raporlar — toplanan gerçek sayılarla hesap raporu. Olmayan metrik 0 gösterilmez. */
export default function SocialAnalyticsPage() {
  return (
    <AdminOsPageShell title="Analiz ve Raporlar" subtitle="Kurum hesaplarının beğeni, yorum ve görüntülenme raporu">
      <SocialAdminNav />
      <SocialReportPanel />
      <AccountReports />
    </AdminOsPageShell>
  )
}
