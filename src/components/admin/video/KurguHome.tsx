'use client'

/**
 * MEDYA-MERKEZI «Video Üret» — tek sayfa: ne üretmek istiyorsun kartları · özel stüdyolar · Projeler tablosu.
 * İç sol menü yok; sekmeler sayfanın üstünde (AdminSectionTabs · media).
 * Kurgu projeleri yeni editörde, AI (hikâye) projeleri kendi editöründe açılır. Eski ekranlar «Eski araçlar»da.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Calendar, Cpu, FileText, Film, ListOrdered, ListVideo, Loader2, Megaphone, Newspaper, Plus, Scissors, Search, Sparkles, Trash2, Upload, UserRound, Zap, LayoutGrid } from 'lucide-react'
import toast from 'react-hot-toast'
import { cn } from '@/lib/utils'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { auth } from '@/lib/firebase/auth'
import { ASPECT_LABEL, CLOSING_MS, renderKeyFor, timeline, type Aspect, type EditProject } from '@/lib/edit/editProject'
import { renderKeyFor as storyKeyFor, type StoryProject } from '@/lib/story/storyProject'
import { KURGU_API } from './KurguEditor'
import { TemplateGallerySection } from './TemplateGallerySection'
import { ReelsStudio } from '@/components/admin/social/ReelsStudio'

type Row = { kind: 'edit' | 'story'; id: string; title: string; cover: string | null; size: string; ms: number | null; status: 'ready' | 'draft' | 'error'; updatedAt: number }
type Start = 'news' | 'text' | 'digest'

const fmt = (ms: number | null) => {
  if (ms === null) return '—'
  const s = Math.round(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
const when = (t: number) => new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const STATUS = { ready: ['Hazır', 'text-emerald-700 bg-emerald-500/10 dark:text-emerald-300'], draft: ['Taslak', 'text-zinc-600 bg-zinc-500/15 dark:text-zinc-300'], error: ['Hata', 'text-red-700 bg-red-500/10 dark:text-red-300'] } as const

export function KurguHome(props: { onOpenEdit: (id: string, opts?: { media?: 'device' | 'library' }) => void; onOpenStory: (id: string) => void; onStart: (s: Start) => void }) {
  const [edits, setEdits] = useState<EditProject[] | null>(null)
  const [stories, setStories] = useState<StoryProject[] | null>(null)
  const [creating, setCreating] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [del, setDel] = useState<string | null>(null)
  /** SEKMELER: Ana sayfa (projeler, araçlar, şablonlar) · Hızlı Reels (haberden tek tıkla Reels) — ?sekme=reels */
  const [tab, setTab] = useState<'ana' | 'reels'>('ana')
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('sekme') === 'reels') setTab('reels')
  }, [])
  const goTab = (t: 'ana' | 'reels') => {
    setTab(t)
    const u = new URL(window.location.href)
    if (t === 'reels') u.searchParams.set('sekme', 'reels')
    else u.searchParams.delete('sekme')
    window.history.replaceState(window.history.state, '', u.toString())
  }

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([reelsCall<{ projects: EditProject[] }>('GET', KURGU_API), reelsCall<{ projects: StoryProject[] }>('GET', '/api/admin/social/story-projects')])
    setEdits(a.ok ? a.data.projects : [])
    setStories(b.ok ? b.data.projects : [])
    if (!a.ok) toast.error(a.error)
  }, [])
  useEffect(() => void load(), [load])

  const create = async (aspect: Aspect, media?: 'device' | 'library') => {
    setCreating(aspect + (media ?? ''))
    const r = await reelsCall<{ project: EditProject }>('POST', KURGU_API, { aspect, title: media === 'device' ? 'Kendi videom' : undefined })
    setCreating(null)
    if (!r.ok) return void toast.error(r.error)
    props.onOpenEdit(r.data.project.id, media ? { media } : undefined)
  }
  const remove = async (id: string) => {
    const token = (await auth.currentUser?.getIdToken()) ?? ''
    const res = await fetch(`${KURGU_API}/${id}`, { method: 'DELETE', credentials: 'same-origin', headers: { Authorization: `Bearer ${token}` } }).catch(() => null)
    setDel(null)
    if (!res?.ok) return void toast.error(((await res?.json().catch(() => null)) as { error?: string } | null)?.error ?? 'Silinemedi')
    setEdits((l) => (l ?? []).filter((p) => p.id !== id))
  }

  const rows = useMemo<Row[] | null>(() => {
    if (!edits || !stories) return null
    const a: Row[] = edits.map((p) => {
      const tl = timeline(p.clips)
      const cover = p.render.coverUrl ?? p.assets.find((x) => x.posterUrl)?.posterUrl ?? null
      return { kind: 'edit', id: p.id, title: p.title, cover, size: ASPECT_LABEL[p.aspect], ms: p.clips.length ? tl.total + (p.closing ? CLOSING_MS : 0) : null, status: p.render.status === 'ready' && p.render.key === renderKeyFor(p) ? 'ready' : p.render.status === 'failed' ? 'error' : 'draft', updatedAt: p.updatedAt }
    })
    const b: Row[] = stories.map((p) => ({
      kind: 'story',
      id: p.id,
      title: p.title,
      cover: p.render.coverUrl ?? p.assets.find((x) => x.previewUrl)?.previewUrl ?? null,
      size: p.format === 'horizontal' ? '16:9 · AI video' : '9:16 · AI video',
      ms: p.render.seconds ? p.render.seconds * 1000 : null,
      status: p.render.status === 'ready' && p.render.key === storyKeyFor(p) ? 'ready' : p.render.status === 'failed' ? 'error' : 'draft',
      updatedAt: p.updatedAt,
    }))
    const needle = q.trim().toLocaleLowerCase('tr-TR')
    return [...a, ...b].filter((r) => !needle || r.title.toLocaleLowerCase('tr-TR').includes(needle)).sort((x, y) => y.updatedAt - x.updatedAt)
  }, [edits, stories, q])

  const card = 'group flex min-w-0 flex-col gap-1.5 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4 text-left transition hover:border-[rgb(var(--color-brand))] hover:shadow-sm disabled:opacity-50'
  const title = 'text-[14px] font-bold text-[rgb(var(--color-text))]'
  const desc = 'text-[12px] leading-snug text-[rgb(var(--color-muted))]'
  const AI = <span className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-bold text-violet-600 dark:text-violet-300">AI</span>
  const STUDIOS = [
    ['/admin/liste-studyosu', 'Liste videosu', 'Top 5 · 10 · 20 müzik, film, dizi, DJ', ListOrdered, 'text-pink-500'],
    ['/admin/teknoloji-studyosu', 'Teknoloji videosu', 'Top 10 telefon, bilgisayar, ürün tanıtımı', Cpu, 'text-sky-500'],
    ['/admin/etkinlik-studyosu', 'Etkinlik videosu', 'Seçilen etkinliklerden tek video', Calendar, 'text-amber-500'],
    ['/admin/reklam-studyosu', 'Reklam videosu', 'Firma, ürün, iş ilanı, kampanya', Megaphone, 'text-emerald-500'],
    ['/admin/karakter-studyosu', 'Karakter', 'Özgün karakter / sunucu oluştur', UserRound, 'text-violet-500'],
  ] as const
  return (
    <div className="min-h-[calc(100dvh-64px)] bg-[rgb(var(--color-bg))] text-[rgb(var(--color-text))]">
      <div className="sticky top-0 z-20 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))]/95 backdrop-blur">
        <div className={cn('mx-auto flex w-full gap-1 px-3 pt-2 md:px-6', tab === 'reels' ? 'max-w-[1920px]' : 'max-w-[1280px] 2xl:max-w-[1600px]')} role="tablist" aria-label="Medya stüdyosu">
          {(
            [
              ['ana', 'Ana sayfa', LayoutGrid],
              ['reels', 'Hızlı Reels', Zap],
            ] as const
          ).map(([id, l, Icon]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => goTab(id)} className={cn('flex items-center gap-1.5 border-b-2 px-3 pb-2 pt-1.5 text-[13px] font-bold', tab === id ? 'border-[rgb(var(--color-brand))] text-[rgb(var(--color-text))]' : 'border-transparent text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]')}>
              <Icon className="h-4 w-4" /> {l}
            </button>
          ))}
        </div>
      </div>
      {tab === 'reels' ? (
        <div className="mx-auto w-full max-w-[1920px] p-2 sm:p-3 lg:p-4">
          <ReelsStudio />
        </div>
      ) : (
      <main className="mx-auto flex w-full max-w-[1280px] min-w-0 flex-col gap-7 p-3 sm:p-4 md:p-6 2xl:max-w-[1600px]">
            {/* 1 · CapCut ana sayfası gibi: büyük «Proje oluştur» + YZ araç kartları */}
            <section className="flex flex-col gap-3">
              <div className="grid gap-3 lg:grid-cols-[minmax(280px,1fr)_2fr] 2xl:grid-cols-[minmax(320px,1fr)_2.4fr]">
                <div className="relative flex flex-col justify-between gap-4 overflow-hidden rounded-2xl bg-gradient-to-br from-cyan-500 via-sky-600 to-indigo-700 p-5 text-white shadow-sm">
                  <div>
                    <p className="text-[12px] font-semibold uppercase tracking-wider opacity-80">Medya stüdyosu</p>
                    <h2 className="mt-1 text-[22px] font-extrabold leading-tight">Proje oluştur</h2>
                    <p className="mt-1 max-w-[34ch] text-[12px] opacity-90">Medya, ses galerisi, metin, çıkartma, efekt, şablon ve YZ avatar — hepsi tek editörde, üst araç çubuğunda.</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" disabled={!!creating} onClick={() => create('9:16')} className="flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-[13px] font-bold text-sky-700 shadow hover:bg-sky-50 disabled:opacity-50">
                      {creating === '9:16' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Yeni proje · 9:16
                    </button>
                    {(['16:9', '1:1', '4:5'] as const).map((a) => (
                      <button key={a} type="button" disabled={!!creating} onClick={() => create(a)} className="flex items-center gap-1.5 rounded-lg bg-white/15 px-2.5 py-2 text-[12px] font-semibold hover:bg-white/25 disabled:opacity-50">
                        {ASPECT_LABEL[a]}
                        {creating === a ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                      </button>
                    ))}
                  </div>
                  <Plus className="pointer-events-none absolute -right-6 -top-6 h-32 w-32 opacity-10" aria-hidden="true" />
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 xl:grid-cols-4">
                  {(
                    [
                      { on: () => goTab('reels'), Icon: Zap, color: 'text-cyan-500', t: 'Hızlı Reels', d: 'Haberi seç, şablonla tek tıkla Reels.', ai: true },
                      { on: () => props.onStart('news'), Icon: Newspaper, color: 'text-red-500', t: 'Haberden video', d: 'Haberi seç; anlatım, ses ve görseller hazır.', ai: true },
                      { on: () => props.onStart('digest'), Icon: ListVideo, color: 'text-amber-500', t: 'Günün bülteni', d: '2–7 haber tek videoda.', ai: true },
                      { on: () => props.onStart('text'), Icon: FileText, color: 'text-violet-500', t: 'Metinden video', d: 'Konu ya da metin; 1–10 dk.', ai: true },
                      { href: '/admin/ai-studyo', Icon: UserRound, color: 'text-fuchsia-500', t: 'YZ avatar', d: 'Konuşan sunucu (GPU, ücretli).', ai: true },
                      { on: () => create('9:16', 'device'), Icon: Upload, color: 'text-sky-500', t: 'Kendi videon', d: 'Cihazdan yükle, düzenle.', ai: false },
                      { on: () => create('original', 'library'), Icon: Scissors, color: 'text-emerald-500', t: 'Video kes ve böl', d: 'Kütüphanedeki videoyu kısalt.', ai: false },
                    ] as const
                  ).map((x) => {
                    const inner = (
                      <>
                        <span className="flex items-center justify-between">
                          <x.Icon className={cn('h-6 w-6', x.color)} />
                          {x.ai ? AI : null}
                        </span>
                        <span className={title}>{x.t}</span>
                        <span className={desc}>{x.d}</span>
                      </>
                    )
                    return 'href' in x ? (
                      <Link key={x.t} href={x.href} prefetch={false} className={cn(card, 'p-3')}>{inner}</Link>
                    ) : (
                      <button key={x.t} type="button" disabled={!!creating} onClick={x.on} className={cn(card, 'p-3')}>{inner}</button>
                    )
                  })}
                </div>
              </div>
            </section>

        {/* projects — CapCut'taki gibi araçların hemen altında */}
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[15px] font-bold">Projeler</h2>
            <label className="flex h-9 w-72 max-w-full items-center gap-2 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3">
              <Search className="h-4 w-4 text-[rgb(var(--color-muted))]" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Projelerde ara" aria-label="Projelerde ara" className="min-w-0 flex-1 bg-transparent text-[13px] outline-none" />
            </label>
          </div>
          {rows === null ? (
            <div className="flex flex-col gap-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-14 animate-pulse rounded-lg bg-[rgb(var(--color-surface))]" />
              ))}
            </div>
          ) : !rows.length ? (
            <p className="rounded-xl border border-dashed border-[rgb(var(--color-border))] p-8 text-center text-[13px] text-[rgb(var(--color-muted))]">Henüz proje yok. Yukarıdan bir kart seçerek başlayın.</p>
          ) : (
            <div className="overflow-hidden rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
              <table className="w-full text-left text-[13px]">
                <thead className="bg-[rgb(var(--color-surface))] text-[11px] uppercase tracking-wide text-[rgb(var(--color-muted))]">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">İsim</th>
                    <th className="hidden px-3 py-2.5 font-semibold sm:table-cell">Boyut</th>
                    <th className="px-3 py-2.5 font-semibold">Süre</th>
                    <th className="hidden px-3 py-2.5 font-semibold md:table-cell">Durum</th>
                    <th className="hidden px-3 py-2.5 font-semibold sm:table-cell">Son düzenleme</th>
                    <th className="px-3 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={`${r.kind}-${r.id}`} className="cursor-pointer border-t border-[rgb(var(--color-border))] hover:bg-[rgb(var(--color-surface))]" onClick={() => (r.kind === 'edit' ? props.onOpenEdit(r.id) : props.onOpenStory(r.id))}>
                      <td className="px-3 py-2">
                        <span className="flex items-center gap-3">
                          <span className="relative flex h-10 w-16 shrink-0 items-center justify-center overflow-hidden rounded bg-[rgb(var(--color-surface))]">
                            {r.cover ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={r.cover} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <Film className="h-4 w-4 text-[rgb(var(--color-muted))]" />
                            )}
                          </span>
                          <span className="min-w-0">
                            <span className="line-clamp-1 font-semibold">{r.title}</span>
                            <span className="flex items-center gap-1 text-[11px] text-[rgb(var(--color-muted))]">{r.kind === 'story' ? (<><Sparkles className="h-3 w-3" /> AI video</>) : 'Kurgu'}</span>
                          </span>
                        </span>
                      </td>
                      <td className="hidden px-3 py-2 text-[rgb(var(--color-muted))] sm:table-cell">{r.size}</td>
                      <td className="px-3 py-2 tabular-nums text-[rgb(var(--color-muted))]">{fmt(r.ms)}</td>
                      <td className="hidden px-3 py-2 md:table-cell">
                        <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold', STATUS[r.status][1])}>{STATUS[r.status][0]}</span>
                      </td>
                      <td className="hidden px-3 py-2 text-[rgb(var(--color-muted))] sm:table-cell">{when(r.updatedAt)}</td>
                      <td className="px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                        {r.kind === 'edit' ? (
                          del === r.id ? (
                            <span className="inline-flex gap-1.5 text-[11px]">
                              <button type="button" onClick={() => remove(r.id)} className="rounded bg-red-600 px-2 py-1 font-bold text-white">
                                Sil
                              </button>
                              <button type="button" onClick={() => setDel(null)} className="rounded border border-[rgb(var(--color-border))] px-2 py-1">
                                Vazgeç
                              </button>
                            </span>
                          ) : (
                            <button type="button" aria-label="Projeyi sil" onClick={() => setDel(r.id)} className="rounded p-1.5 text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))] hover:text-red-500">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
            {/* ŞABLON GALERİSİ: kategorilere göre, şablonların gerçek görüntüsüyle */}
            <TemplateGallerySection />

            {/* 2 · special studios (were 5 separate menu items) */}
            <section className="flex flex-col gap-3">
              <h2 className="text-[15px] font-bold">Özel stüdyolar</h2>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
                {STUDIOS.map(([href, l, d, Icon, color]) => (
                  <Link key={href} href={href} prefetch={false} className={cn(card, 'flex-row items-center gap-3')}>
                    <Icon className={cn('h-6 w-6 shrink-0', color)} />
                    <span className="flex min-w-0 flex-col">
                      <span className={title}>{l}</span>
                      <span className={cn(desc, 'line-clamp-1')}>{d}</span>
                    </span>
                  </Link>
                ))}
              </div>
            </section>

        <details className="text-[12px] text-[rgb(var(--color-muted))]">
          <summary className="cursor-pointer select-none font-semibold">Eski araçlar</summary>
          <div className="mt-2 flex flex-wrap gap-3">
            <Link href="/admin/video?start=cut" className="underline hover:text-[rgb(var(--color-text))]">Eski kes / böl</Link>
            <Link href="/admin/video?start=upload" className="underline hover:text-[rgb(var(--color-text))]">Eski video yükleme şablonları</Link>
            <Link href="/admin/video?eski=1" className="underline hover:text-[rgb(var(--color-text))]">Eski Video Merkezi</Link>
          </div>
        </details>
      </main>
      )}
    </div>
  )
}
