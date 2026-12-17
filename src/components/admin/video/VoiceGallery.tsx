'use client'

/**
 * SES GALERİSİ — sesleri avatarlı kartlarda dinle, seç, varsayılan yap.
 * Kartın altında sağlayıcı / kalite / ücret ve sesin karakteri (neşeli, coşkulu, anlatı…).
 * «Dinle» örneği ücretsiz seslendirme kotasından ≈100 karakter düşer.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Cpu, Loader2, Play, Search, Square, Star } from 'lucide-react'
import { cn } from '@/lib/utils'
import { VOICE_CATALOG, VOICE_MOODS, voiceProvider, type AvatarLook, type VoiceEntry, type VoiceMood } from '@/lib/reels/voiceCatalog'
import { RATE_PRESETS } from '@/lib/reels/voiceRules'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { VoiceView, type VoiceRow } from '@/components/media-studio/views/kurgu/VoiceView'

/** Çizilmiş özgün sunucu avatarı (SVG) */
export function VoiceAvatar({ look, size = 44, className }: { look: AvatarLook; size?: number; className?: string }) {
  const id = useMemo(() => `va${Math.random().toString(36).slice(2, 8)}`, [])
  const hairBack = look.style === 'uzun' ? <path d="M18 30 Q16 66 26 76 H74 Q84 66 82 30 Q80 10 50 10 Q20 10 18 30 Z" fill={look.hair} /> : look.style === 'atkuyrugu' ? <path d="M72 26 Q92 40 84 66 Q80 52 74 44 Z" fill={look.hair} /> : null
  const hairTop =
    look.style === 'kel' ? null
    : look.style === 'kivircik' ? <g fill={look.hair}>{[26, 36, 46, 56, 66, 74].map((x, i) => <circle key={x} cx={x} cy={i % 2 ? 20 : 24} r="9" />)}</g>
    : look.style === 'topuz' ? <g fill={look.hair}><circle cx="50" cy="10" r="9" /><path d="M27 34 Q28 14 50 14 Q72 14 73 34 Q62 24 50 24 Q38 24 27 34 Z" /></g>
    : <path d="M27 36 Q26 14 50 13 Q74 14 73 36 Q66 22 50 22 Q34 22 27 36 Z" fill={look.hair} />
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={cn('shrink-0 rounded-full', className)} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={look.bg[0]} />
          <stop offset="1" stopColor={look.bg[1]} />
        </linearGradient>
        <clipPath id={`${id}c`}><circle cx="50" cy="50" r="50" /></clipPath>
      </defs>
      <g clipPath={`url(#${id}c)`}>
        <rect width="100" height="100" fill={`url(#${id})`} />
        {hairBack}
        <path d="M14 100 Q16 74 50 72 Q84 74 86 100 Z" fill={look.shirt} />
        <rect x="43" y="56" width="14" height="18" rx="6" fill={look.skin} />
        <ellipse cx="50" cy="40" rx="22" ry="25" fill={look.skin} />
        {hairTop}
        <circle cx="42" cy="42" r="2.6" fill="#1F1F1F" />
        <circle cx="58" cy="42" r="2.6" fill="#1F1F1F" />
        <path d="M43 53 Q50 58 57 53" stroke="#7A3E2B" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        {look.extra === 'gozluk' ? <g fill="none" stroke="#111" strokeWidth="2"><circle cx="42" cy="42" r="6" /><circle cx="58" cy="42" r="6" /><path d="M48 42 H52" /></g> : null}
        {look.extra === 'sakal' ? <path d="M30 46 Q32 66 50 68 Q68 66 70 46 Q64 60 50 60 Q36 60 30 46 Z" fill={look.hair} opacity="0.85" /> : null}
        {look.extra === 'kulaklik' ? <g><path d="M24 40 Q24 12 50 12 Q76 12 76 40" stroke="#111" strokeWidth="4" fill="none" /><rect x="19" y="36" width="9" height="14" rx="3" fill="#111" /><rect x="72" y="36" width="9" height="14" rx="3" fill="#111" /></g> : null}
      </g>
    </svg>
  )
}

/** Onaylı klon ses (Seslendirme Stüdyosu → Ses klonlama) */
export type CloneVoice = { id: string; name: string; gender: 'kadin' | 'erkek'; owner: string; previewUrl: string | null }
export const CLONE_PREFIX = 'clone:'
export const cloneIdOf = (v: string): string | null => (v.startsWith(CLONE_PREFIX) ? v.slice(CLONE_PREFIX.length) : null)

