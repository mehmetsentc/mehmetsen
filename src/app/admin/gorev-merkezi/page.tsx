'use client'

import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { Suspense } from 'react'
import { MobileJobs } from '@/components/admin/mobile/MobileJobs'
import { useIsMobileAdminViewport } from '@/hooks/useIsMobileAdminViewport'
import { GorevMerkezi } from '@/components/admin/gorev/GorevMerkezi'

export default function GorevMerkeziPage() {
  const isMobile = useIsMobileAdminViewport()
  if (isMobile === null) return null
  if (isMobile) return <Suspense fallback={null}><MobileJobs /></Suspense>
  return (
    <AdminOsPageShell title="Görev Merkezi" subtitle="Verdiğiniz her işin adım adım ilerleyişi — video, paylaşım, AI yazım ve AI Stüdyo">
      <GorevMerkezi />
    </AdminOsPageShell>
  )
}
