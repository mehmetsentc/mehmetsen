'use client'

/** Müzik deposu: liste + düzenleme ve yükleme çekmeceleri. Yükleme, kaydetme, silme ReelsMusicLibrary'den gelir. */
import { useRef, useState, type RefObject } from 'react'
import { Music2, Pause, Pencil, Play, Plus, Scissors, Star, Trash2, Upload } from 'lucide-react'
import type { LibraryTrack, MusicCategoryId } from '@/lib/reels/musicModel'
import { cn } from '@/lib/utils'
import { Button, Drawer, EmptyState, ErrorState, Field, IconButton, Note, Panel, Pill, SearchInput, Skeleton, Toggle } from '../../ui'
import { ErrNote, SectionHead } from './voiceBits'

type Cat = { id: MusicCategoryId; label: string }
export interface MusicCtl {
  tracks: LibraryTrack[] | null
  cats: Cat[]
  err: string | null
  load: () => Promise<void>
  countFor: (id: MusicCategoryId) => number
  fmt: (ms: number) => string
  playing: string | null
  play: (t: LibraryTrack) => void
  save: (t: LibraryTrack, patch: Partial<Pick<LibraryTrack, 'name' | 'volume' | 'categories' | 'active' | 'isDefault'>>) => Promise<void>
  remove: (t: LibraryTrack) => Promise<boolean>
  up: {
    file: File | null
    localUrl: string | null
    audio: RefObject<HTMLAudioElement | null>
    pick: (f: File | null) => void
    name: string
    setName: (s: string) => void
    startS: number
    setStartS: (n: number) => void
    volume: number
    setVolume: (n: number) => void
    cats: MusicCategoryId[]
    setCats: (v: MusicCategoryId[]) => void
    pct: number | null
    busy: boolean
    add: () => Promise<boolean>
  }
}

function Cats({ cats, value, onChange }: { cats: Cat[]; value: MusicCategoryId[]; onChange: (v: MusicCategoryId[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Kategoriler">
      {cats.map((x) => {
        const on = value.includes(x.id)
        return <button key={x.id} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((y) => y !== x.id) : [...value, x.id])} className="st-chip h-9">{x.label}</button>
      })}
    </div>
  )
}
const pctOf = (n: number) => `%${Math.round(n * 100)}`

