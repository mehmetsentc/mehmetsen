'use client'

import { useEffect, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { useIsMobileAdminViewport } from '@/hooks/useIsMobileAdminViewport'

/** Yalnız telefonda anlamlı ekran: geniş ekranda aynı işi yapan masaüstü sayfasına gider. */
export function MobileOnly({ desktopHref, children }: { desktopHref: string; children: ReactNode }) {
  const isMobile = useIsMobileAdminViewport()
  const router = useRouter()
  useEffect(() => {
    if (isMobile === false) router.replace(desktopHref)
  }, [isMobile, router, desktopHref])
  if (!isMobile) return <p className="p-4 text-sm text-[rgb(var(--color-muted))]">Yükleniyor…</p>
  return <>{children}</>
}
