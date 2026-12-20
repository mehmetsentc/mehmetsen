'use client'

/** İl ses ve renk: il listesi + çekmecede düzenleme, kategori kuralları ayrı sekmede. Mantık CityBrandingPanel'de. */
import { useState } from 'react'
import { ChevronRight, MapPin, Sparkles, X } from 'lucide-react'
import { voiceLabel } from '@/components/admin/social/reelsApi'
import { Button, Drawer, EmptyState, ErrorState, Field, IconButton, Panel, Pill, SearchInput, Segmented, Skeleton, Toggle } from '../../ui'
import { MusicSelect, musicName, type MusicTracks } from './MusicSelect'
import { ListenButton, SaveBar, SectionHead, type Msg } from './voiceBits'

type City = { presenterName: string | null; voice: string | null; rate: number | null; music: string | null; musicTrackId?: string; accent: string | null }
type Rule = { music: string | null; musicTrackId?: string; sameEverywhere: boolean }
export interface CityCtl {
  view: {
    provinces: Array<{ slug: string; name: string }>
    groups: Array<{ id: string; label: string; presenter: { name: string; title: string; voice: string } }>
    voices: string[]
    music: string[]
  }
  draft: { enabled: boolean; groups: Record<string, Rule>; cities: Record<string, City> }
  setEnabled: (v: boolean) => void
  setCity: (slug: string, p: Partial<City>) => void
  clearCity: (slug: string) => void
  setGroup: (id: string, p: Partial<Rule>) => void
  shown: Array<{ slug: string; name: string }>
  filled: number
  q: string
  setQ: (s: string) => void
  busy: string | null
  dirty: boolean
  msg: Msg
  save: () => Promise<unknown>
  suggest: () => Promise<unknown>
  reset: () => void
  playing: string | null
  listen: (slug: string, name: string, p: City) => Promise<unknown>
  musicText: Record<string, string>
  tracks: MusicTracks
  musicPick: (v: string) => { music: string | null; musicTrackId: string | undefined }
}
const HEAD = { title: 'İl ses ve renk', text: 'Haber videosu ilin kendi sesi, rengi ve müziğiyle hazırlanır. Son dakika haberlerinin rengi ve müziği değişmez.' }

