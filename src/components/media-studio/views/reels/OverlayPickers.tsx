'use client'

/** Görüntü efekti ve çıkartma seçimi: satır + aranabilir pencere. Veri, Kurgu ve Reels motorunun kendi kataloğudur. */
import { useState } from 'react'
import { Ban, Check, SearchX, Sparkles, WandSparkles } from 'lucide-react'
import { StickerCanvas } from '@/components/admin/video/StickerPanel'
import { useTextPresetFonts } from '@/components/admin/video/TextPresetPanel'
import { VIDEO_EFFECTS, VIDEO_EFFECT_CATEGORIES, effectPreviewUrl, videoEffect } from '@/lib/edit/videoEffects'
import { STICKERS, STICKER_CATEGORIES, sticker } from '@/lib/edit/stickers'
import { foldTr } from '@/lib/reels/templateGallery'
import { Button, Drawer, EmptyState, SearchInput, Thumb } from '../../ui'

interface Props {
  value: string
  /** Otomatikte kullanılacak olan; yoksa null */
  auto: string | null
  onChange: (v: string) => void
}
const KIND = { vurus: 'Açılışta', ritim: 'Aralıklı', surekli: 'Sürekli' } as const

function Row({ text, auto, onOpen, onReset }: { text: string; auto: boolean; onOpen: () => void; onReset: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="min-w-0 flex-1 truncate text-[14px]">{text}</span>
      {auto ? null : <Button size="sm" variant="ghost" onClick={onReset}>Otomatik</Button>}
      <Button size="sm" onClick={onOpen}>Değiştir</Button>
    </div>
  )
}
export const effectText = (v: string, auto: string | null) => (v === 'none' ? 'Efektsiz' : v ? videoEffect(v)?.label ?? v : auto ? `Otomatik: ${videoEffect(auto)?.label ?? auto}` : 'Yok')
export const stickerText = (v: string, auto: string | null) => (v === 'none' ? 'Çıkartmasız' : v ? sticker(v)?.label ?? v : auto ? `Otomatik: ${sticker(auto)?.label ?? auto}` : 'Yok')

function Picker<T extends { id: string; label: string }>({ open, onClose, title, items, cats, catOf, hay, value, auto, onChange, none, tile }: { open: boolean; onClose: () => void; title: string; items: readonly T[]; cats: ReadonlyArray<{ id: string; label: string }>; catOf: (t: T) => string; hay: (t: T) => string; value: string; auto: string | null; onChange: (v: string) => void; none: string; tile: (t: T) => React.ReactNode }) {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const f = foldTr(q)
  const list = items.filter((t) => (!cat || catOf(t) === cat) && (!f || foldTr(hay(t)).includes(f)))
  const pick = (v: string) => (onChange(v), onClose())
  return (
    <Drawer open={open} onClose={onClose} title={title} width={640}>
      <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_200px]">
        <SearchInput value={q} onChange={setQ} placeholder="Ara" label={`${title}: ara`} />
        <select aria-label="Kategori" value={cat} onChange={(e) => setCat(e.target.value)} className="st-input">
          <option value="">Bütün kategoriler</option>
          {cats.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <button type="button" aria-pressed={!value} onClick={() => pick('')} className="st-chip !h-10"><Sparkles className="h-4 w-4" aria-hidden="true" />{auto ? 'Otomatik' : 'Şablonun kendisi'}</button>
        <button type="button" aria-pressed={value === 'none'} onClick={() => pick('none')} className="st-chip !h-10"><Ban className="h-4 w-4" aria-hidden="true" />{none}</button>
      </div>
      {list.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-3">
          {list.map((t) => (
            <button key={t.id} type="button" aria-pressed={value === t.id} onClick={() => pick(t.id)} className="st-tile relative flex flex-col justify-start">
              {tile(t)}
              <span className="block truncate p-2 text-[13px] font-semibold">{t.label}</span>
              {value === t.id ? <Check aria-hidden="true" className="absolute right-1.5 top-1.5 h-5 w-5 rounded-full bg-[rgb(var(--color-brand))] p-1 text-white" /> : null}
            </button>
          ))}
        </div>
      ) : (
        <EmptyState compact icon={SearchX} title="Sonuç yok" text="Başka bir kelime ya da kategori deneyin." />
      )}
    </Drawer>
  )
}

export function EffectPickerV2({ value, auto, onChange }: Props) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Row text={effectText(value, auto)} auto={!value} onOpen={() => setOpen(true)} onReset={() => onChange('')} />
      <Picker open={open} onClose={() => setOpen(false)} title="Görüntü efekti" items={VIDEO_EFFECTS} cats={VIDEO_EFFECT_CATEGORIES} catOf={(t) => t.category} hay={(t) => `${t.label} ${t.desc}`} value={value} auto={auto} onChange={onChange} none="Efektsiz" tile={(t) => (
        <Thumb src={effectPreviewUrl(t.id, 'jpg')} icon={WandSparkles} className="aspect-[9/16] w-full"><span className="absolute bottom-1.5 left-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[12px] font-medium text-white">{KIND[t.kind]}</span></Thumb>
      )} />
    </>
  )
}
export function StickerPickerV2({ value, auto, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const fonts = useTextPresetFonts()
  return (
    <>
      <Row text={stickerText(value, auto)} auto={!value} onOpen={() => setOpen(true)} onReset={() => onChange('')} />
      <Picker open={open} onClose={() => setOpen(false)} title="Çıkartma" items={STICKERS} cats={STICKER_CATEGORIES} catOf={(t) => t.category} hay={(t) => `${t.label} ${t.tags ?? ''}`} value={value} auto={auto} onChange={onChange} none="Çıkartmasız" tile={(t) => (
        <span className="st-media aspect-square w-full"><StickerCanvas id={t.id} size={Math.min(60, 92 / (t.w / 100))} fontsReady={fonts} /></span>
      )} />
    </>
  )
}
