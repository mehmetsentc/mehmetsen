'use client'

import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { ScheduledShares } from '@/components/admin/schedule/ScheduledShares'
import { SocialAdminNav } from '@/components/admin/social/SocialAdminNav'

/** Faz 01 — Yayın Takvimi: gerçek planlı paylaşımlar (/api/admin/social/scheduled-shares). Yeni plan, haber/Reels/Kart pencerelerindeki «Planla» ile eklenir. */
export default function SocialCalendarPage() {
  return (
    <AdminOsPageShell title="Yayın Takvimi" subtitle="Planlı paylaşımlar gün gün — saat değiştir, iptal et, sonucu gör">
      <SocialAdminNav />
      <ScheduledShares />
    </AdminOsPageShell>
  )
}
