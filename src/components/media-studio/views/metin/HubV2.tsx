'use client'

/** Eski Video Merkezi (?eski=1): başlangıçlar ve AI video projeleri. */
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronRight, FileText, Film, ListVideo, Newspaper, Scissors, Upload, type LucideIcon } from 'lucide-react'
import { STYLE_THEME, type StoryProject } from '@/lib/story/storyProject'
import { STUDIO_CONTENT } from '../../shell/layout'
import { EmptyState, ErrorState, Pill, SearchInput, Segmented, Skeleton, Thumb } from '../../ui'
import { dateTr, PROJECT_STATUS } from '../taskMeta'

type Start = 'news' | 'text' | 'upload' | 'digest' | 'cut'
const STARTS: ReadonlyArray<[Start, string, string, LucideIcon]> = [
  ['news', 'Haberden video', 'Haberi seçin, AI anlatımı yazsın.', Newspaper],
  ['text', 'Metinden video', 'Konu ya da hazır metin yazın.', FileText],
  ['upload', 'Kendi videonuz', 'Videoyu yükleyin, şablon seçin.', Upload],
  ['digest', 'Günün bülteni', 'Birkaç haberi tek videoda toplayın.', ListVideo],
  ['cut', 'Video kes ve böl', 'Uzun videoyu parçalara ayırın.', Scissors],
]
const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-4'

export function HubV2(c: { projects: StoryProject[] | null; loadError: string | null; retry: () => void; statusOf: (p: StoryProject) => 'ready' | 'draft' | 'error'; onStart: (s: Start) => void; onOpen: (id: string) => void }) {
  const [filter, setFilter] = useState<'all' | 'draft' | 'ready'>('all')
  const [q, setQ] = useState('')
  const list = useMemo(() => {
    const n = q.trim().toLocaleLowerCase('tr-TR')
    return (c.projects ?? []).filter((p) => (filter === 'all' || c.statusOf(p) === filter) && (!n || p.title.toLocaleLowerCase('tr-TR').includes(n)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.projects, filter, q])
  return (
    <div className={STUDIO_CONTENT}>
      <section aria-labelledby="hub-start" className="mb-8">
        <h2 id="hub-start" className="st-h2 mb-3">Yeni video</h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
          {STARTS.map(([id, label, text, Icon]) => (
            <button key={id} type="button" onClick={() => c.onStart(id)} className="st-tile flex items-center gap-3 p-4 text-left">
              <Icon className="h-5 w-5 shrink-0 text-[rgb(var(--color-brand))]" aria-hidden="true" />
              <span className="min-w-0 flex-1"><span className="st-h3 block">{label}</span><span className="st-meta block">{text}</span></span>
              <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>
      <section aria-labelledby="hub-list">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 id="hub-list" className="st-h2 mr-auto">AI video projeleri</h2>
          <SearchInput value={q} onChange={setQ} placeholder="Projelerde ara" className="w-64 max-sm:w-full" />
          <Segmented label="Durum" value={filter} onChange={setFilter} options={[{ id: 'all', label: 'Tümü' }, { id: 'draft', label: 'Taslak' }, { id: 'ready', label: 'Hazır' }]} />
        </div>
        {c.projects === null ? (
          <div className={GRID}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-56" />)}</div>
        ) : c.loadError ? (
          <ErrorState title="Projeler yüklenemedi" text={c.loadError} onRetry={c.retry} />
        ) : !list.length ? (
          <EmptyState icon={Film} title="Proje bulunamadı" text={c.projects.length ? 'Aramayı ya da durumu değiştirin.' : 'Yukarıdan yeni bir video başlatın.'} />
        ) : (
          <ul className={GRID}>
            {list.map((p) => {
              const [label, tone] = PROJECT_STATUS[c.statusOf(p)]
              return (
                <li key={p.id}>
                  <button type="button" onClick={() => c.onOpen(p.id)} className="st-tile flex h-full w-full flex-col text-left">
                    <Thumb src={p.render.coverUrl ?? p.assets.find((a) => a.previewUrl)?.previewUrl} icon={Film} className="h-36 w-full" />
                    <span className="flex flex-1 flex-col gap-2 p-3">
                      <span className="line-clamp-2 text-[14px] font-semibold leading-5">{p.title}</span>
                      <span className="st-meta mt-auto">{STYLE_THEME[p.style]?.label ?? p.style} · {p.format === 'horizontal' ? 'Yatay' : 'Dikey'} · {p.targetMin ?? 1} dk</span>
                      <span className="flex items-center justify-between gap-2"><Pill tone={tone}>{label}</Pill><span className="text-[12px] text-[rgb(var(--color-muted))]">{dateTr(p.updatedAt)}</span></span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      <p className="mt-8 text-[13px]"><Link href="/admin/media-studio/reels" className="st-link">Eski Reels Stüdyosu</Link></p>
    </div>
  )
}
