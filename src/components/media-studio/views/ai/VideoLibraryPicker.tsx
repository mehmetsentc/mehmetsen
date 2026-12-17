'use client'

/** Video Kütüphanesi'nden kaynak video seçimi (hakkı onaylı ve hazır kayıtlar). Yükleme kütüphanenin kendi akışıdır. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Film, FolderOpen, Upload, X } from 'lucide-react'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { uploadVideoToLibrary, type PickedVideo } from '@/components/admin/social/ReelsVideoPicker'
import { fmtMs } from '@/components/admin/video/ProjectLibrary'
import { Button, Drawer, EmptyState, ErrorState, IconButton, Note, SearchInput, Skeleton, Thumb } from '../../ui'

type Item = { id: string; title: string; status: string; rightsStatus: string; durationMs: number | null; posterPublicUrl?: string | null; thumbnailUrl?: string | null }
// ReelsVideoPicker ile aynı kural: hazır + yayın hakkı olan
const USABLE_STATUS = new Set(['READY', 'PROCESSING', 'PLAYBACK_READY'])
const USABLE_RIGHTS = new Set(['OWNED', 'LICENSED', 'PARTNER', 'PERMISSION_GRANTED'])

export function VideoLibraryPicker({ value, onChange }: { value: PickedVideo | null; onChange: (v: PickedVideo | null) => void }) {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<Item[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [upErr, setUpErr] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [q, setQ] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const load = useCallback(async () => {
    setItems(null)
    const r = await reelsCall<{ items?: Item[] }>('GET', '/api/admin/videos/library?pageSize=50')
    setError(r.ok ? null : r.error)
    setItems(r.ok ? (r.data.items ?? []).filter((i) => USABLE_STATUS.has(i.status) && USABLE_RIGHTS.has(i.rightsStatus)) : [])
  }, [])
  useEffect(() => {
    if (open) void load()
  }, [open, load])
  const upload = async (f: File) => {
    setUpErr(null)
    setUploading(true)
    try {
      const v = await uploadVideoToLibrary(f)
      if (v) (onChange(v), setOpen(false))
      else void load()
    } catch (e) {
      setUpErr(e instanceof Error ? e.message : 'Yükleme başarısız')
    } finally {
      setUploading(false)
    }
  }
  const needle = q.trim().toLocaleLowerCase('tr-TR')
  const shown = (items ?? []).filter((i) => !needle || (i.title || '').toLocaleLowerCase('tr-TR').includes(needle))
  return (
    <>
      {value ? (
        <div className="flex items-center gap-3 rounded-lg border border-[rgb(var(--color-border))] p-2">
          <Thumb src={value.poster} icon={Film} className="h-12 w-20 shrink-0 rounded-md" />
          <div className="min-w-0 flex-1"><p className="st-h3 truncate">{value.title || 'Adsız video'}</p><p className="st-meta">{fmtMs(value.durationMs)}</p></div>
          <Button size="sm" onClick={() => setOpen(true)}>Değiştir</Button>
          <IconButton icon={X} label="Videoyu kaldır" onClick={() => onChange(null)} />
        </div>
      ) : <Button icon={FolderOpen} className="w-full" onClick={() => setOpen(true)}>Video kütüphanesinden seç</Button>}
      <Drawer open={open} onClose={() => setOpen(false)} title="Video kütüphanesi" width={520}>
        <div className="mb-4 flex flex-wrap gap-3">
          <SearchInput value={q} onChange={setQ} placeholder="Videolarda ara" className="min-w-[180px] flex-1" />
          <input ref={file} type="file" accept="video/mp4,video/quicktime,video/webm,video/x-m4v,.mp4,.mov,.webm,.m4v" className="hidden" aria-label="Kütüphaneye video yükle" onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void upload(f)
          }} />
          <Button icon={Upload} busy={uploading} onClick={() => file.current?.click()}>Yükle</Button>
        </div>
        <p className="st-meta mb-3">Yüklediğiniz video NaHaber’in kendi içeriği olarak kaydedilir; başkasına ait videoyu yüklemeyin.</p>
        {upErr ? <Note tone="err" className="mb-3">{upErr}</Note> : null}
        {error ? <ErrorState compact text={error} onRetry={() => void load()} /> : !items ? (
          <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div>
        ) : !shown.length ? <EmptyState compact icon={Film} title={items.length ? 'Eşleşen video yok' : 'Kullanılabilir video yok'} text={items.length ? undefined : 'Yalnız hakkı onaylı ve hazır videolar listelenir.'} /> : (
          <ul className="space-y-2">
            {shown.map((i) => {
              const poster = i.posterPublicUrl ?? i.thumbnailUrl ?? null
              return (
                <li key={i.id}>
                  <button type="button" aria-pressed={value?.id === i.id} onClick={() => (onChange({ id: i.id, title: i.title, poster, durationMs: i.durationMs }), setOpen(false))} className="st-tile flex w-full items-center gap-3 p-2">
                    <Thumb src={poster} icon={Film} className="h-12 w-20 shrink-0 rounded-md" />
                    <span className="min-w-0 flex-1"><span className="st-h3 block truncate">{i.title || 'Adsız video'}</span><span className="st-meta">{fmtMs(i.durationMs)} · {i.rightsStatus === 'OWNED' ? 'NaHaber' : 'Lisanslı'}</span></span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Drawer>
    </>
  )
}
