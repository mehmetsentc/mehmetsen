'use client'

/**
 * ŞABLON BİLGİLERİ (17 Ara 2026): Dikkat Halkası, Konuşan Kişi ve Gönderi Kartı şablonlarının
 * yalnız editörün bildiği bilgileri. İki stüdyo görünümü de bunu kullanır.
 */
import { useRef } from 'react'
import { DEFAULT_RING_R, EXTRAS_FOR, type MontageExtras } from '@/lib/reels/montageExtras'

export const EXTRAS_TITLE: Record<keyof MontageExtras, string> = { ring: 'Halkanın yeri', person: 'Konuşan kişi', post: 'Gönderi metni' }
const EMPTY_POST = { author: '', handle: '', text: '', date: '' }

export function extrasKind(template: string | null | undefined): keyof MontageExtras | null {
  return (template && EXTRAS_FOR[template]) || null
}

export function TemplateExtrasFields({ kind, value, onChange, imageUrl, inputClass }: { kind: keyof MontageExtras; value: MontageExtras; onChange: (v: MontageExtras) => void; imageUrl: string | null; inputClass: string }) {
  const box = useRef<HTMLButtonElement | null>(null)
  if (kind === 'ring') {
    const ring = value.ring
    if (!imageUrl) return <p className="text-xs opacity-80">Bu haberin fotoğrafı yok; halka çizilemez. Video yalnız başlıkla hazırlanır.</p>
    const set = (x: number, y: number, r = ring?.r ?? DEFAULT_RING_R) => onChange({ ...value, ring: { x: Math.max(0, Math.min(1, x)), y: Math.max(0, Math.min(1, y)), r } })
    return (
      <div className="space-y-2">
        <button
          ref={box}
          type="button"
          aria-label="Halkanın yerini fotoğrafta işaretleyin. Ok tuşlarıyla taşıyabilirsiniz."
          className="relative block w-full cursor-crosshair overflow-hidden rounded-lg"
          onClick={(e) => {
            const b = box.current?.getBoundingClientRect()
            if (!b?.width || !b.height) return
            // klavyeyle basıldığında imleç konumu yoktur: ortadan başlar
            if (e.detail === 0) return set(ring?.x ?? 0.5, ring?.y ?? 0.5)
            set((e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height)
          }}
          onKeyDown={(e) => {
            const d = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key]
            if (!d || !ring) return
            e.preventDefault()
            set(ring.x + d[0]!, ring.y + d[1]!)
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imageUrl} alt="Haberin fotoğrafı" draggable={false} className="block h-auto w-full" />
          {ring ? <span aria-hidden="true" className="pointer-events-none absolute aspect-square -translate-x-1/2 -translate-y-1/2 border-[3px] border-[#ff2a2a]" style={{ left: `${ring.x * 100}%`, top: `${ring.y * 100}%`, width: `${ring.r * 200}%`, borderRadius: '50%' }} /> : null}
        </button>
        {ring ? (
          <>
            <label className="block text-xs">
              <span className="mb-1 block">Halka boyu</span>
              <input type="range" min={0.08} max={0.42} step={0.01} value={ring.r} onChange={(e) => set(ring.x, ring.y, Number(e.target.value))} className="w-full" />
            </label>
            <button type="button" onClick={() => onChange({ ...value, ring: undefined })} className="text-xs font-semibold underline">Halkayı kaldır</button>
          </>
        ) : (
          <p className="text-xs opacity-80">Dikkat çekmek istediğiniz ayrıntıya tıklayın. İşaretlemezseniz halka çizilmez.</p>
        )}
      </div>
    )
  }
  if (kind === 'person') {
    const p = value.person ?? { name: '', title: '' }
    const set = (n: Partial<typeof p>) => onChange({ ...value, person: { ...p, ...n } })
    return (
      <div className="space-y-2">
        <input aria-label="Konuşanın adı" value={p.name} maxLength={48} onChange={(e) => set({ name: e.target.value })} placeholder="Ad soyad" className={inputClass} />
        <input aria-label="Konuşanın unvanı" value={p.title} maxLength={70} onChange={(e) => set({ title: e.target.value })} placeholder="Unvan" className={inputClass} />
        <p className="text-xs opacity-80">Ad boşsa videoda isim gösterilmez.</p>
      </div>
    )
  }
  const p = value.post ?? EMPTY_POST
  const set = (n: Partial<typeof p>) => onChange({ ...value, post: { ...p, ...n } })
  return (
    <div className="space-y-2">
      <textarea aria-label="Gönderi metni" value={p.text} maxLength={280} rows={4} onChange={(e) => set({ text: e.target.value })} placeholder="Açıklamayı aynen yapıştırın" className={`${inputClass} !h-auto min-h-[96px] resize-y py-2`} />
      <input aria-label="Açıklamayı yapan" value={p.author} maxLength={48} onChange={(e) => set({ author: e.target.value })} placeholder="Açıklamayı yapan kurum ya da kişi" className={inputClass} />
      <div className="flex gap-2">
        <input aria-label="Hesap adı" value={p.handle} maxLength={40} onChange={(e) => set({ handle: e.target.value })} placeholder="@hesap" className={`${inputClass} min-w-0 flex-1`} />
        <input aria-label="Tarih" value={p.date} maxLength={32} onChange={(e) => set({ date: e.target.value })} placeholder="17 Aralık 2026" className={`${inputClass} min-w-0 flex-1`} />
      </div>
      <p className="text-xs opacity-80">Metin boşsa kartta haberin özeti NaHaber adıyla yer alır.</p>
    </div>
  )
}
