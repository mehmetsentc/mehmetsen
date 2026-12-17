'use client'

/** İNDİRİLENLER — bağlantıdan indirilen dosyalar: süzgeç listesi, arama, ızgara ya da liste. Durum ortak stüdyo oturumundadır. */
import Link from 'next/link'
import { CalendarDays, Clock3, FileClock, Film, Images, Layers, Pin, Send, SearchX, Download } from 'lucide-react'
import { statusLabel } from '@/media-studio/format'
import { visibleLibrary } from '@/media-studio/session'
import type { LibraryFilter, LibraryItem, LibrarySort } from '@/media-studio/types'
import { useStudio } from '@/media-studio/useStudio'
import { StudioActions } from '../../shell/StudioActions'
import { useStudioActions } from '../../studioActions'
import { useStudioLinks } from '../../studioLinks'
import { useStudioReveal } from '../../useStudioReveal'
import { Button, EmptyState, Pill, SearchInput, Skeleton, Thumb } from '../../ui'
import { NewLinkButton, STATUS_TONE } from './JobsV2'
import { PlaceRail, ViewSwitch, type Place } from './parts'

const PLACES: Array<Place<LibraryFilter>> = [
  { id: 'all', label: 'Tüm indirilenler', icon: Layers },
  { id: 'video', label: 'Videolar', icon: Film, group: 'Tür' },
  { id: 'images', label: 'Görseller', icon: Images },
  { id: 'today', label: 'Bugün', icon: CalendarDays, group: 'Durum' },
  { id: 'draft', label: 'Taslak', icon: FileClock },
  { id: 'imported', label: 'Habere aktarılan', icon: Send },
  { id: 'saved', label: 'Saklanan', icon: Pin },
  { id: 'expiring', label: 'Süresi dolacak', icon: Clock3 },
]
const kindOf = (i: LibraryItem) => [i.flags.includes('video') && 'Video', i.flags.includes('images') && 'Görsel'].filter(Boolean).join(' + ') || 'Dosya'

export function DownloadsV2() {
  const s = useStudio()
  const actions = useStudioActions()
  const links = useStudioLinks()
  const ready = useStudioReveal()
  const items = visibleLibrary(s)
  const cover = (i: LibraryItem) => {
    const w = s.workspaces.find((x) => x.id === i.workspaceId)
    return w?.images.find((x) => x.cover)?.publicUrl ?? w?.images[0]?.publicUrl ?? s.jobs.find((j) => j.workspaceId === i.workspaceId)?.thumbUrl
  }
  const places = PLACES.map((p) => ({ ...p, count: p.id === 'all' ? s.library.length : s.library.filter((i) => i.flags.includes(p.id as LibraryItem['flags'][number])).length }))
  const filtered = s.libraryFilter !== 'all' || Boolean(s.libraryQuery)
  const icon = (i: LibraryItem) => (i.flags.includes('video') ? Film : Images)
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-6">
      <StudioActions><NewLinkButton primary /></StudioActions>
      <PlaceRail label="İndirilenleri süz" places={places} value={s.libraryFilter} onChange={(v) => actions.setLibrary({ libraryFilter: v })} />
      <section aria-label="İndirilen dosyalar" className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <SearchInput value={s.libraryQuery} onChange={(v) => actions.setLibrary({ libraryQuery: v })} placeholder="Başlık ya da kaynak ara" className="w-full sm:w-72" />
          <select aria-label="Sıralama" value={s.librarySort} onChange={(e) => actions.setLibrary({ librarySort: e.target.value as LibrarySort })} className="st-input w-auto"><option value="newest">En yeni</option><option value="oldest">En eski</option><option value="size">Boyuta göre</option><option value="name">Ada göre</option></select>
          <ViewSwitch value={s.libraryView} onChange={(v) => actions.setLibrary({ libraryView: v })} />
        </div>
        {!ready ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[230px]" />)}</div>
        ) : !items.length ? (
          <div className="st-panel">
            {filtered && s.library.length ? <EmptyState icon={SearchX} title="Eşleşen dosya yok" text="Aramayı ya da süzgeci değiştirin." action={<Button size="sm" onClick={() => actions.setLibrary({ libraryFilter: 'all', libraryQuery: '' })}>Süzgeçleri temizle</Button>} /> : <EmptyState icon={Download} title="Henüz indirilen dosya yok" text="Bağlantıdan indirdiğiniz video ve görseller burada toplanır." action={<NewLinkButton />} />}
          </div>
        ) : s.libraryView === 'grid' ? (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-4 max-sm:grid-cols-2 max-sm:gap-3">
            {items.map((i) => (
              <li key={i.id} className="min-w-0">
                <Link prefetch={false} href={links.workspace(i.workspaceId)} className="st-tile block rounded-xl">
                  <Thumb src={cover(i)} icon={icon(i)} className="aspect-video w-full"><span className="absolute bottom-2 left-2 rounded bg-black/70 px-1.5 py-0.5 text-[12px] font-semibold text-white">{kindOf(i)}</span></Thumb>
                  <span className="block p-3">
                    <span className="st-h3 line-clamp-2">{i.title}</span>
                    <span className="st-meta mt-0.5 block truncate">{i.source}</span>
                    <span className="mt-2 flex flex-wrap items-center justify-between gap-2"><Pill tone={STATUS_TONE[i.status]}>{statusLabel(i.status)}</Pill><span className="st-meta">{i.sizeLabel}</span></span>
                    <span className="st-meta mt-2 block truncate text-[12px]">{i.retentionLabel}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="st-panel overflow-hidden">
            <table className="w-full table-fixed text-left text-[14px]">
              <thead className="text-[13px] text-[rgb(var(--color-muted))] [&_th]:h-10 [&_th]:px-3 [&_th]:font-medium"><tr><th className="!pl-4">Ad</th><th className="w-24 max-xl:hidden">Tür</th><th className="w-24 max-sm:hidden">Boyut</th><th className="w-36 max-2xl:hidden">Tarih</th><th className="w-36 max-[1399px]:hidden">Saklama</th><th className="w-32 max-sm:hidden">Durum</th></tr></thead>
              <tbody className="[&_td]:px-3 [&_td]:py-2.5">
                {items.map((i) => (
                  <tr key={i.id} className="border-t border-[rgb(var(--border-subtle))] hover:bg-[rgb(var(--bg-subtle))]">
                    <td className="!pl-4"><Link prefetch={false} href={links.workspace(i.workspaceId)} className="flex min-w-0 items-center gap-3"><Thumb src={cover(i)} icon={icon(i)} className="h-11 w-[78px] shrink-0 rounded-lg" /><span className="min-w-0"><span className="st-h3 block truncate hover:underline">{i.title}</span><span className="st-meta block truncate">{i.source}</span><span className="mt-1 block sm:hidden"><Pill tone={STATUS_TONE[i.status]}>{statusLabel(i.status)}</Pill></span></span></Link></td>
                    <td className="max-xl:hidden">{kindOf(i)}</td>
                    <td className="tabular-nums max-sm:hidden">{i.sizeLabel}</td>
                    <td className="truncate text-[rgb(var(--color-muted))] max-2xl:hidden">{i.createdLabel}</td>
                    <td className="truncate text-[rgb(var(--color-muted))] max-[1399px]:hidden">{i.retentionLabel}</td>
                    <td className="max-sm:hidden"><Pill tone={STATUS_TONE[i.status]}>{statusLabel(i.status)}</Pill></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
