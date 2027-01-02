'use client'

/**
 * BAŞLANGIÇ («Üretim merkeziniz», Master Talimat s.6) — tek ortak başlangıç, dört ana tür, dört durum ve son projeler.
 * Sayılar gerçek listelerden gelir; okunamayan ya da burada ölçülmeyen değer «—» yazılır (0 değil).
 */
import Link from 'next/link'
import { ArrowRight, FolderOpen } from 'lucide-react'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { useIsMobileAdminViewport } from '@/hooks/useIsMobileAdminViewport'
import { MobileStudioHome } from '@/components/admin/mobile/MobileStudioHome'
import { STUDIO_JOBS_HREF, STUDIO_SAVED_REELS_HREF, visibleCreateGroups, visibleStudioSections, type StudioCreateId } from '@/media-studio/studioNav'
import type { ProjectRow } from '@/components/admin/video/ProjectLibrary'
import { useStudioShell } from '../shell/StudioShellContext'
import { btn, Button, EmptyState, ErrorState, Note, Pill, Skeleton } from '../ui'
import { KindThumb } from '../ui/kind'
import { KIND_META } from '../projects/projectIndex'
import { KIND_ICON } from './ProjectsV2'
import { useOtherProjects } from '../projects/useOtherProjects'
import { useGorevTasks } from './useGorevTasks'
import { PROJECT_STATUS, dateTr } from './taskMeta'

const CARDS: ReadonlyArray<[id: StudioCreateId, title: string, desc: string]> = [
  ['reels', 'Reels / Shorts', 'Haber → dikey video'],
  ['kurgu', 'Video kurgu', 'Zaman çizelgesi'],
  ['haber-karti', 'Görsel / post', 'Sosyal tasarım'],
  ['avatar', 'AI sunucu', 'Onaylı sunum'],
]
const tile = 'st-panel flex min-w-0 flex-col gap-1 p-4 transition-colors hover:border-[rgb(var(--st-control))]'
const NEXT: Record<ProjectRow['status'], string> = { draft: 'Düzenle', ready: 'Aç', error: 'Kontrol et' }

