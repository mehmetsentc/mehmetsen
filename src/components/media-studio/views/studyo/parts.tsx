'use client'

/** Özel stüdyoların (liste, teknoloji, etkinlik, reklam) ortak parçaları: başlangıç ekranı, düzenleyici çerçevesi, ayar bölümleri. */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, Check, ChevronDown, ChevronLeft, ChevronRight, Pause, Play, Trash2, type LucideIcon } from 'lucide-react'
import toast from 'react-hot-toast'
import { cn } from '@/lib/utils'
import type { SaverState } from '@/lib/drafts/draftSaver'
import { DraftStatusText } from '@/components/admin/drafts/DraftStatus'
import { StudioActions } from '../../shell/StudioActions'
import { Button, Drawer, EmptyState, ErrorState, IconButton, OverflowMenu, Pill, SearchInput, Skeleton, StepBar, Thumb, Workbench, type MenuItem, type Pane, type Step, type WorkbenchSide } from './kit'

/* ── ayar bölümü ───────────────────────────────────────────────────────── */
export function Section({ title, hint, action, children, fold, open = false }: { title: ReactNode; hint?: ReactNode; action?: ReactNode; children: ReactNode; fold?: boolean; open?: boolean }) {
  const body = (
    <>
      {hint ? <p className="st-meta -mt-1 mb-3">{hint}</p> : null}
      <div className="space-y-4">{children}</div>
    </>
  )
  if (fold)
    return (
      <details open={open} className="group border-t border-[rgb(var(--border-subtle))] px-4">
        <summary className="flex h-12 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
          <span className="st-h3">{title}</span>
          <ChevronDown className="h-[18px] w-[18px] text-[rgb(var(--color-muted))] transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="pb-5 pt-1">{body}</div>
      </details>
    )
  return (
    <section className="border-t border-[rgb(var(--border-subtle))] px-4 pb-5 pt-4 first:border-t-0">
      <div className="mb-3 flex min-h-8 items-center justify-between gap-3">
        <h3 className="st-h3">{title}</h3>
        {action}
      </div>
      {body}
    </section>
  )
}

