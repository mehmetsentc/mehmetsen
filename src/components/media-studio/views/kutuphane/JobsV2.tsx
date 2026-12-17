'use client'

/** İndirme satırı, İNDİRMELER ve HATALAR ekranları. Komutlar useStudioActions'tan gelir (API, yetki ve iş yalıtımı değişmez). */
import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CheckCircle2, Download, ExternalLink, FileVideo, FolderOpen, ListChecks, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { batchOverview, progressAmountLabel, progressEtaShort, progressSpeedLabel, statusLabel } from '@/media-studio/format'
import type { StudioJob, StudioStatus } from '@/media-studio/types'
import { useStudio } from '@/media-studio/useStudio'
import { StudioActions } from '../../shell/StudioActions'
import { useStudioActions } from '../../studioActions'
import { useStudioLinks } from '../../studioLinks'
import { useStudioReveal } from '../../useStudioReveal'
import { Button, EmptyState, OverflowMenu, Pill, Progress, Segmented, Skeleton, Thumb, btn, type Tone } from '../../ui'
import { useAction } from './parts'

export const STATUS_TONE: Record<StudioStatus, Tone> = { QUEUED: 'neutral', ANALYZING: 'info', READY: 'info', DOWNLOADING: 'info', PROCESSING: 'info', COMPLETED: 'ok', PARTIAL: 'warn', FAILED: 'err', CANCELLED: 'neutral', EXPIRED: 'warn' }
export const isActiveJob = (j: StudioJob) => j.status === 'DOWNLOADING' || j.status === 'PROCESSING' || j.status === 'ANALYZING' || j.status === 'QUEUED'
export const isDoneJob = (j: StudioJob) => j.status === 'COMPLETED' || j.status === 'PARTIAL'
export const NewLinkButton = ({ primary }: { primary?: boolean }) => {
  const links = useStudioLinks()
  return <Link prefetch={false} href={links.href('/admin/media-studio')} className={btn(primary ? 'primary' : 'secondary', primary ? 'md' : 'sm')}><Plus aria-hidden="true" /> Yeni bağlantı ekle</Link>
}

export function JobLine({ job, explain }: { job: StudioJob; explain?: boolean }) {
  const actions = useStudioActions()
  const links = useStudioLinks()
  const router = useRouter()
  const { busy, run } = useAction()
  const [sure, setSure] = useState(false)
  const retry = job.status === 'FAILED' || job.status === 'CANCELLED'
  const active = isActiveJob(job)
  const p = active ? job.progress : null
  const meta = (p
    ? [progressAmountLabel(p.loadedLabel, p.totalLabel), progressSpeedLabel(p.speedLabel), p.etaLabel ? `${progressEtaShort(p.etaLabel)}${/kaldı/.test(p.etaLabel) ? '' : ' kaldı'}` : '', job.source]
    : [job.source, isDoneJob(job) ? job.resultLabel : active ? job.stageLabel ?? job.mediaLabel : null, isDoneJob(job) && job.sizeLabel !== '—' ? job.sizeLabel : null, job.createdLabel]
  ).filter(Boolean).join(' · ')
  return (
    <li className="px-4 py-3">
      <div className="flex items-center gap-4">
        <Thumb src={job.thumbUrl} icon={FileVideo} className="h-14 w-[100px] shrink-0 rounded-lg max-sm:h-12 max-sm:w-16" />
        <div className="min-w-0 flex-1">
          <p className="st-h3 truncate">{job.title}</p>
          <p className="st-meta truncate">{meta}</p>
          {p && p.percent != null ? <div className="mt-2 flex max-w-xl items-center gap-3"><Progress value={p.percent} label={`${job.title} indiriliyor`} /><span className="shrink-0 text-[13px] font-semibold tabular-nums">%{Math.round(p.percent)}</span></div> : null}
        </div>
        {p?.percent != null ? null : <span className="max-sm:hidden"><Pill tone={STATUS_TONE[job.status]}>{statusLabel(job.status)}</Pill></span>}
        {job.workspaceId && isDoneJob(job) ? <Link prefetch={false} href={links.workspace(job.workspaceId)} className={cn(btn('secondary', 'sm'), 'max-sm:hidden')}>Aç</Link> : null}
        {active ? <Button size="sm" icon={X} busy={busy === 'cancel'} onClick={() => void run('cancel', () => actions.cancel(job.id))} className="max-sm:hidden">İptal</Button> : null}
        {retry && !explain ? <Button size="sm" icon={RotateCcw} busy={busy === 'retry'} onClick={() => void run('retry', () => actions.retry(job.id))} className="max-sm:hidden">Yeniden dene</Button> : null}
        <OverflowMenu
          label={`${job.title} işlemleri`}
          className="-mr-2"
          items={[
            Boolean(job.workspaceId) && { label: 'Dosyaları gör', icon: FolderOpen, onSelect: () => router.push(links.files(job.workspaceId!)) },
            job.status === 'COMPLETED' && { label: 'Dosyayı indir', icon: Download, onSelect: () => actions.openFile(job) },
            active && { label: 'İptal et', icon: X, onSelect: () => void run('cancel', () => actions.cancel(job.id)) },
            retry && { label: 'Yeniden dene', icon: RotateCcw, onSelect: () => void run('retry', () => actions.retry(job.id)) },
            { label: 'Sil', icon: Trash2, danger: true, onSelect: () => setSure(true) },
          ]}
        />
      </div>
      {job.status === 'FAILED' ? (
        <div role={explain ? undefined : 'status'} className="mt-3 w-fit rounded-lg bg-[rgb(var(--st-err-soft))] px-3 py-2.5 text-[13px] text-[rgb(var(--st-err))] sm:ml-[116px]">
          <p className="font-semibold">{job.errorTitle ?? 'İndirme tamamlanamadı'}</p>
          {job.errorDetail && job.errorDetail !== job.errorTitle ? <p className="mt-0.5">{job.errorDetail}</p> : null}
        </div>
      ) : null}
      {explain ? (
        <div className="mt-3 flex flex-wrap gap-2 sm:ml-[116px]">
          <Button size="sm" icon={RotateCcw} busy={busy === 'retry'} onClick={() => void run('retry', () => actions.retry(job.id))}>Yeniden dene</Button>
          <NewLinkButton />
          {job.workspaceId ? <Link prefetch={false} href={links.workspace(job.workspaceId)} className={btn('ghost', 'sm')}><ExternalLink aria-hidden="true" /> Dosyaları aç</Link> : null}
        </div>
      ) : null}
      {sure ? (
        <div role="alertdialog" aria-label="Kaydı sil" className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-[rgb(var(--color-surface))] px-3 py-2 text-[13px] sm:ml-[116px]">
          <span className="mr-auto">Bu indirme kaydı silinsin mi?</span>
          <Button size="sm" variant="danger" busy={busy === 'delete'} onClick={() => void run('delete', () => actions.deleteJob(job.id))}>Sil</Button>
          <Button size="sm" variant="ghost" onClick={() => setSure(false)}>Vazgeç</Button>
        </div>
      ) : null}
    </li>
  )
}

