'use client'

/**
 * Yayın Takvimi — gün / hafta / ay / liste. Veri: mevcut planlı paylaşım kuyruğu
 * (/api/admin/social/scheduled-shares; sunucu yalnız kişinin paylaşabildiği hesapları döndürür,
 * hesap çalışma alanında ?accountId= ile sunucuda daraltılır). Bekleyen planın saati değiştirilir
 * ya da iki adımlı onayla iptal edilir (tarayıcı onay penceresi kullanılmaz).
 * Yeni plan «İçerik Oluştur» ekranındaki mevcut paylaşım akışından eklenir.
 */
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import toast from 'react-hot-toast'
import { CalendarDays, ChevronLeft, ChevronRight, Clock, PenSquare, RefreshCw, X } from 'lucide-react'
import { useIsMobileAdminViewport } from '@/hooks/useIsMobileAdminViewport'
import { cn } from '@/lib/utils'
import { MODE_LABEL, epochToIstanbul, istanbulToEpoch, scheduleProblem, type ScheduledMode } from '@/lib/social/scheduledShareModel'
import { studioCall, useStudioData, useStudioQuery, type Platform } from '../data'
import { BASE } from '../nav'
import { AccountAvatar, Empty, ErrorBox, PLATFORM, PLATFORMS, PlatformBadge, Pill, Segmented, Skeleton, btnGhost, btnPrimary, btnSecondary, card, focus, muted } from '../ui'
import { useAccountParam } from '../useAccountParam'

