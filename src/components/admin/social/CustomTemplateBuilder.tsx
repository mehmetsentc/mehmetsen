'use client'

/**
 * KENDİ ŞABLONUN (9 Ara 2026): sürükle-bırak şablon oluşturucu.
 * Ögeler 9:16 tuvalde fareyle / dokunarak taşınır, sağ alt köşeden boyutlanır; özellikler sağ panelde.
 * Önizleme haberin gerçek başlığı ve fotoğrafıyla çizilir; videodaki düzen aynı verilerle sunucuda çizilir.
 * Onay penceresi (confirm) kullanılmaz: silme iki adımlı düğmedir.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlignCenter, AlignLeft, AlignRight, ArrowDown, ArrowUp, Copy, Eye, EyeOff, Image as ImageIcon, Loader2, Plus, Save, Trash2, Type, X } from 'lucide-react'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { BuilderV2 } from '@/components/media-studio/views/reels/BuilderV2'
import { cn } from '@/lib/utils'
import { reelsCall } from './reelsApi'
import {
  CUSTOM_FONT_LABEL,
  CUSTOM_FONTS,
  CUSTOM_H,
  CUSTOM_KIND_LABEL,
  CUSTOM_KINDS,
  CUSTOM_LIMITS,
  CUSTOM_W,
  fillPlaceholders,
  newElement,
  safeZoneWarnings,
  sanitizeCustomTemplate,
  starterTemplate,
  type CustomElement,
  type CustomFont,
  type CustomKind,
  type CustomTemplate,
} from '@/lib/reels/customTemplate'

const VIEW_W = 324
const K = VIEW_W / CUSTOM_W
const VIEW_H = Math.round(CUSTOM_H * K)
const SNAP = 10
const CSS_FONT: Record<CustomFont, string> = {
  inter: 'Inter, system-ui, sans-serif',
  anton: 'Anton, Impact, "Arial Narrow", sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
}
const SWATCHES = ['#ffffff', '#111111', '#e31b23', '#facc15', '#16a34a', '#2563eb', '#7c3aed', '#f97316', '#0f172a', '#4fa8d8']

type Sample = { headline: string; caption: string; category: string; place: string | null; dateLabel: string; imageUrl: string | null }
type Drag = { id: string; mode: 'move' | 'resize'; px: number; py: number; x: number; y: number; w: number; h: number }

const snap = (v: number) => Math.round(v / SNAP) * SNAP
const draftId = () => `c_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`

/** Ögenin önizlemesi (tuvalde). Yazı boyu kutuya sığacak şekilde küçültülür (sunucudaki çizime yakın). */
function ElementView({ e, sample }: { e: CustomElement; sample: Sample }) {
  const text =
    e.kind === 'headline' ? sample.headline : e.kind === 'caption' ? sample.caption : e.kind === 'chip' || e.kind === 'text' ? fillPlaceholders(e.text, sample) : ''
  if (e.kind === 'photo') {
    return (
      <div
        className="h-full w-full bg-slate-600 bg-cover bg-center"
        style={{
          backgroundImage: sample.imageUrl ? `url(${sample.imageUrl})` : undefined,
          borderRadius: e.radius * K,
          outline: e.border && e.borderW ? `${Math.max(1, e.borderW * K)}px solid ${e.border}` : undefined,
        }}
      >
        {!sample.imageUrl ? <span className="flex h-full items-center justify-center text-[10px] text-white/70"><ImageIcon className="mr-1 h-3 w-3" /> Haber görseli</span> : null}
      </div>
    )
  }
  if (e.kind === 'shape') {
    return <div className="h-full w-full" style={{ background: e.color, opacity: e.opacity / 100, borderRadius: Math.min(e.radius, e.h / 2, e.w / 2) * K, outline: e.border && e.borderW ? `${Math.max(1, e.borderW * K)}px solid ${e.border}` : undefined }} />
  }
  if (e.kind === 'logo') {
    return (
      <div className="flex h-full w-full items-center justify-center" style={{ opacity: e.opacity / 100 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/icon-512.png" alt="NaHaber" className="max-h-full max-w-full object-contain" draggable={false} />
      </div>
    )
  }
  // sunucudaki gibi: kutuya sığana dek küçült (karakter genişliği ≈ 0,55 em; Anton daha dar)
  const len = Math.max(1, text.length)
  const em = e.font === 'anton' ? 0.45 : 0.55
  let px = e.size
  for (let i = 0; i < 6; i++) {
    const pad = e.bg ? px * 0.35 : 0
    const perLine = Math.max(1, Math.floor((e.w - 2 * pad) / (px * em)))
    if (Math.ceil(len / perLine) * px * 1.18 + 2 * pad <= e.h) break
    px = Math.max(14, px * 0.9)
  }
  const size = Math.max(6, px * K)
  return (
    <div className="flex h-full w-full overflow-hidden" style={{ justifyContent: e.align === 'left' ? 'flex-start' : e.align === 'right' ? 'flex-end' : 'center', alignItems: 'flex-start', opacity: e.opacity / 100 }}>
      <span
        className="max-h-full overflow-hidden leading-[1.18]"
        style={{
          fontFamily: CSS_FONT[e.font],
          fontWeight: e.font === 'anton' ? 400 : 800,
          fontSize: size,
          color: e.color,
          textAlign: e.align,
          textTransform: e.upper ? 'uppercase' : 'none',
          background: e.bg ?? undefined,
          padding: e.bg ? size * 0.35 : 0,
          borderRadius: e.bg ? e.radius * K : 0,
          textShadow: e.bg ? undefined : '0 1px 3px rgba(0,0,0,.6)',
        }}
      >
        {text || CUSTOM_KIND_LABEL[e.kind]}
      </span>
    </div>
  )
}

function ColorField({ label, value, onChange, allowNone }: { label: string; value: string | null; onChange: (v: string | null) => void; allowNone?: boolean }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[11px] font-semibold text-[rgb(var(--color-muted))]">{label}</span>
      <div className="flex flex-wrap items-center gap-1">
        {allowNone ? (
          <button type="button" onClick={() => onChange(null)} className={cn('h-5 rounded border px-1 text-[10px]', value === null ? 'border-cyan-500 bg-cyan-500/15' : 'border-[rgb(var(--color-border))]')}>
            yok
          </button>
        ) : null}
        {SWATCHES.map((c) => (
          <button key={c} type="button" aria-label={c} onClick={() => onChange(c)} className={cn('h-5 w-5 rounded border', value === c ? 'ring-2 ring-cyan-500' : 'border-black/20')} style={{ background: c }} />
        ))}
        <input type="color" value={value ?? '#000000'} onChange={(ev) => onChange(ev.target.value)} className="h-6 w-8 cursor-pointer rounded border border-[rgb(var(--color-border))] bg-transparent" aria-label={`${label} özel renk`} />
      </div>
    </div>
  )
}

function Range({ label, value, min, max, step = 1, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return (
    <label className="flex flex-col gap-0.5 text-[11px] font-semibold text-[rgb(var(--color-muted))]">
      <span className="flex justify-between">
        {label} <b className="text-[rgb(var(--color-text))]">{value}</b>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(ev) => onChange(Number(ev.target.value))} />
    </label>
  )
}

export function CustomTemplateBuilder({
  sample,
  activeId,
  onUse,
  onClose,
  onSaved,
}: {
  sample: Sample
  activeId: string | null
  onUse: (t: CustomTemplate | null) => void
  onClose: () => void
  onSaved?: (list: CustomTemplate[]) => void
}) {
  const { active: shell } = useStudioShell()
  const [list, setList] = useState<CustomTemplate[]>([])
  const [tpl, setTpl] = useState<CustomTemplate>(() => starterTemplate(draftId()))
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set())
  const [sel, setSel] = useState<string | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [safe, setSafe] = useState(true)
  const [busy, setBusy] = useState<'load' | 'save' | 'delete' | null>('load')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [armDelete, setArmDelete] = useState(false)
  const [dirty, setDirty] = useState(false)
  const canvasRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let live = true
    void reelsCall<{ templates: CustomTemplate[] }>('GET', '/api/admin/social/reels/custom-templates').then((r) => {
      if (!live) return
      setBusy(null)
      if (!r.ok) return setMsg({ ok: false, text: r.error })
      setList(r.data.templates)
      setSavedIds(new Set(r.data.templates.map((t) => t.id)))
      const cur = r.data.templates.find((t) => t.id === activeId)
      if (cur) setTpl(cur)
    })
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const selected = tpl.elements.find((e) => e.id === sel) ?? null
  const warnings = useMemo(() => safeZoneWarnings(tpl), [tpl])
  const hasPhoto = tpl.elements.some((e) => e.kind === 'photo')

  const update = useCallback((fn: (t: CustomTemplate) => CustomTemplate) => {
    setTpl((t) => fn(t))
    setDirty(true)
    setMsg(null)
  }, [])
  const patchEl = useCallback((id: string, p: Partial<CustomElement>) => update((t) => ({ ...t, elements: t.elements.map((e) => (e.id === id ? { ...e, ...p } : e)) })), [update])

  const addEl = (kind: CustomKind) => {
    if (tpl.elements.length >= CUSTOM_LIMITS.elements) return setMsg({ ok: false, text: `En çok ${CUSTOM_LIMITS.elements} öge eklenebilir` })
    if (kind === 'photo' && hasPhoto) return setMsg({ ok: false, text: 'Şablonda bir fotoğraf kutusu olabilir' })
    let n = tpl.elements.length + 1
    while (tpl.elements.some((e) => e.id === `e${n}`)) n++
    const el = newElement(kind, `e${n}`)
    // fotoğraf kutusu en alta (diğer ögeler üstünde kalsın)
    update((t) => ({ ...t, elements: kind === 'photo' ? [el, ...t.elements] : [...t.elements, el] }))
    setSel(el.id)
  }
  const removeEl = (id: string) => {
    update((t) => ({ ...t, elements: t.elements.filter((e) => e.id !== id) }))
    setSel(null)
  }
  const dupEl = (id: string) => {
    const src = tpl.elements.find((e) => e.id === id)
    if (!src || src.kind === 'photo' || tpl.elements.length >= CUSTOM_LIMITS.elements) return
    let n = tpl.elements.length + 1
    while (tpl.elements.some((e) => e.id === `e${n}`)) n++
    const copy = { ...src, id: `e${n}`, x: src.x + 30, y: src.y + 30 }
    update((t) => ({ ...t, elements: [...t.elements, copy] }))
    setSel(copy.id)
  }
  const moveLayer = (id: string, dir: -1 | 1) =>
    update((t) => {
      const i = t.elements.findIndex((e) => e.id === id)
      const j = i + dir
      if (i < 0 || j < 0 || j >= t.elements.length) return t
      const els = [...t.elements]
      ;[els[i], els[j]] = [els[j]!, els[i]!]
      return { ...t, elements: els }
    })

  // sürükle / boyutla (fare ve dokunma: pointer olayları)
  const onPointerDown = (ev: React.PointerEvent, e: CustomElement, mode: Drag['mode']) => {
    ev.stopPropagation()
    ev.preventDefault()
    ;(ev.target as HTMLElement).setPointerCapture?.(ev.pointerId)
    setSel(e.id)
    setDrag({ id: e.id, mode, px: ev.clientX, py: ev.clientY, x: e.x, y: e.y, w: e.w, h: e.h })
  }
  const onPointerMove = (ev: React.PointerEvent) => {
    if (!drag) return
    const dx = (ev.clientX - drag.px) / K
    const dy = (ev.clientY - drag.py) / K
    if (drag.mode === 'move') {
      let x = snap(drag.x + dx)
      const y = snap(drag.y + dy)
      // yatay ortaya mıknatıs
      if (Math.abs(x + drag.w / 2 - CUSTOM_W / 2) < 18) x = Math.round(CUSTOM_W / 2 - drag.w / 2)
      patchEl(drag.id, { x: Math.max(-drag.w + 40, Math.min(CUSTOM_W - 40, x)), y: Math.max(-drag.h + 20, Math.min(CUSTOM_H - 20, y)) })
    } else {
      patchEl(drag.id, { w: Math.max(40, snap(drag.w + dx)), h: Math.max(12, snap(drag.h + dy)) })
    }
  }
  const endDrag = () => setDrag(null)

  // klavye: oklar 10 px (Shift ile 50), Delete siler
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (!sel) return
      const tag = (ev.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      const st = ev.shiftKey ? 50 : 10
      const el = tpl.elements.find((e) => e.id === sel)
      if (!el) return
      const mv: Record<string, [number, number]> = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }
      if (mv[ev.key]) {
        ev.preventDefault()
        patchEl(sel, { x: el.x + mv[ev.key]![0], y: el.y + mv[ev.key]![1] })
      } else if (ev.key === 'Delete' || ev.key === 'Backspace') {
        ev.preventDefault()
        removeEl(sel)
      } else if (ev.key === 'Escape') setSel(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, tpl.elements])

  const save = async (): Promise<CustomTemplate | null> => {
    const clean = sanitizeCustomTemplate(tpl)
    if (!clean) {
      setMsg({ ok: false, text: 'Şablonda en az bir başlık ya da altyazı ögesi olmalı' })
      return null
    }
    setBusy('save')
    const r = await reelsCall<{ template: CustomTemplate; templates: CustomTemplate[] }>('POST', '/api/admin/social/reels/custom-templates', { ...clean, id: savedIds.has(clean.id) ? clean.id : undefined })
    setBusy(null)
    if (!r.ok) {
      setMsg({ ok: false, text: r.error })
      return null
    }
    setTpl(r.data.template)
    setList(r.data.templates)
    setSavedIds(new Set(r.data.templates.map((t) => t.id)))
    setDirty(false)
    setMsg({ ok: true, text: 'Kaydedildi' })
    onSaved?.(r.data.templates)
    return r.data.template
  }
  const remove = async () => {
    if (!savedIds.has(tpl.id)) {
      setTpl(starterTemplate(draftId()))
      setArmDelete(false)
      return
    }
    setBusy('delete')
    const r = await reelsCall<{ templates: CustomTemplate[] }>('DELETE', `/api/admin/social/reels/custom-templates?id=${encodeURIComponent(tpl.id)}`)
    setBusy(null)
    setArmDelete(false)
    if (!r.ok) return setMsg({ ok: false, text: r.error })
    if (activeId === tpl.id) onUse(null)
    setList(r.data.templates)
    setSavedIds(new Set(r.data.templates.map((t) => t.id)))
    onSaved?.(r.data.templates)
    setTpl(starterTemplate(draftId()))
    setMsg({ ok: true, text: 'Silindi' })
  }

  const field = 'w-full rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-2 py-1 text-[12px]'
  const bgGrad = `linear-gradient(180deg, ${tpl.bg.color1}, ${tpl.bg.color2})`
  const loadTpl = (id: string) => {
    setTpl(list.find((x) => x.id === id) ?? starterTemplate(draftId()))
    setSel(null)
    setDirty(false)
    setArmDelete(false)
  }
  const use = async () => {
    const t = dirty || !savedIds.has(tpl.id) ? await save() : tpl
    if (t) {
      onUse(t)
      onClose()
    }
  }
  const canvas = (
    <div
      ref={canvasRef}
      className="relative shrink-0 touch-none select-none overflow-hidden rounded-xl shadow-lg"
      style={{ width: VIEW_W, height: VIEW_H, background: !hasPhoto && sample.imageUrl ? `center/cover url(${sample.imageUrl})` : bgGrad }}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      {/* fotoğraf dışı «fotoğraf» zemini: karartılmış görsel */}
      {hasPhoto && tpl.backdrop === 'foto' && sample.imageUrl ? <div className="absolute inset-0 bg-cover bg-center brightness-[0.45]" style={{ backgroundImage: `url(${sample.imageUrl})` }} /> : null}
      {tpl.elements.map((e) => (
        <div
          key={e.id}
          className={cn('absolute cursor-move', sel === e.id ? cn('outline outline-2', shell ? 'outline-[rgb(var(--color-brand))]' : 'outline-cyan-400') : cn('hover:outline hover:outline-1', shell ? 'hover:outline-white/70' : 'hover:outline-cyan-300/70'))}
          style={{ left: e.x * K, top: e.y * K, width: e.w * K, height: e.h * K }}
          onPointerDown={(ev) => onPointerDown(ev, e, 'move')}
        >
          <ElementView e={e} sample={sample} />
          {sel === e.id ? (
            <span
              className={cn('absolute cursor-nwse-resize rounded-sm border-2 border-white', shell ? '-bottom-2.5 -right-2.5 h-5 w-5 bg-[rgb(var(--color-brand))]' : '-bottom-1.5 -right-1.5 h-3.5 w-3.5 bg-cyan-500')}
              onPointerDown={(ev) => onPointerDown(ev, e, 'resize')}
              aria-label="Boyutlandır"
            />
          ) : null}
        </div>
      ))}
      {safe ? (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 border-b border-dashed border-amber-300/80 bg-amber-300/10" style={{ height: 140 * K }} />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 border-t border-dashed border-amber-300/80 bg-amber-300/10" style={{ height: 300 * K }} />
          <div className="pointer-events-none absolute right-0 border-l border-dashed border-amber-300/80 bg-amber-300/10" style={{ top: 900 * K, height: 720 * K, width: 120 * K }} />
          <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-cyan-300/30" />
        </>
      ) : null}
    </div>
  )

  if (shell)
    return (
      <BuilderV2
        c={{
          tpl, list, saved: savedIds.has(tpl.id), busy, msg, dirty, selected, select: setSel, hasPhoto, warnings, safe, setSafe, update, patchEl, addEl, removeEl, dupEl, moveLayer,
          load: loadTpl, save: () => void save(), use: () => void use(), remove: () => void remove(), armDelete, setArmDelete, onClose, canvas, swatches: SWATCHES,
        }}
      />
    )

  return (
    <div className="fixed inset-0 z-[80] flex items-stretch justify-center bg-black/60 p-2 md:p-6" role="dialog" aria-modal="true" aria-label="Kendin şablon oluştur">
      <div className="flex max-h-full w-full max-w-[1180px] flex-col overflow-hidden rounded-2xl bg-[rgb(var(--color-surface,var(--color-bg)))] shadow-2xl">
        {/* üst çubuk */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[rgb(var(--color-border))] px-4 py-2.5">
          <b className="text-[15px]">Kendin şablon oluştur</b>
          <input value={tpl.name} maxLength={CUSTOM_LIMITS.name} onChange={(ev) => update((t) => ({ ...t, name: ev.target.value }))} className={cn(field, 'w-48')} aria-label="Şablon adı" />
          <select
            value={savedIds.has(tpl.id) ? tpl.id : ''}
            onChange={(ev) => {
              loadTpl(ev.target.value)
            }}
            className={cn(field, 'w-52')}
            aria-label="Kayıtlı şablonlar"
          >
            <option value="">+ Yeni şablon</option>
            {list.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          {busy === 'load' ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          <span className="ml-auto flex items-center gap-2">
            {msg ? <span className={cn('text-[12px] font-semibold', msg.ok ? 'text-emerald-600' : 'text-red-600')}>{msg.text}</span> : dirty ? <span className="text-[12px] text-amber-600">Kaydedilmedi</span> : null}
            <button type="button" onClick={() => void save()} disabled={!!busy} className="inline-flex items-center gap-1 rounded-lg bg-[rgb(var(--color-brand))] px-3 py-1.5 text-[12px] font-bold text-white disabled:opacity-50">
              {busy === 'save' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Kaydet
            </button>
            <button
              type="button"
              disabled={!!busy}
              onClick={() => void use()}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[12px] font-bold text-white disabled:opacity-50"
            >
              Bu şablonla video hazırla
            </button>
            <button type="button" onClick={onClose} className="rounded-lg p-1.5 hover:bg-black/10" aria-label="Kapat">
              <X className="h-4 w-4" />
            </button>
          </span>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-auto md:grid-cols-[190px_1fr_280px]">
          {/* sol: öge ekle */}
          <div className="flex flex-col gap-1.5 border-b border-[rgb(var(--color-border))] p-3 md:border-b-0 md:border-r">
            <span className="text-[11px] font-bold uppercase text-[rgb(var(--color-muted))]">Öge ekle</span>
            {CUSTOM_KINDS.map((k) => (
              <button key={k} type="button" onClick={() => addEl(k)} disabled={k === 'photo' && hasPhoto} className="flex items-center gap-1.5 rounded-lg border border-[rgb(var(--color-border))] px-2 py-1.5 text-left text-[12px] font-semibold hover:bg-black/5 disabled:opacity-40">
                {k === 'photo' ? <ImageIcon className="h-3.5 w-3.5" /> : k === 'shape' ? <span className="h-3 w-3.5 rounded-sm bg-current" /> : <Type className="h-3.5 w-3.5" />}
                <Plus className="h-3 w-3 opacity-60" /> {CUSTOM_KIND_LABEL[k]}
              </button>
            ))}
            <span className="mt-2 text-[11px] font-bold uppercase text-[rgb(var(--color-muted))]">Katmanlar</span>
            <div className="flex flex-col-reverse gap-1">
              {tpl.elements.map((e) => (
                <button key={e.id} type="button" onClick={() => setSel(e.id)} className={cn('truncate rounded-md px-2 py-1 text-left text-[11px]', sel === e.id ? 'bg-cyan-500/20 font-bold' : 'hover:bg-black/5')}>
                  {CUSTOM_KIND_LABEL[e.kind]}
                  {e.kind === 'chip' || e.kind === 'text' ? ` · ${e.text}` : ''}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[10px] leading-snug text-[rgb(var(--color-muted))]">
              Ögeyi sürükleyerek taşıyın, sağ alt köşedeki tutamaçla boyutlayın. Oklar 10 px (Shift: 50 px) kaydırır, Delete siler. Yazılarda {'{kategori}'} {'{yer}'} {'{tarih}'} kullanılabilir.
            </p>
          </div>

          {/* orta: tuval */}
          <div className="flex flex-col items-center gap-2 bg-[rgb(var(--color-bg))] p-3" onPointerDown={() => setSel(null)}>
            <div className="flex items-center gap-3 text-[11px]">
              <button type="button" onClick={() => setSafe((s) => !s)} className="inline-flex items-center gap-1 font-semibold" onPointerDown={(ev) => ev.stopPropagation()}>
                {safe ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />} Güvenli alan
              </button>
              <span className="text-[rgb(var(--color-muted))]">Önizleme: «{sample.headline.slice(0, 40)}{sample.headline.length > 40 ? '…' : ''}»</span>
            </div>
            {canvas}
            {warnings.length ? (
              <ul className="max-w-[340px] text-[11px] text-amber-700">
                {warnings.map((w) => (
                  <li key={w}>⚠ {w}</li>
                ))}
              </ul>
            ) : null}
          </div>

          {/* sağ: özellikler */}
          <div className="flex flex-col gap-3 border-t border-[rgb(var(--color-border))] p-3 md:border-l md:border-t-0">
            {selected ? (
              <>
                <div className="flex items-center gap-1">
                  <b className="text-[13px]">{CUSTOM_KIND_LABEL[selected.kind]}</b>
                  <span className="ml-auto flex gap-1">
                    <button type="button" title="Öne al" onClick={() => moveLayer(selected.id, 1)} className="rounded p-1 hover:bg-black/10"><ArrowUp className="h-3.5 w-3.5" /></button>
                    <button type="button" title="Arkaya al" onClick={() => moveLayer(selected.id, -1)} className="rounded p-1 hover:bg-black/10"><ArrowDown className="h-3.5 w-3.5" /></button>
                    {selected.kind !== 'photo' ? <button type="button" title="Çoğalt" onClick={() => dupEl(selected.id)} className="rounded p-1 hover:bg-black/10"><Copy className="h-3.5 w-3.5" /></button> : null}
                    <button type="button" title="Sil" onClick={() => removeEl(selected.id)} className="rounded p-1 text-red-600 hover:bg-red-500/10"><Trash2 className="h-3.5 w-3.5" /></button>
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1 text-[10px]">
                  {(['x', 'y', 'w', 'h'] as const).map((k) => (
                    <label key={k} className="flex flex-col">
                      {k === 'w' ? 'gen.' : k === 'h' ? 'yük.' : k}
                      <input type="number" value={selected[k]} onChange={(ev) => patchEl(selected.id, { [k]: Number(ev.target.value) || 0 })} className={field} />
                    </label>
                  ))}
                </div>
                {selected.kind === 'chip' || selected.kind === 'text' ? (
                  <label className="flex flex-col gap-1 text-[11px] font-semibold text-[rgb(var(--color-muted))]">
                    Yazı
                    <input value={selected.text} maxLength={CUSTOM_LIMITS.text} onChange={(ev) => patchEl(selected.id, { text: ev.target.value })} className={field} />
                  </label>
                ) : null}
                {selected.kind === 'headline' || selected.kind === 'caption' || selected.kind === 'chip' || selected.kind === 'text' ? (
                  <>
                    <label className="flex flex-col gap-1 text-[11px] font-semibold text-[rgb(var(--color-muted))]">
                      Yazı tipi
                      <select value={selected.font} onChange={(ev) => patchEl(selected.id, { font: ev.target.value as CustomFont })} className={field}>
                        {CUSTOM_FONTS.map((f) => (
                          <option key={f} value={f}>
                            {CUSTOM_FONT_LABEL[f]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Range label="Yazı boyu (en çok)" value={selected.size} min={16} max={180} onChange={(v) => patchEl(selected.id, { size: v })} />
                    <div className="flex items-center gap-1">
                      {(['left', 'center', 'right'] as const).map((a) => (
                        <button key={a} type="button" onClick={() => patchEl(selected.id, { align: a })} className={cn('rounded p-1', selected.align === a ? 'bg-cyan-500/20' : 'hover:bg-black/10')} aria-label={a}>
                          {a === 'left' ? <AlignLeft className="h-3.5 w-3.5" /> : a === 'center' ? <AlignCenter className="h-3.5 w-3.5" /> : <AlignRight className="h-3.5 w-3.5" />}
                        </button>
                      ))}
                      <label className="ml-2 flex items-center gap-1 text-[11px]">
                        <input type="checkbox" checked={selected.upper} onChange={(ev) => patchEl(selected.id, { upper: ev.target.checked })} /> BÜYÜK HARF
                      </label>
                    </div>
                    <ColorField label="Yazı rengi" value={selected.color} onChange={(v) => patchEl(selected.id, { color: v ?? '#ffffff' })} />
                    <ColorField label="Arka bant" value={selected.bg} allowNone onChange={(v) => patchEl(selected.id, { bg: v })} />
                  </>
                ) : null}
                {selected.kind === 'shape' ? <ColorField label="Renk" value={selected.color} onChange={(v) => patchEl(selected.id, { color: v ?? '#e31b23' })} /> : null}
                {selected.kind === 'photo' || selected.kind === 'shape' ? (
                  <>
                    <ColorField label="Çerçeve" value={selected.border} allowNone onChange={(v) => patchEl(selected.id, { border: v, borderW: v && !selected.borderW ? 8 : selected.borderW })} />
                    {selected.border ? <Range label="Çerçeve kalınlığı" value={selected.borderW} min={0} max={40} onChange={(v) => patchEl(selected.id, { borderW: v })} /> : null}
                  </>
                ) : null}
                {selected.kind !== 'logo' ? <Range label="Köşe yuvarlama" value={selected.radius} min={0} max={selected.kind === 'photo' ? 400 : 80} onChange={(v) => patchEl(selected.id, { radius: v })} /> : null}
                {selected.kind !== 'photo' ? <Range label="Opaklık %" value={selected.opacity} min={5} max={100} onChange={(v) => patchEl(selected.id, { opacity: v })} /> : null}
              </>
            ) : (
              <>
                <b className="text-[13px]">Şablon</b>
                <ColorField label="Zemin (üst)" value={tpl.bg.color1} onChange={(v) => update((t) => ({ ...t, bg: { ...t.bg, color1: v ?? '#101828' } }))} />
                <ColorField label="Zemin (alt)" value={tpl.bg.color2} onChange={(v) => update((t) => ({ ...t, bg: { ...t.bg, color2: v ?? '#1e293b' } }))} />
                {hasPhoto ? (
                  <label className="flex flex-col gap-1 text-[11px] font-semibold text-[rgb(var(--color-muted))]">
                    Fotoğraf kutusunun dışı
                    <select value={tpl.backdrop} onChange={(ev) => update((t) => ({ ...t, backdrop: ev.target.value as 'zemin' | 'foto' }))} className={field}>
                      <option value="zemin">Düz zemin rengi</option>
                      <option value="foto">Karartılmış fotoğraf</option>
                    </select>
                  </label>
                ) : (
                  <p className="text-[11px] text-[rgb(var(--color-muted))]">Fotoğraf kutusu yok: haber görseli tam ekran kullanılır.</p>
                )}
                <label className="flex flex-col gap-1 text-[11px] font-semibold text-[rgb(var(--color-muted))]">
                  Ses
                  <select value={tpl.audio} onChange={(ev) => update((t) => ({ ...t, audio: ev.target.value as 'voice' | 'music' }))} className={field}>
                    <option value="voice">Seslendirme + altyazı</option>
                    <option value="music">Yalnız müzik + yazı</option>
                  </select>
                </label>
                <p className="text-[11px] leading-snug text-[rgb(var(--color-muted))]">Bir ögeyi seçince özellikleri burada açılır. Sarı çizgili alanlar Reels / TikTok düğmelerinin kapladığı bölgedir.</p>
                <div className="mt-auto">
                  {armDelete ? (
                    <span className="flex gap-1">
                      <button type="button" onClick={() => void remove()} disabled={!!busy} className="rounded-lg bg-red-600 px-2 py-1 text-[12px] font-bold text-white">
                        {busy === 'delete' ? 'Siliniyor…' : 'Eminim, sil'}
                      </button>
                      <button type="button" onClick={() => setArmDelete(false)} className="rounded-lg border px-2 py-1 text-[12px]">
                        Vazgeç
                      </button>
                    </span>
                  ) : (
                    <button type="button" onClick={() => setArmDelete(true)} className="inline-flex items-center gap-1 text-[12px] text-red-600">
                      <Trash2 className="h-3.5 w-3.5" /> {savedIds.has(tpl.id) ? 'Şablonu sil' : 'Taslağı temizle'}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
