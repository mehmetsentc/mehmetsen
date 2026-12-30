'use client'

/**
 * AI STÜDYO · KÜTÜPHANE — üretilen her şey tek yerde.
 * Sol: kategoriler (Videolar, Görseller, Seslendirme, Şarkı/müzik…) ve klasörler (Medya Merkezi projeleriyle ORTAK klasörler).
 * Üst: arama, durum süzgeci, sıralama, ızgara/liste görünümü. Kart: önizleme, ad, durum, tarih, GPU süresi, klasör.
 * Her işte: yeniden adlandır · klasöre taşı · formda düzenle · tekrar üret · indir · bağlantı kopyala ·
 * paylaş (Medya Merkezi projesinde düzenle ve hesaplara gönder / müzik deposuna ekle) · sil (onaylı).
 * Çoklu seçimle toplu taşıma ve silme. Tarayıcı onay penceresi kullanılmaz (satır içi onay).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import toast from 'react-hot-toast'
import {
  Check, ChevronDown, Copy, Download, Folder, FolderInput, FolderPlus, Image as ImageIcon, LayoutGrid, List, Loader2, MoreHorizontal, Music, Pencil,
  RefreshCw, Search, Share2, Sparkles, Trash2, Wand2, X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { AiLibraryV2 } from '@/components/media-studio/views/ai/AiLibraryV2'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { usdText } from '@/lib/aiStudio/paid'
import {
  AI_JOB_LABEL, AI_JOB_SORTS, AI_LIBRARY_CATS, AI_STATUS_LABEL, formatDuration, isLiveJob, isQueuedJob, isRunningJob, libraryCatOf, sortFilterJobs,
  type AiJob, type AiJobSort, type AiJobStatus, type AiJobType, type AiLibraryCat,
} from '@/lib/aiStudio/model'
import { EMPTY_FOLDERS, FOLDER_COLORS, applyFolderOp, colorOf, newFolderId, normalizeFolderState, type FolderColor, type FolderOp, type FolderState } from '@/lib/media/projectFolders'

export type LibJob = AiJob & { urls: string[] }
type Out = LibJob['outputs'][number]
const API = '/api/admin/ai-studio'
const FOLDER_API = '/api/admin/video/folders'
const key = (id: string) => `ai:${id}`
const muted = 'text-[rgb(var(--color-muted))]'
const chip = 'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[12px] font-semibold'
const iconBtn = 'inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-[rgb(var(--color-surface))]'
const STATUS_TONE: Record<AiJobStatus, string> = {
  hazir: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  calisiyor: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  sirada: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  uretiliyor: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  bekliyor: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  hata: 'bg-red-500/15 text-red-700 dark:text-red-300',
  iptal: 'bg-slate-500/15 text-slate-600 dark:text-slate-300',
}
const STATUS_FILTERS: Array<[AiJobStatus | 'tum', string]> = [['tum', 'Tümü'], ['hazir', 'Hazır'], ['calisiyor', 'Üretiliyor'], ['sirada', 'Sırada'], ['hata', 'Hatalı'], ['iptal', 'İptal']]

const titleOf = (j: LibJob) => j.title || (j.input.text ? j.input.text.slice(0, 70) : AI_JOB_LABEL[j.type])
const firstMedia = (j: LibJob) => j.outputs.findIndex((o, i) => !!j.urls[i] && (o.kind === 'video' || o.kind === 'image'))

function load<T>(k: string, d: T): T {
  try {
    const v = window.localStorage.getItem(k)
    return v ? (JSON.parse(v) as T) : d
  } catch {
    return d
  }
}
function save(k: string, v: unknown) {
  try {
    window.localStorage.setItem(k, JSON.stringify(v))
  } catch {
    /* depolama kapalı */
  }
}

