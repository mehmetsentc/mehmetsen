'use client'

/**
 * Eski sosyal ekran kapısı: yeni karşılığı TAM olan eski adresi yeni ekrana çevirir (socialLegacyMap).
 * Eksiği olan ekranlar ve bayrak kapalıyken bütün ekranlar aynen açılır. Yönlendirilen sayfanın içeriği hiç
 * kurulmaz (eski ekranın veri okumaları boşuna yapılmaz). `?eski=1` kaçış yoludur.
 */
import { useEffect, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { legacyEscapeHref, legacySocialRedirect } from '@/lib/admin/socialLegacyMap'
import { isSocialStudioV3Enabled } from './nav'

export function LegacySocialGate({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? ''
  const search = useSearchParams()?.toString() ?? ''
  const router = useRouter()
  const target = legacySocialRedirect(pathname, search, { socialV3: isSocialStudioV3Enabled() })
  useEffect(() => {
    if (target) router.replace(target)
  }, [target, router])
  if (!target) return <>{children}</>
  return (
    <div role="status" className="mx-auto max-w-[640px] px-4 py-10 text-center text-[14px] text-[rgb(var(--color-muted))]" data-legacy-redirect={target}>
      <p>Bu ekranın yeni karşılığı açılıyor…</p>
      <p className="mt-3 flex flex-wrap justify-center gap-4">
        <Link href={target} className="font-semibold text-[rgb(var(--color-brand))] underline">Yeni ekrana git</Link>
        <Link href={legacyEscapeHref(pathname)} className="underline">Eski ekranı aç</Link>
      </p>
    </div>
  )
}
