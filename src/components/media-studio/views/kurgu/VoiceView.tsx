'use client'

/** KURGU V2 — ses seçimi. Dinleme ve varsayılan kaydı VoiceGallery'dedir. */
import { Check, Loader2, Mic, Play, Square, Star } from 'lucide-react'
import { cn } from '@/lib/utils'
import { EmptyState, Pill, SearchInput, Toggle } from '../../ui'

export type VoiceRow = { key: string; name: string; meta: string; traits?: string; paid?: boolean; clone?: boolean; isDefault?: boolean; onListen: () => void; onDefault?: () => void }
export function VoiceView<M extends string>(p: { value: string; onSelect: (v: string) => void; rows: VoiceRow[]; playing: string | null; loading: boolean; q: string; setQ: (v: string) => void; mood: M; setMood: (m: M) => void; moods: ReadonlyArray<{ id: M; label: string }>; showStd: boolean; setShowStd: (v: boolean) => void; saving: boolean; msg: string | null }) {
  return (
    <div className="flex flex-col gap-2" data-voice-gallery>
      <h3 className="st-h3">Okuyan ses</h3>
      <SearchInput value={p.q} onChange={p.setQ} placeholder="Ses ara" />
      <select aria-label="Ses türü" className="st-input" value={p.mood} onChange={(e) => p.setMood(e.target.value as M)}>
        {p.moods.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
      </select>
      {p.msg ? <p role="status" className="st-meta">{p.msg}</p> : null}
      {p.rows.length ? (
        <ul className="flex flex-col gap-1" role="radiogroup" aria-label="Sesler">
          {p.rows.map((v) => {
            const on = p.value === v.key
            const Icon = p.playing !== v.key ? Play : p.loading ? Loader2 : Square
            return (
              <li key={v.key} className={cn('flex items-center gap-1 rounded-lg pr-1', on ? 'bg-[rgb(var(--st-brand-soft))]' : 'hover:bg-[rgb(var(--color-surface))]')}>
                <button type="button" onClick={v.onListen} aria-label={`${v.name} sesini ${p.playing === v.key ? 'durdur' : 'dinle'}`} title={v.clone ? 'Dinle' : 'Dinle (ücretsiz kotadan yaklaşık 100 karakter)'} className="st-icon-btn ml-1 shrink-0">
                  <Icon aria-hidden="true" className={cn(p.playing === v.key && p.loading && 'animate-spin')} />
                </button>
                <button type="button" role="radio" aria-checked={on} onClick={() => p.onSelect(v.key)} className="min-w-0 flex-1 py-2 text-left">
                  <span className="flex items-center gap-1.5 text-[14px] font-semibold text-[rgb(var(--color-text))]">
                    <span className="truncate">{v.name}</span>
                    {v.isDefault ? <Star className="h-3.5 w-3.5 shrink-0 fill-current text-[rgb(var(--color-muted))]" aria-label="Varsayılan ses" /> : null}
                  </span>
                  <span className="st-meta block truncate">{v.meta}</span>
                  {v.traits ? <span className="st-meta block truncate">{v.traits}</span> : null}
                  {v.paid ? <Pill tone="warn" className="mt-1">{v.clone ? 'Klon, ücretli' : 'Kota sonrası ücretli'}</Pill> : null}
                </button>
                {on ? <Check className="mx-1 h-4 w-4 shrink-0 text-[rgb(var(--st-brand-ink))]" aria-hidden="true" /> : null}
                {on && v.onDefault ? (
                  <button type="button" disabled={p.saving} onClick={v.onDefault} aria-label={`${v.name} sesini varsayılan yap`} title="Bütün haber videolarında varsayılan ses yap" className="st-icon-btn shrink-0"><Star aria-hidden="true" /></button>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : (
        <EmptyState compact icon={Mic} title="Eşleşen ses yok" />
      )}
      <Toggle label="Standart sesleri de göster" checked={p.showStd} onChange={p.setShowStd} />
    </div>
  )
}
