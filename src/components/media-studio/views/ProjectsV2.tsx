'use client'

/**
 * PROJELER — bütün stüdyoların tek listesi: arama, durum, tür, tarih, klasör; ızgara ya da liste.
 * Kurgu ve AI video kayıt işlemleri KurguHome'dadır; diğer kaynaklar salt okunur gelir ve kendi ekranında açılır.
 */
import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { ArrowUpRight, Calendar, Check, Clapperboard, Cpu, Film, Folder, FolderInput, FolderPlus, Inbox, LayoutGrid, Layers, List, ListOrdered, ListVideo, Megaphone, Pencil, Play, Plus, Scissors, Settings2, Sparkles, Trash2, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { mChip } from '@/components/admin/mobile/mobileUi'
import { FOLDER_COLORS, colorOf, newFolderId, type FolderColor, type FolderOp, type FolderState } from '@/lib/media/projectFolders'
import { fmtMs, type ProjectRow } from '@/components/admin/video/ProjectLibrary'
import { StudioActions } from '../shell/StudioActions'
import { Button, Drawer, EmptyState, ErrorState, Field, Note, OverflowMenu, Pill, SearchInput, Segmented, Skeleton } from '../ui'
import { KindThumb } from '../ui/kind'
import { KIND_META, filterIndex, fromProject, type DateRange, type IndexKind, type IndexRow } from '../projects/projectIndex'
import { useGorevTasks } from './useGorevTasks'
import { useOtherProjects } from '../projects/useOtherProjects'
import { PROJECT_STATUS, dateTr, taskIcon } from './taskMeta'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useKeptState } from '@/lib/admin/keptState'

type Sort = 'recent' | 'name' | 'length'
type Dialog = { type: 'rename'; row: ProjectRow } | { type: 'delete'; rows: ProjectRow[] } | { type: 'move'; rows: ProjectRow[] } | { type: 'folder'; id: string | null } | null
const VIEW_KEY = 'nh_studio_projects_view'
export const KIND_ICON: Record<IndexKind, LucideIcon> = { edit: Film, story: Sparkles, reel: Clapperboard, bulten: ListVideo, muzik: ListOrdered, teknoloji: Cpu, etkinlik: Calendar, reklam: Megaphone, kes: Scissors }
const STATUS_PARAM: Record<string, ProjectRow['status']> = { taslak: 'draft', tamam: 'ready', hata: 'error' }

function ColorRow({ value, onPick }: { value: FolderColor; onPick: (c: FolderColor) => void }) {
  return (
    <div role="radiogroup" aria-label="Klasör rengi" className="flex flex-wrap gap-2">
      {FOLDER_COLORS.map((c) => (
        <button key={c.id} type="button" role="radio" aria-checked={value === c.id} aria-label={c.label} title={c.label} onClick={() => onPick(c.id)} className={cn('flex h-9 w-9 items-center justify-center rounded-lg border', value === c.id ? 'border-[rgb(var(--color-brand))] ring-1 ring-[rgb(var(--color-brand))]' : 'border-[rgb(var(--color-border))]')}>
          <span className={cn('h-4 w-4 rounded-full', c.dot)} />
        </button>
      ))}
    </div>
  )
}

