import { parseApiVoice } from './apiVoiceRules'
import { parseCityBranding, type CityBranding } from './cityBranding'
import { isTrackId } from './musicModel'
import { parseVoiceToneOverrides, type VoiceToneOverrides } from './voiceTones'
import { parseVoiceTuningMap, type VoiceTuning } from './voiceTuning'
/**
 * REELS-2 — pure voice selection rules for the Reels studio (no I/O).
 * Precedence: per-reel choice > category voice > studio default > env > tr-TR-Standard-D.
 */
export const DEFAULT_REEL_VOICE = 'tr-TR-Standard-D'
/** Standart konuşma hızı — sunucu hızlı konuşuyordu (1,05 × kategori çarpanı 1,08 ≈ 1,13). */
export const STANDARD_SPEECH_RATE = 1.0
export const DEFAULT_REEL_RATE = STANDARD_SPEECH_RATE
export const PREVIEW_TEXT_DEFAULT = "NaHaber'den son dakika. Çanakkale'de bugün yaşanan gelişmeleri sizin için derledik."
export const PREVIEW_TEXT_MAX = 200

export type ReelVoiceSettings = {
  defaultVoice: string | null
  rate: number | null
  /** categoryId → voice name */
  categoryVoices: Record<string, string>
  /** categoryId → hız, ton, ses düzeyi, hoparlör profili, tonlama (voiceTuning.ts) */
  categoryTuning?: Record<string, VoiceTuning>
  /** REELS-4 studio defaults */
  intro?: string | null
  outro?: string | null
  music?: string | null
  /** REELS-5/6/8 Instagram cover look: foto | manset | panel | bulten */
  cover?: string | null
  /** REELS-6/7 reel layout: dinamik | bulten | kart */
  layout?: string | null
  /** REELS-6 post / image-story card theme: nahaber (default) | onyeditivi */
  postTheme?: string | null
  geminiEnabled?: boolean
  geminiMonthlyUsd?: number
  /** Always use the story's own image / video (default true). */
  alwaysUseMedia?: boolean
  personas?: unknown[]
  /** BRAND-CITY-1: il / kategori ses-renk-müzik profili */
  cityBranding?: CityBranding
  /** Seslendirme tarzı kartlarında editör düzenlemeleri */
  voiceTones?: VoiceToneOverrides
  /** Otomatik haber videolarında varsayılan sunucu karakter (Karakter Stüdyosu, onaylı) */
  presenterCharacterId?: string | null
  /** Hızı seslendirme tarzına göre hafif ayarla (spor biraz canlı, vefat biraz sakin). Varsayılan kapalı = herkes aynı hız. */
  toneRates?: boolean
  /** KATEGORİ ÖNERİLERİ: kategori → { şablon, efekt, müzik } (categoryRecipe.ts) */
  categoryRecipes?: Record<string, { template?: string; effect?: string; music?: string; sticker?: string }>
  updatedAt?: number | null
  updatedBy?: string | null
}

export type VoiceInfo = { name: string; gender: 'FEMALE' | 'MALE' | 'NEUTRAL' | 'UNKNOWN'; tier: string }

const VOICE_RE = /^tr-TR-[A-Za-z0-9]+(?:-[A-Za-z0-9]+){1,3}$/

export function isValidVoiceName(v: unknown): v is string {
  return typeof v === 'string' && v.length <= 64 && VOICE_RE.test(v)
}

/** Kategoriye ve genel sese atanabilen ses: Google Türkçe sesi ya da API Merkezi sesi (`api:…`). Diğer ses alanları yalnız Google kabul eder. */
export const isCategoryVoice = (v: unknown): v is string => isValidVoiceName(v) || parseApiVoice(v) !== null

export function clampRate(v: unknown): number | null {
  const n = typeof v === 'number' ? v : Number(v)
  if (!Number.isFinite(n)) return null
  return Math.min(1.5, Math.max(0.75, Math.round(n * 100) / 100))
}

export function emptyVoiceSettings(): ReelVoiceSettings {
  return { defaultVoice: null, rate: null, categoryVoices: {} }
}

