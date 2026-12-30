'use client'

/** Müzik deposu: liste + düzenleme ve yükleme çekmeceleri. Yükleme, kaydetme, silme ReelsMusicLibrary'den gelir. */
import { useRef, useState, type RefObject } from 'react'
import { Music2, Pause, Pencil, Play, Plus, Scissors, Star, Trash2, Upload } from 'lucide-react'
import type { LibraryTrack, MusicCategoryId } from '@/lib/reels/musicModel'
import { cn } from '@/lib/utils'
import { Button, Drawer, EmptyState, ErrorState, Field, IconButton, Note, Panel, Pill, SearchInput, Skeleton, Toggle } from '../../ui'
import { Column, Columns, Fact, ReasonButton } from '../../ui/Columns'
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

type Span = '' | 'kisa' | 'orta' | 'uzun'
const SPAN: Record<Exclude<Span, ''>, [string, (ms: number) => boolean]> = { kisa: ['60 sn’den kısa', (ms) => ms < 60_000], orta: ['1–3 dakika', (ms) => ms >= 60_000 && ms <= 180_000], uzun: ['3 dakikadan uzun', (ms) => ms > 180_000] }

/** Kategori eşleştirme → parça seçimi → kural önizleme. Kural yalnız «Kuralı kaydet» ile yazılır ve hemen geri alınabilir. */
export function MusicLibraryV2(c: MusicCtl) {
  const [q, setQ] = useState('')
  const [span, setSpan] = useState<Span>('')
  const [cat, setCat] = useState<MusicCategoryId>('tum')
  const [pickedId, setPicked] = useState<string | null>(null)
  const [editId, setEditId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [saving, setSaving] = useState(false)
  const [undo, setUndo] = useState<{ track: LibraryTrack; categories: MusicCategoryId[] } | null>(null)
  const label = (id: MusicCategoryId) => c.cats.find((x) => x.id === id)?.label ?? id
  const needle = q.trim().toLocaleLowerCase('tr-TR')
  const list = (c.tracks ?? []).filter((t) => (!needle || t.name.toLocaleLowerCase('tr-TR').includes(needle)) && (!span || SPAN[span][1](t.durationMs)))
  const edit = c.tracks?.find((t) => t.id === editId) ?? null
  const picked = c.tracks?.find((t) => t.id === pickedId) ?? null
  const def = c.tracks?.find((t) => t.isDefault && t.active)
  const now = (c.tracks ?? []).filter((t) => t.active && t.categories.includes(cat))
  const bound = !!picked?.categories.includes(cat)
  // «Tüm kategoriler» ile tek kategori birlikte durmaz: kategori atanınca genel atama düşer
  const next = picked ? (bound ? picked.categories.filter((x) => x !== cat) : cat === 'tum' ? (['tum'] as MusicCategoryId[]) : [...picked.categories.filter((x) => x !== 'tum'), cat]) : []
  const reason = !picked ? 'Ortadan bir parça seçin.' : !picked.active ? 'Bu parça kapalı; önce düzenleyip kullanıma açın.' : bound && !next.length ? 'Parçanın tek kategorisi bu; önce başka kategoriye atayın.' : null
  const write = async (t: LibraryTrack, categories: MusicCategoryId[], back: typeof undo) => {
    setSaving(true)
    await c.save(t, { categories })
    setSaving(false)
    setUndo(back)
  }
  if (!c.tracks) return c.err ? <Panel><ErrorState text={c.err} onRetry={() => void c.load()} /></Panel> : <Skeleton className="h-72" />
  return (
    <div className="space-y-4">
      <SectionHead title="Müzik ve efekt arşivi" text="Önce kategorinin müziği, sonra varsayılan müzik, yoksa hazır altyapı çalar."><Button icon={Plus} onClick={() => setAdding(true)}>Müzik yükle</Button></SectionHead>
      <ErrNote text={!adding ? c.err : null} />
      <div className="st-panel flex flex-wrap gap-2 p-2">
        <SearchInput value={q} onChange={setQ} placeholder="Müzik ara" className="min-w-[180px] flex-1" />
        <select aria-label="Süre" value={span} onChange={(e) => setSpan(e.target.value as Span)} className="st-input w-48"><option value="">Bütün süreler</option>{Object.entries(SPAN).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select>
      </div>
      <Columns>
        <Column title="Kategori eşleştirme">
          <div className="st-scroll -mx-1 max-h-[calc(100dvh-420px)] min-h-[280px] space-y-1 overflow-y-auto px-1">
            {c.cats.map((x) => <button key={x.id} type="button" aria-pressed={cat === x.id} onClick={() => setCat(x.id)} className="st-row block w-full rounded-lg px-3 py-2 text-left"><span className="block text-[14px] font-semibold">{x.label}</span><span className="st-meta block">{c.countFor(x.id) ? `${c.countFor(x.id)} müzik` : 'hazır altyapı'}</span></button>)}
          </div>
        </Column>
        <Column title="Onaylı parça seç">
          {!c.tracks.length ? <EmptyState icon={Music2} title="Depoda müzik yok" text="Videolar şimdilik hazır altyapıyla çalıyor. Kendi müziğinizi yükleyip kategorilere atayabilirsiniz." action={<Button icon={Upload} onClick={() => setAdding(true)}>İlk müziği yükle</Button>} /> : !list.length ? <EmptyState compact icon={Music2} title="Eşleşen müzik yok" action={<Button size="sm" onClick={() => (setQ(''), setSpan(''))}>Süzgeçleri temizle</Button>} /> : (
            <ul className="space-y-1">
              {list.map((t) => (
                <li key={t.id} aria-current={t.id === pickedId || undefined} className="st-row st-inset flex items-center gap-3 p-2.5">
                  <button type="button" aria-label={`${t.name}: ${c.playing === t.id ? 'durdur' : 'dinle'}`} onClick={() => c.play(t)} className="st-icon-btn h-10 w-10 shrink-0 border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">{c.playing === t.id ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}</button>
                  <button type="button" aria-pressed={t.id === pickedId} onClick={() => setPicked(t.id)} className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-[14px] font-semibold">{t.name}</span>
                    <span className="st-meta block truncate">{c.fmt(t.durationMs)}, {t.categories.map(label).join(', ')}{t.origin ? `, AI: ${t.origin.provider}, ${t.origin.model}` : ''}</span>
                  </button>
                  {t.active ? null : <Pill>Kapalı</Pill>}
                  {t.isDefault ? <Pill tone="ok" className="max-sm:hidden">Varsayılan</Pill> : null}
                  <button type="button" aria-pressed={!!t.isDefault} aria-label={t.isDefault ? `${t.name}: varsayılandan çıkar` : `${t.name}: varsayılan yap`} title={t.isDefault ? 'Varsayılandan çıkar' : 'Varsayılan yap'} onClick={() => void c.save(t, { isDefault: !t.isDefault })} className="st-icon-btn"><Star className={cn(t.isDefault && 'fill-[rgb(var(--st-info))] text-[rgb(var(--st-info))]')} aria-hidden="true" /></button>
                  <IconButton icon={Pencil} label={`${t.name}: düzenle`} className="max-sm:hidden" onClick={() => setEditId(t.id)} />
                </li>
              ))}
            </ul>
          )}
        </Column>
        <Column
          title="Kural önizleme"
          sticky
          footer={(
            <div className="space-y-2">
              <ReasonButton variant="primary" busy={saving} reason={reason} onClick={() => picked && void write(picked, next, { track: picked, categories: picked.categories })}>{bound ? 'Kategoriden çıkar' : 'Kuralı kaydet'}</ReasonButton>
              {undo ? <Button busy={saving} onClick={() => void write(undo.track, undo.categories, null)} className="w-full">Son kuralı geri al</Button> : null}
            </div>
          )}
        >
          <Fact label="Kategori">{label(cat)}</Fact>
          <Fact label="Şimdi çalan">{now.length ? now.map((t) => t.name).join(', ') : def && cat !== 'tum' ? `${def.name} (varsayılan)` : 'hazır altyapı'}</Fact>
          <Fact label="Seçilen">{picked?.name ?? 'seçilmedi'}</Fact>
          <Fact label="Hak durumu" tone="warn">lisans kaydı tutulmuyor; yükleyen kişi sorumludur</Fact>
          <Fact label="Kategori varsayılanı">{def ? def.name : 'seçilmedi; listeden yıldıza basın'}</Fact>
          <Fact label="Haberde değiştirme">Reels ekranında haber başına seçilebilir</Fact>
        </Column>
      </Columns>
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
