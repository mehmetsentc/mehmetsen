'use client'

/** Kategori ses ayarları: hız, ton (perde), ses düzeyi, hoparlör profili, tonlama. Tek kategori ve toplu atamada aynı düzen. */
import { MOOD_OPTIONS, PROFILE_OPTIONS, parseVoiceTuning, supportsPitch, TUNING_LIMITS, type VoiceTuning } from '@/lib/reels/voiceTuning'
import { parseApiVoice } from '@/lib/reels/apiVoiceRules'
import { Button, Field } from '../../ui'

const f = (n: number, sign = false) => `${sign && n > 0 ? '+' : ''}${n.toLocaleString('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`

function Slider({ label, value, def, lim, unit, sign, onChange, disabled, hint, id }: { label: string; value: number | undefined; def: number; lim: { min: number; max: number; step: number }; unit?: string; sign?: boolean; onChange: (v: number) => void; disabled?: boolean; hint?: string; id: string }) {
  const v = value ?? def
  return (
    <Field label={<span className="flex items-center justify-between gap-2"><span>{label}</span><span className="tabular-nums text-[rgb(var(--color-text))]">{f(v, sign)}{unit ? ` ${unit}` : ''}</span></span>} hint={hint} htmlFor={id}>
      <input id={id} type="range" min={lim.min} max={lim.max} step={lim.step} value={v} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} onDoubleClick={() => onChange(def)} className="w-full accent-[rgb(var(--color-brand))] disabled:opacity-40" />
    </Field>
  )
}

/** `value` null = ayar yok (sesin kendi hızı, tonu ve düzeyi). `voice` perde desteğini belirler. */
export function VoiceTuningEditor({ value, onChange, voice, idPrefix }: { value: VoiceTuning | null; onChange: (t: VoiceTuning | null) => void; voice?: string; idPrefix: string }) {
  const t = value ?? {}
  const set = (patch: Partial<VoiceTuning>) => onChange(parseVoiceTuning({ ...t, ...patch }))
  const pitchOk = !voice || supportsPitch(voice)
  // Google dışı sesler: yalnız hız gönderilir; diğer ayarlar Google'a özgüdür
  const api = parseApiVoice(voice) !== null
  return (
    <div className="grid gap-x-5 gap-y-3 sm:grid-cols-2 lg:grid-cols-3" data-voice-tuning>
      <Slider id={`${idPrefix}-rate`} label="Konuşma hızı" value={t.rate} def={1} lim={TUNING_LIMITS.rate} onChange={(rate) => set({ rate })} hint="1 = sesin doğal hızı" />
      <Slider id={`${idPrefix}-pitch`} label="Ton (perde)" value={t.pitch} def={0} lim={TUNING_LIMITS.pitch} sign onChange={(pitch) => set({ pitch })} disabled={!pitchOk} hint={api ? 'Yalnız Google seslerinde çalışır' : pitchOk ? 'Yarım ton; eksi daha kalın, artı daha ince' : 'Chirp 3 HD ve Studio seslerinde ton değişmez'} />
      <Slider id={`${idPrefix}-volume`} label="Ses düzeyi" value={t.volume} def={0} lim={TUNING_LIMITS.volume} unit="dB" sign onChange={(volume) => set({ volume })} disabled={api} hint={api ? 'Yalnız Google seslerinde çalışır' : 'Müziğe göre sesi yükseltir ya da kısar'} />
      <Field label="Hoparlör profili" hint="Sesi dinleneceği cihaza göre dengeler">
        <select className="st-input" disabled={api} value={t.profile ?? ''} onChange={(e) => set({ profile: (e.target.value || undefined) as VoiceTuning['profile'] })}>
          <option value="">Varsayılan</option>
          {PROFILE_OPTIONS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </Field>
      <Field label="Tonlama" hint="Girişten sonraki nefes; Chirp 3 HD'de etkisiz">
        <select className="st-input" disabled={api} value={t.mood ?? ''} onChange={(e) => set({ mood: (e.target.value || undefined) as VoiceTuning['mood'] })}>
          <option value="">Haberin tarzına göre</option>
          {MOOD_OPTIONS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
      </Field>
      <div className="flex items-end">
        <Button size="sm" variant="ghost" disabled={!value} onClick={() => onChange(null)}>Ayarları sıfırla</Button>
      </div>
    </div>
  )
}