/** Açıklamalı seçenek kartları. */
export function Choices<T extends string>({ options, value, onChange, label, cols = 1 }: { options: ReadonlyArray<{ id: T; label: string; desc?: ReactNode; art?: ReactNode; badge?: string }>; value: T; onChange: (v: T) => void; label: string; cols?: 1 | 2 | 3 }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('grid gap-2', cols === 2 ? 'grid-cols-2' : cols === 3 ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-1')}>
      {options.map((o) => {
        const on = o.id === value
        return (
          <button key={o.id} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.id)} className={cn('st-tile', cols === 1 && 'flex items-center gap-3 p-3')}>
            {o.art ? <span className={cn('block shrink-0', cols > 1 && 'w-full')}>{o.art}</span> : null}
            <span className={cn('block min-w-0', cols === 1 ? 'flex-1' : 'p-2.5')}>
              <span className="flex items-center gap-2">
                <span className="st-h3 min-w-0">{o.label}</span>
                {o.badge ? <Pill tone="info" className="h-5 px-1.5">{o.badge}</Pill> : null}
              </span>
              {o.desc ? <span className="st-meta mt-0.5 block">{o.desc}</span> : null}
            </span>
            {on && cols === 1 ? <Check className="h-[18px] w-[18px] shrink-0 text-[rgb(var(--st-brand-ink))]" aria-hidden="true" /> : null}
          </button>
        )
      })}
    </div>
  )
}
export function Select<T extends string>({ value, onChange, options, label, className }: { value: T; onChange: (v: T) => void; options: ReadonlyArray<{ id: T; label: string }>; label: string; className?: string }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)} className={cn('st-input', className)}>
      {options.map((o) => (
        <option key={o.id} value={o.id}>{o.label}</option>
      ))}
    </select>
  )
}
export function Range({ label, text, value, min, max, step, onChange }: { label: string; text: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <label className="block min-w-0">
      <span className="mb-2 flex items-baseline justify-between gap-2 text-[13px]">
        <span className="font-semibold">{label}</span>
        <span className="tabular-nums text-[rgb(var(--color-muted))]">{text}</span>
      </span>
      <input type="range" min={min} max={Math.max(min, max)} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="st-range" />
    </label>
  )
}
export function ColorPicker({ label, value, onChange, palette }: { label: string; value: string; onChange: (v: string) => void; palette: readonly string[] }) {
  const [txt, setTxt] = useState(value)
  useEffect(() => setTxt(value), [value])
  return (
    <div role="group" aria-label={label}>
      <span className="st-label">{label}</span>
      <div className="flex flex-wrap items-center gap-2">
        <input type="color" aria-label={`${label}: renk seç`} value={value} onChange={(e) => onChange(e.target.value)} className="h-10 w-12 cursor-pointer rounded-lg border border-[rgb(var(--color-border))] bg-transparent p-1" />
        <input aria-label={`${label}: renk kodu`} value={txt} onChange={(e) => setTxt(e.target.value)} onBlur={() => (/^#[0-9a-fA-F]{6}$/.test(txt) ? onChange(txt.toLowerCase()) : setTxt(value))} className="st-input w-24 font-mono" />
        <span className="flex flex-wrap gap-1.5">
          {palette.map((c) => (
            <button key={c} type="button" aria-label={c} aria-pressed={value.toLowerCase() === c} onClick={() => onChange(c)} className={cn('h-7 w-7 rounded-full border border-[rgb(var(--border-strong))]', value.toLowerCase() === c && 'ring-2 ring-[rgb(var(--color-brand))] ring-offset-2 ring-offset-[rgb(var(--color-card))]')} style={{ background: c }} />
          ))}
        </span>
      </div>
    </div>
  )
}
export function ListenButton({ src, label = 'Dinle' }: { src: string; label?: string }) {
  const [on, setOn] = useState(false)
  const el = useRef<HTMLAudioElement | null>(null)
  useEffect(() => () => el.current?.pause(), [])
  return (
    <IconButton
      icon={on ? Pause : Play}
      label={on ? 'Durdur' : label}
      aria-pressed={on}
      onClick={() => {
        if (!el.current) {
          el.current = new Audio(src)
          el.current.onended = () => setOn(false)
        }
        if (on) {
          el.current.pause()
          setOn(false)
        } else void el.current.play().then(() => setOn(true)).catch(() => toast.error('Ses çalınamadı'))
      }}
    />
  )
}

/* ── onay ──────────────────────────────────────────────────────────────── */
export interface Ask {
  title: string
  text: ReactNode
  action: string
  danger?: boolean
  onYes: () => void
}
/** Tarayıcı penceresi (confirm) yerine stüdyonun kendi onay paneli. */
export function useAsk() {
  const [q, setQ] = useState<Ask | null>(null)
  const node = (
    <Drawer open={Boolean(q)} onClose={() => setQ(null)} title={q?.title ?? ''} width={400} footer={
      <>
        <Button onClick={() => setQ(null)}>Vazgeç</Button>
        <Button variant={q?.danger ? 'danger' : 'primary'} onClick={() => { const yes = q?.onYes; setQ(null); yes?.() }}>{q?.action}</Button>
      </>
    }>
      <div className="st-text">{q?.text}</div>
    </Drawer>
  )
  return [setQ, node] as const
}

/* ── orta alana çizim ──────────────────────────────────────────────────── */
/** Ayar panelindeki bileşen, oynatıcısını ortadaki önizleme alanına çizer. */
export const StageContext = createContext<{ stage: HTMLElement | null; foot: HTMLElement | null }>({ stage: null, foot: null })
export function Stage({ to, children }: { to: 'stage' | 'foot'; children: ReactNode }) {
  const el = useContext(StageContext)[to]
  return el ? createPortal(children, el) : null
}

/* ── başlangıç ekranı ──────────────────────────────────────────────────── */
export interface HomeItem {
  id: string
  title: string
  meta: string
  cover: string | null
  ready: boolean
  at: number
  menu?: MenuItem[]
}
export function StudioHome({ id, start, items, error, onRetry, onOpen, listTitle, icon, emptyTitle, emptyText }: { id: string; start: WorkbenchSide; items: HomeItem[] | null; error: string | null; onRetry: () => void; onOpen: (id: string) => void; listTitle: string; icon: LucideIcon; emptyTitle: string; emptyText: string }) {
  const [q, setQ] = useState('')
  const key = q.trim().toLocaleLowerCase('tr')
  const shown = (items ?? []).filter((x) => !key || x.title.toLocaleLowerCase('tr').includes(key))
  return (
    <Workbench
      id={id}
      left={{ size: [400, 340, 560], ...start }}
      center={{
        title: listTitle,
        content: (
          <div className="st-panel flex min-h-0 flex-1 flex-col">
            <div className="st-panel-head flex-wrap py-2">
              <h2 className="st-h2">{listTitle}</h2>
              {items && items.length > 3 ? <SearchInput value={q} onChange={setQ} placeholder="Projelerde ara" className="w-64 max-sm:w-full" /> : null}
            </div>
            <div className="st-scroll min-h-0 flex-1 overflow-y-auto p-4">
              {error && !items ? (
                <ErrorState text={error} onRetry={onRetry} />
              ) : !items ? (
                <div className="grid grid-cols-2 gap-4 xl:grid-cols-3 3xl:grid-cols-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-52" />)}</div>
              ) : !shown.length ? (
                <EmptyState icon={icon} title={key ? 'Eşleşen proje yok' : emptyTitle} text={key ? 'Aramayı değiştirin.' : emptyText} />
              ) : (
                <ul className="grid grid-cols-2 gap-4 xl:grid-cols-3 3xl:grid-cols-4">
                  {shown.map((x) => (
                    <li key={x.id} data-interactive="" className="st-tile relative flex flex-col">
                      <button type="button" onClick={() => onOpen(x.id)} className="block w-full flex-1 text-left">
                        <Thumb src={x.cover} icon={icon} className="aspect-video w-full" />
                        <span className={cn('block p-3', x.menu && 'pr-11')}>
                          <span className="st-h3 line-clamp-2">{x.title}</span>
                          <span className="st-meta mt-1 block">{x.meta}</span>
                          <span className="mt-2 flex flex-wrap items-center gap-2">
                            <Pill tone={x.ready ? 'ok' : 'warn'}>{x.ready ? 'Video hazır' : 'Taslak'}</Pill>
                            <span className="text-[12px] text-[rgb(var(--color-muted))]">{new Date(x.at).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</span>
                          </span>
                        </span>
                      </button>
                      {x.menu ? <OverflowMenu items={x.menu} label={`${x.title}: işlemler`} className="absolute bottom-2 right-2" /> : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ),
      }}
    />
  )
}

/* ── düzenleyici çerçevesi ─────────────────────────────────────────────── */
export interface EditorFrameProps {
  id: string
  backLabel: string
  onBack: () => void
  title: string
  onTitle: (v: string) => void
  save: SaverState
  notice: ReactNode
  onDelete: () => void
  steps: readonly Step[]
  step: string
  onStep: (id: string) => void
  left: WorkbenchSide
  center: { title: string; content: ReactNode }
  /** Seçili adımın ayarları. */
  settings: ReactNode
  /** Son adımda ana düğmenin yerini alır. */
  final?: (el: HTMLElement | null) => void
}
export function EditorFrame(p: EditorFrameProps) {
  const i = p.steps.findIndex((s) => s.id === p.step)
  const last = i === p.steps.length - 1
  const [pane, setPane] = useState<Pane>('right')
  const go = (id: string) => (p.onStep(id), setPane('right'))
  return (
    <div className="flex min-h-0 flex-col gap-3 lg:h-full">
      <StudioActions>
        <DraftStatusText state={p.save} className="text-[13px] max-sm:hidden" />
        <input aria-label="Proje adı" value={p.title} onChange={(e) => p.onTitle(e.target.value)} className="st-input w-[260px] font-semibold max-sm:w-auto max-sm:min-w-0 max-sm:flex-1" />
        <Button icon={ArrowLeft} onClick={p.onBack} className="max-sm:hidden">{p.backLabel}</Button>
        <OverflowMenu label="Proje işlemleri" items={[{ label: p.backLabel, icon: ArrowLeft, onSelect: p.onBack }, { label: 'Projeyi sil', icon: Trash2, danger: true, onSelect: p.onDelete }]} />
      </StudioActions>
      <StepBar steps={p.steps} current={p.step} onStep={go} className="shrink-0" />
      {p.notice}
      <Workbench
        id={p.id}
        className="max-lg:h-auto lg:min-h-0 lg:flex-1"
        pane={pane}
        onPane={setPane}
        left={p.left}
        center={p.center}
        right={{
          title: p.steps[i]?.label ?? 'Ayarlar',
          size: [420, 340, 620],
          content: (
            <div className="flex min-h-full flex-col">
              <div className="flex-1">{p.settings}</div>
              <div className="sticky bottom-0 z-10 flex items-center justify-between gap-2 border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-3">
                <Button icon={ChevronLeft} disabled={i <= 0} onClick={() => go(p.steps[i - 1]!.id)}>Geri</Button>
                {last && p.final ? (
                  <div ref={p.final} className="flex min-w-0" />
                ) : (
                  <Button variant="primary" disabled={last} onClick={() => go(p.steps[i + 1]!.id)}>
                    {p.steps[i + 1]?.label ?? 'Son adım'} <ChevronRight aria-hidden="true" />
                  </Button>
                )}
              </div>
            </div>
          ),
        }}
      />
    </div>
  )
}