type Item = { id: string; newsId: string; newsTitle: string; mode: ScheduledMode; platform: Platform; accountId: string; accountName: string; dueAt: number | null; status: string; error: string | null; externalPostId: string | null; updatedAt: number }
type View = 'day' | 'week' | 'month' | 'list'
const STATUS: Record<string, { t: string; tone: 'info' | 'warn' | 'ok' | 'bad' | 'neutral' }> = {
  queued: { t: 'Bekliyor', tone: 'info' },
  processing: { t: 'Gönderiliyor', tone: 'warn' },
  published: { t: 'Paylaşıldı', tone: 'ok' },
  failed: { t: 'Hata', tone: 'bad' },
  uncertain: { t: 'Belirsiz', tone: 'warn' },
  skipped: { t: 'Atlandı', tone: 'neutral' },
  cancelled: { t: 'İptal', tone: 'neutral' },
}
const DAY = 86_400_000
const dk = (ms: number) => epochToIstanbul(ms).date
const hm = (ms: number) => epochToIstanbul(ms).time
/** İstanbul gününün başı (UTC+3, yaz saati yok). */
const startOfDay = (ms: number) => istanbulToEpoch(dk(ms), '00:00') ?? ms
const weekday = (ms: number) => (new Date(ms + 3 * 3600_000).getUTCDay() + 6) % 7 // Pzt=0
const fmt = (ms: number, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', ...o }).format(new Date(ms))
const WD = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz']

export function CalendarView({ accountId }: { accountId?: string }) {
  const { byId, accounts } = useStudioData()
  const q = useStudioQuery<{ items: Item[] }>(`/api/admin/social/scheduled-shares${accountId ? `?accountId=${encodeURIComponent(accountId)}` : ''}`)
  // Görünüm, gün, platform ve durum ADRESTE durur: ekran değiştirip dönünce ya da yenileyince takvim aynı yerde açılır.
  const router = useRouter()
  const sp = useSearchParams()
  const pick = <T extends string>(key: string, ids: readonly T[], fallback: T): T => {
    const v = sp?.get(key) ?? ''
    return (ids as readonly string[]).includes(v) ? (v as T) : fallback
  }
  const patch = (p: Record<string, string>) => {
    const next = new URLSearchParams(sp?.toString() ?? '')
    for (const [k, v] of Object.entries(p)) if (v) next.set(k, v)
      else next.delete(k)
    const str = next.toString()
    router.replace(str ? `?${str}` : '?', { scroll: false })
  }
  // Telefonda ay görünümü: gün kutusunda yalnız nokta, seçilen günün planları altta
  const isPhone = useIsMobileAdminViewport() === true
  const defaultView: View = isPhone ? 'month' : 'week'
  const view = pick<View>('gorunum', ['day', 'week', 'month', 'list'], defaultView)
  const setView = (v: View) => patch({ gorunum: v === defaultView ? '' : v })
  const dayParam = sp?.get('gun') ?? ''
  const anchor = (/^\d{4}-\d{2}-\d{2}$/.test(dayParam) ? istanbulToEpoch(dayParam, '00:00') : null) ?? startOfDay(Date.now())
  const gun = (ms: number) => (dk(ms) === dk(Date.now()) ? '' : dk(ms))
  const setAnchor = (ms: number) => patch({ gun: gun(ms) })
  const openDay = (ms: number) => patch({ gun: gun(ms), gorunum: 'day' })
  const platform = pick<'' | Platform>('platform', PLATFORMS, '')
  const setPlatform = (v: '' | Platform) => patch({ platform: v })
  const [acc, setAcc] = useAccountParam()
  const status = pick<'' | 'queued' | 'done' | 'problem'>('durum', ['queued', 'done', 'problem'], '')
  const setStatus = (v: string) => patch({ durum: v })
  const [sel, setSel] = useState<Item | null>(null)

  const items = useMemo(
    () =>
      (q.data?.items ?? []).filter((i) => {
        if (platform && i.platform !== platform) return false
        if (acc && i.accountId !== acc) return false
        if (status === 'queued' && !(i.status === 'queued' || i.status === 'processing')) return false
        if (status === 'done' && i.status !== 'published') return false
        if (status === 'problem' && !(i.status === 'failed' || i.status === 'uncertain' || i.status === 'skipped')) return false
        return true
      }),
    [q.data, platform, acc, status],
  )
  const byDay = useMemo(() => {
    const m = new Map<string, Item[]>()
    for (const i of items) {
      if (!i.dueAt) continue
      const k = dk(i.dueAt)
      const l = m.get(k)
      if (l) l.push(i)
      else m.set(k, [i])
    }
    for (const l of m.values()) l.sort((a, b) => (a.dueAt ?? 0) - (b.dueAt ?? 0))
    return m
  }, [items])

  const range = useMemo(() => {
    if (view === 'day') return { from: anchor, days: 1 }
    if (view === 'week') return { from: anchor - weekday(anchor) * DAY, days: 7 }
    const [y, mo] = dk(anchor).split('-').map(Number)
    const first = istanbulToEpoch(`${y}-${String(mo).padStart(2, '0')}-01`, '00:00')!
    const from = first - weekday(first) * DAY
    return { from, days: 42, month: mo }
  }, [view, anchor])
  const step = (dir: 1 | -1) => {
    const a = anchor
    const next = () => {
      if (view === 'day' || view === 'list') return a + dir * DAY * (view === 'list' ? 7 : 1)
      if (view === 'week') return a + dir * 7 * DAY
      const [y, mo] = dk(a).split('-').map(Number)
      const d = new Date(Date.UTC(y, mo - 1 + dir, 1))
      return istanbulToEpoch(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`, '00:00') ?? a
    }
    setAnchor(next())
  }
  const title = view === 'day' ? fmt(anchor, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : view === 'week' ? `${fmt(range.from, { day: 'numeric', month: 'short' })} – ${fmt(range.from + 6 * DAY, { day: 'numeric', month: 'short', year: 'numeric' })}` : view === 'month' ? fmt(anchor, { month: 'long', year: 'numeric' }) : 'Bütün planlar'
  const today = dk(Date.now())
  const accountOptions = useMemo(() => accounts.filter((a) => (q.data?.items ?? []).some((i) => i.accountId === a.id)), [accounts, q.data])

  const chip = (i: Item, compact = false) => {
    const a = byId.get(i.accountId)
    const s = STATUS[i.status] ?? { t: i.status, tone: 'neutral' as const }
    return (
      <button key={i.id} type="button" onClick={() => setSel(i)} className={cn('flex w-full min-w-0 items-center gap-1.5 rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-1.5 py-1 text-left text-[11.5px] hover:border-[rgb(var(--color-brand)/0.5)]', (i.status === 'failed' || i.status === 'uncertain') && 'border-red-400/60', i.status === 'cancelled' && 'opacity-50 line-through', focus)} title={`${i.newsTitle} — ${s.t}`}>
        <PlatformBadge p={i.platform} className="h-4 w-4 shrink-0 ring-0" />
        <span className="shrink-0 font-semibold tabular-nums">{i.dueAt ? hm(i.dueAt) : '—'}</span>
        {!compact ? <span className="min-w-0 truncate">{i.newsTitle}</span> : null}
        {compact && a ? <span className={cn('min-w-0 truncate', muted)}>{a.username ?? a.displayName}</span> : null}
      </button>
    )
  }

  if (isPhone && view === 'month') {
    const dayItems = byDay.get(dk(anchor)) ?? []
    return (
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div className="mx-auto w-full max-w-2xl space-y-4 p-4">
        <div className="flex items-center gap-1">
          <h2 className="min-w-0 flex-1 text-[18px] font-semibold capitalize">{title}</h2>
          <button type="button" onClick={() => void q.reload()} className="flex h-11 w-11 items-center justify-center" aria-label="Yenile"><RefreshCw className={cn('h-5 w-5', q.loading && 'animate-spin')} /></button>
          <button type="button" onClick={() => step(-1)} className="flex h-11 w-11 items-center justify-center" aria-label="Önceki ay"><ChevronLeft className="h-5 w-5" /></button>
          <button type="button" onClick={() => step(1)} className="flex h-11 w-11 items-center justify-center" aria-label="Sonraki ay"><ChevronRight className="h-5 w-5" /></button>
        </div>
        <div className={cn(card, 'p-2')}>
          <div className="grid grid-cols-7 text-center text-[12px] text-[rgb(var(--color-muted))]">{['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pa'].map((w) => <span key={w} className="py-1">{w}</span>)}</div>
          <div className="grid grid-cols-7">
            {Array.from({ length: range.days }, (_, k) => {
              const ms = range.from + k * DAY + 3600_000
              const key = dk(ms)
              const n = (byDay.get(key) ?? []).length
              const on = key === dk(anchor)
              if (Number(key.slice(5, 7)) !== range.month) return <span key={key} />
              return (
                <button key={key} type="button" aria-pressed={on} aria-label={`${fmt(ms, { day: 'numeric', month: 'long' })}, ${n} plan`} onClick={() => setAnchor(startOfDay(ms))} className={cn('relative flex h-11 items-center justify-center rounded-[10px] text-[15px] tabular-nums', on ? 'bg-[rgb(var(--color-brand))] font-semibold text-white' : key === today && 'font-semibold text-[rgb(var(--text-link))]', focus)}>
                  {Number(key.slice(8))}
                  {n ? <span aria-hidden className={cn('absolute bottom-1 h-1.5 w-1.5 rounded-full', on ? 'bg-white' : 'bg-[rgb(var(--text-link))]')} /> : null}
                </button>
              )
            })}
          </div>
        </div>
        <section>
          <h3 className="mb-2 text-[17px] font-semibold">{fmt(anchor, { day: 'numeric', month: 'long' })} · Planlanan</h3>
          {q.error ? <ErrorBox error={q.error} status={q.status} onRetry={() => void q.reload()} /> : q.loading && !q.data ? <div className={card}><Skeleton rows={3} /></div> : dayItems.length ? <div className={cn(card, 'divide-y divide-[rgb(var(--color-border))]')}>{dayItems.map((i) => <PlanRow key={i.id} i={i} onOpen={() => setSel(i)} />)}</div> : <p className="text-[15px] text-[rgb(var(--color-muted))]">Bu gün için plan yok.</p>}
        </section>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setView('list')} className={cn(btnSecondary, 'h-12')}>Bütün planlar</button>
          <Link href="/admin/planlananlar" className={cn(btnSecondary, 'h-12')}>Web yayınları</Link>
        </div>
        <Link href={`${BASE}/olustur${accountId ? `?hesap=${encodeURIComponent(accountId)}` : ''}`} className={cn(btnPrimary, 'h-12 w-full')}>Yeni paylaşım planla</Link>
        {sel ? <PlanDrawer item={sel} onClose={() => setSel(null)} onChanged={() => (setSel(null), void q.reload())} /> : null}
      </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col px-3 py-4 sm:px-5">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={view} onChange={setView} label="Takvim görünümü" options={[{ id: 'day', label: 'Gün' }, { id: 'week', label: 'Hafta' }, { id: 'month', label: 'Ay' }, { id: 'list', label: 'Liste' }]} />
        {view !== 'list' ? (
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => step(-1)} className={cn(btnGhost, 'w-9 px-0')} aria-label="Önceki">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => setAnchor(startOfDay(Date.now()))} className={btnSecondary}>
              Bugün
            </button>
            <button type="button" onClick={() => step(1)} className={cn(btnGhost, 'w-9 px-0')} aria-label="Sonraki">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        ) : null}
        <h2 className="min-w-0 truncate text-[15px] font-bold capitalize">{title}</h2>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <select aria-label="Platform" value={platform} onChange={(e) => setPlatform(e.target.value as '' | Platform)} className={cn('h-9 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 text-[13px]', focus)}>
            <option value="">Tüm platformlar</option>
            {PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {PLATFORM[p].label}
              </option>
            ))}
          </select>
          {!accountId ? (
            <select aria-label="Hesap" value={acc} onChange={(e) => setAcc(e.target.value)} className={cn('h-9 max-w-[200px] rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 text-[13px]', focus)}>
              <option value="">Tüm hesaplar</option>
              {accountOptions.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.username ? `@${a.username}` : a.displayName}
                </option>
              ))}
            </select>
          ) : null}
          <select aria-label="Durum" value={status} onChange={(e) => setStatus(e.target.value)} className={cn('h-9 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 text-[13px]', focus)}>
            <option value="">Tüm durumlar</option>
            <option value="queued">Bekleyen</option>
            <option value="done">Paylaşılan</option>
            <option value="problem">Sorunlu</option>
          </select>
          <button type="button" onClick={() => void q.reload()} className={cn(btnGhost, 'w-9 px-0')} aria-label="Yenile">
            <RefreshCw className={cn('h-4 w-4', q.loading && 'animate-spin')} />
          </button>
          <Link href={`${BASE}/olustur${accountId ? `?hesap=${encodeURIComponent(accountId)}` : ''}`} className={btnPrimary}>
            <PenSquare className="h-4 w-4" aria-hidden /> Planla
          </Link>
        </div>
      </div>

      <div className="mt-3 min-h-0 flex-1">
        {q.loading && !q.data ? (
          <div className={card}><Skeleton rows={6} /></div>
        ) : q.error ? (
          <ErrorBox error={q.error} status={q.status} onRetry={() => void q.reload()} />
        ) : view === 'list' ? (
          items.length === 0 ? (
            <div className={card}><Empty icon={<CalendarDays />} title="Plan yok" text="Son 14 günün sonuçları ve bekleyen planlar burada görünür." /></div>
          ) : (
            <div className={cn(card, 'divide-y divide-[rgb(var(--color-border))]')}>
              {[...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([d, list]) => (
                <section key={d}>
                  <h3 className={cn('sticky top-0 bg-[rgb(var(--color-surface))] px-3 py-1.5 text-[12px] font-bold', d === today && 'text-[rgb(var(--color-brand))]')}>{fmt(list[0].dueAt!, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
                  {list.map((i) => (
                    <PlanRow key={i.id} i={i} onOpen={() => setSel(i)} />
                  ))}
                </section>
              ))}
            </div>
          )
        ) : view === 'day' ? (
          <div className={card}>
            {(byDay.get(dk(anchor)) ?? []).length === 0 ? (
              <Empty icon={<CalendarDays />} title="Bu gün için plan yok" />
            ) : (
              <div className="divide-y divide-[rgb(var(--color-border))]">
                {(byDay.get(dk(anchor)) ?? []).map((i) => (
                  <PlanRow key={i.id} i={i} onOpen={() => setSel(i)} />
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className={cn(card, 'overflow-hidden')}>
            <div className="grid grid-cols-7 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface)/0.6)]">
              {WD.map((w, k) => (
                <div key={w} className={cn('px-2 py-1.5 text-[11.5px] font-bold uppercase', muted)}>
                  {view === 'week' ? `${w} ${fmt(range.from + k * DAY, { day: 'numeric' })}` : w}
                </div>
              ))}
            </div>
            <div className={cn('grid grid-cols-7', view === 'month' ? 'auto-rows-[minmax(96px,1fr)]' : 'min-h-[420px]')}>
              {Array.from({ length: range.days }, (_, k) => {
                const ms = range.from + k * DAY + 3600_000 // gün içi güvenli nokta
                const key = dk(ms)
                const list = byDay.get(key) ?? []
                const out = view === 'month' && Number(key.slice(5, 7)) !== range.month
                return (
                  <div key={key} className={cn('min-w-0 border-b border-r border-[rgb(var(--color-border)/0.7)] p-1', out && 'bg-[rgb(var(--color-surface)/0.4)]', key === today && 'bg-[rgb(var(--color-brand)/0.05)]')}>
                    {view === 'month' ? (
                      <button type="button" onClick={() => openDay(startOfDay(ms))} className={cn('mb-1 rounded px-1 text-[12px] font-semibold hover:underline', key === today && 'bg-[rgb(var(--color-brand))] text-white', out && muted)}>
                        {Number(key.slice(8))}
                      </button>
                    ) : null}
                    <div className="space-y-1">
                      {(view === 'month' ? list.slice(0, 3) : list).map((i) => chip(i, view === 'month'))}
                      {view === 'month' && list.length > 3 ? (
                        <button type="button" onClick={() => openDay(startOfDay(ms))} className={cn('px-1 text-[11px] font-semibold hover:underline', muted)}>
                          +{list.length - 3} daha
                        </button>
                      ) : null}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
      {sel ? <PlanDrawer item={sel} onClose={() => setSel(null)} onChanged={() => (setSel(null), void q.reload())} /> : null}
    </div>
  )
}

function PlanRow({ i, onOpen }: { i: Item; onOpen: () => void }) {
  const { byId } = useStudioData()
  const a = byId.get(i.accountId)
  const s = STATUS[i.status] ?? { t: i.status, tone: 'neutral' as const }
  return (
    <button type="button" onClick={onOpen} className={cn('flex w-full min-w-0 items-center gap-3 px-3 py-2.5 text-left hover:bg-[rgb(var(--color-surface))]', focus)}>
      <span className="w-12 shrink-0 text-[13px] font-bold tabular-nums">{i.dueAt ? hm(i.dueAt) : '—'}</span>
      {a ? <AccountAvatar account={a} size={30} /> : <PlatformBadge p={i.platform} />}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-semibold">{i.newsTitle}</span>
        <span className={cn('block truncate text-[12px]', muted)}>
          {i.accountName} · {MODE_LABEL[i.mode] ?? i.mode}
        </span>
      </span>
      <Pill tone={s.tone}>{s.t}</Pill>
    </button>
  )
}

function PlanDrawer({ item, onClose, onChanged }: { item: Item; onClose: () => void; onChanged: () => void }) {
  const editable = item.status === 'queued'
  // Eski «Planlı Paylaşımlar» ekranıyla aynı kural: başarısız / iptal edilmiş / atlanmış plan yeni bir saate
  // yeniden kurulabilir (aynı PATCH). «Sonucu belirsiz» plan ASLA yeniden kurulmaz — platformda yayımlanmış olabilir.
  const replannable = item.status === 'failed' || item.status === 'cancelled' || item.status === 'skipped'
  const init = editable && item.dueAt ? epochToIstanbul(item.dueAt) : replannable ? epochToIstanbul(Date.now() + 3600_000) : { date: '', time: '' }
  const [date, setDate] = useState(init.date)
  const [time, setTime] = useState(init.time)
  const [busy, setBusy] = useState(false)
  const [askCancel, setAskCancel] = useState(false)
  const at = istanbulToEpoch(date, time)
  const problem = at === null ? 'Tarih ve saat seçin' : scheduleProblem(at, Date.now())
  const save = async (body: Record<string, unknown>, ok: string) => {
    setBusy(true)
    const r = await studioCall('/api/admin/social/scheduled-shares', { method: 'PATCH', body: JSON.stringify({ id: item.id, ...body }) })
    setBusy(false)
    if (!r.ok) return toast.error(r.error)
    toast.success(ok)
    onChanged()
  }
  const s = STATUS[item.status] ?? { t: item.status, tone: 'neutral' as const }
  return (
    <div className="fixed inset-0 z-[70] flex justify-end" role="dialog" aria-modal="true" aria-label="Plan ayrıntısı">
      <div className="absolute inset-0 bg-[rgb(9_16_28/0.5)]" onClick={onClose} aria-hidden />
      <div className="relative flex h-full w-full max-w-[440px] flex-col bg-[rgb(var(--color-card))] shadow-2xl">
        <div className="flex h-14 items-center gap-2 border-b border-[rgb(var(--color-border))] px-4">
          <p className="flex-1 text-[14px] font-bold">Planlı paylaşım</p>
          <button type="button" onClick={onClose} className={cn(btnGhost, 'w-9 px-0')} aria-label="Kapat">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-4 overflow-y-auto p-4 text-[13px]">
          <p className="text-[15px] font-bold leading-5">{item.newsTitle}</p>
          <dl className="grid grid-cols-[110px_1fr] gap-y-2">
            <dt className={muted}>Hesap</dt>
            <dd className="font-semibold">{item.accountName}</dd>
            <dt className={muted}>Platform</dt>
            <dd>{PLATFORM[item.platform]?.label ?? item.platform}</dd>
            <dt className={muted}>Biçim</dt>
            <dd>{MODE_LABEL[item.mode] ?? item.mode}</dd>
            <dt className={muted}>Zaman</dt>
            <dd>{item.dueAt ? fmt(item.dueAt, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '—'}</dd>
            <dt className={muted}>Durum</dt>
            <dd><Pill tone={s.tone}>{s.t}</Pill></dd>
          </dl>
          {item.error ? <p className="rounded-lg bg-red-500/10 px-3 py-2 text-red-800 dark:text-red-200">{item.error}</p> : null}
          {item.status === 'uncertain' ? <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-amber-900 dark:text-amber-200">Sonuç belirsiz: platformda kontrol edin. Sistem kendiliğinden yeniden göndermez.</p> : null}
          {editable || replannable ? (
            <div className="space-y-2 rounded-lg border border-[rgb(var(--color-border))] p-3" data-plan-reschedule={editable ? 'edit' : 'replan'}>
              <p className="flex items-center gap-1.5 font-semibold"><Clock className="h-4 w-4" aria-hidden /> {editable ? 'Saati değiştir' : 'Yeniden planla'}</p>
              {replannable ? <p className={cn('text-[12px]', muted)}>Plan seçtiğiniz saatte yeniden sıraya alınır. Şimdi hiçbir şey gönderilmez.</p> : null}
              <div className="flex gap-2">
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Tarih" className={cn('h-9 flex-1 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-2', focus)} />
                <input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Saat" className={cn('h-9 w-28 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-2', focus)} />
              </div>
              {problem ? <p className="text-[12px] text-amber-700 dark:text-amber-300">{problem}</p> : null}
              <button type="button" disabled={busy || !!problem || (editable && at === item.dueAt)} onClick={() => void save({ dueAt: at }, editable ? 'Saat değiştirildi.' : 'Plan yeniden sıraya alındı.')} className={btnPrimary}>
                {editable ? 'Kaydet' : 'Yeniden planla'}
              </button>
            </div>
          ) : null}
          {editable ? (
            askCancel ? (
              <div className="flex flex-wrap items-center gap-2 rounded-lg bg-red-500/10 p-3">
                <span className="flex-1 font-semibold text-red-800 dark:text-red-200">Bu plan iptal edilsin mi?</span>
                <button type="button" disabled={busy} onClick={() => void save({ cancel: true }, 'Plan iptal edildi.')} className={cn(btnPrimary, 'bg-red-600')}>
                  Evet, iptal et
                </button>
                <button type="button" onClick={() => setAskCancel(false)} className={btnSecondary}>
                  Vazgeç
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setAskCancel(true)} className={cn(btnSecondary, 'text-red-700 dark:text-red-300')}>
                Planı iptal et
              </button>
            )
          ) : null}
        </div>
      </div>
    </div>
  )
}
