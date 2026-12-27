/**
 * VOICE DIRECTOR — cümle yönetimi (26 Ara 2026 master talimatı, bölüm 10, 13 ve 14).
 * Üç ayrı veri: ekrandaki metin, okunan metin ve teslim planı. Plan makine verisidir, HİÇBİR ZAMAN sese metin olarak gitmez;
 * sese yalnız motorun desteklediği alan (durak ya da ayrı stil talimatı) iletilir. Saf modül.
 */
import { sentencesOf } from '../director'
import { parseApiVoice } from '../apiVoiceRules'
import { supportsSsmlProsody, type SentencePauses } from '../newsProsody'
import { toSpokenTurkish } from '../ttsNormalize'
import { claimLedger, type Claim, type ClaimSource } from './claims'
import { VOICE_PROFILES, VOICE_PROFILE_VERSION, isVoiceProfile, type VoiceProfileId } from './profiles'
import type { VoiceRoute } from './profileRouter'

export type SentenceCard = {
  id: string
  text: string
  startTone: 'canli' | 'sakin' | 'dogal' | 'kapanis'
  emphasis: string[]
  intensity: 1 | 2 | 3 | 4
  pauseAfterMs: number
  endContour: 'rise_fall' | 'fall' | 'settle'
  claimIds: string[]
}
export type VoiceDirection = {
  schemaVersion: '1.0'
  profileVersion: string
  profileId: VoiceProfileId
  locale: 'tr-TR'
  displayText: string
  spokenText: string
  paceWpm: number
  estimatedSeconds: number
  sentences: SentenceCard[]
  claims: Claim[]
  reviewRequired: boolean
}
export const START_TONE_LABEL = { canli: 'Canlı, kontrollü giriş', sakin: 'Sakin, net giriş', dogal: 'Doğal geçiş', kapanis: 'Son durum, daha sakin' } as const
export const END_LABEL = { rise_fall: 'ölçülü yükselir, iner', fall: 'doğal iniş', settle: 'kararlı düşüş' } as const

const LEAD_MS = { 1: 360, 2: 330, 3: 300, 4: 280 } as const
const MID_MS = { 1: 360, 2: 300, 3: 270, 4: 240 } as const
/** Giriş sonrası 280-360 ms, orta cümle 240-360 ms, sonda durak yok; sakin haberde uzun. */
export const pausesFor = (r: Pick<VoiceRoute, 'intensity'>): SentencePauses => ({ leadMs: LEAD_MS[r.intensity], midMs: MID_MS[r.intensity] })

const EMPHASIS: RegExp[] = [
  /kontrol altına alındı|söndürüldü|gözaltına alındı|tutuklandı|hayatını kaybetti|yaşamını yitirdi|kabul edildi|yürürlüğe girdi|imzaladı|kurtarıldı|yeniden açıldı|yakalandı/iu,
  /henüz \p{L}+(?: \p{L}+)?/iu,
  /(?:yüzde |%)\d+(?:[.,]\d+)?|\d+(?:[.,:-]\d+)*(?: (?:bin|milyon|milyar|trilyon))?(?: (?!ve |ile |yaşındaki)\p{L}+)?/u,
]
/** Metinden seçilmiş 1-2 vurgu; bulunamazsa cümlenin yüklem öbeği. */
function emphasisOf(s: string): string[] {
  const out: string[] = []
  for (const re of EMPHASIS) {
    const m = s.match(re)?.[0]?.trim()
    if (m && !out.some((x) => x.includes(m) || m.includes(x))) out.push(m)
    if (out.length === 2) return out
  }
  if (!out.length) {
    const w = s.replace(/[.!?…"”»]+$/u, '').split(' ')
    if (w.length > 1) out.push(w.slice(-2).join(' '))
  }
  return out
}

const words = (t: string) => t.split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w)).length

export function buildDirection(text: string, route: VoiceRoute, source?: ClaimSource | null): VoiceDirection {
  const displayText = text.replace(/\s+/g, ' ').trim()
  const ss = displayText ? sentencesOf(displayText) : []
  const claims = source ? claimLedger(displayText, source) : []
  const p = pausesFor(route)
  const k = route.intensity
  const last = ss.length - 1
  const calm = Math.max(1, k - 1) as 1 | 2 | 3 | 4
  const sentences = ss.map((s, n): SentenceCard => ({
    id: `s${n + 1}`,
    text: s,
    startTone: n === 0 ? (k >= 3 ? 'canli' : 'sakin') : n === last ? 'kapanis' : 'dogal',
    emphasis: emphasisOf(s),
    intensity: n === 0 ? k : calm,
    pauseAfterMs: n === last ? 0 : n === 0 ? p.leadMs : p.midMs,
    endContour: n === 0 && last > 0 && !route.grave && (VOICE_PROFILES[route.profile] as { leadRise?: boolean }).leadRise ? 'rise_fall' : n === last ? 'settle' : 'fall',
    claimIds: claims[n] ? [claims[n]!.id] : [],
  }))
  const paceWpm = Math.round((route.wpm[0] + route.wpm[1]) / 2)
  const spokenText = toSpokenTurkish(displayText, null, { exact: true })
  const pauses = sentences.reduce((a, s) => a + s.pauseAfterMs, 0)
  return {
    schemaVersion: '1.0', profileVersion: VOICE_PROFILE_VERSION, profileId: route.profile, locale: 'tr-TR', displayText, spokenText, paceWpm,
    estimatedSeconds: Math.round((words(spokenText) / paceWpm) * 60 + pauses / 1000), sentences, claims, reviewRequired: route.review.length > 0,
  }
}

