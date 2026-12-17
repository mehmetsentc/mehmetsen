'use client'

/** Sahnenin bilgi grafiği ile yüz/plaka gizleme düzenleyicileri. Veri biçimi ve sınırlar eski düzenleyiciyle (StoryExtras) aynıdır. */
import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Plus, Trash2, Undo2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { BlurBox, StoryScene } from '@/lib/story/storyProject'
import { emptyGraphic, GRAPHIC_HINT, GRAPHIC_ICONS, GRAPHIC_LABEL, GRAPHIC_TYPES, ICON_LABEL, type GraphicType, type StoryGraphic } from '@/lib/story/storyGraphic'
import { Button, Field, IconButton, Segmented } from '../../ui'

type Patch = (fn: (s: StoryScene) => StoryScene) => void
const swap = <T,>(xs: T[], i: number, next: Partial<T>): T[] => xs.map((x, k) => (k === i ? { ...x, ...next } : x))
const cell = 'st-input px-2'

/* ── Bilgi grafiği ── */
function Rows({ label, hint, children, add }: { label: string; hint?: string; children: ReactNode; add?: { label: string; run: () => void } | null }) {
  return (
    <div role="group" aria-label={label}>
      <span className="st-label">{label}</span>
      {hint ? <p className="st-meta mb-2">{hint}</p> : null}
      <div className="space-y-2">{children}</div>
      {add ? <Button size="sm" icon={Plus} className="mt-2" onClick={add.run}>{add.label}</Button> : null}
    </div>
  )
}

