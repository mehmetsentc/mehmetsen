'use client'

/**
 * Paylaşım merkezi (telefon): bugünün sonuçları, planlananlar, geçmiş ve ilgi isteyen gönderimler.
 * Kayıtlar masaüstüyle aynı defterden okunur; okunamayan sayı 0 değil «—» olur.
 */
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { CalendarDays, ChevronRight, Newspaper, Play, Send, Users } from 'lucide-react'
import { MobileSocialShareSheet } from './MobileSocialShareSheet'
import { UncertainPublishPanel } from '@/components/admin/social/UncertainPublishPanel'
import type { SocialAccountRow } from '@/components/social/socialClient'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { adminNavTree } from '@/lib/admin/adminNav'
import { adminNavFlags } from '@/components/admin/shell/navFlags'
import { formatWord, platformWord } from '@/lib/social/shareStatus'
import { cn } from '@/lib/utils'
import { MTabs } from './MTabs'
import { M_CARD, M_SECONDARY, MRow, MSection } from './mobileUi'
import { NO_FILTER, STATE_TEXT, countStates, coversToday, filterRecords, groupShares, recordState, todayOnly, type HistoryFilter, type LedgerRecord, type RecordState, type ShareGroup } from './shareCenter'

type SavedReel = { newsId: string; headline: string; url: string; coverUrl: string | null; updatedAt: string | null }

/**
 * Son reels videoları — Instagram'daki gibi büyük dikey kapaklar. Kapağa dokunmak paylaşım penceresini
 * (hesap seçimi → onay) açar; ▶ videoyu izletir. Paylaşımı her zaman kullanıcı onaylar.
 */
function RecentReels({ onShare }: { onShare: (r: SavedReel) => void }) {
  const [items, setItems] = useState<SavedReel[] | null>(null)
  useEffect(() => {
    let alive = true
    void reelsCall<{ items: SavedReel[] }>('GET', '/api/admin/social/reels/library?limit=9').then((r) => {
      if (alive) setItems(r.ok ? r.data.items : [])
    })
    return () => {
      alive = false
    }
  }, [])
  if (!items || items.length === 0) return null
  return (
    <section>
      <div className="mb-2 flex items-center justify-between px-0.5">
        <h2 className="text-[17px] font-semibold text-[rgb(var(--color-text))]">Son reels videoları</h2>
        <Link href="/admin/media-studio/reels" className="inline-flex min-h-11 items-center text-[14px] font-medium text-[rgb(var(--text-link))]">
          Stüdyo
        </Link>
      </div>
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 md:grid-cols-5">
        {items.map((it) => (
          <div key={it.newsId} className="relative min-w-0">
            <button type="button" onClick={() => onShare(it)} className="block w-full text-left active:scale-[0.98]" aria-label={`${it.headline} — paylaş`}>
              <span className="relative block aspect-[9/16] overflow-hidden rounded-xl bg-[rgb(var(--color-surface))]">
                {it.coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={it.coverUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                ) : null}
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-1.5 pt-8">
                  <span className="line-clamp-2 text-[12px] font-semibold leading-snug text-white">{it.headline}</span>
                </span>
                <span className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-[rgb(var(--color-brand))] text-white shadow">
                  <Send className="h-3.5 w-3.5" />
                </span>
              </span>
            </button>
            <a href={it.url} target="_blank" rel="noreferrer" aria-label="Videoyu izle" className="absolute left-0 top-0 flex h-11 w-11 items-center justify-center text-white [&>svg]:h-7 [&>svg]:w-7 [&>svg]:rounded-full [&>svg]:bg-black/55 [&>svg]:p-1.5">
              <Play className="h-3.5 w-3.5" />
            </a>
          </div>
        ))}
      </div>
    </section>
  )
}

