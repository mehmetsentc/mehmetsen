'use client'

/** KURGU V2 — «Görsel çiz»: tarif yazılır, görsel ücretsiz çizilir, projeye ve çizelgeye girer. */
import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import { Button, Field, Segmented } from '../../ui'

export type DrawStyle = 'foto' | 'cizim'
export function DrawPanel({ onDraw }: { onDraw: (prompt: string, style: DrawStyle) => Promise<boolean> }) {
  const [text, setText] = useState('')
  const [style, setStyle] = useState<DrawStyle>('foto')
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    const ok = await onDraw(text.trim(), style)
    setBusy(false)
    if (ok) setText('')
  }
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (text.trim().length >= 3 && !busy) void run() }}>
      <Field label="Ne çizilsin?" htmlFor="gorsel-tarif">
        <textarea id="gorsel-tarif" rows={4} maxLength={600} value={text} onChange={(e) => setText(e.target.value)} placeholder="Örneğin: sabah sisinde boş bir balıkçı iskelesi" className="st-input h-auto resize-y py-2 leading-relaxed" />
      </Field>
      <Segmented label="Görünüm" className="w-full [&>button]:flex-1 [&>button]:justify-center" value={style} onChange={setStyle} options={[{ id: 'foto', label: 'Fotoğraf gibi' }, { id: 'cizim', label: 'Çizim' }]} />
      <Button type="submit" variant="primary" icon={Sparkles} busy={busy} disabled={text.trim().length < 3}>{busy ? 'Çiziliyor' : 'Çiz ve ekle'}</Button>
      <p className="st-meta">Ücretsizdir. Temsilî olduğu videonun açıklamasında yazar. Gerçek kişi, olay yeri ve belge için kendi fotoğrafınızı kullanın.</p>
    </form>
  )
}
