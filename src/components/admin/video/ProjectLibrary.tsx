'use client'

/**
 * MEDYA MERKEZİ › Projeler sekmesi — klasörler (oluştur, yeniden adlandır, renk, sil),
 * sürükle-bırak ile klasöre taşıma, çoklu seçim, tür/durum filtresi, sıralama, yeniden adlandırma, silme.
 * Tarayıcı onay penceresi kullanılmaz; silme satır içinde ikinci tıkla onaylanır.
 */
import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { Check, ChevronDown, Film, Folder, FolderInput, FolderPlus, Inbox, Layers, Loader2, MoreHorizontal, Pencil, Search, Sparkles, Trash2, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { FOLDER_COLORS, colorOf, newFolderId, type FolderColor, type FolderOp, type FolderState } from '@/lib/media/projectFolders'

export type ProjectRow = { key: string; kind: 'edit' | 'story'; id: string; title: string; cover: string | null; size: string; ms: number | null; status: 'ready' | 'draft' | 'error'; updatedAt: number }

export const fmtMs = (ms: number | null) => {
  if (ms === null) return '—'
  const s = Math.round(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
export const whenTr = (t: number) => new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
export const STATUS_LABEL = { ready: ['Hazır', 'text-emerald-700 bg-emerald-500/10 dark:text-emerald-300'], draft: ['Taslak', 'text-zinc-600 bg-zinc-500/15 dark:text-zinc-300'], error: ['Hata', 'text-red-700 bg-red-500/10 dark:text-red-300'] } as const

type View = 'all' | 'none' | string
type Kind = 'all' | 'edit' | 'story'
type Status = 'all' | ProjectRow['status']
type Sort = 'recent' | 'name' | 'length'
type Menu = { type: 'move' | 'rename' | 'folder' | 'del' | 'more'; key: string } | null

const btn = 'inline-flex items-center gap-1.5 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2.5 py-1.5 text-[12px] font-semibold hover:border-[rgb(var(--color-brand))] disabled:opacity-50'
const iconBtn = 'rounded p-1.5 text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))] hover:text-[rgb(var(--color-text))]'
const pop = 'absolute z-30 mt-1 min-w-[200px] rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-1.5 text-[12px] shadow-xl'
/** telefon/tablet dikey: açılır menüler ekranın altından kart olarak açılır (kaydırmalı şeritte kesilmez, parmakla rahat) */
const sheet = 'max-md:fixed max-md:inset-x-3 max-md:top-auto max-md:bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] max-md:z-[95] max-md:mt-0 max-md:w-auto max-md:p-3 max-md:text-[14px] max-md:shadow-2xl'

function ColorPicker({ value, onPick }: { value: FolderColor; onPick: (c: FolderColor) => void }) {
  return (
    <span className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Klasör rengi">
      {FOLDER_COLORS.map((c) => (
        <button key={c.id} type="button" role="radio" aria-checked={value === c.id} aria-label={c.label} title={c.label} onClick={() => onPick(c.id)} className={cn('flex h-5 w-5 items-center justify-center rounded-full', c.dot, value === c.id && 'ring-2 ring-[rgb(var(--color-text))] ring-offset-1 ring-offset-[rgb(var(--color-card))]')}>
          {value === c.id ? <Check className="h-3 w-3 text-white" /> : null}
        </button>
      ))}
    </span>
  )
}

export function ProjectLibrary(props: {
  rows: ProjectRow[] | null
  folders: FolderState
  onFolderOp: (op: FolderOp) => Promise<boolean>
  onOpen: (r: ProjectRow) => void
  onDelete: (rows: ProjectRow[]) => Promise<void>
  onRename: (r: ProjectRow, title: string) => Promise<boolean>
}) {
  const { rows, folders } = props
  const [view, setView] = useState<View>('all')
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<Kind>('all')
  const [status, setStatus] = useState<Status>('all')
  const [sort, setSort] = useState<Sort>('recent')
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [menu, setMenu] = useState<Menu>(null)
  const [draft, setDraft] = useState('')
  const [draftColor, setDraftColor] = useState<FolderColor>('sky')
  const [newOpen, setNewOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [bulkDel, setBulkDel] = useState(false)
  const [dropOn, setDropOn] = useState<string | null>(null)
  const dragKeys = useRef<string[]>([])

  // açık menüyü dışarı tıklayınca / Esc ile kapat
  useEffect(() => {
    if (!menu && !newOpen) return
    const down = (e: MouseEvent) => {
      if (!(e.target as Element | null)?.closest('[data-pop]')) (setMenu(null), setNewOpen(false))
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && (setMenu(null), setNewOpen(false))
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key)
    return () => (document.removeEventListener('mousedown', down), document.removeEventListener('keydown', key))
  }, [menu, newOpen])

  // silinen klasör görünümdeyse «Tümü»ne dön
  useEffect(() => {
    if (view !== 'all' && view !== 'none' && !folders.folders.some((f) => f.id === view)) setView('all')
  }, [folders.folders, view])

  const folderOf = (key: string) => folders.assign[key] ?? null
  const counts = useMemo(() => {
    const m = new Map<string, number>()
    let none = 0
    for (const r of rows ?? []) {
      const f = folders.assign[r.key]
      if (f && folders.folders.some((x) => x.id === f)) m.set(f, (m.get(f) ?? 0) + 1)
      else none++
    }
    return { m, none }
  }, [rows, folders])

  const shown = useMemo(() => {
    if (!rows) return null
    const needle = q.trim().toLocaleLowerCase('tr-TR')
    const valid = new Set(folders.folders.map((f) => f.id))
    const list = rows.filter((r) => {
      const f = folders.assign[r.key]
      const inFolder = f && valid.has(f) ? f : null
      if (view === 'none' && inFolder) return false
      if (view !== 'all' && view !== 'none' && inFolder !== view) return false
      if (kind !== 'all' && r.kind !== kind) return false
      if (status !== 'all' && r.status !== status) return false
      return !needle || r.title.toLocaleLowerCase('tr-TR').includes(needle)
    })
    const by: Record<Sort, (a: ProjectRow, b: ProjectRow) => number> = {
      recent: (a, b) => b.updatedAt - a.updatedAt,
      name: (a, b) => a.title.localeCompare(b.title, 'tr-TR'),
      length: (a, b) => (b.ms ?? -1) - (a.ms ?? -1),
    }
    return list.sort(by[sort])
  }, [rows, folders, view, kind, status, q, sort])

  // görünmeyen seçimleri temizle
  useEffect(() => {
    if (!shown) return
    const vis = new Set(shown.map((r) => r.key))
    setSel((s) => (Array.from(s).every((k) => vis.has(k)) ? s : new Set(Array.from(s).filter((k) => vis.has(k)))))
  }, [shown])
  useEffect(() => setBulkDel(false), [sel])

  const run = async (op: FolderOp) => {
    setBusy(true)
    const ok = await props.onFolderOp(op)
    setBusy(false)
    return ok
  }
  const move = async (keys: string[], folderId: string | null) => {
    setMenu(null)
    if (keys.length && (await run({ op: 'move', keys, folderId }))) setSel(new Set())
  }
  const createFolder = async (thenMove?: string[]) => {
    const name = draft.trim()
    if (!name) return
    const id = newFolderId()
    if (await run({ op: 'create', id, name, color: draftColor })) {
      setDraft('')
      setNewOpen(false)
      setMenu(null)
      if (thenMove?.length) await move(thenMove, id)
    }
  }
  const allSel = !!shown?.length && shown.every((r) => sel.has(r.key))
  const toggle = (k: string) => setSel((s) => {
    const n = new Set(s)
    if (n.has(k)) n.delete(k)
    else n.add(k)
    return n
  })

  const onDragStart = (e: DragEvent, r: ProjectRow) => {
    dragKeys.current = sel.has(r.key) ? Array.from(sel) : [r.key]
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', dragKeys.current.join(','))
  }
  const dropProps = (target: string | null) => ({
    onDragOver: (e: DragEvent) => {
      if (!dragKeys.current.length) return
      e.preventDefault()
      setDropOn(target ?? 'none')
    },
    onDragLeave: () => setDropOn((d) => (d === (target ?? 'none') ? null : d)),
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      setDropOn(null)
      const keys = dragKeys.current
      dragKeys.current = []
      void move(keys, target)
    },
  })

  /** Klasöre taşı menüsü (satır ve toplu işlem için ortak) */
  const moveList = (keys: string[]) => {
    const cur = keys.length === 1 ? folderOf(keys[0]) : undefined
    return (
      <div className="flex max-h-[320px] flex-col overflow-y-auto">
        <p className="px-2 pb-1 pt-0.5 text-[11px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]">Klasöre taşı</p>
        {folders.folders.map((f) => (
          <button key={f.id} type="button" disabled={busy} onClick={() => move(keys, f.id)} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-[rgb(var(--color-surface))]">
            <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', colorOf(f.color).dot)} />
            <span className="min-w-0 flex-1 truncate">{f.name}</span>
            {cur === f.id ? <Check className="h-3.5 w-3.5" /> : null}
          </button>
        ))}
        {cur !== null ? (
          <button type="button" disabled={busy} onClick={() => move(keys, null)} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))]">
            <Inbox className="h-3.5 w-3.5" /> Klasörden çıkar
          </button>
        ) : null}
        <div className="mt-1 flex flex-col gap-1.5 border-t border-[rgb(var(--color-border))] px-1 pt-2">
          <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void createFolder(keys)} placeholder="Yeni klasör adı" aria-label="Yeni klasör adı" maxLength={40} className="h-8 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-2 outline-none focus:border-[rgb(var(--color-brand))]" />
          <span className="flex items-center justify-between gap-2">
            <ColorPicker value={draftColor} onPick={setDraftColor} />
            <button type="button" disabled={!draft.trim() || busy} onClick={() => createFolder(keys)} className="rounded-lg bg-[rgb(var(--color-brand))] px-2 py-1 font-bold text-white disabled:opacity-40">Oluştur ve taşı</button>
          </span>
        </div>
      </div>
    )
  }

  const railItem = (id: View, label: string, n: number, icon: ReactNode, target: string | null | undefined) => (
    <button
      type="button"
      onClick={() => setView(id)}
      aria-current={view === id ? 'true' : undefined}
      {...(target !== undefined ? dropProps(target) : {})}
      className={cn(
        'flex h-9 w-full shrink-0 items-center gap-2 rounded-lg px-2.5 text-left text-[13px] font-semibold transition max-md:w-auto max-md:border max-md:border-[rgb(var(--color-border))]',
        view === id ? 'bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text))]' : 'text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))] hover:text-[rgb(var(--color-text))]',
        dropOn === (target ?? 'none') && target !== undefined && 'ring-2 ring-[rgb(var(--color-brand))]',
      )}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="text-[11px] font-medium tabular-nums opacity-70">{n}</span>
    </button>
  )

  return (
    <div className="grid min-w-0 gap-4 md:grid-cols-[220px_minmax(0,1fr)] 3xl:grid-cols-[260px_minmax(0,1fr)]">
      {/* KLASÖRLER */}
      <aside className="min-w-0 md:sticky md:top-[60px] md:self-start" aria-label="Klasörler">
        <div className="flex gap-1.5 overflow-x-auto pb-1 md:flex-col md:gap-0.5 md:overflow-visible md:pb-0">
          {railItem('all', 'Tüm projeler', rows?.length ?? 0, <Layers className="h-4 w-4 shrink-0" />, undefined)}
          {railItem('none', 'Klasörsüz', counts.none, <Inbox className="h-4 w-4 shrink-0" />, null)}
          <p className="hidden px-2.5 pb-1 pt-3 text-[11px] font-bold uppercase tracking-wider text-[rgb(var(--color-muted))] md:block">Klasörler</p>
          {folders.folders.map((f) => {
            const c = colorOf(f.color)
            const open = menu?.key === `folder:${f.id}`
            return (
              <div key={f.id} className="group relative shrink-0" data-pop={open ? '' : undefined}>
                {menu?.type === 'rename' && menu.key === `folder:${f.id}` ? (
                  <form
                    className="flex h-9 items-center gap-1 rounded-lg bg-[rgb(var(--color-surface))] px-1.5"
                    data-pop=""
                    onSubmit={async (e) => {
                      e.preventDefault()
                      if (draft.trim() && (await run({ op: 'update', id: f.id, name: draft }))) setMenu(null)
                    }}
                  >
                    <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', c.dot)} />
                    <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={40} aria-label="Klasör adı" className="h-7 min-w-0 flex-1 rounded bg-transparent px-1 text-[13px] outline-none" />
                    <button type="submit" aria-label="Kaydet" disabled={busy} className={iconBtn}><Check className="h-3.5 w-3.5" /></button>
                  </form>
                ) : (
                  railItem(f.id, f.name, counts.m.get(f.id) ?? 0, <Folder className={cn('h-4 w-4 shrink-0 fill-current', c.text)} />, f.id)
                )}
                {menu?.type === 'rename' && menu.key === `folder:${f.id}` ? null : (
                  <button type="button" aria-label={`${f.name} klasör ayarları`} onClick={() => (setMenu(open ? null : { type: 'folder', key: `folder:${f.id}` }), setDraft(f.name))} className={cn('absolute right-8 top-1.5 hidden rounded p-1 text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-card))] hover:text-[rgb(var(--color-text))] md:block', open ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100')}>
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                )}
                {open && menu?.type === 'folder' ? (
                  <div className={cn(pop, sheet, 'left-0 right-0 flex flex-col gap-1')} data-pop="">
                    <button type="button" onClick={() => setMenu({ type: 'rename', key: `folder:${f.id}` })} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-[rgb(var(--color-surface))]"><Pencil className="h-3.5 w-3.5" /> Yeniden adlandır</button>
                    <div className="px-2 py-1.5">
                      <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]">Renk</p>
                      <ColorPicker value={f.color} onPick={(color) => void run({ op: 'update', id: f.id, color })} />
                    </div>
                    <button type="button" onClick={() => setMenu({ type: 'del', key: `folder:${f.id}` })} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-red-600 hover:bg-red-500/10"><Trash2 className="h-3.5 w-3.5" /> Klasörü sil</button>
                  </div>
                ) : null}
                {menu?.type === 'del' && menu.key === `folder:${f.id}` ? (
                  <div className={cn(pop, sheet, 'left-0 right-0 flex flex-col gap-2 p-2.5')} data-pop="">
                    <p className="leading-snug">«{f.name}» silinsin mi? İçindeki {counts.m.get(f.id) ?? 0} proje silinmez, «Klasörsüz»e geçer.</p>
                    <span className="flex gap-1.5">
                      <button type="button" disabled={busy} onClick={async () => (await run({ op: 'delete', id: f.id })) && setMenu(null)} className="rounded-lg bg-red-600 px-2.5 py-1 font-bold text-white disabled:opacity-50">Sil</button>
                      <button type="button" onClick={() => setMenu(null)} className="rounded-lg border border-[rgb(var(--color-border))] px-2.5 py-1">Vazgeç</button>
                    </span>
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
        {/* yeni klasör */}
          <div className="relative mt-1.5 md:mt-0.5" data-pop={newOpen ? '' : undefined}>
            <button type="button" onClick={() => (setNewOpen((o) => !o), setMenu(null), setDraft(''))} className="flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-[13px] font-semibold text-[rgb(var(--color-brand))] hover:bg-[rgb(var(--color-surface))] max-md:border max-md:border-dashed max-md:border-[rgb(var(--color-border))]">
              <FolderPlus className="h-4 w-4" /> Yeni klasör
            </button>
            {newOpen ? (
              <form className={cn(pop, sheet, 'left-0 flex w-[240px] flex-col gap-2 p-2.5')} data-pop="" onSubmit={(e) => (e.preventDefault(), void createFolder())}>
                <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Klasör adı (ör. Seçim 2026)" aria-label="Klasör adı" maxLength={40} className="h-8 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-2 outline-none focus:border-[rgb(var(--color-brand))]" />
                <ColorPicker value={draftColor} onPick={setDraftColor} />
                <button type="submit" disabled={!draft.trim() || busy} className="flex items-center justify-center gap-1.5 rounded-lg bg-[rgb(var(--color-brand))] px-2 py-1.5 font-bold text-white disabled:opacity-40">
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FolderPlus className="h-3.5 w-3.5" />} Klasör oluştur
                </button>
              </form>
            ) : null}
          </div>
        <p className="mt-3 hidden px-2.5 text-[11px] leading-snug text-[rgb(var(--color-muted))] md:block">İpucu: projeleri satırından tutup bir klasörün üzerine bırakabilirsiniz.</p>
      </aside>

      {/* LİSTE */}
      <section className="flex min-w-0 flex-col gap-3">
        <div className="flex min-h-9 flex-wrap items-center gap-2">
          <label className="flex h-9 w-64 max-w-full items-center gap-2 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3">
            <Search className="h-4 w-4 text-[rgb(var(--color-muted))]" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Projelerde ara" aria-label="Projelerde ara" className="min-w-0 flex-1 bg-transparent text-[13px] outline-none" />
            {q ? <button type="button" aria-label="Aramayı temizle" onClick={() => setQ('')}><X className="h-3.5 w-3.5" /></button> : null}
          </label>
          <span className="flex rounded-lg bg-[rgb(var(--color-surface))] p-0.5" role="radiogroup" aria-label="Proje türü">
            {(
              [
                ['all', 'Tümü'],
                ['edit', 'Kurgu'],
                ['story', 'AI video'],
              ] as const
            ).map(([id, l]) => (
              <button key={id} type="button" role="radio" aria-checked={kind === id} onClick={() => setKind(id)} className={cn('rounded-md px-2.5 py-1 text-[12px] font-semibold', kind === id ? 'bg-[rgb(var(--color-card))] shadow-sm' : 'text-[rgb(var(--color-muted))]')}>
                {l}
              </button>
            ))}
          </span>
          <select value={status} onChange={(e) => setStatus(e.target.value as Status)} aria-label="Durum" className="h-9 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 text-[12px] font-semibold">
            <option value="all">Tüm durumlar</option>
            <option value="ready">Hazır</option>
            <option value="draft">Taslak</option>
            <option value="error">Hata</option>
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sıralama" className="h-9 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 text-[12px] font-semibold">
            <option value="recent">Son düzenlenen</option>
            <option value="name">Ada göre (A–Z)</option>
            <option value="length">Süreye göre</option>
          </select>
          {view !== 'all' && view !== 'none' && folders.folders.some((f) => f.id === view) ? (
            <button type="button" className={cn(btn, 'md:hidden')} onClick={() => (setMenu({ type: 'folder', key: `folder:${view}` }), setDraft(folders.folders.find((f) => f.id === view)?.name ?? ''))}>
              <Pencil className="h-3.5 w-3.5" /> Klasör ayarları
            </button>
          ) : null}
          <span className="ml-auto text-[12px] tabular-nums text-[rgb(var(--color-muted))]">{shown ? `${shown.length} proje` : ''}</span>
        </div>

        {/* toplu işlem çubuğu — yer hep ayrılı, seçim olunca dolar (sayfa zıplamaz) */}
        <div className={cn('flex h-10 items-center gap-2 rounded-lg px-2 text-[12px] transition', sel.size ? 'bg-[rgb(var(--color-brand))]/10' : 'bg-transparent')}>
          {sel.size ? (
            <>
              <b className="px-1">{sel.size} seçili</b>
              <span className="relative" data-pop={menu?.key === 'bulk' ? '' : undefined}>
                <button type="button" className={btn} onClick={() => (setMenu(menu?.key === 'bulk' ? null : { type: 'move', key: 'bulk' }), setDraft(''))}>
                  <FolderInput className="h-3.5 w-3.5" /> Klasöre taşı <ChevronDown className="h-3 w-3" />
                </button>
                {menu?.key === 'bulk' ? (
                  <div className={cn(pop, sheet, 'left-0 w-[240px]')} data-pop="">
                    {moveList(Array.from(sel))}
                  </div>
                ) : null}
              </span>
              {bulkDel ? (
                <span className="flex items-center gap-1.5">
                  <span className="font-semibold text-red-600">{sel.size} proje kalıcı silinecek.</span>
                  <button type="button" disabled={busy} onClick={async () => {
                    setBusy(true)
                    await props.onDelete((rows ?? []).filter((r) => sel.has(r.key)))
                    setBusy(false)
                    setSel(new Set())
                  }} className="rounded-lg bg-red-600 px-2.5 py-1.5 font-bold text-white disabled:opacity-50">{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Sil'}</button>
                  <button type="button" onClick={() => setBulkDel(false)} className={btn}>Vazgeç</button>
                </span>
              ) : (
                <button type="button" className={cn(btn, 'hover:border-red-500 hover:text-red-600')} onClick={() => setBulkDel(true)}>
                  <Trash2 className="h-3.5 w-3.5" /> Sil
                </button>
              )}
              <button type="button" onClick={() => setSel(new Set())} className="ml-auto text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]">Seçimi kaldır</button>
            </>
          ) : (
            <span className="px-1 text-[rgb(var(--color-muted))] max-sm:hidden">Satırları seçerek toplu taşıyabilir ya da silebilirsiniz.</span>
          )}
        </div>

        {shown === null ? (
          <div className="flex flex-col gap-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-lg bg-[rgb(var(--color-surface))]" />
            ))}
          </div>
        ) : !shown.length ? (
          <p className="rounded-xl border border-dashed border-[rgb(var(--color-border))] p-10 text-center text-[13px] text-[rgb(var(--color-muted))]">
            {rows?.length ? (view !== 'all' && view !== 'none' ? 'Bu klasör boş. Projeleri satırdaki klasör simgesiyle ya da sürükleyerek buraya taşıyın.' : 'Bu filtreyle eşleşen proje yok.') : 'Henüz proje yok. Ana sayfadan bir kart seçerek başlayın.'}
          </p>
        ) : (
          <div className="rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
            <table className="w-full table-fixed text-left text-[13px]">
              <thead className="bg-[rgb(var(--color-surface))] text-[11px] uppercase tracking-wide text-[rgb(var(--color-muted))]">
                <tr>
                  <th className="w-10 rounded-tl-xl px-3 py-2.5">
                    <input type="checkbox" aria-label="Tümünü seç" checked={allSel} onChange={() => setSel(allSel ? new Set() : new Set(shown.map((r) => r.key)))} className="h-4 w-4 accent-[rgb(var(--color-brand))]" />
                  </th>
                  <th className="px-3 py-2.5 font-semibold">İsim</th>
                  <th className="hidden w-[130px] px-3 py-2.5 font-semibold lg:table-cell">Boyut</th>
                  <th className="hidden w-[64px] px-3 py-2.5 font-semibold sm:table-cell">Süre</th>
                  <th className="hidden w-[84px] px-3 py-2.5 font-semibold md:table-cell">Durum</th>
                  <th className="hidden w-[120px] px-3 py-2.5 font-semibold sm:table-cell">Son düzenleme</th>
                  <th className="w-[56px] rounded-tr-xl px-3 py-2.5 sm:w-[116px]" />
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const f = folderOf(r.key)
                  const folder = f ? folders.folders.find((x) => x.id === f) : undefined
                  const m = menu?.key === r.key ? menu.type : null
                  return (
                    <tr key={r.key} draggable onDragStart={(e) => onDragStart(e, r)} onDragEnd={() => ((dragKeys.current = []), setDropOn(null))} className={cn('h-[60px] cursor-pointer border-t border-[rgb(var(--color-border))] hover:bg-[rgb(var(--color-surface))]', sel.has(r.key) && 'bg-[rgb(var(--color-brand))]/5')} onClick={() => props.onOpen(r)}>
                      <td className="px-3" onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" aria-label={`${r.title} seç`} checked={sel.has(r.key)} onChange={() => toggle(r.key)} className="h-4 w-4 accent-[rgb(var(--color-brand))]" />
                      </td>
                      <td className="px-3">
                        <span className="flex min-w-0 items-center gap-3">
                          <span className="relative flex h-10 w-16 shrink-0 items-center justify-center overflow-hidden rounded bg-[rgb(var(--color-surface))]">
                            {r.cover ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={r.cover} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                            ) : (
                              <Film className="h-4 w-4 text-[rgb(var(--color-muted))]" />
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            {m === 'rename' ? (
                              <form
                                data-pop=""
                                onClick={(e) => e.stopPropagation()}
                                onSubmit={async (e) => {
                                  e.preventDefault()
                                  setBusy(true)
                                  const ok = await props.onRename(r, draft)
                                  setBusy(false)
                                  if (ok) setMenu(null)
                                }}
                                className="flex items-center gap-1"
                              >
                                <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={120} aria-label="Proje adı" className="h-8 min-w-0 flex-1 rounded-lg border border-[rgb(var(--color-brand))] bg-[rgb(var(--color-bg))] px-2 text-[13px] font-semibold outline-none" />
                                <button type="submit" disabled={busy || !draft.trim()} aria-label="Adı kaydet" className={iconBtn}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}</button>
                                <button type="button" aria-label="Vazgeç" onClick={() => setMenu(null)} className={iconBtn}><X className="h-4 w-4" /></button>
                              </form>
                            ) : (
                              <>
                                <span className="line-clamp-1 font-semibold">{r.title}</span>
                                <span className="flex min-w-0 items-center gap-1.5 text-[11px] text-[rgb(var(--color-muted))]">
                                  {r.kind === 'story' ? (<><Sparkles className="h-3 w-3 shrink-0" /> AI video</>) : 'Kurgu'}
                                  {folder && view === 'all' ? (
                                    <span className={cn('inline-flex min-w-0 items-center gap-1 truncate rounded px-1.5 py-px font-semibold', colorOf(folder.color).soft)}>
                                      <Folder className="h-3 w-3 shrink-0" /> <span className="truncate">{folder.name}</span>
                                    </span>
                                  ) : null}
                                </span>
                              </>
                            )}
                          </span>
                        </span>
                      </td>
                      <td className="hidden truncate px-3 text-[rgb(var(--color-muted))] lg:table-cell">{r.size}</td>
                      <td className="hidden px-3 tabular-nums text-[rgb(var(--color-muted))] sm:table-cell">{fmtMs(r.ms)}</td>
                      <td className="hidden px-3 md:table-cell">
                        <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold', STATUS_LABEL[r.status][1])}>{STATUS_LABEL[r.status][0]}</span>
                      </td>
                      <td className="hidden truncate px-3 text-[rgb(var(--color-muted))] sm:table-cell">{whenTr(r.updatedAt)}</td>
                      <td className="px-2 text-right" onClick={(e) => e.stopPropagation()}>
                        {m === 'del' ? (
                          <span className="inline-flex gap-1 text-[11px]" data-pop="">
                            <button type="button" disabled={busy} onClick={async () => {
                              setBusy(true)
                              await props.onDelete([r])
                              setBusy(false)
                              setMenu(null)
                            }} className="rounded bg-red-600 px-2 py-1 font-bold text-white disabled:opacity-50">{busy ? '…' : 'Sil'}</button>
                            <button type="button" onClick={() => setMenu(null)} className="rounded border border-[rgb(var(--color-border))] px-2 py-1">Vazgeç</button>
                          </span>
                        ) : (
                          <span className="relative inline-flex items-center" data-pop={m === 'move' || m === 'more' ? '' : undefined}>
                            {/* telefon: tek «⋯» düğmesi (parmakla rahat); daha geniş ekranda üç simge */}
                            <button type="button" aria-label="Proje işlemleri" onClick={() => setMenu(m === 'more' ? null : { type: 'more', key: r.key })} className={cn(iconBtn, 'p-2.5 sm:hidden')}><MoreHorizontal className="h-5 w-5" /></button>
                            <button type="button" aria-label="Yeniden adlandır" title="Yeniden adlandır" onClick={() => (setMenu({ type: 'rename', key: r.key }), setDraft(r.title))} className={cn(iconBtn, 'max-sm:hidden')}><Pencil className="h-4 w-4" /></button>
                            <button type="button" aria-label="Klasöre taşı" title="Klasöre taşı" onClick={() => (setMenu(m === 'move' ? null : { type: 'move', key: r.key }), setDraft(''))} className={cn(iconBtn, 'max-sm:hidden', m === 'move' && 'bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text))]')}><FolderInput className="h-4 w-4" /></button>
                            <button type="button" aria-label="Projeyi sil" title="Sil" onClick={() => setMenu({ type: 'del', key: r.key })} className={cn(iconBtn, 'max-sm:hidden hover:text-red-500')}><Trash2 className="h-4 w-4" /></button>
                            {m === 'more' ? (
                              <div className={cn(pop, sheet, 'right-0 top-full w-[220px] text-left text-[14px]')} data-pop="">
                                <button type="button" onClick={() => (setMenu({ type: 'rename', key: r.key }), setDraft(r.title))} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2.5 hover:bg-[rgb(var(--color-surface))]"><Pencil className="h-4 w-4" /> Yeniden adlandır</button>
                                <button type="button" onClick={() => (setMenu({ type: 'move', key: r.key }), setDraft(''))} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2.5 hover:bg-[rgb(var(--color-surface))]"><FolderInput className="h-4 w-4" /> Klasöre taşı</button>
                                <button type="button" onClick={() => setMenu({ type: 'del', key: r.key })} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-red-600 hover:bg-red-500/10"><Trash2 className="h-4 w-4" /> Sil</button>
                              </div>
                            ) : null}
                            {m === 'move' ? (
                              <div className={cn(pop, sheet, 'right-0 top-full w-[240px] text-left')} data-pop="">
                                {moveList([r.key])}
                              </div>
                            ) : null}
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