type Tab = 'bugun' | 'planlanan' | 'gecmis' | 'uyarilar'
type Plan = { id: string; newsId: string; newsTitle: string; mode: string; accountName: string; dueAt: number | null; status: string }
type Data = { records: LedgerRecord[]; accounts: Map<string, string>; completeSince: number | null }
const isTab = (v: string | null): v is Tab => v === 'bugun' || v === 'planlanan' || v === 'gecmis' || v === 'uyarilar'
const clock = (ms: number) => new Date(ms).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const TONE: Record<RecordState, string> = { yayimlandi: 'text-emerald-700 dark:text-[#39B98A]', suruyor: 'text-[rgb(var(--text-link))]', basarisiz: 'text-red-700 dark:text-red-300', belirsiz: 'text-amber-700 dark:text-[#EDB64F]' }

/** Aynı haberin aynı biçimdeki gönderimleri tek kart; dokununca hesap hesap sonuç. */
function ShareGroupCard({ g, accounts, now }: { g: ShareGroup; accounts: Map<string, string>; now: number }) {
  return (
    <details className={cn(M_CARD, 'group')}>
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-3 py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[15px] font-medium leading-snug">{g.title ?? 'Başlığı okunamayan haber'}</span>
          <span className="mt-0.5 block text-[13px] text-[rgb(var(--color-muted))]">
            {formatWord(g.format)} · {g.ok}/{g.rows.length} hesap · <span className={TONE[g.state]}>{STATE_TEXT[g.state]}</span>
          </span>
        </span>
        <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-[rgb(var(--color-muted))] transition group-open:rotate-90" />
      </summary>
      <ul className="divide-y divide-[rgb(var(--color-border))] border-t border-[rgb(var(--color-border))] px-3">
        {g.rows.map((r) => {
          const st = recordState(r, now)
          return (
            <li key={r.accountId} className="py-2.5 text-[14px]">
              <p className="break-words">{platformWord(r.platform)} · {accounts.get(r.accountId) ?? r.accountId}</p>
              <p className="text-[13px] text-[rgb(var(--color-muted))]"><span className={TONE[st]}>{STATE_TEXT[st]}</span> · {clock(r.updatedAt)}</p>
              {st === 'basarisiz' && r.errorText ? <p className="break-words text-[13px]">{r.errorText}</p> : null}
            </li>
          )
        })}
      </ul>
      {g.newsId ? <Link href={`/admin/news/${encodeURIComponent(g.newsId)}/paylas`} className="flex min-h-12 items-center border-t border-[rgb(var(--color-border))] px-3 text-[14px] font-medium text-[rgb(var(--text-link))]">Haberin paylaşımlarını aç</Link> : null}
    </details>
  )
}

function Pick({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: Array<[string, string]> }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="h-12 w-full min-w-0 rounded-[10px] border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 text-[16px]">
      <option value="">{label}</option>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  )
}

