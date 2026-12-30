'use client'

/** AI Araçları ekranlarının ortak küçük parçaları: kapanır bölüm, ses ve kişi seçimi, dosya alanı. Veri çekmez. */
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, Film, Grid2X2, Trash2, Upload, UserRound } from 'lucide-react'
import { cn } from '@/lib/utils'
import { FOLDER_COLORS, type FolderColor } from '@/lib/media/projectFolders'
import { Button, Drawer, EmptyState, Field, IconButton, SearchInput, Segmented, Thumb } from '../../ui'

export type Voice = { id: string; name: string; gender: 'kadin' | 'erkek' }
export type Avatar = { id: string; name: string; look: string; url: string }
export type Character = { id: string; name: string; role: string; path: string; url: string }

/** Az kullanılan ayarlar: varsayılan kapalı. */
export function Fold({ title, hint, children, open }: { title: string; hint?: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group border-t border-[rgb(var(--color-border))]">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 text-[14px] font-semibold text-[rgb(var(--color-text))] [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">{title}{hint ? <span className="st-meta ml-2 font-normal">{hint}</span> : null}</span>
        <ChevronDown className="h-[18px] w-[18px] text-[rgb(var(--color-muted))] transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="space-y-4 pb-4">{children}</div>
    </details>
  )
}

export function VoiceSelect({ value, onChange, voices, base = 'Hazır Türkçe ses', label = 'Ses' }: { value: string; onChange: (v: string) => void; voices: readonly Voice[]; base?: string; label?: string }) {
  return (
    <Field label={label} hint={voices.length ? undefined : 'Onaylanan klon sesler de bu listede görünür.'}>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="st-input">
        <option value="">{base}</option>
        {voices.map((v) => <option key={v.id} value={v.id}>{v.name} (klon, {v.gender === 'kadin' ? 'kadın' : 'erkek'})</option>)}
      </select>
    </Field>
  )
}

type Person = { key: string; name: string; note: string; url: string; kind: 'avatar' | 'karakter'; pick: () => void }
function PersonTile({ p, on, small }: { p: Person; on: boolean; small?: boolean }) {
  return (
    <button type="button" aria-pressed={on} onClick={p.pick} title={`${p.name}, ${p.note}`} className="st-tile">
      <Thumb src={p.url} icon={UserRound} className={cn('w-full [&>img]:object-top', small ? 'aspect-square' : 'aspect-[3/4]')} />
      <span className="block truncate px-2 pt-1.5 text-[13px] font-semibold text-[rgb(var(--color-text))]">{p.name}</span>
      <span className="block truncate px-2 pb-2 text-[12px] text-[rgb(var(--color-muted))]">{p.note}</span>
    </button>
  )
}
/** Sunucu / karakter seçimi: ilk birkaçı formda, hepsi aramalı çekmecede. */
export function PersonPicker({ label, hint, avatars, characters, selected, onAvatar, onCharacter }: { label: string; hint?: ReactNode; avatars: readonly Avatar[]; characters: readonly Character[]; selected: string | null; onAvatar: (id: string) => void; onCharacter: (c: Character) => void }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<'all' | 'avatar' | 'karakter'>('all')
  const people = useMemo<Person[]>(() => [
    ...avatars.map((a) => ({ key: `a:${a.id}`, name: a.name, note: a.look, url: a.url, kind: 'avatar' as const, pick: () => onAvatar(a.id) })),
    ...characters.map((c) => ({ key: `c:${c.id}`, name: c.name, note: 'Karakter', url: c.url, kind: 'karakter' as const, pick: () => onCharacter(c) })),
  ], [avatars, characters, onAvatar, onCharacter])
  const MAX = 6
  const at = people.findIndex((p) => p.key === selected)
  const first = at >= MAX ? [people[at]!, ...people.slice(0, MAX - 1)] : people.slice(0, MAX)
  const needle = q.trim().toLocaleLowerCase('tr-TR')
  const shown = people.filter((p) => (kind === 'all' || p.kind === kind) && (!needle || `${p.name} ${p.note}`.toLocaleLowerCase('tr-TR').includes(needle)))
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="st-label mb-0">{label}</span>
        {people.length > MAX ? <Button size="sm" variant="ghost" icon={Grid2X2} className="-mr-3" onClick={() => setOpen(true)}>Tümü ({people.length})</Button> : null}
      </div>
      {people.length ? <div className="grid grid-cols-3 gap-2">{first.map((p) => <PersonTile key={p.key} p={p} on={p.key === selected} small />)}</div> : <p className="st-meta">Henüz seçilebilir kişi yok.</p>}
      {hint ? <p className="st-meta mt-1.5">{hint}</p> : null}
      <Drawer open={open} onClose={() => setOpen(false)} title={label} width={560}>
        <div className="mb-4 flex flex-wrap gap-3">
          <SearchInput value={q} onChange={setQ} placeholder="Ad ya da görünüş ara" className="min-w-[200px] flex-1" />
          {avatars.length && characters.length ? <Segmented label="Tür" value={kind} onChange={setKind} options={[{ id: 'all', label: 'Tümü' }, { id: 'avatar', label: 'Hazır' }, { id: 'karakter', label: 'Karakter' }]} /> : null}
        </div>
        {shown.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{shown.map((p) => <PersonTile key={p.key} p={{ ...p, pick: () => (p.pick(), setOpen(false)) }} on={p.key === selected} />)}</div> : <EmptyState compact icon={UserRound} title="Eşleşen kişi yok" />}
      </Drawer>
    </div>
  )
}

