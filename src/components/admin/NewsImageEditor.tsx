'use client'

/**
 * HABER GÖRSEL DÜZENLEYİCİ (9 Ara 2026) — «Haberi Düzenle» penceresinde görselin üstündeki
 * «Düzenle» ile açılır: kırp (hazır oranlar), 90° döndür, yatay/dikey çevir, parlaklık /
 * kontrast / doygunluk. «Uygula» yeni görseli depoya yükler ve formdaki adresi değiştirir
 * (asıl görsel silinmez; «Kaydet» ile habere yazılır).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { FlipHorizontal2, FlipVertical2, Loader2, RotateCcw, RotateCw, Undo2, X } from 'lucide-react'
import toast from 'react-hot-toast'
import {
  ASPECT_PRESETS,
  NO_ADJUST,
  adjustCss,
  applyAdjust,
  centeredCrop,
  moveCrop,
  outputSize,
  proxiedImageUrl,
  resizeCrop,
  type CropBox,
  type ImageAdjust,
} from '@/lib/news/imageEdit'

type Corner = 'nw' | 'ne' | 'sw' | 'se'
type Drag = { kind: 'move' } | { kind: 'resize'; corner: Corner }

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Görsel yüklenemedi'))
    img.src = src
  })
}

/** Tuvale çizilebilir (CORS kirletmeyen) görsel: önce asıl adres, olmazsa site vekili. */
async function loadDrawable(src: string): Promise<HTMLImageElement> {
  try {
    const img = await loadImage(src)
    const c = document.createElement('canvas')
    c.width = c.height = 1
    const ctx = c.getContext('2d')!
    ctx.drawImage(img, 0, 0, 1, 1)
    ctx.getImageData(0, 0, 1, 1)
    return img
  } catch {
    const p = proxiedImageUrl(src)
    if (!p) throw new Error('Görsel yüklenemedi')
    return loadImage(p)
  }
}

/** Döndürülmüş + çevrilmiş tam görsel. */
function orientedCanvas(img: HTMLImageElement, rot: number, flipH: boolean, flipV: boolean): HTMLCanvasElement {
  const sw = img.naturalWidth
  const sh = img.naturalHeight
  const swap = rot % 180 !== 0
  const c = document.createElement('canvas')
  c.width = swap ? sh : sw
  c.height = swap ? sw : sh
  const ctx = c.getContext('2d')!
  ctx.translate(c.width / 2, c.height / 2)
  ctx.rotate((rot * Math.PI) / 180)
  ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1)
  ctx.drawImage(img, -sw / 2, -sh / 2)
  return c
}