/** Parse a stored / submitted settings object; invalid entries are dropped. */
export function parseVoiceSettings(raw: unknown): ReelVoiceSettings {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const cv: Record<string, string> = {}
  const rawCv = r.categoryVoices && typeof r.categoryVoices === 'object' ? (r.categoryVoices as Record<string, unknown>) : {}
  for (const [k, v] of Object.entries(rawCv).slice(0, 250)) {
    if (/^[a-z0-9-]{2,40}$/.test(k) && isCategoryVoice(v)) cv[k] = v
  }
  return {
    defaultVoice: isCategoryVoice(r.defaultVoice) ? r.defaultVoice : null,
    rate: r.rate == null ? null : clampRate(r.rate),
    categoryVoices: cv,
    categoryTuning: parseVoiceTuningMap(r.categoryTuning),
    intro: typeof r.intro === 'string' ? r.intro.slice(0, 16) : null,
    outro: typeof r.outro === 'string' ? r.outro.slice(0, 16) : null,
    music: typeof r.music === 'string' ? r.music.slice(0, 16) : null,
    // «foto» ve «kategori» tek seçenek oldu: videoyla aynı kapak (null)
    cover: r.cover === 'manset' || r.cover === 'panel' || r.cover === 'bulten' ? r.cover : null,
    layout: r.layout === 'kart' || r.layout === 'bulten' || r.layout === 'dinamik' ? r.layout : null,
    postTheme: r.postTheme === 'nahaber' || r.postTheme === 'onyeditivi' ? r.postTheme : null,
    geminiEnabled: r.geminiEnabled === true,
    alwaysUseMedia: r.alwaysUseMedia !== false,
    geminiMonthlyUsd: Math.min(200, Math.max(0, Number.isFinite(Number(r.geminiMonthlyUsd)) ? Number(r.geminiMonthlyUsd) : 10)),
    personas: Array.isArray(r.personas) ? r.personas.slice(0, 12) : undefined,
    cityBranding: parseCityBranding(r.cityBranding),
    voiceTones: parseVoiceToneOverrides(r.voiceTones),
    presenterCharacterId: typeof r.presenterCharacterId === 'string' && /^ch[a-f0-9]{16}$/.test(r.presenterCharacterId) ? r.presenterCharacterId : null,
    toneRates: r.toneRates === true,
    categoryRecipes: parseRecipesLoose(r.categoryRecipes),
    updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : null,
    updatedBy: typeof r.updatedBy === 'string' ? r.updatedBy : null,
  }
}

// categoryRecipe.ts reelTemplates'e bağlı (ağır); burada yalnız biçim denetimi, geçerlilik categoryRecipe.parseCategoryRecipes'te
function parseRecipesLoose(raw: unknown): Record<string, { template?: string; effect?: string; music?: string; sticker?: string }> {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const out: Record<string, { template?: string; effect?: string; music?: string; sticker?: string }> = {}
  const ok = (v: unknown) => typeof v === 'string' && /^[a-z0-9_-]{2,32}$/.test(v)
  for (const [k, v] of Object.entries(r).slice(0, 300)) {
    if (!/^[a-z0-9-]{2,40}$/.test(k) || !v || typeof v !== 'object') continue
    const o = v as Record<string, unknown>
    const rec = {
      ...(ok(o.template) ? { template: o.template as string } : {}),
      ...(ok(o.effect) ? { effect: o.effect as string } : {}),
      ...(o.music === 'auto' || o.music === 'on' || o.music === 'off' || isTrackId(o.music) ? { music: o.music } : {}),
      ...(ok(o.sticker) ? { sticker: o.sticker as string } : {}),
    }
    if (Object.keys(rec).length) out[k] = rec
  }
  return out
}

/** Hız ön ayarları (Google speakingRate). 1,0 = sesin doğal hızı. */
export const RATE_PRESETS = [
  { id: 'sakin', label: 'Sakin', rate: 0.95 },
  { id: 'standart', label: 'Standart', rate: 1.0 },
  { id: 'canli', label: 'Canlı', rate: 1.05 },
] as const

/**
 * Haber videosunun konuşma hızı. Öncelik: stüdyoda bu video için seçilen hız > ayarlardaki varsayılan hız > 1,0.
 * toneRates açıksa ve hız elle seçilmediyse tarzın çarpanı yarı etkiyle uygulanır (ör. spor 1,08 → +%4),
 * sonuç 0,92–1,10 aralığında tutulur: 3 Ara'daki «sunucu hızlı konuşuyor» şikâyeti (1,13) tekrar olmaz.
 */
export function speechRateFor(input: { studio?: number | null; settingsRate?: number | null; toneFactor?: number | null; toneRates?: boolean }): number {
  const studio = input.studio != null ? clampRate(input.studio) : null
  if (studio != null) return studio
  const base = clampRate(input.settingsRate ?? STANDARD_SPEECH_RATE) ?? STANDARD_SPEECH_RATE
  if (!input.toneRates || !input.toneFactor || !Number.isFinite(input.toneFactor)) return base
  const r = base * (1 + (input.toneFactor - 1) / 2)
  return Math.round(Math.min(1.1, Math.max(0.92, r)) * 100) / 100
}

