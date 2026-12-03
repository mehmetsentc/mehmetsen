'use client'

/**
 * KATEGORİ SESLERİ (3 Ara 2026) — her kategoriye editörün dinleyip seçtiği SABİT ses.
 *
 * Atanan ses; il sesi, sunucu karakter, Gemini ve seslendirme kartının sesinden önce gelir ve
 * kendiliğinden değişmez. Yalnız Reels stüdyosunda o video için elle seçilen ses onu geçer.
 * «Dinle» örneği, videoda okunacağı gibi okunur (aynı tonlama, standart hız). Her dinleme ≈ 100-200
 * karakter, aylık ücretsiz seslendirme kotasından düşer.
 */
import { useMemo, useState } from 'react'
import { Check, Loader2, Lock, Play, Save, Square } from 'lucide-react'
import { getAdminCategoryGroups } from '@/constants/config'
import { cn } from '@/lib/utils'
import { GENDER_TEXT, reelsCall, TIER_TEXT, voiceLabel, type VoiceSettings, type VoicesResponse } from './reelsApi'

const TIER_ORDER = ['wavenet', 'standard', 'chirp', 'neural2', 'studio']
const TIER_NOTE: Record<string, string> = {
  standard: 'ayda 4 milyon karakter ücretsiz',
  wavenet: 'ayda 4 milyon karakter ücretsiz',
  chirp: 'ayda 1 milyon karakter ücretsiz, sonrası ücretli',
  neural2: 'ayda 1 milyon karakter ücretsiz, sonrası ücretli',
  studio: 'ayda 1 milyon karakter ücretsiz, sonrası ücretli',
}

