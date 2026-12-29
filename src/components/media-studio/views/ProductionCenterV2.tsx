'use client'

/** ÜRETİM MERKEZİ — işlerin durumu ve adımları. Veri, süzme ve yenileme mantığı GorevMerkezi'ndedir. */
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { AlertCircle, AlertTriangle, ArrowUpRight, Check, CheckCircle2, ChevronDown, Clapperboard, Layers, Loader2, Minus, Play, RefreshCw, SlidersHorizontal, X, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { overallProgress, type JobStep } from '@/lib/jobs/jobSteps'
import type { GorevTask } from '@/lib/jobs/gorevTypes'
import { gorevAccountHref, gorevNewsHref, gorevQuietSince } from '@/lib/jobs/gorevLinks'
import { DEFAULT_FILTER, accountLabel, currentStepLabel, type FacetOption, type GorevFacets, type GorevFilterState, type GorevGroup, type GorevGroupBy, type GorevStatusFilter } from '@/lib/jobs/gorevFilter'
import { StudioActions } from '../shell/StudioActions'
import { Button, EmptyState, ErrorState, Note, Pill, Progress, Skeleton, btn } from '../ui'
import { TASK_STATUS, dateTr, taskIcon } from './taskMeta'

export interface ProductionCenterProps {
  tasks: GorevTask[] | null
  error: string | null
  now: number
  filter: GorevFilterState
  setFilter: (p: Partial<GorevFilterState>) => void
  facets: GorevFacets
  counts: Record<GorevStatusFilter, number>
  groups: GorevGroup[]
  shownCount: number
  openIds: Set<string>
  toggle: (id: string) => void
  reload: () => void
  /** Adresle (`?is=`) aranan iş listede yoksa gösterilen not */
  notice?: string | null
}
const took = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000))
  return s >= 3600 ? `${Math.floor(s / 3600)} sa ${Math.floor((s % 3600) / 60)} dk` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function Steps({ steps }: { steps: JobStep[] }) {
  return (
    <ol className="grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
      {steps.map((s, i) => (
        <li key={s.id} className="flex items-start gap-3">
          <span className={cn('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold', s.state === 'done' ? 'bg-[rgb(var(--st-ok-soft))] text-[rgb(var(--st-ok))]' : s.state === 'run' ? 'bg-[rgb(var(--color-brand))] text-white' : s.state === 'fail' ? 'bg-[rgb(var(--st-err-soft))] text-[rgb(var(--st-err))]' : 'bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))]')}>
            {s.state === 'done' ? <Check className="h-3.5 w-3.5" aria-label="Bitti" /> : s.state === 'run' ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-label="Sürüyor" /> : s.state === 'fail' ? <X className="h-3.5 w-3.5" aria-label="Hata" /> : s.state === 'skip' ? <Minus className="h-3.5 w-3.5" aria-label="Atlandı" /> : i + 1}
          </span>
          <span className="min-w-0">
            <span className={cn('block text-[14px] font-medium', (s.state === 'wait' || s.state === 'skip') && 'text-[rgb(var(--color-muted))]')}>{s.label}</span>
            {s.note ? <span className="st-meta block">{s.note}</span> : null}
            {s.startedAt && s.finishedAt && s.finishedAt > s.startedAt ? <span className="st-meta block text-[12px] tabular-nums">{took(s.finishedAt - s.startedAt)}</span> : s.state === 'run' && s.pct ? <span className="st-meta block text-[12px] tabular-nums">%{Math.round(s.pct * 100)}</span> : null}
          </span>
        </li>
      ))}
    </ol>
  )
}