export function AiLibrary(props: {
  jobs: LibJob[]
  reload: () => unknown
  /** çıktıyı başka bir sekmede kaynak olarak kullan (kalite, v2v, video, film) */
  reuse: (tab: AiJobType, o: Out, url: string) => void
  /** işin ayarlarını formda aç */
  editInForm: (j: LibJob) => void
  onCancel: (id: string) => void
  /** Medya Stüdyosu V2: tam kitaplık, bir aracın son sonuçları ya da katalog şeridi */
  mode?: 'full' | 'recent' | 'strip'
  type?: AiJobType
  openLibrary?: () => void
}) {
  const { active: shell } = useStudioShell()
  const router = useRouter()
  const [cat, setCat] = useState<AiLibraryCat | 'tum'>('tum')
  const [folder, setFolder] = useState<string | 'tum' | 'yok'>('tum')
  const [status, setStatus] = useState<AiJobStatus | 'tum'>('tum')
  const [sort, setSort] = useState<AiJobSort>('yeni')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [folders, setFolders] = useState<FolderState>(EMPTY_FOLDERS)
  const [menu, setMenu] = useState<string | null>(null)
  // menü sayfaya sabit konumda açılır (kartın içinde kırpılmaz); altta yer yoksa yukarı açılır
  const [menuPos, setMenuPos] = useState<{ left: number; top?: number; bottom?: number; maxH: number } | null>(null)
  const openMenu = (id: string, el: HTMLElement) => {
    if (menu === id) return setMenu(null)
    const r = el.getBoundingClientRect()
    const W = 240
    const left = Math.max(8, Math.min(window.innerWidth - W - 8, r.right - W))
    const below = window.innerHeight - r.bottom - 8
    const above = r.top - 8
    setMenuPos(below >= 360 || below >= above ? { left, top: r.bottom + 4, maxH: Math.max(200, below) } : { left, bottom: window.innerHeight - r.top + 4, maxH: Math.max(200, above) })
    setMenu(id)
  }
  useEffect(() => {
    if (!menu) return
    // menünün kendi içindeki kaydırma kapatmaz
    const close = (e: Event) => !(e.target instanceof Element && e.target.closest('[data-lib-menu]')) && setMenu(null)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [menu])
  const [renaming, setRenaming] = useState<string | null>(null)
  const [confirmDel, setConfirmDel] = useState<string[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [newFolder, setNewFolder] = useState<string | null>(null)
  const [folderEdit, setFolderEdit] = useState<string | null>(null)
  const [moveOpen, setMoveOpen] = useState(false)
  const titles = useRef<Record<string, string>>({})

  useEffect(() => {
    setSort(load('aiLib.sort', 'yeni'))
    setView(load('aiLib.view', 'grid'))
    void reelsCall<{ state: FolderState }>('GET', FOLDER_API).then((r) => r.ok && setFolders(normalizeFolderState(r.data.state)))
  }, [])
  useEffect(() => save('aiLib.sort', sort), [sort])
  useEffect(() => save('aiLib.view', view), [view])
  useEffect(() => {
    if (!menu) return
    const close = (e: MouseEvent) => !(e.target as HTMLElement).closest('[data-lib-menu]') && setMenu(null)
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [menu])

  const folderOf = (id: string) => folders.assign[key(id)]
  const counts = useMemo(() => {
    const c: Record<string, number> = { tum: props.jobs.length, yok: 0 }
    for (const j of props.jobs) {
      const k = libraryCatOf(j.type)
      c[`cat:${k}`] = (c[`cat:${k}`] ?? 0) + 1
      const f = folderOf(j.id)
      if (f) c[`f:${f}`] = (c[`f:${f}`] ?? 0) + 1
      else c.yok++
    }
    return c
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.jobs, folders])

  const list = useMemo(() => {
    const base = sortFilterJobs(props.jobs, { sort, status, cat, q })
    if (folder === 'tum') return base
    return base.filter((j) => (folder === 'yok' ? !folderOf(j.id) : folderOf(j.id) === folder))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.jobs, sort, status, cat, q, folder, folders])

  // ───── klasör işlemleri (Medya Merkezi ile ortak kayıt) ─────
  const folderOp = async (op: FolderOp) => {
    const before = folders
    const local = applyFolderOp(before, op, Date.now())
    if (!local.ok) return (toast.error(local.message), false)
    setFolders(local.value)
    const r = await reelsCall<{ state: FolderState }>('POST', FOLDER_API, op)
    if (!r.ok) return (setFolders(before), toast.error(r.error), false)
    setFolders(normalizeFolderState(r.data.state))
    return true
  }
  const moveTo = async (ids: string[], folderId: string | null) => {
    if (await folderOp({ op: 'move', keys: ids.map(key), folderId })) {
      toast.success(folderId ? `${ids.length} iş «${folders.folders.find((f) => f.id === folderId)?.name ?? 'klasör'}» klasörüne taşındı` : `${ids.length} iş klasörden çıkarıldı`)
      setMenu(null)
      setMoveOpen(false)
    }
  }

  // ───── iş işlemleri ─────
  const call = async <T,>(body: Record<string, unknown>, label: string) => {
    setBusy(label)
    const r = await reelsCall<T>('POST', API, body)
    setBusy(null)
    if (!r.ok) {
      toast.error(r.error)
      return null
    }
    return r.data
  }
  const rename = async (j: LibJob) => {
    const t = (titles.current[j.id] ?? '').trim()
    setRenaming(null)
    if (t === (j.title ?? '')) return
    if (await call({ action: 'rename', id: j.id, title: t }, `rn:${j.id}`)) (toast.success('Ad kaydedildi'), void props.reload())
  }
  const remove = async (ids: string[]) => {
    setConfirmDel(null)
    const d = await call<{ deleted: string[]; skipped: Array<{ id: string; reason: string }>; keptFiles: number }>({ action: 'delete', ids }, 'del')
    if (!d) return
    if (d.deleted.length) toast.success(`${d.deleted.length} iş silindi${d.keptFiles ? ` · başka yerde kullanılan ${d.keptFiles} dosya korundu` : ''}`)
    if (d.skipped.length) toast.error(`${d.skipped.length} iş silinmedi: ${d.skipped[0].reason}`)
    setSel(new Set())
    void props.reload()
  }
  const retry = async (j: LibJob, approveUsd?: number) => {
    setMenu(null)
    const paid = j.input.paid
    // Ücretli iş yeniden denenirken yeni harcama ayrıca onaylanır.
    if (paid && approveUsd === undefined) {
      toast((t) => (
        <span className="flex flex-wrap items-center gap-3 text-sm">
          Bu iş ücretli: en çok {usdText(paid.maxUsd)}.
          <button type="button" className="rounded-lg border px-3 py-1.5 font-semibold" onClick={() => (toast.dismiss(t.id), void retry(j, paid.maxUsd))}>Onayla ve üret</button>
          <button type="button" className="px-2 py-1.5" onClick={() => toast.dismiss(t.id)}>Vazgeç</button>
        </span>
      ), { duration: 20_000 })
      return
    }
    const d = await call<{ gpuError: string | null; free?: boolean }>({ action: 'retry', id: j.id, ...(approveUsd === undefined ? {} : { approveUsd }) }, `rt:${j.id}`)
    if (!d) return
    toast.success(d.free ? 'Aynı ayarlarla yeniden sıraya alındı' : d.gpuError ? `Sıraya alındı (GPU açılamadı: ${d.gpuError})` : 'Aynı ayarlarla yeniden sıraya alındı')
    void props.reload()
  }
  const toProject = async (j: LibJob, index: number) => {
    setMenu(null)
    const d = await call<{ projectId: string }>({ action: 'to-project', id: j.id, index }, `pj:${j.id}`)
    if (!d) return
    toast.success('Medya Merkezi projesi açılıyor — düzenleyip hesaplara gönderebilirsiniz')
    router.push(`/admin/video?e=${d.projectId}`)
  }
  const toMusic = async (j: LibJob, index: number) => {
    setMenu(null)
    const d = await call<{ track: { name: string } }>({ action: 'to-music', id: j.id, index }, `mu:${j.id}`)
    if (d) toast.success(`«${d.track.name}» müzik deposuna eklendi (Seslendirme Stüdyosu → Müzik)`)
  }
  const copyLink = async (url: string) => {
    setMenu(null)
    try {
      await navigator.clipboard.writeText(url)
      toast.success('Bağlantı kopyalandı (2 saat geçerli)')
    } catch {
      toast.error('Kopyalanamadı')
    }
  }
  const toggle = (id: string) => setSel((s) => {
    const n = new Set(s)
    if (n.has(id)) n.delete(id)
    else n.add(id)
    return n
  })

  if (shell)
    return (
      <AiLibraryV2
        {...{ mode: props.mode ?? 'full', type: props.type, openLibrary: props.openLibrary, jobs: props.jobs, reload: props.reload, reuse: props.reuse, editInForm: props.editInForm, onCancel: props.onCancel }}
        {...{ list, counts, cat, setCat, folder, setFolder, status, setStatus, sort, setSort, view, setView, q, setQ, sel, setSel, toggle, folders, folderOf, folderOp, moveTo, remove, retry, toProject, toMusic, copyLink, busy, titleOf }}
        rename={(j, t) => ((titles.current[j.id] = t), rename(j))}
      />
    )

  // ───── parçalar ─────
  const renderPreview = (j: LibJob, big: boolean) => {
    const i = firstMedia(j)
    const o = i >= 0 ? j.outputs[i] : null
    const audioI = j.outputs.findIndex((x, k) => x.kind === 'audio' && !!j.urls[k])
    if (o?.kind === 'video') return <video src={j.urls[i]} controls={big} muted playsInline preload="metadata" className="h-full w-full bg-black object-contain" onMouseEnter={(e) => !big && void e.currentTarget.play().catch(() => undefined)} onMouseLeave={(e) => !big && e.currentTarget.pause()} />
    // eslint-disable-next-line @next/next/no-img-element
    if (o?.kind === 'image') return <img src={j.urls[i]} alt={titleOf(j)} loading="lazy" className="h-full w-full object-cover" />
    if (audioI >= 0) return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-violet-500/20 to-fuchsia-500/10 p-3">
        <Music className="h-7 w-7 text-violet-500" />
        <audio src={j.urls[audioI]} controls className="w-full" />
      </div>
    )
    return (
      <div className={cn('flex h-full w-full flex-col items-center justify-center gap-1 p-3 text-center text-[11px]', muted)}>
        {isLiveJob(j.status) ? <Loader2 className="h-6 w-6 animate-spin" /> : j.status === 'hata' ? <X className="h-6 w-6 text-red-500" /> : <Sparkles className="h-6 w-6" />}
        {isRunningJob(j.status) ? `%${Math.round(j.progress * 100)}` : AI_STATUS_LABEL[j.status]}
      </div>
    )
  }

  const renderMenu = (j: LibJob) => {
    const items: Array<{ label: string; Icon: typeof Copy; on: () => void; danger?: boolean; sep?: boolean }> = []
    items.push({ label: 'Yeniden adlandır', Icon: Pencil, on: () => ((titles.current[j.id] = j.title ?? ''), setRenaming(j.id), setMenu(null)) })
    items.push({ label: 'Formda düzenle', Icon: Wand2, on: () => (setMenu(null), props.editInForm(j)) })
    if (!isLiveJob(j.status)) items.push({ label: j.status === 'hata' ? 'Tekrar dene' : 'Aynı ayarla tekrar üret', Icon: RefreshCw, on: () => void retry(j) })
    if (isQueuedJob(j.status)) items.push({ label: 'İptal et', Icon: X, on: () => (setMenu(null), props.onCancel(j.id)) })
    j.outputs.forEach((o, i) => {
      const url = j.urls[i]
      if (!url) return
      const n = j.outputs.filter((x) => x.kind === o.kind).length > 1 ? ` ${i + 1}` : ''
      if (o.kind === 'video' || o.kind === 'image') items.push({ label: `Projede düzenle ve paylaş${n}`, Icon: Share2, on: () => void toProject(j, i), sep: true })
      if (o.kind === 'audio') items.push({ label: `Müzik deposuna ekle${n}`, Icon: Music, on: () => void toMusic(j, i), sep: true })
      if (o.kind === 'video') {
        items.push({ label: 'Kaliteyi artır', Icon: Sparkles, on: () => (setMenu(null), props.reuse('kalite', o, url)) })
        items.push({ label: 'Videodan video', Icon: RefreshCw, on: () => (setMenu(null), props.reuse('v2v', o, url)) })
      }
      if (o.kind === 'image') {
        items.push({ label: 'Videoya dönüştür', Icon: ImageIcon, on: () => (setMenu(null), props.reuse('video', o, url)) })
        items.push({ label: 'Kaliteyi artır', Icon: Sparkles, on: () => (setMenu(null), props.reuse('kalite', o, url)) })
      }
      items.push({ label: o.kind === 'text' ? (o.path.endsWith('.srt') ? 'Altyazıyı indir' : 'Açıklamayı indir') : `İndir${n}`, Icon: Download, on: () => (setMenu(null), window.open(url, '_blank', 'noopener')) })
      if (o.kind !== 'text') items.push({ label: 'Bağlantıyı kopyala', Icon: Copy, on: () => void copyLink(url) })
    })
    items.push({ label: 'Sil', Icon: Trash2, on: () => (setMenu(null), setConfirmDel([j.id])), danger: true, sep: true })
    return (
      <div data-lib-menu style={menuPos ? { left: menuPos.left, top: menuPos.top, bottom: menuPos.bottom, maxHeight: menuPos.maxH } : undefined} className="fixed z-[80] w-60 overflow-y-auto rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] py-1 shadow-xl" role="menu">
        {items.map((it, k) => (
          <button key={k} type="button" role="menuitem" onClick={it.on} className={cn('flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13px] hover:bg-[rgb(var(--color-surface))]', it.danger && 'text-red-600', it.sep && k > 0 && 'border-t border-[rgb(var(--color-border))]')}>
            <it.Icon className="h-4 w-4 shrink-0" /> {it.label}
          </button>
        ))}
        <div className="border-t border-[rgb(var(--color-border))] px-3 py-1.5">
          <div className={cn('mb-1 text-[11px] font-semibold', muted)}>Klasöre taşı</div>
          <div className="flex max-h-32 flex-col overflow-auto">
            {folders.folders.map((f) => (
              <button key={f.id} type="button" onClick={() => void moveTo([j.id], f.id)} className="flex items-center gap-2 rounded px-1 py-1 text-left text-[12px] hover:bg-[rgb(var(--color-surface))]">
                <span className={cn('h-2 w-2 rounded-full', colorOf(f.color).dot)} /> {f.name} {folderOf(j.id) === f.id ? <Check className="ml-auto h-3.5 w-3.5" /> : null}
              </button>
            ))}
            {folderOf(j.id) ? <button type="button" onClick={() => void moveTo([j.id], null)} className={cn('rounded px-1 py-1 text-left text-[12px] hover:bg-[rgb(var(--color-surface))]', muted)}>Klasörden çıkar</button> : null}
            {!folders.folders.length ? <span className={cn('text-[12px]', muted)}>Önce soldan klasör oluşturun</span> : null}
          </div>
        </div>
      </div>
    )
  }

  const renderCard = (j: LibJob) => {
    const f = folderOf(j.id) ? folders.folders.find((x) => x.id === folderOf(j.id)) : undefined
    const picked = sel.has(j.id)
    const working = busy?.endsWith(`:${j.id}`)
    const Title = renaming === j.id ? (
      <input autoFocus defaultValue={j.title ?? ''} placeholder={titleOf(j)} maxLength={80} aria-label="İş adı" onChange={(e) => (titles.current[j.id] = e.target.value)} onBlur={() => void rename(j)} onKeyDown={(e) => (e.key === 'Enter' ? e.currentTarget.blur() : e.key === 'Escape' && setRenaming(null))} className="w-full rounded border border-[rgb(var(--color-brand))] bg-[rgb(var(--color-bg))] px-1.5 py-0.5 text-[13px]" />
    ) : (
      <button type="button" onDoubleClick={() => ((titles.current[j.id] = j.title ?? ''), setRenaming(j.id))} title="Çift tıklayıp yeniden adlandırın" className="line-clamp-2 text-left text-[13px] font-semibold leading-snug">{titleOf(j)}</button>
    )
    const meta = (
      <div className={cn('flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px]', muted)}>
        <span>{AI_JOB_LABEL[j.type]}</span>·<span>{new Date(j.createdAt).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
        {j.gpuSeconds ? (<>·<span>GPU {formatDuration(j.gpuSeconds)}</span></>) : null}
        {f ? <span className={cn('rounded px-1.5 font-semibold', colorOf(f.color).soft)}>{f.name}</span> : null}
      </div>
    )
    const actions = (
      <div className="relative flex shrink-0 items-center" data-lib-menu>
        {working ? <Loader2 className="mx-2 h-4 w-4 animate-spin" /> : null}
        <button type="button" aria-label="İşlemler" aria-haspopup="menu" aria-expanded={menu === j.id} onClick={(e) => openMenu(j.id, e.currentTarget)} className={iconBtn}><MoreHorizontal className="h-4 w-4" /></button>
        {menu === j.id ? renderMenu(j) : null}
      </div>
    )
    const check = (
      <button type="button" aria-label={picked ? 'Seçimi kaldır' : 'Seç'} aria-pressed={picked} onClick={() => toggle(j.id)} className={cn('flex h-5 w-5 items-center justify-center rounded border', picked ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand))] text-white' : 'border-white/80 bg-black/30 text-transparent')}>
        <Check className="h-3.5 w-3.5" />
      </button>
    )
    if (view === 'list') return (
      <li key={j.id} className={cn('relative flex items-center gap-3 rounded-lg border p-2', menu === j.id && 'z-30', picked ? 'border-[rgb(var(--color-brand))]' : 'border-[rgb(var(--color-border))]')}>
        {check}
        <div className="h-14 w-24 shrink-0 overflow-hidden rounded bg-[rgb(var(--color-surface))]">{renderPreview(j, false)}</div>
        <div className="min-w-0 flex-1">{Title}{meta}{j.error ? <div className="line-clamp-1 text-[11px] text-red-600" title={j.error}>{j.error}</div> : null}</div>
        <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold', STATUS_TONE[j.status])}>{AI_STATUS_LABEL[j.status]}{isRunningJob(j.status) ? ` %${Math.round(j.progress * 100)}` : ''}</span>
        {actions}
      </li>
    )
    return (
      <li key={j.id} className={cn('group relative flex min-w-0 flex-col rounded-xl border bg-[rgb(var(--color-card))]', menu === j.id && 'z-30', picked ? 'border-[rgb(var(--color-brand))] ring-1 ring-[rgb(var(--color-brand))]' : 'border-[rgb(var(--color-border))]')}>
        <div className={cn('relative w-full overflow-hidden rounded-t-xl bg-[rgb(var(--color-surface))]', j.type === 'uzun' ? 'aspect-video' : 'aspect-[4/5]')}>
          {renderPreview(j, false)}
          <span className="absolute left-2 top-2">{check}</span>
          <span className={cn('absolute right-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-bold backdrop-blur', STATUS_TONE[j.status])}>{AI_STATUS_LABEL[j.status]}{isRunningJob(j.status) ? ` %${Math.round(j.progress * 100)}` : ''}</span>
          {isRunningJob(j.status) ? <span className="absolute inset-x-0 bottom-0 h-1 bg-black/20"><span className="block h-full bg-amber-500" style={{ width: `${Math.round(j.progress * 100)}%` }} /></span> : null}
        </div>
        <div className="flex min-w-0 items-start gap-1 p-2.5">
          <div className="min-w-0 flex-1">{Title}{meta}{j.error ? <div className="mt-0.5 line-clamp-2 text-[11px] text-red-600" title={j.error}>{j.error}</div> : null}{j.message && j.status !== 'hazir' ? <div className={cn('mt-0.5 line-clamp-1 text-[11px]', muted)}>{j.message}</div> : null}</div>
          {actions}
        </div>
      </li>
    )
  }

  const side = (active: boolean) => cn('flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px]', active ? 'bg-[rgb(var(--color-brand))]/10 font-semibold text-[rgb(var(--color-brand))]' : 'hover:bg-[rgb(var(--color-surface))]')
  const n = (v: number | undefined) => <span className={cn('ml-auto text-[11px] tabular-nums', muted)}>{v ?? 0}</span>

  return (
    <section aria-label="AI Stüdyo kütüphanesi" className="rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-[15px] font-bold">Kütüphane <span className={cn('text-[13px] font-normal', muted)}>· {list.length} / {props.jobs.length}</span></h2>
        <label className="relative w-full sm:w-64">
          <Search className={cn('pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2', muted)} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ad ya da metinde ara…" aria-label="Kütüphanede ara" className="w-full rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] py-1.5 pl-8 pr-2 text-sm" />
        </label>
        <label className="relative">
          <span className="sr-only">Sıralama</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as AiJobSort)} className="appearance-none rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] py-1.5 pl-3 pr-8 text-sm">
            {AI_JOB_SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <ChevronDown className={cn('pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2', muted)} />
        </label>
        <div className="flex rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] p-0.5">
          <button type="button" aria-label="Izgara görünümü" aria-pressed={view === 'grid'} onClick={() => setView('grid')} className={cn('rounded-md p-1.5', view === 'grid' && 'bg-[rgb(var(--color-surface))]')}><LayoutGrid className="h-4 w-4" /></button>
          <button type="button" aria-label="Liste görünümü" aria-pressed={view === 'list'} onClick={() => setView('list')} className={cn('rounded-md p-1.5', view === 'list' && 'bg-[rgb(var(--color-surface))]')}><List className="h-4 w-4" /></button>
        </div>
        <button type="button" aria-label="Yenile" onClick={() => void props.reload()} className={cn(iconBtn, 'border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))]')}><RefreshCw className="h-4 w-4" /></button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
        {/* SOL: kategoriler + klasörler */}
        <aside className="flex flex-col gap-4 max-lg:flex-row max-lg:gap-2 max-lg:overflow-x-auto">
          <nav aria-label="Kategoriler" className="flex flex-col gap-0.5 max-lg:flex-row">
            <div className={cn('mb-1 px-2.5 text-[11px] font-bold uppercase tracking-wide max-lg:hidden', muted)}>Kategoriler</div>
            <button type="button" onClick={() => setCat('tum')} className={cn(side(cat === 'tum'), 'max-lg:whitespace-nowrap')}>Tümü {n(counts.tum)}</button>
            {AI_LIBRARY_CATS.map((c) => (
              <button key={c.id} type="button" onClick={() => setCat(c.id)} className={cn(side(cat === c.id), 'max-lg:whitespace-nowrap')}>{c.label} {n(counts[`cat:${c.id}`])}</button>
            ))}
          </nav>
          <nav aria-label="Klasörler" className="flex flex-col gap-0.5 max-lg:flex-row">
            <div className={cn('mb-1 flex items-center px-2.5 text-[11px] font-bold uppercase tracking-wide max-lg:hidden', muted)}>
              Klasörler
              <button type="button" aria-label="Yeni klasör" onClick={() => setNewFolder('')} className="ml-auto rounded p-0.5 hover:bg-[rgb(var(--color-bg))]"><FolderPlus className="h-4 w-4" /></button>
            </div>
            <button type="button" onClick={() => setFolder('tum')} className={cn(side(folder === 'tum'), 'max-lg:whitespace-nowrap')}><Folder className="h-4 w-4" /> Bütün klasörler</button>
            {folders.folders.map((f) => folderEdit === f.id ? (
              <FolderEditor key={f.id} name={f.name} color={f.color} onSave={async (name, color) => (await folderOp({ op: 'update', id: f.id, name, color })) && setFolderEdit(null)} onDelete={async () => { if (await folderOp({ op: 'delete', id: f.id })) { setFolderEdit(null); if (folder === f.id) setFolder('tum'); toast.success('Klasör silindi; içindeki işler klasörsüz kaldı') } }} onClose={() => setFolderEdit(null)} />
            ) : (
              <div key={f.id} className="group/f flex items-center">
                <button type="button" onClick={() => setFolder(f.id)} className={cn(side(folder === f.id), 'max-lg:whitespace-nowrap')}><span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', colorOf(f.color).dot)} /> <span className="truncate">{f.name}</span> {n(counts[`f:${f.id}`])}</button>
                <button type="button" aria-label={`${f.name} klasörünü düzenle`} onClick={() => setFolderEdit(f.id)} className="ml-0.5 rounded p-1 opacity-0 hover:bg-[rgb(var(--color-bg))] group-hover/f:opacity-100 focus:opacity-100"><Pencil className="h-3.5 w-3.5" /></button>
              </div>
            ))}
            <button type="button" onClick={() => setFolder('yok')} className={cn(side(folder === 'yok'), 'max-lg:whitespace-nowrap')}><span className={muted}>Klasörsüz</span> {n(counts.yok)}</button>
            {newFolder !== null ? (
              <FolderEditor name="" color="sky" onSave={async (name, color) => (await folderOp({ op: 'create', id: newFolderId(), name, color })) && setNewFolder(null)} onClose={() => setNewFolder(null)} />
            ) : (
              <button type="button" onClick={() => setNewFolder('')} className={cn(side(false), 'text-[rgb(var(--color-brand))] max-lg:whitespace-nowrap')}><FolderPlus className="h-4 w-4" /> Yeni klasör</button>
            )}
            <p className={cn('px-2.5 pt-1 text-[11px] leading-snug max-lg:hidden', muted)}>Klasörler Medya Merkezi projeleriyle ortaktır.</p>
          </nav>
        </aside>

        {/* SAĞ: süzgeç + liste */}
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Durum">
            {STATUS_FILTERS.map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={status === id} onClick={() => setStatus(id)} className={cn(chip, status === id ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand))]/10 text-[rgb(var(--color-brand))]' : 'border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))]')}>{label}</button>
            ))}
            {status === 'hata' && list.length ? <button type="button" onClick={() => setConfirmDel(list.map((j) => j.id))} className={cn(chip, 'ml-auto border-red-300 text-red-600')}><Trash2 className="h-3.5 w-3.5" /> Hatalıların hepsini sil</button> : null}
          </div>

          {sel.size ? (
            <div className="sticky top-0 z-20 flex flex-wrap items-center gap-2 rounded-lg border border-[rgb(var(--color-brand))] bg-[rgb(var(--color-card))] px-3 py-2 shadow-sm">
              <span className="text-[13px] font-semibold">{sel.size} seçili</span>
              <button type="button" onClick={() => setSel(new Set(list.map((j) => j.id)))} className="text-[12px] underline">Görünenlerin hepsi</button>
              <div className="relative ml-auto" data-lib-menu>
                <button type="button" onClick={() => setMoveOpen((v) => !v)} className={cn(chip, 'border-[rgb(var(--color-border))]')}><FolderInput className="h-3.5 w-3.5" /> Taşı</button>
                {moveOpen ? (
                  <div data-lib-menu className="absolute right-0 top-9 z-30 w-52 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-1 shadow-xl">
                    {folders.folders.map((f) => <button key={f.id} type="button" onClick={() => void moveTo([...sel], f.id)} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[13px] hover:bg-[rgb(var(--color-surface))]"><span className={cn('h-2 w-2 rounded-full', colorOf(f.color).dot)} /> {f.name}</button>)}
                    <button type="button" onClick={() => void moveTo([...sel], null)} className={cn('w-full rounded px-2 py-1.5 text-left text-[13px] hover:bg-[rgb(var(--color-surface))]', muted)}>Klasörden çıkar</button>
                    {!folders.folders.length ? <p className={cn('px-2 py-1 text-[12px]', muted)}>Soldan klasör oluşturun</p> : null}
                  </div>
                ) : null}
              </div>
              <button type="button" onClick={() => setConfirmDel([...sel])} className={cn(chip, 'border-red-300 text-red-600')}><Trash2 className="h-3.5 w-3.5" /> Sil</button>
              <button type="button" aria-label="Seçimi temizle" onClick={() => setSel(new Set())} className={iconBtn}><X className="h-4 w-4" /></button>
            </div>
          ) : null}

          {confirmDel ? (
            <div role="alertdialog" aria-label="Silme onayı" className="flex flex-wrap items-center gap-2 rounded-lg border border-red-300 bg-red-500/5 px-3 py-2 text-[13px]">
              <Trash2 className="h-4 w-4 text-red-600" />
              <span className="mr-auto"><b>{confirmDel.length}</b> iş ve dosyaları kalıcı olarak silinsin mi? Hazır avatar, habere bağlı AI görüntüsü ve ses klonu denemesi dosyaları korunur. Geri alınamaz.</span>
              <button type="button" disabled={busy === 'del'} onClick={() => void remove(confirmDel)} className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 font-semibold text-white disabled:opacity-50">{busy === 'del' ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Evet, sil</button>
              <button type="button" onClick={() => setConfirmDel(null)} className="rounded-lg border border-[rgb(var(--color-border))] px-3 py-1.5">Vazgeç</button>
            </div>
          ) : null}

          {!list.length ? (
            <p className={cn('rounded-lg border border-dashed border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] p-10 text-center text-sm', muted)}>{props.jobs.length ? 'Bu süzgeçte iş yok.' : 'Henüz üretim yok. Yukarıdan bir araç seçip başlayın.'}</p>
          ) : view === 'grid' ? (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))]">{list.map((j) => renderCard(j))}</ul>
          ) : (
            <ul className="flex flex-col gap-2">{list.map((j) => renderCard(j))}</ul>
          )}
        </div>
      </div>
    </section>
  )
}

