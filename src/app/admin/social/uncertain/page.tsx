'use client'

import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { SocialAdminNav } from '@/components/admin/social/SocialAdminNav'
import { UncertainPublishPanel } from '@/components/admin/social/UncertainPublishPanel'

/**
 * Faz 01 — Belirsiz yayınlar: platform yanıtı alınamayan kayıtlar. Otomatik yeniden gönderim YOK;
 * operatör platformda kontrol edip karar verir (/api/admin/social/publish-records).
 */
export default function SocialUncertainPage() {
  return (
    <AdminOsPageShell title="Yayın Kuyruğu — Belirsiz Yayınlar" subtitle="Sonucu bilinmeyen paylaşımlar. Önce platformda kontrol edin; sistem kendiliğinden yeniden göndermez.">
      <SocialAdminNav />
      <UncertainPublishPanel />
    </AdminOsPageShell>
  )
}
