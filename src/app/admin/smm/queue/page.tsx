'use client'

import { useCallback, useEffect, useState } from 'react'
import { format } from 'date-fns'
import {
  AdminOsEmptyState,
  AdminOsErrorState,
  AdminOsMetricGrid,
  AdminOsPageShell,
} from '@/components/admin/os/AdminOsPageShell'
import { auth } from '@/lib/firebase/auth'
import { SocialAdminNav } from '@/components/admin/social/SocialAdminNav'

type QueueItem = {
  id: string
  newsId?: string | null
  citySlug?: string | null
  platform?: string | null
  status: string
  createdAt: number
  errorMessage?: string | null
}

async function authHeaders(): Promise<Record<string, string>> {
  const token = (await auth.currentUser?.getIdToken()) ?? ''
  return token ? { Authorization: `Bearer ${token}` } : {}
}

export default function SmmQueuePage() {
  const [items, setItems] = useState<QueueItem[]>([])
  const [counts, setCounts] = useState({ queued: 0, failed: 0, published: 0 })
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setFailed(false)
    try {
      const res = await fetch('/api/admin/os-ops?resource=smm-queue', { headers: await authHeaders() })
      const body = (await res.json()) as {
        items?: QueueItem[]
        counts?: typeof counts
        error?: string
      }
      if (!res.ok) throw new Error(body.error || 'fail')
      setItems(body.items ?? [])
      if (body.counts) setCounts(body.counts)
    } catch {
      setItems([])
      setFailed(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <AdminOsPageShell
      title="Yayın Kuyruğu"
      subtitle="Eski yol (smmQueue) paylaşımları: bekleyen, yayınlanan, başarısız"
    >
      <SocialAdminNav />
      <AdminOsMetricGrid
        items={[
          { label: 'Kuyruk', value: loading ? '…' : failed ? '—' : String(counts.queued), tone: 'warn' },
          { label: 'Yayınlandı', value: failed ? '—' : String(counts.published), tone: 'ok' },
          { label: 'Başarısız', value: failed ? '—' : String(counts.failed) },
          { label: 'Toplam', value: failed ? '—' : String(items.length) },
        ]}
      />

      {failed ? (
        <AdminOsErrorState title="Yayın kuyruğu okunamadı" description="Kayıtlar silinmedi; bağlantı ya da yetki sorunu olabilir." onRetry={() => void load()} />
      ) : items.length === 0 && !loading ? (
        <AdminOsEmptyState
          title="Kuyruk boş"
          description="Hesap bazlı otomasyon işleri burada listelenir. Manuel paylaşım /admin/social üzerinden yapılır."
          href="/admin/social"
          hrefLabel="Sosyal panele git"
        />
      ) : (
        <div className="divide-y divide-[rgb(var(--color-border))] overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
          {items.map((i) => (
            <div key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">
                  {i.platform || 'platform'} · {i.citySlug || '—'}
                </p>
                <p className="text-xs text-[rgb(var(--color-muted))]">
                  {i.newsId ? `news ${i.newsId}` : 'news yok'} · {i.status}
                  {i.errorMessage ? ` · ${i.errorMessage}` : ''}
                </p>
              </div>
              <span className="text-[10px] tabular-nums text-[rgb(var(--color-muted))]">
                {i.createdAt ? format(new Date(i.createdAt), 'dd.MM HH:mm') : ''}
              </span>
            </div>
          ))}
        </div>
      )}
    </AdminOsPageShell>
  )
}