export function resolveReelVoice(input: {
  settings: ReelVoiceSettings
  env: { voice?: string | null; rate?: number | null }
  categoryId?: string | null
  override?: { voice?: string | null; rate?: number | null }
}): { voice: string; rate: number; source: 'reel' | 'category' | 'default' | 'env' | 'builtin' } {
  const { settings, env, categoryId, override } = input
  const rate = clampRate(override?.rate ?? settings.rate ?? env.rate ?? DEFAULT_REEL_RATE) ?? DEFAULT_REEL_RATE
  if (isValidVoiceName(override?.voice)) return { voice: override!.voice!, rate, source: 'reel' }
  const cat = categoryId ? settings.categoryVoices[categoryId] : undefined
  if (isValidVoiceName(cat)) return { voice: cat, rate, source: 'category' }
  if (isCategoryVoice(settings.defaultVoice)) return { voice: settings.defaultVoice, rate, source: 'default' }
  if (isValidVoiceName(env.voice)) return { voice: env.voice, rate, source: 'env' }
  return { voice: DEFAULT_REEL_VOICE, rate, source: 'builtin' }
}

/** Static Turkish voice list used when the Google voices API is unreachable. */
export const STATIC_TR_VOICES: VoiceInfo[] = [
  ...(['A', 'B', 'C', 'D', 'E'] as const).flatMap((l) => {
    const gender = l === 'B' || l === 'E' ? 'MALE' : 'FEMALE'
    return [
      { name: `tr-TR-Standard-${l}`, gender, tier: 'standard' } as VoiceInfo,
      { name: `tr-TR-Wavenet-${l}`, gender, tier: 'wavenet' } as VoiceInfo,
    ]
  }),
  ...['Aoede', 'Kore', 'Leda', 'Zephyr'].map((n) => ({ name: `tr-TR-Chirp3-HD-${n}`, gender: 'FEMALE', tier: 'chirp' }) as VoiceInfo),
  ...['Charon', 'Fenrir', 'Orus', 'Puck'].map((n) => ({ name: `tr-TR-Chirp3-HD-${n}`, gender: 'MALE', tier: 'chirp' }) as VoiceInfo),
]

/** Google'ın erkek Chirp 3 HD sesleri: yukarıdaki kısa listede olmayanların yedeği de erkek ses olsun */
const CHIRP_MALE = /-(Achird|Algenib|Algieba|Alnilam|Charon|Enceladus|Fenrir|Iapetus|Orus|Puck|Rasalgethi|Sadachbia|Sadaltager|Schedar|Umbriel|Zubenelgenubi)$/

/**
 * Hakkı dolan Google sesinin yerine sırayla denenecek Google sesleri. Türkçede aynı cinsiyet: önce haberin tarzına
 * ayrılmış ses, sonra WaveNet, Standard ve Chirp. Hak ses türü başına olduğundan her türden bir ses yeter.
 * Yabancı dilde aynı dilin aynı harfli öteki türü denenir; Türkçe sese geçilmez.
 */
export function spareFreeVoices(voice: string, preferred?: string | null): string[] {
  const m = /^([a-z]{2,3}-[A-Z]{2}-)(Wavenet|Standard)-([A-Z])$/.exec(voice)
  if (!voice.startsWith('tr-TR-')) return m ? [`${m[1]}${m[2] === 'Wavenet' ? 'Standard' : 'Wavenet'}-${m[3]}`] : []
  const info = (name: string | null | undefined) => STATIC_TR_VOICES.find((v) => v.name === name)
  const full = /chirp/i.test(voice) ? 'chirp' : /wavenet/i.test(voice) ? 'wavenet' : /standard/i.test(voice) ? 'standard' : 'other'
  const gender = info(voice)?.gender ?? (CHIRP_MALE.test(voice) ? 'MALE' : 'FEMALE')
  const wanted = info(preferred)
  const list = [...(wanted?.gender === gender ? [wanted] : []), ...['wavenet', 'standard', 'chirp'].flatMap((t) => STATIC_TR_VOICES.find((v) => v.tier === t && v.gender === gender) ?? [])]
    .filter((v) => v.tier !== full)
  return list.filter((v, k) => list.findIndex((x) => x.tier === v.tier) === k).map((v) => v.name)
}

/** Google hakları da bittiyse: editörün genel sese ve kategorilere atadığı API sesleri, sağlayıcı başına bir ses. */
export function spareApiVoices(s: Pick<ReelVoiceSettings, 'defaultVoice' | 'categoryVoices'>, tried?: string | null): string[] {
  const seen = new Set([parseApiVoice(tried)?.provider])
  return [s.defaultVoice, ...Object.values(s.categoryVoices)].filter((v): v is string => {
    const provider = parseApiVoice(v)?.provider
    if (!provider || seen.has(provider)) return false
    seen.add(provider)
    return true
  })
}

const TIER_ORDER = ['standard', 'wavenet', 'neural2', 'chirp', 'studio']

export function sortVoices(list: VoiceInfo[]): VoiceInfo[] {
  return [...list].sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier) || a.name.localeCompare(b.name))
}

export function previewText(raw: unknown): string {
  const t = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : ''
  return (t || PREVIEW_TEXT_DEFAULT).slice(0, PREVIEW_TEXT_MAX)
}
