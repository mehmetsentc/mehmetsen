'use client'

/**
 * NAHABER VOICE EDITOR — seslendirme metninin seçenekleri, metin işlemleri ve kalite denetimi (22 Ara 2026).
 * Paylaşım penceresi (VoiceTextStep) ve Media Studio aynı paneli kullanır. Metni kendisi değiştirmez:
 * yazdırma ve düzenleme yalnız düğmeye basınca, üst bileşenin verdiği işlevle yapılır.
 */
import { audioFromData } from '@/lib/client/playAudioData'
import { previewLead } from '@/lib/text/sentenceDots'
import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Check, ChevronDown, Loader2, Play, RotateCcw, Square } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  VOICE_ACTIONS, VOICE_ACTION_IDS, VOICE_CATEGORIES, VOICE_CATEGORY_IDS, VOICE_LIMIT_HARD, VOICE_LIMIT_MIN, VOICE_LIMIT_PRESETS, VOICE_STYLES, VOICE_STYLE_IDS,
  VOICE_NOTES_MAX, voiceLimit, type VoiceActionId, type VoiceCategoryId, type VoiceEditorOptions, type VoiceStyleId,
} from '@/lib/reels/voiceEditor/options'
import { newsDepth } from '@/lib/reels/voiceEditor/newsDepth'
import { FACEBOOK_REEL_VOICE_SECONDS, voiceTextSeconds } from '@/lib/reels/voiceTextRules'
import type { VoiceCheck, VoiceSource } from '@/lib/reels/voiceEditor/quality'
import { FactGateNotice, VoiceDirectorSection, type FactGate } from './VoiceDirectorSection'
import { reelsCall } from './reelsApi'

const SWITCHES = [
  ['strongLead', 'Güçlü haber girişi'],
  ['eventDate', 'Olay tarihini belirt'],
  ['socialSafe', 'Sosyal medyaya uygun yayın dili'],
  ['ttsReady', 'Doğal Türkçe ses uyumu'],
] as const

/** Kalite denetimi tarayıcıda çalışır (AI çağrısı yok); kodu panel açılınca yüklenir. */
function useChecks(text: string, limit: number, source: VoiceSource | null, eventDate: boolean): VoiceCheck[] {
  const [checks, setChecks] = useState<VoiceCheck[]>([])
  useEffect(() => {
    if (!text.trim()) return setChecks([])
    let live = true
    const t = setTimeout(() => {
      void import('@/lib/reels/voiceEditor/quality').then((m) => live && setChecks(m.voiceQuality(text, { limit, source, eventDate }))).catch(() => undefined)
    }, 350)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [text, limit, source, eventDate])
  return checks
}

function Listen({ text, voice, rate, pauses, className }: { text: string; voice: string; rate?: number | null; pauses: () => Promise<{ leadMs: number; midMs: number } | null>; className: string }) {
  const [state, setState] = useState<'idle' | 'load' | 'play'>('idle')
  const [error, setError] = useState<string | null>(null)
  const audio = useRef<HTMLAudioElement | null>(null)
  const release = useRef<() => void>(() => undefined)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      audio.current?.pause()
      release.current()
    }
  }, [])
  const stop = () => {
    audio.current?.pause()
    release.current()
    setState('idle')
  }
  const play = async () => {
    setState('load')
    setError(null)
    const p = await pauses()
    const r = await reelsCall<{ audio: string }>('POST', '/api/admin/social/reels/preview', { voice, text: previewLead(text), ...(p ? { pauses: p } : {}), ...(rate && rate !== 1 ? { rate } : {}) })
    if (!alive.current) return
    if (!r.ok) return setState('idle'), setError(r.error)
    const fail = () => {
      release.current()
      if (alive.current) setState('idle'), setError('Ses çalınamadı; yeniden deneyin')
    }
    try {
      const clip = audioFromData(r.data.audio)
      audio.current = clip.audio
      release.current = clip.release
      clip.audio.onended = () => {
        clip.release()
        if (alive.current) setState('idle')
      }
      await clip.audio.play()
      if (alive.current) setState('play')
      else clip.audio.pause()
    } catch {
      fail()
    }
  }
  return (
    <>
      <button type="button" disabled={state === 'load' || text.trim().length < 25} onClick={() => (state === 'play' ? stop() : void play())} className={className} title="Metnin ilk cümleleri haberin sesiyle okunur">
        {state === 'load' ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> : state === 'play' ? <Square className="h-3 w-3" aria-hidden /> : <Play className="h-3 w-3" aria-hidden />}
        {state === 'play' ? 'Durdur' : 'Girişi dinle'}
      </button>
      {error ? <span role="alert" className="text-red-600">{error}</span> : null}
    </>
  )
}

