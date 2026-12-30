'use client'

/** AI üretimleri — dosya yöneticisi görünümü, araç ekranındaki «son sonuçlar» ve katalogdaki şerit. İşlemler AiLibrary.tsx'te. */
import { useState, type Dispatch, type SetStateAction } from 'react'
import { Check, Copy, Download, Folder, FolderInput, FolderPlus, Image as ImageIcon, Inbox, LayoutGrid, Layers, List, Music, Pencil, Play, RefreshCw, Repeat, Settings2, Share2, Sparkles, Trash2, Wand2, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { AI_JOB_SORTS, AI_LIBRARY_CATS, formatDuration, isLiveJob, isQueuedJob, isRunningJob, type AiJob, type AiJobSort, type AiJobStatus, type AiJobType, type AiLibraryCat } from '@/lib/aiStudio/model'
import { colorOf, newFolderId, type FolderColor, type FolderOp, type FolderState } from '@/lib/media/projectFolders'
import { Button, Drawer, EmptyState, Field, Note, OverflowMenu, Panel, Pill, Progress, SearchInput, Segmented, type MenuItem, type Tone } from '../../ui'
import { dateTr } from '../taskMeta'
import { ColorRow } from './bits'
import { AI_TOOLS } from './tools'

type Job = AiJob & { urls: string[] }
type Set_<T> = Dispatch<SetStateAction<T>>
export interface AiLibraryCtl {
  mode: 'full' | 'recent' | 'strip'
  type?: AiJobType
  openLibrary?: () => void
  jobs: Job[]
  list: Job[]
  counts: Record<string, number>
  reload: () => unknown
  reuse: (tab: AiJobType, o: Job['outputs'][number], url: string) => void
  editInForm: (j: Job) => void
  onCancel: (id: string) => void
  cat: AiLibraryCat | 'tum'; setCat: Set_<AiLibraryCat | 'tum'>
  folder: string; setFolder: Set_<string>
  status: AiJobStatus | 'tum'; setStatus: Set_<AiJobStatus | 'tum'>
  sort: AiJobSort; setSort: Set_<AiJobSort>
  view: 'grid' | 'list'; setView: Set_<'grid' | 'list'>
  q: string; setQ: Set_<string>
  sel: Set<string>; setSel: Set_<Set<string>>; toggle: (id: string) => void
  folders: FolderState
  folderOf: (id: string) => string | undefined
  folderOp: (op: FolderOp) => Promise<boolean>
  moveTo: (ids: string[], folderId: string | null) => Promise<unknown>
  rename: (j: Job, title: string) => Promise<unknown>
  remove: (ids: string[]) => Promise<void>
  retry: (j: Job) => Promise<void>
  toProject: (j: Job, i: number) => Promise<void>
  toMusic: (j: Job, i: number) => Promise<void>
  copyLink: (url: string) => Promise<void>
  busy: string | null
  titleOf: (j: Job) => string
}
const STATUS: Record<AiJobStatus, [string, Tone]> = { hazir: ['Hazır', 'ok'], calisiyor: ['Üretiliyor', 'info'], sirada: ['Sırada', 'neutral'], uretiliyor: ['Üretiliyor', 'info'], bekliyor: ['Bekliyor', 'warn'], hata: ['Hata', 'err'], iptal: ['İptal', 'neutral'] }
const live = (j: Job) => isLiveJob(j.status)
const firstMedia = (j: Job) => j.outputs.findIndex((o, i) => !!j.urls[i] && (o.kind === 'video' || o.kind === 'image'))

function JobThumb({ j, className }: { j: Job; className?: string }) {
  const i = firstMedia(j)
  const Icon = AI_TOOLS[j.type].icon
  const audio = j.outputs.some((o, k) => o.kind === 'audio' && !!j.urls[k])
  return (
    <span className={cn('st-media', className)}>
      {i >= 0 && j.outputs[i]!.kind === 'video' ? <video src={j.urls[i]} muted playsInline preload="metadata" className="absolute inset-0 h-full w-full object-cover" /> : i >= 0 ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={j.urls[i]} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
      ) : <Icon className="h-6 w-6" aria-hidden="true" />}
      {audio || (i >= 0 && j.outputs[i]!.kind === 'video') ? <span className="absolute bottom-2 left-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white"><Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" /></span> : null}
    </span>
  )
}

type Dialog = { t: 'open'; id: string } | { t: 'rename'; id: string } | { t: 'move'; ids: string[] } | { t: 'delete'; ids: string[] } | { t: 'folder'; id: string | null } | null

export function AiLibraryV2(c: AiLibraryCtl) {
  const [dialog, setDialog] = useState<Dialog>(null)
  const [draft, setDraft] = useState('')
  const [color, setColor] = useState<FolderColor>('red')
  const [sure, setSure] = useState(false)
  const [saving, setSaving] = useState(false)
  const folders = c.folders.folders
  const open = (d: Dialog) => {
    const f = d?.t === 'folder' && d.id ? folders.find((x) => x.id === d.id) : undefined
    setDraft(d?.t === 'rename' ? c.jobs.find((j) => j.id === d.id)?.title ?? '' : f?.name ?? '')
    setColor(f?.color ?? 'red')
    setSure(false)
    setDialog(d)
  }
  const run = async (fn: () => Promise<unknown>) => {
    setSaving(true)
    const ok = await fn()
    setSaving(false)
    if (ok !== false) setDialog(null)
  }
  const pick = (fn: () => void) => () => (setDialog(null), fn())
  /** Çıktıya bağlı işlemler (her çıktı için) */
  const outputActions = (j: Job, i: number): MenuItem[] => {
    const o = j.outputs[i]!
    const url = j.urls[i]
    if (!url) return []
    const n = j.outputs.filter((x) => x.kind === o.kind).length > 1 ? ` ${i + 1}` : ''
    const media = o.kind === 'video' || o.kind === 'image'
    return [
      media ? { label: `Projede düzenle ve paylaş${n}`, icon: Share2, onSelect: () => void c.toProject(j, i) } : null,
      o.kind === 'audio' ? { label: `Müzik deposuna ekle${n}`, icon: Music, onSelect: () => void c.toMusic(j, i) } : null,
      o.kind === 'image' ? { label: `Videoya dönüştür${n}`, icon: ImageIcon, onSelect: pick(() => c.reuse('video', o, url)) } : null,
      o.kind === 'image' ? { label: `Filmde karakter yap${n}`, icon: Wand2, onSelect: pick(() => c.reuse('film', o, url)) } : null,
      o.kind === 'video' ? { label: `Görünümünü değiştir${n}`, icon: Repeat, onSelect: pick(() => c.reuse('v2v', o, url)) } : null,
      media ? { label: `Kaliteyi artır${n}`, icon: Sparkles, onSelect: pick(() => c.reuse('kalite', o, url)) } : null,
      { label: o.kind === 'text' ? (o.path.endsWith('.srt') ? 'Altyazıyı indir' : 'Açıklamayı indir') : `İndir${n}`, icon: Download, onSelect: () => void window.open(url, '_blank', 'noopener') },
      o.kind !== 'text' ? { label: `Bağlantıyı kopyala${n}`, icon: Copy, onSelect: () => void c.copyLink(url) } : null,
    ].filter((x): x is Exclude<typeof x, null> => x !== null)
  }
  const jobActions = (j: Job): Array<MenuItem | false> => [
    { label: 'Yeniden adlandır', icon: Pencil, onSelect: () => open({ t: 'rename', id: j.id }) },
    { label: 'Formda düzenle', icon: Wand2, onSelect: pick(() => c.editInForm(j)) },
    !live(j) && { label: j.status === 'hata' ? 'Tekrar dene' : 'Aynı ayarla tekrar üret', icon: RefreshCw, onSelect: () => void c.retry(j) },
    isQueuedJob(j.status) && { label: 'İptal et', icon: X, onSelect: () => c.onCancel(j.id) },
    { label: 'Klasöre taşı', icon: FolderInput, onSelect: () => open({ t: 'move', ids: [j.id] }) },
    { label: 'Sil', icon: Trash2, danger: true, onSelect: () => open({ t: 'delete', ids: [j.id] }) },
  ]
  const menu = (j: Job) => <OverflowMenu label={`${c.titleOf(j)} işlemleri`} items={[...j.outputs.flatMap((_, i) => outputActions(j, i)), ...jobActions(j)]} />
  const pill = (j: Job) => <Pill tone={STATUS[j.status][1]}>{STATUS[j.status][0]}{isRunningJob(j.status) ? ` %${Math.round(j.progress * 100)}` : ''}</Pill>
  const meta = (j: Job) => `${AI_TOOLS[j.type].title} · ${dateTr(j.createdAt)}`
  const check = (j: Job, cls?: string) => <input type="checkbox" aria-label={`${c.titleOf(j)} seç`} checked={c.sel.has(j.id)} onChange={() => c.toggle(j.id)} className={cn('st-check', cls)} />
  const folderTag = (j: Job) => {
    const f = folders.find((x) => x.id === c.folderOf(j.id))
    return f ? <span className="inline-flex min-w-0 items-center gap-1.5"><span className={cn('h-2 w-2 shrink-0 rounded-full', colorOf(f.color).dot)} /><span className="truncate">{f.name}</span></span> : null
  }

  const shown = dialog?.t === 'open' ? c.jobs.find((j) => j.id === dialog.id) : undefined
  const drawers = (
    <>
      <Drawer open={!!shown} onClose={() => setDialog(null)} title={shown ? c.titleOf(shown) : ''} width={560}>
        {shown ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">{pill(shown)}<span className="st-meta">{meta(shown)}{shown.gpuSeconds ? ` · GPU ${formatDuration(shown.gpuSeconds)}` : ''}</span></div>
            {isRunningJob(shown.status) ? <Progress value={shown.progress * 100} label="Üretim ilerlemesi" /> : null}
            {shown.message && shown.status !== 'hazir' ? <p className="st-meta">{shown.message}</p> : null}
            {shown.error ? <Note tone="err">{shown.error}</Note> : null}
            {shown.outputs.map((o, i) => {
              const url = shown.urls[i]
              if (!url) return null
              const acts = outputActions(shown, i)
              return (
                <div key={o.path} className="space-y-3">
                  {o.kind === 'video' ? <video src={url} controls playsInline className="max-h-[420px] w-full rounded-lg bg-[rgb(var(--st-navy))] object-contain" /> : o.kind === 'image' ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={url} alt={`Çıktı ${i + 1}`} className="max-h-[420px] w-full rounded-lg bg-[rgb(var(--st-navy))] object-contain" />
                  ) : o.kind === 'audio' ? <audio src={url} controls className="w-full" /> : null}
                  <div className="flex flex-wrap gap-2">{acts.map((a, k) => <Button key={a.label} size="sm" variant={k === 0 && o.kind !== 'text' ? 'primary' : 'secondary'} icon={a.icon} disabled={!!c.busy} onClick={a.onSelect}>{a.label}</Button>)}</div>
                </div>
              )
            })}
            {shown.input.text ? <div><h3 className="st-h3 mb-1">Metin</h3><p className="st-text whitespace-pre-wrap">{shown.input.text}</p></div> : null}
            <div className="flex flex-wrap gap-2 border-t border-[rgb(var(--color-border))] pt-4">{jobActions(shown).filter((a): a is MenuItem => !!a).map((a) => <Button key={a.label} size="sm" variant={a.danger ? 'danger' : 'ghost'} icon={a.icon} disabled={!!c.busy} onClick={a.onSelect}>{a.label}</Button>)}</div>
          </div>
        ) : null}
      </Drawer>
      <Drawer open={dialog?.t === 'rename'} onClose={() => setDialog(null)} title="Yeniden adlandır" footer={<><Button onClick={() => setDialog(null)}>Vazgeç</Button><Button variant="primary" busy={saving} onClick={() => dialog?.t === 'rename' && void run(async () => { const j = c.jobs.find((x) => x.id === dialog.id); if (j) await c.rename(j, draft) })}>Kaydet</Button></>}>
        <Field label="Ad" hint="Boş bırakırsanız metnin başı ad olarak kullanılır."><input value={draft} maxLength={80} onChange={(e) => setDraft(e.target.value)} className="st-input" /></Field>
      </Drawer>
      <Drawer open={dialog?.t === 'delete'} onClose={() => setDialog(null)} title="Üretimi sil" footer={<><Button onClick={() => setDialog(null)}>Vazgeç</Button><Button variant="primary" icon={Trash2} busy={saving} onClick={() => dialog?.t === 'delete' && void run(() => c.remove(dialog.ids))}>Kalıcı olarak sil</Button></>}>
        {dialog?.t === 'delete' ? <Note tone="warn">{dialog.ids.length === 1 ? 'Bu üretim ve dosyaları' : `${dialog.ids.length} üretim ve dosyaları`} kalıcı olarak silinecek; geri alınamaz. Hazır avatar, habere bağlı görüntü ve ses klonu denemesi dosyaları korunur.</Note> : null}
      </Drawer>
      <Drawer open={dialog?.t === 'move'} onClose={() => setDialog(null)} title="Klasöre taşı">
        {dialog?.t === 'move' ? (
          <div className="flex flex-col gap-1">
            {folders.map((f) => <button key={f.id} type="button" disabled={saving} onClick={() => void run(() => c.moveTo(dialog.ids, f.id))} className="st-menu-item h-11"><span className={cn('h-3 w-3 rounded-full', colorOf(f.color).dot)} /><span className="min-w-0 flex-1 truncate">{f.name}</span>{dialog.ids.length === 1 && c.folderOf(dialog.ids[0]!) === f.id ? <Check aria-label="Şu anki klasör" /> : null}</button>)}
            {dialog.ids.some((id) => c.folderOf(id)) ? <button type="button" disabled={saving} onClick={() => void run(() => c.moveTo(dialog.ids, null))} className="st-menu-item h-11"><Inbox aria-hidden="true" /> Klasörden çıkar</button> : null}
            <div className="mt-3 space-y-3 border-t border-[rgb(var(--color-border))] pt-4">
              <Field label="Yeni klasör adı"><input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={40} className="st-input" /></Field>
              <ColorRow value={color} onPick={setColor} />
              <Button icon={FolderPlus} busy={saving} disabled={!draft.trim()} onClick={() => void run(async () => { const id = newFolderId(); return (await c.folderOp({ op: 'create', id, name: draft.trim(), color })) && (await c.moveTo(dialog.ids, id)) })}>Oluştur ve taşı</Button>
            </div>
          </div>
        ) : null}
      </Drawer>
      <Drawer open={dialog?.t === 'folder'} onClose={() => setDialog(null)} title={dialog?.t === 'folder' && dialog.id ? 'Klasör ayarları' : 'Yeni klasör'} footer={<><Button onClick={() => setDialog(null)}>Vazgeç</Button><Button variant="primary" busy={saving} disabled={!draft.trim()} onClick={() => dialog?.t === 'folder' && void run(() => c.folderOp(dialog.id ? { op: 'update', id: dialog.id, name: draft.trim(), color } : { op: 'create', id: newFolderId(), name: draft.trim(), color }))}>{dialog?.t === 'folder' && dialog.id ? 'Kaydet' : 'Oluştur'}</Button></>}>
        <div className="space-y-5">
          <Field label="Klasör adı" hint="Klasörler Projelerim ile ortaktır."><input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Örnek: Seçim" maxLength={40} className="st-input" /></Field>
          <div><span className="st-label">Renk</span><ColorRow value={color} onPick={setColor} /></div>
          {dialog?.t === 'folder' && dialog.id ? (sure ? <Note tone="warn"><p>Klasör silinir; içindekiler silinmez, klasörsüz kalır. Projelerim’den de kalkar.</p><div className="mt-3 flex gap-2"><Button size="sm" variant="danger" busy={saving} onClick={() => void run(async () => { const id = dialog.id!; const ok = await c.folderOp({ op: 'delete', id }); if (ok && c.folder === id) c.setFolder('tum'); return ok })}>Klasörü sil</Button><Button size="sm" onClick={() => setSure(false)}>Vazgeç</Button></div></Note> : <Button variant="danger" icon={Trash2} onClick={() => setSure(true)}>Klasörü sil</Button>) : null}
        </div>
      </Drawer>
    </>
  )

  const card = (j: Job, selectable = true) => (
    <li key={j.id} data-interactive="" data-selected={c.sel.has(j.id) || undefined} className="st-tile group relative rounded-xl">
      <button type="button" onClick={() => open({ t: 'open', id: j.id })} aria-label={`${c.titleOf(j)} aç`} className="block w-full"><JobThumb j={j} className="aspect-[4/3] w-full" /></button>
      {isRunningJob(j.status) ? <span className="absolute inset-x-0 bottom-0"><Progress value={j.progress * 100} label="Üretim ilerlemesi" /></span> : null}
      {selectable ? <span className={cn('absolute left-2 top-2 flex h-7 w-7 items-center justify-center rounded-md bg-[rgb(var(--color-card))] shadow', !c.sel.size && 'opacity-0 focus-within:opacity-100 group-hover:opacity-100 max-lg:opacity-100')}>{check(j)}</span> : null}
      <div className="p-3">
        <div className="flex items-start gap-1">
          <button type="button" onClick={() => open({ t: 'open', id: j.id })} className="st-h3 min-w-0 flex-1 text-left hover:underline"><span className="line-clamp-2">{c.titleOf(j)}</span></button>
          <span className="-mr-1.5 -mt-1.5">{menu(j)}</span>
        </div>
        <div className="mt-1 flex items-center justify-between gap-2">{pill(j)}<span className="st-meta truncate">{AI_TOOLS[j.type].title}</span></div>
        <p className="st-meta mt-2 flex items-center gap-2 text-[12px]"><span className="shrink-0">{dateTr(j.createdAt)}</span>{folderTag(j)}</p>
      </div>
    </li>
  )

  if (c.mode === 'strip') {
    const jobs = [...c.jobs].sort((a, b) => Number(live(b)) - Number(live(a)) || b.createdAt - a.createdAt).slice(0, 5)
    return (
      <section aria-label="Son üretimler">
        <div className="mb-3 flex items-center justify-between gap-3"><h2 className="st-h2">Son üretimler</h2>{c.jobs.length ? <button type="button" onClick={c.openLibrary} className="st-link text-[14px]">Tümünü gör ({c.jobs.length})</button> : null}</div>
        {jobs.length ? <ul className="grid grid-cols-2 gap-4 max-sm:gap-3 md:grid-cols-3 xl:grid-cols-5">{jobs.map((j) => card(j, false))}</ul> : <div className="st-panel"><EmptyState compact icon={Sparkles} title="Henüz üretim yok" text="Yukarıdan bir araç seçin; sonuçlar burada görünür." /></div>}
        {drawers}
      </section>
    )
  }
  if (c.mode === 'recent') {
    const jobs = c.jobs.filter((j) => j.type === c.type).sort((a, b) => b.createdAt - a.createdAt).slice(0, 6)
    return (
      <>
        <Panel title="Son sonuçlar" action={jobs.length ? <button type="button" onClick={c.openLibrary} className="st-link text-[13px]">Tümü</button> : null} bodyClassName="p-0">
          {jobs.length ? (
            <ul>
              {jobs.map((j) => (
                <li key={j.id} className="flex items-center gap-3 border-b border-[rgb(var(--border-subtle))] px-4 py-3 last:border-b-0">
                  <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => open({ t: 'open', id: j.id })}><JobThumb j={j} className="h-14 w-14 shrink-0 rounded-lg" /></button>
                  <div className="min-w-0 flex-1">
                    <button type="button" onClick={() => open({ t: 'open', id: j.id })} className="st-h3 block max-w-full truncate text-left hover:underline">{c.titleOf(j)}</button>
                    <div className="mt-1 flex items-center gap-2">{j.status === 'hazir' ? null : pill(j)}<span className="st-meta truncate text-[12px]">{dateTr(j.createdAt)}</span></div>
                    {j.error ? <p className="mt-1 truncate text-[12px] text-[rgb(var(--st-err))]" title={j.error}>{j.error}</p> : null}
                  </div>
                  {menu(j)}
                </li>
              ))}
            </ul>
          ) : <EmptyState compact icon={c.type ? AI_TOOLS[c.type].icon : Sparkles} title="Henüz sonuç yok" text="Bu araçla ürettikleriniz burada listelenir." />}
        </Panel>
        {drawers}
      </>
    )
  }

  const filtered = Boolean(c.q || c.status !== 'tum' || c.cat !== 'tum' || c.folder !== 'tum')
  const clear = () => (c.setQ(''), c.setStatus('tum'), c.setCat('tum'), c.setFolder('tum'))
  const place = (key: string, on: boolean, name: string, count: number | undefined, icon: React.ReactNode, go: () => void) => (
    <button key={key} type="button" aria-current={on ? 'true' : undefined} onClick={go} className={cn('flex h-10 min-w-0 shrink-0 items-center gap-3 rounded-lg px-3 text-left text-[14px] font-medium lg:w-full lg:shrink', on ? 'bg-[rgb(var(--st-info-soft))] font-semibold text-[rgb(var(--st-info))]' : 'text-[rgb(var(--color-body))] hover:bg-[rgb(var(--color-surface))]')}>
      {icon}<span className="min-w-0 truncate lg:flex-1">{name}</span><span className="text-[13px] tabular-nums opacity-70">{count ?? 0}</span>
    </button>
  )
  const ico = 'h-[18px] w-[18px] shrink-0'
  const catIcon: Record<AiLibraryCat, typeof Layers> = { video: AI_TOOLS.video.icon, sunum: AI_TOOLS.sunum.icon, avatar: AI_TOOLS.avatar.icon, gorsel: AI_TOOLS.image.icon, ses: AI_TOOLS.tts.icon, muzik: Music, kalite: AI_TOOLS.kalite.icon }
  const head = 'px-3 pb-1 pt-3 text-[12px] font-semibold text-[rgb(var(--color-muted))] max-lg:hidden'
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[248px_minmax(0,1fr)]">
      <aside aria-label="Türler ve klasörler" className="st-panel p-2 lg:sticky lg:top-0">
        <div className="scrollbar-hide flex gap-1 overflow-x-auto lg:flex-col">
          {place('tum', c.cat === 'tum' && c.folder === 'tum', 'Bütün üretimler', c.counts.tum, <Layers className={ico} aria-hidden="true" />, () => (c.setCat('tum'), c.setFolder('tum')))}
          {AI_LIBRARY_CATS.map((k) => {
            const I = catIcon[k.id]
            return place(k.id, c.cat === k.id, k.label, c.counts[`cat:${k.id}`], <I className={ico} aria-hidden="true" />, () => c.setCat(c.cat === k.id ? 'tum' : k.id))
          })}
          <p className={head}>Klasörler</p>
          {folders.map((f) => (
            <div key={f.id} className="flex shrink-0 items-center">
              {place(f.id, c.folder === f.id, f.name, c.counts[`f:${f.id}`], <Folder className={cn(ico, 'fill-current', colorOf(f.color).text)} aria-hidden="true" />, () => c.setFolder(c.folder === f.id ? 'tum' : f.id))}
              <button type="button" aria-label={`${f.name} klasör ayarları`} title="Klasör ayarları" onClick={() => open({ t: 'folder', id: f.id })} className="st-icon-btn w-8"><Settings2 aria-hidden="true" /></button>
            </div>
          ))}
          {place('yok', c.folder === 'yok', 'Klasörsüz', c.counts.yok, <Inbox className={ico} aria-hidden="true" />, () => c.setFolder(c.folder === 'yok' ? 'tum' : 'yok'))}
          <button type="button" onClick={() => open({ t: 'folder', id: null })} className="flex h-10 shrink-0 items-center gap-3 rounded-lg px-3 text-[14px] font-semibold text-[rgb(var(--st-brand-ink))] hover:bg-[rgb(var(--color-surface))]"><FolderPlus className={ico} aria-hidden="true" /> Yeni klasör</button>
        </div>
      </aside>
      <section aria-label="Üretimler" className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <SearchInput value={c.q} onChange={c.setQ} placeholder="Ad ya da metinde ara" className="w-full sm:w-60 2xl:w-80" />
          <select value={c.status} onChange={(e) => c.setStatus(e.target.value as AiJobStatus | 'tum')} aria-label="Durum" className="st-input w-auto max-sm:w-[calc(50%-6px)]"><option value="tum">Tüm durumlar</option>{(Object.keys(STATUS) as AiJobStatus[]).map((s) => <option key={s} value={s}>{STATUS[s][0]}</option>)}</select>
          <select value={c.sort} onChange={(e) => c.setSort(e.target.value as AiJobSort)} aria-label="Sıralama" className="st-input w-auto max-sm:w-[calc(50%-6px)]">{AI_JOB_SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
          <div className="ml-auto flex items-center gap-2">
            <Button variant="ghost" size="sm" icon={RefreshCw} onClick={() => void c.reload()}>Yenile</Button>
            <Segmented label="Görünüm" value={c.view} onChange={c.setView} options={[{ id: 'grid', label: <span className="sr-only">Izgara</span>, icon: LayoutGrid }, { id: 'list', label: <span className="sr-only">Liste</span>, icon: List }]} />
          </div>
        </div>
        {c.sel.size ? (
          <div className="st-panel sticky top-0 z-10 mb-4 flex flex-wrap items-center gap-2 px-4 py-2">
            <b className="mr-2 text-[14px]">{c.sel.size} üretim seçili</b>
            <Button size="sm" onClick={() => c.setSel(new Set(c.list.map((j) => j.id)))}>Görünenlerin hepsi</Button>
            <Button size="sm" icon={FolderInput} onClick={() => open({ t: 'move', ids: [...c.sel] })}>Klasöre taşı</Button>
            <Button size="sm" variant="danger" icon={Trash2} onClick={() => open({ t: 'delete', ids: [...c.sel] })}>Sil</Button>
            <Button size="sm" variant="ghost" className="ml-auto" onClick={() => c.setSel(new Set())}>Seçimi kaldır</Button>
          </div>
        ) : c.status === 'hata' && c.list.length ? <div className="mb-4 flex justify-end"><Button size="sm" variant="danger" icon={Trash2} onClick={() => open({ t: 'delete', ids: c.list.map((j) => j.id) })}>Görünen hatalıları sil ({c.list.length})</Button></div> : null}
        {!c.list.length ? (
          <div className="st-panel"><EmptyState icon={Sparkles} title={filtered ? 'Eşleşen üretim yok' : 'Henüz üretim yok'} text={filtered ? 'Aramayı ya da süzgeçleri değiştirin.' : 'AI araçlarıyla ürettiğiniz video, görsel ve sesler burada toplanır.'} action={filtered ? <Button size="sm" onClick={clear}>Süzgeçleri temizle</Button> : null} /></div>
        ) : c.view === 'grid' ? <ul className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4 max-sm:grid-cols-2 max-sm:gap-3">{c.list.map((j) => card(j))}</ul> : (
          <ul className="st-panel overflow-hidden">
            {c.list.map((j) => (
              <li key={j.id} className={cn('flex items-center gap-4 border-b border-[rgb(var(--border-subtle))] px-4 py-2.5 last:border-b-0 max-sm:gap-3 max-sm:px-3', c.sel.has(j.id) && 'bg-[rgb(var(--st-info-soft))]')}>
                {check(j)}
                <button type="button" onClick={() => open({ t: 'open', id: j.id })} tabIndex={-1} aria-hidden="true"><JobThumb j={j} className="h-12 w-16 shrink-0 rounded-lg" /></button>
                <div className="min-w-0 flex-1"><button type="button" onClick={() => open({ t: 'open', id: j.id })} className="st-h3 block max-w-full truncate text-left hover:underline">{c.titleOf(j)}</button><span className="st-meta flex items-center gap-2"><span className="truncate">{meta(j)}</span>{folderTag(j)}</span></div>
                {j.gpuSeconds ? <span className="st-meta shrink-0 max-xl:hidden">GPU {formatDuration(j.gpuSeconds)}</span> : null}
                <span className="max-sm:hidden">{pill(j)}</span>
                {menu(j)}
              </li>
            ))}
          </ul>
        )}
      </section>
      {drawers}
    </div>
  )
}
