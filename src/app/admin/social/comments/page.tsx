'use client'

import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { SocialAdminNav } from '@/components/admin/social/SocialAdminNav'
import { CommunicationCapabilitySummary } from '@/components/admin/social/CommunicationCapabilitySummary'
import { SocialCommentsModeration } from '@/components/admin/social/SocialCommentsModeration'

export default function SocialAdminCommentsPage() {
  return (
    <AdminOsPageShell title="Etkileşim Merkezi — Yorumlar" subtitle="Instagram, Facebook, Threads ve YouTube gönderilerine gelen yorumlar — onaylananlar NaHaber'de haberin altında görünür">
      <SocialAdminNav />
      <CommunicationCapabilitySummary title="Yorum yetenekleri" keys={['comments_read', 'comments_reply', 'insights']} />
      <SocialCommentsModeration />
    </AdminOsPageShell>
  )
}
