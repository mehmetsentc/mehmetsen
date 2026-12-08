'use client'

/**
 * ÇIKARTMA GALERİSİ (CapCut «Çıkartmalar» gibi): kategoriler, arama, tıkla-ekle.
 * Çizim stickers.ts'ten: editör önizlemesi, galeri ve sunucu render'ı aynı kod.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { STICKERS, STICKER_CATEGORIES, drawSticker, sticker, stickerBox, type Sticker, type StickerCategory } from '@/lib/edit/stickers'
import { useTextPresetFonts } from './TextPresetPanel'
import { StudioSide } from './StudioSide'

/** Çıkartmayı tuvale çizer; size = ekrandaki yüksekliği (px) */
export function StickerCanvas({ id, size, className, fontsReady }: { id: string; size: number; className?: string; fontsReady: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    const s = sticker(id)
    const g = cv?.getContext('2d')
    if (!cv || !s || !g) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const pad = size * 0.12
    const b = stickerBox(s, size)
    const w = Math.ceil(b.w + pad * 2)
    const h = Math.ceil(b.h + pad * 2)
    cv.width = Math.max(1, Math.round(w * dpr))
    cv.height = Math.max(1, Math.round(h * dpr))
    cv.style.width = `${w}px`
    cv.style.height = `${h}px`
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, w, h)
    drawSticker(g, id, { cx: w / 2, cy: h / 2, size })
  }, [id, size, fontsReady])
  return <canvas ref={ref} className={className} role="img" aria-label={sticker(id)?.label ?? id} />
}

function Tile({ s, onPick, active, fontsReady }: { s: Sticker; onPick: () => void; active: boolean; fontsReady: boolean }) {
  const size = Math.min(56, 92 / (s.w / 100))
  return (
    <button type="button" onClick={onPick} title={s.label} className={cn('flex aspect-square min-w-0 flex-col items-center justify-center gap-0.5 rounded-md border bg-slate-200 p-1 dark:bg-zinc-800/70 transition', active ? 'border-cyan-400 ring-1 ring-cyan-400' : 'border-[rgb(var(--color-border))] hover:border-cyan-400')}>
      <StickerCanvas id={s.id} size={size} fontsReady={fontsReady} />
      <span className="w-full truncate text-center text-[9px] font-semibold text-slate-700 dark:text-zinc-300">{s.label}</span>
    </button>
  )
}

export function StickerPanel({ onPick, activeId, note, side = false }: { onPick: (s: Sticker) => void; activeId?: string | null; note?: string; side?: boolean }) {
  const fontsReady = useTextPresetFonts()
  const [cat, setCat] = useState<'tumu' | StickerCategory>('tumu')
  const [q, setQ] = useState('')
  const list = useMemo(() => {
    const f = q.trim().toLocaleLowerCase('tr-TR')
    return STICKERS.filter((s) => (cat === 'tumu' || s.category === cat) && (!f || `${s.label} ${s.tags ?? ''}`.toLocaleLowerCase('tr-TR').includes(f)))
  }, [cat, q])
  const body = (
    <div className="flex flex-col gap-2 p-2" data-sticker-panel>
      <label className="flex h-8 items-center gap-2 rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-2">
        <Search className="h-3.5 w-3.5 text-[rgb(var(--color-muted))]" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Çıkartma ara (ör. gol, kalp, son dakika)" className="min-w-0 flex-1 bg-transparent text-[12px] outline-none" />
      </label>
      {side ? null : (
      <div className="flex flex-wrap gap-1">
        {[{ id: 'tumu' as const, label: 'Tümü' }, ...STICKER_CATEGORIES].map((c) => (
          <button key={c.id} type="button" onClick={() => setCat(c.id)} className={cn('rounded-full border px-2 py-0.5 text-[11px] font-semibold', cat === c.id ? 'border-cyan-400 bg-cyan-400 text-black' : 'border-[rgb(var(--color-border))] text-[rgb(var(--color-text))]')}>
            {c.label}
          </button>
        ))}
      </div>
      )}
      {note ? <p className="text-[11px] text-[rgb(var(--color-muted))]">{note}</p> : null}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-1.5">
        {list.map((s) => (
          <Tile key={s.id} s={s} active={activeId === s.id} onPick={() => onPick(s)} fontsReady={fontsReady} />
        ))}
      </div>
      {!list.length ? <p className="p-4 text-center text-[12px] text-[rgb(var(--color-muted))]">Eşleşen çıkartma yok.</p> : null}
    </div>
  )
  return side ? (
    <StudioSide items={[{ id: 'tumu' as const, label: 'Tümü', count: STICKERS.length }, ...STICKER_CATEGORIES.map((c) => ({ id: c.id, label: c.label, count: STICKERS.filter((x) => x.category === c.id).length }))]} value={cat} onChange={setCat}>
      {body}
    </StudioSide>
  ) : (
    body
  )
}

/** Reels Stüdyosu: bu videonun çıkartması ('' = otomatik/kategori önerisi, 'none' = yok, kimlik = seçilen) */
export function ReelStickerPicker({ value, autoId, onChange }: { value: string; autoId: string | null; onChange: (v: string) => void }) {
  const fontsReady = useTextPresetFonts()
  const [open, setOpen] = useState(false)
  const chosen = value && value !== 'none' ? sticker(value) : null
  const chip = (on: boolean) => cn('rounded-full border px-2.5 py-1 text-[11px] font-bold', on ? 'border-red-600 bg-red-600 text-white' : 'border-[rgb(var(--color-border))]')
  return (
    <div className="space-y-1.5 rounded-xl border border-[rgb(var(--color-border))] p-2.5" data-reel-sticker>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-extrabold">Çıkartma</p>
        {chosen || (!value && autoId) ? <StickerCanvas id={chosen?.id ?? autoId!} size={30} fontsReady={fontsReady} /> : null}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={chip(!value)} onClick={() => onChange('')}>
          Otomatik{autoId ? ` · ${sticker(autoId)?.label}` : ' · yok'}
        </button>
        <button type="button" className={chip(value === 'none')} onClick={() => onChange('none')}>Çıkartmasız</button>
        <button type="button" className={chip(!!chosen)} onClick={() => setOpen((o) => !o)}>{chosen ? chosen.label : 'Galeriden seç…'}</button>
      </div>
      <p className="text-[10px] text-[rgb(var(--color-muted))]">Sağ üst köşede, açılıştan yarım saniye sonra belirir. Otomatik: haberin konusuna göre; hassas haberde çıkartma konmaz.</p>
      {open ? (
        <div className="max-h-72 overflow-y-auto rounded-lg bg-zinc-950">
          <StickerPanel activeId={chosen?.id ?? null} onPick={(s) => (onChange(s.id), setOpen(false))} />
        </div>
      ) : null}
    </div>
  )
}
