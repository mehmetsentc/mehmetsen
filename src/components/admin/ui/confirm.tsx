'use client'

/**
 * Yönetimde tek onay penceresi. `await askConfirm('…')` → true yalnız «onayla» düğmesine basılırsa.
 * Pencere AdminShell içinde durur; kabuk yoksa (test, tek başına bileşen) tarayıcı penceresi sorulur —
 * onay hiçbir durumda atlanmaz. Yerel <dialog>: odak içeride kalır, Esc vazgeçer, odak düğmeye geri döner.
 */
import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'

export interface ConfirmOptions {
  /** Onay düğmesi ne yapacağını söyler: «Sil», «Yayınla». */
  ok?: string
  danger?: boolean
}
type Request = ConfirmOptions & { text: string; settle: (yes: boolean) => void }

let show: ((r: Request) => void) | null = null

export function askConfirm(text: string, opts: ConfirmOptions = {}): Promise<boolean> {
  if (!show) return Promise.resolve(window.confirm(text))
  return new Promise((settle) => show!({ text, ...opts, settle }))
}

/** İlk satır başlık olur; tek satırlık soruda başlık sorunun kendisidir. */
export function splitConfirmText(text: string): { title: string; body: string } {
  const [title = '', ...rest] = text.trim().split('\n')
  return { title, body: rest.join('\n').trim() }
}

export function ConfirmHost() {
  const [req, setReq] = useState<Request | null>(null)
  const current = useRef<Request | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const pathname = usePathname()

  const finish = (yes: boolean) => {
    const r = current.current
    current.current = null
    dialog.current?.close() // odak, pencereyi açan düğmeye döner
    setReq(null)
    r?.settle(yes)
  }

  useEffect(() => {
    const open = (r: Request) => {
      if (current.current) return r.settle(false)
      current.current = r
      setReq(r)
    }
    show = open
    return () => {
      if (show === open) show = null
      current.current?.settle(false)
      current.current = null
    }
  }, [])

  // Sayfa değişirse eski sayfanın sorusu yanıtsız kalmaz: vazgeçilmiş sayılır.
  useEffect(() => () => {
    current.current?.settle(false)
    current.current = null
    setReq(null)
  }, [pathname])

  useEffect(() => {
    if (req && !dialog.current?.open) dialog.current?.showModal()
  }, [req])

  if (!req) return null
  const { title, body } = splitConfirmText(req.text)
  const btn = 'inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-[14px] font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--color-brand))]'
  return (
    <dialog
      ref={dialog}
      role="alertdialog"
      aria-labelledby="admin-confirm-title"
      aria-describedby={body ? 'admin-confirm-body' : undefined}
      onCancel={(e) => {
        e.preventDefault()
        finish(false)
      }}
      onKeyDown={(e) => e.stopPropagation()}
      className="m-auto w-[min(440px,calc(100vw-32px))] rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-5 text-[rgb(var(--color-text))] shadow-xl backdrop:bg-black/50"
    >
      <h2 id="admin-confirm-title" className="break-words text-[16px] font-bold leading-snug">{title}</h2>
      {body ? <p id="admin-confirm-body" className="mt-2 max-h-[50vh] overflow-y-auto whitespace-pre-line break-words text-[14px] leading-relaxed">{body}</p> : null}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" autoFocus onClick={() => finish(false)} className={cn(btn, 'border border-[rgb(var(--color-border))] hover:bg-[rgb(var(--color-surface))]')}>Vazgeç</button>
        <button type="button" onClick={() => finish(true)} className={cn(btn, 'text-white', req.danger ? 'bg-red-700 hover:bg-red-800' : 'bg-blue-700 hover:bg-blue-800')}>{req.ok ?? 'Onayla'}</button>
      </div>
    </dialog>
  )
}
