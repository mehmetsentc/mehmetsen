'use client'

/**
 * GÖREV MERKEZİ — verilen her işin (haber videosu, paylaşım, AI yazım, stüdyolar, AI Stüdyo GPU işleri)
 * adım adım ilerleyişi. Sıkı liste: her iş tek satır (tür ikonu, başlık, durum, süre, mini adım
 * noktaları + o anki adım, «Videoyu aç» / «Stüdyoya git»); adım ayrıntısı satıra tıklayınca açılır.
 * Süren işler en üstte. Tür / kategori / hesap filtresi ve gruplama adres satırında + localStorage'da.
 * Açılan satır adreste `?is=<iş kimliği>` ile durur; bu adresle gelince o satır açık gelir.
 * Süren iş varken 3 sn'de bir, yoksa 20 sn'de bir yenilenir; sekme gizliyken sormaz.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, ArrowUpRight, Check, CheckCheck, ChevronDown, Clapperboard, Cpu, Loader2, Minus, PenLine, Play, RefreshCw, Send, SlidersHorizontal, X, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { StudioLoadError } from '@/components/media-studio/shell/StudioStates'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { ProductionCenterV2 } from '@/components/media-studio/views/ProductionCenterV2'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { overallProgress, type JobStep } from '@/lib/jobs/jobSteps'
import type { GorevTask } from '@/lib/jobs/gorevTypes'
import {
  DEFAULT_FILTER,
  accountLabel,
  applyFacetFilters,
  applyFilter,
  currentStepLabel,
  facetsOf,
  filterToQuery,
  groupTasks,
  isDefaultFilter,
  parseFilter,
  statusCounts,
  taskKind,
  type GorevFilterState,
  type GorevGroupBy,
  type GorevStatusFilter,
} from '@/lib/jobs/gorevFilter'
import { gorevAccountHref, gorevNewsHref } from '@/lib/jobs/gorevLinks'

const STORE_KEY = 'nahaber.gorevMerkezi.filtre'
/** Adreste açık satır: `?is=<iş kimliği>` (süzgeç parametrelerinin yanında durur). */
const OPEN_KEY = 'is'

/** Süzgeç + açık satır adres satırına yazılır (sayfa yeniden yüklenmez). */
function writeUrl(filterQuery: string, openId: string | null) {
  const p = new URLSearchParams(filterQuery)
  if (openId) p.set(OPEN_KEY, openId)
  // Stüdyodaki «Üretimler» sekmesi: ekranı seçen parametre korunur
  const sekme = new URLSearchParams(window.location.search).get('sekme')
  if (sekme) p.set('sekme', sekme)
  const q = p.toString()
  window.history.replaceState(window.history.state, '', `${window.location.pathname}${q ? `?${q}` : ''}${window.location.hash}`)
}

const STATUS_TABS: Array<{ id: GorevStatusFilter; label: string; dot: string }> = [
  { id: 'tumu', label: 'Tümü', dot: 'bg-slate-400' },
  { id: 'suren', label: 'Süren', dot: 'bg-[rgb(var(--color-brand))]' },
  { id: 'biten', label: 'Biten (24 sa)', dot: 'bg-emerald-500' },
  { id: 'hata', label: 'Hatalı', dot: 'bg-red-500' },
]
const GROUPS: Array<{ id: GorevGroupBy; label: string }> = [
  { id: 'yok', label: 'Gruplama yok' },
  { id: 'tur', label: 'Türe göre' },
  { id: 'kategori', label: 'Kategoriye göre' },
  { id: 'hesap', label: 'Hesaba göre' },
  { id: 'haber', label: 'Habere / projeye göre' },
]

