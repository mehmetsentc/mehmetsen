'use client'

/**
 * YAZI ŞABLONLARI paneli (Kurgu editörü · Metin). Küçük resimler ve oynatıcıdaki önizleme,
 * dışa aktarmada videoya basılan çizimle aynı kodla (textPresets.drawPreset) tarayıcıda çizilir.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { PRESET_FONT_FAMILY, PRESET_FONT_URL, TEXT_PRESETS, TEXT_PRESET_CATEGORIES, drawPreset, layoutPreset, type FontKey, type PresetSpec, type TextPreset, type TextPresetCategory } from '@/lib/edit/textPresets'
import { StudioSide } from './StudioSide'

let fontsPromise: Promise<void> | null = null
/** şablon yazı tiplerini sunucudaki adlarıyla tarayıcıya yükler (bir kez) */
export function loadTextPresetFonts(): Promise<void> {
  if (typeof document === 'undefined' || typeof FontFace === 'undefined') return Promise.resolve()
  fontsPromise ??= Promise.all(
    (Object.keys(PRESET_FONT_FAMILY) as FontKey[]).map(async (k) => {
      try {
        const f = new FontFace(PRESET_FONT_FAMILY[k], `url(${PRESET_FONT_URL[k]})`)
        await f.load()
        document.fonts.add(f)
      } catch {
        /* yazı tipi yüklenemezse tarayıcının yedek yazı tipiyle çizilir */
      }
    }),
  ).then(() => undefined)
  return fontsPromise
}

export function useTextPresetFonts(): boolean {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let live = true
    void loadTextPresetFonts().then(() => live && setReady(true))
    return () => {
      live = false
    }
  }, [])
  return ready
}

/** Şablonlu yazıyı kendi boyunda bir canvas'a çizer; ortası yazının merkezidir. */
export function PresetTextCanvas({ spec, text, size, maxW, color, className, style, fontsReady }: { spec: PresetSpec; text: string; size: number; maxW: number; color?: string | null; className?: string; style?: React.CSSProperties; fontsReady: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const L = layoutPreset(ctx, spec, text, size, maxW)
    const w = Math.ceil(L.halfW * 2)
    const h = Math.ceil(L.halfH * 2)
    cv.width = Math.max(1, Math.round(w * dpr))
    cv.height = Math.max(1, Math.round(h * dpr))
    cv.style.width = `${w}px`
    cv.style.height = `${h}px`
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    drawPreset(ctx, spec, text, { cx: w / 2, cy: h / 2, size, maxW, color })
  }, [spec, text, size, maxW, color, fontsReady])
  return <canvas ref={ref} className={className} style={style} aria-label={text} role="img" />
}

/** Küçük resim: şablonu kutuya sığacak boyda çizer */
export function PresetThumb({ p, fontsReady }: { p: TextPreset; fontsReady: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const W = 120
    const H = 84
    cv.width = W * dpr
    cv.height = H * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)
    let size = 30
    for (; size > 8; size -= 1) {
      const L = layoutPreset(ctx, p.spec, p.sample, size, W * 0.82)
      if (L.halfW * 2 <= W - 6 && L.halfH * 2 <= H - 6) break
    }
    drawPreset(ctx, p.spec, p.sample, { cx: W / 2, cy: H / 2, size, maxW: W * 0.82 })
  }, [p, fontsReady])
  return <canvas ref={ref} className="h-[84px] w-[120px] max-w-full" aria-hidden />
}

export function TextPresetPanel({ onPick, applyToSelected, activeId, side = false, sideExtra }: { onPick: (p: TextPreset) => void; applyToSelected: boolean; activeId?: string | null; side?: boolean; sideExtra?: { label: string; node: ReactNode } }) {
  const fontsReady = useTextPresetFonts()
  const [cat, setCat] = useState<'tumu' | TextPresetCategory | 'ekstra'>('tumu')
  const [q, setQ] = useState('')
  const list = useMemo(() => {
    const f = q.trim().toLocaleLowerCase('tr-TR')
    return TEXT_PRESETS.filter((p) => (cat === 'tumu' || cat === 'ekstra' || p.category === cat) && (!f || `${p.label} ${p.sample}`.toLocaleLowerCase('tr-TR').includes(f)))
  }, [cat, q])
  const body = (
    <div className={cn('flex flex-col gap-2', side && 'p-2')}>
      <label className="flex h-8 items-center gap-1.5 rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-2">
        <Search className="h-3.5 w-3.5 text-[rgb(var(--color-muted))]" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Yazı şablonu ara" aria-label="Yazı şablonu ara" className="min-w-0 flex-1 bg-transparent text-[12px] outline-none" />
      </label>
      {side ? null : (
      <div className="flex flex-wrap gap-1" role="tablist" aria-label="Yazı şablonu kategorileri">
        {[{ id: 'tumu' as const, label: 'Tümü' }, ...TEXT_PRESET_CATEGORIES].map((c) => (
          <button key={c.id} type="button" role="tab" aria-selected={cat === c.id} onClick={() => setCat(c.id)} className={cn('rounded-full border px-2 py-0.5 text-[11px] font-semibold', cat === c.id ? 'border-cyan-400 bg-cyan-400/15 text-cyan-700 dark:text-cyan-200' : 'border-[rgb(var(--color-border))] text-[rgb(var(--color-text))] hover:border-zinc-400')}>
            {c.label}
          </button>
        ))}
      </div>
      )}
      <p className="px-0.5 text-[11px] text-[rgb(var(--color-muted))]">{applyToSelected ? 'Seçili yazıya uygulanır. Yeni yazı eklemek için seçimi kaldırın.' : 'Tıklayınca oynatma çizgisinde yeni yazı olarak eklenir; metni sağdan değiştirin.'}</p>
      <div className="grid grid-cols-2 gap-1.5">
        {list.map((p) => (
          <button key={p.id} type="button" onClick={() => onPick(p)} title={p.label} className={cn('flex flex-col items-center overflow-hidden rounded-md border bg-zinc-800 transition hover:border-cyan-400', activeId === p.id ? 'border-cyan-400 ring-1 ring-cyan-400' : 'border-[rgb(var(--color-border))]')}>
            <PresetThumb p={p} fontsReady={fontsReady} />
            <span className="w-full truncate bg-black/30 px-1 py-0.5 text-center text-[10px] font-semibold text-zinc-200">{p.label}</span>
          </button>
        ))}
      </div>
      {!list.length ? <p className="py-4 text-center text-[12px] text-[rgb(var(--color-muted))]">Eşleşen şablon yok.</p> : null}
    </div>
  )
  return side ? (
    <StudioSide items={[{ id: 'tumu' as const, label: 'Tümü', count: TEXT_PRESETS.length }, ...TEXT_PRESET_CATEGORIES.map((c) => ({ id: c.id, label: c.label, count: TEXT_PRESETS.filter((p) => p.category === c.id).length })), ...(sideExtra ? [{ id: 'ekstra' as const, label: sideExtra.label }] : [])]} value={cat} onChange={setCat}>
      {cat === 'ekstra' && sideExtra ? sideExtra.node : body}
    </StudioSide>
  ) : (
    body
  )
}
