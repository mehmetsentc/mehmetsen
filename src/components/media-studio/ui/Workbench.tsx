'use client'

/**
 * Üretim tezgâhı: sol (kaynak) · orta (önizleme) · sağ (özellikler).
 * Masaüstünde yan paneller sürüklenerek boyutlanır ve daraltılır (ölçü tarayıcıda saklanır);
 * 1024 px altında üç bölüm sekmeyle gösterilir. Hiçbir panel diğerinin üstüne binmez: hepsi aynı ızgaranın hücresidir.
 * Üst öğenin yüksekliği sınırlı olmalıdır (`h-full`); her bölüm kendi içinde kayar.
 */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen } from 'lucide-react'
import { cn } from '@/lib/utils'
import { IconButton } from './index'

export interface WorkbenchSide {
  title: string
  content: ReactNode
  /** Başlık satırının sağındaki denetimler. */
  actions?: ReactNode
  /** Varsayılan, en küçük, en büyük genişlik (px). */
  size?: [number, number, number]
  /** Verilirse başlığın önünde üretim adımı numarası gösterilir (adım çubuğuyla aynı sıra). */
  step?: number
}
export interface WorkbenchProps {
  /** Ölçülerin saklandığı ad (ekran başına benzersiz). */
  id: string
  left?: WorkbenchSide
  center: { title: string; content: ReactNode }
  right?: WorkbenchSide
  /** Telefonda açık bölüm; verilmezse bileşen kendisi tutar. */
  pane?: Pane
  onPane?: (p: Pane) => void
  /** Her genişlikte görünen alt işlem çubuğu. */
  footer?: ReactNode
  className?: string
}
export type Pane = 'left' | 'center' | 'right'
interface Saved {
  l: number
  r: number
  lc: boolean
  rc: boolean
}
const clamp = (v: number, [, min, max]: [number, number, number]) => Math.max(min, Math.min(max, v))
const LEFT: [number, number, number] = [320, 260, 460]
const RIGHT: [number, number, number] = [360, 300, 520]

