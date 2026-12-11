'use client'

/**
 * EFEKTLER paneli (Kurgu editörü). Küçük resimler ve üzerine gelince oynayan klipler, efektin
 * sitenin ffmpeg zincirinden geçmiş gerçek çıktısıdır (public/edit/efektler). Oynatıcıdaki
 * görünüm yaklaşıktır; dışa aktarmada gerçek efekt uygulanır.
 */
import { useMemo, useRef, useState, type CSSProperties } from 'react'
import { Check, Search, Wand2, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { VIDEO_EFFECTS, VIDEO_EFFECT_CATEGORIES, effectPreviewUrl, videoEffect, type VideoEffect, type VideoEffectCategory } from '@/lib/edit/videoEffects'
import { StudioSide } from './StudioSide'

/** oynatıcıda yaklaşık önizleme için animasyonlar */
export const EFFECT_KEYFRAMES = `
@keyframes kfx-flash-in { 0% { filter: brightness(2.6) } 100% { filter: brightness(1) } }
@keyframes kfx-punch { 0% { transform: scale(1.18) } 100% { transform: scale(1) } }
@keyframes kfx-pulse { 0% { transform: scale(1.06) } 40%,100% { transform: scale(1) } }
@keyframes kfx-beat { 0% { filter: brightness(1.6) } 40%,100% { filter: brightness(1) } }
@keyframes kfx-glitch { 0%,86% { filter: none; transform: none } 88% { filter: hue-rotate(90deg) saturate(2); transform: translateX(-2%) } 94% { filter: hue-rotate(-60deg) contrast(1.5); transform: translateX(2%) } }
@keyframes kfx-warm { 0%,100% { filter: sepia(0.15) saturate(1.1) } 50% { filter: sepia(0.4) saturate(1.3) brightness(1.05) } }
@keyframes kfx-camera { 0% { filter: brightness(2.2) } 12%,100% { filter: brightness(1) } }
@keyframes kfx-strobe { 0% { filter: brightness(1.7) } 30% { filter: brightness(1) } }
@keyframes kfx-shake { 0%,100% { transform: translate(0,0) } 25% { transform: translate(-0.6%,0.4%) } 50% { transform: translate(0.5%,-0.5%) } 75% { transform: translate(-0.4%,-0.3%) } }
@keyframes kfx-quake { 0% { transform: translate(2.5%,-2%) } 10% { transform: translate(-2.5%,2%) } 20% { transform: translate(2%,1.5%) } 30% { transform: translate(-1.5%,-1.5%) } 50% { transform: translate(0.8%,0.6%) } 100% { transform: none } }
@keyframes kfx-snow { 0%,100% { transform: translateY(0) } 50% { transform: translateY(0.4%) } }
@keyframes kfx-rain { 0%,100% { filter: brightness(0.95) saturate(0.85) } 50% { filter: brightness(0.9) saturate(0.8) } }
@keyframes kfx-police { 0% { filter: brightness(0.95) sepia(0.4) hue-rotate(-40deg) saturate(2) } 50% { filter: brightness(0.95) sepia(0.4) hue-rotate(190deg) saturate(2) } }
@keyframes kfx-slowzoom { 0% { transform: scale(1) } 100% { transform: scale(1.12) } }
@keyframes kfx-rgb { 0% { filter: saturate(1.2) hue-rotate(6deg) } 50% { filter: saturate(1.2) hue-rotate(-6deg) } }
@keyframes kfx-negate { 0%,94% { filter: none } 95% { filter: invert(1) } }
`

/** oynatıcı: efektin yaklaşık CSS'i (medya öğesine) */
export function effectCss(id: string | null | undefined): CSSProperties {
  const e = videoEffect(id)
  if (!e) return {}
  return { ...(e.css.filter ? { filter: e.css.filter } : {}), ...(e.css.animation ? { animation: e.css.animation } : {}) }
}

/** oynatıcı: bant / tarama / gren katmanı */
export function EffectOverlay({ id }: { id: string | null | undefined }) {
  const o = videoEffect(id)?.css.overlay
  if (!o) return null
  if (o === 'bars')
    return (
      <>
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[9%] bg-black" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[9%] bg-black" />
      </>
    )
  if (o === 'scan') return <div className="pointer-events-none absolute inset-0 opacity-40" style={{ backgroundImage: 'repeating-linear-gradient(0deg, rgba(0,0,0,.55) 0 1px, transparent 1px 3px)' }} />
  return <div className="pointer-events-none absolute inset-0 opacity-25 mix-blend-overlay" style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,.5) 0.5px, transparent 0.6px)', backgroundSize: '3px 3px' }} />
}

