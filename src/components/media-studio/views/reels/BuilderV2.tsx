'use client'

/** Şablon oluşturucu: öge ekle ve katmanlar · tuval · özellikler. Sürükleme ve kayıt mantığı CustomTemplateBuilder'dadır. */
import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AlignCenter, AlignLeft, AlignRight, ArrowDown, ArrowUp, Clapperboard, Copy, Image as ImageIcon, Layers, Plus, Save, Square, Trash2, Type, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { CUSTOM_FONT_LABEL, CUSTOM_FONTS, CUSTOM_KIND_LABEL, CUSTOM_KINDS, CUSTOM_LIMITS, type CustomElement, type CustomFont, type CustomKind, type CustomTemplate } from '@/lib/reels/customTemplate'
import { Button, Field, IconButton, Note, Segmented, Toggle } from '../../ui'

export interface BuilderCtl {
  tpl: CustomTemplate
  list: CustomTemplate[]
  saved: boolean
  busy: 'load' | 'save' | 'delete' | null
  msg: { ok: boolean; text: string } | null
  dirty: boolean
  selected: CustomElement | null
  select: (id: string | null) => void
  hasPhoto: boolean
  warnings: string[]
  safe: boolean
  setSafe: (v: boolean) => void
  update: (fn: (t: CustomTemplate) => CustomTemplate) => void
  patchEl: (id: string, p: Partial<CustomElement>) => void
  addEl: (k: CustomKind) => void
  removeEl: (id: string) => void
  dupEl: (id: string) => void
  moveLayer: (id: string, d: -1 | 1) => void
  load: (id: string) => void
  save: () => void
  use: () => void
  remove: () => void
  armDelete: boolean
  setArmDelete: (v: boolean) => void
  onClose: () => void
  canvas: ReactNode
  swatches: string[]
}

