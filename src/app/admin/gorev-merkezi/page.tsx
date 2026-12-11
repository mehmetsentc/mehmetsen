'use client'

import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { GorevMerkezi } from '@/components/admin/gorev/GorevMerkezi'

export default function GorevMerkeziPage() {
  return (
    <AdminOsPageShell title="Görev Merkezi" subtitle="Verdiğiniz her işin adım adım ilerleyişi — video, paylaşım, AI yazım ve AI Stüdyo">
      <GorevMerkezi />
    </AdminOsPageShell>
  )
}
