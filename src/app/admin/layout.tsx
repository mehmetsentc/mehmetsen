'use client'

import '@/styles/tokens/admin.css'
import '@/styles/tokens/studio.css'
import { useLayoutEffect } from 'react'
import { AdminGuard } from '@/components/admin/AdminGuard'
import { MobileAdminProvider } from '@/components/admin/mobile/MobileAdminContext'
import { AdminShell } from '@/components/admin/shell/AdminShell'
import { JobTracker } from '@/components/admin/JobTracker'
import { SelectSearchEnhancer } from '@/components/admin/SelectSearchEnhancer'
import { StudioShellProvider, useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { StudioWorkspace } from '@/components/media-studio/shell/StudioShell'

/** Keep gazette paper-lock tokens off the CMS, including the auth spinner. */
function IsolateAdminFromNewspaperTheme() {
  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-desktop-header', 'none')
  }, [])
  return null
}

/**
 * ADMIN-SHELL: bütün yönetim sayfaları (CMS, Medya Stüdyosu, Sosyal Medya) TEK kabukta açılır.
 * Alan değişince sol menü ve üst çubuk yeniden kurulmaz; yalnız içerik değişir.
 */
function AdminFrame({ children }: { children: React.ReactNode }) {
  const { active } = useStudioShell()
  return (
    <>
      <AdminShell>{active ? <StudioWorkspace>{children}</StudioWorkspace> : children}</AdminShell>
      <JobTracker />
      {/* YAZARAK BUL: bütün uzun açılır listelerde arama */}
      <SelectSearchEnhancer />
    </>
  )
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <IsolateAdminFromNewspaperTheme />
      <AdminGuard>
        <StudioShellProvider>
        <MobileAdminProvider>
          <AdminFrame>{children}</AdminFrame>
        </MobileAdminProvider>
        </StudioShellProvider>
      </AdminGuard>
    </>
  )
}
