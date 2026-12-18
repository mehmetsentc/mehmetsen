'use client'

import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { ReelLibraryPanel } from '@/components/admin/social/ReelLibraryPanel'

/** Yayın Odası kısa yolu: kaydedilen reels videoları CMS içinde açılır (Medya Stüdyosu'na geçmeden). */
export default function KaydedilenReelsPage() {
  return (
    <AdminOsPageShell title="Kaydedilen Reels" subtitle="Hazırlanan videolar — paylaşım durumu, yeniden paylaşım ve indirme">
      <ReelLibraryPanel />
    </AdminOsPageShell>
  )
}