export function ProjectsV2({ visible, rows, folders, loadError, onReload, onFolderOp, onOpen, onDelete, onRename, onCreate }: {
  visible: boolean
  rows: ProjectRow[] | null
  folders: FolderState
  loadError: string | null
  onReload: () => void
  onFolderOp: (op: FolderOp) => Promise<boolean>
  onOpen: (r: ProjectRow) => void
  onDelete: (rows: ProjectRow[]) => Promise<void>
  onRename: (r: ProjectRow, title: string) => Promise<boolean>
  onCreate: () => void
}) {
  const [at, setAt] = useKeptState<string>('projeler:at', 'all')
  const [q, setQ] = useKeptState<string>('projeler:q', '')
  const [kind, setKind] = useKeptState<'all' | IndexKind>('projeler:kind', 'all')
  const [status, setStatus] = useKeptState<'all' | ProjectRow['status']>('projeler:status', 'all')
  const [range, setRange] = useKeptState<DateRange>('projeler:range', 'all')
  const [sort, setSort] = useKeptState<Sort>('projeler:sort', 'recent')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [more, setMore] = useState(false)
  const router = useRouter()
  // Telefon: «Üretimde» süren işleri gösterir; yalnız o sekme açıkken sorulur
  const [live, setLive] = useState(false)
  const jobs = useGorevTasks(visible && live)
  const running = jobs.tasks?.filter((t) => t.status === 'running') ?? null
  const other = useOtherProjects(visible)
  const index = useMemo<IndexRow[] | null>(() => (rows ? [...rows.map(fromProject), ...(other.rows ?? [])] : null), [rows, other.rows])
  // Başlangıç'taki «Taslaklar» ve «Tamamlanan» kartları süzgeci adresle açar
  const wanted = useSearchParams().get('durum')
  useEffect(() => {
    if (visible && wanted && STATUS_PARAM[wanted]) (setStatus(STATUS_PARAM[wanted]!), setAt('all'))
  }, [visible, wanted, setStatus, setAt])
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [dialog, setDialog] = useState<Dialog>(null)
  const [draft, setDraft] = useState('')
  const [color, setColor] = useState<FolderColor>('red')
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)
  const [over, setOver] = useState<string | null>(null)
  const dragging = useRef<string[]>([])
  useEffect(() => {
    try {
      const saved = localStorage.getItem(VIEW_KEY)
      if (saved === 'list' || (!saved && window.innerWidth < 1024)) setView('list')
    } catch { /* saklama kapalı */ }
  }, [])
  const pickView = (v: 'grid' | 'list') => {
    setView(v)
    try {
      localStorage.setItem(VIEW_KEY, v)
    } catch { /* yok say */ }
  }
  // silinen klasör açıksa «Tümü»ne dön
  useEffect(() => {
    if (rows && at !== 'all' && at !== 'none' && !folders.folders.some((f) => f.id === at)) setAt('all')
  }, [rows, folders.folders, at])

  const valid = useMemo(() => new Set(folders.folders.map((f) => f.id)), [folders.folders])
  const folderOf = (key: string) => (valid.has(folders.assign[key] ?? '') ? folders.assign[key]! : null)
  const counts = useMemo(() => {
    const m = new Map<string, number>([['all', index?.length ?? 0], ['none', 0]])
    for (const r of index ?? []) {
      const f = folders.assign[r.key]
      const k = f && valid.has(f) ? f : 'none'
      m.set(k, (m.get(k) ?? 0) + 1)
    }
    return m
  }, [index, folders.assign, valid])
  const shown = useMemo(() => {
    if (!index) return null
    const inFolder = index.filter((r) => {
      const raw = folders.assign[r.key]
      return at === 'all' || (raw && valid.has(raw) ? raw : 'none') === at
    })
    return filterIndex(inFolder, { q, kind, status, range, sort }, Date.now())
  }, [index, folders.assign, valid, at, kind, status, range, q, sort])
  // görünmeyen proje seçili kalmaz
  useEffect(() => {
    if (!shown) return
    const vis = new Set(shown.map((r) => r.key))
    setSel((s) => ([...s].every((k) => vis.has(k)) ? s : new Set([...s].filter((k) => vis.has(k)))))
  }, [shown])

  const open = (d: Dialog) => {
    setSure(false)
    setDraft(d?.type === 'rename' ? d.row.title : d?.type === 'folder' && d.id ? folders.folders.find((f) => f.id === d.id)?.name ?? '' : '')
    setColor(d?.type === 'folder' && d.id ? folders.folders.find((f) => f.id === d.id)?.color ?? 'red' : 'red')
    setDialog(d)
  }
  const run = async (fn: () => Promise<boolean | void>) => {
    setBusy(true)
    const ok = await fn()
    setBusy(false)
    if (ok !== false) setDialog(null)
  }
  const move = async (keys: string[], folderId: string | null) => {
    const ok = await onFolderOp({ op: 'move', keys, folderId })
    if (ok) setSel(new Set())
    return ok
  }
  const picked = (rows ?? []).filter((r) => sel.has(r.key))
  const toggle = (k: string) => setSel((s) => {
    const n = new Set(s)
    if (!n.delete(k)) n.add(k)
    return n
  })
  const drop = (id: string) => id === 'all' ? {} : {
    onDragOver: (e: DragEvent) => {
      if (dragging.current.length) (e.preventDefault(), setOver(id))
    },
    onDragLeave: () => setOver(null),
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      setOver(null)
      const keys = dragging.current
      dragging.current = []
      if (keys.length) void move(keys, id === 'none' ? null : id)
    },
  }
  const dragProps = (r: ProjectRow) => ({
    draggable: true,
    onDragStart: (e: DragEvent) => {
      dragging.current = sel.has(r.key) ? [...sel] : [r.key]
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', dragging.current.join(','))
    },
    onDragEnd: () => ((dragging.current = []), setOver(null)),
  })
  const openIndex = (r: IndexRow) => (r.project ? onOpen(r.project) : r.href ? router.push(r.href) : undefined)
  const menu = (r: IndexRow) => (
    <OverflowMenu
      label={`${r.title} işlemleri`}
      items={r.project ? [
        { label: 'Düzenle', icon: Play, onSelect: () => openIndex(r) },
        { label: 'Yeniden adlandır', icon: Pencil, onSelect: () => open({ type: 'rename', row: r.project! }) },
        { label: 'Klasöre taşı', icon: FolderInput, onSelect: () => open({ type: 'move', rows: [r.project!] }) },
        { label: 'Sil', icon: Trash2, danger: true, onSelect: () => open({ type: 'delete', rows: [r.project!] }) },
      ] : [{ label: `${KIND_META[r.kind].label} ekranında aç`, icon: ArrowUpRight, onSelect: () => openIndex(r) }]}
    />
  )
  const folderTag = (r: IndexRow) => {
    const f = at === 'all' ? folders.folders.find((x) => x.id === folderOf(r.key)) : undefined
    return f ? <span className="inline-flex min-w-0 items-center gap-1.5"><span className={cn('h-2 w-2 shrink-0 rounded-full', colorOf(f.color).dot)} /><span className="truncate">{f.name}</span></span> : null
  }
  const check = (r: IndexRow, cls?: string) => (r.project ? <input type="checkbox" aria-label={`${r.title} seç`} checked={sel.has(r.key)} onChange={() => toggle(r.key)} className={cn('st-check', cls)} /> : null)
  const pill = (r: IndexRow) => <Pill tone={PROJECT_STATUS[r.status][1]}>{PROJECT_STATUS[r.status][0]}</Pill>
  const places = [{ id: 'all', name: 'Tüm projeler', icon: Layers }, { id: 'none', name: 'Klasörsüz', icon: Inbox }]
  const place = (id: string, name: string, icon: React.ReactNode) => (
    <button key={id} type="button" aria-pressed={at === id} onClick={() => setAt(id)} {...drop(id)} className={cn('st-chip', over === id && 'ring-2 ring-[rgb(var(--st-focus))]')}>
      {icon}
      <span className="max-w-[180px] truncate">{name}</span>
      <span className="text-[13px] tabular-nums opacity-80">{counts.get(id) ?? 0}</span>
    </button>
  )
  const filtered = Boolean(q || kind !== 'all' || status !== 'all' || range !== 'all')
  const reset = () => (setQ(''), setKind('all'), setStatus('all'), setRange('all'))

  return (
    <div className="min-w-0">
      {visible ? <StudioActions><Button className="max-lg:hidden" icon={FolderPlus} onClick={() => open({ type: 'folder', id: null })}>Yeni klasör</Button></StudioActions> : null}
      <section aria-label="Projeler" className="min-w-0">
        <div role="radiogroup" aria-label="Proje durumu" className="mb-3 flex gap-2 overflow-x-auto [scrollbar-width:none] lg:hidden">
          {([['all', 'Tümü'], ['draft', 'Taslak'], ['ready', 'Hazır']] as const).map(([id, label]) => (
            <button key={id} type="button" role="radio" aria-checked={!live && status === id} onClick={() => (setLive(false), setStatus(id))} className={mChip(!live && status === id)}>{label}</button>
          ))}
          <button type="button" role="radio" aria-checked={live} onClick={() => setLive(true)} className={mChip(live)}>Üretimde</button>
        </div>
        {live ? (
          <div className="lg:hidden" role="status">
            {jobs.error ? <ErrorState title="Süren işler okunamadı" text={jobs.error} onRetry={() => void jobs.load()} /> : !running ? <Skeleton className="h-24" /> : !running.length ? <p className="py-8 text-center text-[14px] text-[rgb(var(--color-muted))]">Şu anda süren üretim yok.</p> : (
              <ul className="st-panel divide-y divide-[rgb(var(--border-subtle))]">
                {running.map((t) => {
                  const Icon = taskIcon(t)
                  return <li key={t.id}><Link href={t.href} className="flex min-h-[72px] items-center gap-3 px-3 py-2"><Icon className="h-5 w-5 shrink-0" aria-hidden="true" /><span className="min-w-0 flex-1"><span className="line-clamp-2 text-[15px] font-semibold">{t.title ?? t.label}</span><span className="st-meta block">{t.label} · {dateTr(t.startedAt)}’te başladı</span></span><Pill tone="info">Sürüyor</Pill></Link></li>
                })}
              </ul>
            )}
            <Link href="/admin/video?sekme=uretimler" className={cn(mChip(false), 'mt-3 w-full')}>Bütün üretimler</Link>
          </div>
        ) : null}
        <div className={cn(live && 'max-lg:hidden')}>
        <div className="st-panel mb-3 flex flex-wrap items-center gap-2 p-2 max-lg:border-0 max-lg:bg-transparent max-lg:p-0 max-lg:shadow-none">
          <SearchInput value={q} onChange={setQ} placeholder="Proje ara: ad, tür ya da kimlik" className="min-w-0 flex-1 basis-64 max-lg:basis-40" />
          <Button size="md" className="lg:hidden" aria-expanded={more} onClick={() => setMore((v) => !v)}>Süzgeçler</Button>
          <div className={cn('contents', !more && 'max-lg:hidden')}>
          <Button size="md" variant="ghost" aria-pressed={!filtered} onClick={reset}>Tümü</Button>
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Durum" className="st-input w-auto"><option value="all">Durum: hepsi</option><option value="draft">Taslak</option><option value="ready">Tamamlandı</option><option value="error">Hata</option></select>
          <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} aria-label="Tür" className="st-input w-auto"><option value="all">Tür: hepsi</option>{(Object.keys(KIND_META) as IndexKind[]).map((k) => <option key={k} value={k}>{KIND_META[k].label}</option>)}</select>
          <select value={range} onChange={(e) => setRange(e.target.value as DateRange)} aria-label="Tarih" className="st-input w-auto"><option value="all">Tarih: hepsi</option><option value="today">Bugün</option><option value="week">Son 7 gün</option><option value="month">Son 30 gün</option></select>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sıralama" className="st-input w-auto"><option value="recent">Son düzenlenen</option><option value="name">Ada göre</option><option value="length">Süreye göre</option></select>
          <Segmented label="Görünüm" value={view} onChange={pickView} options={[{ id: 'grid', label: <span className="sr-only">Izgara</span>, icon: LayoutGrid }, { id: 'list', label: <span className="sr-only">Liste</span>, icon: List }]} />
          </div>
        </div>
        <div aria-label="Klasörler" role="group" className={cn('mb-4 flex flex-wrap items-center gap-2', !more && at === 'all' && 'max-lg:hidden')}>
          {places.map((p) => place(p.id, p.name, <p.icon className="h-4 w-4 shrink-0" aria-hidden="true" />))}
          {folders.folders.map((f) => (
            <span key={f.id} className="flex items-center">
              {place(f.id, f.name, <Folder className={cn('h-4 w-4 shrink-0 fill-current', colorOf(f.color).text)} aria-hidden="true" />)}
              {at === f.id ? <button type="button" aria-label={`${f.name} klasör ayarları`} title="Klasör ayarları" onClick={() => open({ type: 'folder', id: f.id })} className="st-icon-btn ml-1 h-9 w-9"><Settings2 aria-hidden="true" /></button> : null}
            </span>
          ))}
          <button type="button" onClick={() => open({ type: 'folder', id: null })} className="st-chip lg:hidden"><FolderPlus className="h-4 w-4" aria-hidden="true" /> Yeni klasör</button>
          <span role="status" className="st-meta ml-auto">{shown ? `${shown.length} proje` : ''}{visible && rows && !other.rows ? ' · diğer stüdyolar okunuyor' : ''}</span>
        </div>

        {sel.size ? (
          <div className="st-panel sticky top-0 z-10 mb-4 flex flex-wrap items-center gap-2 px-4 py-2">
            <b className="mr-2 text-[14px]">{sel.size} proje seçili</b>
            <Button size="sm" icon={FolderInput} onClick={() => open({ type: 'move', rows: picked })}>Klasöre taşı</Button>
            <Button size="sm" variant="danger" icon={Trash2} onClick={() => open({ type: 'delete', rows: picked })}>Sil</Button>
            <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setSel(new Set())}>Seçimi kaldır</Button>
          </div>
        ) : null}

        {loadError && rows?.length ? <Note tone="err" className="mb-4"><div className="flex flex-wrap items-center justify-between gap-2"><span>Bazı projeler yüklenemedi: {loadError}</span><Button size="sm" onClick={onReload}>Yeniden dene</Button></div></Note> : null}
        {other.failed.length ? <Note tone="warn" className="mb-4"><div className="flex flex-wrap items-center justify-between gap-2"><span>Okunamayan kaynak: {other.failed.join(', ')}. Bu kayıtlar listede eksik; silinmediler.</span><Button size="sm" onClick={() => void other.reload()}>Yeniden dene</Button></div></Note> : null}
        {!shown ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-4">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-[226px]" />)}</div>
        ) : !shown.length ? (
          <div className="st-panel">
            {loadError && !index?.length ? <ErrorState text={loadError} onRetry={onReload} /> : index?.length ? (
              <EmptyState icon={filtered ? Film : Folder} title={filtered ? 'Eşleşen proje yok' : 'Bu klasör boş'} text={filtered ? 'Aramayı ya da süzgeçleri değiştirin.' : 'Projeleri sürükleyerek ya da «Klasöre taşı» ile buraya ekleyin.'} action={filtered ? <Button size="sm" onClick={reset}>Süzgeçleri temizle</Button> : null} />
            ) : <EmptyState icon={Film} title="Henüz projeniz yok" text="Yeni bir proje açın; ilk medya ya da metin eklendiğinde burada kaydedilir." action={<Button variant="primary" icon={Plus} onClick={onCreate}>Yeni proje</Button>} />}
          </div>
        ) : view === 'grid' ? (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-4 max-sm:grid-cols-2 max-sm:gap-3">
            {shown.map((r) => (
              <li key={r.key} {...(r.project ? dragProps(r.project) : {})} data-interactive="" data-selected={sel.has(r.key) || undefined} className="st-tile group relative rounded-xl">
                <button type="button" onClick={() => openIndex(r)} aria-label={`${r.title} projesini aç`} className="block w-full">
                  <KindThumb src={r.cover} icon={KIND_ICON[r.kind]} color={KIND_META[r.kind].color} label={KIND_META[r.kind].label} className="aspect-video w-full">
                    {r.ms !== null ? <span className="absolute bottom-2 right-2 rounded bg-black/70 px-1.5 py-0.5 text-[12px] font-semibold tabular-nums text-white">{fmtMs(r.ms)}</span> : null}
                  </KindThumb>
                </button>
                {r.project ? <span className={cn('absolute left-2 top-2 flex h-7 w-7 items-center justify-center rounded-md bg-[rgb(var(--color-card))] shadow', !sel.size && 'opacity-0 focus-within:opacity-100 group-hover:opacity-100 max-lg:opacity-100')}>{check(r)}</span> : null}
                <div className="p-3">
                  <div className="flex items-start gap-1">
                    <button type="button" onClick={() => openIndex(r)} className="st-h3 min-w-0 flex-1 text-left hover:underline"><span className="line-clamp-2">{r.title}</span></button>
                    <span className="-mr-1.5 -mt-1.5">{menu(r)}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">{pill(r)}<span className="st-meta truncate">{KIND_META[r.kind].label}</span></div>
                  <p className="st-meta mt-2 flex items-center gap-2 text-[12px]"><span className="shrink-0">{dateTr(r.updatedAt)}</span>{folderTag(r)}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="st-panel overflow-hidden">
            {shown.map((r) => (
              <li key={r.key} {...(r.project ? dragProps(r.project) : {})} className={cn('flex items-center gap-4 border-b border-[rgb(var(--border-subtle))] px-4 py-2.5 last:border-b-0 max-lg:gap-3 max-lg:px-3', sel.has(r.key) && 'bg-[rgb(var(--st-info-soft))]')}>
                {check(r) ?? <span className="w-[18px]" aria-hidden="true" />}
                <button type="button" onClick={() => openIndex(r)} tabIndex={-1} aria-hidden="true"><KindThumb compact src={r.cover} icon={KIND_ICON[r.kind]} color={KIND_META[r.kind].color} label={KIND_META[r.kind].label} className="h-12 w-[84px] shrink-0 rounded-lg max-lg:w-14" /></button>
                <div className="min-w-0 flex-1"><button type="button" onClick={() => openIndex(r)} className="st-h3 block max-w-full truncate text-left hover:underline max-lg:line-clamp-2 max-lg:whitespace-normal">{r.title}</button><span className="st-meta flex items-center gap-2"><span className="shrink-0">{r.project?.size ?? KIND_META[r.kind].label}</span>{folderTag(r)}</span><span className="st-meta flex flex-wrap items-center gap-x-2 lg:hidden"><span className={cn(r.status === 'ready' ? 'text-[rgb(var(--st-ok))]' : r.status === 'error' ? 'text-[rgb(var(--st-err))]' : undefined)}>{PROJECT_STATUS[r.status][0]}</span><span>{dateTr(r.updatedAt)}</span></span></div>
                <span className="st-meta w-12 text-right tabular-nums max-md:hidden">{fmtMs(r.ms)}</span>
                <span className="w-20 max-sm:hidden">{pill(r)}</span>
                <span className="st-meta w-32 text-right max-xl:hidden">{dateTr(r.updatedAt)}</span>
                {menu(r)}
              </li>
            ))}
          </ul>
        )}
        </div>
        <Button variant="primary" className="mt-4 w-full lg:hidden" icon={Plus} onClick={onCreate}>Yeni proje oluştur</Button>
      </section>

      <Drawer open={dialog?.type === 'rename'} onClose={() => setDialog(null)} title="Projeyi yeniden adlandır" footer={<><Button onClick={() => setDialog(null)}>Vazgeç</Button><Button variant="primary" busy={busy} disabled={!draft.trim()} onClick={() => dialog?.type === 'rename' && void run(() => onRename(dialog.row, draft))}>Kaydet</Button></>}>
        <Field label="Proje adı"><input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && draft.trim() && dialog?.type === 'rename' && void run(() => onRename(dialog.row, draft))} maxLength={120} className="st-input" /></Field>
      </Drawer>
      <Drawer open={dialog?.type === 'delete'} onClose={() => setDialog(null)} title="Projeyi sil" footer={<><Button onClick={() => setDialog(null)}>Vazgeç</Button><Button variant="danger" icon={Trash2} busy={busy} onClick={() => dialog?.type === 'delete' && void run(async () => (await onDelete(dialog.rows), setSel(new Set())))}>Kalıcı olarak sil</Button></>}>
        {dialog?.type === 'delete' ? <><Note tone="warn">{dialog.rows.length === 1 ? 'Bu proje' : `${dialog.rows.length} proje`} kalıcı olarak silinecek. Geri alınamaz.</Note><ul className="mt-4 space-y-2">{dialog.rows.slice(0, 12).map((r) => <li key={r.key} className="st-text truncate">{r.title}</li>)}{dialog.rows.length > 12 ? <li className="st-meta">ve {dialog.rows.length - 12} proje daha</li> : null}</ul></> : null}
      </Drawer>
      <Drawer open={dialog?.type === 'move'} onClose={() => setDialog(null)} title="Klasöre taşı">
        {dialog?.type === 'move' ? (
          <div className="flex flex-col gap-1">
            {folders.folders.map((f) => (
              <button key={f.id} type="button" disabled={busy} onClick={() => void run(() => move(dialog.rows.map((r) => r.key), f.id))} className="st-menu-item h-11"><span className={cn('h-3 w-3 rounded-full', colorOf(f.color).dot)} /><span className="min-w-0 flex-1 truncate">{f.name}</span>{dialog.rows.length === 1 && folderOf(dialog.rows[0]!.key) === f.id ? <Check aria-label="Şu anki klasör" /> : null}</button>
            ))}
            {dialog.rows.some((r) => folderOf(r.key)) ? <button type="button" disabled={busy} onClick={() => void run(() => move(dialog.rows.map((r) => r.key), null))} className="st-menu-item h-11"><Inbox aria-hidden="true" /> Klasörden çıkar</button> : null}
            <div className="mt-3 space-y-3 border-t border-[rgb(var(--color-border))] pt-4">
              <Field label="Yeni klasör adı"><input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={40} className="st-input" /></Field>
              <ColorRow value={color} onPick={setColor} />
              <Button icon={FolderPlus} busy={busy} disabled={!draft.trim()} onClick={() => void run(async () => {
                const id = newFolderId()
                return (await onFolderOp({ op: 'create', id, name: draft.trim(), color })) && move(dialog.rows.map((r) => r.key), id)
              })}>Oluştur ve taşı</Button>
            </div>
          </div>
        ) : null}
      </Drawer>
      <Drawer open={dialog?.type === 'folder'} onClose={() => setDialog(null)} title={dialog?.type === 'folder' && dialog.id ? 'Klasör ayarları' : 'Yeni klasör'} footer={<><Button onClick={() => setDialog(null)}>Vazgeç</Button><Button variant="primary" busy={busy} disabled={!draft.trim()} onClick={() => dialog?.type === 'folder' && void run(() => onFolderOp(dialog.id ? { op: 'update', id: dialog.id, name: draft.trim(), color } : { op: 'create', id: newFolderId(), name: draft.trim(), color }))}>{dialog?.type === 'folder' && dialog.id ? 'Kaydet' : 'Oluştur'}</Button></>}>
        <div className="space-y-5">
          <Field label="Klasör adı"><input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Örnek: Seçim" maxLength={40} className="st-input" /></Field>
          <div><span className="st-label">Renk</span><ColorRow value={color} onPick={setColor} /></div>
          {dialog?.type === 'folder' && dialog.id ? (
            sure ? <Note tone="warn"><p>Klasör silinir; içindeki {counts.get(dialog.id) ?? 0} proje silinmez, «Klasörsüz» bölümüne geçer.</p><div className="mt-3 flex gap-2"><Button size="sm" variant="danger" busy={busy} onClick={() => void run(() => onFolderOp({ op: 'delete', id: dialog.id! }))}>Klasörü sil</Button><Button size="sm" onClick={() => setSure(false)}>Vazgeç</Button></div></Note> : <Button variant="danger" icon={Trash2} onClick={() => setSure(true)}>Klasörü sil</Button>
          ) : null}
        </div>
      </Drawer>
    </div>
  )
}