function Row({ t, now, open, onToggle }: { t: GorevTask; now: number; open: boolean; onToggle: () => void }) {
  const Icon = taskIcon(t)
  const [label, tone] = TASK_STATUS[t.status]
  const pct = Math.round(overallProgress(t.steps) * 100)
  const title = t.title ?? t.label
  const failed = t.status === 'failed'
  const running = t.status === 'running'
  // yalnız gerçek haber / hesap kimliğinde bağlantı (liste, hikâye, kart anahtarlarında yok)
  const newsHref = gorevNewsHref(t.newsId)
  const accountHref = gorevAccountHref(t.account?.id)
  const quiet = gorevQuietSince(t, now)
  return (
    <li id={`gorev-${t.id}`} className={cn('border-b border-[rgb(var(--border-subtle))] last:border-b-0', failed && 'bg-[rgb(var(--st-err-soft))]/40')}>
      <div className={cn('flex items-center gap-4 border-l-[3px] px-4 py-3 max-sm:gap-3', failed ? 'border-l-[rgb(var(--st-err))]' : running ? 'border-l-[rgb(var(--color-brand))]' : 'border-l-transparent')}>
        <span className={cn('flex h-12 w-12 shrink-0 items-center justify-center rounded-lg max-sm:h-10 max-sm:w-10', failed ? 'bg-[rgb(var(--st-err-soft))] text-[rgb(var(--st-err))]' : running ? 'bg-[rgb(var(--color-brand))] text-white' : 'bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))]')}><Icon className="h-5 w-5" aria-hidden="true" /></span>
        <button type="button" aria-expanded={open} onClick={onToggle} className="min-w-0 flex-1 text-left">
          <span className="st-h3 block truncate">{title}</span>
          <span className="st-meta block truncate">{[t.label, t.category, t.account ? accountLabel(t.account) : null].filter(Boolean).join(' · ')}</span>
          {failed && t.error ? <span className="mt-0.5 flex min-w-0 items-start gap-1 text-[13px] font-medium text-[rgb(var(--st-err))]"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /><span className="line-clamp-2">{t.error}</span></span> : null}
          {quiet ? <span data-gorev-quiet className="mt-0.5 flex min-w-0 items-start gap-1 text-[13px] font-medium text-[rgb(var(--st-warn))]"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /><span className="line-clamp-2">Uzun süredir ilerleme yok — son ilerleme {dateTr(quiet)}</span></span> : null}
        </button>
        {t.status === 'running' ? (
          <div className="w-56 shrink-0 max-md:hidden"><div className="mb-1 flex justify-between gap-2 text-[13px]"><span className="st-meta truncate">{currentStepLabel(t)}</span><b className="tabular-nums">%{pct}</b></div><Progress value={pct} label={`${title} ilerlemesi`} /></div>
        ) : null}
        <Pill tone={tone}>{label}</Pill>
        <span className="st-meta w-32 shrink-0 text-right tabular-nums max-lg:hidden"><span className="block font-semibold text-[rgb(var(--color-body))]">{took((t.finishedAt ?? now) - t.startedAt)}</span>{dateTr(t.startedAt)}</span>
        <span className="flex w-[148px] shrink-0 justify-end gap-2 max-xl:w-auto max-md:hidden">
          {t.outputUrl ? <a href={t.outputUrl} target="_blank" rel="noreferrer" className={btn('secondary', 'sm')}><Play aria-hidden="true" /> İzle</a> : null}
          <Link href={t.href} className={btn('secondary', 'sm')}>Aç <ArrowUpRight aria-hidden="true" /></Link>
        </span>
        <button type="button" onClick={onToggle} aria-label={open ? 'Adımları gizle' : 'Adımları göster'} aria-expanded={open} className="st-icon-btn"><ChevronDown aria-hidden="true" className={cn('transition-transform', open && 'rotate-180')} /></button>
      </div>
      {open ? (
        <div className="space-y-4 bg-[rgb(var(--bg-subtle))] px-4 py-4 sm:pl-20">
          {t.error ? <Note tone="err">{t.error}</Note> : null}
          <Steps steps={t.steps.steps} />
          <p className="st-meta">Başladı: {dateTr(t.startedAt)}{t.finishedAt ? ` · Bitti: ${dateTr(t.finishedAt)}` : ''} · Süre: {took((t.finishedAt ?? now) - t.startedAt)}{running && t.steps.updatedAt ? ` · Son ilerleme: ${dateTr(t.steps.updatedAt)}` : ''}</p>
          {newsHref || accountHref ? (
            <div className="flex flex-wrap gap-2">
              {newsHref ? <Link href={newsHref} className={btn('secondary', 'sm')}>Haberi aç <ArrowUpRight aria-hidden="true" /></Link> : null}
              {accountHref ? <Link href={accountHref} className={btn('secondary', 'sm')}>Hesabı aç <ArrowUpRight aria-hidden="true" /></Link> : null}
            </div>
          ) : null}
          <div className="flex gap-2 md:hidden">{t.outputUrl ? <a href={t.outputUrl} target="_blank" rel="noreferrer" className={btn('secondary', 'sm')}>İzle</a> : null}<Link href={t.href} className={btn('secondary', 'sm')}>Stüdyoda aç</Link></div>
        </div>
      ) : null}
    </li>
  )
}

const Pick = ({ label, all, value, options, onChange }: { label: string; all: string; value: string; options: FacetOption[]; onChange: (v: string) => void }) => (
  <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="st-input w-auto max-w-[220px] max-md:w-full max-md:max-w-none">
    <option value="">{all}</option>
    {value && !options.some((o) => o.value === value) ? <option value={value}>Seçili (0)</option> : null}
    {options.map((o) => <option key={o.value} value={o.value}>{o.label} ({o.count})</option>)}
  </select>
)