/** Dosya seçme alanı: tıklayınca dosya penceresi, üstüne bırakınca yükleme. Yüklü dosya varsa önizleme. */
export function MediaDrop({ src, kind = 'image', accept, onFile, onClear, busy, pct, disabled, title, hint, fit = 'contain', clearLabel = 'Dosyayı kaldır' }: { src?: string | null; kind?: 'image' | 'video' | 'audio'; accept: string; onFile: (f: File) => void; onClear?: () => void; busy?: boolean; pct?: number | null; disabled?: boolean; title: string; hint?: string; fit?: 'cover' | 'contain'; clearLabel?: string }) {
  const ref = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const label = busy ? (pct != null ? `Yükleniyor %${Math.round(pct * 100)}` : 'Yükleniyor') : src ? 'Değiştir' : title
  return (
    <div
      onDragOver={(e) => (e.preventDefault(), setOver(true))}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        const f = e.dataTransfer.files?.[0]
        if (f && !disabled && !busy) onFile(f)
      }}
    >
      <input ref={ref} type="file" accept={accept} className="hidden" aria-label={title} onChange={(e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (f) onFile(f)
      }} />
      {src ? (
        <>
          {kind === 'audio' ? <audio src={src} controls aria-label="Yüklenen kayıt" className="w-full" /> : <div className="relative mx-auto flex max-h-[340px] items-center justify-center overflow-hidden rounded-lg bg-[rgb(var(--st-navy))]">
            {kind === 'video' ? <video src={src} controls playsInline className="max-h-[340px] w-full object-contain" /> : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={src} alt="Seçilen görsel" className={cn('max-h-[340px] w-full', fit === 'cover' ? 'object-cover object-top' : 'object-contain')} />
            )}
          </div>}
          <div className="mt-3 flex gap-2">
            <Button className="flex-1" icon={Upload} busy={busy} disabled={disabled} onClick={() => ref.current?.click()}>{label}</Button>
            {onClear ? <IconButton icon={Trash2} label={clearLabel} onClick={onClear} /> : null}
          </div>
        </>
      ) : (
        <button type="button" disabled={disabled || busy} onClick={() => ref.current?.click()} className={cn('flex min-h-[112px] w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-5 text-center disabled:opacity-60', over ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--st-brand-soft))]' : 'border-[rgb(var(--border-strong))] hover:bg-[rgb(var(--color-surface))]')}>
          {kind === 'video' ? <Film className="h-6 w-6 text-[rgb(var(--color-muted))]" aria-hidden="true" /> : <Upload className="h-6 w-6 text-[rgb(var(--color-muted))]" aria-hidden="true" />}
          <span className="text-[14px] font-semibold text-[rgb(var(--color-text))]">{label}</span>
          {hint ? <span className="st-meta">{hint}</span> : null}
        </button>
      )}
    </div>
  )
}

export function ColorRow({ value, onPick }: { value: FolderColor; onPick: (c: FolderColor) => void }) {
  return (
    <div role="radiogroup" aria-label="Klasör rengi" className="flex flex-wrap gap-2">
      {FOLDER_COLORS.map((c) => (
        <button key={c.id} type="button" role="radio" aria-checked={value === c.id} aria-label={c.label} title={c.label} onClick={() => onPick(c.id)} className={cn('flex h-9 w-9 items-center justify-center rounded-lg border', value === c.id ? 'border-[rgb(var(--color-brand))] ring-1 ring-[rgb(var(--color-brand))]' : 'border-[rgb(var(--color-border))]')}>
          <span className={cn('h-4 w-4 rounded-full', c.dot)} />
        </button>
      ))}
    </div>
  )
}