export function Workbench({ id, left, center, right, pane, onPane, footer, className }: WorkbenchProps) {
  const key = `nh_studio_wb_${id}`
  const ls = left?.size ?? LEFT
  const rs = right?.size ?? RIGHT
  const [s, setS] = useState<Saved>({ l: ls[0], r: rs[0], lc: false, rc: false })
  const [own, setOwn] = useState<Pane>(left ? 'left' : 'center')
  const at = pane ?? own
  const go = (p: Pane) => (setOwn(p), onPane?.(p))
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<Saved> | null
      if (v) setS((x) => ({ l: clamp(Number(v.l) || x.l, ls), r: clamp(Number(v.r) || x.r, rs), lc: v.lc === true, rc: v.rc === true }))
    } catch {
      /* saklama kapalı: varsayılan ölçüler */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  const save = useCallback(
    (next: Saved) => {
      setS(next)
      try {
        localStorage.setItem(key, JSON.stringify(next))
      } catch {
        /* yok say */
      }
    },
    [key],
  )
  const cur = useRef(s)
  cur.current = s
  const drag = (side: 'l' | 'r') => (e: RPointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    const x0 = e.clientX
    const w0 = cur.current[side]
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => setS((v) => ({ ...v, [side]: clamp(w0 + (ev.clientX - x0) * (side === 'l' ? 1 : -1), side === 'l' ? ls : rs) }))
    const up = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      save(cur.current)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }
  const nudge = (side: 'l' | 'r') => (e: KeyboardEvent) => {
    const d = e.key === 'ArrowLeft' ? -16 : e.key === 'ArrowRight' ? 16 : 0
    if (!d) return
    e.preventDefault()
    save({ ...s, [side]: clamp(s[side] + (side === 'l' ? d : -d), side === 'l' ? ls : rs) })
  }
  const handle = (side: 'l' | 'r', label: string) => (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={Math.round(s[side])}
      aria-valuemin={(side === 'l' ? ls : rs)[1]}
      aria-valuemax={(side === 'l' ? ls : rs)[2]}
      tabIndex={0}
      onPointerDown={drag(side)}
      onKeyDown={nudge(side)}
      onDoubleClick={() => save({ ...s, [side]: (side === 'l' ? ls : rs)[0] })}
      className="group hidden w-3 shrink-0 cursor-col-resize touch-none items-center justify-center lg:flex"
    >
      <span className="h-10 w-1 rounded-full bg-[rgb(var(--border-strong))] transition-colors group-hover:bg-[rgb(var(--color-brand))]" />
    </div>
  )
  const side = (p: 'left' | 'right', x: WorkbenchSide) => {
    const isL = p === 'left'
    const closed = isL ? s.lc : s.rc
    const toggle = () => save({ ...s, [isL ? 'lc' : 'rc']: !closed })
    return (
      <section aria-label={x.title} style={{ ['--w' as string]: `${isL ? s.l : s.r}px` }} className={cn('st-panel min-h-0 flex-col overflow-hidden max-lg:flex-1', at === p ? 'flex' : 'hidden lg:flex', closed ? 'lg:w-12' : 'lg:w-[var(--w)]', 'lg:shrink-0')}>
        <div className={cn('st-panel-head shrink-0 max-lg:hidden', closed && 'lg:justify-center lg:px-0')}>
          {closed ? null : (
            <h2 className="st-h3 flex min-w-0 flex-1 items-center gap-2">
              {x.step ? <span aria-hidden="true" className="st-step-no">{x.step}</span> : null}
              <span className="truncate">{x.title}</span>
            </h2>
          )}
          {closed ? null : x.actions}
          <IconButton icon={isL ? (closed ? PanelLeftOpen : PanelLeftClose) : closed ? PanelRightOpen : PanelRightClose} label={closed ? `${x.title} panelini aç` : `${x.title} panelini daralt`} aria-expanded={!closed} onClick={toggle} className={closed ? undefined : '-mr-2'} />
        </div>
        {x.actions ? <div className="flex justify-end border-b border-[rgb(var(--border-subtle))] p-2 lg:hidden">{x.actions}</div> : null}
        <div className={cn('st-scroll min-h-0 flex-1 overflow-y-auto', closed && 'lg:hidden')}>{x.content}</div>
      </section>
    )
  }
  const panes = [left && (['left', left.title] as const), ['center', center.title] as const, right && (['right', right.title] as const)].filter((x): x is readonly [Pane, string] => Boolean(x))
  return (
    <div data-workbench={id} className={cn('flex h-full min-h-0 flex-col gap-3', className)}>
      {panes.length > 1 ? (
        <div role="tablist" aria-label="Bölümler" className="st-segment w-full shrink-0 lg:hidden">
          {panes.map(([p, label]) => (
            <button key={p} type="button" role="tab" aria-selected={at === p} onClick={() => go(p)} className="flex-1 justify-center">
              {label}
            </button>
          ))}
        </div>
      ) : null}
      <div className="flex min-h-0 flex-1 max-lg:flex-col">
        {left ? side('left', left) : null}
        {left ? s.lc ? <div className="hidden w-3 shrink-0 lg:block" /> : handle('l', 'Sol panel genişliği') : null}
        <section aria-label={center.title} className={cn('min-h-0 min-w-0 flex-1 flex-col', at === 'center' ? 'flex' : 'hidden lg:flex')}>
          {center.content}
        </section>
        {right ? s.rc ? <div className="hidden w-3 shrink-0 lg:block" /> : handle('r', 'Sağ panel genişliği') : null}
        {right ? side('right', right) : null}
      </div>
      {footer ? <div className="st-panel flex shrink-0 flex-wrap items-center gap-3 px-4 py-3">{footer}</div> : null}
    </div>
  )
}