const mmss = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}`
}
const clock = (t: number) => new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })

const CSS = `
@keyframes gmPulse { 0% { box-shadow: 0 0 0 0 rgba(255,77,61,.55) } 70% { box-shadow: 0 0 0 6px rgba(255,77,61,0) } 100% { box-shadow: 0 0 0 0 rgba(255,77,61,0) } }
@keyframes gmStripes { from { background-position: 0 0 } to { background-position: 16px 0 } }
@keyframes gmIn { from { opacity: 0 } to { opacity: 1 } }
.gm-run { animation: gmPulse 1.6s ease-out infinite }
.gm-bar-run { background-image: linear-gradient(135deg, rgba(255,255,255,.3) 25%, transparent 25%, transparent 50%, rgba(255,255,255,.3) 50%, rgba(255,255,255,.3) 75%, transparent 75%); background-size: 16px 16px; animation: gmStripes .8s linear infinite }
.gm-in { animation: gmIn .25s ease-out both }
@media (prefers-reduced-motion: reduce) { .gm-run, .gm-bar-run, .gm-in { animation: none } }
`

function kindIcon(t: GorevTask): LucideIcon {
  if (t.source === 'gpu') return Cpu
  if (t.label === 'Paylaşım') return Send
  if (t.label === 'AI haber yazımı') return PenLine
  if (t.label === 'Toplu onay') return CheckCheck
  return Clapperboard
}

/** Satırdaki küçük adım noktaları. */
function MiniDots({ steps }: { steps: JobStep[] }) {
  return (
    <span className="flex items-center gap-1" aria-hidden>
      {steps.map((s) => (
        <span
          key={s.id}
          title={s.label}
          className={cn(
            'h-1.5 w-1.5 shrink-0 rounded-full',
            s.state === 'done' && 'bg-emerald-500',
            s.state === 'run' && 'gm-run h-2 w-2 bg-[rgb(var(--color-brand))]',
            s.state === 'fail' && 'h-2 w-2 bg-red-500',
            s.state === 'skip' && 'bg-[rgb(var(--color-border))] opacity-60',
            s.state === 'wait' && 'border border-[rgb(var(--color-border))]',
          )}
        />
      ))}
    </span>
  )
}

/** Açılan ayrıntıdaki adım çizelgesi (eski kart görünümünün küçültülmüş hâli). */
function Timeline({ steps }: { steps: JobStep[] }) {
  return (
    <ol className="flex w-full items-start overflow-x-auto pb-1">
      {steps.map((s, i) => {
        const next = steps[i + 1]
        const lineDone = s.state === 'done' || s.state === 'skip'
        const dot = 'relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-[9px] font-bold'
        return (
          <li key={s.id} className="flex min-w-[84px] flex-1 flex-col items-center text-center">
            <div className="relative flex w-full items-center justify-center">
              {s.state === 'done' ? (
                <span className={cn(dot, 'border-emerald-500 bg-emerald-500 text-white')}><Check className="h-3 w-3" /></span>
              ) : s.state === 'fail' ? (
                <span className={cn(dot, 'border-red-500 bg-red-500 text-white')}><X className="h-3 w-3" /></span>
              ) : s.state === 'run' ? (
                <span className={cn(dot, 'gm-run border-[rgb(var(--color-brand))] bg-[rgb(var(--color-surface))] text-[rgb(var(--color-brand))]')}>
                  {s.pct != null && s.pct > 0 ? Math.round(s.pct * 100) : <Loader2 className="h-3 w-3 animate-spin" />}
                </span>
              ) : s.state === 'skip' ? (
                <span className={cn(dot, 'border-dashed border-[rgb(var(--color-border))] text-[rgb(var(--color-muted))] opacity-60')}><Minus className="h-3 w-3" /></span>
              ) : (
                <span className={cn(dot, 'border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))]')} />
              )}
              {next && <span className={cn('absolute left-1/2 top-1/2 h-0.5 w-full -translate-y-1/2', lineDone ? 'bg-emerald-500/60' : 'bg-[rgb(var(--color-border))]')} />}
            </div>
            <span className={cn('mt-1 px-1 text-[10.5px] font-semibold leading-tight', s.state === 'run' ? 'text-[rgb(var(--color-brand))]' : s.state === 'fail' ? 'text-red-500' : s.state === 'wait' || s.state === 'skip' ? 'text-[rgb(var(--color-muted))]' : '')}>
              {s.label}
            </span>
            {s.note && <span className="mt-0.5 line-clamp-2 px-1 text-[10px] leading-snug text-[rgb(var(--color-muted))]">{s.note}</span>}
            {s.startedAt && s.finishedAt && s.finishedAt > s.startedAt && (
              <span className="text-[9.5px] text-[rgb(var(--color-muted))]">{mmss(s.finishedAt - s.startedAt)}</span>
            )}
          </li>
        )
      })}
    </ol>
  )
}

function Chip({ children, tone = 'muted' }: { children: React.ReactNode; tone?: 'muted' | 'blue' | 'red' }) {
  return (
    <span
      className={cn(
        'inline-flex max-w-[180px] shrink-0 items-center truncate rounded px-1.5 py-px text-[10px] font-semibold',
        tone === 'muted' && 'bg-[rgb(var(--color-border))]/50 text-[rgb(var(--color-muted))]',
        tone === 'blue' && 'bg-sky-500/10 text-sky-700 dark:text-sky-300',
        tone === 'red' && 'bg-red-500/10 text-red-600',
      )}
    >
      {children}
    </span>
  )
}

function TaskRow({ t, now, open, onToggle }: { t: GorevTask; now: number; open: boolean; onToggle: () => void }) {
  const running = t.status === 'running'
  const failed = t.status === 'failed'
  const pct = t.status === 'done' ? 1 : overallProgress(t.steps)
  const director = t.steps.steps.find((s) => s.id === 'yonetmen' && s.note)
  const Icon = kindIcon(t)
  const stepName = currentStepLabel(t)
  // yalnız gerçek haber / hesap kimliğinde bağlantı (liste, hikâye, kart anahtarlarında yok)
  const newsHref = gorevNewsHref(t.newsId)
  const accountHref = gorevAccountHref(t.account?.id)

  return (
    <li id={`gorev-${t.id}`} className={cn('gm-in border-b border-[rgb(var(--color-border))] last:border-b-0', running && 'bg-[rgb(var(--color-brand))]/[0.04]')}>
      <div
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onClick={onToggle}
        onKeyDown={(e) => {
          // satırın içindeki bağlantıda Enter bağlantıyı açar, satırı değil
          if (e.target !== e.currentTarget) return
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onToggle()
          }
        }}
        className={cn(
          'grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 border-l-[3px] px-3 py-2 hover:bg-[rgb(var(--color-border))]/25 md:grid-cols-[auto_minmax(0,1fr)_170px_auto_auto]',
          running ? 'border-l-[rgb(var(--color-brand))]' : failed ? 'border-l-red-500' : 'border-l-transparent',
        )}
      >
        {/* tür ikonu */}
        <span
          className={cn(
            'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
            running ? 'bg-[rgb(var(--color-brand))]/15 text-[rgb(var(--color-brand))]' : failed ? 'bg-red-500/10 text-red-500' : 'bg-[rgb(var(--color-border))]/50 text-[rgb(var(--color-muted))]',
          )}
          title={taskKind(t)}
        >
          <Icon className="h-3.5 w-3.5" />
        </span>

        {/* başlık + etiketler */}
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className={cn('shrink-0 text-[12px] font-bold', !running && !failed && 'text-[rgb(var(--color-muted))]')}>{t.label}</span>
            {running && <span className="shrink-0 rounded-full bg-[rgb(var(--color-brand))] px-1.5 py-px text-[9.5px] font-bold text-white">Sürüyor</span>}
            {failed && <span className="shrink-0 rounded-full bg-red-500 px-1.5 py-px text-[9.5px] font-bold text-white">Hata</span>}
            {!running && !failed && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-label="Tamamlandı" />}
            <span className={cn('min-w-0 truncate text-[12.5px]', running ? 'font-semibold' : 'text-[rgb(var(--color-text))]/80')}>{t.title ?? '—'}</span>
          </div>
          <div className="mt-0.5 flex min-w-0 items-center gap-1 overflow-hidden">
            {t.category && <Chip>{t.category}</Chip>}
            {t.account &&
              (accountHref ? (
                <Link href={accountHref} onClick={(e) => e.stopPropagation()} title="Hesabı aç" className="inline-flex shrink-0 hover:opacity-80">
                  <Chip tone="blue">{accountLabel(t.account)}</Chip>
                </Link>
              ) : (
                <Chip tone="blue">{accountLabel(t.account)}</Chip>
              ))}
            {newsHref && (
              <Link href={newsHref} onClick={(e) => e.stopPropagation()} className="shrink-0 text-[10.5px] font-semibold text-[rgb(var(--color-brand))] hover:underline">
                Haberi aç
              </Link>
            )}
            {failed && t.error && <span className="truncate text-[10.5px] text-red-500">{t.error}</span>}
            {/* dar ekranda ilerleme burada */}
            <span className="truncate text-[10.5px] text-[rgb(var(--color-muted))] md:hidden">{stepName}</span>
          </div>
        </div>

        {/* kompakt ilerleme */}
        <div className="hidden min-w-0 md:block">
          <div className="flex items-center gap-2">
            <MiniDots steps={t.steps.steps} />
            <span className={cn('truncate text-[10.5px] font-semibold', running ? 'text-[rgb(var(--color-brand))]' : failed ? 'text-red-500' : 'text-[rgb(var(--color-muted))]')}>{stepName}</span>
          </div>
          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[rgb(var(--color-border))]">
            <div
              className={cn('h-full rounded-full transition-[width] duration-700 ease-out', running ? 'gm-bar-run bg-[rgb(var(--color-brand))]' : failed ? 'bg-red-500' : 'bg-emerald-500/70')}
              style={{ width: `${Math.max(running ? 6 : 0, Math.round(pct * 100))}%` }}
            />
          </div>
        </div>

        {/* süre / saat */}
        <div className="hidden text-right leading-tight md:block">
          <div className={cn('font-mono text-[12px] font-bold tabular-nums', running ? 'text-[rgb(var(--color-brand))]' : 'text-[rgb(var(--color-text))]/80')}>{mmss((t.finishedAt ?? now) - t.startedAt)}</div>
          <div className="text-[10px] text-[rgb(var(--color-muted))]">{clock(t.startedAt)}</div>
        </div>

        {/* eylemler (sabit genişlik: video düğmesi olmayan satırda sütunlar kaymasın) */}
        <div className="flex items-center justify-end gap-1 md:w-[104px] xl:w-[128px]">
          {t.outputUrl && (
            <a
              href={t.outputUrl}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              title="Videoyu aç"
              aria-label="Videoyu aç"
              className="inline-flex h-7 items-center gap-1 rounded-md bg-emerald-600 px-2 text-[11px] font-bold text-white hover:bg-emerald-700"
            >
              <Play className="h-3 w-3 fill-current" />
              <span className="hidden xl:inline">Video</span>
            </a>
          )}
          <Link
            href={t.href}
            onClick={(e) => e.stopPropagation()}
            title="Stüdyoya git"
            aria-label="Stüdyoya git"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[rgb(var(--color-border))] text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]"
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
          <ChevronDown className={cn('ml-0.5 h-4 w-4 text-[rgb(var(--color-muted))] transition-transform', open && 'rotate-180')} />
        </div>
      </div>

      {open && (
        <div className="space-y-2 border-l-[3px] border-l-transparent bg-[rgb(var(--color-border))]/15 px-4 pb-3 pt-2">
          <Timeline steps={t.steps.steps} />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[rgb(var(--color-muted))]">
            <span>Başladı: {clock(t.startedAt)}</span>
            {t.finishedAt && <span>Bitti: {clock(t.finishedAt)}</span>}
            <span>Süre: {mmss((t.finishedAt ?? now) - t.startedAt)}</span>
            {t.category && <span>Kategori: {t.category}</span>}
            {t.account && <span>Hesap: {accountLabel(t.account)}</span>}
            {director && <span className="rounded bg-[rgb(var(--admin-sidebar))] px-1.5 py-0.5 font-semibold text-white">🎬 {director.note}</span>}
          </div>
          {t.error && (
            <p className="flex items-start gap-1 text-[11.5px] text-red-500">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {t.error}
            </p>
          )}
          <div className="flex flex-wrap gap-2 text-xs">
            {t.outputUrl && (
              <a href={t.outputUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 font-bold text-white">
                Videoyu aç <ArrowUpRight className="h-3 w-3" />
              </a>
            )}
            <Link href={t.href} className="rounded-lg border border-[rgb(var(--color-border))] px-2.5 py-1 font-semibold">
              Stüdyoya git
            </Link>
            {newsHref && (
              <Link href={newsHref} className="rounded-lg border border-[rgb(var(--color-border))] px-2.5 py-1 font-semibold">
                Haberi aç
              </Link>
            )}
            {accountHref && (
              <Link href={accountHref} className="rounded-lg border border-[rgb(var(--color-border))] px-2.5 py-1 font-semibold">
                Hesabı aç
              </Link>
            )}
          </div>
        </div>
      )}
    </li>
  )
}

function Select({ value, onChange, label, children }: { value: string; onChange: (v: string) => void; label: string; children: React.ReactNode }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        'h-7 max-w-[200px] rounded-md border max-md:h-10 max-md:max-w-none max-md:w-full max-md:text-[14px] border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 text-[12px]',
        value && value !== 'yok' && 'border-[rgb(var(--admin-sidebar))] font-semibold dark:border-white',
      )}
    >
      {children}
    </select>
  )
}

export function GorevMerkezi() {
  const [tasks, setTasks] = useState<GorevTask[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [filter, setFilterState] = useState<GorevFilterState>(DEFAULT_FILTER)
  const [showFilters, setShowFilters] = useState(false)
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set())
  const [now, setNow] = useState(() => Date.now())
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const last = useRef<GorevTask[] | null>(null)
  // adres satırını yazarken güncel süzgeç ve açık satırlar (yeniden çizim beklemeden)
  const filterRef = useRef<GorevFilterState>(DEFAULT_FILTER)
  const openRef = useRef<Set<string>>(new Set())
  /** Adresteki `?is=` — en son açılan satır; null = yok */
  const urlOpen = useRef<string | null>(null)
  /** Adresle gelinen iş: liste gelince satırına kaydırılır */
  const pendingScroll = useRef<string | null>(null)
  const [openMissing, setOpenMissing] = useState(false)

  // filtre: önce adres satırı, yoksa son seçim (localStorage)
  useEffect(() => {
    const openId = (new URLSearchParams(window.location.search).get(OPEN_KEY) ?? '').trim().slice(0, 200)
    let f = parseFilter(window.location.search)
    // `?is=` ile gelindiyse son seçim uygulanmaz: saklı süzgeç aranan işi gizlemesin
    if (isDefaultFilter(f) && !openId) {
      try {
        f = parseFilter(window.localStorage.getItem(STORE_KEY) ?? '')
      } catch {
        /* gizli mod */
      }
    }
    filterRef.current = f
    setFilterState(f)
    if (openId) {
      urlOpen.current = openId
      pendingScroll.current = openId
      openRef.current = new Set([openId])
      setOpenIds(openRef.current)
    }
  }, [])

  const setFilter = useCallback((patch: Partial<GorevFilterState>) => {
    setFilterState((cur) => {
      const next = { ...cur, ...patch }
      const q = filterToQuery(next)
      try {
        window.localStorage.setItem(STORE_KEY, q)
      } catch {
        /* gizli mod */
      }
      filterRef.current = next
      writeUrl(q, urlOpen.current)
      return next
    })
  }, [])

  const load = useCallback(async () => {
    const r = await reelsCall<{ tasks: GorevTask[] }>('GET', '/api/admin/gorev-merkezi')
    if (!r.ok) {
      setErr(r.error)
      return [] as GorevTask[]
    }
    setErr(null)
    setTasks(r.data.tasks)
    last.current = r.data.tasks
    return r.data.tasks
  }, [])

  useEffect(() => {
    let alive = true
    const tick = async () => {
      // sekme gizliyken sorma — ama ilk yükleme her zaman (arka planda açılan sekme 20 sn boş kalmasın)
      const list = document.hidden && last.current ? last.current : await load()
      if (!alive) return
      timer.current = setTimeout(tick, list.some((t) => t.status === 'running') ? 3000 : 20_000)
    }
    void tick()
    return () => {
      alive = false
      if (timer.current) clearTimeout(timer.current)
    }
  }, [load])

  // süren işlerin sayacı her saniye — yalnız süren iş varken (boşta tüm sayfa her saniye yeniden çizilmesin)
  const anyRunning = !!tasks?.some((t) => t.status === 'running')
  useEffect(() => {
    if (!anyRunning) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [anyRunning])

  const all = useMemo(() => tasks ?? [], [tasks])
  const facets = useMemo(() => facetsOf(all), [all])
  // sayaçlar diğer filtrelere göre (durum hariç)
  const counts = useMemo(() => statusCounts(applyFacetFilters(all, filter)), [all, filter])
  const groups = useMemo(() => groupTasks(applyFilter(all, filter), filter.group), [all, filter])
  const shownCount = groups.reduce((n, g) => n + g.tasks.length, 0)
  const facetActive = !!(filter.kind || filter.category || filter.account)

  const toggle = useCallback((id: string) => {
    const next = new Set(openRef.current)
    const opening = !next.has(id)
    if (opening) next.add(id)
    else next.delete(id)
    openRef.current = next
    setOpenIds(next)
    // adres: en son açılan satır `?is=` ile durur; o satır kapanınca silinir
    if (opening) urlOpen.current = id
    else if (urlOpen.current === id) urlOpen.current = null
    writeUrl(filterToQuery(filterRef.current), urlOpen.current)
  }, [])

  // `?is=` ile gelindiyse: liste gelince satır açık durur ve görünür yere kaydırılır
  useEffect(() => {
    const id = pendingScroll.current
    if (!id || tasks === null) return
    pendingScroll.current = null
    if (!tasks.some((t) => t.id === id)) {
      // iş listede yok (24 saatten eski ya da başka kullanıcının): adres temizlenir, kullanıcıya söylenir
      urlOpen.current = null
      openRef.current = new Set()
      setOpenIds(openRef.current)
      writeUrl(filterToQuery(filterRef.current), null)
      setOpenMissing(true)
      return
    }
    requestAnimationFrame(() => document.getElementById(`gorev-${id}`)?.scrollIntoView({ block: 'center' }))
  }, [tasks])
  const openNotice = openMissing ? 'Bağlantıdaki iş bu listede yok. Liste yalnız son 24 saatin işlerini gösterir.' : null

  const { active: shell } = useStudioShell()
  if (shell) return <ProductionCenterV2 tasks={tasks} error={err} now={now} filter={filter} setFilter={setFilter} facets={facets} counts={counts} groups={groups} shownCount={shownCount} openIds={openIds} toggle={toggle} reload={() => void load()} notice={openNotice} />

  return (
    <div className="space-y-3">
      <style>{CSS}</style>

      {/* ince sayaç şeridi = durum filtresi */}
      <div className="flex flex-wrap items-center gap-2">
        {/* telefon: durum şeridi yatay kayar, satır kırılmaz */}
        <div className="inline-flex max-w-full items-center overflow-x-auto rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] [&::-webkit-scrollbar]:hidden max-md:w-full" role="tablist" aria-label="Durum">
          {STATUS_TABS.map((s, i) => {
            const active = filter.status === s.id
            // liste gelmeden (ya da hiç okunamadıysa) sayı yok: «—», 0 değil
            const n = tasks === null ? null : counts[s.id]
            const hot = (n ?? 0) > 0
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter({ status: s.id })}
                className={cn(
                  'inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap px-3 text-[12px] font-semibold max-md:h-10',
                  i > 0 && 'border-l border-[rgb(var(--color-border))]',
                  active ? 'bg-[rgb(var(--admin-sidebar))] text-white' : 'hover:bg-[rgb(var(--color-border))]/30',
                )}
              >
                <span className={cn('h-2 w-2 rounded-full', s.dot, s.id === 'suren' && hot && 'gm-run')} />
                {s.label}
                <span className={cn('font-mono tabular-nums', active ? 'text-white' : s.id === 'suren' && hot ? 'text-[rgb(var(--color-brand))]' : s.id === 'hata' && hot ? 'text-red-500' : 'text-[rgb(var(--color-muted))]')}>{n ?? '—'}</span>
              </button>
            )
          })}
        </div>
        <span className="flex-1" />
        <button type="button" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters} className={cn('inline-flex h-10 items-center gap-1 rounded-lg border px-3 text-[13px] font-semibold md:hidden', facetActive ? 'border-[rgb(var(--admin-sidebar))] dark:border-white' : 'border-[rgb(var(--color-border))]')}>
          <SlidersHorizontal className="h-4 w-4" /> Filtre{facetActive ? ' •' : ''}
        </button>
        <button type="button" onClick={() => void load()} className="inline-flex h-8 items-center gap-1 rounded-lg border border-[rgb(var(--color-border))] px-2.5 text-[12px] font-semibold max-md:h-10">
          <RefreshCw className="h-3.5 w-3.5" /> Yenile
        </button>
      </div>

      {/* tür / kategori / hesap filtresi + gruplama — telefonda «Filtre» ile açılan iki sütunlu kutu */}
      <div className={cn('flex flex-wrap items-center gap-2 max-md:grid max-md:grid-cols-2 max-md:rounded-xl max-md:border max-md:border-[rgb(var(--color-border))] max-md:p-2', !showFilters && 'max-md:hidden')}>
        <Select label="İş türü" value={filter.kind} onChange={(v) => setFilter({ kind: v })}>
          <option value="">Tüm türler</option>
          {filter.kind && !facets.kinds.some((o) => o.value === filter.kind) && <option value={filter.kind}>{filter.kind} (0)</option>}
          {facets.kinds.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label} ({o.count})
            </option>
          ))}
        </Select>
        <Select label="Kategori" value={filter.category} onChange={(v) => setFilter({ category: v })}>
          <option value="">Tüm kategoriler</option>
          {filter.category && !facets.categories.some((o) => o.value === filter.category) && <option value={filter.category}>{filter.category} (0)</option>}
          {facets.categories.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label} ({o.count})
            </option>
          ))}
        </Select>
        <Select label="Platform / hesap" value={filter.account} onChange={(v) => setFilter({ account: v })}>
          <option value="">Tüm hesaplar</option>
          {filter.account && ![...facets.platforms, ...facets.accounts].some((o) => o.value === filter.account) && <option value={filter.account}>Seçili hesap (0)</option>}
          {facets.platforms.length > 0 && (
            <optgroup label="Platform">
              {facets.platforms.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label} ({o.count})
                </option>
              ))}
            </optgroup>
          )}
          {facets.accounts.length > 0 && (
            <optgroup label="Hesap">
              {facets.accounts.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label} ({o.count})
                </option>
              ))}
            </optgroup>
          )}
        </Select>
        <span className="mx-1 h-4 w-px bg-[rgb(var(--color-border))] max-md:hidden" />
        <Select label="Gruplama" value={filter.group} onChange={(v) => setFilter({ group: v as GorevGroupBy })}>
          {GROUPS.map((g) => (
            <option key={g.id} value={g.id}>
              {g.label}
            </option>
          ))}
        </Select>
        {(facetActive || filter.status !== 'tumu') && (
          <button type="button" onClick={() => setFilter({ ...DEFAULT_FILTER, group: filter.group })} className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] font-semibold text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]">
            <X className="h-3.5 w-3.5" /> Filtreyi temizle
          </button>
        )}
        <span className="flex-1" />
        {tasks !== null && (
          <span className="text-[11px] text-[rgb(var(--color-muted))]">
            {shownCount} / {all.length} iş
          </span>
        )}
      </div>

      {err && (
        <StudioLoadError error={err} onRetry={() => void load()}>
          <p className="rounded-lg bg-red-500/10 p-2.5 text-sm text-red-600">{err}</p>
        </StudioLoadError>
      )}
      {openNotice && (
        <p className="rounded-lg border border-[rgb(var(--color-border))] p-2.5 text-sm text-[rgb(var(--color-muted))]" role="status">
          {openNotice}
        </p>
      )}
      {tasks === null && !err && (
        <p className="flex items-center gap-2 text-sm text-[rgb(var(--color-muted))]">
          <Loader2 className="h-4 w-4 animate-spin" /> Görevler yükleniyor…
        </p>
      )}
      {tasks !== null && !shownCount && (
        <p className="rounded-xl border border-dashed border-[rgb(var(--color-border))] p-6 text-center text-sm text-[rgb(var(--color-muted))]">
          {isDefaultFilter(filter) || (filter.group !== 'yok' && !facetActive && filter.status === 'tumu')
            ? 'Son 24 saatte görev yok. Bir video ya da AI işi başlattığınızda burada adım adım görünür.'
            : 'Bu filtrede görev yok.'}
        </p>
      )}

      {groups.map((g) => (
        <section key={g.key} className="overflow-hidden rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
          {g.title && (
            <header
              className={cn(
                'flex items-center gap-2 border-b border-[rgb(var(--color-border))] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide',
                g.key === '__suren' ? 'bg-[rgb(var(--color-brand))]/10 text-[rgb(var(--color-brand))]' : 'bg-[rgb(var(--color-border))]/25 text-[rgb(var(--color-muted))]',
              )}
            >
              {g.key === '__suren' && <span className="gm-run h-2 w-2 rounded-full bg-[rgb(var(--color-brand))]" />}
              <span className="truncate">{g.title}</span>
              <span className="font-mono">{g.tasks.length}</span>
            </header>
          )}
          <ul>
            {g.tasks.map((t) => (
              <TaskRow key={t.id} t={t} now={now} open={openIds.has(t.id)} onToggle={() => toggle(t.id)} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
