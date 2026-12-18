'use client'

/** GENEL BAKIŞ — üretim kartları, özel araçlar, son projeler ve süren üretimler. Bütün kayıtlar gerçektir. */
import Link from 'next/link'
import { ArrowRight, Bookmark, Calendar, Clapperboard, Cpu, Film, FolderOpen, ListOrdered, ListVideo, Megaphone, Mic, Music, Trophy, type LucideIcon } from 'lucide-react'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { STUDIO_SAVED_REELS_HREF, visibleCreateGroups, visibleStudioSections, type StudioCreateId } from '@/media-studio/studioNav'
import { currentStepLabel } from '@/lib/jobs/gorevFilter'
import { overallProgress } from '@/lib/jobs/jobSteps'
import type { GorevTask } from '@/lib/jobs/gorevTypes'
import type { ProjectRow } from '@/components/admin/video/ProjectLibrary'
import { useStudioShell } from '../shell/StudioShellContext'
import { StudioActions } from '../shell/StudioActions'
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
    <li className="flex items-center gap-4 border-b border-[rgb(var(--border-subtle))] px-4 py-3 last:border-b-0">
      <Thumb icon={taskIcon(t)} className="h-14 w-20 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1">
        <Link href={t.href} className="st-h3 block truncate hover:underline">{title}</Link>
        <p className="st-meta truncate">{t.label}{t.status === 'running' ? ` · ${currentStepLabel(t)}` : ''}</p>
        {t.status === 'running' ? (
          <div className="mt-1.5 flex items-center gap-3">
            <Progress value={pct} label={`${title} ilerlemesi`} />
            <span className="w-10 text-right text-[13px] font-semibold tabular-nums">%{pct}</span>
          </div>
        ) : null}
        {t.status === 'failed' && t.error ? <p className="truncate text-[13px] text-[rgb(var(--st-err))]">{t.error}</p> : null}
      </div>
      {t.status === 'running' ? null : <Pill tone={tone}>{label}</Pill>}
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