export function JobPanel({ title, jobs, empty, action, explain, className }: { title?: string; jobs: StudioJob[]; empty?: ReactNode; action?: ReactNode; explain?: boolean; className?: string }) {
  return (
    <section aria-label={title} className={cn('st-panel', className)}>
      {title ? <div className="st-panel-head"><h2 className="st-h2 flex items-center gap-2">{title}{jobs.length ? <span className="text-[14px] font-medium tabular-nums text-[rgb(var(--color-muted))]">{jobs.length}</span> : null}</h2>{action}</div> : null}
      {jobs.length ? <ul className="divide-y divide-[rgb(var(--border-subtle))]">{jobs.map((j) => <JobLine key={j.id} job={j} explain={explain} />)}</ul> : empty}
    </section>
  )
}
export const ListSkeleton = ({ rows = 4 }: { rows?: number }) => <div className="st-panel space-y-3 p-4">{Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-14" />)}</div>

type Filter = 'all' | 'active' | 'queued' | 'done' | 'failed' | 'cancelled'
const TEST: Record<Filter, (j: StudioJob) => boolean> = {
  all: () => true,
  active: (j) => isActiveJob(j) && j.status !== 'QUEUED',
  queued: (j) => j.status === 'QUEUED',
  done: isDoneJob,
  failed: (j) => j.status === 'FAILED',
  cancelled: (j) => j.status === 'CANCELLED',
}
const FILTERS: Array<[Filter, string]> = [['all', 'Tümü'], ['active', 'Sürüyor'], ['queued', 'Bekliyor'], ['done', 'Tamamlandı'], ['failed', 'Başarısız'], ['cancelled', 'İptal']]

export function JobsV2({ immediate }: { immediate: boolean }) {
  const { jobs } = useStudio()
  const ready = useStudioReveal() || immediate
  const [filter, setFilter] = useState<Filter>('all')
  const o = batchOverview(jobs)
  const list = jobs.filter(TEST[filter])
  return (
    <div>
      <StudioActions><NewLinkButton primary /></StudioActions>
      <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Segmented label="Duruma göre süz" value={filter} onChange={setFilter} options={FILTERS.map(([id, label]) => ({ id, label, count: id === 'all' ? undefined : jobs.filter(TEST[id]).length || undefined }))} />
        {o.total > 1 ? (
          <div className="ml-auto flex w-full items-center gap-3 sm:w-72"><Progress value={o.percent} label="Tamamlanan indirme oranı" /><span className="st-meta shrink-0 tabular-nums">{o.completed}/{o.total} tamam</span></div>
        ) : null}
      </div>
      {!ready ? <ListSkeleton /> : (
        <JobPanel jobs={list} empty={jobs.length ? (
          <EmptyState icon={ListChecks} title="Bu durumda indirme yok" action={<Button size="sm" onClick={() => setFilter('all')}>Tümünü göster</Button>} />
        ) : (
          <EmptyState icon={Download} title="Henüz indirme yok" text="Bir bağlantı ekleyin; indirme burada izlenir." action={<NewLinkButton />} />
        )} />
      )}
    </div>
  )
}

export function FailedV2() {
  const jobs = useStudio().jobs.filter(TEST.failed)
  const ready = useStudioReveal()
  const links = useStudioLinks()
  if (!ready) return <ListSkeleton rows={2} />
  return <JobPanel explain jobs={jobs} empty={<EmptyState icon={CheckCircle2} title="Başarısız indirme yok" text="Tamamlanamayan indirmeler nedeniyle birlikte burada görünür." action={<Link prefetch={false} href={links.href('/admin/media-studio/jobs')} className={btn('secondary', 'sm')}>İndirmelere git</Link>} />} />
}
