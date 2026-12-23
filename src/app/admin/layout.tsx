'use client'

import '@/styles/tokens/admin.css'
import '@/styles/tokens/studio.css'
import { Suspense, useLayoutEffect } from 'react'
import { usePathname } from 'next/navigation'
import { AdminGuard } from '@/components/admin/AdminGuard'
import { CMSSidebar } from '@/components/admin/CMSSidebar'
import { MobileAdminProvider, useMobileAdmin } from '@/components/admin/mobile/MobileAdminContext'
import { MobileAdminHeader } from '@/components/admin/mobile/MobileAdminHeader'
import { MobileAdminBottomNav } from '@/components/admin/mobile/MobileAdminBottomNav'
import { MobileCreateSheet } from '@/components/admin/mobile/MobileCreateSheet'
import { MobileSearchSheet } from '@/components/admin/mobile/MobileSearchSheet'
import { MobileNotificationsSheet } from '@/components/admin/mobile/MobileNotificationsSheet'
import { JobTracker } from '@/components/admin/JobTracker'
import { SelectSearchEnhancer } from '@/components/admin/SelectSearchEnhancer'
import { StudioShellProvider, useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { StudioHandoffBar, StudioWorkspace } from '@/components/media-studio/shell/StudioShell'
import { isSocialStudioV3Enabled } from '@/components/admin/sosyal/nav'

/** Keep gazette paper-lock tokens off the CMS, including the auth spinner. */
function IsolateAdminFromNewspaperTheme() {
  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-desktop-header', 'none')
  }, [])
  return null
}

function AdminMain({ children }: { children: React.ReactNode }) {
  const { hideChrome } = useMobileAdmin()
  return (
    // relative: gizli (sr-only) etiketler kaydırılan alana bağlı kalır, sayfanın altını uzatmaz (Medya Stüdyosu 3b6ae9c ile aynı)
    <main className="relative min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto [scrollbar-gutter:stable]">
      <div className={hideChrome ? 'min-w-0' : 'min-w-0 max-lg:pb-[calc(3.75rem+env(safe-area-inset-bottom,0px))]'}>
        {children}
      </div>
    </main>
  )
}

function AdminHelpers() {
  return (
    <>
      <JobTracker />
      {/* YAZARAK BUL: bütün uzun açılır listelerde arama */}
      <SelectSearchEnhancer />
    </>
  )
}

/** Stüdyo sayfaları kendi çalışma alanında açılır (bayrak kapalıyken hiçbir sayfa stüdyo sayfası sayılmaz). */
function AdminFrame({ children }: { children: React.ReactNode }) {
  const { active } = useStudioShell()
  const pathname = usePathname()
  // Yeni Sosyal Stüdyo (/admin/sosyal) kendi tam ekran kabuğunu çizer; bayrak kapalıyken CMS çerçevesi kalır.
  if (isSocialStudioV3Enabled() && (pathname === '/admin/sosyal' || pathname?.startsWith('/admin/sosyal/')))
    return (
      <>
        {children}
        <AdminHelpers />
      </>
    )
  if (active)
    return (
      <StudioWorkspace>
        {children}
        <AdminHelpers />
      </StudioWorkspace>
    )
  return (
    <div className="admin-shell flex h-screen min-w-0 supports-[height:100dvh]:h-[100dvh] overflow-hidden bg-[rgb(var(--color-bg))]">
      <div className="hidden lg:block">
        <Suspense fallback={<div className="h-screen w-[72px] bg-[rgb(var(--admin-sidebar))] xl:w-[248px]" />}>
          <CMSSidebar />
        </Suspense>
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-hidden">
        <MobileAdminHeader />
        <StudioHandoffBar />
        <AdminMain>{children}</AdminMain>
        <MobileAdminBottomNav />
        <MobileCreateSheet />
        <MobileSearchSheet />
        <MobileNotificationsSheet />
        <AdminHelpers />
      </div>
    </div>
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