export function CategoryVoicesPanel({
  data,
  onSaved,
  onUsageChange,
}: {
  data: VoicesResponse
  onSaved: (s: VoiceSettings) => void
  onUsageChange: () => void
}) {
  const [saved, setSaved] = useState<Record<string, string>>(data.settings.categoryVoices ?? {})
  const [draft, setDraft] = useState<Record<string, string>>(data.settings.categoryVoices ?? {})
  const [playing, setPlaying] = useState<string | null>(null)
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [q, setQ] = useState('')

  const groups = useMemo(() => getAdminCategoryGroups().map((g) => ({ ...g, categories: g.categories.filter((c) => c.id !== 'trend' && c.id !== 'tekrarlayan') })), [])
  const voicesByTier = useMemo(() => {
    const m = new Map<string, typeof data.voices>()
    for (const v of data.voices) m.set(v.tier, [...(m.get(v.tier) ?? []), v])
    return [...m.entries()].sort((a, b) => TIER_ORDER.indexOf(a[0]) - TIER_ORDER.indexOf(b[0]))
  }, [data.voices])
  const changed = useMemo(() => {
    const keys = new Set([...Object.keys(saved), ...Object.keys(draft)])
    return [...keys].filter((k) => (saved[k] ?? '') !== (draft[k] ?? '')).length
  }, [saved, draft])
  const assigned = Object.keys(saved).length

  const stop = () => {
    audioEl?.pause()
    setAudioEl(null)
    setPlaying(null)
  }

  const listen = async (categoryId: string, voice: string) => {
    if (playing === categoryId) return stop()
    stop()
    setPlaying(categoryId)
    setMsg(null)
    const r = await reelsCall<{ audio: string }>('POST', '/api/admin/social/reels/preview', { voice, categoryId })
    onUsageChange()
    if (!r.ok) {
      setPlaying(null)
      setMsg({ ok: false, text: r.error })
      return
    }
    // CSP media-src blob: kabul eder (data: değil) → WAV'ı Blob URL'e çevir
    const b64 = r.data.audio.slice(r.data.audio.indexOf(',') + 1)
    const bin = atob(b64)
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }))
    const audio = new Audio(url)
    const done = () => {
      setPlaying((p) => (p === categoryId ? null : p))
      setAudioEl(null)
      URL.revokeObjectURL(url)
    }
    audio.onended = done
    audio.onerror = () => {
      done()
      setMsg({ ok: false, text: 'Ses çalınamadı' })
    }
    setAudioEl(audio)
    void audio.play().catch(() => done())
  }

  const save = async () => {
    setSaving(true)
    setMsg(null)
    // Yalnız kategori sesleri gönderilir; diğer ses ayarlarına dokunulmaz.
    const r = await reelsCall<{ settings: VoiceSettings }>('POST', '/api/admin/social/reels/voices', { categoryVoices: draft })
    setSaving(false)
    if (r.ok) {
      const next = r.data.settings.categoryVoices ?? {}
      setSaved(next)
      setDraft(next)
      onSaved(r.data.settings)
      setMsg({ ok: true, text: `Kaydedildi · ${Object.keys(next).length} kategoride sabit ses` })
    } else setMsg({ ok: false, text: r.error })
  }

  const needle = q.trim().toLocaleLowerCase('tr-TR')

  return (
    <section className="flex flex-col text-sm" data-category-voices>
      <div className="space-y-2 border-b border-[rgb(var(--color-border))] p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="font-extrabold">Kategori sesleri</p>
          <span className="rounded-full bg-[rgb(var(--color-surface))] px-2 py-0.5 text-[11px] font-bold">{assigned} kategoride sabit</span>
        </div>
        <p className="text-[11px] leading-snug text-[rgb(var(--color-muted))]">
          Her kategori için sesi dinleyip seçin ve kaydedin. Kaydedilen ses o kategorinin bütün haber videolarında kullanılır; il sesi, sunucu karakter ve otomatik seçim onu değiştirmez. Yalnız stüdyoda tek bir video için elle ses seçerseniz o video farklı okunur. «Yerel Haber» ve «Kıbrıs Haberleri» sesi bütün alt kategorilerinde geçerlidir; boş bırakılırsa konu kategorisinin sesi kullanılır (ör. Yerel Futbol → Futbol → Spor). Konuşma hızı her yerde standarttır.
        </p>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Kategori ara…" className="w-full rounded-lg border border-[rgb(var(--color-border))] bg-transparent px-2 py-1.5 text-xs" />
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {groups.map((g) => {
          const cats = g.categories.filter((c) => !needle || c.name.toLocaleLowerCase('tr-TR').includes(needle))
          if (!cats.length) return null
          return (
            <div key={g.label} className="space-y-1">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[rgb(var(--color-muted))]">{g.label}</p>
              {cats.map((c) => {
                const v = draft[c.id] ?? ''
                const isSaved = !!saved[c.id] && saved[c.id] === v
                const dirty = (saved[c.id] ?? '') !== v
                return (
                  <div key={c.id} className={cn('flex items-center gap-2 rounded-lg border px-2 py-1.5', dirty ? 'border-amber-400 bg-amber-50/40 dark:bg-amber-500/10' : 'border-[rgb(var(--color-border))]')}>
                    <span className="flex w-28 shrink-0 items-center gap-1 truncate text-xs font-semibold sm:w-44 sm:text-sm" title={c.name}>
                      {isSaved ? <Lock className="h-3 w-3 shrink-0 text-emerald-600" aria-label="Sabit ses" /> : null}
                      {c.name}
                    </span>
                    <select
                      value={v}
                      onChange={(e) => {
                        const next = { ...draft }
                        if (e.target.value) next[c.id] = e.target.value
                        else delete next[c.id]
                        setDraft(next)
                      }}
                      className="min-w-0 flex-1 rounded-md border border-[rgb(var(--color-border))] bg-transparent px-1.5 py-1 text-xs"
                    >
                      <option value="">— Otomatik (atanmadı) —</option>
                      {voicesByTier.map(([tier, list]) => (
                        <optgroup key={tier} label={`${TIER_TEXT[tier] ?? tier} · ${TIER_NOTE[tier] ?? ''}`}>
                          {list.map((x) => (
                            <option key={x.name} value={x.name}>{voiceLabel(x.name)} ({GENDER_TEXT[x.gender]})</option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!v || (!!playing && playing !== c.id)}
                      onClick={() => void listen(c.id, v)}
                      title={v ? 'Bu kategorinin örnek haberini bu sesle dinle' : 'Önce bir ses seçin'}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[rgb(var(--color-border))] disabled:opacity-30"
                    >
                      {playing === c.id ? (audioEl ? <Square className="h-3 w-3" /> : <Loader2 className="h-3 w-3 animate-spin" />) : <Play className="h-3 w-3" />}
                    </button>
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>

      <div className="space-y-1 border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-3">
        {msg ? <p className={cn('text-xs', msg.ok ? 'text-emerald-600' : 'text-red-500')}>{msg.ok ? <Check className="mr-1 inline h-3 w-3" /> : null}{msg.text}</p> : null}
        <div className="flex gap-2">
          <button type="button" disabled={!changed || saving} onClick={() => void save()} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 py-2 text-sm font-extrabold text-white disabled:opacity-50">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {changed ? `Kaydet (${changed} değişiklik)` : 'Kaydedildi'}
          </button>
          {changed ? (
            <button type="button" onClick={() => setDraft(saved)} className="rounded-xl border border-[rgb(var(--color-border))] px-3 text-xs font-bold">Vazgeç</button>
          ) : null}
        </div>
      </div>
    </section>
  )
}
