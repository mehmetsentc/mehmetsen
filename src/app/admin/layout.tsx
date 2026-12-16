'use client'

import '@/styles/tokens/admin.css'
import { Suspense, useLayoutEffect } from 'react'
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
import { StudioShellProvider } from '@/components/media-studio/shell/StudioShellContext'
import { StudioContent, StudioTopBar } from '@/components/media-studio/shell/StudioShell'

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
    <main className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto [scrollbar-gutter:stable]">
      <div className={hideChrome ? 'min-w-0' : 'min-w-0 max-lg:pb-[calc(3.75rem+env(safe-area-inset-bottom,0px))]'}>
        <StudioContent>{children}</StudioContent>
      </div>
    </main>
  )
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <IsolateAdminFromNewspaperTheme />
      <AdminGuard>
        <StudioShellProvider>
        <MobileAdminProvider>
          <div className="admin-shell flex h-screen min-w-0 supports-[height:100dvh]:h-[100dvh] overflow-hidden bg-[rgb(var(--color-bg))]">
            <div className="hidden lg:block">
              <Suspense fallback={<div className="h-screen w-[72px] bg-[rgb(var(--admin-sidebar))] xl:w-[248px]" />}>
                <CMSSidebar />
              </Suspense>
            </div>

            <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-hidden">
              <MobileAdminHeader />
              {/* MEDYA STÜDYOSU V2: kaydırılan alanın üstünde, bayrak kapalıyken yok */}
              <StudioTopBar />
              <AdminMain>{children}</AdminMain>
              <MobileAdminBottomNav />
              <MobileCreateSheet />
              <MobileSearchSheet />
              <MobileNotificationsSheet />
              <JobTracker />
              {/* YAZARAK BUL: bütün uzun açılır listelerde arama */}
              <SelectSearchEnhancer />
            </div>
          </div>
        </MobileAdminProvider>
        </StudioShellProvider>
      </AdminGuard>
    </>
  )
}