export function EffectTile({ e, active, onPick }: { e: VideoEffect; active: boolean; onPick: () => void }) {
  const vid = useRef<HTMLVideoElement>(null)
  const [hover, setHover] = useState(false)
  return (
    <button
      type="button"
      onClick={onPick}
      onMouseEnter={() => (setHover(true), void vid.current?.play().catch(() => undefined))}
      onMouseLeave={() => {
        setHover(false)
        if (vid.current) (vid.current.pause(), (vid.current.currentTime = 0))
      }}
      title={e.desc}
      className={cn('group flex min-w-0 flex-col overflow-hidden rounded-md border bg-zinc-900 text-left transition', active ? 'border-cyan-400 ring-1 ring-cyan-400' : 'border-[rgb(var(--color-border))] hover:border-cyan-400')}
    >
      <span className="relative block aspect-[9/16] w-full overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={effectPreviewUrl(e.id, 'jpg')} alt="" loading="lazy" className={cn('absolute inset-0 h-full w-full object-cover', hover && 'opacity-0')} />
        <video ref={vid} src={hover ? effectPreviewUrl(e.id) : undefined} muted loop playsInline preload="none" className={cn('absolute inset-0 h-full w-full object-cover', !hover && 'opacity-0')} />
        {active ? (
          <span className="absolute right-1 top-1 rounded-full bg-cyan-400 p-0.5 text-black">
            <Check className="h-3 w-3" />
          </span>
        ) : null}
        <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[9px] font-semibold text-white">{e.kind === 'vurus' ? 'Açılış' : e.kind === 'ritim' ? 'Ritim' : 'Sürekli'}</span>
      </span>
      <span className="truncate px-1 py-0.5 text-[10px] font-semibold text-zinc-200">{e.label}</span>
    </button>
  )
}

export function EffectPanel({ current, hasTarget, clipCount, onApply, onAuto, side = false }: { current: string | null; hasTarget: boolean; clipCount: number; onApply: (id: string | null, all: boolean) => void; onAuto: () => void; side?: boolean }) {
  const [cat, setCat] = useState<'tumu' | VideoEffectCategory>('tumu')
  const [q, setQ] = useState('')
  const list = useMemo(() => {
    const f = q.trim().toLocaleLowerCase('tr-TR')
    return VIDEO_EFFECTS.filter((e) => (cat === 'tumu' || e.category === cat) && (!f || `${e.label} ${e.desc}`.toLocaleLowerCase('tr-TR').includes(f)))
  }, [cat, q])
  const cur = videoEffect(current)
  const body = (
    <div className="flex flex-col gap-2 p-2">
      <button type="button" disabled={!clipCount} onClick={onAuto} className="flex items-center justify-center gap-1.5 rounded-md bg-cyan-500 py-2 text-[12px] font-bold text-black hover:bg-cyan-400 disabled:opacity-40">
        <Wand2 className="h-4 w-4" /> Otomatik efekt (tüm klipler)
      </button>
      <p className="px-0.5 text-[11px] text-[rgb(var(--color-muted))]">Otomatik: ilk klip vuruşla açılır, kesmeyle gelen kliplere zoom / flaş, fotoğraflara yavaş yakınlaşma. Hassas haberde vuruşlu efekt konmaz.</p>
      {!hasTarget ? <p className="rounded-md bg-amber-500/10 p-2 text-[11px] text-amber-800 dark:text-amber-200">Elle seçmek için zaman çizelgesinde bir klip seçin.</p> : null}
      {cur ? (
        <div className="flex items-center justify-between gap-2 rounded-md border border-cyan-400/60 bg-cyan-400/10 px-2 py-1.5 text-[12px]">
          <span className="min-w-0 truncate">
            Seçili klipte: <b>{cur.label}</b>
          </span>
          <button type="button" onClick={() => onApply(null, false)} className="flex items-center gap-0.5 text-[11px] font-semibold text-cyan-700 hover:underline dark:text-cyan-200">
            <X className="h-3 w-3" /> Kaldır
          </button>
        </div>
      ) : null}
      <label className="flex h-8 items-center gap-1.5 rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-2">
        <Search className="h-3.5 w-3.5 text-[rgb(var(--color-muted))]" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Efekt ara" aria-label="Efekt ara" className="min-w-0 flex-1 bg-transparent text-[12px] outline-none" />
      </label>
      {side ? null : (
      <div className="flex flex-wrap gap-1" role="tablist" aria-label="Efekt kategorileri">
        {[{ id: 'tumu' as const, label: 'Tümü' }, ...VIDEO_EFFECT_CATEGORIES].map((c) => (
          <button key={c.id} type="button" role="tab" aria-selected={cat === c.id} onClick={() => setCat(c.id)} className={cn('rounded-full border px-2 py-0.5 text-[11px] font-semibold', cat === c.id ? 'border-cyan-400 bg-cyan-400/15 text-cyan-700 dark:text-cyan-200' : 'border-[rgb(var(--color-border))] hover:border-zinc-400')}>
            {c.label}
          </button>
        ))}
      </div>
      )}
      <div className={cn('grid gap-1.5', side ? 'grid-cols-2 2xl:grid-cols-3' : 'grid-cols-3')}>
        {list.map((e) => (
          <EffectTile key={e.id} e={e} active={current === e.id} onPick={() => hasTarget && onApply(e.id, false)} />
        ))}
      </div>
      {!list.length ? <p className="py-4 text-center text-[12px] text-[rgb(var(--color-muted))]">Eşleşen efekt yok.</p> : null}
      <button type="button" disabled={!cur || clipCount < 2} onClick={() => cur && onApply(cur.id, true)} className="rounded-md border border-[rgb(var(--color-border))] py-1.5 text-[12px] font-semibold hover:border-zinc-400 disabled:opacity-40">
        Bu efekti tüm kliplere uygula
      </button>
      <button type="button" disabled={!clipCount} onClick={() => onApply(null, true)} className="rounded-md py-1 text-[11px] font-semibold text-[rgb(var(--color-muted))] hover:underline disabled:opacity-40">
        Tüm kliplerden efektleri kaldır
      </button>
      <p className="px-0.5 text-[10px] text-[rgb(var(--color-muted))]">Küçük resimler gerçek efekt çıktısıdır. Oynatıcıdaki görünüm yaklaşıktır; dışa aktarmada gerçek efekt uygulanır.</p>
    </div>
  )
  return side ? (
    <StudioSide items={[{ id: 'tumu' as const, label: 'Tümü', count: VIDEO_EFFECTS.length }, ...VIDEO_EFFECT_CATEGORIES.map((c) => ({ id: c.id, label: c.label, count: VIDEO_EFFECTS.filter((x) => x.category === c.id).length }))]} value={cat} onChange={setCat}>
      {body}
    </StudioSide>
  ) : (
    body
  )
}