export function DashboardV2({ visible, rows, loadError, onReload, onOpen, onCreate, goProjects }: { visible: boolean; rows: ProjectRow[] | null; loadError: string | null; onReload: () => void; onOpen: (r: ProjectRow) => void; onCreate: () => void; goProjects: () => void }) {
  const { can } = useCmsAuth()
  const { openCreate } = useStudioShell()
  const { tasks, error, load } = useGorevTasks(visible)
  const items = new Map(visibleCreateGroups(can).flatMap((g) => g.items).map((i) => [i.id, i.href]))
  const cards = CARDS.filter(([id]) => items.has(id))
  const tools = TOOLS.filter(([id]) => items.has(id))
  const recent = rows?.slice(0, 5)
  const saved = visibleStudioSections(can).some((s) => s.id === 'kaydedilenler')
  // Süren işler önce, sonra en yeni bitenler
  const jobs = tasks ? [...tasks].sort((a, b) => Number(b.status === 'running') - Number(a.status === 'running') || b.startedAt - a.startedAt).slice(0, 5) : null
  return (
    <div className="flex flex-col gap-6">
      {visible ? (
        <StudioActions>
          {saved ? <Link href={STUDIO_SAVED_REELS_HREF} className={btn('secondary')}><Bookmark aria-hidden="true" /> Kaydedilen Reels</Link> : null}
          <Link href="/admin/video?sekme=projeler" className={btn('primary')}><FolderOpen aria-hidden="true" /> Projelerim</Link>
        </StudioActions>
      ) : null}

      <Panel title="İçerik oluştur" bodyClassName="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map(([id, title, desc, cover]) => (
          <Link key={id} href={items.get(id)!} prefetch={false} className="st-tile group flex min-h-[148px] rounded-xl max-sm:min-h-[120px]">
            <span className="relative w-[52%] shrink-0 overflow-hidden bg-[rgb(var(--st-navy))]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/media-studio/kapak/${cover}.jpg`} alt="" width={640} height={480} className="absolute inset-0 h-full w-full object-cover" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col p-4 max-sm:p-3">
              <span className="text-[16px] font-bold leading-5 text-[rgb(var(--color-text))]">{title}</span>
              <span className="st-meta mt-1.5 line-clamp-3">{desc}</span>
              <ArrowRight className="mt-auto h-5 w-5 self-end text-[rgb(var(--color-brand))] transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </span>
          </Link>
        ))}
      </Panel>

      {saved ? <SavedReelsStrip visible={visible} /> : null}

      <Panel title="Özel üretim araçları" action={<button type="button" onClick={openCreate} className="st-link">Tümü <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>} bodyClassName="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {tools.map(([id, title, Icon]) => (
          <Link key={id} href={items.get(id)!} prefetch={false} className="st-btn st-btn-secondary h-12 min-w-0 flex-auto px-3 max-sm:justify-start">
            <Icon aria-hidden="true" className="text-[rgb(var(--color-brand))]" /> {title}
          </Link>
        ))}
        {items.has('ses') ? (
          <Link href="/admin/ai-studyo?tur=muzik" prefetch={false} className="st-btn st-btn-secondary h-12 min-w-0 flex-auto px-3 max-sm:justify-start"><Music aria-hidden="true" className="text-[rgb(var(--color-brand))]" /> Müzik</Link>
        ) : null}
      </Panel>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel title="Son projeler" action={<button type="button" onClick={goProjects} className="st-link">Tümü <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>} bodyClassName="p-0">
          {!recent ? <Lines /> : !recent.length ? (
            loadError ? <ErrorState compact text={loadError} onRetry={onReload} /> : <EmptyState compact icon={FolderOpen} title="Henüz projeniz yok" text="Oluşturduğunuz kurgu ve AI video projeleri burada görünür." action={<button type="button" onClick={onCreate} className={btn('secondary', 'sm')}>Boş proje aç</button>} />
          ) : (
            <ul>
              {recent.map((r) => {
                const [label, tone] = PROJECT_STATUS[r.status]
                return (
                  <li key={r.key} className="flex items-center gap-4 border-b border-[rgb(var(--border-subtle))] px-4 py-3 last:border-b-0">
                    <button type="button" onClick={() => onOpen(r)} aria-hidden="true" tabIndex={-1} className="shrink-0"><Thumb src={r.cover} icon={Film} className="h-14 w-20 rounded-lg" /></button>
                    <div className="min-w-0 flex-1">
                      <button type="button" onClick={() => onOpen(r)} className="st-h3 block max-w-full truncate text-left hover:underline">{r.title}</button>
                      <p className="mt-1 flex items-center gap-2"><span className="st-meta truncate">{r.kind === 'story' ? 'AI video' : 'Video kurgu'}</span><Pill tone={tone}>{label}</Pill></p>
                    </div>
                    <div className="st-meta shrink-0 text-right max-sm:hidden"><span className="block text-[12px]">Son düzenleme</span>{dateTr(r.updatedAt)}</div>
                    <OverflowMenu label={`${r.title} işlemleri`} items={[{ label: 'Devam et', icon: Film, onSelect: () => onOpen(r) }, { label: 'Projelerimde göster', icon: FolderOpen, onSelect: goProjects }]} />
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>
        <Panel title="Devam eden üretimler" action={<Link href="/admin/gorev-merkezi" className="st-link">Tümü <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>} bodyClassName="p-0">
          {error && !jobs ? <ErrorState compact text={error} onRetry={() => void load()} /> : !jobs ? <Lines /> : !jobs.length ? (
            <EmptyState compact icon={Clapperboard} title="Süren üretim yok" text="Son 24 saatte başlattığınız üretimler burada görünür." />
          ) : (
            <ul>{jobs.map((t) => <TaskLine key={t.id} t={t} />)}</ul>
          )}
        </Panel>
      </div>
    </div>
  )
}
