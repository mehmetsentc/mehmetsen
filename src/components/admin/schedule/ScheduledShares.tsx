'use client'

/**
 * PLANLANANLAR — planlı sosyal paylaşımlar (Haberler / Reels / Kart pencerelerinde «Planla» ile eklenir).
 * Gün gün liste; bekleyen planın saati değiştirilir ya da iptal edilir; sonuçlar (paylaşıldı / hata) görünür.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import toast from 'react-hot-toast'
import { CalendarClock, CheckCircle2, Clock, Loader2, RefreshCw, Search, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { StudioLoadError } from '@/components/media-studio/shell/StudioStates'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { MODE_LABEL, epochToIstanbul, formatIstanbul, istanbulToEpoch, scheduleProblem, type ScheduledMode } from '@/lib/social/scheduledShareModel'

type Item = { id: string; newsId: string; newsTitle: string; mode: ScheduledMode; platform: string; accountId: string; accountName: string; dueAt: number | null; status: string; error: string | null; externalPostId: string | null; updatedAt: number }
const API = '/api/admin/social/scheduled-shares'
const PLATFORM: Record<string, string> = { instagram: 'Instagram', facebook: 'Facebook', threads: 'Threads', youtube: 'YouTube' }
const STATUS: Record<string, [string, string]> = {
  queued: ['Bekliyor', 'bg-sky-500/15 text-sky-700 dark:text-sky-300'],
  processing: ['Gönderiliyor', 'bg-amber-500/15 text-amber-700 dark:text-amber-300'],
  published: ['Paylaşıldı', 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'],
  failed: ['Hata', 'bg-red-500/15 text-red-700 dark:text-red-300'],
  uncertain: ['Belirsiz', 'bg-amber-500/15 text-amber-700 dark:text-amber-300'],
  skipped: ['Atlandı', 'bg-slate-500/15 text-slate-600 dark:text-slate-300'],
  cancelled: ['İptal', 'bg-slate-500/15 text-slate-600 dark:text-slate-300'],
}
const muted = 'text-[rgb(var(--color-muted))]'
const dayKey = (ms: number) => epochToIstanbul(ms).date
const dayLabel = (ms: number) => new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(ms))
const timeLabel = (ms: number) => epochToIstanbul(ms).time

export function ScheduledShares() {
  const { active: shell } = useStudioShell()
  const [items, setItems] = useState<Item[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [tab, setTab] = useState<'bekleyen' | 'gecmis'>('bekleyen')
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<{ id: string; date: string; time: string } | null>(null)
  const [confirm, setConfirm] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    const r = await reelsCall<{ items: Item[] }>('GET', API)
    setLoadError(r.ok ? null : r.error)
    if (!r.ok) return (toast.error(r.error), setItems([]))
    setItems(r.data.items)
  }, [])
  useEffect(() => {
    void load()
    const t = setInterval(() => void load(), 60_000)
    return () => clearInterval(t)
  }, [load])

  const list = useMemo(() => {
    const f = q.trim().toLocaleLowerCase('tr-TR')
    return (items ?? [])
      .filter((i) => (tab === 'bekleyen' ? i.status === 'queued' || i.status === 'processing' : i.status !== 'queued' && i.status !== 'processing'))
      .filter((i) => !f || `${i.newsTitle} ${i.accountName}`.toLocaleLowerCase('tr-TR').includes(f))
      .sort((a, b) => (tab === 'bekleyen' ? (a.dueAt ?? 0) - (b.dueAt ?? 0) : (b.dueAt ?? 0) - (a.dueAt ?? 0)))
  }, [items, tab, q])
  const days = useMemo(() => {
    const m = new Map<string, Item[]>()
    for (const i of list) {
      const k = i.dueAt ? dayKey(i.dueAt) : '—'
      m.set(k, [...(m.get(k) ?? []), i])
    }
    return [...m.entries()]
  }, [list])
  const waiting = (items ?? []).filter((i) => i.status === 'queued' || i.status === 'processing').length

  const patch = async (body: Record<string, unknown>, label: string) => {
    setBusy(label)
    const r = await reelsCall<{ ok: true }>('PATCH', API, body)
    setBusy(null)
    if (!r.ok) return (toast.error(r.error), false)
    await load()
    return true
  }
  const saveEdit = async () => {
    if (!edit) return
    const at = istanbulToEpoch(edit.date, edit.time)
    const p = scheduleProblem(at, Date.now())
    if (p) return void toast.error(p)
    if (await patch({ id: edit.id, dueAt: at }, `e:${edit.id}`)) {
      toast.success(`Yeni saat: ${formatIstanbul(at!)}`)
      setEdit(null)
    }
  }

  return (
    <div className={cn('mx-auto flex w-full flex-col gap-4', !shell && 'max-w-[1100px]')}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border border-[rgb(var(--color-border))] p-0.5" role="tablist">
          {([['bekleyen', `Bekleyen (${waiting})`], ['gecmis', 'Geçmiş']] as const).map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('rounded-md px-3 py-1.5 text-sm font-semibold', tab === k ? 'bg-[rgb(var(--color-text))] text-[rgb(var(--color-bg))]' : muted)}>{l}</button>
          ))}
        </div>
        <label className="relative ml-auto w-full sm:w-72">
          <Search className={cn('pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2', muted)} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Haber ya da hesap ara…" aria-label="Planlarda ara" className="w-full rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] py-1.5 pl-8 pr-2 text-sm" />
        </label>
        <button type="button" aria-label="Yenile" onClick={() => void load()} className="rounded-lg border border-[rgb(var(--color-border))] p-2"><RefreshCw className="h-4 w-4" /></button>
      </div>
      <p className={cn('text-[12px]', muted)}>
        Paylaşım planlamak için: Haberler → «Paylaş ve araçlar» ya da Reels Stüdyosu / Kaydedilenler → Paylaş → onay adımında <b>Planla</b>. Planlanan paylaşım seçilen saatten sonraki 5 dakika içinde yapılır (Türkiye saati).
       Aynı planlar <Link href="/admin/sosyal/takvim" className="font-semibold underline">Sosyal Medya takviminde</Link> gün, hafta ve ay olarak görünür.
      </p>

      {items === null ? (
        <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
      ) : !list.length ? (
        <StudioLoadError error={loadError} onRetry={() => void load()}>
        <div className="rounded-xl border border-dashed border-[rgb(var(--color-border))] p-10 text-center">
          <CalendarClock className={cn('mx-auto mb-2 h-8 w-8', muted)} />
          <p className={cn('text-sm', muted)}>{tab === 'bekleyen' ? 'Bekleyen planlı paylaşım yok.' : 'Son 14 günde sonuçlanan plan yok.'}</p>
        </div>
        </StudioLoadError>
      ) : (
        days.map(([k, rows]) => (
          <section key={k} className="flex flex-col gap-2">
            <h2 className="text-[13px] font-bold capitalize">{rows[0]?.dueAt ? dayLabel(rows[0].dueAt) : 'Tarihsiz'}</h2>
            <ul className="flex flex-col gap-2">
              {rows.map((i) => {
                const st = STATUS[i.status] ?? [i.status, '']
                const editing = edit?.id === i.id
                return (
                  <li key={i.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-3">
                    <div className="flex w-16 shrink-0 flex-col items-center">
                      <Clock className={cn('h-4 w-4', muted)} />
                      <span className="text-[15px] font-extrabold tabular-nums">{i.dueAt ? timeLabel(i.dueAt) : '—'}</span>
                    </div>
                    {/* Dar ekranda metin kendi satırını alır; durum ve düğmeler altına iner */}
                    <div className="min-w-0 flex-1 max-sm:basis-[calc(100%-5.5rem)] [overflow-wrap:anywhere]">
                      <Link href={`/admin/news?q=${encodeURIComponent(i.newsTitle.slice(0, 40))}`} className="line-clamp-2 text-[13px] font-semibold hover:underline">{i.newsTitle || i.newsId}</Link>
                      <div className={cn('mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px]', muted)}>
                        <span>{PLATFORM[i.platform] ?? i.platform} · {i.accountName}</span>·<span>{MODE_LABEL[i.mode] ?? i.mode}</span>
                      </div>
                      {i.error && i.status !== 'queued' ? <p className="mt-0.5 line-clamp-2 text-[11px] text-red-600">{i.error}</p> : null}
                    </div>
                    <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold', st[1])}>
                      {i.status === 'published' ? <CheckCircle2 className="mr-0.5 inline h-3 w-3" /> : i.status === 'failed' ? <XCircle className="mr-0.5 inline h-3 w-3" /> : null}
                      {st[0]}
                    </span>
                    {i.status === 'queued' || i.status === 'failed' || i.status === 'cancelled' || i.status === 'skipped' ? (
                      <div className="flex flex-wrap items-center gap-1.5 max-sm:ml-auto sm:shrink-0">
                        {editing ? (
                          <>
                            <input type="date" value={edit.date} min={epochToIstanbul(Date.now()).date} onChange={(e) => setEdit({ ...edit, date: e.target.value })} aria-label="Yeni tarih" className="rounded-md border border-[rgb(var(--color-border))] bg-transparent px-1.5 py-1 text-[12px]" />
                            <input type="time" step={300} value={edit.time} onChange={(e) => setEdit({ ...edit, time: e.target.value })} aria-label="Yeni saat" className="rounded-md border border-[rgb(var(--color-border))] bg-transparent px-1.5 py-1 text-[12px]" />
                            <button type="button" disabled={busy === `e:${i.id}`} onClick={() => void saveEdit()} className="rounded-md bg-[rgb(var(--color-brand))] px-2 py-1 text-[12px] font-semibold text-white disabled:opacity-50">{i.status === 'queued' ? 'Kaydet' : 'Yeniden planla'}</button>
                            <button type="button" onClick={() => setEdit(null)} className="rounded-md px-2 py-1 text-[12px]">Vazgeç</button>
                          </>
                        ) : confirm === i.id ? (
                          <>
                            <span className="text-[12px]">İptal edilsin mi?</span>
                            <button type="button" disabled={busy === `c:${i.id}`} onClick={() => void patch({ id: i.id, cancel: true }, `c:${i.id}`).then((ok) => ok && (toast.success('Plan iptal edildi'), setConfirm(null)))} className="rounded-md bg-red-600 px-2 py-1 text-[12px] font-semibold text-white disabled:opacity-50">Evet</button>
                            <button type="button" onClick={() => setConfirm(null)} className="rounded-md px-2 py-1 text-[12px]">Hayır</button>
                          </>
                        ) : (
                          <>
                            <button type="button" onClick={() => setEdit({ id: i.id, ...epochToIstanbul(i.status === 'queued' && i.dueAt ? i.dueAt : Date.now() + 3600_000) })} className="rounded-md border border-[rgb(var(--color-border))] px-2 py-1 text-[12px] font-semibold">{i.status === 'queued' ? 'Saati değiştir' : 'Yeniden planla'}</button>
                            {i.status === 'queued' ? <button type="button" onClick={() => setConfirm(i.id)} className="rounded-md border border-red-300 px-2 py-1 text-[12px] font-semibold text-red-600">İptal</button> : null}
                          </>
                        )}
                      </div>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          </section>
        ))
      )}
    </div>
  )
}
