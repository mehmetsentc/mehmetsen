'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  AdminOsErrorState,
  AdminOsMetricGrid,
  AdminOsPageShell,
} from '@/components/admin/os/AdminOsPageShell'
import { auth } from '@/lib/firebase/auth'
import { PAGE_LAYOUT_STATUS_LABELS } from '@/services/newsroomOs/pageBlockLabels'
import type { PageLayout } from '@/types/newsroomOs'

async function authHeaders(): Promise<Record<string, string>> {
  const token = (await auth.currentUser?.getIdToken()) ?? ''
  return token ? { Authorization: `Bearer ${token}` } : {}
}

export default function GlobalLayoutPage() {
  const [layouts, setLayouts] = useState<PageLayout[]>([])
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    ;(async () => {
      try {
        const res = await fetch('/api/admin/page-layouts', { headers: await authHeaders() })
        if (!res.ok) throw new Error('page-layouts')
        const body = (await res.json()) as { layouts: PageLayout[] }
        setLayouts(body.layouts)
        setFailed(false)
      } catch {
        setFailed(true)
      }
    })()
  }, [attempt])

  return (
    <AdminOsPageShell
      title="Global Dizilim"
      subtitle="Navbar / kategoriler / ana sayfa blokları / footer — versiyonlu (Taslak → Önizleme → Yayın)"
    >
      <AdminOsMetricGrid
        items={[
          { label: 'Sayfa layout', value: String(layouts.length || '—') },
          { label: 'Yayında', value: failed ? '—' : String(layouts.filter((l) => l.status === 'published').length) },
          { label: 'Taslak', value: failed ? '—' : String(layouts.filter((l) => l.status === 'draft' || l.status === 'preview').length) },
          { label: 'Rollback', value: 'Sürümler API' },
        ]}
      />
      {failed ? <AdminOsErrorState title="Sayfa dizilimleri okunamadı" description="Kayıtlar silinmedi; bağlantı ya da yetki sorunu olabilir." onRetry={() => setAttempt((n) => n + 1)} /> : null}
      <div className="overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-[rgb(var(--color-border))] text-[11px] uppercase text-[rgb(var(--color-muted))]">
              <th className="px-4 py-3">Sayfa</th>
              <th className="px-4 py-3">Durum</th>
              <th className="px-4 py-3">Sürüm</th>
              <th className="px-4 py-3">Blok</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[rgb(var(--color-border))]">
            {layouts.map((l) => (
              <tr key={l.pageKey}>
                <td className="px-4 py-3 font-semibold">{l.label}</td>
                <td className="px-4 py-3 admin-meta">{PAGE_LAYOUT_STATUS_LABELS[l.status] || l.status}</td>
                <td className="px-4 py-3 tabular-nums">{l.version}</td>
                <td className="px-4 py-3 tabular-nums">{l.blocks?.length ?? 0}</td>
                <td className="px-4 py-3 text-right">
                  <Link
                    href="/admin/page-controls"
                    className="text-xs font-semibold text-[rgb(var(--color-brand))] hover:underline"
                  >
                    Taslak / Önizleme / Yayınla →
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminOsPageShell>
  )
}