export function CityBrandingGate({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  return <div className="space-y-4"><SectionHead {...HEAD} />{error ? <Panel><ErrorState text={error} onRetry={onRetry} /></Panel> : <Skeleton className="h-80" />}</div>
}

export function CityBrandingV2(c: CityCtl) {
  const [tab, setTab] = useState<'iller' | 'kurallar'>('iller')
  const [openSlug, setOpen] = useState<string | null>(null)
  const city = c.view.provinces.find((p) => p.slug === openSlug)
  const cur = city ? c.draft.cities[city.slug] : undefined
  const val: City = cur ?? { presenterName: null, voice: null, rate: null, music: null, accent: null }
  const music = (m: string) => musicName(c.tracks, m, c.musicText)
  const builtin = c.view.music.map((m): [string, string] => [m, c.musicText[m] ?? m])
  return (
    <div className="space-y-4">
      <SectionHead {...HEAD}><Button icon={Sparkles} busy={c.busy === 'suggest'} disabled={!!c.busy} onClick={() => void c.suggest()}>Boş illeri doldur</Button></SectionHead>
      <Panel bodyClassName="p-0">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-[rgb(var(--color-border))] p-4">
          <Segmented label="Görünüm" value={tab} onChange={setTab} options={[{ id: 'iller', label: 'İller', count: c.filled }, { id: 'kurallar', label: 'Kategori kuralları' }]} />
          <Toggle checked={c.draft.enabled} onChange={c.setEnabled} label="İl profilleri açık" />
          {tab === 'iller' ? <SearchInput value={c.q} onChange={c.setQ} placeholder="İl ara" className="min-w-[180px] flex-1" /> : null}
        </div>
        {tab === 'iller' ? (c.shown.length ? (
          <ul className="grid sm:grid-cols-2 2xl:grid-cols-3">
            {c.shown.map((p) => {
              const x = c.draft.cities[p.slug]
              const sum = x ? [x.presenterName, x.voice && voiceLabel(x.voice), (x.musicTrackId ?? x.music) && music((x.musicTrackId ?? x.music)!)].filter(Boolean).join(', ') : ''
              return (
                <li key={p.slug} className="min-w-0 border-b border-[rgb(var(--border-subtle))]">
                  <button type="button" onClick={() => setOpen(p.slug)} className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-[rgb(var(--color-surface))]">
                    <span className="h-9 w-9 shrink-0 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))]" style={x?.accent ? { background: x.accent } : undefined} aria-hidden="true" />
                    <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold text-[rgb(var(--color-text))]">{p.name}</span><span className="st-meta block truncate">{sum || 'Kategori ayarlarıyla'}</span></span>
                    <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ul>
        ) : <EmptyState compact icon={MapPin} title="Eşleşen il yok" />) : (
          <ul className="divide-y divide-[rgb(var(--border-subtle))]">
            {c.view.groups.map((g) => {
              const r = c.draft.groups[g.id] ?? { music: null, sameEverywhere: false }
              return (
                <li key={g.id} className="grid items-center gap-3 px-4 py-3 lg:grid-cols-[minmax(0,1fr)_240px_220px]">
                  <span className="min-w-0"><span className="block text-[14px] font-semibold text-[rgb(var(--color-text))]">{g.label}</span><span className="st-meta block truncate">{g.presenter.name}, {voiceLabel(g.presenter.voice)}</span></span>
                  <Toggle checked={r.sameEverywhere} onChange={(v) => c.setGroup(g.id, { sameEverywhere: v })} label="Her ilde aynı sunucu" />
                  <MusicSelect label={`${g.label} müziği`} tracks={c.tracks} empty="İlin müziği" builtin={builtin} value={r.musicTrackId ?? r.music ?? ''} onChange={(v) => c.setGroup(g.id, c.musicPick(v))} />
                </li>
              )
            })}
          </ul>
        )}
      </Panel>
      <SaveBar dirty={c.dirty} saving={c.busy === 'save'} msg={c.msg} onSave={() => void c.save()} onReset={c.reset} />
      <Drawer open={!!city} onClose={() => setOpen(null)} title={city?.name ?? ''} footer={city ? <>{cur ? <Button icon={X} onClick={() => c.clearCity(city.slug)}>Temizle</Button> : null}<Button variant="primary" onClick={() => setOpen(null)}>Tamam</Button></> : null}>
        {city ? (
          <div className="space-y-5">
            {cur ? null : <Pill>Kategori ayarları kullanılıyor</Pill>}
            <Field label="Vurgu rengi" htmlFor="il-renk" hint={val.accent ? undefined : 'Seçilmezse kategorinin rengi kullanılır.'}>
              <div className="flex items-center gap-2">
                <input id="il-renk" type="color" value={val.accent ?? '#071530'} onChange={(e) => c.setCity(city.slug, { accent: e.target.value })} className="h-10 w-20 cursor-pointer rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-1" />
                <span className="text-[13px] tabular-nums text-[rgb(var(--color-body))]">{val.accent ?? 'Seçilmedi'}</span>
                {val.accent ? <IconButton icon={X} label="Rengi kaldır" onClick={() => c.setCity(city.slug, { accent: null })} /> : null}
              </div>
            </Field>
            <Field label="Sunucu adı"><input className="st-input" maxLength={24} value={val.presenterName ?? ''} placeholder="Kategori sunucusu" onChange={(e) => c.setCity(city.slug, { presenterName: e.target.value || null })} /></Field>
            <Field label="Ses" htmlFor="il-ses" hint="Dinlemek aylık ses kotasından düşer.">
              <div className="flex gap-2">
                <select id="il-ses" className="st-input" value={val.voice ?? ''} onChange={(e) => c.setCity(city.slug, { voice: e.target.value || null })}>
                  <option value="">Kategori sesi</option>
                  {c.view.voices.map((v) => <option key={v} value={v}>{voiceLabel(v)}</option>)}
                </select>
                <ListenButton state={c.playing === city.slug ? 'loading' : 'idle'} label={city.name} disabled={!val.voice || !!c.playing} onClick={() => void c.listen(city.slug, city.name, val)} />
              </div>
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Hız"><input type="number" className="st-input" step={0.01} min={0.85} max={1.3} placeholder="1,05" value={val.rate ?? ''} onChange={(e) => c.setCity(city.slug, { rate: e.target.value ? Number(e.target.value) : null })} /></Field>
              <Field label="Müzik" htmlFor="il-muzik">
                <MusicSelect key={city.slug} id="il-muzik" label="Müzik" tracks={c.tracks} empty="Otomatik" builtin={builtin} value={val.musicTrackId ?? val.music ?? ''} onChange={(v) => c.setCity(city.slug, c.musicPick(v))} />
              </Field>
            </div>
          </div>
        ) : null}
      </Drawer>
    </div>
  )
}
