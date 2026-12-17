'use client'

/**
 * Seslendirme tarzları — kategori / hassasiyete göre okuma kartları (vefat, asayiş, spor, tarım …).
 * Kart seçimi otomatiktir; burada her kartın okuma talimatı, hızı ve müziği düzenlenir.
 */
import { useState } from 'react'
import { Loader2, RotateCcw, Save } from 'lucide-react'
import { cn } from '@/lib/utils'
import { VOICE_TONES, VOICE_TONE_IDS, type VoiceToneId, type VoiceToneOverrides } from '@/lib/reels/voiceTones'
import { TonesV2 } from '@/components/media-studio/views/ai/TonesV2'
import { reelsCall, voiceLabel as kitVoiceLabel } from './reelsApi'

/** Aynı fiyat katmanı (Standard = WaveNet, 4 $/1M karakter, ayda 4M ücretsiz) — ek maliyet yok. A, C, D kadın · B, E erkek */
const VOICE_CHOICES = (['A', 'B', 'C', 'D', 'E'] as const).flatMap((l) => [`tr-TR-Wavenet-${l}`, `tr-TR-Standard-${l}`])
const voiceLabel = (v: string) => v.replace('tr-TR-', '').replace('-', ' ') + (/[BE]$/.test(v) ? ' · erkek' : ' · kadın')

const MUSIC_LABEL: Record<string, string> = { auto: 'Otomatik', none: 'Müzik yok', sakin: 'Sakin', modern: 'Modern', akustik: 'Akustik', kurumsal: 'Kurumsal', enerjik: 'Enerjik', sondakika: 'Son dakika', lofi: 'Lo-fi' }

/** v2: Media Studio V2'nin Seslendirme Stüdyosu açar; diğer yerlerde eski görünüm kalır. */
export function VoiceTonesPanel({ initial, onSaved, v2 = false }: { initial?: VoiceToneOverrides; onSaved?: () => void; v2?: boolean }) {
  const [draft, setDraft] = useState<VoiceToneOverrides>(initial ?? {})
  const [openId, setOpenId] = useState<VoiceToneId | null>(null)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial ?? {})

  const set = (id: VoiceToneId, patch: Partial<{ prompt: string; script: string; voice: string; rateFactor: number; music: string }>) =>
    setDraft((d) => ({ ...d, [id]: { ...(d[id] ?? {}), ...patch } as VoiceToneOverrides[VoiceToneId] }))
  const reset = (id: VoiceToneId) =>
    setDraft((d) => {
      const n = { ...d }
      delete n[id]
      return n
    })

  const save = async () => {
    setSaving(true)
    setMsg(null)
    const r = await reelsCall('POST', '/api/admin/social/reels/voices', { voiceTones: draft })
    setSaving(false)
    setMsg(r.ok ? { ok: true, text: 'Kaydedildi' } : { ok: false, text: r.error })
    if (r.ok) onSaved?.()
  }

  if (v2)
    return (
      <TonesV2
        {...{ draft, dirty, saving, msg, save, voices: VOICE_CHOICES, voiceName: (v) => `${kitVoiceLabel(v)}, ${/[BE]$/.test(v) ? 'erkek' : 'kadın'}`, music: MUSIC_LABEL }}
        set={(id, p) => (set(id, p), setMsg(null))}
        reset={(id) => (reset(id), setMsg(null))}
        discard={() => (setDraft(initial ?? {}), setMsg(null))}
      />
    )

  return (
    <div className="space-y-2 rounded-xl border border-[rgb(var(--color-border))] p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-bold">Seslendirme tarzları</p>
        <p className="text-[11px] text-[rgb(var(--color-muted))]">Haberin kategorisine ve hassasiyetine göre otomatik seçilir. Her kartın kendi sesi, spiker tonlaması (giriş yükselir, kapanış iner) ve AI yazım talimatı var.</p>
        <button
          type="button"
          disabled={!dirty || saving}
          onClick={() => void save()}
          className="ml-auto inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-bold text-white disabled:opacity-40"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Kaydet
        </button>
      </div>
      {msg && <p className={cn('text-xs', msg.ok ? 'text-emerald-600' : 'text-red-600')}>{msg.text}</p>}
      <div className="grid gap-1.5 sm:grid-cols-2">
        {VOICE_TONE_IDS.map((id) => {
          const base = VOICE_TONES[id]
          const o = draft[id] ?? {}
          const changed = Object.keys(o).length > 0
          const open = openId === id
          return (
            <div key={id} className={cn('rounded-lg border border-[rgb(var(--color-border))]', open && 'sm:col-span-2')}>
              <button type="button" onClick={() => setOpenId(open ? null : id)} className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs">
                <b>{base.label}</b>
                <span className="text-[rgb(var(--color-muted))]">· {voiceLabel(o.voice ?? base.voice)} · {MUSIC_LABEL[o.music ?? base.music]} · hız ×{(o.rateFactor ?? base.rateFactor).toFixed(2)}</span>
                {changed && <span className="ml-auto rounded bg-amber-100 px-1.5 text-[10px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">düzenlendi</span>}
              </button>
              {open && (
                <div className="space-y-2 border-t border-[rgb(var(--color-border))] p-2.5">
                  <label className="block text-[11px] font-semibold">
                    AI yazım talimatı (seslendirme metni bu kurala göre yazılır)
                    <textarea
                      value={o.script ?? base.script}
                      maxLength={400}
                      rows={3}
                      onChange={(e) => set(id, { script: e.target.value })}
                      className="mt-1 w-full rounded-md border border-[rgb(var(--color-border))] bg-transparent p-2 text-xs font-normal"
                    />
                  </label>
                  <label className="block text-[11px] font-semibold">
                    Okuma talimatı (Gemini sesi açıksa)
                    <textarea
                      value={o.prompt ?? base.prompt}
                      maxLength={400}
                      rows={3}
                      onChange={(e) => set(id, { prompt: e.target.value })}
                      className="mt-1 w-full rounded-md border border-[rgb(var(--color-border))] bg-transparent p-2 text-xs font-normal"
                    />
                  </label>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
                    {/* hız kaydırıcısı kaldırıldı: 3 Ara 2026'dan beri bütün videolarda standart hız (×1,0) okunuyor, ayar etkisizdi */}
                    <span className="text-[rgb(var(--color-muted))]">Hız: standart (×1,0)</span>
                    <label className="flex items-center gap-1">
                      Ses
                      <select value={o.voice ?? base.voice} onChange={(e) => set(id, { voice: e.target.value })} className="rounded-md border border-[rgb(var(--color-border))] bg-transparent px-1.5 py-0.5">
                        {VOICE_CHOICES.map((v) => (
                          <option key={v} value={v}>{voiceLabel(v)}</option>
                        ))}
                      </select>
                    </label>
                    <label className="flex items-center gap-1">
                      Müzik
                      <select value={o.music ?? base.music} onChange={(e) => set(id, { music: e.target.value })} className="rounded-md border border-[rgb(var(--color-border))] bg-transparent px-1.5 py-0.5">
                        {Object.entries(MUSIC_LABEL).map(([k, v]) => (
                          <option key={k} value={k}>{v}</option>
                        ))}
                      </select>
                    </label>
                    {changed && (
                      <button type="button" onClick={() => reset(id)} className="ml-auto inline-flex items-center gap-1 text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]">
                        <RotateCcw className="h-3 w-3" /> Varsayılana dön
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
