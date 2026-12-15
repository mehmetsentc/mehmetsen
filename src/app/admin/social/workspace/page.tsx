'use client'

import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { SocialAdminNav } from '@/components/admin/social/SocialAdminNav'
import { WorkspaceCenter } from '@/components/admin/social/workspace/WorkspaceCenter'

/** Faz 02 — Çalışma Alanları: seçici, üyeler, davetler, markalar, güvenlik/AI, denetim. */
export default function SocialWorkspacePage() {
  return (
    <AdminOsPageShell title="Çalışma Alanları" subtitle="Müşteri ve kurum alanları, üyeler ve yetkiler">
      <SocialAdminNav />
      <WorkspaceCenter />
    </AdminOsPageShell>
  )
}
