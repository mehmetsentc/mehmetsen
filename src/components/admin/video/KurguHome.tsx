'use client'

/**
 * MEDYA-MERKEZI «Video Üret» — sekmeli sayfa: Ana sayfa (araç kartları, son projeler, özel stüdyolar) ·
 * Projeler (klasörler, taşıma, toplu silme) · Şablonlar (galeri) · Hızlı Reels.
 * Sekme çubuğu ve içerik genişliği her sekmede aynıdır; sekme değişince yerleşim kaymaz.
 * Kurgu projeleri yeni editörde, AI (hikâye) projeleri kendi editöründe açılır. Eski ekranlar «Eski araçlar»da.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowRight, Calendar, Cpu, FileText, Film, FolderOpen, ListOrdered, ListVideo, Megaphone, Newspaper, Plus, Scissors, Shapes, Sparkles, Upload, UserRound, Zap, LayoutGrid, LayoutTemplate, Trophy } from 'lucide-react'
import toast from 'react-hot-toast'
import { cn } from '@/lib/utils'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { ASPECT_LABEL, CLOSING_MS, renderKeyFor, timeline, type Aspect, type EditProject } from '@/lib/edit/editProject'
import { renderKeyFor as storyKeyFor, type StoryProject } from '@/lib/story/storyProject'
import { EMPTY_FOLDERS, applyFolderOp, colorOf, normalizeFolderState, projectKey, type FolderOp, type FolderState } from '@/lib/media/projectFolders'
import { newDraftId } from '@/lib/drafts/editRev'
import { KURGU_API, type NewEditDraft } from './KurguEditor'
import { TemplateGallerySection } from './TemplateGallerySection'
import { ProjectLibrary, STATUS_LABEL, fmtMs, type ProjectRow } from './ProjectLibrary'
import { ReelsStudio } from '@/components/admin/social/ReelsStudio'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { StudioLoadError } from '@/components/media-studio/shell/StudioStates'
import { STUDIO_REELS_HREF } from '@/media-studio/studioNav'
import { STUDIO_CONTENT } from '@/components/media-studio/shell/layout'
import { DashboardV2 } from '@/components/media-studio/views/DashboardV2'
import { ProjectsV2 } from '@/components/media-studio/views/ProjectsV2'

type Start = 'news' | 'text' | 'digest' | 'skor'
type Tab = 'ana' | 'projeler' | 'sablonlar' | 'reels'
const TABS: ReadonlyArray<readonly [Tab, string, typeof LayoutGrid]> = [
  ['ana', 'Ana sayfa', LayoutGrid],
  ['projeler', 'Projeler', FolderOpen],
  ['sablonlar', 'Şablonlar', Shapes],
  ['reels', 'Hızlı Reels', Zap],
]
const isTab = (v: string | null): v is Tab => !!v && TABS.some(([id]) => id === v)
const STORY_API = '/api/admin/social/story-projects'
const FOLDER_API = '/api/admin/video/folders'

export function KurguHome(props: { onOpenEdit: (id: string, opts?: { media?: 'device' | 'library'; isNew?: NewEditDraft }) => void; onOpenStory: (id: string) => void; onStart: (s: Start) => void }) {
  const [edits, setEdits] = useState<EditProject[] | null>(null)
  const [stories, setStories] = useState<StoryProject[] | null>(null)
  const [folders, setFolders] = useState<FolderState>(EMPTY_FOLDERS)
  /**
   * SEKMELER (?sekme=projeler|sablonlar|reels). Ziyaret edilen sekme bir kez açılır ve gizli tutulur:
   * geri dönünce yeniden yüklenmez, içindeki seçim/arama korunur; her sekmenin kaydırma yeri ayrı saklanır.
   */
  const [tab, setTab] = useState<Tab>('ana')
  const [seen, setSeen] = useState<Set<Tab>>(() => new Set<Tab>(['ana']))
  const rootRef = useRef<HTMLDivElement>(null)
  const scrollPos = useRef<Partial<Record<Tab, number>>>({})
  const scroller = () => rootRef.current?.closest('main') ?? null
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('sekme')
    if (isTab(t)) (setTab(t), setSeen((s) => new Set(s).add(t)))
  }, [])
  // MEDYA STÜDYOSU V2: sekmeler sol menüdedir; sekme adresten okunur, geri/ileri çalışır.
  const { active: shell } = useStudioShell()
  const router = useRouter()
  const search = useSearchParams().toString()
  const seenSearch = useRef(search)
  const goTab = (t: Tab) => {
    if (shell) return router.push(t === 'reels' ? STUDIO_REELS_HREF : t === 'ana' ? '/admin/video' : `/admin/video?sekme=${t}`)
    if (t === tab) return
    const sc = scroller()
    if (sc) scrollPos.current[tab] = sc.scrollTop
    setSeen((s) => (s.has(t) ? s : new Set(s).add(t)))
    setTab(t)
    const u = new URL(window.location.href)
    if (t === 'ana') u.searchParams.delete('sekme')
    else u.searchParams.set('sekme', t)
    window.history.replaceState(window.history.state, '', u.toString())
  }
  useEffect(() => {
    if (!shell || seenSearch.current === search) return
    seenSearch.current = search
    const q = new URLSearchParams(search)
    if (q.get('olustur') === 'cihaz') {
      window.history.replaceState(window.history.state, '', '/admin/video')
      create('9:16', 'device')
      return
    }
    const want = q.get('sekme')
    const next: Tab = isTab(want) && want !== 'reels' ? want : 'ana'
    if (next === tab) return
    const sc = scroller()
    if (sc) scrollPos.current[tab] = sc.scrollTop
    setSeen((s) => (s.has(next) ? s : new Set(s).add(next)))
    setTab(next)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shell, search])
  useLayoutEffect(() => {
    const sc = scroller()
    if (!sc) return
    // her sekme kendi kaydırma yerine döner; ilk açılışta en üstten başlar
    sc.scrollTop = scrollPos.current[tab] ?? 0
  }, [tab])

  const [loadError, setLoadError] = useState<string | null>(null)
  const load = useCallback(async () => {
    const [a, b, f] = await Promise.all([
      reelsCall<{ projects: EditProject[] }>('GET', KURGU_API),
      reelsCall<{ projects: StoryProject[] }>('GET', STORY_API),
      reelsCall<{ state: FolderState }>('GET', FOLDER_API),
    ])
    setEdits(a.ok ? a.data.projects : [])
    setStories(b.ok ? b.data.projects : [])
    if (f.ok) setFolders(normalizeFolderState(f.data.state))
    if (!a.ok) toast.error(a.error)
    setLoadError(!a.ok ? a.error : !b.ok ? b.error : null)
  }, [])
  useEffect(() => void load(), [load])
  // «+» menüsündeki «Kendi videon»: /admin/video?olustur=cihaz → boş 9:16 proje, cihazdan yükleme açık
  useEffect(() => {
    const u = new URL(window.location.href)
    if (u.searchParams.get('olustur') !== 'cihaz') return
    u.searchParams.delete('olustur')
    window.history.replaceState(window.history.state, '', u.toString())
    void create('9:16', 'device')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** Kayıt burada açılmaz: editör, ilk medya ya da metin eklenince projeyi oluşturur (boş taslak kalmaz). */
  const create = (aspect: Aspect, media?: 'device' | 'library') => {
    const title = media === 'device' ? 'Kendi videom' : `Proje ${new Date().toLocaleDateString('tr-TR')}`
    props.onOpenEdit(newDraftId('ep'), { media, isNew: { aspect, title } })
  }

  /** Kurgu ve AI video projeleri birlikte silinir; haberde kullanılan Kurgu projesi sunucuda reddedilir. */
  const removeRows = async (list: ProjectRow[]) => {
    const done: string[] = []
    const errors: string[] = []
    for (const r of list) {
      const res = await reelsCall<{ ok: true }>('DELETE', `${r.kind === 'edit' ? KURGU_API : STORY_API}/${r.id}`)
      if (res.ok || res.status === 404) done.push(r.key)
      else errors.push(`${r.title.slice(0, 40)}: ${res.error}`)
    }
    const gone = new Set(done)
    setEdits((l) => (l ?? []).filter((p) => !gone.has(projectKey('edit', p.id))))
    setStories((l) => (l ?? []).filter((p) => !gone.has(projectKey('story', p.id))))
    if (done.length) toast.success(done.length === 1 ? 'Proje silindi' : `${done.length} proje silindi`)
    if (errors.length) toast.error(errors.slice(0, 3).join('\n') + (errors.length > 3 ? `\n+${errors.length - 3} proje daha silinemedi` : ''), { duration: 7000 })
  }

  const renameRow = async (r: ProjectRow, title: string) => {
    const t = title.trim()
    if (!t || t === r.title) return true
    if (r.kind === 'edit') {
      const res = await reelsCall<{ project: EditProject }>('PATCH', `${KURGU_API}/${r.id}`, { title: t })
      if (!res.ok) return (toast.error(res.error), false)
      setEdits((l) => (l ?? []).map((p) => (p.id === r.id ? res.data.project : p)))
    } else {
      const res = await reelsCall<{ project: StoryProject }>('POST', `${STORY_API}/${r.id}`, { title: t })
      if (!res.ok) return (toast.error(res.error), false)
      setStories((l) => (l ?? []).map((p) => (p.id === r.id ? res.data.project : p)))
    }
    return true
  }

  /** Klasör işlemi: ekranda hemen uygulanır, sunucu reddederse geri alınır. */
  const foldersRef = useRef(folders)
  foldersRef.current = folders
  const folderOp = async (op: FolderOp) => {
    // ref: art arda işlemler (oluştur → taşı) bir önceki işlemin sonucunu görsün
    const before = foldersRef.current
    const local = applyFolderOp(before, op, Date.now())
    if (!local.ok) return (toast.error(local.message), false)
    foldersRef.current = local.value
    setFolders(local.value)
    const res = await reelsCall<{ state: FolderState }>('POST', FOLDER_API, op)
    if (!res.ok) {
      foldersRef.current = before
      setFolders(before)
      toast.error(res.error)
      return false
    }
    foldersRef.current = normalizeFolderState(res.data.state)
    setFolders(foldersRef.current)
    return true
  }

  const rows = useMemo<ProjectRow[] | null>(() => {
    if (!edits || !stories) return null
    const a: ProjectRow[] = edits.map((p) => {
      const tl = timeline(p.clips)
      const cover = p.render.coverUrl ?? p.assets.find((x) => x.posterUrl)?.posterUrl ?? null
      return { key: projectKey('edit', p.id), kind: 'edit', id: p.id, title: p.title, cover, size: ASPECT_LABEL[p.aspect], ms: p.clips.length ? tl.total + (p.closing ? CLOSING_MS : 0) : null, status: p.render.status === 'ready' && p.render.key === renderKeyFor(p) ? 'ready' : p.render.status === 'failed' ? 'error' : 'draft', updatedAt: p.updatedAt }
    })
    const b: ProjectRow[] = stories.map((p) => ({
      key: projectKey('story', p.id),
      kind: 'story',
      id: p.id,
      title: p.title,
      cover: p.render.coverUrl ?? p.assets.find((x) => x.previewUrl)?.previewUrl ?? null,
      size: p.format === 'horizontal' ? '16:9 · AI video' : '9:16 · AI video',
      ms: p.render.seconds ? p.render.seconds * 1000 : null,
      status: p.render.status === 'ready' && p.render.key === storyKeyFor(p) ? 'ready' : p.render.status === 'failed' ? 'error' : 'draft',
      updatedAt: p.updatedAt,
    }))
    return [...a, ...b].sort((x, y) => y.updatedAt - x.updatedAt)
  }, [edits, stories])
  const openRow = (r: ProjectRow) => (r.kind === 'edit' ? props.onOpenEdit(r.id) : props.onOpenStory(r.id))

  // MEDYA STÜDYOSU V2 görünümü. Açılmış bölümler gizli tutulur: arama ve seçimler korunur.
  if (shell) {
    const pane = (t: Tab) => cn(STUDIO_CONTENT, tab !== t && 'hidden')
    return (
      <div ref={rootRef}>
        <div className={pane('ana')}><DashboardV2 visible={tab === 'ana'} rows={rows} loadError={loadError} onReload={() => void load()} onOpen={openRow} onCreate={() => create('9:16')} goProjects={() => goTab('projeler')} /></div>
        {seen.has('projeler') ? <div className={pane('projeler')}><ProjectsV2 visible={tab === 'projeler'} rows={rows} folders={folders} loadError={loadError} onReload={() => void load()} onFolderOp={folderOp} onOpen={openRow} onDelete={removeRows} onRename={renameRow} onCreate={() => create('9:16')} /></div> : null}
        {seen.has('sablonlar') ? <div className={pane('sablonlar')}><TemplateGallerySection /></div> : null}
      </div>
    )
  }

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
  const recent = rows?.slice(0, 8) ?? null
  const panel = (t: Tab, extra?: string) => cn('mx-auto w-full max-w-[1680px] 3xl:max-w-[2240px] min-w-0 p-3 sm:p-4 md:p-6', extra, tab !== t && 'hidden')
  return (
    <div ref={rootRef} className={cn('bg-[rgb(var(--color-bg))] text-[rgb(var(--color-text))]', !shell && 'min-h-[calc(100dvh-64px)]')}>
      <div className={cn('sticky top-0 z-20 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))]/95 backdrop-blur', shell && 'hidden')}>
        <div className="mx-auto flex w-full max-w-[1680px] 3xl:max-w-[2240px] gap-1 overflow-x-auto px-3 pt-2 sm:px-4 md:px-6" role="tablist" aria-label="Medya stüdyosu">
          {TABS.map(([id, l, Icon]) => (
            <button key={id} type="button" role="tab" id={`mm-tab-${id}`} aria-controls={`mm-panel-${id}`} aria-selected={tab === id} onClick={() => goTab(id)} className={cn('flex shrink-0 items-center gap-1.5 border-b-2 px-3 pb-2 pt-1.5 text-[13px] font-bold transition-colors', tab === id ? 'border-[rgb(var(--color-brand))] text-[rgb(var(--color-text))]' : 'border-transparent text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]')}>
              <Icon className="h-4 w-4" /> {l}
              {id === 'projeler' && rows ? <span className="min-w-[1.5rem] rounded-full bg-[rgb(var(--color-surface))] px-1.5 text-center text-[11px] font-semibold tabular-nums text-[rgb(var(--color-muted))]">{rows.length}</span> : null}
            </button>
          ))}
        </div>
      </div>

      {/* ANA SAYFA */}
      <main id="mm-panel-ana" role="tabpanel" aria-labelledby="mm-tab-ana" className={panel('ana', 'flex flex-col gap-7')}>
        <section className="flex flex-col gap-3">
          <div className="grid gap-3 lg:grid-cols-[minmax(280px,1fr)_2fr] 2xl:grid-cols-[minmax(320px,1fr)_2.4fr]">
            <div className="relative flex flex-col justify-between gap-3 overflow-hidden rounded-2xl bg-gradient-to-br from-cyan-500 via-sky-600 to-indigo-700 p-4 text-white shadow-sm sm:gap-4 sm:p-5">
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-wider opacity-80">Medya stüdyosu</p>
                <h2 className="mt-1 text-[22px] font-extrabold leading-tight">Proje oluştur</h2>
                <p className="mt-1 max-w-[34ch] text-[12px] opacity-90 max-sm:hidden">Medya, ses galerisi, metin, çıkartma, efekt, şablon ve YZ avatar — hepsi tek editörde, üst araç çubuğunda.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => create('9:16')} className="flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-[13px] font-bold text-sky-700 shadow hover:bg-sky-50 disabled:opacity-50">
                  <Plus className="h-4 w-4" /> Yeni proje · 9:16
                </button>
                {(['16:9', '1:1', '4:5'] as const).map((a) => (
                  <button key={a} type="button" onClick={() => create(a)} className="flex items-center gap-1.5 rounded-lg bg-white/15 px-2.5 py-2 text-[12px] font-semibold hover:bg-white/25 disabled:opacity-50">
                    {ASPECT_LABEL[a]}
                  </button>
                ))}
              </div>
              <Plus className="pointer-events-none absolute -right-6 -top-6 h-32 w-32 opacity-10" aria-hidden="true" />
            </div>
            {/* telefon: Instagram tarzı 4'lü simge ızgarası (açıklama gizli); tablet 3, masaüstü 4 sütun */}
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-3 sm:gap-3 xl:grid-cols-4">
              {(
                [
                  { on: () => goTab('reels'), Icon: Zap, color: 'text-cyan-500', t: 'Hızlı Reels', d: 'Haberi seç, şablonla tek tıkla Reels.', ai: true },
                  { on: () => props.onStart('news'), Icon: Newspaper, color: 'text-red-500', t: 'Haberden video', d: 'Haberi seç; anlatım, ses ve görseller hazır.', ai: true },
                  { on: () => props.onStart('digest'), Icon: ListVideo, color: 'text-amber-500', t: 'Günün bülteni', d: '2–7 haber tek videoda.', ai: true },
                  { on: () => props.onStart('skor'), Icon: Trophy, color: 'text-green-600', t: 'Skor videosu', d: 'Günün/haftanın maçları, puan durumu.', ai: true },
                  { on: () => props.onStart('text'), Icon: FileText, color: 'text-violet-500', t: 'Metinden video', d: 'Konu ya da metin; 1–10 dk.', ai: true },
                  { href: '/admin/ai-studyo', Icon: UserRound, color: 'text-fuchsia-500', t: 'YZ avatar', d: 'Konuşan sunucu (GPU, ücretli).', ai: true },
                  { on: () => create('9:16', 'device'), Icon: Upload, color: 'text-sky-500', t: 'Kendi videon', d: 'Cihazdan yükle, düzenle.', ai: false },
                  { on: () => create('original', 'library'), Icon: Scissors, color: 'text-emerald-500', t: 'Video kes ve böl', d: 'Kütüphanedeki videoyu kısalt.', ai: false },
                  { on: () => goTab('sablonlar'), Icon: Shapes, color: 'text-orange-500', t: 'Şablonlar', d: 'Video, haber kartı, yazı, efekt galerisi.', ai: false },
                  { href: '/admin/kart-studyosu', Icon: LayoutTemplate, color: 'text-rose-500', t: 'Kart / Post', d: 'Haber kartı şablonları; görsel ve kaydırmalı gönderi.', ai: true },
                ] as const
              ).map((x) => {
                const inner = (
                  <>
                    <span className="flex items-center justify-between max-sm:justify-center">
                      <x.Icon className={cn('h-6 w-6', x.color)} />
                      <span className="max-sm:hidden">{x.ai ? AI : null}</span>
                    </span>
                    <span className={cn(title, 'max-sm:line-clamp-2 max-sm:text-center max-sm:text-[11px] max-sm:leading-tight')}>{x.t}</span>
                    <span className={cn(desc, 'max-sm:hidden')}>{x.d}</span>
                  </>
                )
                return 'href' in x ? (
                  <Link key={x.t} href={x.href} prefetch={false} className={cn(card, 'p-3 max-sm:items-center max-sm:px-1 max-sm:py-2.5')}>{inner}</Link>
                ) : (
                  <button key={x.t} type="button" onClick={x.on} className={cn(card, 'p-3 max-sm:items-center max-sm:px-1 max-sm:py-2.5')}>{inner}</button>
                )
              })}
            </div>
          </div>
        </section>

        {/* SON PROJELER — tam liste, klasörler ve toplu işlemler «Projeler» sekmesinde */}
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[15px] font-bold">Son projeler</h2>
            <button type="button" onClick={() => goTab('projeler')} className="flex items-center gap-1 text-[13px] font-semibold text-[rgb(var(--color-brand))] hover:underline">
              Tüm projeler ve klasörler <ArrowRight className="h-4 w-4" />
            </button>
          </div>
          <div className="grid min-h-[176px] grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(180px,1fr))] sm:gap-3 3xl:grid-cols-[repeat(auto-fill,minmax(220px,1fr))]">
            {recent === null
              ? [0, 1, 2, 3].map((i) => <div key={i} className="h-[176px] animate-pulse rounded-xl bg-[rgb(var(--color-surface))]" />)
              : !recent.length
                ? shell && loadError ? <div className="col-span-full"><StudioLoadError error={loadError} onRetry={() => void load()} /></div> : <p className="col-span-full rounded-xl border border-dashed border-[rgb(var(--color-border))] p-8 text-center text-[13px] text-[rgb(var(--color-muted))]">Henüz proje yok. Yukarıdan bir kart seçerek başlayın.</p>
                : recent.map((r) => {
                    const f = folders.assign[r.key] ? folders.folders.find((x) => x.id === folders.assign[r.key]) : undefined
                    return (
                      <button key={r.key} type="button" onClick={() => openRow(r)} className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] text-left transition hover:border-[rgb(var(--color-brand))] hover:shadow-sm">
                        <span className="relative flex aspect-video w-full items-center justify-center overflow-hidden bg-[rgb(var(--color-surface))]">
                          {r.cover ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={r.cover} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition group-hover:scale-[1.02]" />
                          ) : (
                            <Film className="h-6 w-6 text-[rgb(var(--color-muted))]" />
                          )}
                          <span className="absolute bottom-1.5 right-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white">{fmtMs(r.ms)}</span>
                          <span className={cn('absolute left-1.5 top-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold backdrop-blur', STATUS_LABEL[r.status][1])}>{STATUS_LABEL[r.status][0]}</span>
                        </span>
                        <span className="flex min-w-0 flex-col gap-0.5 px-2.5 py-2">
                          <span className="line-clamp-1 text-[13px] font-semibold">{r.title}</span>
                          <span className="flex min-w-0 items-center gap-1.5 text-[11px] text-[rgb(var(--color-muted))]">
                            {r.kind === 'story' ? (<><Sparkles className="h-3 w-3 shrink-0" /> AI video</>) : 'Kurgu'}
                            {f ? <span className={cn('truncate rounded px-1.5 font-semibold', colorOf(f.color).soft)}>{f.name}</span> : null}
                          </span>
                        </span>
                      </button>
                    )
                  })}
          </div>
        </section>

        {/* özel stüdyolar */}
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

      {/* PROJELER */}
      {seen.has('projeler') ? (
        <section id="mm-panel-projeler" role="tabpanel" aria-labelledby="mm-tab-projeler" className={panel('projeler')}>
          {loadError && shell ? <div className="mb-4"><StudioLoadError error={loadError} onRetry={() => void load()} /></div> : null}
          <ProjectLibrary rows={rows} folders={folders} onFolderOp={folderOp} onOpen={openRow} onDelete={removeRows} onRename={renameRow} />
        </section>
      ) : null}

      {/* ŞABLONLAR */}
      {seen.has('sablonlar') ? (
        <section id="mm-panel-sablonlar" role="tabpanel" aria-labelledby="mm-tab-sablonlar" className={panel('sablonlar')}>
          <TemplateGallerySection />
        </section>
      ) : null}

      {/* HIZLI REELS — ilk açılışta yüklenir, sonra gizli tutulur (geri dönünce hızlı) */}
      {seen.has('reels') ? (
        <section id="mm-panel-reels" role="tabpanel" aria-labelledby="mm-tab-reels" className={panel('reels', 'p-2 sm:p-3 md:p-4')}>
          <ReelsStudio />
        </section>
      ) : null}
    </div>
  )
}
