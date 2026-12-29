'use client'

/** Hesap raporları: hesap başına takipçi, görüntülenme ve beğeni. Ölçülemeyen değer 0 değil, nedeniyle yazılır. */
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ChevronDown, ChevronRight, Info, Loader2, RefreshCw } from 'lucide-react'
import { auth } from '@/lib/firebase/auth'
import { cn } from '@/lib/utils'
import type { AccountReport, AccountReportRow, Bucket, Cell, MetricKey, Period } from '@/lib/social/accountMetrics/model'

const API = '/api/admin/social/account-metrics'
const PERIOD_TR: Record<Period, string> = { gun: 'Günlük', hafta: 'Haftalık', ay: 'Aylık' }
const PLATFORM_TR: Record<string, string> = { facebook: 'Facebook', instagram: 'Instagram', threads: 'Threads', youtube: 'YouTube', tiktok: 'TikTok' }
const nf = new Intl.NumberFormat('tr-TR')
const signed = (n: number) => (n > 0 ? `+${nf.format(n)}` : nf.format(n))
const day = (d: string, year = false) => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' as const } : {}), timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))
const span = (from: string, to: string) => (from === to ? day(from, true) : `${day(from)} – ${day(to, true)}`)

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const token = (await auth.currentUser?.getIdToken()) ?? ''
  const res = await fetch(path, { ...init, cache: 'no-store', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` } })
  const d = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new Error(d.error ?? 'İstek başarısız')
  return d
}

function why(r: AccountReportRow, k: MetricKey): string {
  if (r.problem || r.status === 'needs_reauth') return 'Bağlantı sorunu'
  const s = r.states[k]
  return s === 'permission' ? 'İzin gerekli' : s === 'unsupported' ? 'Platform vermiyor' : s === 'error' ? 'Okunamadı' : r.measuredAt ? 'Veri yok' : 'Henüz ölçülmedi'
}

function Value({ cell, before, row, k, sign }: { cell: Cell; before?: Cell; row: AccountReportRow; k: MetricKey; sign?: boolean }) {
  if (cell.value === null) return <span className="text-xs text-[rgb(var(--color-muted))]">{why(row, k)}</span>
  return (
    <>
      <span className="font-semibold">{sign ? signed(cell.value) : nf.format(cell.value)}</span>
      {cell.partial ? <span className="block text-[11px] text-amber-700 dark:text-amber-300">eksik gün var</span> : null}
      {before && before.value !== null ? (
        <span className="block text-[11px] text-[rgb(var(--color-muted))]">
          önceki: {sign ? signed(before.value) : nf.format(before.value)}
          {before.partial ? ' (eksik)' : ''}
        </span>
      ) : null}
    </>
  )
}

const TH = 'px-3 py-2 text-right font-semibold'
const TD = 'px-3 py-2 text-right align-top tabular-nums'
const BTN = 'inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[rgb(var(--color-border))] px-3 text-sm disabled:opacity-50'

function Detail({ row, period, version }: { row: AccountReportRow; period: Period; version: number }) {
  const [list, setList] = useState<Bucket[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    setList(null)
    setError('')
    call<{ buckets: Bucket[] }>(`${API}?period=${period}&account=${encodeURIComponent(row.id)}`)
      .then((d) => live && setList(d.buckets))
      .catch((e: Error) => live && setError(e.message))
    return () => {
      live = false
    }
  }, [row.id, period, version])
  if (error) return <p className="p-3 text-sm text-red-700">{error}</p>
  if (!list) return <p className="flex items-center gap-2 p-3 text-sm"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Yükleniyor…</p>
  if (!list.length) return <p className="p-3 text-sm text-[rgb(var(--color-muted))]">Bu hesapta henüz kayıtlı ölçüm yok.</p>
  return (
    <table className="w-full text-sm" data-testid="account-detail">
      <thead className="text-xs text-[rgb(var(--color-muted))]">
        <tr><th className="px-3 py-2 text-left font-semibold">Dönem</th><th className={TH}>Takipçi</th><th className={TH}>Takipçi değişimi</th><th className={TH}>Görüntülenme</th><th className={TH}>Beğeni</th></tr>
      </thead>
      <tbody>
        {list.map((b) => (
          <tr key={b.from} className="border-t border-[rgb(var(--color-border))]">
            <td className="px-3 py-2 align-top">{span(b.from, b.to)}</td>
            <td className={TD}>{b.followersEnd === null ? <span className="text-xs text-[rgb(var(--color-muted))]">Veri yok</span> : nf.format(b.followersEnd)}</td>
            <td className={TD}><Value cell={b.followersChange} row={row} k="followers" sign /></td>
            <td className={TD}><Value cell={b.views} row={row} k="views" /></td>
            <td className={TD}><Value cell={b.likes} row={row} k="likes" /></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function AccountReports() {
  const [period, setPeriod] = useState<Period>('hafta')
  const [data, setData] = useState<AccountReport | null>(null)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [platform, setPlatform] = useState('')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [busy, setBusy] = useState('')
  const [version, setVersion] = useState(0)
  const seq = useRef(0)

  const load = useCallback(async (p: Period) => {
    const n = ++seq.current
    setError('')
    try {
      const d = await call<AccountReport>(`${API}?period=${p}`)
      if (n === seq.current) setData(d)
    } catch (e) {
      if (n === seq.current) setError((e as Error).message)
    }
  }, [])
  useEffect(() => void load(period), [load, period])

  const measure = async (r: AccountReportRow) => {
    setBusy(r.id)
    setNote('')
    try {
      await call(API, { method: 'POST', body: JSON.stringify({ accountId: r.id }) })
      setNote(`${r.name} ölçüldü.`)
    } catch (e) {
      setNote((e as Error).message)
    }
    setBusy('')
    setVersion((v) => v + 1)
    await load(period)
  }

  const rows = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr')
    return (data?.rows ?? []).filter((r) => (!platform || r.platform === platform) && (!q || `${r.name} ${r.owner}`.toLocaleLowerCase('tr').includes(q)))
  }, [data, platform, search])
  const platforms = [...new Set((data?.rows ?? []).map((r) => r.platform))]
  const needsPermission = (data?.rows ?? []).filter((r) => r.platform !== 'tiktok' && r.platform !== 'facebook' && Object.values(r.states).includes('permission')).length
  const ready = data?.period === period

  return (
    <section className="space-y-3 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-3 text-[rgb(var(--color-text))] sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1.5" role="group" aria-label="Dönem">
          {(Object.keys(PERIOD_TR) as Period[]).map((p) => (
            <button key={p} type="button" aria-pressed={period === p} onClick={() => setPeriod(p)} className={cn('min-h-[36px] rounded-lg px-3 text-sm font-semibold', period === p ? 'bg-[rgb(var(--color-brand))] text-white' : 'border border-[rgb(var(--color-border))]')}>
              {PERIOD_TR[p]}
            </button>
          ))}
        </div>
        <select aria-label="Platform" value={platform} onChange={(e) => setPlatform(e.target.value)} className={cn(BTN, 'bg-transparent')}>
          <option value="">Tüm platformlar</option>
          {platforms.map((p) => <option key={p} value={p}>{PLATFORM_TR[p] ?? p}</option>)}
        </select>
        <input aria-label="Hesap ara" placeholder="Hesap ara" value={search} onChange={(e) => setSearch(e.target.value)} className={cn(BTN, 'min-w-0 flex-1 bg-transparent')} />
        <button type="button" onClick={() => void load(period)} className={BTN}><RefreshCw className="h-4 w-4" aria-hidden /> Yenile</button>
      </div>

      {data && !data.enabled ? (
        <p role="status" className="flex gap-2 rounded-lg border border-amber-300/60 bg-amber-500/10 p-3 text-sm"><Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> Günlük ölçüm henüz açılmadı; yeni veri toplanmıyor.</p>
      ) : null}
      {needsPermission ? (
        <p className="rounded-lg border border-[rgb(var(--color-border))] p-3 text-sm">
          {needsPermission} hesapta istatistik izni eksik. İzin, <Link href="/admin/social/accounts" className="font-semibold underline">Hesaplar</Link> ekranında hesabı açıp «Etkileşim ve yorum izni ver» ile yeniden bağlanınca gelir.
        </p>
      ) : null}
      <p role="status" aria-live="polite" className={note ? 'text-sm' : 'sr-only'}>{note}</p>
      {error ? <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-500/15 dark:text-red-300">{error}</p> : null}
      {!ready && !error ? <p className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Yükleniyor…</p> : null}

      {ready && data ? (
        <>
          <p className="text-xs text-[rgb(var(--color-muted))]">{span(data.from, data.to)} · Türkiye saati · Bugün dahil değildir. Takipçi değişimi ilk ölçümden sonra birikir.</p>
          {rows.length === 0 ? <p className="rounded-lg border border-dashed border-[rgb(var(--color-border))] p-4 text-sm">{data.rows.length ? 'Aramaya uyan hesap yok.' : 'Görme yetkiniz olan hesap yok.'}</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm" data-testid="account-report">
                <thead className="text-xs text-[rgb(var(--color-muted))]">
                  <tr><th className="px-3 py-2 text-left font-semibold">Hesap</th><th className={TH}>Takipçi</th><th className={TH}>Takipçi değişimi</th><th className={TH}>Görüntülenme</th><th className={TH}>Beğeni</th><th className={TH}>Son ölçüm</th></tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <Fragment key={r.id}>
                      <tr className="border-t border-[rgb(var(--color-border))]" data-account={r.id}>
                        <td className="px-3 py-2 align-top">
                          <button type="button" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)} className="flex items-start gap-1 text-left">
                            {open === r.id ? <ChevronDown className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> : <ChevronRight className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
                            <span><span className="font-semibold">{r.name}</span><span className="block text-xs text-[rgb(var(--color-muted))]">{PLATFORM_TR[r.platform]} · {r.owner}</span></span>
                          </button>
                        </td>
                        <td className={TD}>{r.followers === null ? <span className="text-xs text-[rgb(var(--color-muted))]">{why(r, 'followers')}</span> : <span className="font-semibold">{nf.format(r.followers)}</span>}</td>
                        <td className={TD}><Value cell={r.now.followersChange} before={r.before.followersChange} row={r} k="followers" sign /></td>
                        <td className={TD}><Value cell={r.now.views} before={r.before.views} row={r} k="views" /></td>
                        <td className={TD}><Value cell={r.now.likes} before={r.before.likes} row={r} k="likes" /></td>
                        <td className={cn(TD, 'text-xs')}>{r.measuredAt ? new Date(r.measuredAt).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                      </tr>
                      {open === r.id ? (
                        <tr>
                          <td colSpan={6} className="bg-[rgb(var(--color-border))]/20 p-2">
                            {data.enabled ? <button type="button" disabled={busy === r.id} onClick={() => void measure(r)} className={BTN}>{busy === r.id ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <RefreshCw className="h-4 w-4" aria-hidden />} Şimdi ölç</button> : null}
                            <Detail row={r} period={period} version={version} />
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : null}
    </section>
  )
}
