'use client'

/**
 * Faz 01.5 — Gelen Kutusu / Etkileşim Merkezi üstünde platform bazlı yetenek özeti.
 * Sayılar hesap izinlerinden (studioCapabilities — yönetim paneli tek kaynağı); izin yoksa «0/…» değil «izin eksik» ayrı sayılır.
 * Platformun hiç desteklemediği iş «Desteklenmiyor» yazar, etkin gösterilmez.
 */
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { socialApi, type SocialAccountRow } from '@/components/social/socialClient'
import type { CapabilityKey } from '@/lib/social/accounts/capabilityMatrix'
import { studioCapabilities } from '@/lib/social/accounts/studioCapabilities'
import { cn } from '@/lib/utils'

const PLATFORMS: Array<[string, string]> = [
  ['instagram', 'Instagram'],
  ['facebook', 'Facebook'],
  ['threads', 'Threads'],
  ['youtube', 'YouTube'],
  ['tiktok', 'TikTok'],
]

export function CommunicationCapabilitySummary({ keys, title }: { keys: CapabilityKey[]; title: string }) {
  const [accounts, setAccounts] = useState<SocialAccountRow[] | null>(null)
  const [denied, setDenied] = useState(false)
  useEffect(() => {
    let alive = true
    void socialApi<{ accounts: SocialAccountRow[] }>('/api/social/accounts').then((r) => {
      if (!alive) return
      if (r.ok) setAccounts(r.data.accounts)
      else setDenied(true)
    })
    return () => {
      alive = false
    }
  }, [])

  const rows = useMemo(() => {
    if (!accounts) return []
    return PLATFORMS.map(([p, label]) => {
      const list = accounts.filter((a) => a.platform === p && a.status !== 'disabled')
      const cells = keys.map((k) => {
        const states = list.map((a) => studioCapabilities(a).find((c) => c.key === k)!.state)
        return {
          k,
          granted: states.filter((s) => s === 'granted').length,
          missing: states.filter((s) => s === 'missing').length,
          unknown: states.filter((s) => s === 'unknown').length,
          unsupported: states.length > 0 && states.every((s) => s === 'unsupported'),
        }
      })
      return { p, label, total: list.length, cells }
    }).filter((r) => r.total > 0)
  }, [accounts, keys])

  const LABEL: Record<CapabilityKey, string> = {
    post: 'Gönderi', story: 'Hikâye', video: 'Video', comments_read: 'Yorum okuma', comments_reply: 'Yorum cevabı', messages: 'Özel mesaj', insights: 'İstatistik',
  }

  if (denied) return null
  return (
    <section className="mb-4 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-3" aria-label={title}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold">{title}</h2>
        <Link href="/admin/social/accounts" className="text-xs underline">İzinleri Hesap Merkezi'nden ver</Link>
      </div>
      {!accounts ? (
        <p className="text-xs text-[rgb(var(--color-muted))]">Okunuyor…</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-left text-xs">
            <thead className="text-[rgb(var(--color-muted))]">
              <tr>
                <th className="py-1 pr-2 font-semibold">Platform</th>
                {keys.map((k) => <th key={k} className="py-1 pr-2 font-semibold">{LABEL[k]}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.p} className="border-t border-[rgb(var(--color-border))]">
                  <td className="py-1 pr-2 font-semibold">{r.label} <span className="font-normal text-[rgb(var(--color-muted))]">({r.total})</span></td>
                  {r.cells.map((c) => (
                    <td key={c.k} className="py-1 pr-2">
                      {c.unsupported ? (
                        <span className="text-[rgb(var(--color-muted))]">Desteklenmiyor</span>
                      ) : (
                        <span className={cn(c.granted ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300')}>
                          {c.granted}/{r.total} izinli
                          {c.missing ? ` · ${c.missing} eksik` : ''}
                          {c.unknown ? ` · ${c.unknown} doğrulanmadı` : ''}
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-[11px] text-[rgb(var(--color-muted))]">
        İzin, hesabın bağlantısında verilmiş olmasıdır; Meta tarafında Advanced Access olmadan yalnız uygulamada rolü olan hesaplarda çalışır. AI taslakları: özel mesajlar varsayılan olarak AI'ya gönderilmez, yorumlar yalnız editör isteğiyle ve kişisel veriler maskelenerek gider.
      </p>
    </section>
  )
}
