'use client'

import { useRef, useState } from 'react'
import { Images, Upload } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { PublicMedia } from '@/lib/social/studio/media'
import { useResource, useWorkspace } from './StudioProvider'
import { btn, btnPrimary, card, Dialog, Empty, fmtDate, Loading, Notice, PageHead, TwoStep } from './ui'

const size = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)

export function MediaLibrary() {
  const { can, call } = useWorkspace()
  const [cursors, setCursors] = useState<string[]>([])
  const c = cursors[cursors.length - 1]
  const r = useResource<{ media: PublicMedia[]; nextCursor: string | null }>(`/media${c ? `?cursor=${c}` : ''}`)
  const file = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [armed, setArmed] = useState(false)
  const [open, setOpen] = useState<{ m: PublicMedia; url: string } | null>(null)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  async function upload(f: File | undefined) {
    if (!f) return
    if (f.size > 25 * 1024 * 1024) return setNotice({ ok: false, text: 'Dosya 25 MB sınırını aşıyor.' })
    setBusy(true)
    const form = new FormData()
    form.set('file', f)
    const res = await call('/media', { method: 'POST', form })
    setBusy(false)
    if (file.current) file.current.value = ''
    setNotice(res.ok ? { ok: true, text: 'Dosya yüklendi.' } : { ok: false, text: res.error })
    r.reload()
  }
  async function view(m: PublicMedia) {
    const res = await call<{ url: string }>(`/media/${m.id}`)
    if (!res.ok) return setNotice({ ok: false, text: res.error })
    setArmed(false)
    setOpen({ m, url: res.data.url })
  }
  async function remove(m: PublicMedia) {
    setBusy(true)
    const res = await call(`/media/${m.id}`, { method: 'DELETE' })
    setBusy(false)
    setOpen(null)
    setNotice(res.ok ? { ok: true, text: 'Dosya silindi.' } : { ok: false, text: res.error })
    r.reload()
  }

  return (
    <>
      <PageHead
        title="Kreatif Stüdyo"
        actions={
          can('media:upload') ? (
            <>
              <input ref={file} type="file" aria-label="Dosya seç" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime" className="sr-only" tabIndex={-1} onChange={(e) => void upload(e.target.files?.[0])} />
              <button type="button" className={btnPrimary} disabled={busy} onClick={() => file.current?.click()}>
                <Upload className="h-4 w-4" aria-hidden /> {busy ? 'Yükleniyor' : 'Dosya yükle'}
              </button>
            </>
          ) : null
        }
      >
        Bu çalışma alanına özel görsel ve videolar. Dosyalar herkese kapalıdır; bağlantılar 5 dakika geçerlidir. Tasarım ve video düzenleme henüz açılmadı.
      </PageHead>
      {notice ? <Notice tone={notice.ok ? 'ok' : 'bad'} onClose={() => setNotice(null)}>{notice.text}</Notice> : null}
      {r.error ? <Notice tone="bad">{r.error}</Notice> : null}
      {r.loading ? <Loading /> : null}
      {r.data?.media.length === 0 ? <Empty icon={Images} title="Henüz dosya yok">JPEG, PNG, WebP, MP4 ve MOV yükleyebilirsiniz. Dosya başına sınır 25 MB.</Empty> : null}
      {r.data?.media.length ? (
        <ul className={cn(card, 'divide-y divide-[rgb(var(--color-border))]')}>
          {r.data.media.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
              <span className="min-w-[180px] flex-1">
                <span className="block break-all font-semibold">{m.fileName}</span>
                <span className="block text-[rgb(var(--text-secondary))]">{m.contentType.startsWith('video/') ? 'Video' : 'Görsel'}, {size(m.size)}, {fmtDate(m.createdAt)}</span>
              </span>
              <button type="button" className={btn} onClick={() => void view(m)}>Aç</button>
            </li>
          ))}
        </ul>
      ) : null}
      {cursors.length || r.data?.nextCursor ? (
        <div className="mt-4 flex justify-between">
          <button className={btn} disabled={!cursors.length} onClick={() => setCursors((v) => v.slice(0, -1))}>Önceki</button>
          <button className={btn} disabled={!r.data?.nextCursor} onClick={() => setCursors((v) => [...v, r.data!.nextCursor!])}>Sonraki</button>
        </div>
      ) : null}
      {open ? (
        <Dialog title={open.m.fileName} onClose={() => setOpen(null)}>
          {open.m.contentType.startsWith('video/') ? (
            <video src={open.url} controls className="max-h-[50dvh] w-full rounded-lg bg-black" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- kısa süreli özel adres; görsel iyileştirici önbelleğine girmemeli
            <img src={open.url} alt={open.m.fileName} referrerPolicy="no-referrer" className="mx-auto max-h-[50dvh] rounded-lg" />
          )}
          {can('media:delete') ? (
            <div className="mt-4">
              <TwoStep label="Dosyayı sil" confirm="Evet, sil" note="Dosya kalıcı olarak silinir. Geri alınamaz." busy={busy} armed={armed} onArm={() => setArmed(true)} onCancel={() => setArmed(false)} onConfirm={() => void remove(open.m)} />
            </div>
          ) : null}
        </Dialog>
      ) : null}
    </>
  )
}
