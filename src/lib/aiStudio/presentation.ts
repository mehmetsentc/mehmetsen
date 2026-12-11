/**
 * AI STÜDYO — SPİKERLİ HABER SUNUMU ve ÇİZGİ SKEÇ (saf tipler + doğrulama; sunucu ve tarayıcı ortak).
 *
 * sunum — AI spiker haberi anlatır. Her cümle bir düzende gösterilir:
 *   spiker   : spiker tam ekran (ilk spiker cümlesinde isim alt bandı)
 *   bolunmus : üstte spiker, altta görsel, ortada renkli manşet bandı
 *   gorsel   : tam ekran görsel (yavaş yakınlaşma), ortada iki satır kalın altyazı
 *   Görsel önce haberin kendi fotoğrafı (`image` sırası), yoksa AI görsel (`prompt`, temsili).
 *   İlk ve son cümle spiker; sonunda «takip edin» kartı; logo, kategori etiketi ve «yapay zekâ» notu.
 * skec  — özgün çizgi karakterlerle kısa diyalog: karakter kütüphanesi (sabit tohum → her skeçte aynı çizim),
 *   karakter başına ayrı ses (klon ses ya da ses tonu), replik başına yüz ifadesi, tek satır altyazı, isteğe bağlı başlık kutusu.
 */
import { tidyScriptPunctuation } from '@/lib/reels/spokenScriptRules'

export const SUNUM_LAYOUTS = ['spiker', 'bolunmus', 'gorsel'] as const
export type SunumLayout = (typeof SUNUM_LAYOUTS)[number]
export const SUNUM_LAYOUT_LABEL: Record<SunumLayout, string> = { spiker: 'Spiker', bolunmus: 'Bölünmüş ekran', gorsel: 'Tam görsel' }

export type SunumBeat = {
  text: string
  layout: SunumLayout
  /** haberin kaç numaralı fotoğrafı (0'dan); yoksa null → AI görsel */
  image: number | null
  /** AI görsel tarifi (İngilizce) */
  prompt: string
  /** sentez için okunuş (sitede üretilir, kaydedilmez) */
  spoken?: string
}
export type SunumPlan = {
  /** manşet bandındaki kısa başlık */
  headline: string
  /** isim alt bandı */
  name: string
  role: string
  /** kategori etiketi («çıkartma») */
  tag: string
  /** vurgu rengi (#rrggbb) */
  accent: string
  beats: SunumBeat[]
}

export const SKEC_EXPRESSIONS = ['normal', 'mutlu', 'saskin', 'kizgin', 'uzgun', 'dusunceli'] as const
export type SkecExpression = (typeof SKEC_EXPRESSIONS)[number]
export const SKEC_EXPRESSION_LABEL: Record<SkecExpression, string> = {
  normal: 'Normal', mutlu: 'Mutlu', saskin: 'Şaşkın', kizgin: 'Kızgın', uzgun: 'Üzgün', dusunceli: 'Düşünceli',
}
export const SKEC_TONES = ['normal', 'ince', 'kalin'] as const
export type SkecTone = (typeof SKEC_TONES)[number]
export const SKEC_TONE_LABEL: Record<SkecTone, string> = { normal: 'Normal ses', ince: 'İnce ses', kalin: 'Kalın ses' }

export type SkecCast = { id: string; name: string; look: string; seed: number; voiceId: string | null; tone: SkecTone }
export type SkecLine = { speaker: number; text: string; expression: SkecExpression; spoken?: string }
export type SkecPlan = { title: string; scene: string; lines: SkecLine[] }

export const PRESENTATION_LIMITS = {
  sunumTopic: 3000,
  sunumBeats: 12,
  /** toplam konuşma (≈ 14 karakter/sn → ~90 sn) */
  sunumChars: 1300,
  sunumBeatChars: 240,
  /** haber fotoğrafı en çok */
  sunumPhotos: 8,
  skecIdea: 1500,
  skecLines: 20,
  skecLineChars: 140,
  skecCast: 3,
}

/**
 * KARAKTER KÜTÜPHANESİ (hazır, özgün): sabit tohum + sabit tarif → GPU her skeçte aynı çizimi üretir.
 * Gerçek kişi ya da bilinen bir çizgi film / çizgi roman karakteri değildir.
 */
export const SKEC_CAST_PRESETS: SkecCast[] = [
  { id: 'tosun', name: 'Tosun', look: 'a chubby bald office worker man with round glasses, a white shirt and a striped tie', seed: 41017, voiceId: null, tone: 'kalin' },
  { id: 'fistik', name: 'Fıstık', look: 'a lively young woman with big curly hair, freckles and an oversized hoodie', seed: 52211, voiceId: null, tone: 'ince' },
  { id: 'rustu', name: 'Rüştü Dede', look: 'an old grandfather with a big white mustache, a flat cap, a vest and a wooden cane', seed: 63391, voiceId: null, tone: 'kalin' },
  { id: 'nazli', name: 'Nazlı Teyze', look: 'a middle-aged aunt with a hair bun, a long cardigan and a handbag', seed: 70423, voiceId: null, tone: 'ince' },
  { id: 'cetin', name: 'Çetin', look: 'a tall skinny teenage boy with spiky hair, a t-shirt and headphones around his neck', seed: 81239, voiceId: null, tone: 'normal' },
  { id: 'mirnav', name: 'Mırnav', look: 'a round sarcastic cartoon cat with half-closed eyes and a tiny scarf', seed: 92651, voiceId: null, tone: 'ince' },
]

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const oneOf = <T extends string>(list: readonly T[], v: unknown, d: T): T => (typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : d)

export const isHexColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)

