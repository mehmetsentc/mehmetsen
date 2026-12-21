'use client'

/**
 * STÜDYO ANA SAYFA — süren üretimler ve son projeler önde; yeni içerik hızlı erişimi kompakt; kaydedilen Reels altta.
 * Bütün kayıtlar gerçek uçlardan gelir (sayaçlar da aynı listelerden sayılır; tahmin yoktur).
 */
import Link from 'next/link'
import { AlertTriangle, ArrowRight, Bookmark, Calendar, CheckCircle2, Clapperboard, Cpu, FilePen, Film, FolderOpen, ListOrdered, ListVideo, Loader2, Megaphone, Mic, Music, Plus, Trophy, type LucideIcon } from 'lucide-react'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { STUDIO_SAVED_REELS_HREF, visibleCreateGroups, visibleStudioSections, type StudioCreateId } from '@/media-studio/studioNav'
import { currentStepLabel } from '@/lib/jobs/gorevFilter'
import { overallProgress } from '@/lib/jobs/jobSteps'
import type { GorevTask } from '@/lib/jobs/gorevTypes'
import type { ProjectRow } from '@/components/admin/video/ProjectLibrary'
import { useStudioShell } from '../shell/StudioShellContext'
import { StudioActions } from '../shell/StudioActions'
import { cn } from '@/lib/utils'
import { btn, EmptyState, ErrorState, OverflowMenu, Panel, Pill, Progress, Skeleton, Thumb } from '../ui'
import { useGorevTasks } from './useGorevTasks'
import { SavedReelsStrip } from './SavedReelsStrip'
import { PROJECT_STATUS, TASK_STATUS, dateTr, taskIcon } from './taskMeta'

const CARDS: ReadonlyArray<[id: StudioCreateId, title: string, desc: string, cover: string]> = [
  ['haber-video', 'Haber videosu', 'Haberi seçin, anlatımı ve görselleri hazır gelsin', 'haber'],
  ['reels', 'Reels / Shorts', 'Haberden kısa, dikey sosyal medya videosu', 'reels'],
  ['kurgu', 'Video kurgu', 'Çok katmanlı düzenleyicide kesin, birleştirin', 'kurgu'],
  ['ai-video', 'AI Video', 'Yazdığınız tariften görüntü üretin', 'ai'],
  ['avatar', 'AI Sunucu', 'Metninizi konuşan sunucuya okutun', 'sunucu'],
  ['haber-karti', 'Görsel / Post', 'Haber kartı ve kaydırmalı gönderi', 'post'],
]
const TOOLS: ReadonlyArray<[id: StudioCreateId, title: string, icon: LucideIcon]> = [
  ['bulten', 'Günün bülteni', ListVideo],
  ['skor', 'Spor', Trophy],
  ['teknoloji', 'Teknoloji', Cpu],
  ['etkinlik', 'Etkinlik', Calendar],
  ['liste', 'Liste', ListOrdered],
  ['reklam', 'Reklam', Megaphone],
  ['ses', 'Seslendirme', Mic],
]

function TaskLine({ t }: { t: GorevTask }) {
  const [label, tone] = TASK_STATUS[t.status]
  const pct = Math.round(overallProgress(t.steps) * 100)
  const title = t.title ?? t.label
  return (
    <li className="flex items-center gap-3 border-b border-[rgb(var(--border-subtle))] px-4 py-3 last:border-b-0">
      <Thumb icon={taskIcon(t)} className="h-12 w-[72px] shrink-0 rounded-lg max-sm:hidden" />
      <div className="min-w-0 flex-1">
        <Link href={t.href} className="st-h3 block truncate hover:underline">{title}</Link>
        <p className="flex min-w-0 items-center gap-2">
          {t.status === 'running' ? null : <Pill tone={tone} className="sm:hidden">{label}</Pill>}
          <span className="st-meta truncate">{t.label}{t.status === 'running' ? ` · ${currentStepLabel(t)}` : ''}</span>
        </p>
        {t.status === 'running' ? (
          <div className="mt-1.5 flex items-center gap-3">
            <Progress value={pct} label={`${title} ilerlemesi`} />
            <span className="w-10 text-right text-[13px] font-semibold tabular-nums">%{pct}</span>
          </div>
        ) : null}
        {t.status === 'failed' && t.error ? <p className="truncate text-[13px] text-[rgb(var(--st-err))]">{t.error}</p> : null}
      </div>
      {t.status === 'running' ? null : <Pill tone={tone} className="max-sm:hidden">{label}</Pill>}
      <OverflowMenu
        label={`${title} işlemleri`}
        items={[
          { label: 'Stüdyoda aç', icon: Clapperboard, onSelect: () => window.location.assign(t.href) },
          t.outputUrl ? { label: 'Videoyu aç', icon: Film, onSelect: () => void window.open(t.outputUrl!, '_blank', 'noopener') } : null,
        ]}
      />
    </li>
  )
}
const Lines = () => (
  <div className="space-y-3 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
)