function GraphicFields({ g, set }: { g: StoryGraphic; set: (g: StoryGraphic) => void }) {
  const title = (label: string, placeholder: string) => (
    <Field label={label}>
      <input value={g.title ?? ''} maxLength={30} placeholder={placeholder} onChange={(e) => set({ ...g, title: e.target.value || null } as StoryGraphic)} className="st-input" />
    </Field>
  )
  if (g.type === 'sutun')
    return (
      <>
        {title('Bölüm başlığı', 'İsteğe bağlı')}
        <Rows label="Değerler" hint="Ad, sütunun sayısı ve ekranda yazacak değer. En büyüğü kırmızı olur." add={g.items.length < 5 ? { label: 'Değer ekle', run: () => set({ ...g, items: [...g.items, { label: '', value: 1, text: null }] }) } : null}>
          {g.items.map((b, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_60px_76px_36px] gap-1.5">
              <input value={b.label} maxLength={22} placeholder="Ad" aria-label={`${i + 1}. değerin adı`} onChange={(e) => set({ ...g, items: swap(g.items, i, { label: e.target.value }) })} className={cell} />
              <input type="number" value={b.value} min={0} step="any" aria-label={`${i + 1}. değerin sayısı`} onChange={(e) => set({ ...g, items: swap(g.items, i, { value: Math.max(0, Number(e.target.value) || 0) }) })} className={cell} />
              <input value={b.text ?? ''} maxLength={18} placeholder="₺3,8 MN" aria-label={`${i + 1}. değerin yazısı`} onChange={(e) => set({ ...g, items: swap(g.items, i, { text: e.target.value || null }) })} className={cell} />
              <IconButton icon={Trash2} label={`${i + 1}. değeri sil`} disabled={g.items.length <= 2} onClick={() => set({ ...g, items: g.items.filter((_, k) => k !== i) })} className="w-9" />
            </div>
          ))}
        </Rows>
      </>
    )
  if (g.type === 'sayi')
    return (
      <>
        {title('Bölüm başlığı', 'İsteğe bağlı')}
        <Field label="Sayı" hint="Ekranda sayarak büyür."><input value={g.value} maxLength={18} placeholder="5 milyar ₺" onChange={(e) => set({ ...g, value: e.target.value })} className="st-input" /></Field>
        <Field label="Alt yazı"><input value={g.caption ?? ''} maxLength={40} placeholder="Yaklaşık tutar" onChange={(e) => set({ ...g, caption: e.target.value || null })} className="st-input" /></Field>
      </>
    )
  if (g.type === 'akis')
    return (
      <>
        {title('Bölüm başlığı', 'İsteğe bağlı')}
        <Rows label="Adımlar" hint="Soldan sağa sırayla belirir." add={g.steps.length < 4 ? { label: 'Adım ekle', run: () => set({ ...g, steps: [...g.steps, { icon: 'kisi', label: '' }] }) } : null}>
          {g.steps.map((st, i) => (
            <div key={i} className="grid grid-cols-[112px_minmax(0,1fr)_36px] gap-1.5">
              <select value={st.icon} aria-label={`${i + 1}. adımın simgesi`} onChange={(e) => set({ ...g, steps: swap(g.steps, i, { icon: e.target.value as (typeof GRAPHIC_ICONS)[number] }) })} className="st-input pl-2">
                {GRAPHIC_ICONS.map((ic) => <option key={ic} value={ic}>{ICON_LABEL[ic]}</option>)}
              </select>
              <input value={st.label} maxLength={22} placeholder="Firma çalışanı" aria-label={`${i + 1}. adımın yazısı`} onChange={(e) => set({ ...g, steps: swap(g.steps, i, { label: e.target.value }) })} className={cell} />
              <IconButton icon={Trash2} label={`${i + 1}. adımı sil`} disabled={g.steps.length <= 2} onClick={() => set({ ...g, steps: g.steps.filter((_, k) => k !== i) })} className="w-9" />
            </div>
          ))}
        </Rows>
      </>
    )
  if (g.type === 'liste')
    return (
      <>
        {title('Belge başlığı', 'HESAP DÖKÜMÜ 2022')}
        <Rows label="Satırlar" hint="İşaretlediğiniz satırlar kırmızıyla vurgulanır." add={g.rows.length < 7 ? { label: 'Satır ekle', run: () => set({ ...g, rows: [...g.rows, { left: '', right: null, mark: false }] }) } : null}>
          {g.rows.map((r, i) => (
            <div key={i} className="grid grid-cols-[20px_minmax(0,1fr)_84px_36px] items-center gap-1.5">
              <input type="checkbox" checked={r.mark} aria-label={`${i + 1}. satırı vurgula`} onChange={(e) => set({ ...g, rows: swap(g.rows, i, { mark: e.target.checked }) })} className="st-check" />
              <input value={r.left} maxLength={26} placeholder="01.2022 Firma" aria-label={`${i + 1}. satırın yazısı`} onChange={(e) => set({ ...g, rows: swap(g.rows, i, { left: e.target.value }) })} className={cell} />
              <input value={r.right ?? ''} maxLength={16} placeholder="+₺ 900" aria-label={`${i + 1}. satırın değeri`} onChange={(e) => set({ ...g, rows: swap(g.rows, i, { right: e.target.value || null }) })} className={cell} />
              <IconButton icon={Trash2} label={`${i + 1}. satırı sil`} disabled={g.rows.length <= 2} onClick={() => set({ ...g, rows: g.rows.filter((_, k) => k !== i) })} className="w-9" />
            </div>
          ))}
        </Rows>
        <Field label="Damga" hint="İsteğe bağlı; sonda basılır."><input value={g.stamp ?? ''} maxLength={22} placeholder="MİLYONLARCA LİRA" onChange={(e) => set({ ...g, stamp: e.target.value || null })} className="st-input" /></Field>
      </>
    )
  return <p className="st-meta">Altyazıda sahnenin cümlesi görünür.</p>
}

