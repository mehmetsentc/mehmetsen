'use client'

/**
 * VOICE DIRECTOR bölümü — anlatım profili, süre, olay aşaması, cümle yönetimi ve kaynak eşlemesi (26 Ara 2026).
 * Tamamı yerelde hesaplanır; yapay zekâ ya da ses çağrısı yapmaz. Metin değişince plan yeniden kurulur.
 */
import { useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { gateBlock, type FactCheck } from './voiceSource'
import type { VoiceSource } from '@/lib/reels/voiceEditor/quality'
import type { VoiceRoute } from '@/lib/reels/voiceEditor/profileRouter'
import type { VoiceDirection } from '@/lib/reels/voiceEditor/direction'
import { VOICE_PROFILES, VOICE_PROFILE_IDS, type VoiceProfileId } from '@/lib/reels/voiceEditor/profiles'
import { VOICE_DURATIONS, VOICE_DURATION_IDS, durationProblem, type VoiceDurationId, type VoiceEditorOptions } from '@/lib/reels/voiceEditor/options'
import { voiceTextSeconds } from '@/lib/reels/voiceTextRules'

type Plan = {
  route: VoiceRoute
  direction: VoiceDirection | null
  /** Plan sözleşmeye uymuyorsa nedeni; o durumda plan gösterilmez */
  problem: string | null
  support: string
  canPause: boolean
  cliche: string | null
  tones: Record<string, string>
  ends: Record<string, string>
}

function usePlan(text: string, source: VoiceSource | null, value: VoiceEditorOptions, voice: string | null | undefined): Plan | null {
  const [plan, setPlan] = useState<Plan | null>(null)
  const { profile, category } = value
  useEffect(() => {
    if (!source) return setPlan(null)
    let live = true
    const t = setTimeout(() => {
      void Promise.all([import('@/lib/reels/voiceEditor/direction'), import('@/lib/reels/voiceEditor/profileRouter'), import('@/lib/reels/voiceEditor/claims')])
        .then(([d, r, c]) => {
          if (!live) return
          const route = r.routeVoiceProfile({ categoryId: source.categoryId ?? '', title: source.title, summary: source.summary, body: source.body, breaking: source.breaking, profile, voiceCategory: category })
          const built = text.trim() ? d.buildDirection(text, route, source) : null
          const problem = built ? d.directionProblem(built) : null
          const caps = d.voiceCapabilities(voice)
          setPlan({ route, direction: problem ? null : built, problem, support: d.deliverySupport(caps), canPause: caps.breaks, cliche: c.clicheIn(text), tones: d.START_TONE_LABEL, ends: d.END_LABEL })
        })
        .catch(() => live && setPlan(null))
    }, 350)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [text, source, profile, category, voice])
  return plan
}

/**
 * OLGU KAPISI: metin haberin yazmadığı bir aşama, sayı türü, tarih, alıntı ya da görüntü iddiası taşıyorsa editör
 * haberden denetlediğini işaretlemeden metin kullanılamaz. İşaret yalnız o sorun için geçerlidir.
 */
export type FactGate = { problem: string | null; confirmed: boolean; confirm: (v: boolean) => void; blocked: string | null }
export function useFactGate(text: string, source: VoiceSource | null): FactGate {
  const [found, setFound] = useState<FactCheck>({ text: '', source: null, problem: null })
  const [accepted, setAccepted] = useState<string | null>(null)
  useEffect(() => {
    if (!source || !text.trim()) return setFound({ text, source, problem: null })
    let live = true
    const t = setTimeout(() => {
      void import('@/lib/reels/voiceEditor/claims').then((m) => live && setFound({ text, source, problem: m.factProblem(text, source) })).catch(() => live && setFound({ text, source, problem: null }))
    }, 250)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [text, source])
  const problem = found.problem
  const confirmed = !!problem && accepted === problem
  return { problem, confirmed, confirm: (v) => setAccepted(v ? problem : null), blocked: gateBlock(found, text, source, accepted) }
}

export function FactGateNotice({ gate }: { gate: FactGate }) {
  if (!gate.problem) return null
  return (
    <div role="alert" className="space-y-1 rounded-lg border border-red-500 px-2.5 py-2">
      <p className="font-semibold text-red-600">{gate.problem}</p>
      <label className="flex items-center gap-2"><input type="checkbox" checked={gate.confirmed} onChange={(e) => gate.confirm(e.target.checked)} /> Haberden denetledim, bu bilgi doğru</label>
    </div>
  )
}

const RISK = { LOW: 'Olağan', MEDIUM: 'Dikkatli inceleyin', HIGH: 'Hassas haber' } as const
const CLAIM = { matched: 'Haberde var', weak: 'Kısmen var, denetleyin', unsupported: 'Haberde bulunamadı' } as const

export function VoiceDirectorSection({ value, onChange, text, source, voice, busy, spoken, canApply, field }: {
  value: VoiceEditorOptions
  onChange: (p: Partial<VoiceEditorOptions>) => void
  text: string
  source: VoiceSource | null
  voice?: string | null
  busy: boolean
  spoken: boolean
  /** Bu ekranın ürettiği video cümle duraklarını taşır (Reels Stüdyosu) */
  canApply: boolean
  field: string
}) {
  const plan = usePlan(text, source, value, voice)
  const [tab, setTab] = useState<'plan' | 'okunus' | 'kaynak'>('plan')
  const route = plan?.route
  const d = plan?.direction
  const p = route ? VOICE_PROFILES[route.profile] : null
  const seconds = voiceTextSeconds(text)
  const tooLong = value.duration && text.trim() ? durationProblem(seconds, value.duration) : null
  const loose = d?.claims.filter((c) => c.status !== 'matched').length ?? 0
  const alert = !!route && route.risk !== 'LOW'
  const setDuration = (v: string) => (v ? onChange({ duration: v as VoiceDurationId, limit: VOICE_DURATIONS[v as VoiceDurationId].limit }) : onChange({ duration: undefined }))
  return (
    <details className={cn('group/vd rounded-lg border', alert ? 'border-amber-500' : 'border-[rgb(var(--color-border))]')}>
      <summary className="flex cursor-pointer list-none items-center gap-2 px-2.5 py-2 [&::-webkit-details-marker]:hidden">
        <span className="shrink-0 font-bold">Ses yönetimi</span>
        <span className="min-w-0 flex-1 truncate text-right text-[rgb(var(--color-muted))]">{p ? p.label : 'Profil haber okununca belirlenir'}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 transition-transform group-open/vd:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-2 px-2.5 pb-2.5">
        <div className="grid gap-2.5 sm:grid-cols-2">
          <label className="block">Anlatım profili
            <select className={field} disabled={busy} value={value.profile ?? 'auto'} onChange={(e) => onChange({ profile: e.target.value === 'auto' ? undefined : (e.target.value as VoiceProfileId) })}>
              <option value="auto">{p && !value.profile ? `Otomatik (${p.label})` : 'Otomatik'}</option>
              {VOICE_PROFILE_IDS.map((id) => <option key={id} value={id}>{VOICE_PROFILES[id].label}</option>)}
            </select>
          </label>
          <label className="block">Hedef süre
            <select className={field} disabled={busy} value={value.duration ?? ''} onChange={(e) => setDuration(e.target.value)}>
              <option value="">Karakter sınırına göre</option>
              {VOICE_DURATION_IDS.map((id) => <option key={id} value={id}>{VOICE_DURATIONS[id].label} · {VOICE_DURATIONS[id].sec.join('-')} sn</option>)}
            </select>
          </label>
        </div>
        {route?.fallback ? <p className="text-amber-700 dark:text-amber-300">Haber hiçbir profile uymadı, nötr haber anlatımı kullanılıyor. Uygun profili listeden seçebilirsiniz.</p> : null}
        {tooLong ? <p className="text-amber-700 dark:text-amber-300">{tooLong}</p> : null}
        {plan?.cliche ? <p className="text-amber-700 dark:text-amber-300">Metinde kalıp ifade var: «{plan.cliche}». Haberdeki somut bilgiyle değiştirin.</p> : null}
        {route && p ? (
          <dl className="space-y-0.5">
            <div><dt className="inline font-semibold">Durum: </dt><dd className={cn('inline', alert && 'text-amber-700 dark:text-amber-300')}>{RISK[route.risk]}{route.review.length ? ` (${route.review.join(', ')})` : ''}</dd></div>
            {route.status ? <div><dt className="inline font-semibold">Olayın aşaması: </dt><dd className="inline">{route.status.label}</dd></div> : null}
            <div><dt className="inline font-semibold">Ton: </dt><dd className="inline">{p.tone}</dd></div>
            <div><dt className="inline font-semibold">Yayından önce denetleyin: </dt><dd className="inline">{p.evidence}</dd></div>
          </dl>
        ) : null}
        {plan?.problem ? <p className="text-amber-700 dark:text-amber-300">Cümle planı kurulamadı: {plan.problem} Metin düz okunur.</p> : null}
        {d ? (
          <>
            <div role="group" aria-label="Plan görünümü" className="flex flex-wrap gap-3 border-b border-[rgb(var(--color-border))]">
              {([['plan', 'Cümle planı'], ['okunus', 'Okunuş'], ['kaynak', loose ? `Haberdeki karşılığı (${loose} uyarı)` : 'Haberdeki karşılığı']] as const).map(([id, label]) => (
                <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className={cn('-mb-px border-b-2 py-1 font-semibold', tab === id ? 'border-blue-600 text-blue-700 dark:text-blue-300' : 'border-transparent text-[rgb(var(--color-muted))]')}>{label}</button>
              ))}
            </div>
            {tab === 'okunus' ? <p className="leading-relaxed">{d.spokenText}</p> : (
              <ol className="max-h-72 space-y-2 overflow-y-auto">
                {d.sentences.map((s, n) => {
                  const c = d.claims[n]
                  return (
                    <li key={s.id}>
                      <p className="leading-relaxed">{s.text}</p>
                      {tab === 'plan' ? (
                        <p className="text-[rgb(var(--color-muted))]">{plan!.tones[s.startTone]} · Vurgu: {s.emphasis.join(', ') || 'yok'} · Yoğunluk {s.intensity}/5 · {s.pauseAfterMs ? `Durak ${s.pauseAfterMs} ms` : 'Son cümle'} · {plan!.ends[s.endContour]}</p>
                      ) : c ? (
                        <p className={cn(c.status === 'matched' ? 'text-[rgb(var(--color-muted))]' : 'text-amber-700 dark:text-amber-300')}>{CLAIM[c.status]}{c.sourceRef ? `: «${c.sourceRef}»` : ''}{c.attributionRequired ? ' Haber bunu iddia olarak aktarıyor; sahibiyle söyleyin.' : ''}</p>
                      ) : null}
                    </li>
                  )
                })}
              </ol>
            )}
          </>
        ) : null}
        {spoken && plan ? (
          <div className="space-y-1">
            {canApply ? <label className={cn('flex items-center gap-2', !plan.canPause && 'opacity-60')}>
              <input type="checkbox" disabled={busy || !plan.canPause} checked={!!value.pauses && plan.canPause} onChange={(e) => onChange({ pauses: e.target.checked || undefined })} /> Cümle duraklarını sese uygula
            </label> : null}
            <p className="text-[rgb(var(--color-muted))]">{canApply ? plan.support : 'Plan burada yol gösterir. Cümle durakları yalnız Reels Stüdyosu’nda üretilen videoda sese uygulanabilir.'}</p>
          </div>
        ) : null}
      </div>
    </details>
  )
}
