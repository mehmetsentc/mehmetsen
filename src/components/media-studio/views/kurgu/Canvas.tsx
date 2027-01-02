'use client'

/**
 * KURGU V2 — tuval ve oynatma denetimleri. Saat, video konumu ve seslendirme önizlemesi KurguEditor › Player'dadır;
 * bu dosya hesaplanmış kareyi çizer. Tuval kendi hücresinde kayar, komşu bölümlerin üstüne taşmaz.
 */
import { useRef, type CSSProperties, type PointerEvent as RPointerEvent, type RefObject, type SyntheticEvent, type ReactNode } from 'react'
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Film, Frame, Minus, Pause, Play, Plus, Rewind, FastForward, Type, Volume2, VolumeX, Maximize } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { AudioKind, EditAsset, TextItem, VideoClip } from '@/lib/edit/editProject'
import type { TransitionLook } from '@/lib/edit/transitionLook'
import { sticker as stickerOf } from '@/lib/edit/stickers'
import { textPreset } from '@/lib/edit/textPresets'
import { EFFECT_KEYFRAMES, EffectOverlay, effectCss } from '@/components/admin/video/EffectPanel'
import { StickerCanvas } from '@/components/admin/video/StickerPanel'
import { PresetTextCanvas } from '@/components/admin/video/TextPresetPanel'
import { Button, IconButton, Popover } from '../../ui'
import { fmt, textLook, type Sel } from './shared'

export interface CanvasOptions {
  /** 1 = hücreye sığar */
  zoom: number
  guides: boolean
  /** yalnız önizleme sesi (0..1); videoya işlenmez */
  volume: number
  /** yalnız önizleme: tek ses katmanı dinlenir, videoya işlenmez */
  solo?: AudioKind | null
  onSelect: (s: Sel) => void
  onMoveClip: (id: string, posX: number, posY: number) => void
  onSizeText: (id: string, size: number) => void
  onAddMedia: () => void
  onAddText: () => void
  /** MERCEK: boş görüntü yerinde ne beklendiğini gösteren kart */
  slotCard?: (clip: VideoClip) => ReactNode
}

/** Platform düğmeleri ve kesilme payı: dikeyde üst/alt, diğerlerinde yayın güvenli alanı. */
const safeInset = (ratio: number): CSSProperties => (ratio < 0.7 ? { top: '14%', bottom: '20%', left: '6%', right: '6%' } : { top: '7%', bottom: '7%', left: '6%', right: '6%' })