export function MusicLibraryV2(c: MusicCtl) {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const [editId, setEditId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const label = (id: MusicCategoryId) => c.cats.find((x) => x.id === id)?.label ?? id
  const needle = q.trim().toLocaleLowerCase('tr-TR')
  const list = (c.tracks ?? []).filter((t) => (!needle || t.name.toLocaleLowerCase('tr-TR').includes(needle)) && (!cat || t.categories.includes(cat as MusicCategoryId)))
  const edit = c.tracks?.find((t) => t.id === editId) ?? null
  const def = c.tracks?.find((t) => t.isDefault && t.active)
  const add = <Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>Müzik yükle</Button>
  return (
    <div className="space-y-4">
      <SectionHead title="Müzik deposu" text="Videoda müzik seçilmezse önce kategorinin müziği, sonra varsayılan müzik, yoksa hazır altyapı çalar.">{add}</SectionHead>
      <ErrNote text={c.tracks && !adding ? c.err : null} />
      {!c.tracks ? (c.err ? <Panel><ErrorState text={c.err} onRetry={() => void c.load()} /></Panel> : <Skeleton className="h-72" />) : c.tracks.length === 0 ? (
        <Panel><EmptyState icon={Music2} title="Depoda müzik yok" text="Videolar şimdilik hazır altyapıyla çalıyor. Kendi müziğinizi yükleyip kategorilere atayabilirsiniz." action={<Button icon={Upload} onClick={() => setAdding(true)}>İlk müziği yükle</Button>} /></Panel>
      ) : (
        <Panel bodyClassName="p-0">
          <div className="flex flex-wrap gap-3 border-b border-[rgb(var(--color-border))] p-4">
            <SearchInput value={q} onChange={setQ} placeholder="Müzik ara" className="min-w-[180px] flex-1" />
            <select aria-label="Kategori" value={cat} onChange={(e) => setCat(e.target.value)} className="st-input sm:w-60">
              <option value="">Bütün kategoriler</option>
              {c.cats.map((x) => <option key={x.id} value={x.id}>{x.label}: {c.countFor(x.id) ? `${c.countFor(x.id)} müzik` : 'hazır altyapı'}</option>)}
            </select>
          </div>
          {def ? null : <Note className="m-4 mb-0">Varsayılan müzik seçilmemiş. Listeden yıldıza basarak seçebilirsiniz.</Note>}
          {list.length ? (
            <ul className="divide-y divide-[rgb(var(--border-subtle))]">
              {list.map((t) => (
                <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                  <button type="button" aria-label={`${t.name}: ${c.playing === t.id ? 'durdur' : 'dinle'}`} onClick={() => c.play(t)} className={cn('st-icon-btn h-10 w-10 shrink-0 border border-[rgb(var(--color-border))]', c.playing === t.id && 'border-[rgb(var(--color-brand))] text-[rgb(var(--st-brand-ink))]')}>{c.playing === t.id ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}</button>
                  <button type="button" onClick={() => setEditId(t.id)} className="min-w-0 flex-1 text-left">
                    <span className={cn('block truncate text-[14px] font-semibold', t.active ? 'text-[rgb(var(--color-text))]' : 'text-[rgb(var(--color-muted))]')}>{t.name}</span>
                    <span className="st-meta block truncate">{c.fmt(t.durationMs)}, {t.categories.map(label).join(', ')}</span>
                  </button>
                  {t.active ? null : <Pill>Kapalı</Pill>}
                  {t.isDefault ? <Pill tone="ok" className="max-sm:hidden">Varsayılan</Pill> : null}
                  <button type="button" aria-pressed={!!t.isDefault} aria-label={t.isDefault ? `${t.name}: varsayılandan çıkar` : `${t.name}: varsayılan yap`} title={t.isDefault ? 'Varsayılandan çıkar' : 'Varsayılan yap'} onClick={() => void c.save(t, { isDefault: !t.isDefault })} className="st-icon-btn"><Star className={cn(t.isDefault && 'fill-[rgb(var(--color-brand))] text-[rgb(var(--color-brand))]')} aria-hidden="true" /></button>
                  <IconButton icon={Pencil} label={`${t.name}: düzenle`} className="max-sm:hidden" onClick={() => setEditId(t.id)} />
                </li>
              ))}
            </ul>
          ) : <EmptyState compact icon={Music2} title="Eşleşen müzik yok" />}
        </Panel>
      )}
      <Drawer open={!!edit} onClose={() => setEditId(null)} title="Müziği düzenle">{edit ? <EditTrack key={edit.id} c={c} t={edit} onGone={() => setEditId(null)} /> : null}</Drawer>
      <Drawer open={adding} onClose={() => setAdding(false)} title="Müzik yükle" footer={<Button variant="primary" busy={c.up.busy} disabled={!c.up.file} onClick={() => void c.up.add().then((ok) => ok && setAdding(false))}>{c.up.pct != null ? `Yükleniyor ${c.up.pct}%` : c.up.busy ? 'İşleniyor' : 'Depoya ekle'}</Button>}>
        <UploadForm c={c} />
      </Drawer>
    </div>
  )
}

function EditTrack({ c, t, onGone }: { c: MusicCtl; t: LibraryTrack; onGone: () => void }) {
  const [vol, setVol] = useState(t.volume)
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const keep = () => vol !== t.volume && void c.save(t, { volume: vol })
  return (
    <div className="space-y-5">
      <Field label="Ad"><input className="st-input" defaultValue={t.name} onBlur={(e) => e.target.value.trim() && e.target.value !== t.name && void c.save(t, { name: e.target.value })} /></Field>
      <div><span className="st-label">Kategoriler</span><Cats cats={c.cats} value={t.categories} onChange={(v) => void c.save(t, { categories: v.length ? v : ['tum'] })} /></div>
      <Field label={`Konuşmanın altındaki ses ${pctOf(vol)}`}><input type="range" className="st-range" min={0.3} max={1.6} step={0.05} value={vol} onChange={(e) => setVol(Number(e.target.value))} onPointerUp={keep} onKeyUp={keep} onBlur={keep} /></Field>
      <div className="space-y-1">
        <Toggle checked={t.active} onChange={(v) => void c.save(t, { active: v })} label="Kullanımda" />
        <Toggle checked={!!t.isDefault} onChange={(v) => void c.save(t, { isDefault: v })} label="Varsayılan müzik" />
      </div>
      <p className="st-meta">Değişiklikler hemen kaydedilir.</p>
      <ErrNote text={c.err} />
      <div className="border-t border-[rgb(var(--color-border))] pt-4">
        {sure ? (
          <Note tone="err"><p>Müzik depodan kalıcı olarak silinir, geri alınamaz.</p><div className="mt-3 flex gap-2"><Button size="sm" variant="danger" busy={busy} onClick={() => (setBusy(true), void c.remove(t).then((ok) => (setBusy(false), ok && onGone())))}>Kalıcı sil</Button><Button size="sm" onClick={() => setSure(false)}>Vazgeç</Button></div></Note>
        ) : <Button variant="danger" icon={Trash2} onClick={() => setSure(true)}>Depodan sil</Button>}
      </div>
    </div>
  )
}

function UploadForm({ c }: { c: MusicCtl }) {
  const { up } = c
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="space-y-5">
      <input ref={input} type="file" accept="audio/*,.mp3,.m4a,.wav" aria-label="Müzik dosyası" className="hidden" onChange={(e) => up.pick(e.target.files?.[0] ?? null)} />
      {up.file && up.localUrl ? (
        <>
          <div>
            <div className="mb-2 flex items-center justify-between gap-2"><span className="st-label mb-0 truncate">{up.file.name}</span><Button size="sm" variant="ghost" disabled={up.busy} onClick={() => input.current?.click()}>Değiştir</Button></div>
            {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
            <audio ref={up.audio} src={up.localUrl} controls className="w-full" />
          </div>
          <div className="flex items-end gap-3">
            <Field label="Başlangıç (saniye)" className="w-36"><input type="number" min={0} step={0.5} value={up.startS} onChange={(e) => up.setStartS(Math.max(0, Number(e.target.value) || 0))} className="st-input" /></Field>
            <Button icon={Scissors} onClick={() => up.setStartS(Math.round((up.audio.current?.currentTime ?? 0) * 10) / 10)}>Dinlenen yerden başlat</Button>
          </div>
          <Field label="Ad"><input value={up.name} onChange={(e) => up.setName(e.target.value)} className="st-input" /></Field>
          <div><span className="st-label">Kategoriler</span><Cats cats={c.cats} value={up.cats} onChange={up.setCats} /><p className="st-meta mt-1.5">Seçmezseniz bütün kategorilerde kullanılır.</p></div>
          <Field label={`Konuşmanın altındaki ses ${pctOf(up.volume)}`}><input type="range" className="st-range" min={0.3} max={1.6} step={0.05} value={up.volume} onChange={(e) => up.setVolume(Number(e.target.value))} /></Field>
        </>
      ) : (
        <button type="button" onClick={() => input.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => (e.preventDefault(), up.pick(e.dataTransfer.files?.[0] ?? null))} className="flex min-h-[160px] w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[rgb(var(--border-strong))] px-4 text-center hover:bg-[rgb(var(--color-surface))]">
          <Upload className="h-6 w-6 text-[rgb(var(--color-muted))]" aria-hidden="true" />
          <span className="text-[14px] font-semibold">Müzik dosyası seçin</span>
          <span className="st-meta">MP3, M4A ya da WAV; en çok 5 dakikası kaydedilir</span>
        </button>
      )}
      <ErrNote text={c.err} />
      <p className="st-meta">Yalnız kullanım hakkına sahip olduğunuz müzikleri yükleyin.</p>
    </div>
  )
}