/**
 * REELS STÜDYOSU: video efekti seçimi. '' = şablonun varsayılanı · 'none' = efektsiz · kimlik = seçilen.
 * Efekt tüm videoya uygulanır (açılış efektleri yalnız ilk saniyeye).
 */
export function ReelEffectPicker({ value, templateDefault, onChange }: { value: string; templateDefault: string | null; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false)
  const [cat, setCat] = useState<'tumu' | VideoEffectCategory>('tumu')
  const def = videoEffect(templateDefault)
  const cur = value === 'none' ? null : videoEffect(value) ?? (value === '' ? def : null)
  const list = VIDEO_EFFECTS.filter((e) => cat === 'tumu' || e.category === cat)
  return (
    <section className="rounded-xl border border-[rgb(var(--color-border))] p-3">
      <button type="button" onClick={() => setOpen((x) => !x)} className="flex w-full items-center justify-between gap-2 text-left" aria-expanded={open}>
        <span className="flex items-center gap-2 text-[13px] font-bold">
          <Wand2 className="h-4 w-4" /> Efekt
        </span>
        <span className="truncate text-[12px] text-[rgb(var(--color-muted))]">
          {value === 'none' ? 'Efektsiz' : cur ? `${cur.label}${value === '' ? (def?.category === 'konu' ? ' (habere göre)' : ' (şablonun)') : ''}` : 'Efektsiz (şablonda yok)'} · {open ? 'Kapat' : 'Değiştir'}
        </span>
      </button>
      {open ? (
        <div className="mt-3 flex flex-col gap-2">
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => onChange('')} className={cn('rounded-full border px-2.5 py-1 text-[12px] font-semibold', value === '' ? 'border-cyan-500 bg-cyan-500/15' : 'border-[rgb(var(--color-border))]')}>
              {def?.category === 'konu' ? 'Habere göre' : 'Şablonun efekti'}{def ? `: ${def.label}` : ' (yok)'}
            </button>
            <button type="button" onClick={() => onChange('none')} className={cn('rounded-full border px-2.5 py-1 text-[12px] font-semibold', value === 'none' ? 'border-cyan-500 bg-cyan-500/15' : 'border-[rgb(var(--color-border))]')}>
              Efektsiz
            </button>
          </div>
          <div className="flex flex-wrap gap-1" role="tablist" aria-label="Efekt kategorileri">
            {[{ id: 'tumu' as const, label: 'Tümü' }, ...VIDEO_EFFECT_CATEGORIES].map((c) => (
              <button key={c.id} type="button" role="tab" aria-selected={cat === c.id} onClick={() => setCat(c.id)} className={cn('rounded-full border px-2 py-0.5 text-[11px] font-semibold', cat === c.id ? 'border-cyan-400 bg-cyan-400/15' : 'border-[rgb(var(--color-border))]')}>
                {c.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
            {list.map((e) => (
              <EffectTile key={e.id} e={e} active={cur?.id === e.id && value !== ''} onPick={() => onChange(e.id)} />
            ))}
          </div>
          <p className="text-[11px] text-[rgb(var(--color-muted))]">Küçük resimler gerçek efekt çıktısıdır; üzerine gelince oynar. Hassas haberde açılış / ritim efektleri uygulanmaz.</p>
        </div>
      ) : null}
    </section>
  )
}