type StatusCardDef = { id: GorevStatusFilter; label: string; hint: string; icon: LucideIcon; tone: 'all' | 'err' | 'run' | 'ok' }
const STATUS_CARDS: StatusCardDef[] = [
  { id: 'hata', label: 'Hatalı', hint: 'Müdahale bekliyor', icon: AlertTriangle, tone: 'err' },
  { id: 'suren', label: 'Sürüyor', hint: 'Şu an üretimde', icon: Loader2, tone: 'run' },
  { id: 'biten', label: 'Tamamlandı', hint: 'Son 24 saat', icon: CheckCircle2, tone: 'ok' },
  { id: 'tumu', label: 'Tümü', hint: 'Son 24 saatin işleri', icon: Layers, tone: 'all' },
]

/** `value` null = liste henüz gelmedi ya da okunamadı: «—» yazılır (0 değil). */
function StatusCard({ def, value, active, onClick }: { def: StatusCardDef; value: number | null; active: boolean; onClick: () => void }) {
  const Icon = def.icon
  const count = value ?? 0
  const hot = count > 0 && (def.tone === 'err' || def.tone === 'run')
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        'group relative flex min-w-0 items-center gap-3 overflow-hidden rounded-xl border bg-[rgb(var(--color-card))] px-4 py-3 text-left transition-colors max-sm:px-3',
        'before:absolute before:inset-y-0 before:left-0 before:w-1',
        def.tone === 'err' && (count > 0 ? 'before:bg-[rgb(var(--st-err))]' : 'before:bg-[rgb(var(--color-border))]'),
        def.tone === 'run' && (count > 0 ? 'before:bg-[rgb(var(--color-brand))]' : 'before:bg-[rgb(var(--color-border))]'),
        def.tone === 'ok' && 'before:bg-[rgb(var(--st-ok))]',
        def.tone === 'all' && 'before:bg-[rgb(var(--st-navy))]',
        active ? 'border-[rgb(var(--st-navy))] ring-1 ring-[rgb(var(--st-navy))] dark:border-white dark:ring-white' : 'border-[rgb(var(--color-border))] hover:border-[rgb(var(--border-strong))]',
        def.tone === 'err' && count > 0 && !active && 'border-[rgb(var(--st-err))]/40 bg-[rgb(var(--st-err-soft))]/40',
      )}
    >
      <span
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg max-sm:hidden',
          def.tone === 'err' && (count > 0 ? 'bg-[rgb(var(--st-err-soft))] text-[rgb(var(--st-err))]' : 'bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))]'),
          def.tone === 'run' && (count > 0 ? 'bg-[rgb(var(--color-brand))] text-white' : 'bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))]'),
          def.tone === 'ok' && 'bg-[rgb(var(--st-ok-soft))] text-[rgb(var(--st-ok))]',
          def.tone === 'all' && 'bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text))]',
        )}
      >
        <Icon className={cn('h-[18px] w-[18px]', def.tone === 'run' && count > 0 && 'animate-spin motion-reduce:animate-none')} aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="flex items-baseline gap-2">
          <b className={cn('text-[22px] font-extrabold tabular-nums leading-none', hot && def.tone === 'err' && 'text-[rgb(var(--st-err))]')}>{value ?? '—'}</b>
          <span className="truncate text-[14px] font-semibold">{def.label}</span>
        </span>
        <span className="st-meta mt-0.5 block truncate text-[12px] max-sm:hidden">{def.hint}</span>
      </span>
    </button>
  )
}

/** Gruplama yokken iş listesi durumlara göre ayrılır: hatalı (üstte) → süren → tamamlanan. */
function useStatusSections(groups: GorevGroup[], byStatus: boolean): Array<GorevGroup & { tone?: 'err' | 'run' | 'ok' }> {
  return useMemo(() => {
    const order = { failed: 0, running: 1, done: 2 } as const
    if (!byStatus) {
      return groups.map((g) => ({ ...g, tasks: [...g.tasks].sort((a, b) => order[a.status] - order[b.status]) }))
    }
    const all = groups.flatMap((g) => g.tasks)
    const failed = all.filter((t) => t.status === 'failed')
    const running = all.filter((t) => t.status === 'running')
    const done = all.filter((t) => t.status === 'done')
    const out: Array<GorevGroup & { tone?: 'err' | 'run' | 'ok' }> = []
    if (failed.length) out.push({ key: '__hata', title: 'Dikkat — hatalı işler', tasks: failed, tone: 'err' })
    if (running.length) out.push({ key: '__suren', title: 'Şu an sürenler', tasks: running, tone: 'run' })
    if (done.length) out.push({ key: '__biten', title: 'Tamamlananlar', tasks: done, tone: 'ok' })
    return out
  }, [groups, byStatus])
}

