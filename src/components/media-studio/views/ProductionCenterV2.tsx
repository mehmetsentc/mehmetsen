'use client'

/** ÜRETİM MERKEZİ — işlerin durumu ve adımları. Veri, süzme ve yenileme mantığı GorevMerkezi'ndedir. */
import { useState } from 'react'
import Link from 'next/link'
import { AlertCircle, ArrowUpRight, Check, ChevronDown, Clapperboard, Loader2, Minus, Play, RefreshCw, SlidersHorizontal, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { overallProgress, type JobStep } from '@/lib/jobs/jobSteps'
import type { GorevTask } from '@/lib/jobs/gorevTypes'
import { DEFAULT_FILTER, accountLabel, currentStepLabel, type FacetOption, type GorevFacets, type GorevFilterState, type GorevGroup, type GorevGroupBy, type GorevStatusFilter } from '@/lib/jobs/gorevFilter'
import { StudioActions } from '../shell/StudioActions'
import { Button, EmptyState, ErrorState, Note, Pill, Progress, Skeleton, Tabs, btn } from '../ui'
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
  return (
    <li className="border-b border-[rgb(var(--border-subtle))] last:border-b-0">
      <div className="flex items-center gap-4 px-4 py-3 max-sm:gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[rgb(var(--st-navy))] text-white max-sm:h-10 max-sm:w-10"><Icon className="h-5 w-5" aria-hidden="true" /></span>
        <button type="button" aria-expanded={open} onClick={onToggle} className="min-w-0 flex-1 text-left">
          <span className="st-h3 block truncate">{title}</span>
          <span className="st-meta block truncate">{[t.label, t.category, t.account ? accountLabel(t.account) : null].filter(Boolean).join(' · ')}</span>
          {t.status === 'failed' && t.error ? <span className="mt-0.5 block truncate text-[13px] text-[rgb(var(--st-err))]">{t.error}</span> : null}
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
          <p className="st-meta">Başladı: {dateTr(t.startedAt)}{t.finishedAt ? ` · Bitti: ${dateTr(t.finishedAt)}` : ''} · Süre: {took((t.finishedAt ?? now) - t.startedAt)}</p>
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

export function ProductionCenterV2(p: ProductionCenterProps) {
  const { filter, setFilter, counts, facets } = p
  const [more, setMore] = useState(false)
  const facet = Boolean(filter.kind || filter.category || filter.account)
  return (
    <>
      <StudioActions><Button icon={RefreshCw} onClick={p.reload}>Yenile</Button></StudioActions>
      <div className="flex flex-wrap items-end justify-between gap-x-6 border-b border-[rgb(var(--color-border))]">
        <Tabs<GorevStatusFilter> label="Durum" className="border-b-0 max-md:w-full" value={filter.status} onChange={(status) => setFilter({ status })} options={[{ id: 'tumu', label: 'Tümü', count: counts.tumu }, { id: 'suren', label: 'Sürenler', count: counts.suren }, { id: 'biten', label: 'Tamamlananlar', count: counts.biten }, { id: 'hata', label: 'Hatalar', count: counts.hata }]} />
        <Button size="sm" icon={SlidersHorizontal} aria-expanded={more} onClick={() => setMore((v) => !v)} className="my-2 md:hidden">Süz{facet ? ' (etkin)' : ''}</Button>
      </div>
      <div className={cn('flex flex-wrap items-center gap-3', !more && 'max-md:hidden')}>
        <Pick label="İş türü" all="Tüm türler" value={filter.kind} options={facets.kinds} onChange={(kind) => setFilter({ kind })} />
        <Pick label="Kategori" all="Tüm kategoriler" value={filter.category} options={facets.categories} onChange={(category) => setFilter({ category })} />
        <Pick label="Platform ya da hesap" all="Tüm hesaplar" value={filter.account} options={[...facets.platforms, ...facets.accounts]} onChange={(account) => setFilter({ account })} />
        <select aria-label="Gruplama" value={filter.group} onChange={(e) => setFilter({ group: e.target.value as GorevGroupBy })} className="st-input w-auto max-md:w-full"><option value="yok">Gruplama yok</option><option value="tur">Türe göre grupla</option><option value="kategori">Kategoriye göre grupla</option><option value="hesap">Hesaba göre grupla</option></select>
        {facet || filter.status !== 'tumu' ? <Button variant="ghost" icon={X} onClick={() => setFilter({ ...DEFAULT_FILTER, group: filter.group })}>Temizle</Button> : null}
      </div>
      {p.error && p.tasks ? <Note tone="err">Liste yenilenemedi: {p.error}</Note> : null}
      {p.error && !p.tasks ? <div className="st-panel"><ErrorState text={p.error} onRetry={p.reload} /></div> : !p.tasks ? <div className="space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[72px]" />)}</div> : !p.shownCount ? (
        <div className="st-panel">{facet || filter.status !== 'tumu' ? <EmptyState icon={filter.status === 'hata' ? AlertCircle : Clapperboard} title={filter.status === 'hata' && !facet ? 'Hatalı üretim yok' : 'Bu süzgeçte üretim yok'} text="Başka bir durum ya da tür seçin." /> : <EmptyState icon={Clapperboard} title="Son 24 saatte üretim yok" text="Bir video ya da yapay zekâ işi başlattığınızda burada adım adım görünür." />}</div>
      ) : p.groups.map((g) => (
        <section key={g.key} className="st-panel overflow-hidden">
          {g.title ? <div className="st-panel-head"><h2 className="st-h2 truncate">{g.title}</h2><Pill>{g.tasks.length}</Pill></div> : null}
          <ul>{g.tasks.map((t) => <Row key={t.id} t={t} now={p.now} open={p.openIds.has(t.id)} onToggle={() => p.toggle(t.id)} />)}</ul>
        </section>
      ))}
    </>
  )
}