const STAT_TONE = {
  info: 'bg-[rgb(var(--st-info-soft))] text-[rgb(var(--st-info))]',
  err: 'bg-[rgb(var(--st-err-soft))] text-[rgb(var(--st-err))]',
  ok: 'bg-[rgb(var(--st-ok-soft))] text-[rgb(var(--st-ok))]',
  warn: 'bg-[rgb(var(--st-warn-soft))] text-[rgb(var(--st-warn))]',
} as const
/** Başlık altı sayaç: liste yüklenmemişse «—» (0 gösterilmez). */
function Stat({ icon: Icon, label, value, tone, href }: { icon: LucideIcon; label: string; value: number | null; tone: keyof typeof STAT_TONE; href: string }) {
  return (
    <Link href={href} prefetch={false} className="st-stat group hover:border-[rgb(var(--border-strong))]">
      <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', STAT_TONE[tone])}>
        <Icon className={cn('h-[18px] w-[18px]', Icon === Loader2 && value ? 'animate-spin' : null)} aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-[20px] font-bold leading-6 tabular-nums text-[rgb(var(--color-text))]">{value ?? '—'}</span>
        <span className="st-meta block truncate group-hover:underline">{label}</span>
      </span>
    </Link>
  )
}

export function DashboardV2({ visible, rows, loadError, onReload, onOpen, onCreate, goProjects }: { visible: boolean; rows: ProjectRow[] | null; loadError: string | null; onReload: () => void; onOpen: (r: ProjectRow) => void; onCreate: () => void; goProjects: () => void }) {
  const { can } = useCmsAuth()
  const { openCreate } = useStudioShell()
  const { tasks, error, load } = useGorevTasks(visible)
  const items = new Map(visibleCreateGroups(can).flatMap((g) => g.items).map((i) => [i.id, i.href]))
  const cards = CARDS.filter(([id]) => items.has(id))
  const tools = TOOLS.filter(([id]) => items.has(id))
  const recent = rows?.slice(0, 5)
  const saved = visibleStudioSections(can).some((s) => s.id === 'kaydedilenler')
  // Süren işler önce, sonra hatalılar, sonra en yeni bitenler
  const rank = (t: GorevTask) => (t.status === 'running' ? 2 : t.status === 'failed' ? 1 : 0)
  const jobs = tasks ? [...tasks].sort((a, b) => rank(b) - rank(a) || b.startedAt - a.startedAt).slice(0, 5) : null
  const count = (st: GorevTask['status']) => (tasks ? tasks.filter((t) => t.status === st).length : null)
  return (
    <div className="flex flex-col gap-6 max-sm:gap-4">
      {visible ? (
        <StudioActions>
          {saved ? <Link href={STUDIO_SAVED_REELS_HREF} className={btn('secondary')}><Bookmark aria-hidden="true" /><span className="max-sm:hidden">Kaydedilen Reels</span></Link> : null}
          <Link href="/admin/video?sekme=projeler" className={btn('primary')}><FolderOpen aria-hidden="true" /> Projelerim</Link>
        </StudioActions>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={Loader2} tone="info" label="Süren üretim" value={count('running')} href="/admin/gorev-merkezi" />
        <Stat icon={AlertTriangle} tone="err" label="Hatalı üretim" value={count('failed')} href="/admin/gorev-merkezi" />
        <Stat icon={CheckCircle2} tone="ok" label="Tamamlanan" value={count('done')} href="/admin/gorev-merkezi" />
        <Stat icon={FilePen} tone="warn" label="Taslak proje" value={rows ? rows.filter((r) => r.status === 'draft').length : null} href="/admin/video?sekme=projeler" />
      </div>

      <Panel
        title={<h2 className="st-h2 flex items-center gap-2"><Plus className="h-[18px] w-[18px] text-[rgb(var(--color-brand))]" aria-hidden="true" />Yeni içerik</h2>}
        action={<button type="button" onClick={openCreate} className="st-link">Tüm türler <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>}
        bodyClassName="space-y-3"
      >
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-3 2xl:grid-cols-6">
          {cards.map(([id, title, desc, cover]) => (
            <Link key={id} href={items.get(id)!} prefetch={false} className="st-quick group max-sm:gap-2 max-sm:pr-2" title={desc}>
              <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-md bg-[rgb(var(--st-navy))] max-sm:h-8 max-sm:w-8">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/media-studio/kapak/${cover}.jpg`} alt="" width={112} height={112} className="absolute inset-0 h-full w-full object-cover" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-bold leading-5 text-[rgb(var(--color-text))] max-sm:line-clamp-2 max-sm:whitespace-normal max-sm:text-[13px] max-sm:leading-4">{title}</span>
                <span className="st-meta block truncate max-sm:hidden">{desc}</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-[rgb(var(--color-brand))] transition-transform group-hover:translate-x-0.5 max-sm:hidden" aria-hidden="true" />
            </Link>
          ))}
        </div>
        {tools.length || items.has('ses') ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-[rgb(var(--border-subtle))] pt-3">
            <span className="st-meta mr-1 font-semibold max-sm:w-full">Özel araçlar</span>
            {tools.map(([id, title, Icon]) => (
              <Link key={id} href={items.get(id)!} prefetch={false} className="st-chip">
                <Icon aria-hidden="true" className="h-4 w-4 text-[rgb(var(--color-brand))]" /> {title}
              </Link>
            ))}
            {items.has('ses') ? (
              <Link href="/admin/ai-studyo?tur=muzik" prefetch={false} className="st-chip"><Music aria-hidden="true" className="h-4 w-4 text-[rgb(var(--color-brand))]" /> Müzik</Link>
            ) : null}
          </div>
        ) : null}
      </Panel>

      <div className="grid items-start gap-6 max-sm:gap-4 xl:grid-cols-2">
        <Panel title="Devam eden üretimler" action={<Link href="/admin/gorev-merkezi" className="st-link" aria-label="Görev Merkezi'nde tümü">Tümü <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>} bodyClassName="p-0">
          {error && !jobs ? <ErrorState compact text={error} onRetry={() => void load()} /> : !jobs ? <Lines /> : !jobs.length ? (
            <EmptyState compact icon={Clapperboard} title="Süren üretim yok" text="Son 24 saatte başlattığınız üretimler burada görünür." />
          ) : (
            <ul>{jobs.map((t) => <TaskLine key={t.id} t={t} />)}</ul>
          )}
        </Panel>
        <Panel title="Son projeler" action={<button type="button" onClick={goProjects} className="st-link">Tümü <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>} bodyClassName="p-0">
          {!recent ? <Lines /> : !recent.length ? (
            loadError ? <ErrorState compact text={loadError} onRetry={onReload} /> : <EmptyState compact icon={FolderOpen} title="Henüz projeniz yok" text="Oluşturduğunuz kurgu ve AI video projeleri burada görünür." action={<button type="button" onClick={onCreate} className={btn('secondary', 'sm')}>Boş proje aç</button>} />
          ) : (
            <ul>
              {recent.map((r) => {
                const [label, tone] = PROJECT_STATUS[r.status]
                return (
                  <li key={r.key} className="flex items-center gap-3 border-b border-[rgb(var(--border-subtle))] px-4 py-3 last:border-b-0">
                    <button type="button" onClick={() => onOpen(r)} aria-hidden="true" tabIndex={-1} className="shrink-0 max-sm:hidden"><Thumb src={r.cover} icon={Film} className="h-12 w-[72px] rounded-lg" /></button>
                    <div className="min-w-0 flex-1">
                      <button type="button" onClick={() => onOpen(r)} className="st-h3 block max-w-full truncate text-left hover:underline">{r.title}</button>
                      <p className="mt-1 flex min-w-0 items-center gap-2"><Pill tone={tone}>{label}</Pill><span className="st-meta truncate">{r.kind === 'story' ? 'AI video' : 'Video kurgu'} · {dateTr(r.updatedAt)}</span></p>
                    </div>
                    <OverflowMenu label={`${r.title} işlemleri`} items={[{ label: 'Devam et', icon: Film, onSelect: () => onOpen(r) }, { label: 'Projelerimde göster', icon: FolderOpen, onSelect: goProjects }]} />
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>
      </div>

      {saved ? <SavedReelsStrip visible={visible} /> : null}
    </div>
  )
}
