'use client'

/** KURGU V2 — klibi açar: kaynağın tamamı oynar, kullanılacak bölüm başı ve sonu sürüklenerek seçilir. */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { Pause, Play, X } from 'lucide-react'
import { MIN_CLIP_MS, type EditAsset, type VideoClip } from '@/lib/edit/editProject'
import { Button, IconButton } from '../../ui'
import { Range } from './controls'
import { fmt } from './shared'

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
type Grip = 'in' | 'out' | 'body'
/** Sürüklenen tutamaca göre yeni aralık. `fixed`: uzunluk değişmez (sese göre dizili proje). */
export function nextRange(r: { a: number; b: number }, grip: Grip, d: number, length: number, fixed: boolean): { a: number; b: number } {
  if (fixed || grip === 'body') {
    const a = clamp(r.a + d, 0, Math.max(0, length - (r.b - r.a)))
    return { a, b: a + r.b - r.a }
  }
  return grip === 'in' ? { a: clamp(r.a + d, 0, r.b - MIN_CLIP_MS), b: r.b } : { a: r.a, b: clamp(r.b + d, r.a + MIN_CLIP_MS, length) }
}

export function ClipView({ clip, asset, fixed, onApply, onClose }: { clip: VideoClip; asset: EditAsset; fixed: boolean; onApply: (inMs: number, outMs: number) => void; onClose: () => void }) {
  const video = asset.kind === 'video'
  const [r, setR] = useState({ a: clip.inMs, b: clip.outMs })
  const [length, setLength] = useState(Math.max(asset.durationMs ?? 0, clip.outMs))
  const [at, setAt] = useState(clip.inMs)
  const [playing, setPlaying] = useState(false)
  const [broken, setBroken] = useState(false)
  const player = useRef<HTMLVideoElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const range = useRef(r)
  range.current = r
  const back = useRef<HTMLElement | null>(null)
  useEffect(() => {
    back.current = document.activeElement as HTMLElement | null
    return () => back.current?.focus()
  }, [])
  const seek = (ms: number) => {
    setAt(ms)
    if (player.current) player.current.currentTime = ms / 1000
  }
  const move = (grip: Grip, d: number, from = range.current) => {
    const n = nextRange(from, grip, d, length, fixed)
    setR(n)
    seek(grip === 'out' && !fixed ? n.b : n.a)
  }
  const drag = (grip: Grip) => (e: RPointerEvent<HTMLElement>) => {
    e.preventDefault()
    e.stopPropagation()
    player.current?.pause()
    const from = range.current
    const x0 = e.clientX
    const w = bar.current!.offsetWidth
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const on = (ev: PointerEvent) => move(grip, ((ev.clientX - x0) / w) * length, from)
    const off = () => (el.removeEventListener('pointermove', on), el.removeEventListener('pointerup', off), el.removeEventListener('pointercancel', off))
    el.addEventListener('pointermove', on)
    el.addEventListener('pointerup', off)
    el.addEventListener('pointercancel', off)
  }
  const key = (grip: Grip) => (e: KeyboardEvent) => {
    const dir = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (!dir) return
    e.preventDefault()
    move(grip, dir * (e.shiftKey ? 1000 : 100))
  }
  const toggle = () => {
    const v = player.current
    if (!v) return
    if (!v.paused) return v.pause()
    if (v.currentTime * 1000 < r.a || v.currentTime * 1000 >= r.b - 60) v.currentTime = r.a / 1000
    void v.play().catch(() => setBroken(true))
  }
  const pct = (ms: number) => `${(ms / Math.max(1, length)) * 100}%`
  const grip = (g: 'in' | 'out', label: string) => (
    <span role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={Math.round(length)} aria-valuenow={Math.round(g === 'in' ? r.a : r.b)} aria-valuetext={fmt(g === 'in' ? r.a : r.b)} onPointerDown={drag(g)} onKeyDown={key(g)} className={`absolute inset-y-0 z-[1] flex w-4 cursor-ew-resize touch-none items-center justify-center rounded bg-[rgb(var(--color-brand))] ${g === 'in' ? '-translate-x-full' : ''}`} style={{ left: pct(g === 'in' ? r.a : r.b) }}><span className="h-5 w-0.5 rounded-full bg-white" /></span>
  )
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[rgb(9_16_28/0.6)] p-2 sm:p-6" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); else if (e.code === 'Space' && video && !(e.target as HTMLElement).matches('button,input')) (e.preventDefault(), toggle()) }}>
      <div role="dialog" aria-modal="true" aria-label={`Klip: ${asset.name}`} className="flex max-h-full w-[820px] max-w-full flex-col overflow-hidden rounded-xl bg-[rgb(var(--color-card))] text-[rgb(var(--color-text))] shadow-2xl">
        <div className="st-panel-head">
          <h2 className="st-h2 truncate">{asset.name}</h2>
          <IconButton autoFocus icon={X} label="Kapat" onClick={onClose} className="-mr-2" />
        </div>
        <div className="st-scroll flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          <div className="flex min-h-40 items-center justify-center overflow-hidden rounded-lg bg-black">
            {broken ? <p className="p-6 text-[14px] text-white">Video bu tarayıcıda açılamadı.</p> : video ? (
              <video ref={player} src={asset.url} poster={asset.posterUrl ?? undefined} playsInline preload="auto" onClick={toggle} onError={() => setBroken(true)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
                onLoadedMetadata={(e) => { const ms = e.currentTarget.duration * 1000; if (Number.isFinite(ms) && ms > 0) setLength(Math.max(ms, clip.outMs)); e.currentTarget.currentTime = r.a / 1000 }}
                onTimeUpdate={(e) => { const ms = e.currentTarget.currentTime * 1000; setAt(ms); if (!e.currentTarget.paused && ms >= range.current.b) e.currentTarget.pause() }} className="max-h-[52dvh] w-full object-contain" />
              // eslint-disable-next-line @next/next/no-img-element -- yönetim önizlemesi
            ) : <img src={asset.url} alt="" className="max-h-[52dvh] w-full object-contain" />}
          </div>
          {video ? (
            <>
              <div className="px-4">
                <div ref={bar} className="relative h-12 rounded bg-[rgb(var(--color-surface))]" onPointerDown={(e) => seek(clamp(((e.clientX - e.currentTarget.getBoundingClientRect().left) / e.currentTarget.offsetWidth) * length, 0, length))}>
                  <span role="slider" tabIndex={0} aria-label="Seçili bölüm" aria-valuemin={0} aria-valuemax={Math.round(length)} aria-valuenow={Math.round(r.a)} aria-valuetext={`${fmt(r.a)} – ${fmt(r.b)}`} onPointerDown={drag('body')} onKeyDown={key('body')} className="absolute inset-y-0 cursor-grab touch-none border-y-2 border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand)/0.18)]" style={{ left: pct(r.a), width: pct(r.b - r.a) }} />
                  {fixed ? null : <>{grip('in', 'Başlangıç')}{grip('out', 'Bitiş')}</>}
                  <span aria-hidden="true" className="pointer-events-none absolute -inset-y-1 z-[2] w-0.5 bg-[rgb(var(--color-text))]" style={{ left: pct(clamp(at, 0, length)) }} />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[13px] tabular-nums">
                <Button size="sm" icon={playing ? Pause : Play} onClick={toggle} disabled={broken}>{playing ? 'Duraklat' : 'Seçili bölümü oynat'}</Button>
                <span>{fmt(r.a)} – {fmt(r.b)}</span><span className="text-[rgb(var(--color-muted))]">kaynak {fmt(length)}</span>
              </div>
              {fixed ? <p className="st-meta">Bu yerin süresi sese göre sabit. Kutuyu sürükleyip videonun hangi bölümünün görüneceğini seçin.</p> : null}
            </>
          ) : fixed ? <p className="st-meta">Bu yerin süresi sese göre sabit.</p> : <Range label="Ekranda kalma süresi" value={r.b - r.a} min={MIN_CLIP_MS} max={60_000} step={100} k={0.001} digits={1} unit="sn" onChange={(v) => setR({ a: 0, b: Math.round(v) })} />}
        </div>
        <div className="flex justify-end gap-2 border-t border-[rgb(var(--border-subtle))] p-3">
          <Button variant="ghost" onClick={onClose}>Vazgeç</Button>
          <Button variant="primary" onClick={() => (onApply(Math.round(r.a), Math.round(r.b)), onClose())}>Uygula</Button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