export function CanvasStage(p: {
  o: CanvasOptions
  boxRef: RefObject<HTMLDivElement | null>
  vidRef: RefObject<HTMLVideoElement | null>
  w: number
  h: number
  clip: VideoClip | null
  asset: EditAsset | null
  mediaStyle: CSSProperties
  /** sürmekte olan geçiş: önceki klibin son görüntüsü ve iki görüntünün o anki hâli */
  passing?: { look: TransitionLook; url: string; fit: VideoClip['fit']; style: CSSProperties } | null
  fitCls: string
  texts: TextItem[]
  sel: Sel
  fontsReady: boolean
  onMeta: (e: SyntheticEvent<HTMLVideoElement>) => void
  onMoveText: (id: string, x: number, y: number) => void
}) {
  const { o, clip, asset, sel } = p
  const frame = useRef<HTMLDivElement>(null)
  const w = p.w * o.zoom
  const h = p.h * o.zoom
  const short = Math.min(w, h)
  const track = (e: RPointerEvent, onMove: (ev: PointerEvent) => void) => {
    const x0 = e.clientX
    const y0 = e.clientY
    let on = false
    const move = (ev: PointerEvent) => {
      if (!on && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return
      on = true
      onMove(ev)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }
  const dragText = (e: RPointerEvent, x: TextItem) => {
    e.stopPropagation()
    o.onSelect({ kind: 'text', id: x.id })
    const r = frame.current!.getBoundingClientRect()
    const dx = e.clientX - (r.left + x.x * r.width)
    const dy = e.clientY - (r.top + x.y * r.height)
    const part = (v: number) => {
      const c = Math.min(1, Math.max(0, v))
      return Math.round((Math.abs(c - 0.5) < 0.012 ? 0.5 : c) * 1000) / 1000
    }
    track(e, (ev) => p.onMoveText(x.id, part((ev.clientX - dx - r.left) / r.width), part((ev.clientY - dy - r.top) / r.height)))
  }
  const sizeText = (e: RPointerEvent, x: TextItem) => {
    e.stopPropagation()
    const r = frame.current!.getBoundingClientRect()
    const cx = r.left + x.x * r.width
    const cy = r.top + x.y * r.height
    const d0 = Math.max(8, Math.hypot(e.clientX - cx, e.clientY - cy))
    track(e, (ev) => o.onSizeText(x.id, Math.round(Math.min(200, Math.max(20, (x.size * Math.hypot(ev.clientX - cx, ev.clientY - cy)) / d0)))))
  }
  const dragClip = (e: RPointerEvent) => {
    if (!clip) return
    e.stopPropagation()
    const was = sel?.kind === 'clip' && sel.id === clip.id
    if (!was) return o.onSelect({ kind: 'clip', id: clip.id })
    const x0 = e.clientX
    const y0 = e.clientY
    const part = (v: number) => {
      const c = Math.min(1, Math.max(-1, v))
      return Math.round((Math.abs(c) < 0.02 ? 0 : c) * 1000) / 1000
    }
    track(e, (ev) => o.onMoveClip(clip.id, part(clip.posX + ((ev.clientX - x0) / w) * 2), part(clip.posY + ((ev.clientY - y0) / h) * 2)))
  }
  return (
    <div ref={p.boxRef} data-kurgu="tuval" className="relative min-h-0 flex-1 overflow-hidden bg-[rgb(var(--bg-muted))] dark:bg-[rgb(var(--st-navy))]">
      <div className="st-scroll absolute inset-0 overflow-auto" onPointerDown={(e) => e.target === e.currentTarget && o.onSelect(null)}>
        <div className="flex min-h-full w-fit min-w-full items-center justify-center p-4" onPointerDown={(e) => e.target === e.currentTarget && o.onSelect(null)}>
          <div ref={frame} data-kurgu="kare" className="relative shrink-0 overflow-hidden bg-black shadow-[0_0_0_1px_rgb(var(--border-strong))]" style={{ width: w, height: h }}>
            <style>{EFFECT_KEYFRAMES}</style>
            <div key={clip?.effect ? `${clip.id}:${clip.effect}` : 'fx-yok'} onPointerDown={dragClip} className={cn('absolute inset-0 overflow-hidden', sel?.kind === 'clip' && sel.id === clip?.id && 'cursor-move touch-none')} style={{ ...effectCss(clip?.effect), ...p.passing?.look.in }}>
              {clip && asset && clip.fit === 'blur' && (asset.kind === 'image' || asset.posterUrl) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={asset.kind === 'video' ? asset.posterUrl! : asset.url} alt="" aria-hidden draggable={false} className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-xl" />
              ) : null}
              {clip && asset?.source === 'slot' ? null : clip && asset ? (
                asset.kind === 'video' ? (
                  <video key={asset.url} ref={p.vidRef} src={asset.url} playsInline preload="auto" onLoadedMetadata={p.onMeta} className={cn('absolute inset-0 h-full w-full', p.fitCls)} style={p.mediaStyle} />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={asset.url} alt="" draggable={false} className={cn('absolute inset-0 h-full w-full', p.fitCls)} style={p.mediaStyle} />
                )
              ) : null}
            </div>
            {clip && asset?.source === 'slot' ? o.slotCard?.(clip) : <EffectOverlay id={clip?.effect} />}
            {p.passing ? (
              <div aria-hidden="true" data-kurgu="gecis" className="pointer-events-none absolute inset-0">
                <div className="absolute inset-0 overflow-hidden bg-black" style={p.passing.look.out}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.passing.fit === 'blur' ? <img src={p.passing.url} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-xl" /> : null}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.passing.url} alt="" className={cn('absolute inset-0 h-full w-full', p.passing.fit === 'cover' ? 'object-cover' : 'object-contain')} style={p.passing.style} />
                </div>
                {p.passing.look.flash ? <div className="absolute inset-0" style={{ background: p.passing.look.flash.color, opacity: p.passing.look.flash.opacity }} /> : null}
              </div>
            ) : null}
            {!clip && !p.texts.length ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-white/75">
                <Film className="h-7 w-7" aria-hidden="true" />
                <p className="text-[13px] font-semibold text-white">Tuval boş</p>
                <Button size="sm" icon={Plus} onClick={o.onAddMedia}>Medya ekle</Button>
                <button type="button" onClick={o.onAddText} className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-[13px] font-semibold text-white hover:bg-white/10">
                  <Type className="h-4 w-4" aria-hidden="true" /> Metin ekle
                </button>
              </div>
            ) : null}
            {p.texts.map((x) => {
              const on = sel?.id === x.id
              const pr = textPreset(x.preset)
              const size = (x.size * short) / 1080
              const plain = !(x.sticker && stickerOf(x.sticker)) && !pr
              return (
                <div
                  key={x.id}
                  data-kurgu-yazi={x.id}
                  onPointerDown={(e) => dragText(e, x)}
                  className={cn('absolute -translate-x-1/2 -translate-y-1/2 cursor-move touch-none select-none', plain && 'w-max max-w-[90%]', on && 'outline outline-2 outline-offset-2 outline-[rgb(var(--color-brand))]')}
                  style={{ left: `${x.x * 100}%`, top: `${x.y * 100}%` }}
                >
                  {x.sticker && stickerOf(x.sticker) ? (
                    <StickerCanvas id={x.sticker} size={size} fontsReady={p.fontsReady} className="pointer-events-none block" />
                  ) : pr ? (
                    <PresetTextCanvas spec={pr.spec} text={x.text} size={size} maxW={w * 0.84} color={x.color} fontsReady={p.fontsReady} className="pointer-events-none block" />
                  ) : (
                    <div className="whitespace-pre-wrap text-center leading-tight" style={{ fontSize: size, ...textLook(x) }}>
                      {x.text}
                    </div>
                  )}
                  {on ? <span aria-hidden="true" title="Boyutlandır" onPointerDown={(e) => sizeText(e, x)} className="absolute -bottom-2.5 -right-2.5 h-4 w-4 cursor-nwse-resize touch-none rounded-full border-2 border-white bg-[rgb(var(--color-brand))]" /> : null}
                </div>
              )
            })}
            {o.guides ? (
              <div aria-hidden="true" data-kurgu="kilavuz" className="pointer-events-none absolute inset-0">
                <span className="absolute border border-dashed border-white/90 shadow-[0_0_0_1px_rgb(0_0_0/0.35)]" style={safeInset(w / h)} />
                <span className="absolute inset-y-0 left-1/2 w-px bg-white/35" />
                <span className="absolute inset-x-0 top-1/2 h-px bg-white/35" />
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}

const FRAME = 1000 / 30
const ZOOMS = [1, 1.25, 1.5, 2, 3, 4]

export function Transport({ t, total, playing, disabled, onToggle, onSeek, o, onFull, onZoom, onGuides, onVolume }: { /** Telefon: önizlemeyi tam ekran açar */ onFull?: () => void; t: number; total: number; playing: boolean; disabled: boolean; onToggle: () => void; onSeek: (ms: number) => void; o: CanvasOptions; onZoom: (z: number) => void; onGuides: () => void; onVolume: (v: number) => void }) {
  const step = (d: number) => {
    const dir = d > 0 ? ZOOMS.find((z) => z > o.zoom + 0.01) : [...ZOOMS].reverse().find((z) => z < o.zoom - 0.01)
    if (dir) onZoom(dir)
  }
  return (
    <div data-kurgu="oynatma" className="flex h-12 shrink-0 items-center justify-between gap-1 border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 [container-type:inline-size] sm:px-3">
      <p className="min-w-0 truncate whitespace-nowrap text-[13px] tabular-nums text-[rgb(var(--color-muted))]">
        <span className="font-semibold text-[rgb(var(--color-text))]">{fmt(t)}</span>
        <span className="lg:hidden [@container(min-width:640px)]:inline"> / {fmt(total)}</span>
      </p>
      <div className="flex items-center gap-0.5">
        <IconButton icon={ChevronFirst} label="Başa git" disabled={disabled} onClick={() => onSeek(0)} className="hidden [@container(min-width:680px)]:inline-flex" />
        <IconButton icon={Rewind} label="1 saniye geri" disabled={disabled} onClick={() => onSeek(t - 1000)} />
        <IconButton icon={ChevronLeft} label="Bir kare geri" disabled={disabled} onClick={() => onSeek(t - FRAME)} className="max-sm:hidden max-lg:[@container(max-width:420px)]:hidden" />
        <button type="button" onClick={onToggle} disabled={disabled} aria-label={playing ? 'Duraklat' : 'Oynat'} title={`${playing ? 'Duraklat' : 'Oynat'} (Boşluk)`} className="mx-1 flex h-10 w-10 shrink-0 max-lg:mx-0 max-lg:h-11 max-lg:w-11 items-center justify-center rounded-full bg-[rgb(var(--color-text))] text-[rgb(var(--color-card))] disabled:opacity-40">
          {playing ? <Pause className="h-[18px] w-[18px]" /> : <Play className="ml-0.5 h-[18px] w-[18px]" />}
        </button>
        <IconButton icon={ChevronRight} label="Bir kare ileri" disabled={disabled} onClick={() => onSeek(t + FRAME)} className="max-sm:hidden max-lg:[@container(max-width:420px)]:hidden" />
        <IconButton icon={FastForward} label="1 saniye ileri" disabled={disabled} onClick={() => onSeek(t + 1000)} />
        <IconButton icon={ChevronLast} label="Sona git" disabled={disabled} onClick={() => onSeek(total)} className="hidden [@container(min-width:680px)]:inline-flex" />
      </div>
      <div className="flex min-w-0 items-center justify-end gap-0.5">
        <Popover
          label="Önizleme sesi"
          trigger={({ open, toggle, ref }) => (
            <button ref={ref} type="button" aria-label="Önizleme sesi" title="Önizleme sesi" aria-expanded={open} onClick={toggle} className="st-icon-btn">
              {o.volume ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
            </button>
          )}
        >
          {() => (
            <div className="w-56 p-2">
              <label className="flex items-center justify-between text-[13px] font-semibold text-[rgb(var(--color-text))]" htmlFor="kurgu-ses">
                Önizleme sesi <span className="tabular-nums">%{Math.round(o.volume * 100)}</span>
              </label>
              <input id="kurgu-ses" type="range" min={0} max={1} step={0.05} value={o.volume} onChange={(e) => onVolume(Number(e.target.value))} className="st-range mt-2" />
              <p className="st-meta mt-2">Yalnız bu pencerede; videonun sesini değiştirmez.</p>
            </div>
          )}
        </Popover>
        <IconButton icon={Frame} label="Güvenli alan kılavuzu" aria-pressed={o.guides} onClick={onGuides} className="max-sm:hidden max-lg:[@container(max-width:420px)]:hidden" />
        {onFull ? <IconButton icon={Maximize} label="Tam ekran önizleme" disabled={disabled} onClick={onFull} className="lg:hidden" /> : null}
        <span aria-hidden="true" className="mx-1 hidden h-5 w-px bg-[rgb(var(--color-border))] [@container(min-width:500px)]:block" />
        <IconButton icon={Minus} label="Tuvali uzaklaştır" disabled={o.zoom <= 1} onClick={() => step(-1)} className="hidden [@container(min-width:500px)]:inline-flex" />
        <button type="button" onClick={() => onZoom(1)} title="Tuvali sığdır" className="hidden h-8 min-w-12 whitespace-nowrap rounded-md px-1 text-[13px] font-semibold tabular-nums text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--color-surface))] hover:text-[rgb(var(--color-text))] [@container(min-width:500px)]:block">
          {o.zoom === 1 ? 'Sığdır' : `%${Math.round(o.zoom * 100)}`}
        </button>
        <IconButton icon={Plus} label="Tuvali yakınlaştır" disabled={o.zoom >= 4} onClick={() => step(1)} className="hidden [@container(min-width:500px)]:inline-flex" />
      </div>
    </div>
  )
}
