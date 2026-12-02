'use client'

import { Suspense } from 'react'
import { AdminOsPageShell } from '@/components/admin/os/AdminOsPageShell'
import { RawArticlesPanel } from '@/components/admin/crawler/RawArticlesPanel'

/** Ham Haberler — masaüstünde Haberler › Ham Haberler sekmesinde de açılır; bu adres mobil ve eski bağlantılar için. */
export default function CrawlerArticlesPage() {
  return (
    <Suspense fallback={<AdminOsPageShell title="Ham Haberler" subtitle="Yükleniyor…"><p>Yükleniyor…</p></AdminOsPageShell>}>
      <RawArticlesPanel />
    </Suspense>
  )
}
