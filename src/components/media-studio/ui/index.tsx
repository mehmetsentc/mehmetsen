'use client'

/**
 * NaHaber MEDIA STUDIO V2 — ortak arayüz parçaları. Görünüm: styles/tokens/studio.css (.st-*).
 * Veri çekmez, iş kuralı bilmez; ekranlar mevcut durumlarını ve işlevlerini buraya bağlar.
 */
import { useCallback, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, CheckCircle2, Info, Loader2, MoreHorizontal, RefreshCw, Search, X, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

/* ── Düğme ─────────────────────────────────────────────────────────────── */
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
export const btn = (variant: Variant = 'secondary', size: 'md' | 'sm' = 'md') => cn('st-btn', `st-btn-${variant}`, size === 'sm' && 'st-btn-sm')
export function Button({ variant = 'secondary', size = 'md', icon: Icon, busy, className, children, disabled, type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'md' | 'sm'; icon?: LucideIcon; busy?: boolean }) {
  return (
    <button type={type} disabled={disabled || busy} aria-busy={busy || undefined} className={cn(btn(variant, size), className)} {...rest}>
      {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : Icon ? <Icon aria-hidden="true" /> : null}
      {children}
    </button>
  )
}
/** Yalnız simge: `label` hem erişilebilir ad hem ipucudur. */
export function IconButton({ icon: Icon, label, className, type = 'button', ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & { icon: LucideIcon; label: string }) {
  return (
    <button type={type} aria-label={label} title={label} className={cn('st-icon-btn', className)} {...rest}>
      <Icon aria-hidden="true" />
    </button>
  )
}

/* ── Yüzey ─────────────────────────────────────────────────────────────── */
export function Panel({ title, action, children, className, bodyClassName, as: As = 'section' }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string; as?: 'section' | 'div' | 'aside' }) {
  return (
    <As className={cn('st-panel', className)}>
      {title || action ? (
        <div className="st-panel-head">
          {typeof title === 'string' ? <h2 className="st-h2 truncate">{title}</h2> : title}
          {action}
        </div>
      ) : null}
      <div className={cn('p-4', bodyClassName)}>{children}</div>
    </As>
  )
}

/* ── Form ──────────────────────────────────────────────────────────────── */
export function Field({ label, hint, children, className, htmlFor }: { label: ReactNode; hint?: ReactNode; children: ReactNode; className?: string; htmlFor?: string }) {
  const Tag = htmlFor ? 'div' : 'label'
  return (
    <Tag className={cn('block min-w-0', className)}>
      {htmlFor ? <label htmlFor={htmlFor} className="st-label">{label}</label> : <span className="st-label">{label}</span>}
      {children}
      {hint ? <span className="st-meta mt-1.5 block">{hint}</span> : null}
    </Tag>
  )
}
export function SearchInput({ value, onChange, placeholder = 'Ara', label, className, autoFocus }: { value: string; onChange: (v: string) => void; placeholder?: string; label?: string; className?: string; autoFocus?: boolean }) {
  return (
    <div className={cn('relative min-w-0', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[rgb(var(--color-muted))]" aria-hidden="true" />
      <input type="search" value={value} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={label ?? placeholder} className="st-input pl-10 pr-9 [&::-webkit-search-cancel-button]:hidden" />
      {value ? (
        <button type="button" onClick={() => onChange('')} aria-label="Aramayı temizle" className="absolute right-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]">
          <X className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  )
}
/** Aç/kapa anahtarı. */
export function Toggle({ checked, onChange, label, disabled, className }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; disabled?: boolean; className?: string }) {
  return (
    <label className={cn('flex min-h-9 cursor-pointer items-center justify-between gap-3 text-[14px] text-[rgb(var(--color-text))]', disabled && 'cursor-not-allowed opacity-50', className)}>
      <span className="min-w-0">{label}</span>
      <span className="relative inline-flex shrink-0">
        <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="peer absolute inset-0 z-10 h-full w-full cursor-[inherit] opacity-0" />
        <span className="h-6 w-10 rounded-full bg-[rgb(var(--border-strong))] transition-colors peer-checked:bg-[rgb(var(--color-brand))] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[rgb(var(--color-brand))]" />
        <span className="pointer-events-none absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4" />
      </span>
    </label>
  )
}

/* ── Seçim ─────────────────────────────────────────────────────────────── */
export interface Option<T extends string> {
  id: T
  label: ReactNode
  icon?: LucideIcon
  count?: number
  disabled?: boolean
}
/** Az seçenekli tek seçim (2–6). */
export function Segmented<T extends string>({ options, value, onChange, label, className }: { options: ReadonlyArray<Option<T>>; value: T; onChange: (v: T) => void; label: string; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('st-segment', className)}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={o.id === value} disabled={o.disabled} onClick={() => onChange(o.id)}>
          {o.icon ? <o.icon aria-hidden="true" /> : null}
          {o.label}
          {o.count !== undefined ? <span className="tabular-nums text-[rgb(var(--color-muted))]">{o.count}</span> : null}
        </button>
      ))}
    </div>
  )
}
export function Tabs<T extends string>({ options, value, onChange, label, className }: { options: ReadonlyArray<Option<T>>; value: T; onChange: (v: T) => void; label: string; className?: string }) {
  return (
    <div role="tablist" aria-label={label} className={cn('st-tabs', className)}>
      {options.map((o) => (
        <button key={o.id} type="button" role="tab" aria-selected={o.id === value} disabled={o.disabled} onClick={() => onChange(o.id)}>
          {o.icon ? <o.icon className="h-4 w-4" aria-hidden="true" /> : null}
          {o.label}
          {o.count !== undefined ? <span className="st-pill st-pill-neutral h-5 px-1.5 tabular-nums">{o.count}</span> : null}
        </button>
      ))}
    </div>
  )
}