const TONES = new Set(Object.keys(START_TONE_LABEL))
const ENDS = new Set(Object.keys(END_LABEL))
/** Sözleşme denetimi: bilinmeyen değer, eksik cümle ya da metinde geçmeyen vurgu varsa plan KULLANILMAZ (düz okuma). */
export function directionProblem(d: VoiceDirection): string | null {
  if (d.schemaVersion !== '1.0' || d.locale !== 'tr-TR') return 'Plan sürümü tanınmıyor.'
  if (!isVoiceProfile(d.profileId)) return 'Anlatım profili tanınmıyor.'
  if (!d.sentences.length || d.sentences.map((s) => s.text).join(' ') !== d.displayText) return 'Cümleler metinle aynı değil.'
  for (const [n, s] of d.sentences.entries()) {
    if (!TONES.has(s.startTone) || !ENDS.has(s.endContour) || ![1, 2, 3, 4].includes(s.intensity)) return `${n + 1}. cümlenin ton bilgisi geçersiz.`
    if (!Number.isInteger(s.pauseAfterMs) || s.pauseAfterMs < 0 || s.pauseAfterMs > 650) return `${n + 1}. cümlenin durağı geçersiz.`
    if (s.emphasis.length > 2 || s.emphasis.some((e) => !s.text.includes(e))) return `${n + 1}. cümlenin vurgusu metinde yok.`
    if (/[<>[\]{}]/.test(s.text)) return `${n + 1}. cümlede okunmaması gereken işaret var.`
  }
  return null
}

/** Stil talimatı alan motora AYRI alanda gider (Gemini); okunan metne karışmaz. */
export function directionStyle(r: Pick<VoiceRoute, 'intensity' | 'profile' | 'grave'>): string {
  const k = r.intensity
  return `${VOICE_PROFILES[r.profile].tone} İlk cümle ${k >= 3 ? 'canlı ama bağırmadan' : 'sakin ve net'}, orta bölüm doğal haberci temposunda, son cümle biraz daha sakin ve kararlı bitsin. Yalnız verilen metni oku; söz ekleme${r.grave ? '; dramatize etme' : ''}.`
}

/** Üretime giden teslim planı: sese yalnız motorun desteklediği alanı `voice.ts` iletir. */
export const deliveryOf = (r: VoiceRoute): { pauses: SentencePauses; style: string } => ({ pauses: pausesFor(r), style: directionStyle(r) })

/**
 * YETENEK KAYDI: sesin bizim bağdaştırıcımızla GERÇEKTEN aldığı denetimler (kod incelemesi, 26 Ara 2026).
 * null = doğrulanmadı. Doğrulanmayan ya da olmayan yetenek için düz metin gider ve «uygulandı» denmez.
 */
export type VoiceCapabilities = {
  family: string
  stylePrompt: boolean; ssml: boolean; breaks: boolean; phoneme: boolean
  prosody: boolean | null; emphasis: boolean | null; inlineTags: boolean | null; speechMarks: boolean | null; wordTimestamps: boolean | null
  rate: boolean
  verifiedAt: string
}
const NO_RATE = new Set(['google-gemini-tts', 'cloudflare-workers-ai', 'deepgram', 'speechify', 'patientdesk', 'ditfa'])
const plainCaps = (family: string, rate: boolean): VoiceCapabilities => ({ family, stylePrompt: false, ssml: false, breaks: false, phoneme: false, prosody: null, emphasis: null, inlineTags: null, speechMarks: null, wordTimestamps: null, rate, verifiedAt: '2026-12-26' })
export function voiceCapabilities(voice: string | null | undefined, gemini = false): VoiceCapabilities {
  if (gemini) return { ...plainCaps('Gemini', false), stylePrompt: true }
  const v = voice ?? ''
  const api = parseApiVoice(v)
  if (api) return plainCaps(`API Merkezi · ${api.provider}`, !NO_RATE.has(api.provider))
  if (supportsSsmlProsody(v)) return { ...plainCaps('Google (SSML)', true), ssml: true, breaks: true, phoneme: true }
  if (/Chirp3?-/.test(v)) return plainCaps('Google Chirp 3 HD', true)
  return plainCaps(v ? 'Tanınmayan ses' : 'Ses seçilmedi', !!v)
}
/** Editöre söylenen dürüst özet: bu seste ne uygulanır, ne uygulanmaz. */
export function deliverySupport(c: VoiceCapabilities): string {
  if (c.stylePrompt) return 'Bu ses planı genel okuma talimatı olarak alır; cümle cümle durak ve vurgu garanti edilmez.'
  if (c.breaks) return 'Bu seste yalnız cümle durakları uygulanır; vurgu, ton ve yoğunluk yol gösterir.'
  return 'Bu ses cümle planını almaz; metin olduğu gibi okunur. Plan yalnız yol gösterir.'
}