const DEPTH_LABEL = { dusuk: 'düşük', orta: 'orta', iyi: 'iyi' } as const

/** HABER BİLGİ PUANI: haberde metni taşıyacak kadar bilgi var mı; yoksa editör araştırıp ekler, metin onunla yazılır. */
function StoryDepth({ source, notes, onNotes, busy, onRewrite, chip, field }: { source: VoiceSource | null; notes: string; onNotes: (v: string) => void; busy: boolean; onRewrite: () => void; chip: string; field: string }) {
  const d = source ? newsDepth({ ...source, notes }) : null
  const low = d?.level === 'dusuk'
  const others = source?.sources ?? []
  return (
    <details open={low || !!notes || undefined} className={cn('group/eb rounded-lg border', low ? 'border-amber-500' : 'border-[rgb(var(--color-border))]')}>
      <summary className="flex cursor-pointer list-none items-center gap-2 px-2.5 py-2 [&::-webkit-details-marker]:hidden">
        {d ? <span className="font-bold">Haber bilgi puanı: <span className={cn('tabular-nums', low && 'text-red-600')}>{d.score}/100 · {DEPTH_LABEL[d.level]}</span></span> : <span className="font-bold">Ek bilgi</span>}
        <span className="min-w-0 flex-1 truncate text-right text-[rgb(var(--color-muted))]">{notes.trim() ? 'Ek bilgi yazıldı' : 'Ek bilgi yaz'}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 transition-transform group-open/eb:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-1.5 px-2.5 pb-2.5">
        {low ? <p className="text-amber-700 dark:text-amber-300">Haberde dolu bir seslendirmeye yetecek bilgi yok; yapay zekâ olmayan bilgiyi uydurmaz. Araştırıp aşağıya ekleyin.</p> : null}
        {d?.missing.length ? <p><span className="font-semibold">Haberde bulunamayan:</span> {d.missing.join(', ')}</p> : null}
        {others.length ? <p className="text-[rgb(var(--color-muted))]">Aynı olay için bakılan diğer kaynaklar: {others.join(', ')}</p> : null}
        <textarea className={cn(field, 'block w-full resize-y leading-relaxed')} rows={4} maxLength={VOICE_NOTES_MAX} value={notes} disabled={busy} onChange={(e) => onNotes(e.target.value)} aria-label="Ek bilgi" placeholder="Araştırdığınız bilgileri yazın ya da yapıştırın: kim, ne zaman, nerede, kaç kişi, yetkili ne dedi" />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={busy || notes.trim().length < 10} onClick={onRewrite} className={chip}>Ek bilgiyle yeniden yaz</button>
          <span className="text-[rgb(var(--color-muted))]">Yalnız bu seslendirmede kullanılır; sitedeki haber değişmez.</span>
        </div>
      </div>
    </details>
  )
}

