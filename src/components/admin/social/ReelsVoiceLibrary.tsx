'use client'

/**
 * REELS-2 — voice library: listen to every Turkish Google voice, pick the studio
 * default, speaking rate and per-category voices. Samples count against the
 * same free-tier counter (≈90 characters each).
 */
import { useMemo, useState } from 'react'
import { Check, Loader2, Play, Save } from 'lucide-react'
import { cn } from '@/lib/utils'
import { RATE_PRESETS } from '@/lib/reels/voiceRules'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { VoiceLibraryV2 } from '@/components/media-studio/views/ai/VoiceLibraryV2'
import { GENDER_TEXT, reelsCall, TIER_TEXT, voiceLabel, type VoiceSettings, type VoicesResponse } from './reelsApi'

export function ReelsVoiceLibrary({
  data,
  onSaved,
  onUsageChange,
}: {
  data: VoicesResponse
  onSaved: (s: VoiceSettings) => void
  onUsageChange: () => void
}) {
  const { active: shell } = useStudioShell()
  const [draft, setDraft] = useState<VoiceSettings>(data.settings)
  const [tier, setTier] = useState<string>('all')
  const [sample, setSample] = useState('')
  const [playing, setPlaying] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const current = draft.defaultVoice ?? data.effective.voice
  const rate = draft.rate ?? data.effective.rate
  const tiers = useMemo(() => [...new Set(data.voices.map((v) => v.tier))], [data.voices])
  const shown = data.voices.filter((v) => tier === 'all' || v.tier === tier)
  const dirty = JSON.stringify(draft) !== JSON.stringify(data.settings)

  const listen = async (voice: string) => {
    setPlaying(voice)
    setMsg(null)
    const r = await reelsCall<{ audio: string }>('POST', '/api/admin/social/reels/preview', { voice, rate, text: sample || undefined })
    onUsageChange()
    if (!r.ok) {
      setPlaying(null)
      setMsg({ ok: false, text: r.error })
      return
    }
    // CSP media-src allows blob: (not data:) → decode the WAV into a Blob URL.
    const b64 = r.data.audio.slice(r.data.audio.indexOf(',') + 1)
    const bin = atob(b64)
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }))
    const audio = new Audio(url)
    const done = () => {
      setPlaying(null)
      URL.revokeObjectURL(url)
    }
    audio.onended = done
    audio.onerror = () => {
      done()
      setMsg({ ok: false, text: 'Ses çalınamadı' })
    }
    void audio.play().catch(() => done())
  }

  const save = async () => {
    setSaving(true)
    // Kategori sesleri «Kategori sesleri» sekmesinde yönetilir; burası yalnız varsayılan ses ve hızı yazar.
    const r = await reelsCall<{ settings: VoiceSettings }>('POST', '/api/admin/social/reels/voices', { defaultVoice: draft.defaultVoice, rate: draft.rate, toneRates: draft.toneRates === true })
    setSaving(false)
    if (r.ok) {
      setDraft(r.data.settings)
      onSaved(r.data.settings)
      setMsg({ ok: true, text: 'Ses ayarları kaydedildi' })
    } else setMsg({ ok: false, text: r.error })
  }

  if (shell) return <VoiceLibraryV2 {...{ draft, setDraft: (d) => (setDraft(d), setMsg(null)), saved: data.settings, voices: data.voices, offline: data.catalogSource === 'static', current, rate, sample, setSample, playing, saving, dirty, msg, listen, save }} />

  return (
    <section className="space-y-3 rounded-xl border border-[rgb(var(--color-border))] p-4 text-sm" data-reels-voices>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold">Ses kütüphanesi</p>
          <p className="text-xs text-[rgb(var(--color-muted))]">
            Varsayılan: <b>{voiceLabel(current)}</b> · hız {rate.toFixed(2)}
            {data.catalogSource === 'static' ? ' · liste çevrimdışı (sabit liste)' : ''}
          </p>
        </div>
        <button
          type="button"
          disabled={!dirty || saving}
          onClick={save}
          className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Kaydet
        </button>
      </div>

      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <input
          value={sample}
          onChange={(e) => setSample(e.target.value.slice(0, 200))}
          placeholder="Deneme metni (boşsa: «NaHaber'den son dakika…»)"
          className="rounded-lg border border-[rgb(var(--color-border))] bg-transparent px-3 py-1.5"
        />
        <label className="flex items-center gap-2 text-xs">
          Hız
          <input
            type="range"
            min={0.8}
            max={1.3}
            step={0.05}
            value={rate}
            onChange={(e) => setDraft({ ...draft, rate: Number(e.target.value) })}
          />
          <span className="w-9 tabular-nums">{rate.toFixed(2)}</span>
        </label>
      </div>

      <div className="space-y-1.5 rounded-lg border border-emerald-300 bg-emerald-50/60 p-2.5 text-xs dark:border-emerald-900 dark:bg-emerald-950/20" data-rate-presets>
        <p className="font-extrabold">Konuşma hızı (bütün haber videoları)</p>
        <div className="flex flex-wrap gap-1.5">
          {RATE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setDraft({ ...draft, rate: p.rate })}
              className={cn('rounded-full border px-2.5 py-0.5 font-bold', Math.abs(rate - p.rate) < 0.001 ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-[rgb(var(--color-border))]')}
            >
              {p.label} {p.rate.toFixed(2)}{p.id === 'standart' ? ' · önerilen' : ''}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setDraft({ ...draft, defaultVoice: 'tr-TR-Wavenet-D', rate: 1.0, toneRates: false })}
            className="rounded-full border border-emerald-600 px-2.5 py-0.5 font-bold text-emerald-700 dark:text-emerald-300"
            title="Varsayılan ses WaveNet D, hız 1,00, tarza göre hız kapalı"
          >
            Önerilen ayarlara dön
          </button>
        </div>
        <label className="flex items-start gap-1.5">
          <input type="checkbox" checked={draft.toneRates === true} onChange={(e) => setDraft({ ...draft, toneRates: e.target.checked })} className="mt-0.5" />
          <span>
            Tarza göre hafif ayarla — spor ve son dakika biraz canlı (en çok +%4), vefat ve afet biraz sakin. Kapalıyken her haber aynı hızda okunur.
          </span>
        </label>
        <p className="text-[10px] text-[rgb(var(--color-muted))]">
          Stüdyoda tek bir video için seçilen hız bunu geçer. Varsayılan ses, kategori sesi ve tarz sesi olmayan durumlarda kullanılır; WaveNet sesleri ayda 4 milyon karaktere kadar ücretsizdir.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5 text-xs">
        {['all', ...tiers].map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTier(t)}
            className={cn('rounded-full border px-2.5 py-0.5', tier === t ? 'border-red-600 bg-red-600 text-white' : 'border-[rgb(var(--color-border))]')}
          >
            {t === 'all' ? 'Tümü' : TIER_TEXT[t] ?? t}
          </button>
        ))}
      </div>

      <ul className="grid max-h-80 gap-1.5 overflow-y-auto sm:grid-cols-2">
        {shown.map((v) => {
          const isDefault = v.name === current
          return (
            <li
              key={v.name}
              className={cn('flex items-center gap-2 rounded-lg border px-2.5 py-1.5', isDefault ? 'border-red-600' : 'border-[rgb(var(--color-border))]')}
            >
              <button
                type="button"
                aria-label={`${v.name} dinle`}
                onClick={() => listen(v.name)}
                disabled={playing !== null}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[rgb(var(--color-border))] disabled:opacity-50"
              >
                {playing === v.name ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              </button>
              <span className="min-w-0 flex-1 truncate">
                {voiceLabel(v.name)}
                <span className="ml-1 text-xs text-[rgb(var(--color-muted))]">{GENDER_TEXT[v.gender]}</span>
              </span>
              {isDefault ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600">
                  <Check className="h-3.5 w-3.5" /> Varsayılan
                </span>
              ) : (
                <button type="button" onClick={() => setDraft({ ...draft, defaultVoice: v.name })} className="text-xs underline">
                  Varsayılan yap
                </button>
              )}
            </li>
          )
        })}
      </ul>

      <p className="border-t border-[rgb(var(--color-border))] pt-3 text-[11px] text-[rgb(var(--color-muted))]">Kategoriye sabit ses atamak için «Kategori sesleri» sekmesini kullanın.</p>

      {msg ? <p className={cn('text-xs', msg.ok ? 'text-emerald-600' : 'text-red-500')}>{msg.text}</p> : null}
    </section>
  )
}