export function GraphicTool({ scene, patch }: { scene: StoryScene; patch: Patch }) {
  const g = scene.graphic ?? null
  const set = (graphic: StoryGraphic | null) => patch((x) => ({ ...x, graphic }))
  return (
    <>
      <div>
        <select value={g?.type ?? ''} onChange={(e) => set(e.target.value ? emptyGraphic(e.target.value as GraphicType) : null)} className="st-input" aria-label="Grafik türü">
          <option value="">Yok</option>
          {GRAPHIC_TYPES.map((t) => <option key={t} value={t}>{GRAPHIC_LABEL[t]}</option>)}
        </select>
        <p className="st-meta mt-2">{g ? `${GRAPHIC_HINT[g.type]}. Sahnenin görüntüsü yerine gösterilir.` : 'Grafik seçerseniz sahnenin görüntüsü yerine gösterilir.'}</p>
      </div>
      {g ? <GraphicFields g={g} set={set} /> : null}
    </>
  )
}

/* ── Yüz ve plaka gizleme ── */
const MAX_BOXES = 6
const MODES = [{ id: 'piksel', label: 'Piksel' }, { id: 'bulanik', label: 'Bulanık' }] as const
type Drag = { x0: number; y0: number; x1: number; y1: number }
const box = (d: Drag): BlurBox => ({ x: Math.min(d.x0, d.x1), y: Math.min(d.y0, d.y1), w: Math.abs(d.x1 - d.x0), h: Math.abs(d.y1 - d.y0) })

export function BlurTool({ scene, patch, imageUrl }: { scene: StoryScene; patch: Patch; imageUrl: string }) {
  const boxes = scene.blur ?? []
  const mode = scene.blurMode ?? 'piksel'
  const [drag, setDrag] = useState<Drag | null>(null)
  const area = useRef<HTMLDivElement>(null)
  const at = (e: PointerEvent) => {
    const r = area.current!.getBoundingClientRect()
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }
  }
  return (
    <>
      <p className="st-meta">Gizlenecek yüzün, plakanın ya da kapı numarasının üzerine kutu çizin.</p>
      <div
        ref={area}
        data-blur-area=""
        className={cn('relative touch-none select-none overflow-hidden rounded-lg', boxes.length < MAX_BOXES ? 'cursor-crosshair' : 'cursor-not-allowed')}
        onPointerDown={(e) => {
          if (boxes.length >= MAX_BOXES) return
          e.currentTarget.setPointerCapture?.(e.pointerId)
          const p = at(e)
          setDrag({ x0: p.x, y0: p.y, x1: p.x, y1: p.y })
        }}
        onPointerMove={(e) => {
          if (!drag) return
          const p = at(e)
          setDrag({ ...drag, x1: p.x, y1: p.y })
        }}
        onPointerCancel={() => setDrag(null)}
        onPointerUp={() => {
          if (!drag) return
          const b = box(drag)
          setDrag(null)
          if (b.w > 0.02 && b.h > 0.02) patch((x) => ({ ...x, blur: [...(x.blur ?? []), b].slice(0, MAX_BOXES) }))
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={imageUrl} alt="Sahnenin görüntüsü" draggable={false} className="block w-full" />
        {[...boxes, ...(drag ? [box(drag)] : [])].map((b, i) => (
          <span
            key={i}
            className={cn('absolute border-2 border-[rgb(var(--color-brand))]', mode === 'bulanik' ? 'rounded-[50%] backdrop-blur-md' : 'backdrop-blur-sm')}
            style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%`, background: 'repeating-conic-gradient(rgba(255,255,255,0.18) 0 25%, rgba(0,0,0,0.25) 0 50%) 0 0 / 10px 10px' }}
          />
        ))}
      </div>
      <div className="flex items-center justify-between gap-3">
        <Segmented label="Gizleme biçimi" options={MODES} value={mode} onChange={(blurMode) => patch((x) => ({ ...x, blurMode }))} />
        <span className="st-meta shrink-0">{boxes.length} / {MAX_BOXES} kutu</span>
      </div>
      {boxes.length ? (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" icon={Undo2} onClick={() => patch((x) => ({ ...x, blur: (x.blur ?? []).slice(0, -1) }))}>Son kutuyu sil</Button>
          <Button size="sm" variant="ghost" onClick={() => patch((x) => ({ ...x, blur: [] }))}>Hepsini kaldır</Button>
        </div>
      ) : null}
    </>
  )
}
