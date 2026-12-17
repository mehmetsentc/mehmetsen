'use client'

/** Reels ekranlarının küçük ortak parçaları. */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, Pause, Play } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '../../ui'
import type { Labels } from './types'

/** Sağ panelde bir grup; `acc` ise kapalı başlar ve o anki seçimi başlıkta gösterir. */
export function Group({ title, value, acc, open, action, children }: { title: string; value?: ReactNode; acc?: boolean; open?: boolean; action?: ReactNode; children: ReactNode }) {
  if (!acc)
    return (
      <section className="border-b border-[rgb(var(--border-subtle))] p-4">
        <div className="mb-2.5 flex min-h-8 items-center justify-between gap-2">
          <h3 className="st-h3">{title}</h3>
          {action}
        </div>
        {children}
      </section>
    )
  return (
    <details open={open} className="group/acc border-b border-[rgb(var(--border-subtle))]">
      <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-3 px-4 py-2 hover:bg-[rgb(var(--bg-subtle))] [&::-webkit-details-marker]:hidden">
        <span className="st-h3 shrink-0">{title}</span>
        <span className="st-meta min-w-0 flex-1 truncate text-right">{value}</span>
        <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-[rgb(var(--color-muted))] transition-transform group-open/acc:rotate-180" />
      </summary>
      <div className="space-y-3 px-4 pb-4 pt-1">{children}</div>
    </details>
  )
}

export function LabelSelect({ label, items, labels, value, onChange, className }: { label: string; items: string[]; labels: Labels; value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={cn('st-input', className)}>
      {items.includes(value) ? null : <option value={value}>{labels[value]?.[0] ?? value}</option>}
      {items.map((k) => (
        <option key={k} value={k}>{labels[k]?.[0] ?? k}{labels[k]?.[1] ? ` · ${labels[k][1]}` : ''}</option>
      ))}
    </select>
  )
}

/** Ses örneği: aynı anda tek ses çalar, bileşen kapanınca durur. */
export function PlaySound({ src, label = 'Dinle' }: { src: string | null; label?: string }) {
  const [on, setOn] = useState(false)
  const ref = useRef<HTMLAudioElement | null>(null)
  useEffect(() => {
    setOn(false)
    return () => {
      ref.current?.pause()
      ref.current = null
    }
  }, [src])
  if (!src) return null
  return (
    <Button
      size="sm"
      variant="ghost"
      icon={on ? Pause : Play}
      onClick={() => {
        if (on) return ref.current?.pause(), setOn(false)
        const a = new Audio(src)
        a.volume = 0.7
        a.onended = () => setOn(false)
        ref.current = a
        void a.play().then(() => setOn(true)).catch(() => setOn(false))
      }}
    >
      {on ? 'Durdur' : label}
    </Button>
  )
}

/** Bugünse saat, değilse gün ve saat. */
export function whenTr(ms: number): string {
  const d = new Date(ms)
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}
