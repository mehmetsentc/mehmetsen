'use client'

import { Suspense, useCallback } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { SocialAdminNav } from '@/components/admin/social/SocialAdminNav'
import { ShareHistory } from '@/components/social/ShareHistory'
import type { SocialAccountRow } from '@/components/social/socialClient'

function History() {
  const account = useSearchParams().get('account')
  const only = useCallback((a: SocialAccountRow) => a.id === account, [account])
  return (
    <>
      {account ? (
        <p className="mb-2 text-xs text-[rgb(var(--color-muted))]">
          Yalnız seçili hesabın kayıtları gösteriliyor.{' '}
          <Link href="/admin/social/history" className="font-semibold underline">Tümünü göster</Link>
        </p>
      ) : null}
      <ShareHistory accountFilter={account ? only : undefined} />
    </>
  )
}

/** Faz 01 — Yayın Geçmişi: yayın defteri kayıtları (/api/social/history). */
export default function SocialHistoryPage() {
  return (
    <AdminOsPageShell title="Yayın Kuyruğu — Yayın Geçmişi" subtitle="Hesaplarda yayımlanan, başarısız ve bekleyen paylaşım kayıtları">
      <SocialAdminNav />
      <section className="rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-3 sm:p-4">
        <Suspense fallback={null}>
          <History />
        </Suspense>
      </section>
    </AdminOsPageShell>
  )
}
