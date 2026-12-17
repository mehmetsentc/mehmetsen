'use client'

/** «Metinden video» sekmesi: kayıtlı projeler ve yeni videoya geçiş. Düzenleme /admin/video ekranındadır (aynı storyProjects kayıtları). */
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, FileText, Newspaper, Plus, SearchX, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { foldTr } from '@/lib/reels/templateGallery'
import { renderKeyFor, STYLE_THEME, type StoryProject, type StoryStyle } from '@/lib/story/storyProject'
import { btn, Button, EmptyState, ErrorState, IconButton, Pill, SearchInput, Segmented, Skeleton, Thumb, type Tone } from '../../ui'
import { whenTr } from './parts'

const NEW_HREF = '/admin/video?start=text'
type State = 'ready' | 'draft' | 'error'
const stateOf = (p: StoryProject): State => (p.render.status === 'ready' && p.render.key === renderKeyFor(p) ? 'ready' : p.render.status === 'failed' ? 'error' : 'draft')
const STATE: Record<State, [string, Tone]> = { ready: ['Hazır', 'ok'], draft: ['Taslak', 'neutral'], error: ['Hata', 'err'] }
const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4'
interface Hit { newsId: string; title: string; category: string; city: string | null; imageUrl: string | null }

export function StoryTabV2({ newsId, style, onClearNews }: { newsId: string | null; style: StoryStyle | null; onClearNews: () => void }) {
  const [list, setList] = useState<StoryProject[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [news, setNews] = useState<Hit | null>(null)
  const [q, setQ] = useState('')
  const [at, setAt] = useState<'all' | State>('all')
  const load = useCallback(async () => {
    setError(null)
    const r = await reelsCall<{ projects: StoryProject[] }>('GET', '/api/admin/social/story-projects')
    setList(r.ok ? r.data.projects : [])
    if (!r.ok) setError(r.error)
  }, [])
  useEffect(() => void load(), [load])
  useEffect(() => {
    setNews(null)
    if (newsId) void reelsCall<{ items: Hit[] }>('GET', `/api/admin/social/reels/news?ids=${encodeURIComponent(newsId)}`).then((r) => r.ok && setNews(r.data.items[0] ?? null))
  }, [newsId])
  const shown = (list ?? []).filter((p) => (at === 'all' || stateOf(p) === at) && foldTr(p.title).includes(foldTr(q)))
  const count = (s: State) => (list ?? []).filter((p) => stateOf(p) === s).length

  return (
    <div className="space-y-4">
      {newsId ? (
        <section aria-label="Seçili haber" className="st-panel flex flex-wrap items-center gap-3 p-3">
          <Thumb src={news?.imageUrl} icon={Newspaper} className="h-14 w-[76px] shrink-0 rounded-md" />
          <div className="min-w-0 flex-1 basis-56">
            <p className="line-clamp-2 text-[15px] font-semibold leading-5">{news?.title ?? 'Seçili haber'}</p>
            <p className="st-meta">{[news?.category, news?.city, style ? `Video türü: ${STYLE_THEME[style].label}` : null].filter(Boolean).join(' · ')}</p>
          </div>
          <div className="flex items-center gap-2 max-sm:w-full">
            <Link href={`/admin/video?news=${encodeURIComponent(newsId)}${style ? `&style=${style}` : ''}`} className={cn(btn('primary'), 'max-sm:flex-1')}>Bu haberle devam et <ArrowRight aria-hidden="true" /></Link>
            <IconButton icon={X} label="Haber seçimini kaldır" onClick={onClearNews} />
          </div>
          {style && style !== 'haber' ? <p className="st-meta w-full">Açılan ekranda video türünü yeniden «{STYLE_THEME[style].label}» olarak seçin.</p> : null}
        </section>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="st-h2 mr-auto">Metinden video projeleri</h2>
        {list?.length ? (
          <>
            <Segmented label="Durum" value={at} onChange={setAt} options={[{ id: 'all', label: 'Tümü' }, { id: 'draft', label: 'Taslak', count: count('draft') }, { id: 'ready', label: 'Hazır', count: count('ready') }, { id: 'error', label: 'Hata', count: count('error') }]} />
            <SearchInput value={q} onChange={setQ} placeholder="Projelerde ara" label="Projelerde ara" className="w-56 max-sm:w-full" />
          </>
        ) : null}
        {list?.length ? <Link href={NEW_HREF} className={cn(btn(newsId ? 'secondary' : 'primary'), 'max-sm:w-full')}><Plus aria-hidden="true" /> Yeni video</Link> : null}
      </div>
      {list === null ? (
        <div aria-busy="true" className={GRID}>{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[232px]" />)}</div>
      ) : error ? (
        <ErrorState title="Projeler açılamadı" text={error} onRetry={() => (setList(null), void load())} />
      ) : !list.length ? (
        <div className="st-panel"><EmptyState icon={FileText} title="Henüz proje yok" text="Bir konu ya da hazır metin yazın; AI anlatımı hazırlar ve sahnelere böler." action={<Link href={NEW_HREF} className={btn(newsId ? 'secondary' : 'primary')}><Plus aria-hidden="true" /> Yeni video</Link>} /></div>
      ) : !shown.length ? (
        <EmptyState icon={SearchX} title="Sonuç yok" text="Aramayı ya da durumu değiştirin." action={<Button onClick={() => (setQ(''), setAt('all'))}>Süzmeyi temizle</Button>} />
      ) : (
        <ul className={GRID}>
          {shown.map((p) => {
            const s = stateOf(p)
            return (
              <li key={p.id}>
                <Link href={`/admin/video?p=${encodeURIComponent(p.id)}`} aria-label={`${p.title}: aç`} className="st-tile flex h-full w-full flex-col text-left">
                  <Thumb src={p.render.coverUrl ?? p.assets.find((a) => a.previewUrl)?.previewUrl} icon={FileText} className="h-36 w-full" />
                  <span className="flex flex-1 flex-col gap-1.5 p-3">
                    <span className="line-clamp-2 text-[14px] font-semibold leading-5">{p.title}</span>
                    <span className="text-[12px] text-[rgb(var(--text-secondary))]">{STYLE_THEME[p.style]?.label ?? p.style} · {p.format === 'horizontal' ? 'Yatay' : 'Dikey'} · {p.targetMin ?? 1} dk</span>
                    <span className="mt-auto flex items-center justify-between gap-2 pt-1"><Pill tone={STATE[s][1]}>{STATE[s][0]}</Pill><span className="text-[12px] text-[rgb(var(--text-secondary))]">{whenTr(p.updatedAt)}</span></span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