export function NewsImageEditor({
  src,
  onClose,
  onApply,
  upload,
}: {
  src: string
  onClose: () => void
  /** yeni görselin adresi */
  onApply: (url: string) => void
  upload: (file: File) => Promise<string>
}) {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [rot, setRot] = useState(0)
  const [flipH, setFlipH] = useState(false)
  const [flipV, setFlipV] = useState(false)
  const [aspect, setAspect] = useState<string>('serbest')
  const [crop, setCrop] = useState<CropBox>({ x: 0, y: 0, w: 1, h: 1 })
  const [adj, setAdj] = useState<ImageAdjust>(NO_ADJUST)
  const [busy, setBusy] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string>('')
  const [dims, setDims] = useState({ w: 1, h: 1 })
  const boxRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ d: Drag; sx: number; sy: number; start: CropBox } | null>(null)

  useEffect(() => {
    let alive = true
    loadDrawable(src)
      .then((i) => alive && setImg(i))
      .catch(() => alive && setError('Bu görsel düzenleme için açılamadı (kaynak site erişime izin vermiyor).'))
    return () => {
      alive = false
    }
  }, [src])

  const ratio = ASPECT_PRESETS.find((p) => p.id === aspect)?.ratio ?? null

  // döndürme / çevirme değişince önizleme yeniden çizilir, kırpma oranı korunur
  useEffect(() => {
    if (!img) return
    const c = orientedCanvas(img, rot, flipH, flipV)
    setDims({ w: c.width, h: c.height })
    setPreviewUrl(c.toDataURL('image/jpeg', 0.85))
    setCrop(centeredCrop(c.width, c.height, ratio))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [img, rot, flipH, flipV])

  const chooseAspect = (id: string) => {
    setAspect(id)
    setCrop(centeredCrop(dims.w, dims.h, ASPECT_PRESETS.find((p) => p.id === id)?.ratio ?? null))
  }

  const onPointerDown = (e: React.PointerEvent, d: Drag) => {
    e.preventDefault()
    e.stopPropagation()
    ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
    drag.current = { d, sx: e.clientX, sy: e.clientY, start: crop }
  }
  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      const g = drag.current
      const box = boxRef.current?.getBoundingClientRect()
      if (!g || !box) return
      const dx = (e.clientX - g.sx) / box.width
      const dy = (e.clientY - g.sy) / box.height
      setCrop(
        g.d.kind === 'move'
          ? moveCrop(g.start, dx, dy)
          : resizeCrop(g.start, g.d.corner, dx, dy, ratio, dims.w, dims.h),
      )
    },
    [ratio, dims],
  )
  const onPointerUp = () => {
    drag.current = null
  }

  const reset = () => {
    setRot(0)
    setFlipH(false)
    setFlipV(false)
    setAspect('serbest')
    setAdj(NO_ADJUST)
    setCrop({ x: 0, y: 0, w: 1, h: 1 })
  }

  const apply = async () => {
    if (!img || busy) return
    setBusy(true)
    try {
      const full = orientedCanvas(img, rot, flipH, flipV)
      const size = outputSize(full.width, full.height, crop)
      const out = document.createElement('canvas')
      out.width = size.w
      out.height = size.h
      const ctx = out.getContext('2d')!
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(
        full,
        crop.x * full.width,
        crop.y * full.height,
        crop.w * full.width,
        crop.h * full.height,
        0,
        0,
        size.w,
        size.h,
      )
      const data = ctx.getImageData(0, 0, size.w, size.h)
      applyAdjust(data.data, adj)
      ctx.putImageData(data, 0, 0)
      const blob = await new Promise<Blob | null>((r) => out.toBlob(r, 'image/jpeg', 0.9))
      if (!blob) throw new Error('Görsel oluşturulamadı')
      const file = new File([blob], `duzenlenen-${Date.now()}.jpg`, { type: 'image/jpeg' })
      const url = await upload(file)
      onApply(url)
      toast.success('Görsel düzenlendi — habere yazmak için «Kaydet»')
      onClose()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Görsel kaydedilemedi')
    } finally {
      setBusy(false)
    }
  }

  const slider = (key: keyof ImageAdjust, label: string) => (
    <label className="block text-[11px] font-semibold text-white/80">
      <span className="flex justify-between">
        {label}
        <span className="tabular-nums text-white/60">{adj[key]}%</span>
      </span>
      <input
        type="range"
        min={40}
        max={160}
        value={adj[key]}
        onChange={(e) => setAdj((a) => ({ ...a, [key]: Number(e.target.value) }))}
        className="mt-1 w-full accent-red-500"
      />
    </label>
  )

  const corner = (c: Corner, cls: string) => (
    <span
      onPointerDown={(e) => onPointerDown(e, { kind: 'resize', corner: c })}
      className={`absolute h-4 w-4 rounded-sm border-2 border-white bg-red-600 ${cls}`}
      style={{ touchAction: 'none' }}
      aria-label="Kırpma köşesi"
    />
  )

  const body = (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Görseli düzenle"
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      // portal olayları React ağacında «Haberi Düzenle» penceresine kabarcıklanır: o pencere kapanmasın
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape') onClose()
      }}
    >
      <div className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-neutral-900 text-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <b className="text-sm">Görseli düzenle</b>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 hover:bg-white/10" aria-label="Kapat">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-4 md:flex-row">
          <div className="flex min-h-[240px] shrink-0 items-center justify-center rounded-xl bg-black/40 p-3 md:min-w-0 md:flex-1 md:shrink">
            {error ? (
              <p className="max-w-sm text-center text-sm text-white/70">{error}</p>
            ) : !previewUrl ? (
              <Loader2 className="h-6 w-6 animate-spin text-white/70" />
            ) : (
              <div ref={boxRef} className="relative inline-block select-none" style={{ touchAction: 'none' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt="Düzenlenen görsel"
                  draggable={false}
                  className="block max-h-[45vh] max-w-full md:max-h-[62vh]"
                  style={{ filter: adjustCss(adj) }}
                />
                {/* kırpma dışı karartma */}
                <div
                  className="absolute border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]"
                  style={{
                    left: `${crop.x * 100}%`,
                    top: `${crop.y * 100}%`,
                    width: `${crop.w * 100}%`,
                    height: `${crop.h * 100}%`,
                    cursor: 'move',
                    touchAction: 'none',
                  }}
                  onPointerDown={(e) => onPointerDown(e, { kind: 'move' })}
                  data-testid="crop-box"
                >
                  <span className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                    {Array.from({ length: 9 }).map((_, i) => (
                      <span key={i} className="border border-white/25" />
                    ))}
                  </span>
                  {corner('nw', '-left-2 -top-2 cursor-nwse-resize')}
                  {corner('ne', '-right-2 -top-2 cursor-nesw-resize')}
                  {corner('sw', '-bottom-2 -left-2 cursor-nesw-resize')}
                  {corner('se', '-bottom-2 -right-2 cursor-nwse-resize')}
                </div>
              </div>
            )}
          </div>
          <div className="w-full shrink-0 space-y-4 md:w-60">
            <div>
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-white/60">Kırp</p>
              <div className="grid grid-cols-3 gap-1.5">
                {ASPECT_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => chooseAspect(p.id)}
                    className={`rounded-lg px-2 py-1.5 text-xs font-semibold ${aspect === p.id ? 'bg-red-600' : 'bg-white/10 hover:bg-white/20'}`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-white/60">Döndür / çevir</p>
              <div className="grid grid-cols-4 gap-1.5">
                <button type="button" title="Sola döndür" onClick={() => setRot((r) => (r + 270) % 360)} className="flex justify-center rounded-lg bg-white/10 py-2 hover:bg-white/20">
                  <RotateCcw className="h-4 w-4" />
                </button>
                <button type="button" title="Sağa döndür" onClick={() => setRot((r) => (r + 90) % 360)} className="flex justify-center rounded-lg bg-white/10 py-2 hover:bg-white/20">
                  <RotateCw className="h-4 w-4" />
                </button>
                <button type="button" title="Yatay çevir" onClick={() => setFlipH((v) => !v)} className={`flex justify-center rounded-lg py-2 ${flipH ? 'bg-red-600' : 'bg-white/10 hover:bg-white/20'}`}>
                  <FlipHorizontal2 className="h-4 w-4" />
                </button>
                <button type="button" title="Dikey çevir" onClick={() => setFlipV((v) => !v)} className={`flex justify-center rounded-lg py-2 ${flipV ? 'bg-red-600' : 'bg-white/10 hover:bg-white/20'}`}>
                  <FlipVertical2 className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-white/60">Renk</p>
              {slider('brightness', 'Parlaklık')}
              {slider('contrast', 'Kontrast')}
              {slider('saturation', 'Doygunluk')}
            </div>
            <button type="button" onClick={reset} className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-white/10 py-2 text-xs font-semibold hover:bg-white/20">
              <Undo2 className="h-3.5 w-3.5" /> Sıfırla
            </button>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-white/10 px-4 py-3">
          <span className="mr-auto text-[11px] text-white/50">
            {img ? `${outputSize(dims.w, dims.h, crop).w} × ${outputSize(dims.w, dims.h, crop).h} px` : ''}
          </span>
          <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm font-semibold hover:bg-white/10">
            İptal
          </button>
          <button
            type="button"
            onClick={() => void apply()}
            disabled={!img || busy}
            className="flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-bold hover:bg-red-700 disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Uygula
          </button>
        </div>
      </div>
    </div>
  )

  return typeof document === 'undefined' ? null : createPortal(body, document.body)
}