export function DashboardV2({ visible, rows, loadError, onReload, onOpen, onCreate, goProjects }: { visible: boolean; rows: ProjectRow[] | null; loadError: string | null; onReload: () => void; onOpen: (r: ProjectRow) => void; onCreate: () => void; goProjects: () => void }) {
  const { can } = useCmsAuth()
  const { openCreate } = useStudioShell()
  const isPhone = useIsMobileAdminViewport() === true
  const { tasks, error } = useGorevTasks(visible)
  const items = new Map(visibleCreateGroups(can).flatMap((g) => g.items).map((i) => [i.id, i.href]))
  const cards = CARDS.filter(([id]) => items.has(id))
  const saved = visibleStudioSections(can).some((s) => s.id === 'kaydedilenler')
  // Diğer stüdyoların kayıtları burada okunmaz (okuma maliyeti); Projeler açıldıysa sayıya katılır, açılmadıysa «+» en az demektir
  const other = useOtherProjects(false).rows
  const projects = (st: ProjectRow['status']) => (rows ? `${rows.filter((r) => r.status === st).length + (other?.filter((r) => r.status === st).length ?? 0)}${other ? '' : '+'}` : '—')
  const count = (list: Array<{ status: string }> | null, st: string) => list?.filter((x) => x.status === st).length ?? '—'
  const failed = tasks?.filter((t) => t.status === 'failed').length ?? 0
  const stats: Array<[title: string, value: number | string, hint: string, href: string]> = [
    ['Taslaklar', projects('draft'), 'devam et', '/admin/video?sekme=projeler&durum=taslak'],
    ['Üretimde', count(tasks, 'running'), 'sırayı gör', `${STUDIO_JOBS_HREF}&durum=suren`],
    // Bekleyen denetim sayısı ayrı bir uçtan okunmaz: sayı uydurulmaz, kart gerçek listeye götürür
    ...(saved ? [['İnceleme', '—', 'denetim', STUDIO_SAVED_REELS_HREF] as [string, string, string, string]] : []),
    ['Tamamlanan', projects('ready'), 'arşiv', '/admin/video?sekme=projeler&durum=tamam'],
  ]
  if (isPhone) return <MobileStudioHome rows={rows} loadError={loadError} onReload={onReload} onOpen={onOpen} goProjects={goProjects} tasks={tasks} tasksError={error} />
  return (
    <div className="mobile-touch flex flex-col gap-4">
      <section className="st-panel flex flex-wrap items-center gap-4 px-5 py-4">
        <div className="min-w-0 flex-1 basis-72">
          <h2 className="st-h2">Bir haber, fikir veya varlık seçin</h2>
          <p className="st-meta mt-1">AI planı oluşturur; editör onaylar, üretim kontrollü başlar.</p>
        </div>
        <Button variant="primary" onClick={openCreate}>Üretime başla</Button>
      </section>

      {cards.length ? (
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {cards.map(([id, title, desc]) => (
            <li key={id} className="flex"><Link href={items.get(id)!} prefetch={false} className={`${tile} w-full`}><span className="st-h3">{title}</span><span className="st-meta">{desc}</span></Link></li>
          ))}
        </ul>
      ) : null}
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([title, value, hint, href]) => (
          <li key={title} className="flex"><Link href={href} prefetch={false} className={`${tile} w-full`}><span className="st-h3">{title}</span><span className="st-meta"><b className="text-[15px] tabular-nums text-[rgb(var(--color-text))]">{value}</b> • {hint}</span></Link></li>
        ))}
      </ul>

      {failed ? <Note tone="err"><div className="flex flex-wrap items-center gap-3"><span className="min-w-0 flex-1 font-semibold">Son 24 saatte {failed} üretim hata verdi</span><Link href={`${STUDIO_JOBS_HREF}&durum=hata`} className={btn('secondary', 'sm')}>Nedenini gör</Link></div></Note> : null}
      {error && !tasks ? <Note tone="warn">Üretim sayıları okunamadı: {error}</Note> : null}

      <section aria-labelledby="son-projeler">
        <div className="mb-2 mt-1 flex items-center gap-3">
          <h2 id="son-projeler" className="st-h2 flex-1">Son projeler</h2>
          <button type="button" onClick={goProjects} className="st-link">Tüm projeler <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
        </div>
        <div className="st-panel overflow-hidden">
          {!rows ? <div className="space-y-3 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div> : !rows.length ? (
            loadError ? <ErrorState text={loadError} onRetry={onReload} /> : <EmptyState icon={FolderOpen} title="Henüz projeniz yok" text="Kurgu ve AI video projeleri ilk kayıttan sonra burada listelenir." action={<Button size="sm" onClick={onCreate}>Boş proje aç</Button>} />
          ) : (
            <table className="st-table">
              <thead><tr><th scope="col">Proje</th><th scope="col" className="max-sm:hidden">Tür</th><th scope="col">Durum</th><th scope="col" className="max-md:hidden">Son değişiklik</th><th scope="col">Son işlem</th></tr></thead>
              <tbody>
                {rows.slice(0, 8).map((r) => {
                  const [label, tone] = PROJECT_STATUS[r.status]
                  return (
                    <tr key={r.key}>
                      <td className="w-full max-w-0"><span className="flex items-center gap-3"><KindThumb compact src={r.cover} icon={KIND_ICON[r.kind]} color={KIND_META[r.kind].color} label={KIND_META[r.kind].label} className="h-9 w-14 shrink-0 rounded-md max-sm:hidden" /><button type="button" onClick={() => onOpen(r)} className="min-w-0 truncate text-left font-semibold text-[rgb(var(--color-text))] hover:underline">{r.title}</button></span></td>
                      <td className="whitespace-nowrap max-sm:hidden">{KIND_META[r.kind].label}</td>
                      <td><Pill tone={tone}>{label}</Pill></td>
                      <td className="whitespace-nowrap max-md:hidden">{dateTr(r.updatedAt)}</td>
                      <td><button type="button" onClick={() => onOpen(r)} className="st-link whitespace-nowrap" aria-label={`${r.title}: ${NEXT[r.status]}`}>{NEXT[r.status]}</button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  )
}