export function VoiceEditorPanel({ value, onChange, text, busy, onAction, onUndo, undoLabel = 'Önceki metne dön', stale, source, sourceFailed, voice, rate, spoken = true, studio, gate, canApplyPauses = false }: {
  value: VoiceEditorOptions
  onChange: (v: VoiceEditorOptions) => void
  text: string
  busy: boolean
  onAction: (id: VoiceActionId) => void
  onUndo?: (() => void) | null
  undoLabel?: string
  /** Seçenekler, ekrandaki metin yazıldıktan sonra değişti */
  stale?: boolean
  source: VoiceSource | null
  /** Haber metni alınamadı: metin haberle karşılaştırılmadı */
  sourceFailed?: boolean
  voice?: string | null
  rate?: number | null
  spoken?: boolean
  /** Media Studio görünümü (.st-*) */
  studio?: boolean
  /** Haberde dayanağı olmayan bilgi: onaylanmadan metin kullanılmaz */
  gate?: FactGate
  canApplyPauses?: boolean
}) {
  const preset = (VOICE_LIMIT_PRESETS as readonly number[]).includes(value.limit)
  const [custom, setCustom] = useState(!preset)
  const [draft, setDraft] = useState(String(value.limit))
  const checks = useChecks(text, value.limit, source, value.eventDate)
  const bad = checks.filter((c) => c.level !== 'ok')
  const set = (p: Partial<VoiceEditorOptions>) => onChange({ ...value, ...p })
  const field = studio ? 'st-input' : 'mt-0.5 w-full rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-2 py-1.5 text-xs'
  const chip = studio ? 'st-btn st-btn-secondary st-btn-sm' : 'inline-flex items-center gap-1 rounded-full border border-[rgb(var(--color-border))] px-2.5 py-1 font-semibold hover:border-blue-500 disabled:opacity-50'
  const seconds = voiceTextSeconds(text)
  const auto = source?.category ? `Otomatik algıla (${VOICE_CATEGORIES[source.category].label})` : 'Otomatik algıla'
  const has = text.trim().length >= 25
  /** «Girişi dinle» videoda duyulacak duraklarla okur */
  const pauses = async () => {
    if (!value.pauses || !source) return null
    const [d, r] = await Promise.all([import('@/lib/reels/voiceEditor/direction'), import('@/lib/reels/voiceEditor/profileRouter')])
    return d.pausesFor(r.routeVoiceProfile({ categoryId: source.categoryId ?? '', title: source.title, summary: source.summary, body: source.body, breaking: source.breaking, profile: value.profile, voiceCategory: value.category }))
  }
  const commit = () => {
    const n = voiceLimit(draft)
    setDraft(String(n))
    set({ limit: n, ...(n !== value.limit ? { duration: undefined } : {}) })
  }
  return (
    <div className="space-y-2 text-xs">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Metin işlemleri">
        {VOICE_ACTION_IDS.map((id) => (
          <button key={id} type="button" disabled={busy || (id !== 'yeniden' && !has)} onClick={() => onAction(id)} className={chip}>{VOICE_ACTIONS[id].label}</button>
        ))}
        {onUndo ? <button type="button" disabled={busy} onClick={onUndo} className={chip}><RotateCcw className="h-3 w-3" aria-hidden /> {undoLabel}</button> : null}
        {spoken && voice ? <Listen text={text} voice={voice} rate={rate} pauses={pauses} className={chip} /> : null}
      </div>
      <details className="group/ve rounded-lg border border-[rgb(var(--color-border))]">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-2.5 py-2 [&::-webkit-details-marker]:hidden">
          <span className="font-bold">Anlatım seçenekleri</span>
          <span className="min-w-0 flex-1 truncate text-right text-[rgb(var(--color-muted))]">{VOICE_STYLES[value.style].label} · {value.limit} karakter</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 transition-transform group-open/ve:rotate-180" aria-hidden />
        </summary>
        <div className="grid gap-2.5 px-2.5 pb-2.5 sm:grid-cols-2">
          <label className="block">Haber kategorisi
            <select className={field} value={value.category} onChange={(e) => set({ category: e.target.value as VoiceCategoryId | 'auto' })}>
              <option value="auto">{auto}</option>
              {VOICE_CATEGORY_IDS.map((id) => <option key={id} value={id}>{VOICE_CATEGORIES[id].label}</option>)}
            </select>
          </label>
          <label className="block">Sunum tarzı
            <select className={field} value={value.style} onChange={(e) => set({ style: e.target.value as VoiceStyleId })}>
              {VOICE_STYLE_IDS.map((id) => <option key={id} value={id}>{VOICE_STYLES[id].label}</option>)}
            </select>
          </label>
          <label className="block">Karakter sınırı
            <select className={field} value={custom || !preset ? 'ozel' : String(value.limit)} onChange={(e) => (e.target.value === 'ozel' ? (setCustom(true), setDraft(String(value.limit))) : (setCustom(false), set({ limit: Number(e.target.value), duration: undefined })))}>
              {VOICE_LIMIT_PRESETS.map((n) => <option key={n} value={n}>{n}{n === 860 ? ' (varsayılan)' : ''} · yaklaşık {Math.round(n / 14)} sn</option>)}
              <option value="ozel">Özel</option>
            </select>
          </label>
          {custom || !preset ? (
            <label className="block">Özel sınır ({VOICE_LIMIT_MIN}-{VOICE_LIMIT_HARD})
              <input className={field} type="number" inputMode="numeric" min={VOICE_LIMIT_MIN} max={VOICE_LIMIT_HARD} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), commit())} />
            </label>
          ) : null}
          <div className="grid gap-1.5 sm:col-span-2 sm:grid-cols-2">
            {SWITCHES.map(([k, label]) => (
              <label key={k} className="flex items-center gap-2"><input type="checkbox" checked={value[k]} onChange={(e) => set({ [k]: e.target.checked })} /> {label}</label>
            ))}
          </div>
        </div>
      </details>
      <VoiceDirectorSection value={value} onChange={(p) => { if (p.limit) setDraft(String(p.limit)); set(p) }} text={text} source={source} voice={voice} busy={busy} spoken={spoken} canApply={canApplyPauses} field={field} />
      {sourceFailed && has && !busy ? <p role="alert" className="text-amber-700 dark:text-amber-300">Olgu denetimi yapılamadı: haber metni alınamadı. Kullanmadan önce metni haberle karşılaştırın.</p> : null}
      {gate && !busy ? <FactGateNotice gate={gate} /> : null}
      <StoryDepth source={source} notes={value.notes ?? ''} onNotes={(v) => set({ notes: v || undefined })} busy={busy} onRewrite={() => onAction('yeniden')} chip={chip} field={field} />
      {stale && has ? <p className="text-amber-700 dark:text-amber-300">Seçenekler değişti. Metne uygulamak için «Yeniden oluştur»a basın.</p> : null}
      {spoken && seconds > FACEBOOK_REEL_VOICE_SECONDS ? <p className="text-amber-700 dark:text-amber-300">Bu metin yaklaşık {seconds} saniye sürer. Facebook Reels 90 saniyeden uzun videoyu kabul etmeyebilir.</p> : null}
      {checks.length && !busy ? (
        <details className="group/kd" open={bad.length > 0 && bad.length <= 3}>
          <summary className="flex cursor-pointer list-none items-center gap-1.5 font-semibold [&::-webkit-details-marker]:hidden">
            {bad.length ? <AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-hidden /> : <Check className="h-3.5 w-3.5 text-green-600" aria-hidden />}
            Kalite denetimi: {bad.length ? `${bad.length} uyarı` : `${checks.length} denetim uygun`}{source ? '' : ' · haberle karşılaştırılmadı'}
            <ChevronDown className="h-3 w-3 transition-transform group-open/kd:rotate-180" aria-hidden />
          </summary>
          <ul className="mt-1 space-y-0.5">
            {[...bad, ...checks.filter((c) => c.level === 'ok')].map((c) => (
              <li key={c.id} className={cn(c.level === 'fail' ? 'text-red-600' : c.level === 'warn' ? 'text-amber-700 dark:text-amber-300' : 'text-[rgb(var(--color-muted))]')}>
                <span className="font-semibold">{c.label}:</span> {c.note}
              </li>
            ))}
            {source ? null : <li className="text-[rgb(var(--color-muted))]">{sourceFailed ? 'Haber metni alınamadı. Metni haberle kendiniz karşılaştırın.' : 'Haber metni bekleniyor; karşılaştırma gelince yapılır.'}</li>}
          </ul>
        </details>
      ) : null}
    </div>
  )
}