const CLONE_LOOKS: AvatarLook[] = [
  { skin: '#E8B894', hair: '#2B1B12', shirt: '#334155', bg: ['#0EA5E9', '#6366F1'], style: 'uzun' },
  { skin: '#C68B62', hair: '#1C1C1C', shirt: '#1E293B', bg: ['#14B8A6', '#0EA5E9'], style: 'kisa' },
]

export type VoiceFilter = 'tumu' | VoiceMood | 'kadin' | 'erkek'
export const VOICE_FILTERS: Array<{ id: VoiceFilter; label: string }> = [{ id: 'tumu', label: 'Tüm sesler' }, ...VOICE_MOODS, { id: 'kadin', label: 'Kadın' }, { id: 'erkek', label: 'Erkek' }]

export function VoiceGallery({
  value,
  onSelect,
  defaultVoice,
  onDefaultSaved,
  rate,
  onRate,
  compact = false,
  mood: moodProp,
  withClones = false,
}: {
  value: string
  onSelect: (voice: string) => void
  defaultVoice?: string | null
  onDefaultSaved?: (voice: string) => void
  rate?: number
  onRate?: (r: number) => void
  compact?: boolean
  /** Verilirse karakter süzgeci dışarıdan (Kurgu › Ses yan menüsü) gelir ve çipler gizlenir */
  mood?: VoiceFilter
  /** Onaylı klon sesleri de göster (seçilince değer `clone:<id>` olur; üretimi GPU'da, ücretli) */
  withClones?: boolean
}) {
  const shell = useStudioShell().active
  const [clones, setClones] = useState<CloneVoice[]>([])
  useEffect(() => {
    if (!withClones) return
    void reelsCall<{ voices: CloneVoice[] }>('GET', '/api/admin/ai-studio/voices?approved=1').then((r) => r.ok && setClones(r.data.voices ?? []))
  }, [withClones])
  const [moodState, setMood] = useState<VoiceFilter>('tumu')
  const mood = moodProp ?? moodState
  const [q, setQ] = useState('')
  const [showStd, setShowStd] = useState(false)
  const [playing, setPlaying] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const audio = useRef<HTMLAudioElement | null>(null)
  const seq = useRef(0)

  const list = useMemo(() => {
    const f = q.trim().toLocaleLowerCase('tr-TR')
    return VOICE_CATALOG.filter((v) => {
      if (!showStd && v.voice.includes('Standard') && v.voice !== value) return false
      if (mood === 'kadin' || mood === 'erkek') { if (v.gender !== mood) return false }
      else if (mood !== 'tumu' && !v.moods.includes(mood)) return false
      return !f || `${v.name} ${v.traits} ${v.bestFor}`.toLocaleLowerCase('tr-TR').includes(f)
    })
  }, [mood, q, showStd, value])

  const cloneList = useMemo(() => {
    const f = q.trim().toLocaleLowerCase('tr-TR')
    if (mood !== 'tumu' && mood !== 'kadin' && mood !== 'erkek') return []
    return clones.filter((c) => (mood === 'tumu' || c.gender === mood) && (!f || `${c.name} ${c.owner} klon`.toLocaleLowerCase('tr-TR').includes(f)))
  }, [clones, mood, q])

  const listenClone = (c: CloneVoice) => {
    const key = CLONE_PREFIX + c.id
    if (playing === key) return stop()
    stop()
    if (!c.previewUrl) return setMsg('Bu klon sesin dinlenecek test kaydı yok')
    const a = new Audio(c.previewUrl)
    audio.current = a
    setPlaying(key)
    const done = () => setPlaying((p) => (p === key ? null : p))
    a.onended = done
    a.onerror = done
    void a.play().catch(done)
  }

  const stop = () => {
    seq.current++
    audio.current?.pause()
    audio.current = null
    setPlaying(null)
  }
  const listen = async (v: VoiceEntry) => {
    if (playing === v.voice) return stop()
    stop()
    setPlaying(v.voice)
    setMsg(null)
    const my = seq.current
    const r = await reelsCall<{ audio: string }>('POST', '/api/admin/social/reels/preview', { voice: v.voice, rate: rate ?? 1, text: `Merhaba, ben ${v.name.replace(/ \(.*\)$/, '')}. NaHaber'de bugünün öne çıkan gelişmelerini sizin için anlatıyorum.` })
    if (my !== seq.current) return
    if (!r.ok) {
      setPlaying(null)
      setMsg(r.error)
      return
    }
    const b64 = r.data.audio.slice(r.data.audio.indexOf(',') + 1)
    const bin = atob(b64)
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }))
    const a = new Audio(url)
    audio.current = a
    const done = () => {
      setPlaying((p) => (p === v.voice ? null : p))
      URL.revokeObjectURL(url)
    }
    a.onended = done
    a.onerror = done
    void a.play().catch(done)
  }
  const makeDefault = async (voice: string) => {
    setSaving(true)
    const r = await reelsCall<{ settings: { defaultVoice: string | null } }>('POST', '/api/admin/social/reels/voices', { defaultVoice: voice })
    setSaving(false)
    if (r.ok) {
      onDefaultSaved?.(voice)
      setMsg('Varsayılan ses kaydedildi (bütün haber videoları; kategori sesi atanmış kategoriler hariç)')
    } else setMsg(r.error)
  }

  if (shell) {
    const sex = (g: string) => (g === 'kadin' ? 'Kadın' : 'Erkek')
    const rows: VoiceRow[] = [
      ...cloneList.map((c) => ({ key: CLONE_PREFIX + c.id, name: c.name, meta: `${sex(c.gender)} · Sahibi: ${c.owner}`, clone: true, paid: true, onListen: () => listenClone(c) })),
      ...list.map((v) => {
        const pr = voiceProvider(v.voice)
        return { key: v.voice, name: v.name, meta: `${sex(v.gender)} · ${pr.provider} ${pr.quality}`, traits: v.traits, paid: pr.paid, isDefault: defaultVoice === v.voice, onListen: () => void listen(v), onDefault: onDefaultSaved && defaultVoice !== v.voice ? () => void makeDefault(v.voice) : undefined }
      }),
    ]
    return <VoiceView value={value} onSelect={onSelect} rows={rows} playing={playing} loading={!audio.current} q={q} setQ={setQ} mood={mood} setMood={setMood} moods={VOICE_FILTERS} showStd={showStd} setShowStd={setShowStd} saving={saving} msg={msg} />
  }

  return (
    <div className="flex flex-col gap-2" data-voice-gallery>
      <label className="flex h-8 items-center gap-2 rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-2">
        <Search className="h-3.5 w-3.5 text-[rgb(var(--color-muted))]" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ses ara (ör. neşeli, spor, anlatı)" className="min-w-0 flex-1 bg-transparent text-[12px] outline-none" />
      </label>
      <div className="flex flex-wrap gap-1">
        {moodProp ? null : [{ id: 'tumu' as const, label: 'Tümü' }, ...VOICE_MOODS, { id: 'kadin' as const, label: 'Kadın' }, { id: 'erkek' as const, label: 'Erkek' }].map((m) => (
          <button key={m.id} type="button" onClick={() => setMood(m.id)} className={cn('rounded-full border px-2 py-0.5 text-[11px] font-semibold', mood === m.id ? 'border-cyan-400 bg-cyan-400 text-black' : 'border-[rgb(var(--color-border))]')}>
            {m.label}
          </button>
        ))}
        <label className="ml-auto flex items-center gap-1 text-[11px]">
          <input type="checkbox" checked={showStd} onChange={(e) => setShowStd(e.target.checked)} /> Standart sesleri de göster
        </label>
      </div>
      {onRate && rate != null ? (
        <div className="flex flex-wrap items-center gap-1 text-[11px]">
          <span className="font-semibold">Hız:</span>
          {RATE_PRESETS.map((p) => (
            <button key={p.id} type="button" onClick={() => onRate(p.rate)} className={cn('rounded-full border px-2 py-0.5', Math.abs(rate - p.rate) < 0.001 ? 'border-cyan-400 bg-cyan-400/15 font-bold' : 'border-[rgb(var(--color-border))]')}>
              {p.label} {p.rate.toFixed(2).replace('.', ',')}
            </button>
          ))}
        </div>
      ) : null}
      {msg ? <p className="text-[11px] text-[rgb(var(--color-muted))]">{msg}</p> : null}
      {cloneList.length ? (
        <>
          <p className="px-0.5 text-[11px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]">Klon sesler</p>
          <ul className={cn('grid gap-1.5', compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2')} data-clone-voices>
            {cloneList.map((c) => {
              const key = CLONE_PREFIX + c.id
              const on = value === key
              return (
                <li key={c.id} className={cn('flex items-center gap-2 rounded-lg border p-2', on ? 'border-cyan-400 bg-cyan-400/10' : 'border-[rgb(var(--color-border))] hover:border-zinc-400')}>
                  <button type="button" onClick={() => listenClone(c)} className="relative" aria-label={`${c.name} klon sesini dinle`}>
                    <VoiceAvatar look={CLONE_LOOKS[c.gender === 'kadin' ? 0 : 1]} size={46} />
                    <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/35 text-white opacity-0 transition hover:opacity-100">
                      {playing === key ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    </span>
                  </button>
                  <button type="button" onClick={() => onSelect(key)} className="min-w-0 flex-1 text-left">
                    <span className="flex items-center gap-1 text-[13px] font-bold">
                      {c.name}
                      {on ? <Check className="ml-auto h-3.5 w-3.5 text-cyan-500" /> : null}
                    </span>
                    <span className="block truncate text-[11px] text-[rgb(var(--color-muted))]">
                      Sahibi: {c.owner} · {c.gender === 'kadin' ? 'Kadın' : 'Erkek'}
                    </span>
                    <span className="mt-0.5 inline-flex items-center gap-1 rounded bg-violet-500/15 px-1 text-[10px] font-semibold text-violet-700 dark:text-violet-300">
                      <Cpu className="h-3 w-3" aria-hidden /> Klon · kendi GPU’muz · ücretli
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          <p className="px-0.5 pt-1 text-[11px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]">Hazır sesler</p>
        </>
      ) : null}
      <ul className={cn('grid gap-1.5', compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2')}>
        {list.map((v) => {
          const pr = voiceProvider(v.voice)
          const on = value === v.voice
          return (
            <li key={v.voice} className={cn('flex items-center gap-2 rounded-lg border p-2', on ? 'border-cyan-400 bg-cyan-400/10' : 'border-[rgb(var(--color-border))] hover:border-zinc-400')}>
              <button type="button" onClick={() => void listen(v)} className="relative" aria-label={`${v.name} sesini dinle`}>
                <VoiceAvatar look={v.avatar} size={46} />
                <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/35 text-white opacity-0 transition hover:opacity-100">
                  {playing === v.voice ? (audio.current ? <Square className="h-4 w-4" /> : <Loader2 className="h-4 w-4 animate-spin" />) : <Play className="h-4 w-4" />}
                </span>
              </button>
              <button type="button" onClick={() => onSelect(v.voice)} className="min-w-0 flex-1 text-left">
                <span className="flex items-center gap-1 text-[13px] font-bold">
                  {v.name}
                  {defaultVoice === v.voice ? <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-label="Varsayılan" /> : null}
                  {on ? <Check className="ml-auto h-3.5 w-3.5 text-cyan-500" /> : null}
                </span>
                <span className="block truncate text-[11px] text-[rgb(var(--color-muted))]">
                  {pr.provider} · {pr.quality} · {v.gender === 'kadin' ? 'Kadın' : 'Erkek'}
                  {pr.paid ? <span className="ml-1 rounded bg-amber-500/15 px-1 text-amber-700 dark:text-amber-300">kota sonrası ücretli</span> : null}
                </span>
                <span className="block truncate text-[11px]">{v.traits}</span>
                <span className="mt-0.5 flex flex-wrap gap-0.5">
                  {v.moods.map((m) => (
                    <span key={m} className="rounded bg-[rgb(var(--color-surface))] px-1 text-[9px] font-semibold text-[rgb(var(--color-muted))]">{VOICE_MOODS.find((x) => x.id === m)?.label}</span>
                  ))}
                </span>
              </button>
              {onDefaultSaved && defaultVoice !== v.voice ? (
                <button type="button" disabled={saving} onClick={() => void makeDefault(v.voice)} title="Bütün haber videolarında varsayılan ses yap" className="shrink-0 rounded-md border border-[rgb(var(--color-border))] p-1 text-[rgb(var(--color-muted))] hover:text-amber-500 disabled:opacity-40">
                  <Star className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </li>
          )
        })}
      </ul>
      {!list.length ? <p className="p-3 text-center text-[12px] text-[rgb(var(--color-muted))]">Eşleşen ses yok.</p> : null}
      <p className="text-[10px] text-[rgb(var(--color-muted))]">Avatara tıklayınca ses örnek cümleyle okunur (ücretsiz kotadan ≈100 karakter). Yıldız: bütün haber videolarının varsayılan sesi. Karakter etiketleri Chirp 3 HD'de Google'ın tanımı, diğerlerinde NaHaber kullanım önerisidir.</p>
    </div>
  )
}