export function MobileShares() {
  const { can, isSuperAdmin } = useCmsAuth()
  // merkez hesap yöneticisi (uçlarla aynı kural: system:settings)
  const manager = can('system:settings')
  const router = useRouter()
  const params = useSearchParams()
  const wanted = params.get('sekme')
  const only = params.get('account') ?? ''
  const tab: Tab = isTab(wanted) ? wanted : only ? 'gecmis' : 'bugun'
  const [share, setShare] = useState<SavedReel | null>(null)
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [plans, setPlans] = useState<Plan[] | null>(null)
  const [plansFailed, setPlansFailed] = useState(false)
  const [uncertain, setUncertain] = useState<number | null>(null)
  const [filter, setFilter] = useState<HistoryFilter>({ ...NO_FILTER, account: only })
  const [busy, setBusy] = useState(false)
  const go = useCallback((t: Tab) => router.replace(`/admin/social/shares?sekme=${t}`, { scroll: false }), [router])

  // Bugün ekranındaki «Sonuç belirsiz» sayısı eski adresle (#belirsiz) gelir
  useEffect(() => {
    if (window.location.hash === '#belirsiz') go('uyarilar')
  }, [go])

  const load = useCallback(async () => {
    setBusy(true)
    const [h, a, p, u] = await Promise.all([
      reelsCall<{ records: LedgerRecord[]; completeSince?: number | null }>('GET', '/api/social/history?titles=1'),
      reelsCall<{ accounts: SocialAccountRow[] }>('GET', '/api/social/accounts'),
      reelsCall<{ items: Plan[] }>('GET', '/api/admin/social/scheduled-shares'),
      manager ? reelsCall<{ total: number }>('GET', '/api/admin/social/publish-records') : null,
    ])
    setBusy(false)
    setError(h.ok ? null : h.error)
    if (h.ok) setData({ completeSince: h.data.completeSince ?? null, records: h.data.records ?? [], accounts: new Map(a.ok ? a.data.accounts.map((x) => [x.id, x.username ? `${x.displayName} (@${x.username})` : x.displayName]) : []) })
    setPlansFailed(!p.ok)
    if (p.ok) setPlans((p.data.items ?? []).filter((i) => i.status === 'queued' || i.status === 'processing'))
    if (u?.ok) setUncertain(u.data.total)
  }, [manager])
  useEffect(() => {
    void load()
  }, [load])

  const now = Date.now()
  const records = data?.records ?? null
  const today = records ? todayOnly(records, now) : null
  const counts = today ? countStates(today, now) : null
  const full = coversToday(data?.completeSince, now)
  const unsure = manager ? uncertain : records ? countStates(records, now).belirsiz : null
  const failed = records ? groupShares(records.filter((r) => recordState(r, now) === 'basarisiz'), now) : []
  const history = records ? groupShares(filterRecords(records, filter, now), now) : []
  const accountsHref = adminNavTree(adminNavFlags(), { can, isSuperAdmin }).find((e) => e.workspace.id === 'sosyal')?.tabs.find((t) => /hesap/i.test(t.label))?.href ?? '/admin/social'
  const uniq = (f: (r: LedgerRecord) => string) => [...new Set((records ?? []).map(f))]
  const problem = error ? (
    <div role="alert" className={cn(M_CARD, 'p-4 text-[15px]')}>
      <p>Paylaşım kayıtları okunamadı: {error}</p>
      <button type="button" onClick={() => void load()} className={cn(M_SECONDARY, 'mt-3')}>Yeniden dene</button>
    </div>
  ) : !data ? <p role="status" className="py-8 text-center text-[15px] text-[rgb(var(--color-muted))]">Paylaşımlar yükleniyor</p> : null
  const list = (groups: ShareGroup[], empty: string) => (groups.length ? <div className="space-y-2">{groups.map((g) => <ShareGroupCard key={g.key} g={g} accounts={data!.accounts} now={now} />)}</div> : <p className="text-[15px] text-[rgb(var(--color-muted))]">{empty}</p>)

  return (
    <div className="mobile-touch mx-auto w-full max-w-2xl space-y-5 p-4">
      <MTabs label="Paylaşım merkezi" value={tab} onChange={go} tabs={[{ id: 'bugun', label: 'Bugün' }, { id: 'planlanan', label: 'Planlanan', count: plans?.length }, { id: 'gecmis', label: 'Geçmiş' }, { id: 'uyarilar', label: 'Uyarılar', count: unsure }]} />

      {tab === 'bugun' ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            {([['yayimlandi', counts?.yayimlandi, 'gecmis'], ['suruyor', counts?.suruyor, 'gecmis'], ['basarisiz', counts?.basarisiz, 'uyarilar'], ['belirsiz', unsure, 'uyarilar']] as const).map(([k, n, to]) => (
              <button key={k} type="button" onClick={() => go(to)} className={cn(M_CARD, 'min-h-20 p-3 text-left')}>
                <span className={cn('block text-[24px] font-semibold tabular-nums', n ? TONE[k] : '')}>{n == null || (!n && !full && k !== 'belirsiz') ? '—' : full || k === 'belirsiz' ? n : `${n}+`}</span>
                <span className="text-[14px] text-[rgb(var(--color-muted))]">{STATE_TEXT[k]}{k === 'belirsiz' ? ' (toplam)' : ''}</span>
              </button>
            ))}
          </div>
          <div className="space-y-2">
            <MRow href="/admin/sosyal/takvim" icon={CalendarDays} title={plans ? `Planlanan ${plans.length} paylaşım` : 'Planlanan paylaşımlar'} desc="Takvimi aç" />
            <MRow href="/admin/news?filter=published" icon={Newspaper} title="Haber paylaş" desc="Haberi seç, sonra Post, Reels veya Hikâye" />
            <MRow href={accountsHref} icon={Users} title="Hesaplar" desc="Bağlantı, izin ve kapsam" />
          </div>
          <MSection title="Bugünkü paylaşımlar">{problem ?? list(groupShares(today!, now), full ? 'Bugün paylaşım yapılmadı.' : 'Okunan kayıtlarda bugüne ait paylaşım yok.')}{data && !full ? <p className="mt-2 text-[13px] text-[rgb(var(--color-muted))]">Kayıtların tamamı okunamadı; sayılar eksik olabilir.</p> : null}</MSection>
          {manager ? <RecentReels onShare={setShare} /> : null}
        </>
      ) : null}

      {tab === 'planlanan' ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Link href="/admin/sosyal/takvim" className={M_SECONDARY}>Takvimi aç</Link>
            <Link href="/admin/planlananlar" className={M_SECONDARY}>Saati değiştir</Link>
          </div>
          {plansFailed ? <p role="alert" className="text-[15px]">Planlar okunamadı.</p> : !plans ? <p role="status" className="text-[15px] text-[rgb(var(--color-muted))]">Planlar yükleniyor</p> : plans.length ? (
            <ul className="space-y-2">
              {plans.map((p) => (
                <li key={p.id} className={cn(M_CARD, 'p-3')}>
                  <p className="line-clamp-2 text-[15px] font-medium">{p.newsTitle}</p>
                  <p className="mt-0.5 text-[13px] text-[rgb(var(--color-muted))]">{formatWord(p.mode)} · {p.accountName}</p>
                  <p className="text-[14px]">{p.status === 'processing' ? 'Gönderiliyor' : p.dueAt ? clock(p.dueAt) : 'Saati okunamadı'}</p>
                </li>
              ))}
            </ul>
          ) : <p className="text-[15px] text-[rgb(var(--color-muted))]">Sırada paylaşım yok.</p>}
        </>
      ) : null}

      {tab === 'gecmis' ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Pick label="Bütün platformlar" value={filter.platform} onChange={(platform) => setFilter({ ...filter, platform })} options={uniq((r) => r.platform).map((v) => [v, platformWord(v)])} />
            <Pick label="Bütün biçimler" value={filter.format} onChange={(format) => setFilter({ ...filter, format })} options={uniq((r) => r.format).map((v) => [v, formatWord(v)])} />
            <Pick label="Bütün hesaplar" value={filter.account} onChange={(account) => setFilter({ ...filter, account })} options={[...new Set([...uniq((r) => r.accountId), ...(filter.account ? [filter.account] : [])])].map((v) => [v, data?.accounts.get(v) ?? v])} />
            <Pick label="Bütün sonuçlar" value={filter.state} onChange={(state) => setFilter({ ...filter, state })} options={Object.entries(STATE_TEXT)} />
          </div>
          {problem ?? list(history, records?.length ? 'Bu seçimle eşleşen paylaşım yok.' : 'Henüz paylaşım kaydı yok.')}
          {data ? <p className="text-[13px] text-[rgb(var(--color-muted))]">En son 100 kayıt gösterilir. <button type="button" disabled={busy} onClick={() => void load()} className="min-h-11 font-medium text-[rgb(var(--text-link))]">Yenile</button></p> : null}
        </>
      ) : null}

      {tab === 'uyarilar' ? (
        <>
          {manager ? <MSection title="Sonucu belirsiz"><UncertainPublishPanel /></MSection> : null}
          <MSection title="Başarısız">{problem ?? list(failed, 'Başarısız paylaşım yok.')}</MSection>
        </>
      ) : null}
      <MobileSocialShareSheet open={!!share} mode="reel" postId={share?.newsId ?? ''} newsTitle={share?.headline} isAlreadyPublished onClose={() => setShare(null)} />
    </div>
  )
}