/** Üretim adımları: 1 Kaynak → 2 Şablon → … Tamamlanan adıma geri dönülebilir. */
export interface Step {
  id: string
  label: string
  done?: boolean
  disabled?: boolean
}
export function StepBar({ steps, current, onStep, className }: { steps: readonly Step[]; current: string; onStep?: (id: string) => void; className?: string }) {
  const bar = useRef<HTMLOListElement>(null)
  // dar ekranda seçili adım görünür kalır (yalnız çubuk kayar, sayfa kaymaz)
  useEffect(() => {
    const el = bar.current?.querySelector<HTMLElement>('[aria-current=step]')
    if (bar.current && el) bar.current.scrollLeft += el.getBoundingClientRect().left - bar.current.getBoundingClientRect().left - 24
  }, [current])
  return (
    <ol ref={bar} aria-label="Üretim adımları" className={cn('flex min-w-0 items-center gap-1 overflow-x-auto scrollbar-hide', className)}>
      {steps.map((s, i) => {
        const on = s.id === current
        return (
          <li key={s.id} className="flex shrink-0 items-center gap-1">
            {i ? <span aria-hidden="true" className="h-px w-4 bg-[rgb(var(--border-strong))] max-sm:hidden xl:w-8" /> : null}
            <button type="button" disabled={s.disabled || !onStep} aria-current={on ? 'step' : undefined} onClick={() => onStep?.(s.id)} className={cn('flex h-9 items-center gap-2 rounded-lg px-2 text-[13px] max-sm:px-1 font-semibold disabled:cursor-default', on ? 'text-[rgb(var(--color-text))]' : 'text-[rgb(var(--color-muted))]', !s.disabled && onStep && 'hover:text-[rgb(var(--color-text))]')}>
              <span className={cn('flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-bold tabular-nums', on ? 'bg-[rgb(var(--color-brand))] text-white' : s.done ? 'bg-[rgb(var(--st-ok-soft))] text-[rgb(var(--st-ok))]' : 'bg-[rgb(var(--color-surface))]')}>
                {s.done && !on ? <CheckCircle2 className="h-4 w-4" aria-label="Tamam" /> : i + 1}
              </span>
              {/* telefonda yalnız etkin adımın adı yazılır; diğerleri numarayla görünür (ad ekran okuyucuda kalır), çubuk kesilmez */}
              <span className={cn(!on && 'max-sm:sr-only')}>{s.label}</span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}

/* ── Durum ─────────────────────────────────────────────────────────────── */
export type Tone = 'neutral' | 'ok' | 'warn' | 'err' | 'info'
export function Pill({ tone = 'neutral', icon: Icon, children, className }: { tone?: Tone; icon?: LucideIcon; children: ReactNode; className?: string }) {
  return (
    <span className={cn('st-pill', `st-pill-${tone}`, className)}>
      {Icon ? <Icon aria-hidden="true" /> : null}
      {children}
    </span>
  )
}
export function Note({ tone = 'neutral', children, className }: { tone?: 'neutral' | 'warn' | 'err'; children: ReactNode; className?: string }) {
  const Icon = tone === 'neutral' ? Info : AlertTriangle
  return (
    <div role={tone === 'err' ? 'alert' : undefined} className={cn('st-note', `st-note-${tone}`, className)}>
      <Icon aria-hidden="true" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}
/** Yalnız gerçek bir yüzde varken kullanılır. */
export function Progress({ value, label }: { value: number; label: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)))
  return (
    <div role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={label} className="st-progress">
      <span style={{ width: `${v}%` }} />
    </div>
  )
}
export function EmptyState({ icon: Icon, title, text, action, compact, className }: { icon: LucideIcon; title: string; text?: ReactNode; action?: ReactNode; compact?: boolean; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 text-center', compact ? 'py-8' : 'py-14', className)}>
      <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[rgb(var(--color-surface))] text-[rgb(var(--text-secondary))]">
        <Icon className="h-[22px] w-[22px]" aria-hidden="true" />
      </span>
      <p className="text-[15px] font-semibold text-[rgb(var(--color-text))]">{title}</p>
      {text ? <p className="st-meta mt-1 max-w-sm">{text}</p> : null}
      {action ? <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  )
}
export function ErrorState({ title = 'Yüklenemedi', text, onRetry, compact, className }: { title?: string; text?: ReactNode; onRetry?: () => void; compact?: boolean; className?: string }) {
  return (
    <div role="alert" className={cn('flex flex-col items-center justify-center px-6 text-center', compact ? 'py-8' : 'py-14', className)}>
      <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[rgb(var(--st-err-soft))] text-[rgb(var(--st-err))]">
        <AlertTriangle className="h-[22px] w-[22px]" aria-hidden="true" />
      </span>
      <p className="text-[15px] font-semibold text-[rgb(var(--color-text))]">{title}</p>
      {text ? <p className="st-meta mt-1 max-w-sm">{text}</p> : null}
      {onRetry ? <Button className="mt-4" icon={RefreshCw} onClick={onRetry}>Yeniden dene</Button> : null}
    </div>
  )
}
export function Skeleton({ className, style }: { className?: string; style?: CSSProperties }) {
  return <div aria-hidden="true" className={cn('st-skeleton', className)} style={style} />
}

/* ── Önizleme ──────────────────────────────────────────────────────────── */
/** Görsel yoksa ya da yüklenemezse sade simge kalır; kırık resim ve büyük yer tutucu gösterilmez. */
export function Thumb({ src, icon: Icon, alt = '', className, children, fit = 'cover' }: { src?: string | null; icon: LucideIcon; alt?: string; className?: string; children?: ReactNode; fit?: 'cover' | 'contain' }) {
  const [bad, setBad] = useState<string | null>(null)
  return (
    <span className={cn('st-media', className)}>
      {src && bad !== src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} loading="lazy" decoding="async" onError={() => setBad(src)} className={cn('absolute inset-0 h-full w-full', fit === 'cover' ? 'object-cover' : 'object-contain')} />
      ) : (
        <Icon className="h-6 w-6" aria-hidden="true" />
      )}
      {children}
    </span>
  )
}
/** Gerçek en-boy oranında önizleme alanı; bulunduğu kutuya sığar, taşmaz (yükseklik ve genişlikten küçük olan belirler). */
export function PreviewStage({ ratio, children, className, frameClassName, footer }: { ratio: number; children: ReactNode; className?: string; frameClassName?: string; footer?: ReactNode }) {
  return (
    <div className={cn('flex h-full min-h-0 w-full flex-col items-center gap-3', className)}>
      <div className="flex min-h-0 w-full flex-1 items-center justify-center [container-type:size]">
        <div className={cn('relative overflow-hidden rounded-xl bg-[rgb(var(--st-navy))] text-white', frameClassName)} style={{ aspectRatio: String(ratio), width: `min(100cqw, calc(100cqh * ${ratio}))` }}>
          {children}
        </div>
      </div>
      {footer}
    </div>
  )
}

/* ── Menü, çekmece ─────────────────────────────────────────────────────── */
export interface MenuItem {
  label: string
  icon?: LucideIcon
  onSelect: () => void
  danger?: boolean
  disabled?: boolean
}
function useDismiss(open: boolean, close: () => void, inside: (t: Node) => boolean) {
  const ref = useRef({ close, inside })
  ref.current = { close, inside }
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => {
      if (!ref.current.inside(e.target as Node)) ref.current.close()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') (e.stopPropagation(), ref.current.close())
    }
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('keydown', key, true)
    return () => {
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('keydown', key, true)
    }
  }, [open])
}
/** Düğmeye bağlı yüzen kutu. Sayfaya sabit konumla çizilir: kaydırılan ya da taşanı kesen alan onu kesemez. */
export function Popover({ trigger, children, align = 'end', className, label }: { trigger: (p: { open: boolean; toggle: () => void; ref: (el: HTMLElement | null) => void }) => ReactNode; children: (close: () => void) => ReactNode; align?: 'start' | 'end'; className?: string; label: string }) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLElement | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<CSSProperties>({ visibility: 'hidden' })
  const close = useCallback(() => setOpen(false), [])
  useDismiss(open, close, (t) => Boolean(box.current?.contains(t) || anchor.current?.contains(t)))
  useEffect(() => {
    if (!open) return setPos({ visibility: 'hidden' })
    const place = () => {
      const a = anchor.current?.getBoundingClientRect()
      const b = box.current
      if (!a || !b) return
      const w = b.offsetWidth
      const h = b.offsetHeight
      const left = Math.max(8, Math.min(align === 'end' ? a.right - w : a.left, window.innerWidth - w - 8))
      const below = a.bottom + 6
      setPos({ left, top: below + h > window.innerHeight - 8 && a.top - h - 6 > 8 ? a.top - h - 6 : below, maxHeight: window.innerHeight - 16 })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, align])
  return (
    <>
      {trigger({ open, toggle: () => setOpen((v) => !v), ref: (el) => void (anchor.current = el) })}
      {open
        ? createPortal(
            <div ref={box} role="dialog" aria-label={label} style={pos} className={cn('st-menu fixed overflow-y-auto', className)}>
              {children(close)}
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
export function OverflowMenu({ items, label = 'Diğer işlemler', className }: { items: ReadonlyArray<MenuItem | null | false>; label?: string; className?: string }) {
  const list = items.filter((x): x is MenuItem => Boolean(x))
  if (!list.length) return null
  return (
    <Popover
      label={label}
      trigger={({ open, toggle, ref }) => (
        <button ref={ref} type="button" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} onClick={(e) => (e.preventDefault(), e.stopPropagation(), toggle())} className={cn('st-icon-btn', className)}>
          <MoreHorizontal aria-hidden="true" />
        </button>
      )}
    >
      {(close) => (
        <div role="menu">
          {list.map((i) => (
            <button key={i.label} type="button" role="menuitem" disabled={i.disabled} onClick={(e) => (e.stopPropagation(), close(), i.onSelect())} className={cn('st-menu-item', i.danger && 'text-[rgb(var(--st-err))] [&>svg]:text-[rgb(var(--st-err))]')}>
              {i.icon ? <i.icon aria-hidden="true" /> : null}
              {i.label}
            </button>
          ))}
        </div>
      )}
    </Popover>
  )
}
/** Sağdan (telefonda alttan) açılan ayrıntı paneli. Odak içine alınır, Esc ve dış tıklama kapatır. */
export function Drawer({ open, onClose, title, children, footer, side = 'right', width = 440 }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; side?: 'right' | 'left'; width?: number }) {
  const box = useRef<HTMLDivElement>(null)
  const id = useId()
  const shut = useRef(onClose)
  shut.current = onClose
  useEffect(() => {
    if (!open) return
    const before = document.activeElement as HTMLElement | null
    box.current?.focus()
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return shut.current()
      if (e.key !== 'Tab' || !box.current) return
      const f = [...box.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]')].filter((x) => x.offsetParent)
      if (!f.length) return
      const first = f[0]!
      const last = f[f.length - 1]!
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) (e.preventDefault(), last.focus())
      else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus())
    }
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('keydown', key)
      before?.focus?.()
    }
  }, [open])
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-[80]">
      <div className="absolute inset-0 bg-[rgb(9_16_28/0.5)]" onClick={onClose} aria-hidden="true" />
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} style={{ width }} className={cn('absolute flex max-w-full flex-col bg-[rgb(var(--color-card))] text-[rgb(var(--color-text))] shadow-2xl outline-none max-sm:inset-x-0 max-sm:bottom-0 max-sm:max-h-[90dvh] max-sm:!w-full max-sm:rounded-t-2xl sm:inset-y-0', side === 'right' ? 'sm:right-0' : 'sm:left-0')}>
        <div className="st-panel-head min-h-14">
          <h2 id={id} className="st-h2 truncate">{title}</h2>
          <IconButton icon={X} label="Kapat" onClick={onClose} />
        </div>
        <div className="st-scroll min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
        {footer ? <div className="flex flex-wrap justify-end gap-2 border-t border-[rgb(var(--color-border))] p-4">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  )
}
