'use client'

/**
 * Cevap kutusu (mesaj ve yorum). Aynı yazım için tek istek kimliği: çift tıklama ya da yeniden
 * deneme ikinci cevap göndermez. «Sonuç belirsiz» durumunda otomatik yeniden gönderim yoktur;
 * kişi platformda kontrol edip «gitti / gitmedi» der.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { AlertTriangle, CheckCircle2, Clock, Loader2, Send, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { errorText } from '@/lib/social/inbox/model'
import { newRequestId, studioCall } from './data'
import { btnPrimary, btnSecondary, focus, fmtDateTime, muted } from './ui'

export type ReplySummaryView = { status: string; text: string; at: number; errorCode: string | null } | null | undefined

export function ReplyState({ reply }: { reply: ReplySummaryView }) {
  if (!reply) return null
  const map: Record<string, { Icon: typeof Clock; text: string; tone: string }> = {
    sent: { Icon: CheckCircle2, text: 'Cevap gönderildi', tone: 'text-emerald-700 dark:text-emerald-300' },
    pending_publish: { Icon: Clock, text: 'Threads yayımı bekleniyor', tone: 'text-sky-700 dark:text-sky-300' },
    sending: { Icon: Loader2, text: 'Gönderiliyor', tone: 'text-sky-700 dark:text-sky-300' },
    failed: { Icon: XCircle, text: 'Gönderilemedi', tone: 'text-red-700 dark:text-red-300' },
    uncertain: { Icon: AlertTriangle, text: 'Sonuç belirsiz — platformda kontrol edin', tone: 'text-amber-800 dark:text-amber-300' },
  }
  const m = map[reply.status] ?? map.failed
  return (
    <p className={cn('flex items-center gap-1.5 text-[12px] font-medium', m.tone)}>
      <m.Icon className={cn('h-3.5 w-3.5', reply.status === 'sending' && 'animate-spin')} aria-hidden />
      {m.text} · {fmtDateTime(reply.at)}
      {reply.errorCode && reply.status !== 'sent' ? <span className={muted}>— {errorText(reply.errorCode)}</span> : null}
    </p>
  )
}

export function ReplyBox(props: {
  /** POST adresi ve gövdenin cevap dışındaki alanları. */
  endpoint: string
  body: Record<string, unknown>
  maxLength: number
  placeholder: string
  sendingAs: React.ReactNode
  disabledReason?: string | null
  reply?: ReplySummaryView
  draft?: { text: string } | null
  /** Belirsiz sonucu onaylama (yalnız kayıtlı öğelerde). */
  ackBody?: Record<string, unknown> | null
  onDone: () => void
  compact?: boolean
}) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [rid, setRid] = useState(newRequestId)
  const ta = useRef<HTMLTextAreaElement>(null)
  const key = JSON.stringify(props.body)
  useEffect(() => {
    setText(props.draft?.text ?? '')
    setRid(newRequestId())
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  const uncertain = props.reply?.status === 'uncertain'
  const left = props.maxLength - text.length
  const disabled = !!props.disabledReason
  const canSend = !busy && !disabled && text.trim().length > 0 && left >= 0 && !uncertain

  const send = async () => {
    if (!canSend) return
    setBusy(true)
    const r = await studioCall<{ status: string; duplicate?: boolean }>(props.endpoint, { method: 'POST', body: JSON.stringify({ ...props.body, action: 'reply', text, requestId: rid }) })
    setBusy(false)
    if (!r.ok) {
      toast.error(r.code === 'uncertain_needs_check' ? 'Önceki cevabın sonucu belirsiz; önce kontrol edin.' : errorText(r.code ?? r.error))
      if (r.status === 502) props.onDone() // belirsiz: durum satırı güncellenir, kendiliğinden yeniden gönderilmez
      return
    }
    toast.success(r.data.status === 'pending_publish' ? 'Cevap hazırlandı; Threads yayımı kısa süre içinde tamamlanır.' : r.data.duplicate ? 'Bu cevap zaten gönderilmişti.' : 'Cevap gönderildi.')
    setText('')
    setRid(newRequestId())
    props.onDone()
  }

  const ack = async (resolution: 'sent' | 'not_sent') => {
    if (!props.ackBody) return
    setBusy(true)
    const r = await studioCall<{ ok: boolean }>(props.endpoint, { method: 'POST', body: JSON.stringify({ ...props.ackBody, action: 'ack_uncertain', resolution }) })
    setBusy(false)
    if (!r.ok) return toast.error('Kaydedilemedi.')
    toast.success(resolution === 'sent' ? 'Gönderildi olarak işaretlendi.' : 'Gönderilmedi olarak işaretlendi; yeniden yazabilirsiniz.')
    props.onDone()
  }

  const counter = useMemo(() => (left < 50 ? <span className={cn('tabular-nums', left < 0 ? 'text-red-600' : muted)}>{left}</span> : null), [left])

  return (
    <div className={cn('border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]', props.compact ? 'p-2' : 'p-3')}>
      {props.reply ? <div className="mb-2"><ReplyState reply={props.reply} /></div> : null}
      {uncertain && props.ackBody ? (
        <div className="mb-2 flex flex-wrap items-center gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-[12.5px] text-amber-900 dark:text-amber-200">
          <span className="flex-1">Önceki cevabın platforma ulaşıp ulaşmadığı bilinmiyor. Platformda bakın; otomatik yeniden gönderilmez.</span>
          <button type="button" disabled={busy} onClick={() => void ack('sent')} className={cn(btnSecondary, 'h-7')}>Gitmiş</button>
          <button type="button" disabled={busy} onClick={() => void ack('not_sent')} className={cn(btnSecondary, 'h-7')}>Gitmemiş</button>
        </div>
      ) : null}
      {disabled ? (
        <p className={cn('rounded-lg bg-[rgb(var(--color-surface))] px-3 py-2 text-[12.5px]', muted)}>{props.disabledReason}</p>
      ) : (
        <>
          <label className="sr-only" htmlFor={`rb-${rid}`}>{props.placeholder}</label>
          <textarea
            id={`rb-${rid}`}
            ref={ta}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault()
                void send()
              }
            }}
            rows={props.compact ? 2 : 3}
            placeholder={props.placeholder}
            className={cn('block w-full resize-y rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-3 py-2 text-[13.5px] leading-5', focus)}
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className={cn('min-w-0 flex-1 truncate text-[12px]', muted)}>{props.sendingAs}</span>
            {counter}
            <button type="button" onClick={() => void send()} disabled={!canSend} className={btnPrimary} title="Gönder (Ctrl/⌘ + Enter)">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />} Gönder
            </button>
          </div>
        </>
      )}
    </div>
  )
}