/**
 * Sunum planını doğrular ve kurallara uydurur:
 *  - ilk ve son cümle spiker (izleyici yüzü görür, kapanış spikerle)
 *  - görsel isteyen cümlede ne haber fotoğrafı ne tarif varsa spikere döner
 *  - fotoğraf sırası haberdeki fotoğraf sayısını aşarsa AI görsele (tarif) düşer
 *  - toplam konuşma sınırı aşılırsa sondaki cümleler atılır (son cümle yine spiker yapılır)
 */
export function parseSunumPlan(v: unknown, photoCount = 0): SunumPlan | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const beats: SunumBeat[] = []
  let chars = 0
  for (const x of Array.isArray(o.beats) ? o.beats : []) {
    if (!x || typeof x !== 'object' || beats.length >= PRESENTATION_LIMITS.sunumBeats) continue
    const r = x as Record<string, unknown>
    const text = tidyScriptPunctuation(clean(r.text, PRESENTATION_LIMITS.sunumBeatChars))
    if (text.length < 2) continue
    if (chars + text.length > PRESENTATION_LIMITS.sunumChars) break
    chars += text.length
    const n = Number(r.image)
    const image = r.image != null && r.image !== '' && Number.isInteger(n) && n >= 0 && n < Math.min(photoCount, PRESENTATION_LIMITS.sunumPhotos) ? n : null
    const prompt = clean(r.prompt, 400)
    let layout = oneOf(SUNUM_LAYOUTS, r.layout, 'spiker')
    if (layout !== 'spiker' && image == null && prompt.length < 3) layout = 'spiker'
    beats.push({ text, layout, image: layout === 'spiker' ? null : image, prompt: layout === 'spiker' ? '' : prompt })
  }
  if (!beats.length) return null
  beats[0] = { ...beats[0], layout: 'spiker', image: null, prompt: '' }
  const last = beats.length - 1
  beats[last] = { ...beats[last], layout: 'spiker', image: null, prompt: '' }
  return {
    headline: clean(o.headline, 90) || beats[0].text.slice(0, 90),
    name: clean(o.name, 40) || 'NaHaber',
    role: clean(o.role, 40) || 'NaHaber',
    tag: clean(o.tag, 24),
    accent: isHexColor(o.accent) ? o.accent : '#e31b23',
    beats,
  }
}

export const sunumChars = (p: SunumPlan | undefined) => (p ? p.beats.reduce((n, b) => n + b.text.length, 0) : 0)
/** Spikerin göründüğü konuşma (avatar üretilecek) karakter sayısı. */
export const sunumPresenterChars = (p: SunumPlan | undefined) =>
  p ? p.beats.reduce((n, b) => n + (b.layout === 'gorsel' ? 0 : b.text.length), 0) : 0

/** Karakter (kütüphaneden ya da editörün eklediği) doğrulama. */
export function parseCastMember(v: unknown): SkecCast | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const name = clean(o.name, 30)
  const look = clean(o.look, 300)
  if (name.length < 1 || look.length < 8) return null
  const seed = Number(o.seed)
  const voiceId = typeof o.voiceId === 'string' && /^vc[a-f0-9]{16}$/.test(o.voiceId) ? o.voiceId : null
  const id = typeof o.id === 'string' && /^[a-z0-9_-]{2,40}$/i.test(o.id) ? o.id : `c${Math.abs(Math.round(seed)) || 1}`
  return { id, name, look, seed: Number.isFinite(seed) && seed > 0 ? Math.round(seed) % 2_000_000_000 : 1234, voiceId, tone: oneOf(SKEC_TONES, o.tone, 'normal') }
}

export function parseCast(v: unknown): SkecCast[] | null {
  if (!Array.isArray(v)) return null
  const out: SkecCast[] = []
  for (const x of v) {
    const c = parseCastMember(x)
    if (c && out.length < PRESENTATION_LIMITS.skecCast) out.push(c)
  }
  return out.length >= 2 ? out : null
}

/** Skeç planı: konuşan karakter sırası geçerli olmalı; en az 2 replik. */
export function parseSkecPlan(v: unknown, castCount: number): SkecPlan | null {
  if (!v || typeof v !== 'object' || castCount < 1) return null
  const o = v as Record<string, unknown>
  const lines: SkecLine[] = []
  for (const x of Array.isArray(o.lines) ? o.lines : []) {
    if (!x || typeof x !== 'object' || lines.length >= PRESENTATION_LIMITS.skecLines) continue
    const r = x as Record<string, unknown>
    const text = tidyScriptPunctuation(clean(r.text, PRESENTATION_LIMITS.skecLineChars))
    const sp = Number(r.speaker)
    if (text.length < 2 || !Number.isInteger(sp) || sp < 0 || sp >= castCount) continue
    lines.push({ speaker: sp, text, expression: oneOf(SKEC_EXPRESSIONS, r.expression, 'normal') })
  }
  if (lines.length < 2) return null
  return { title: clean(o.title, 60), scene: clean(o.scene, 300), lines }
}

export const skecChars = (p: SkecPlan | undefined) => (p ? p.lines.reduce((n, l) => n + l.text.length, 0) : 0)

/** Bir karakterin skeçte kullanılan ifadeleri (normal her zaman) → GPU'da çizilecek resim sayısı = ifade × 2 (ağız açık/kapalı). */
export function skecSpriteCount(plan: SkecPlan | undefined, castCount: number): number {
  if (!plan) return castCount * 4
  let n = 0
  for (let c = 0; c < castCount; c++) n += new Set<SkecExpression>(['normal', ...plan.lines.filter((l) => l.speaker === c).map((l) => l.expression)]).size * 2
  return n
}
