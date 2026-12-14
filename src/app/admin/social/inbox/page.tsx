'use client'

import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { SocialAdminNav } from '@/components/admin/social/SocialAdminNav'
import { CommunicationCapabilitySummary } from '@/components/admin/social/CommunicationCapabilitySummary'
import { SocialInboxPanel } from '@/components/admin/social/inbox/SocialInboxPanel'

export default function SocialAdminInboxPage() {
  return (
    <AdminOsPageShell title="Gelen Kutusu" subtitle="Instagram ve Facebook özel mesajları, cevap taslakları ve hesap bazlı otomatik cevap ayarları">
      <SocialAdminNav />
      <CommunicationCapabilitySummary title="Mesaj ve cevap yetenekleri" keys={['messages', 'comments_reply']} />
      <SocialInboxPanel />
    </AdminOsPageShell>
  )
}