function FolderEditor(p: { name: string; color: FolderColor; onSave: (name: string, color: FolderColor) => void | Promise<unknown>; onDelete?: () => void | Promise<void>; onClose: () => void }) {
  const [name, setName] = useState(p.name)
  const [color, setColor] = useState<FolderColor>(p.color)
  const [del, setDel] = useState(false)
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] p-2 max-lg:min-w-[220px]">
      <input autoFocus value={name} maxLength={40} placeholder="Klasör adı" aria-label="Klasör adı" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => (e.key === 'Enter' && name.trim() ? void p.onSave(name.trim(), color) : e.key === 'Escape' && p.onClose())} className="rounded border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 py-1 text-[13px]" />
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Renk">
        {FOLDER_COLORS.map((c) => <button key={c.id} type="button" role="radio" aria-checked={color === c.id} aria-label={c.label} onClick={() => setColor(c.id)} className={cn('h-5 w-5 rounded-full', c.dot, color === c.id && 'ring-2 ring-offset-1 ring-[rgb(var(--color-text))]')} />)}
      </div>
      <div className="flex items-center gap-1">
        <button type="button" disabled={!name.trim()} onClick={() => void p.onSave(name.trim(), color)} className="rounded bg-[rgb(var(--color-brand))] px-2 py-1 text-[12px] font-semibold text-white disabled:opacity-50">Kaydet</button>
        <button type="button" onClick={p.onClose} className="rounded px-2 py-1 text-[12px]">Vazgeç</button>
        {p.onDelete ? (del ? (
          <button type="button" onClick={() => void p.onDelete?.()} className="ml-auto rounded bg-red-600 px-2 py-1 text-[12px] font-semibold text-white">Evet, sil</button>
        ) : (
          <button type="button" aria-label="Klasörü sil" onClick={() => setDel(true)} className="ml-auto rounded p-1 text-red-600 hover:bg-red-500/10"><Trash2 className="h-3.5 w-3.5" /></button>
        )) : null}
      </div>
    </div>
  )
}
