'use client'

/** Kütüphane videosu, AI görüntü, sunucu karakter ve «habere video bağla» parçalarının V2 görünümü. */
import { useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { Check, Film, Link2, SearchX, Trash2, Upload, UserRound, UserX } from 'lucide-react'
import { foldTr } from '@/lib/reels/templateGallery'
import { Button, ErrorState, EmptyState, IconButton, Note, Pill, Progress, SearchInput, Skeleton, Thumb, btn } from '../../ui'

/* ── Video seçici ── */
export interface VideoPickerCtl {
  items: Array<{ id: string; title: string; rightsStatus: string; durationMs: number | null; poster: string | null }> | null
  value: string | null
  pick: (id: string | null) => void
  upload: (f: File) => void
  uploading: string | null
  error: string | null
  reload: () => void
  accept: string
}
const dur = (ms: number | null) => (ms && ms > 0 ? `${Math.floor(ms / 60000)}:${String(Math.round(ms / 1000) % 60).padStart(2, '0')}` : 'Süre bilinmiyor')
export function VideoPickerV2({ c }: { c: VideoPickerCtl }) {
  const file = useRef<HTMLInputElement>(null)
  const [q, setQ] = useState('')
  const [over, setOver] = useState(false)
  const list = (c.items ?? []).filter((i) => foldTr(i.title).includes(foldTr(q)))
  return (
    <div className="space-y-3">
      <input ref={file} type="file" accept={c.accept} className="hidden" aria-label="Video dosyası" onChange={(e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (f) c.upload(f)
      }} />
      <div
        onDragOver={(e) => (e.preventDefault(), setOver(true))}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          const f = e.dataTransfer.files?.[0]
          if (f && !c.uploading) c.upload(f)
        }}
        className={`rounded-lg border border-dashed p-3 ${over ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--st-brand-soft))]' : 'border-[rgb(var(--border-strong))]'}`}
      >
        <Button className="w-full" icon={Upload} busy={!!c.uploading} onClick={() => file.current?.click()}><span className="truncate">{c.uploading ? `Yükleniyor: ${c.uploading}` : 'Video yükle'}</span></Button>
        <p className="st-meta mt-2">MP4, MOV ya da WebM. Yalnız NaHaber’e ait videoyu yükleyin.</p>
      </div>
      {c.items === null ? (
        <div className="space-y-2" aria-busy="true">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14" />)}</div>
      ) : c.error && !c.items.length ? (
        <ErrorState compact title="Kütüphane açılamadı" text={c.error} onRetry={c.reload} />
      ) : (
        <>
          {c.error ? <Note tone="err">{c.error}</Note> : null}
          {c.items.length > 5 ? <SearchInput value={q} onChange={setQ} placeholder="Kütüphanede ara" /> : null}
          {!c.items.length ? <p className="st-meta">Kütüphanede hakkı onaylı ve hazır video yok.</p> : !list.length ? <EmptyState compact icon={SearchX} title="Sonuç yok" /> : (
            <ul role="listbox" aria-label="Kütüphane videoları" className="st-scroll -mx-px max-h-64 space-y-1 p-px overflow-y-auto">
              {list.map((i) => {
                const on = c.value === i.id
                return (
                  <li key={i.id}>
                    <button type="button" role="option" aria-selected={on} onClick={() => c.pick(on ? null : i.id)} className="st-tile flex w-full items-center gap-3 p-1.5">
                      <Thumb src={i.poster} icon={Film} className="h-11 w-16 shrink-0 rounded-md" />
                      <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-medium">{i.title || 'Adsız video'}</span><span className="st-meta">{dur(i.durationMs)} · {i.rightsStatus === 'OWNED' ? 'NaHaber' : 'Lisanslı'}</span></span>
                      {on ? <Check aria-hidden="true" className="mr-1 h-5 w-5 shrink-0 text-[rgb(var(--color-brand))]" /> : null}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </div>
  )
}

/* ── Habere video bağla ── */
export function BindVideoV2({ bound, youtube, open, setOpen, busy, error, unbind, picker }: { bound: string | null; youtube: boolean; open: boolean; setOpen: (v: boolean) => void; busy: boolean; error: string | null; unbind: () => void; picker: ReactNode }) {
  return (
    <div className="border-b border-[rgb(var(--border-subtle))] p-4">
      <Note tone={bound ? 'neutral' : 'warn'}>
        <p>{bound ? <>Haber, bağladığınız videoyla hazırlanıyor: <b>{bound}</b>. Otomatik paylaşımlar da bu videoyu kullanır.</> : `Haberin videosu ${youtube ? 'YouTube’da' : 'dış bir oynatıcıda'}; indirilmez, fotoğraflarla hazırlanır. Videonun dosyası ve hakkı sizdeyse habere bağlayın.`}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button size="sm" icon={Link2} busy={busy} onClick={() => setOpen(!open)}>{open ? 'Vazgeç' : bound ? 'Başka video seç' : 'Video bağla'}</Button>
          {bound ? <Button size="sm" variant="ghost" disabled={busy} onClick={unbind}>Bağlantıyı kaldır</Button> : null}
        </div>
      </Note>
      {open ? <div className="mt-3">{picker}</div> : null}
      {error ? <Note tone="err" className="mt-3">{error}</Note> : null}
    </div>
  )
}

/* ── AI görüntü ── */
export interface BrollCtl {
  st: { sensitive: boolean; clips: Array<{ path: string; prompt: string; url: string }>; jobs: Array<{ id: string; status: 'sirada' | 'calisiyor' | 'bekliyor' | 'uretiliyor' | 'hata'; progress: number; message?: string | null; error: string | null; text: string }> } | null
  failed: string | null
  reload: () => void
  hasOwnVideo: boolean
  busy: string | null
  running: boolean
  count: number
  setCount: (n: number) => void
  make: () => void
  remove: (path: string) => void
}
export function BrollV2({ c }: { c: BrollCtl }) {
  if (!c.st) return c.failed ? <ErrorState compact title="AI görüntüler yüklenemedi" text={c.failed} onRetry={c.reload} /> : <Skeleton className="h-24" />
  if (c.st.sensitive) return <Note tone="warn">Hassas haber: AI ile temsilî görüntü üretilmez.</Note>
  return (
    <div className="space-y-3">
      <p className="st-meta">{c.hasOwnVideo ? 'Haberin kendi videosu var; AI görüntü videoya eklenmez.' : 'Temsilî çekimler fotoğrafların arasına girer ve videoda «Temsili görüntü · AI» yazar.'}</p>
      {c.st.clips.length ? (
        <ul className="grid grid-cols-3 gap-2">
          {c.st.clips.map((x) => (
            <li key={x.path} className="relative overflow-hidden rounded-lg bg-black">
              {x.url ? <video src={x.url} muted loop playsInline autoPlay title={x.prompt} className="aspect-[9/16] w-full object-cover" /> : <div className="aspect-[9/16]" />}
              <IconButton icon={Trash2} label="Klibi kaldır" disabled={!!c.busy} onClick={() => c.remove(x.path)} className="absolute right-1 top-1 !bg-black/60 !text-white" />
            </li>
          ))}
        </ul>
      ) : null}
      {c.st.jobs.map((j) => (
        <div key={j.id}>
          <p className="flex items-center gap-2 text-[13px]"><Pill tone={j.status === 'hata' ? 'err' : 'info'}>{j.status === 'hata' ? 'Hata' : j.status === 'sirada' || j.status === 'bekliyor' ? 'Sırada' : `%${Math.round(j.progress * 100)}`}</Pill><span className="truncate" title={j.text}>{j.text}</span></p>
          {j.status === 'bekliyor' && j.message ? <p className="st-meta mt-1">{j.message}</p> : null}
          {j.status === 'calisiyor' || j.status === 'uretiliyor' ? <div className="mt-1.5"><Progress value={j.progress * 100} label="AI görüntü ilerlemesi" /></div> : null}
          {j.error ? <p className="st-meta mt-1 !text-[rgb(var(--st-err))]">{j.error}</p> : null}
        </div>
      ))}
      <div className="flex gap-2">
        <select aria-label="Klip sayısı" value={c.count} onChange={(e) => c.setCount(Number(e.target.value))} className="st-input !w-28 shrink-0">{[1, 2, 3].map((n) => <option key={n} value={n}>{n} klip</option>)}</select>
        <Button className="min-w-0 flex-1" busy={c.busy === 'make' || c.running} onClick={c.make}>{c.running ? 'Üretiliyor' : 'AI görüntü üret'}</Button>
      </div>
      <p className="st-meta">Klip başına yaklaşık 3 dakika; ücretsiz hak biterse yenilenince sürer. <Link href="/admin/gorev-merkezi" className="st-link">Görev Merkezi</Link></p>
    </div>
  )
}

/* ── Sunucu karakter ── */
export interface PresenterCtl {
  rows: Array<{ id: string; name: string; img: string | null }> | null
  chosen: string
  def: string | null
  pick: (id: string) => void
  saving: boolean
  saveDefault: () => void
}
export function PresenterV2({ c }: { c: PresenterCtl }) {
  const same = c.chosen === 'none' ? c.def === null : c.def === c.chosen
  const tile = (id: string, name: string, visual: ReactNode) => (
    <button key={id} type="button" aria-pressed={c.chosen === id} onClick={() => c.pick(id)} className="st-tile flex flex-col justify-start">
      {visual}
      <span className="block truncate px-2 py-1.5 text-[13px] font-medium">{name}</span>
    </button>
  )
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        {tile('none', 'Karakter yok', <span className="flex h-20 items-center justify-center bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))]"><UserX className="h-6 w-6" aria-hidden="true" /></span>)}
        {c.rows === null ? [0, 1].map((i) => <Skeleton key={i} className="h-28" />) : c.rows.map((r) => tile(r.id, c.def === r.id ? `${r.name} · varsayılan` : r.name, <Thumb src={r.img} icon={UserRound} fit="contain" className="h-20 w-full" />))}
      </div>
      <p className="st-meta">Sağ altta durur ve sesle canlanır. Karakterin kendi sesi varsa o kullanılır.</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" busy={c.saving} disabled={same} onClick={c.saveDefault}>Otomatik videolarda da kullan</Button>
        <Link href="/admin/karakter-studyosu" className={btn('ghost', 'sm')}>Karakter ekle</Link>
      </div>
    </div>
  )
}