function Color({ label, value, onChange, none, swatches }: { label: string; value: string | null; onChange: (v: string | null) => void; none?: boolean; swatches: string[] }) {
  return (
    <div>
      <span className="st-label">{label}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        {none ? <button type="button" aria-pressed={value === null} onClick={() => onChange(null)} className="st-chip !px-2">Yok</button> : null}
        {swatches.map((s) => <button key={s} type="button" aria-label={`${label} ${s}`} aria-pressed={value === s} onClick={() => onChange(s)} className={cn('h-8 w-8 rounded-md border border-[rgb(var(--border-strong))]', value === s && 'ring-2 ring-[rgb(var(--color-brand))] ring-offset-1 ring-offset-[rgb(var(--color-card))]')} style={{ background: s }} />)}
        <input type="color" aria-label={`${label}, özel renk`} value={value ?? '#000000'} onChange={(e) => onChange(e.target.value)} className="h-8 w-10 cursor-pointer rounded-md border border-[rgb(var(--border-strong))] bg-transparent" />
      </div>
    </div>
  )
}
function Range({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return <label className="block"><span className="st-label flex justify-between"><span>{label}</span><span className="tabular-nums">{value}</span></span><input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="st-range w-full" /></label>
}

function Props({ c }: { c: BuilderCtl }) {
  const e = c.selected
  const S = c.swatches
  if (!e)
    return (
      <div className="space-y-4 p-4">
        <Field label="Şablon adı"><input value={c.tpl.name} maxLength={CUSTOM_LIMITS.name} onChange={(ev) => c.update((t) => ({ ...t, name: ev.target.value }))} className="st-input" /></Field>
        <Field label="Ses"><select value={c.tpl.audio} onChange={(ev) => c.update((t) => ({ ...t, audio: ev.target.value as 'voice' | 'music' }))} className="st-input"><option value="voice">Seslendirme ve altyazı</option><option value="music">Yalnız müzik ve yazı</option></select></Field>
        {c.hasPhoto ? <Field label="Fotoğraf kutusunun dışı"><select value={c.tpl.backdrop} onChange={(ev) => c.update((t) => ({ ...t, backdrop: ev.target.value as 'zemin' | 'foto' }))} className="st-input"><option value="zemin">Düz zemin rengi</option><option value="foto">Karartılmış fotoğraf</option></select></Field> : <p className="st-meta">Fotoğraf kutusu yok; haber görseli tam ekran kullanılır.</p>}
        <Color label="Zemin, üst" swatches={S} value={c.tpl.bg.color1} onChange={(v) => c.update((t) => ({ ...t, bg: { ...t.bg, color1: v ?? '#101828' } }))} />
        <Color label="Zemin, alt" swatches={S} value={c.tpl.bg.color2} onChange={(v) => c.update((t) => ({ ...t, bg: { ...t.bg, color2: v ?? '#1e293b' } }))} />
        {c.armDelete ? <Note tone="warn"><p>{c.saved ? `«${c.tpl.name}» kalıcı olarak silinecek.` : 'Taslaktaki değişiklikler silinecek.'}</p><div className="mt-2 flex gap-2"><Button size="sm" variant="danger" busy={c.busy === 'delete'} onClick={c.remove}>{c.saved ? 'Sil' : 'Temizle'}</Button><Button size="sm" variant="ghost" onClick={() => c.setArmDelete(false)}>Vazgeç</Button></div></Note> : <Button size="sm" variant="ghost" icon={Trash2} onClick={() => c.setArmDelete(true)}>{c.saved ? 'Şablonu sil' : 'Taslağı temizle'}</Button>}
      </div>
    )
  const set = (p: Partial<CustomElement>) => c.patchEl(e.id, p)
  const text = e.kind === 'headline' || e.kind === 'caption' || e.kind === 'chip' || e.kind === 'text'
  return (
    <div className="space-y-4 p-4">
      <div className="flex items-center justify-between"><h3 className="st-h3">{CUSTOM_KIND_LABEL[e.kind]}</h3><span className="flex"><IconButton icon={ArrowUp} label="Öne al" onClick={() => c.moveLayer(e.id, 1)} /><IconButton icon={ArrowDown} label="Arkaya al" onClick={() => c.moveLayer(e.id, -1)} />{e.kind !== 'photo' ? <IconButton icon={Copy} label="Çoğalt" onClick={() => c.dupEl(e.id)} /> : null}<IconButton icon={Trash2} label="Ögeyi sil" onClick={() => c.removeEl(e.id)} /></span></div>
      {e.kind === 'chip' || e.kind === 'text' ? <Field label="Yazı" hint="{kategori}, {yer} ve {tarih} haberden doldurulur."><input value={e.text} maxLength={CUSTOM_LIMITS.text} onChange={(ev) => set({ text: ev.target.value })} className="st-input" /></Field> : null}
      {text ? (
        <>
          <Field label="Yazı tipi"><select value={e.font} onChange={(ev) => set({ font: ev.target.value as CustomFont })} className="st-input">{CUSTOM_FONTS.map((f) => <option key={f} value={f}>{CUSTOM_FONT_LABEL[f]}</option>)}</select></Field>
          <Range label="En büyük yazı boyu" value={e.size} min={16} max={180} onChange={(size) => set({ size })} />
          <Segmented label="Hizalama" options={[{ id: 'left', label: 'Sol', icon: AlignLeft }, { id: 'center', label: 'Orta', icon: AlignCenter }, { id: 'right', label: 'Sağ', icon: AlignRight }]} value={e.align} onChange={(align) => set({ align })} className="w-full [&>button]:flex-1 [&>button]:justify-center" />
          <Toggle label="Büyük harf" checked={e.upper} onChange={(upper) => set({ upper })} />
          <Color label="Yazı rengi" swatches={S} value={e.color} onChange={(v) => set({ color: v ?? '#ffffff' })} />
          <Color label="Arka bant" none swatches={S} value={e.bg} onChange={(bg) => set({ bg })} />
        </>
      ) : null}
      {e.kind === 'shape' ? <Color label="Renk" swatches={S} value={e.color} onChange={(v) => set({ color: v ?? '#e31b23' })} /> : null}
      {e.kind === 'photo' || e.kind === 'shape' ? <><Color label="Çerçeve" none swatches={S} value={e.border} onChange={(v) => set({ border: v, borderW: v && !e.borderW ? 8 : e.borderW })} />{e.border ? <Range label="Çerçeve kalınlığı" value={e.borderW} min={0} max={40} onChange={(borderW) => set({ borderW })} /> : null}</> : null}
      {e.kind !== 'logo' ? <Range label="Köşe yuvarlama" value={e.radius} min={0} max={e.kind === 'photo' ? 400 : 80} onChange={(radius) => set({ radius })} /> : null}
      {e.kind !== 'photo' ? <Range label="Opaklık" value={e.opacity} min={5} max={100} onChange={(opacity) => set({ opacity })} /> : null}
      <details><summary className="cursor-pointer text-[14px] font-medium">Konum ve boyut</summary><div className="mt-2 grid grid-cols-2 gap-2">{([['x', 'Yatay'], ['y', 'Dikey'], ['w', 'Genişlik'], ['h', 'Yükseklik']] as const).map(([k, l]) => <Field key={k} label={l}><input type="number" value={e[k]} onChange={(ev) => set({ [k]: Number(ev.target.value) || 0 })} className="st-input" /></Field>)}</div></details>
    </div>
  )
}

export function BuilderV2({ c }: { c: BuilderCtl }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    box.current?.focus()
    return () => before?.focus?.()
  }, [])
  return createPortal(
    <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Şablon oluştur" className="fixed inset-0 z-[80] flex flex-col bg-[rgb(var(--color-bg))] text-[rgb(var(--color-text))] outline-none">
      <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-4 py-3">
        <h2 className="st-h2 mr-2 max-sm:flex-1">Şablon oluştur</h2>
        <IconButton icon={X} label="Kapat" onClick={c.onClose} className="sm:order-last" />
        <select aria-label="Kayıtlı şablonlar" value={c.saved ? c.tpl.id : ''} onChange={(e) => c.load(e.target.value)} className="st-input !w-56 max-sm:!w-full"><option value="">Yeni şablon</option>{c.list.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        <span role="status" className={cn('st-meta min-w-0 flex-1 truncate', c.msg && !c.msg.ok && '!text-[rgb(var(--st-err))]')}>{c.msg ? c.msg.text : c.dirty ? 'Kaydedilmedi' : ''}</span>
        <Button icon={Save} busy={c.busy === 'save'} disabled={!!c.busy} onClick={c.save}>Kaydet</Button>
        <Button variant="primary" icon={Clapperboard} disabled={!!c.busy} onClick={c.use}>Bu şablonu kullan</Button>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[240px_minmax(0,1fr)_320px] lg:overflow-hidden">
        <aside aria-label="Ögeler" className="st-scroll border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4 max-lg:border-b lg:overflow-y-auto lg:border-r">
          <h3 className="st-h3 mb-2">Öge ekle</h3>
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-4 lg:grid-cols-1">{CUSTOM_KINDS.map((k) => { const I = k === 'photo' || k === 'logo' ? ImageIcon : k === 'shape' ? Square : Type; return <button key={k} type="button" disabled={k === 'photo' && c.hasPhoto} onClick={() => c.addEl(k)} className="st-menu-item disabled:opacity-45"><I aria-hidden="true" /><span className="min-w-0 flex-1 truncate text-left">{CUSTOM_KIND_LABEL[k]}</span><Plus aria-hidden="true" /></button> })}</div>
          <h3 className="st-h3 mb-2 mt-5 flex items-center gap-2"><Layers className="h-4 w-4" aria-hidden="true" />Katmanlar</h3>
          <div className="flex flex-col-reverse gap-1">{c.tpl.elements.map((e) => <button key={e.id} type="button" aria-pressed={c.selected?.id === e.id} onClick={() => c.select(e.id)} className={cn('st-menu-item', c.selected?.id === e.id && '!bg-[rgb(var(--st-brand-soft))] !text-[rgb(var(--st-brand-ink))]')}><span className="truncate">{CUSTOM_KIND_LABEL[e.kind]}{e.kind === 'chip' || e.kind === 'text' ? ` · ${e.text}` : ''}</span></button>)}</div>
        </aside>
        <section aria-label="Önizleme" className="st-scroll flex flex-col items-center gap-3 overflow-y-auto p-4" onPointerDown={() => c.select(null)}>
          <div onPointerDown={(e) => e.stopPropagation()}><Toggle label="Güvenli alanı göster" checked={c.safe} onChange={c.setSafe} /></div>
          {c.canvas}
          {c.warnings.map((w) => <Note key={w} tone="warn">{w}</Note>)}
          <p className="st-meta text-center">Sürükleyerek taşıyın, köşeden boyutlayın. Ok tuşları kaydırır, Delete siler.</p>
        </section>
        <aside aria-label="Özellikler" className="st-scroll border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] max-lg:border-t lg:overflow-y-auto lg:border-l"><Props c={c} /></aside>
      </div>
    </div>,
    document.body,
  )
}
