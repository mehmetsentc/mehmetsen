'use client'

/**
 * KATEGORİ SESLERİ (3 Ara 2026) — her kategoriye editörün dinleyip seçtiği SABİT ses.
 *
 * Atanan ses; il sesi, sunucu karakter, Gemini ve seslendirme kartının sesinden önce gelir ve
 * kendiliğinden değişmez. Yalnız Reels stüdyosunda o video için elle seçilen ses onu geçer.
 * «Dinle» örneği, videoda okunacağı gibi okunur (aynı tonlama, standart hız). Her dinleme ≈ 100-200
 * karakter, aylık ücretsiz seslendirme kotasından düşer.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, Loader2, Lock, Play, Save, Square } from 'lucide-react'
import { getAdminCategoryGroups } from '@/constants/config'
import { cn } from '@/lib/utils'
import { autoVoiceForCategory, type VoiceToneOverrides } from '@/lib/reels/voiceTones'
import type { ApiVoicesResponse } from '@/lib/reels/apiVoiceRules'
import type { VoiceTuning } from '@/lib/reels/voiceTuning'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { CategoryVoicesV2 } from '@/components/media-studio/views/ai/CategoryVoicesV2'
import type { TtsUsage } from './TtsUsageMeters'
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
  const { active: shell } = useStudioShell()
  const [saved, setSaved] = useState<Record<string, string>>(data.settings.categoryVoices ?? {})
  const [draft, setDraft] = useState<Record<string, string>>(data.settings.categoryVoices ?? {})
  // SES AYARLARI (18 Ara 2026): kategori → hız, ton, düzey, hoparlör profili, tonlama
  const [savedT, setSavedT] = useState<Record<string, VoiceTuning>>(data.settings.categoryTuning ?? {})
  const [draftT, setDraftT] = useState<Record<string, VoiceTuning>>(data.settings.categoryTuning ?? {})
  const [bulkTuning, setBulkTuning] = useState<VoiceTuning | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [q, setQ] = useState('')
  // TOPLU ATAMA: bir sesi bütün kategorilere / bir gruba tek seferde ver (kaydetmeden önce taslakta görünür)
  const [bulkVoice, setBulkVoice] = useState('')
  const [onlyEmpty, setOnlyEmpty] = useState(false)

  // API MERKEZİ SESLERİ: liste ve kalan kotalar; okunamazsa Google sesleri çalışmaya devam eder
  const [usage, setUsage] = useState<TtsUsage | null>(null)
  const [api, setApi] = useState<ApiVoicesResponse | null>(null)
  const [apiError, setApiError] = useState<string | null>(null)
  const loadUsage = useCallback(async (which: 'all' | 'google' | 'api' = 'all') => {
    await Promise.all([
      which !== 'api' && reelsCall<{ usage: TtsUsage }>('GET', '/api/admin/social/reels/tts-usage').then((r) => r.ok && setUsage(r.data.usage)),
      which !== 'google' && reelsCall<ApiVoicesResponse>('GET', '/api/admin/social/reels/api-voices').then((r) => (r.ok ? (setApi(r.data), setApiError(null)) : setApiError(r.error))),
    ])
  }, [])
  useEffect(() => {
    if (shell) void loadUsage()
  }, [shell, loadUsage])

  const groups = useMemo(() => getAdminCategoryGroups().map((g) => ({ ...g, categories: g.categories.filter((c) => c.id !== 'trend' && c.id !== 'tekrarlayan') })), [])
  const voicesByTier = useMemo(() => {
    const m = new Map<string, typeof data.voices>()
    for (const v of data.voices) m.set(v.tier, [...(m.get(v.tier) ?? []), v])
    return [...m.entries()].sort((a, b) => TIER_ORDER.indexOf(a[0]) - TIER_ORDER.indexOf(b[0]))
  }, [data.voices])
  const changed = useMemo(() => {
    const keys = new Set([...Object.keys(saved), ...Object.keys(draft), ...Object.keys(savedT), ...Object.keys(draftT)])
    return [...keys].filter((k) => (saved[k] ?? '') !== (draft[k] ?? '') || JSON.stringify(savedT[k] ?? null) !== JSON.stringify(draftT[k] ?? null)).length
  }, [saved, draft, savedT, draftT])
  const assigned = Object.keys(saved).length

  // hızlı ikinci tıklamada geç gelen ilk yanıt çalmasın
  const seq = useRef(0)
  // aynı örnek ikinci kez dinlenirse sağlayıcıya gidilmez, kota harcanmaz
  const samples = useRef(new Map<string, string>())
  const stop = () => {
    seq.current++
    audioEl?.pause()
    setAudioEl(null)
    setPlaying(null)
  }

  const listen = async (categoryId: string, voice: string, tuning?: VoiceTuning | null) => {
    if (playing === categoryId) return stop()
    stop()
    setPlaying(categoryId)
    setMsg(null)
    const my = seq.current
    const request = { voice, categoryId: categoryId.startsWith('__') ? undefined : categoryId, ...(tuning ? { tuning } : {}) }
    const key = JSON.stringify(request)
    const kept = samples.current.get(key)
    const r = kept ? { ok: true as const, data: { audio: kept } } : await reelsCall<{ audio: string }>('POST', '/api/admin/social/reels/preview', request)
    if (!kept) {
      if (r.ok) {
        if (samples.current.size >= 20) samples.current.delete(samples.current.keys().next().value!)
        samples.current.set(key, r.data.audio)
      }
      onUsageChange()
      if (shell) void loadUsage(voice.startsWith('api:') ? 'api' : 'google')
    }
    if (my !== seq.current) return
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
    const r = await reelsCall<{ settings: VoiceSettings }>('POST', '/api/admin/social/reels/voices', { categoryVoices: draft, categoryTuning: draftT })
    setSaving(false)
    if (r.ok) {
      const next = r.data.settings.categoryVoices ?? {}
      setSaved(next)
      setDraft(next)
      const nextT = r.data.settings.categoryTuning ?? {}
      setSavedT(nextT)
      setDraftT(nextT)
      onSaved(r.data.settings)
      setMsg({ ok: true, text: `Kaydedildi · ${Object.keys(next).length} kategoride sabit ses` })
    } else setMsg({ ok: false, text: r.error })
  }

  const needle = q.trim().toLocaleLowerCase('tr-TR')

  /** ids kategorilerine bulkVoice'u uygular ('' = otomatiğe döndür). Yalnız taslağı değiştirir; «Kaydet» ile kalıcı olur. */
  const applyBulk = (ids: string[], voice: string, tuning?: VoiceTuning | null) => {
    const next = { ...draft }
    const nextT = { ...draftT }
    let n = 0
    for (const id of ids) {
      if (onlyEmpty && (voice || tuning) && next[id]) continue
      let hit = false
      if (voice) {
        if (next[id] !== voice) hit = true
        next[id] = voice
      } else if (tuning === undefined && next[id]) {
        delete next[id]
        hit = true
      }
      // tuning: nesne = ayarları ver, null = ayarları sıfırla, undefined = ayarlara dokunma
      if (tuning !== undefined) {
        if (JSON.stringify(nextT[id] ?? null) !== JSON.stringify(tuning)) hit = true
        if (tuning) nextT[id] = tuning
        else delete nextT[id]
      }
      if (hit) n++
    }
    setDraft(next)
    setDraftT(nextT)
    setMsg({ ok: true, text: n ? `${n} kategori taslakta değişti — kalıcı olması için «Kaydet»e basın` : 'Değişen kategori yok' })
  }
  const assign = (ids: string[], voice: string) => {
    setDraft({ ...draft, ...Object.fromEntries(ids.map((id) => [id, voice])) })
    setMsg({ ok: true, text: `${ids.length} kategori taslakta değişti — kalıcı olması için «Kaydet»e basın` })
  }
  const allIds = groups.flatMap((g) => g.categories.map((c) => c.id))
  const toneOverrides = (data.settings as { voiceTones?: VoiceToneOverrides }).voiceTones
  const autoOf = (id: string) => autoVoiceForCategory(id, toneOverrides)
  /** Önerilen: boş kategorilere o kategorinin tarz sesini sabitle (atanmışlara dokunmaz). */
  const fillRecommended = () => {
    const next = { ...draft }
    let n = 0
    for (const id of allIds) {
      if (next[id]) continue
      next[id] = autoOf(id).voice
      n++
    }
    setDraft(next)
    setMsg({ ok: true, text: n ? `${n} boş kategoriye önerilen ses yazıldı — kalıcı olması için «Kaydet»e basın` : 'Bütün kategorilerde zaten ses var' })
  }

  if (shell)
    return (
      <CategoryVoicesV2
        {...{ usage, api, apiError, reloadApi: () => void loadUsage('api'), groups, voices: data.voices, saved, draft, savedT, draftT, setDraftT: (d: Record<string, VoiceTuning>) => (setDraftT(d), setMsg(null)), bulkTuning, setBulkTuning, changed, assigned, playing, loaded: !!audioEl, listen, saving, msg, save, q, setQ, bulkVoice, setBulkVoice, onlyEmpty, setOnlyEmpty, allIds, applyBulk, assign, fillRecommended, autoOf }}
        setDraft={(d) => (setDraft(d), setMsg(null))}
        reset={() => (setDraft(saved), setDraftT(savedT), setMsg(null))}
      />
    )

  return (
    <section className="flex flex-col text-sm" data-category-voices>
      <div className="space-y-2 border-b border-[rgb(var(--color-border))] p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="font-extrabold">Kategori sesleri</p>
          <span className="rounded-full bg-[rgb(var(--color-surface))] px-2 py-0.5 text-[11px] font-bold">{assigned} kategoride sabit</span>
        </div>
        <p className="text-[11px] leading-snug text-[rgb(var(--color-muted))]">
          Her kategori için sesi dinleyip seçin ve kaydedin. Kaydedilen ses o kategorinin bütün haber videolarında kullanılır; il sesi, sunucu karakter ve otomatik seçim onu değiştirmez. Yalnız stüdyoda tek bir video için elle ses seçerseniz o video farklı okunur. «Yerel Haber» ve «Kıbrıs Haberleri» sesi bütün alt kategorilerinde geçerlidir; boş bırakılırsa konu kategorisinin sesi kullanılır (ör. Yerel Futbol → Futbol → Spor). Konuşma hızı «Sunucular ve sesler» bölümünden ayarlanır (önerilen 1,00).
        </p>
        <div className="space-y-1.5 rounded-xl border border-red-200 bg-red-50/50 p-2 dark:border-red-900 dark:bg-red-950/20" data-bulk-voice>
          <p className="text-xs font-extrabold">Toplu ses ata</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <select value={bulkVoice} onChange={(e) => setBulkVoice(e.target.value)} aria-label="Toplu atanacak ses" className="min-w-0 flex-1 rounded-md border border-[rgb(var(--color-border))] bg-transparent px-1.5 py-1 text-xs">
              <option value="">— Ses seçin —</option>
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
              disabled={!bulkVoice || (!!playing && playing !== '__bulk')}
              onClick={() => void listen('__bulk', bulkVoice)}
              title="Bu sesi örnek haberle dinle"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[rgb(var(--color-border))] disabled:opacity-30"
            >
              {playing === '__bulk' ? (audioEl ? <Square className="h-3 w-3" /> : <Loader2 className="h-3 w-3 animate-spin" />) : <Play className="h-3 w-3" />}
            </button>
          </div>
          <label className="flex items-center gap-1.5 text-[11px]">
            <input type="checkbox" checked={onlyEmpty} onChange={(e) => setOnlyEmpty(e.target.checked)} />
            Yalnız sesi atanmamış kategorilere uygula
          </label>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" disabled={!bulkVoice} onClick={() => applyBulk(allIds, bulkVoice)} className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-extrabold text-white disabled:opacity-40">
              Bütün kategorilere uygula ({allIds.length})
            </button>
            <button type="button" onClick={() => applyBulk(allIds, '')} className="rounded-lg border border-[rgb(var(--color-border))] px-2.5 py-1 text-xs font-bold">
              Hepsini otomatiğe döndür
            </button>
          </div>
          <div className="space-y-1 rounded-lg border border-emerald-300 bg-emerald-50/60 p-2 dark:border-emerald-900 dark:bg-emerald-950/20" data-recommended-voices>
            <p className="text-[11px] font-extrabold">Önerilen yapılandırma</p>
            <p className="text-[10px] leading-snug text-[rgb(var(--color-muted))]">
              En iyi sonuç: kategorileri <b>otomatik</b> bırakın. Ses haberin tarzına göre seçilir (ör. Spor → WaveNet E, Ekonomi → WaveNet B, Magazin → WaveNet C) ve
              spor kategorisindeki bir vefat haberi bile sakin sesle okunur. Hepsi ücretsiz WaveNet sesleridir (ayda 4 milyon karakter). Her kategoride bir sesi
              kilitlemek isterseniz aşağıdaki düğme boş kategorilere bu önerilen sesleri yazar; o zaman tarz değişince ses değişmez.
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => applyBulk(allIds, '')} className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-extrabold text-white">Önerilen: hepsi otomatik</button>
              <button type="button" onClick={fillRecommended} className="rounded-lg border border-emerald-600 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">Boşlara önerilen sesi sabitle</button>
            </div>
          </div>
          <p className="text-[10px] text-[rgb(var(--color-muted))]">Gruplara tek tek vermek için aşağıda grup adının yanındaki «Bu gruba» düğmesini kullanın. Değişiklikler «Kaydet»e basınca kalıcı olur.</p>
        </div>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Kategori ara…" className="w-full rounded-lg border border-[rgb(var(--color-border))] bg-transparent px-2 py-1.5 text-xs" />
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {groups.map((g) => {
          const cats = g.categories.filter((c) => !needle || c.name.toLocaleLowerCase('tr-TR').includes(needle))
          if (!cats.length) return null
          return (
            <div key={g.label} className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[rgb(var(--color-muted))]">{g.label}</p>
                <button
                  type="button"
                  disabled={!bulkVoice}
                  onClick={() => applyBulk(g.categories.map((c) => c.id), bulkVoice)}
                  title={bulkVoice ? `${voiceLabel(bulkVoice)} sesini bu gruptaki ${g.categories.length} kategoriye ver` : 'Önce yukarıdan toplu atanacak sesi seçin'}
                  className="rounded-md border border-[rgb(var(--color-border))] px-1.5 py-0.5 text-[10px] font-bold disabled:opacity-30"
                >
                  Bu gruba ({g.categories.length})
                </button>
              </div>
              {cats.map((c) => {
                const v = draft[c.id] ?? ''
                const auto = autoOf(c.id)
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
                      <option value="">{`Otomatik · ${voiceLabel(auto.voice)} (${auto.label})`}</option>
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
                      disabled={!!playing && playing !== c.id}
                      onClick={() => void listen(c.id, v || auto.voice)}
                      title={v ? 'Bu kategorinin örnek haberini bu sesle dinle' : `Otomatik sesi (${voiceLabel(auto.voice)}) dinle`}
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