export function ProductionCenterV2(p: ProductionCenterProps) {
  const { filter, setFilter, counts, facets } = p
  const [more, setMore] = useState(false)
  const facet = Boolean(filter.kind || filter.category || filter.account)
  const sections = useStatusSections(p.groups, filter.group === 'yok')
  return (
    <>
      <StudioActions><Button icon={RefreshCw} onClick={p.reload}>Yenile</Button></StudioActions>
      <div role="tablist" aria-label="Durum" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {STATUS_CARDS.map((d) => (
          <StatusCard key={d.id} def={d} value={p.tasks ? counts[d.id] : null} active={filter.status === d.id} onClick={() => setFilter({ status: d.id })} />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" icon={SlidersHorizontal} aria-expanded={more} onClick={() => setMore((v) => !v)} className="md:hidden">Süz{facet ? ' (etkin)' : ''}</Button>
        <div className={cn('flex flex-wrap items-center gap-3 max-md:w-full', !more && 'max-md:hidden')}>
          <Pick label="İş türü" all="Tüm türler" value={filter.kind} options={facets.kinds} onChange={(kind) => setFilter({ kind })} />
          <Pick label="Kategori" all="Tüm kategoriler" value={filter.category} options={facets.categories} onChange={(category) => setFilter({ category })} />
          <Pick label="Platform ya da hesap" all="Tüm hesaplar" value={filter.account} options={[...facets.platforms, ...facets.accounts]} onChange={(account) => setFilter({ account })} />
          <select aria-label="Gruplama" value={filter.group} onChange={(e) => setFilter({ group: e.target.value as GorevGroupBy })} className="st-input w-auto max-md:w-full"><option value="yok">Duruma göre</option><option value="tur">Türe göre grupla</option><option value="kategori">Kategoriye göre grupla</option><option value="hesap">Hesaba göre grupla</option><option value="haber">Habere / projeye göre grupla</option></select>
          {facet || filter.status !== 'tumu' ? <Button variant="ghost" icon={X} onClick={() => setFilter({ ...DEFAULT_FILTER, group: filter.group })}>Temizle</Button> : null}
        </div>
        {p.tasks ? <span className="st-meta ml-auto text-[12px] max-md:hidden">{p.shownCount} / {p.tasks.length} iş</span> : null}
      </div>
      {p.error && p.tasks ? <Note tone="err">Liste yenilenemedi: {p.error}</Note> : null}
      {p.notice ? <Note>{p.notice}</Note> : null}
      {p.error && !p.tasks ? <div className="st-panel"><ErrorState text={p.error} onRetry={p.reload} /></div> : !p.tasks ? <div className="space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[72px]" />)}</div> : !p.shownCount ? (
        <div className="st-panel">{facet || filter.status !== 'tumu' ? <EmptyState icon={filter.status === 'hata' ? AlertCircle : Clapperboard} title={filter.status === 'hata' && !facet ? 'Hatalı üretim yok' : 'Bu süzgeçte üretim yok'} text="Başka bir durum ya da tür seçin." /> : <EmptyState icon={Clapperboard} title="Son 24 saatte üretim yok" text="Bir video ya da yapay zekâ işi başlattığınızda burada adım adım görünür." />}</div>
      ) : sections.map((g) => (
        <section key={g.key} className={cn('st-panel overflow-hidden', g.tone === 'err' && 'border-[rgb(var(--st-err))]/50')}>
          {g.title ? (
            <div className={cn('st-panel-head', g.tone === 'err' && 'bg-[rgb(var(--st-err-soft))]')}>
              <h2 className={cn('st-h2 flex min-w-0 items-center gap-2', g.tone === 'err' && 'text-[rgb(var(--st-err))]')}>
                {g.tone === 'err' ? <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" /> : g.tone === 'run' ? <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[rgb(var(--color-brand))] motion-reduce:animate-none" aria-hidden="true" /> : g.tone === 'ok' ? <Check className="h-4 w-4 shrink-0 text-[rgb(var(--st-ok))]" aria-hidden="true" /> : null}
                <span className="truncate">{g.title}</span>
              </h2>
              <Pill tone={g.tone === 'err' ? 'err' : g.tone === 'ok' ? 'ok' : g.tone === 'run' ? 'info' : undefined}>{g.tasks.length}</Pill>
            </div>
          ) : null}
          <ul>{g.tasks.map((t) => <Row key={t.id} t={t} now={p.now} open={p.openIds.has(t.id)} onToggle={() => p.toggle(t.id)} />)}</ul>
        </section>
      ))}
    </>
  )
}
