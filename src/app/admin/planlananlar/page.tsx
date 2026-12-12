'use client'

import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { ScheduledShares } from '@/components/admin/schedule/ScheduledShares'

export default function PlanlananlarPage() {
  return (
    <AdminOsPageShell title="Planlananlar" subtitle="Planlı sosyal medya paylaşımları — saat değiştir, iptal et, sonucu gör">
      <ScheduledShares />
    </AdminOsPageShell>
  )
}
