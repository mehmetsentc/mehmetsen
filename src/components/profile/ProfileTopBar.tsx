'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Settings } from 'lucide-react'
import { ROUTES } from '@/constants/routes'

export function ProfileTopBar({ isOwnProfile }: { isOwnProfile: boolean }) {
  const router = useRouter()

  function goBack() {
    if (window.history.length > 1) router.back()
    else router.push(ROUTES.FEED)
  }

  return (
    <nav aria-label="Profil gezinmesi" className="mb-4 flex items-center justify-between gap-2">
      <button
        type="button"
        onClick={goBack}
        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Geri
      </button>
      <div className="flex items-center gap-1">
        {isOwnProfile ? (
          <Link
            href={ROUTES.SETTINGS}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]"
          >
            <Settings className="h-4 w-4" aria-hidden />
            Ayarlar
          </Link>
        ) : null}
        <Link
          href={ROUTES.FEED}
          className="inline-flex min-h-10 items-center rounded-lg px-2 text-sm font-black tracking-tight text-[rgb(var(--color-brand))] hover:bg-[rgb(var(--color-surface))]"
        >
          NaHaber
        </Link>
      </div>
    </nav>
  )
}
