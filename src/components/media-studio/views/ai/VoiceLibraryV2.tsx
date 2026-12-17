'use client'

/** Varsayılan ses, konuşma hızı ve ses kitaplığı. Dinleme ve kaydetme ReelsVoiceLibrary'den gelir. */
import { useMemo, useState } from 'react'
import { Check, RotateCcw, Volume2 } from 'lucide-react'
import { GENDER_TEXT, TIER_TEXT, voiceLabel, type VoiceInfo, type VoiceSettings } from '@/components/admin/social/reelsApi'
import { RATE_PRESETS } from '@/lib/reels/voiceRules'
import { cn } from '@/lib/utils'
import { Button, EmptyState, Field, Note, Panel, Pill, SearchInput, Segmented, Toggle } from '../../ui'
import { ListenButton, SaveBar, type Msg } from './voiceBits'

export interface VoiceLibraryCtl {
  draft: VoiceSettings
  setDraft: (d: VoiceSettings) => void
  saved: VoiceSettings
  voices: readonly VoiceInfo[]
  offline: boolean
  current: string
  rate: number
  sample: string
  setSample: (s: string) => void
  playing: string | null
  saving: boolean
  dirty: boolean
  msg: Msg
  listen: (voice: string) => Promise<void>
  save: () => Promise<void>
}

export function VoiceLibraryV2(c: VoiceLibraryCtl) {
  const { draft, setDraft, rate, current } = c
  const [tier, setTier] = useState('all')
  const [gender, setGender] = useState<'all' | 'FEMALE' | 'MALE'>('all')
  const [q, setQ] = useState('')
  const tiers = useMemo(() => [...new Set(c.voices.map((v) => v.tier))], [c.voices])
  const needle = q.trim().toLocaleLowerCase('tr-TR')
  const shown = c.voices.filter((v) => (tier === 'all' || v.tier === tier) && (gender === 'all' || v.gender === gender) && (!needle || voiceLabel(v.name).toLocaleLowerCase('tr-TR').includes(needle)))
  const preset = RATE_PRESETS.find((p) => Math.abs(rate - p.rate) < 0.001)?.id ?? 'ozel'
  return (
    <>
      <Panel title="Varsayılan ses ve hız" action={<Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => setDraft({ ...draft, defaultVoice: 'tr-TR-Wavenet-D', rate: 1.0, toneRates: false })}>Önerilene dön</Button>}>
        <div className="grid gap-x-8 gap-y-4 lg:grid-cols-2" data-rate-presets>
          <div className="flex items-center gap-3">
            <ListenButton state={c.playing === current ? 'loading' : 'idle'} label={voiceLabel(current)} disabled={c.playing !== null} onClick={() => void c.listen(current)} />
            <div className="min-w-0">
              <p className="st-h3 truncate">{voiceLabel(current)}</p>
              <p className="st-meta">Kategorisi, ili ya da tarzı için ses seçilmemiş haberlerde kullanılır.</p>
            </div>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <Segmented label="Konuşma hızı" value={preset as string} onChange={(id) => setDraft({ ...draft, rate: RATE_PRESETS.find((p) => p.id === id)!.rate })} options={RATE_PRESETS.map((p) => ({ id: p.id as string, label: p.label }))} />
              <input type="range" aria-label="Hız ince ayarı" min={0.8} max={1.3} step={0.05} value={rate} onChange={(e) => setDraft({ ...draft, rate: Number(e.target.value) })} className="st-range min-w-[120px] flex-1" />
              <span className="w-10 text-right text-[13px] font-semibold tabular-nums">{rate.toFixed(2).replace('.', ',')}</span>
            </div>
            <Toggle className="mt-3" checked={draft.toneRates === true} onChange={(v) => setDraft({ ...draft, toneRates: v })} label={<>Tarza göre hafif ayarla<span className="st-meta block">Spor biraz canlı, vefat haberi biraz sakin okunur.</span></>} />
          </div>
        </div>
      </Panel>

      <Panel title="Ses kitaplığı" action={<span className="st-meta">{c.voices.length} ses{c.offline ? ', çevrimdışı liste' : ''}</span>} bodyClassName="p-0">
        <div className="space-y-4 border-b border-[rgb(var(--border-subtle))] p-4">
          <div className="flex flex-wrap gap-3">
            <SearchInput value={q} onChange={setQ} placeholder="Ses ara" className="min-w-[180px] flex-1" />
            <select aria-label="Ses türü" value={tier} onChange={(e) => setTier(e.target.value)} className="st-input w-44">
              <option value="all">Bütün türler</option>
              {tiers.map((t) => <option key={t} value={t}>{TIER_TEXT[t] ?? t}</option>)}
            </select>
            <Segmented label="Ses cinsiyeti" value={gender} onChange={setGender} options={[{ id: 'all', label: 'Tümü' }, { id: 'FEMALE', label: 'Kadın' }, { id: 'MALE', label: 'Erkek' }]} />
          </div>
          <Field label="Deneme metni" hint="Her dinleme aylık ses kotasından düşer.">
            <input value={c.sample} onChange={(e) => c.setSample(e.target.value.slice(0, 200))} placeholder="Boş bırakırsanız hazır örnek cümle okunur" className="st-input" />
          </Field>
        </div>
        {shown.length ? (
          <ul className="st-scroll grid max-h-[520px] overflow-y-auto sm:grid-cols-2 2xl:grid-cols-3">
            {shown.map((v) => {
              const on = v.name === current
              return (
                <li key={v.name} className={cn('flex min-w-0 items-center gap-3 border-b border-[rgb(var(--border-subtle))] px-4 py-3', on && 'bg-[rgb(var(--st-brand-soft))]')}>
                  <ListenButton state={c.playing === v.name ? 'loading' : 'idle'} label={voiceLabel(v.name)} disabled={c.playing !== null} onClick={() => void c.listen(v.name)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold text-[rgb(var(--color-text))]">{voiceLabel(v.name)}</span>
                    <span className="st-meta">{GENDER_TEXT[v.gender]}</span>
                  </span>
                  {on ? <Pill tone="ok" icon={Check}>Seçili</Pill> : <Button size="sm" aria-label={`${voiceLabel(v.name)} sesini varsayılan yap`} onClick={() => setDraft({ ...draft, defaultVoice: v.name })}>Seç</Button>}
                </li>
              )
            })}
          </ul>
        ) : <EmptyState compact icon={Volume2} title="Eşleşen ses yok" />}
      </Panel>
      {c.voices.length ? null : <Note tone="warn">Ses listesi boş geldi.</Note>}
      <SaveBar dirty={c.dirty} saving={c.saving} msg={c.msg} onSave={() => void c.save()} onReset={() => setDraft(c.saved)} />
    </>
  )
}
