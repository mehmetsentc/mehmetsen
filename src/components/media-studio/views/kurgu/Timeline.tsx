'use client'

/**
 * KURGU V2 — çok katmanlı zaman çizelgesi. Katman adları solda, cetvel üstte sabit kalır.
 * Görüntü katmanı sıralıdır (motor klipleri arka arkaya dizer); yazı, altyazı, çıkartma ve sesler serbest yerleşir.
 * Bir sürükleme tek geri alma adımıdır.
 */
import { memo, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { ArrowLeftToLine, ArrowRightToLine, Captions, Copy, Crop, Film, Magnet, Mic, Minus, Music, Plus, Scissors, SlidersHorizontal, Smile, Sparkles, Trash2, Type, VolumeX, Zap, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { CLOSING_MS, MIN_CLIP_MS, MUSIC_LABEL, SFX_LABEL, SFX_MS, TRANSITION_LABEL, clipMs, type AudioItem, type EditAsset, type TextItem } from '@/lib/edit/editProject'
import { videoEffect } from '@/lib/edit/videoEffects'
import { rollEdge } from '@/lib/edit/slots'
import { slotShort } from './MercekStudio'
import { IconButton } from '../../ui'
import { isCaption } from './captions'
import { fmt, type Draft, type Sel, type TL } from './shared'

const MIN_ITEM = 300
const SNAP_PX = 8
type Item = { id: string; start: number; end: number }

/** Üst üste binen öğeler aynı satırda çakışmasın diye alt satırlara dağıtılır. */
export function lanes<T extends Item>(items: T[]): Array<{ item: T; lane: number }> {
  const ends: number[] = []
  return [...items]
    .sort((a, b) => a.start - b.start)
    .map((item) => {
      let lane = ends.findIndex((e) => e <= item.start)
      if (lane < 0) lane = ends.length
      ends[lane] = item.end
      return { item, lane }
    })
}

export interface TimelineProps {
  d: Draft
  assets: Map<string, EditAsset>
  tl: TL
  /** seslendirme kliplerden uzunsa son karenin bekleyeceği süre */
  hold: number
  t: number
  playing: boolean
  zoom: number
  setZoom: (z: number) => void
  snap: boolean
  setSnap: (v: boolean) => void
  sel: Sel
  setSel: (s: Sel) => void
  onSeek: (ms: number) => void
  change: (fn: (x: Draft) => Draft) => void
  live: (d: Draft) => void
  pushHistory: (d: Draft) => void
  onSplit: () => void
  onTrim: (side: 'left' | 'right') => void
  onDuplicate: () => void
  onDelete: () => void
  onCrop: () => void
  canCrop: boolean
  onTransition: (clipId: string) => void
  onDropAsset: (assetId: string, at: number) => void
  onAddMedia: () => void
  onInspect: () => void
  /** MERCEK: görüntüler senaryonun yerlerinde durur; kenar komşuyla paylaşılır, sürükleme yer değiştirir */
  slots?: { empty: number; current: string | null; grave: string | null; onNext: () => void; onFill: (key: string, assetId: string) => void; onFiles: (key: string, files: File[]) => void; onSwap: (a: string, b: string) => void } | null
}

/** Seslendirmenin dalga biçimi (ortadan iki yana). */
const Wave = memo(function Wave({ peaks }: { peaks: string }) {
  const v = [...peaks].map((c) => parseInt(c, 36) / 35)
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${v.length} 2`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full opacity-60">
      <path fill="currentColor" d={`M0 1${v.map((y, x) => `L${x} ${(1 - y * 0.9).toFixed(2)}`).join('')}${v.map((_, i) => v.length - 1 - i).map((x) => `L${x} ${(1 + v[x]! * 0.9).toFixed(2)}`).join('')}Z`} />
    </svg>
  )
})

export function Timeline(p: TimelineProps) {
  const { d, tl, zoom, assets, sel } = p
  const scroller = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<{ id: string; dx: number; to: number } | null>(null)
  const [dropAt, setDropAt] = useState<number | null>(null)
  /** üzerine bırakılacak görüntü yeri */
  const [over, setOver] = useState<string | null>(null)
  const [guide, setGuide] = useState<number | null>(null)
  const px = (ms: number) => (ms / 1000) * zoom
  const head = () => headRef.current?.offsetWidth ?? 0
  const end = tl.total + p.hold + (d.closing && d.clips.length ? CLOSING_MS : 0)
  const span = Math.max(end, 10_000) + 4000
  const width = px(span)

  const msAt = (clientX: number) => {
    const el = scroller.current
    return el ? ((clientX - el.getBoundingClientRect().left + el.scrollLeft - head()) / zoom) * 1000 : 0
  }
  const follow = (onMove: (ev: PointerEvent) => void, onUp?: (done: boolean) => void) => {
    const move = (ev: PointerEvent) => onMove(ev)
    const stop = (done: boolean) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      setGuide(null)
      onUp?.(done)
    }
    const up = () => stop(true)
    const cancel = () => stop(false)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
  }
  const scrub = (e: RPointerEvent) => {
    if (e.button) return
    const at = msAt(e.clientX)
    // parmakla kaydırma seçim bozmaz: yalnız dokunup bırakınca
    if (e.pointerType !== 'mouse') return follow(() => undefined, (ok) => ok && (p.setSel(null), p.onSeek(at)))
    p.setSel(null)
    p.onSeek(at)
    follow((ev) => p.onSeek(msAt(ev.clientX)))
  }
  const scrubRuler = (e: RPointerEvent) => {
    e.stopPropagation()
    e.preventDefault()
    p.onSeek(msAt(e.clientX))
    follow((ev) => p.onSeek(msAt(ev.clientX)))
  }

  /** Öğe kenarlarını klip sınırlarına, diğer öğelere ve oynatma çizgisine yapıştırır. */
  const marks = (skip: string) => [0, tl.total, Math.round(p.t), ...tl.starts, ...d.texts.filter((x) => x.id !== skip).flatMap((x) => [x.startMs, x.endMs]), ...d.audio.filter((x) => x.id !== skip).flatMap((x) => (x.endMs === null ? [x.startMs] : [x.startMs, x.endMs]))]
  const snapDelta = (edges: number[], skip: string): number => {
    if (!p.snap) return 0
    let best = Infinity
    let at: number | null = null
    for (const m of marks(skip)) for (const e of edges) if (Math.abs(m - e) < Math.abs(best)) ((best = m - e), (at = m))
    if (px(Math.abs(best)) > SNAP_PX) {
      setGuide(null)
      return 0
    }
    setGuide(at)
    return best
  }
  /** Sürükleme: ilk gerçek harekette geçmişe bir adım yazılır, sonrası canlı güncellenir. */
  const gesture = (e: RPointerEvent, apply: (dMs: number) => (x: Draft) => Draft) => {
    if (e.button) return
    e.stopPropagation()
    const x0 = e.clientX
    const base = d
    let on = false
    follow((ev) => {
      if (!on && Math.abs(ev.clientX - x0) < 3) return
      if (!on) p.pushHistory(base)
      on = true
      p.live(apply(((ev.clientX - x0) / zoom) * 1000)(base))
    })
  }
  const moveText = (x: TextItem) => (dMs: number) => {
    const raw = Math.max(0, x.startMs + dMs)
    const s = Math.max(0, Math.round(raw + snapDelta([raw, raw + x.endMs - x.startMs], x.id)))
    return (dr: Draft): Draft => ({ ...dr, texts: dr.texts.map((c) => (c.id === x.id ? { ...c, startMs: s, endMs: s + (x.endMs - x.startMs) } : c)) })
  }
  const edgeText = (x: TextItem, side: 'l' | 'r') => (dMs: number) => {
    const raw = (side === 'l' ? x.startMs : x.endMs) + dMs
    const v = Math.round(raw + snapDelta([raw], x.id))
    return (dr: Draft): Draft => ({ ...dr, texts: dr.texts.map((c) => (c.id !== x.id ? c : side === 'l' ? { ...c, startMs: Math.max(0, Math.min(x.endMs - MIN_ITEM, v)) } : { ...c, endMs: Math.max(x.startMs + MIN_ITEM, v) })) })
  }
  const moveAudio = (x: AudioItem, len: number) => (dMs: number) => {
    const raw = Math.max(0, x.startMs + dMs)
    const s = Math.max(0, Math.round(raw + snapDelta(x.endMs === null && x.kind === 'music' ? [raw] : [raw, raw + len], x.id)))
    return (dr: Draft): Draft => ({ ...dr, audio: dr.audio.map((c) => (c.id === x.id ? { ...c, startMs: s, endMs: x.endMs === null ? null : s + (x.endMs - x.startMs) } : c)) })
  }
  const edgeAudio = (x: AudioItem, stop: number) => (dMs: number) => {
    const raw = stop + dMs
    const v = Math.round(raw + snapDelta([raw], x.id))
    return (dr: Draft): Draft => ({ ...dr, audio: dr.audio.map((c) => (c.id === x.id ? { ...c, endMs: Math.max(x.startMs + MIN_ITEM, v) } : c)) })
  }
  const edgeClip = (i: number, side: 'l' | 'r') => (dMs: number) => {
    const c = d.clips[i]!
    if (p.slots) return (dr: Draft): Draft => ({ ...dr, clips: rollEdge(dr.clips, i, side, dMs, [...assets.values()]) })
    const a = assets.get(c.assetId)
    const max = a?.kind === 'video' ? (a.durationMs ?? c.outMs + 60_000) : 60_000
    return (dr: Draft): Draft => ({
      ...dr,
      clips: dr.clips.map((k) =>
        k.id !== c.id
          ? k
          : side === 'l'
            ? a?.kind === 'image'
              ? { ...k, inMs: 0, outMs: Math.round(Math.min(max, Math.max(MIN_CLIP_MS, c.outMs - dMs * c.speed))) }
              : { ...k, inMs: Math.round(Math.max(0, Math.min(c.outMs - MIN_CLIP_MS, c.inMs + dMs * c.speed))) }
            : { ...k, outMs: Math.round(Math.min(max, Math.max(c.inMs + MIN_CLIP_MS, c.outMs + dMs * c.speed))) },
      ),
    })
  }
  /** Klibin bırakılacağı sıra: orta noktası geçilen klipten sonrası. */
  const slotAt = (ms: number) => {
    let i = 0
    while (i < d.clips.length && ms > (tl.starts[i]! + tl.ends[i]!) / 2) i++
    return i
  }
  const keyAt = (ms: number) => d.clips.find((_, i) => ms >= tl.starts[i]! && ms < tl.ends[i]!)?.slot?.key ?? null
  const moveClip = (e: RPointerEvent, i: number) => {
    if (e.button) return
    e.stopPropagation()
    const c = d.clips[i]!
    const was = sel?.id === c.id
    p.setSel({ kind: 'clip', id: c.id })
    // dokunmatikte önce seçilir, seçili klip sürüklenir; böylece çizelge parmakla kaydırılabilir
    if (e.pointerType !== 'mouse' && !was) return
    const x0 = e.clientX
    if (p.slots) {
      if (p.t < tl.starts[i]! || p.t >= tl.ends[i]!) p.onSeek(tl.starts[i]! + 1)
      const from = c.slot?.key
      if (!from) return
      let target: string | null = null
      return follow(
        (ev) => {
          if (!target && Math.abs(ev.clientX - x0) < 5) return
          target = keyAt(msAt(ev.clientX)) ?? target ?? from
          setOver(target === from ? null : target)
        },
        (done) => (setOver(null), done && target && target !== from && p.slots!.onSwap(from, target)),
      )
    }
    let to: number | null = null
    follow(
      (ev) => {
        if (to === null && Math.abs(ev.clientX - x0) < 5) return
        to = slotAt(msAt(ev.clientX))
        setDrag({ id: c.id, dx: ev.clientX - x0, to })
      },
      (done) => {
        setDrag(null)
        if (!done || to === null) return
        const at = to > i ? to - 1 : to
        if (at !== i)
          p.change((x) => {
            const arr = [...x.clips]
            const [m] = arr.splice(i, 1)
            arr.splice(at, 0, m!)
            return { ...x, clips: arr }
          })
      },
    )
  }
  const pickItem = (e: RPointerEvent, s: NonNullable<Sel>, run: (e: RPointerEvent) => void) => {
    const was = sel?.id === s.id
    p.setSel(s)
    e.stopPropagation()
    if (e.pointerType === 'mouse' || was) run(e)
  }
  const onKeySel = (s: NonNullable<Sel>, start: number) => (e: KeyboardEvent) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    p.setSel(s)
    p.onSeek(start)
  }

  // oynarken çizgi görünür kalır
  const x = px(p.t)
  useEffect(() => {
    const el = scroller.current
    if (!el || !p.playing) return
    const view = el.clientWidth - head()
    if (x < el.scrollLeft || x > el.scrollLeft + view - 40) el.scrollLeft = Math.max(0, x - 60)
  }, [x, p.playing])
  const fitZoom = () => {
    const el = scroller.current
    if (el) p.setZoom(Math.min(400, Math.max(4, ((el.clientWidth - head() - 32) / Math.max(end, 2000)) * 1000)))
    if (el) el.scrollLeft = 0
  }

  const step = [0.5, 1, 2, 5, 10, 15, 30, 60].find((s) => s * zoom >= 64) ?? 60
  const ticks = Array.from({ length: Math.floor(span / 1000 / step) + 1 }, (_, i) => i * step)

  const textRow = (list: TextItem[]) => lanes(list.map((v) => ({ id: v.id, start: v.startMs, end: v.endMs, v })))
  const audioEnd = (a: AudioItem) => a.endMs ?? (a.sfx ? a.startMs + SFX_MS[a.sfx] : a.kind === 'voice' && assets.get(a.assetId ?? '')?.durationMs ? a.startMs + assets.get(a.assetId!)!.durationMs! : Math.max(tl.total, a.startMs + 1000))
  const audioRow = (list: AudioItem[]) => lanes(list.map((v) => ({ id: v.id, start: v.startMs, end: audioEnd(v), v })))

  const layers = useMemo(
    () => ({ stickers: textRow(d.texts.filter((v) => v.sticker)), titles: textRow(d.texts.filter((v) => !v.sticker && !isCaption(v))), captions: textRow(d.texts.filter(isCaption)), voices: audioRow(d.audio.filter((v) => v.kind === 'voice')), music: audioRow(d.audio.filter((v) => v.kind === 'music')), sfx: audioRow(d.audio.filter((v) => v.kind === 'sfx')) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [d.texts, d.audio, assets, tl.total],
  )

  const textLayer = (key: string, label: string, icon: LucideIcon, rows: ReturnType<typeof textRow>, tone: string) => (
    <Row key={key} label={label} icon={icon} h={Math.max(1, ...rows.map((r) => r.lane + 1)) * 34 + 4}>
      {rows.map(({ item, lane }) => (
        <Block
          key={item.id}
          tone={tone}
          left={px(item.start)}
          w={px(item.end - item.start)}
          top={lane * 34 + 4}
          on={sel?.id === item.id}
          label={`${label}: ${item.v.text}, ${fmt(item.start)} – ${fmt(item.end)}`}
          onKey={onKeySel({ kind: 'text', id: item.id }, item.start)}
          onMove={(e) => pickItem(e, { kind: 'text', id: item.id }, (ev) => gesture(ev, moveText(item.v)))}
          onLeft={(e) => pickItem(e, { kind: 'text', id: item.id }, (ev) => gesture(ev, edgeText(item.v, 'l')))}
          onRight={(e) => pickItem(e, { kind: 'text', id: item.id }, (ev) => gesture(ev, edgeText(item.v, 'r')))}
        >
          <span className="truncate">{item.v.text}</span>
        </Block>
      ))}
    </Row>
  )
  const audioLayer = (key: string, label: string, icon: LucideIcon, rows: ReturnType<typeof audioRow>, note?: string) => (
    <Row key={key} label={label} icon={icon} h={Math.max(1, ...rows.map((r) => r.lane + 1)) * 34 + 4}>
      {note && !rows.length ? <span className="sticky left-36 inline-flex h-full items-center pl-3 text-[13px] text-[rgb(var(--color-muted))]">{note}</span> : null}
      {rows.map(({ item, lane }) => {
        const a = item.v
        const name = a.sfx ? SFX_LABEL[a.sfx] : a.kind === 'music' ? (a.music ? MUSIC_LABEL[a.music] : 'Müzik dosyası') : a.text || 'Seslendirme'
        return (
          <Block
            key={item.id}
            tone="bg-[rgb(90_103_125)] text-white"
            left={px(item.start)}
            w={px(item.end - item.start)}
            top={lane * 34 + 4}
            on={sel?.id === item.id}
            label={`${label}: ${name}, ${fmt(item.start)} – ${fmt(item.end)}`}
            onKey={onKeySel({ kind: 'audio', id: item.id }, item.start)}
            onMove={(e) => pickItem(e, { kind: 'audio', id: item.id }, (ev) => gesture(ev, moveAudio(a, item.end - item.start)))}
            onRight={a.kind === 'music' ? (e) => pickItem(e, { kind: 'audio', id: item.id }, (ev) => gesture(ev, edgeAudio(a, item.end))) : undefined}
          >
            {assets.get(a.assetId ?? '')?.peaks ? <Wave peaks={assets.get(a.assetId!)!.peaks!} /> : null}
            {a.volume === 0 ? <VolumeX className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : null}
            <span className="relative truncate">{name}</span>
            <span className="relative shrink-0 tabular-nums opacity-80">%{Math.round(a.volume * 100)}</span>
          </Block>
        )
      })}
    </Row>
  )

  const none = !d.clips.length
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[rgb(var(--color-card))]">
      <div className="flex h-11 shrink-0 items-center border-b border-[rgb(var(--border-subtle))]">
        <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto px-2 scrollbar-hide" role="toolbar" aria-label="Klip işlemleri">
          <IconButton icon={Scissors} label="Böl (S)" disabled={none} onClick={p.onSplit} />
          <IconButton icon={ArrowLeftToLine} label="Çizginin solunu kırp" disabled={none} onClick={() => p.onTrim('left')} />
          <IconButton icon={ArrowRightToLine} label="Çizginin sağını kırp" disabled={none} onClick={() => p.onTrim('right')} />
          <IconButton icon={Crop} label="Çerçeveyi kırp" disabled={!p.canCrop} onClick={p.onCrop} className="max-sm:hidden" />
          <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-[rgb(var(--color-border))] max-sm:hidden" />
          <IconButton icon={Copy} label="Çoğalt" disabled={!sel || sel.kind === 'audio'} onClick={p.onDuplicate} />
          <IconButton icon={Trash2} label="Sil (Delete)" disabled={!sel} onClick={p.onDelete} />
        </div>
        <div className="flex shrink-0 items-center gap-0.5 pr-2">
          {p.slots?.empty ? (
            <>
              <span className="mr-1 whitespace-nowrap text-[13px] text-[rgb(var(--st-warn))] max-sm:hidden">{p.slots.empty} görüntü eksik</span>
              <button type="button" onClick={p.slots.onNext} className="st-btn st-btn-secondary st-btn-sm mr-1">Sıradaki eksik</button>
            </>
          ) : null}
          <IconButton icon={Magnet} label="Kenarlara yapıştır" aria-pressed={p.snap} onClick={() => p.setSnap(!p.snap)} className="max-sm:hidden" />
          <span aria-hidden="true" className="mx-1 h-5 w-px bg-[rgb(var(--color-border))] max-sm:hidden" />
          <IconButton icon={Minus} label="Çizelgeyi uzaklaştır" onClick={() => p.setZoom(Math.max(4, zoom / 1.4))} />
          <input type="range" aria-label="Çizelge yakınlaştırması" min={0} max={100} value={Math.round((Math.log(zoom / 4) / Math.log(100)) * 100)} onChange={(e) => p.setZoom(4 * Math.pow(100, Number(e.target.value) / 100))} className="st-range w-28 max-lg:hidden" />
          <IconButton icon={Plus} label="Çizelgeyi yakınlaştır" onClick={() => p.setZoom(Math.min(400, zoom * 1.4))} />
          <button type="button" onClick={fitZoom} title="Bütün videoyu göster" className="h-8 whitespace-nowrap rounded-md px-2 max-sm:hidden text-[13px] font-semibold text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--color-surface))] hover:text-[rgb(var(--color-text))]">
            Sığdır
          </button>
          <button type="button" onClick={p.onInspect} className="st-btn st-btn-secondary st-btn-sm ml-1 lg:hidden">
            <SlidersHorizontal aria-hidden="true" /> Özellik
          </button>
        </div>
      </div>

      <div
        ref={scroller}
        data-kurgu="izler"
        className="st-scroll relative min-h-0 flex-1 overflow-auto overscroll-contain"
        onDragOver={(e) => {
          if (p.slots && (e.dataTransfer.types.includes('Files') || e.dataTransfer.types.includes('text/kurgu-medya'))) return (e.preventDefault(), setOver(keyAt(msAt(e.clientX))))
          if (!e.dataTransfer.types.includes('text/kurgu-medya')) return
          e.preventDefault()
          setDropAt(slotAt(msAt(e.clientX)))
        }}
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && (setDropAt(null), setOver(null))}
        onDrop={(e) => {
          const id = e.dataTransfer.getData('text/kurgu-medya')
          setDropAt(null)
          if (p.slots) {
            e.preventDefault()
            const key = keyAt(msAt(e.clientX))
            const files = Array.from(e.dataTransfer.files)
            setOver(null)
            if (!key) return
            return id ? p.slots.onFill(key, id) : files.length ? p.slots.onFiles(key, files) : undefined
          }
          if (!id) return
          e.preventDefault()
          p.onDropAsset(id, slotAt(msAt(e.clientX)))
        }}
      >
        <div className="relative flex min-h-full w-fit min-w-full flex-col">
          <div className="sticky top-0 z-30 flex h-7 shrink-0 bg-[rgb(var(--color-card))]">
            <div ref={headRef} className={cn(HEAD, 'z-10 h-7 border-b')} />
            <div data-kurgu="cetvel" className="relative shrink-0 grow cursor-ew-resize touch-none select-none border-b border-[rgb(var(--border-subtle))]" style={{ width }} onPointerDown={scrubRuler}>
              {ticks.map((s) => (
                <span key={s} className="absolute bottom-0 h-2 w-px bg-[rgb(var(--border-strong))]" style={{ left: px(s * 1000) }}>
                  <span className="absolute bottom-1.5 left-1 whitespace-nowrap text-[12px] leading-4 tabular-nums text-[rgb(var(--color-muted))]">{step < 1 ? fmt(s * 1000) : fmt(s * 1000).replace(/\.\d$/, '')}</span>
                </span>
              ))}
              <span aria-hidden="true" className="absolute bottom-0 h-4 w-3 -translate-x-1/2 rounded-b-full rounded-t-[3px] bg-[rgb(var(--color-brand))]" style={{ left: x }} />
            </div>
          </div>

          <div className="relative flex flex-1 flex-col pb-2 pt-1" onPointerDown={scrub}>
            {layers.stickers.length ? textLayer('cikartma', 'Çıkartma', Smile, layers.stickers, 'bg-[rgb(66_80_102)] text-white') : null}
            {textLayer('yazi', 'Yazı', Type, layers.titles, 'bg-[rgb(43_57_82)] text-white')}
            {layers.captions.length ? textLayer('altyazi', 'Altyazı', Captions, layers.captions, 'bg-[rgb(66_80_102)] text-white') : null}

            <Row label={p.slots ? 'Ana görüntü' : 'Görüntü'} icon={Film} h={64}>
              {d.clips.map((c, i) => {
                const a = assets.get(c.assetId)
                const left = px(tl.starts[i]!)
                const w = Math.max(8, px(clipMs(c)))
                const on = sel?.id === c.id
                const moving = drag?.id === c.id
                const fx = videoEffect(c.effect)
                const blank = a?.source === 'slot'
                const mark = !!c.slot && over === c.slot.key
                return (
                  <div
                    key={c.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={on}
                    aria-label={blank ? `Boş yer: ${c.slot?.add}, ${fmt(clipMs(c))}` : `${i + 1}. klip: ${a?.name ?? 'medya'}, ${fmt(clipMs(c))}`}
                    title={blank ? c.slot?.add : `${a?.name ?? ''} · ${fmt(clipMs(c))}`}
                    data-kurgu-klip={c.id}
                    onKeyDown={onKeySel({ kind: 'clip', id: c.id }, tl.starts[i]!)}
                    onPointerDown={(e) => moveClip(e, i)}
                    className={cn('group absolute top-1 h-14 cursor-grab select-none overflow-hidden rounded-md', blank ? 'border border-dashed border-[rgb(var(--st-warn))] bg-[rgb(var(--st-warn)/0.12)] text-[rgb(var(--st-warn))]' : 'bg-[rgb(var(--st-navy))] text-white', mark && 'z-[3] ring-2 ring-inset ring-white', mark ? null : on ? 'z-[2] touch-none ring-2 ring-inset ring-[rgb(var(--color-brand))]' : !blank && 'ring-1 ring-inset ring-black/25', moving && 'z-[3] cursor-grabbing opacity-80 shadow-xl')}
                    style={{ left, width: w, transform: moving ? `translateX(${drag.dx}px)` : undefined }}
                  >
                    {blank ? (
                      <span className="absolute inset-0 overflow-hidden px-3.5 py-1 text-[12px] leading-4">
                        <span className="block truncate font-semibold">+ {c.slot ? slotShort(c.slot) : 'Görüntü ekle'}</span>
                        {w > 90 ? <span className="block truncate opacity-80">{c.slot?.add}</span> : null}
                      </span>
                    ) : a?.posterUrl || a?.kind === 'image' ? <span aria-hidden="true" className="absolute inset-0 -z-0" style={{ backgroundImage: `url("${a.posterUrl ?? a.url}")`, backgroundSize: 'auto 100%', backgroundRepeat: 'repeat-x' }} /> : null}
                    <span className={cn('absolute inset-x-0 bottom-0 flex h-5 items-center gap-1 overflow-hidden', !blank && 'bg-[rgb(9_16_28/0.78)]', ' text-[12px] leading-5', on || blank ? 'px-3.5' : 'px-1.5')}>
                      <span className="shrink-0 tabular-nums">{(clipMs(c) / 1000).toFixed(1).replace('.', ',')} sn</span>
                      {c.speed !== 1 ? <span className="shrink-0 tabular-nums">· {String(c.speed).replace('.', ',')}×</span> : null}
                      {a?.kind === 'video' && (c.mute || c.volume === 0) ? <VolumeX className="h-3.5 w-3.5 shrink-0" aria-label="Sessiz" /> : null}
                      {fx ? <Zap className="h-3.5 w-3.5 shrink-0" aria-label={`Efekt: ${fx.label}`} /> : null}
                      {blank ? null : <span className="min-w-0 truncate opacity-80">{a?.name}</span>}
                    </span>
                    {(['l', 'r'] as const).map((s) => (
                      <span
                        key={s}
                        data-kurgu-kenar={s}
                        aria-hidden="true"
                        onPointerDown={(e) => {
                          e.stopPropagation()
                          p.setSel({ kind: 'clip', id: c.id })
                          gesture(e, edgeClip(i, s))
                        }}
                        className={cn('absolute inset-y-0 z-[1] flex w-2.5 cursor-ew-resize touch-none items-center justify-center', s === 'l' ? 'left-0' : 'right-0', on ? 'bg-[rgb(var(--color-brand))]' : 'opacity-0 group-hover:bg-black/50 group-hover:opacity-100', w < 32 && 'w-1.5')}
                      >
                        <span className="h-4 w-0.5 rounded-full bg-white" />
                      </span>
                    ))}
                  </div>
                )
              })}
              {d.clips.map((c, i) =>
                i && !drag && px(Math.min(clipMs(c), clipMs(d.clips[i - 1]!))) > 44 ? (
                  <button
                    key={`g${c.id}`}
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => p.onTransition(c.id)}
                    aria-label={`${i + 1}. klibe geçiş: ${TRANSITION_LABEL[c.transition]}`}
                    title={`Geçiş: ${TRANSITION_LABEL[c.transition]}`}
                    className={cn('absolute top-[12px] z-[4] flex h-6 w-6 -translate-x-1/2 items-center justify-center rounded-md border shadow-sm', c.transition === 'none' ? 'border-[rgb(var(--border-strong))] bg-[rgb(var(--color-card))] text-[rgb(var(--text-secondary))]' : 'border-white/40 bg-[rgb(var(--st-navy))] text-white')}
                    style={{ left: px((tl.starts[i]! + tl.ends[i - 1]!) / 2) }}
                  >
                    {c.transition === 'none' ? <Plus className="h-3.5 w-3.5" aria-hidden="true" /> : <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />}
                  </button>
                ) : null,
              )}
              {none ? (
                <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={p.onAddMedia} className="absolute left-2 top-1 flex h-14 items-center gap-2 whitespace-nowrap rounded-lg border border-dashed border-[rgb(var(--border-strong))] px-4 text-[13px] font-semibold text-[rgb(var(--color-body))] hover:border-[rgb(var(--color-brand))]">
                  <Plus className="h-4 w-4" aria-hidden="true" /> Video ya da görsel ekle
                </button>
              ) : null}
              {p.hold > 0 && !none ? (
                <span title="Seslendirme bitene kadar son kare bekler" className="absolute top-1 flex h-14 items-center justify-center overflow-hidden whitespace-nowrap rounded-md bg-[rgb(var(--color-surface))] px-1 text-[12px] text-[rgb(var(--color-muted))]" style={{ left: px(tl.total), width: px(p.hold) }}>
                  Son kare
                </span>
              ) : null}
              {d.closing && !none ? (
                <span title="nahaber.com kapanışı; dışa aktarırken eklenir" className="absolute top-1 flex h-14 items-center justify-center overflow-hidden whitespace-nowrap rounded-md border border-dashed border-[rgb(var(--border-strong))] px-1 text-[12px] font-semibold text-[rgb(var(--color-muted))]" style={{ left: px(tl.total + p.hold) + 1, width: px(CLOSING_MS) - 1 }}>
                  Kapanış
                </span>
              ) : null}
              {drag || dropAt !== null ? <span aria-hidden="true" className="pointer-events-none absolute top-0 z-[5] h-16 w-1 -translate-x-1/2 rounded bg-[rgb(var(--color-brand))]" style={{ left: px((drag?.to ?? dropAt!) >= d.clips.length ? tl.total : tl.starts[drag?.to ?? dropAt!]!) }} /> : null}
            </Row>

            {layers.voices.length ? audioLayer('seslendirme', 'Seslendirme', Mic, layers.voices) : null}
            {audioLayer('muzik', 'Müzik', Music, layers.music, p.slots?.grave ? 'Ağır konu olduğu için müzik kapalı' : undefined)}
            {layers.sfx.length ? audioLayer('ses-efekti', 'Ses efekti', Zap, layers.sfx) : null}

            {/* çizgiler: katman adlarının altında kalır */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 z-10 flex">
              <span className={cn(HEAD, 'invisible')} />
              <span className="relative">
                <span data-kurgu="cizgi" className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-[rgb(var(--color-brand))]" style={{ left: x }} />
                {guide !== null ? <span className="absolute inset-y-0 w-px bg-[rgb(var(--color-text))]" style={{ left: px(guide) }} /> : null}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

const HEAD = 'sticky left-0 flex w-11 shrink-0 items-center gap-2 border-r border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] max-lg:justify-center lg:w-[132px] lg:pl-4 [border-bottom-color:rgb(var(--border-subtle))]'

function Row({ label, icon: Icon, h, children }: { label: string; icon: LucideIcon; h: number; children: ReactNode }) {
  return (
    <div className="flex shrink-0" style={{ height: h }} data-kurgu-iz={label}>
      <div className={cn(HEAD, 'z-20')} title={label} onPointerDown={(e) => e.stopPropagation()}>
        <Icon className="h-4 w-4 shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" />
        <span className="whitespace-nowrap text-[13px] font-medium text-[rgb(var(--color-body))] max-lg:sr-only">{label}</span>
      </div>
      <div className="relative flex-1 border-b border-[rgb(var(--border-subtle))]">{children}</div>
    </div>
  )
}

function Block({ left, w, top, on, tone, label, onKey, onMove, onLeft, onRight, children }: { left: number; w: number; top: number; on: boolean; tone: string; label: string; onKey: (e: KeyboardEvent) => void; onMove: (e: RPointerEvent) => void; onLeft?: (e: RPointerEvent) => void; onRight?: (e: RPointerEvent) => void; children: ReactNode }) {
  const edge = (side: 'left-0' | 'right-0', fn: (e: RPointerEvent) => void) => (
    <span aria-hidden="true" data-kurgu-kenar={side === 'left-0' ? 'l' : 'r'} onPointerDown={fn} className={cn('absolute inset-y-0 flex w-2 cursor-ew-resize touch-none items-center justify-center', side, on ? 'bg-[rgb(var(--color-brand))]' : 'opacity-0 group-hover:bg-black/30 group-hover:opacity-100')}>
      <span className="h-3 w-0.5 rounded-full bg-white" />
    </span>
  )
  return (
    <div role="button" tabIndex={0} aria-pressed={on} aria-label={label} title={label} onKeyDown={onKey} onPointerDown={onMove} className={cn('group absolute flex h-[30px] cursor-grab select-none items-center gap-1.5 overflow-hidden rounded-md px-3 text-[12px] font-medium', tone, on && 'z-[2] touch-none ring-2 ring-[rgb(var(--color-brand))]')} style={{ left, width: Math.max(10, w), top }}>
      {children}
      {onLeft ? edge('left-0', onLeft) : null}
      {onRight ? edge('right-0', onRight) : null}
    </div>
  )
}
