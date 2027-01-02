'use client'

/** Stüdyo ana ekranı (telefon): dört başlangıç, son projeler ve son üretimler. Listeler masaüstüyle aynı kaynaktan gelir. */
import Link from 'next/link'
import { ChevronRight, Clapperboard, FolderOpen, LayoutTemplate, Scissors } from 'lucide-react'
import type { ProjectRow } from '@/components/admin/video/ProjectLibrary'
import { KIND_META } from '@/components/media-studio/projects/projectIndex'
import type { useGorevTasks } from '@/components/media-studio/views/useGorevTasks'
import { PROJECT_STATUS, TASK_STATUS, dateTr } from '@/components/media-studio/views/taskMeta'
import { STUDIO_JOBS_HREF } from '@/media-studio/studioNav'
import { cn } from '@/lib/utils'
import { M_CARD, M_SECONDARY, MSection } from './mobileUi'

const TILES = [
  ['/admin/video?start=news', Clapperboard, 'Hızlı stüdyo', 'Haberi videoya çevir'],
  ['/admin/video?olustur=cihaz', Scissors, 'Pro editör', 'Timeline ve katmanlar'],
  ['/admin/video?sekme=sablonlar', LayoutTemplate, 'Şablonlar', 'Formatlara göre'],
  ['/admin/videos', FolderOpen, 'Kütüphane', 'Medya ve çıktılar'],
] as const
const LINK = '-mr-2 flex min-h-11 items-center px-2 text-[14px] font-medium text-[rgb(var(--text-link))]'
const ROW = cn(M_CARD, 'flex min-h-[60px] w-full items-center gap-3 px-3 py-2.5 text-left active:bg-[rgb(var(--color-surface))]')

export function MobileStudioHome({ rows, loadError, onReload, onOpen, goProjects, tasks, tasksError }: { rows: ProjectRow[] | null; loadError: string | null; onReload: () => void; onOpen: (r: ProjectRow) => void; goProjects: () => void; tasks: ReturnType<typeof useGorevTasks>['tasks']; tasksError: string | null }) {
  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <div className="grid grid-cols-2 gap-2.5">
        {TILES.map(([href, Icon, title, desc]) => (
          <Link key={href} href={href} prefetch={false} className={cn(M_CARD, 'flex min-h-28 flex-col justify-center gap-1 p-3 active:bg-[rgb(var(--color-surface))]')}>
            <Icon aria-hidden className="h-6 w-6 text-[rgb(var(--text-link))]" />
            <span className="mt-1 text-[15px] font-semibold">{title}</span>
            <span className="text-[13px] text-[rgb(var(--color-muted))]">{desc}</span>
          </Link>
        ))}
      </div>
      <MSection title="Projelerim" action={<button type="button" onClick={goProjects} className={LINK}>Tümü</button>}>
        {rows?.length ? (
          <div className="space-y-2">
            {rows.slice(0, 4).map((r) => (
              <button key={r.key} type="button" onClick={() => onOpen(r)} className={ROW}>
                <span className="min-w-0 flex-1"><span className="line-clamp-2 text-[15px] font-medium">{r.title}</span><span className="block text-[13px] text-[rgb(var(--color-muted))]">{KIND_META[r.kind].label} · {PROJECT_STATUS[r.status][0]} · {dateTr(r.updatedAt)}</span></span>
                <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-[rgb(var(--color-muted))]" />
              </button>
            ))}
          </div>
        ) : loadError ? <div role="alert" className="text-[15px]"><p>Projeler okunamadı: {loadError}</p><button type="button" onClick={onReload} className={cn(M_SECONDARY, 'mt-3')}>Yeniden dene</button></div> : <p className="text-[15px] text-[rgb(var(--color-muted))]">{rows ? 'Henüz projen yok. Üstteki kartlardan birini seç.' : 'Projeler yükleniyor'}</p>}
      </MSection>
      <MSection title="Son üretimler" action={<Link href={STUDIO_JOBS_HREF} className={LINK}>Tümü</Link>}>
        {tasks?.length ? (
          <div className="space-y-2">
            {tasks.slice(0, 4).map((t) => (
              <Link key={t.id} href={STUDIO_JOBS_HREF} className={ROW}>
                <span className="min-w-0 flex-1"><span className="line-clamp-2 text-[15px] font-medium">{t.title ?? t.label}</span><span className={cn('block text-[13px]', t.status === 'failed' ? 'text-red-700 dark:text-red-300' : t.status === 'running' ? 'text-[rgb(var(--text-link))]' : 'text-[rgb(var(--color-muted))]')}>{t.label} · {TASK_STATUS[t.status][0]}</span></span>
                <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-[rgb(var(--color-muted))]" />
              </Link>
            ))}
          </div>
        ) : <p className="text-[15px] text-[rgb(var(--color-muted))]">{tasksError ? `Üretimler okunamadı: ${tasksError}` : tasks ? 'Son 24 saatte üretim yok.' : 'Üretimler yükleniyor'}</p>}
      </MSection>
    </div>
  )
}
