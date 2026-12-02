/**
 * Seslendirme tarzları — haber kategorisine / hassasiyetine göre okuma kartı (Aralık 2026).
 *
 * Her kart: Gemini-TTS okuma talimatı, hız çarpanı ve müzik tercihi. Kart haberden otomatik
 * seçilir (vefat > afet > asayiş > son dakika > kategori). Editör kartın talimatını, hızını ve
 * müziğini Reels ayarlarından değiştirebilir (voiceTones), kart seçimi kuralı değişmez.
 * Saf modül (I/O yok).
 */
import type { ReelMusic } from './reelOptions'

export const VOICE_TONE_IDS = ['vefat', 'afet', 'asayis', 'sondakika', 'spor', 'tarim', 'ekonomi', 'siyaset', 'saglik', 'egitim', 'hava', 'magazin', 'kultur', 'teknoloji', 'yerel', 'genel'] as const
export type VoiceToneId = (typeof VOICE_TONE_IDS)[number]

export type VoiceTone = {
  label: string
  /** Gemini-TTS «nasıl okunsun» talimatı (≤ 400 karakter). */
  prompt: string
  /** Sunucu hızına çarpan (0.85–1.15). */
  rateFactor: number
  /** 'auto' = haberin hissine göre (newsMood); 'none' = müzik yok. Varsayılanların hepsi 'auto'. */
  music: ReelMusic
}

export const VOICE_TONES: Record<VoiceToneId, VoiceTone> = {
  vefat: { label: 'Vefat / ölüm', prompt: 'Yavaş, alçak ve saygılı bir sesle oku. Heyecan, vurgu ve dramatik tını yok. Cümle aralarında kısa sessizlik bırak. Ölüm ayrıntısını yumuşak söyle.', rateFactor: 0.88, music: 'auto' },
  afet: { label: 'Deprem / afet', prompt: 'Sakin ama net ve güven veren bir tonla oku. Panik yaratma. Büyüklük, saat ve yer bilgilerini tane tane söyle.', rateFactor: 0.95, music: 'auto' },
  asayis: { label: 'Asayiş', prompt: 'Tamamen tarafsız ve soğukkanlı oku. Abartı, dramatik vurgu ve yargı tonu yok. «İddia edilen», «gözaltına alınan» gibi ifadeleri düz söyle.', rateFactor: 0.97, music: 'auto' },
  sondakika: { label: 'Son dakika', prompt: 'Haber spikeri gibi hızlı, kısa ve kesin cümlelerle oku. İlk cümleyi vurgulu söyle.', rateFactor: 1.06, music: 'auto' },
  spor: { label: 'Spor', prompt: 'Enerjik bir spor spikeri gibi canlı oku. Skoru, takım ve oyuncu adlarını vurgula.', rateFactor: 1.08, music: 'auto' },
  tarim: { label: 'Tarım', prompt: 'Sıcak, anlaşılır ve yerel bir tonla oku. Ürün adlarını, fiyat ve verim rakamlarını tane tane söyle.', rateFactor: 0.97, music: 'auto' },
  ekonomi: { label: 'Ekonomi', prompt: 'Ağırbaşlı bir ekonomi yorumcusu gibi sakin ve açıklayıcı oku. Rakamları ve yüzdeleri net söyle.', rateFactor: 0.98, music: 'auto' },
  siyaset: { label: 'Siyaset', prompt: 'Tamamen tarafsız ve düz oku. Hiçbir tarafa yakınlık ya da karşıtlık sezdiren vurgu yapma.', rateFactor: 1, music: 'auto' },
  saglik: { label: 'Sağlık', prompt: 'Sakin, açıklayıcı ve güven veren bir tonla oku. Önerileri ve rakamları anlaşılır söyle, korku yaratma.', rateFactor: 0.97, music: 'auto' },
  egitim: { label: 'Eğitim', prompt: 'Anlaşılır, düzenli ve samimi bir tonla oku. Tarihleri ve sınav adlarını net söyle.', rateFactor: 1, music: 'auto' },
  hava: { label: 'Hava durumu', prompt: 'Net ve sakin oku. Sıcaklıkları, uyarı rengini ve saatleri tane tane söyle.', rateFactor: 1, music: 'auto' },
  magazin: { label: 'Magazin', prompt: 'Samimi, sıcak ve gülümseyen bir tonla oku.', rateFactor: 1.05, music: 'auto' },
  kultur: { label: 'Kültür-sanat', prompt: 'Zarif ve ilgi uyandıran bir tonla oku. Eser, sanatçı ve mekân adlarını özenle söyle.', rateFactor: 1, music: 'auto' },
  teknoloji: { label: 'Teknoloji', prompt: 'Modern, net ve meraklı bir tonla oku. Ürün ve şirket adlarını doğal telaffuzla söyle.', rateFactor: 1.03, music: 'auto' },
  yerel: { label: 'Yerel haber', prompt: 'Samimi ve yakın bir yerel haber sunucusu gibi oku. Mahalle ve ilçe adlarını doğru söyle.', rateFactor: 1, music: 'auto' },
  genel: { label: 'Genel haber', prompt: 'Bir haber spikeri gibi ciddi, net ve güven veren bir tonla oku; cümle sonlarında kısa duraklamalar yap.', rateFactor: 1, music: 'auto' },
}

function fold(t: string): string {
  return ` ${t.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ')} `
}
const has = (hay: string, words: string[]) => words.some((w) => hay.includes(` ${w}`))

const AFET = ['deprem', 'sarsinti', 'afad', 'sel ', 'selde', 'heyelan', 'cig ', 'orman yangini', 'tsunami', 'kasirga']

/**
 * Haber için okuma kartı. Öncelik: vefat (hassas sınıflandırıcı «ölüm» ya da seviye 3) → afet → asayiş → son dakika → kategori.
 * sensitivity: lib/social/sensitiveNews classifySensitivity sonucu.
 */
export function toneForNews(input: { categoryId: string; title: string; summary?: string; breaking?: boolean; sensitivity?: { level: number; reasons: string[] } }): VoiceToneId {
  const cat = (input.categoryId || '').toLowerCase()
  const text = fold(`${input.title} ${input.summary ?? ''}`)
  const sens = input.sensitivity?.level ?? 0
  if (sens >= 3 || input.sensitivity?.reasons.includes('ölüm')) return 'vefat'
  if (/deprem|afet/.test(cat) || has(text, AFET)) return 'afet'
  if (/asayis/.test(cat) || sens >= 2) return 'asayis'
  if (input.breaking) return 'sondakika'
  if (/spor|futbol|basketbol|voleybol|hentbol|tenis|atletizm|gures|motor|yuzme|karate/.test(cat)) return 'spor'
  if (/tarim/.test(cat)) return 'tarim'
  if (/ekonomi|finans|borsa|emlak|enerji|kariyer/.test(cat)) return 'ekonomi'
  if (/siyaset/.test(cat)) return 'siyaset'
  if (/saglik/.test(cat)) return 'saglik'
  if (/egitim/.test(cat)) return 'egitim'
  if (/meteoroloji|hava/.test(cat)) return 'hava'
  if (/magazin/.test(cat)) return 'magazin'
  if (/kultur|sinema|tiyatro|konser|festival|sanat/.test(cat)) return 'kultur'
  if (/teknoloji|bilim|otomobil|oyun/.test(cat)) return 'teknoloji'
  if (cat.startsWith('yerel')) return 'yerel'
  return 'genel'
}

/** Kayıtlı düzenlemeler (Reels ayarları → voiceTones). Geçersiz alanlar atılır. */
export type VoiceToneOverrides = Partial<Record<VoiceToneId, Partial<Pick<VoiceTone, 'prompt' | 'rateFactor' | 'music'>>>>

const MUSIC_OK = new Set<string>(['sakin', 'modern', 'akustik', 'kurumsal', 'enerjik', 'sondakika', 'lofi', 'gergin', 'huzunlu', 'umut', 'neseli', 'gizem', 'teknoloji', 'none', 'auto'])
export function parseVoiceToneOverrides(raw: unknown): VoiceToneOverrides {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const out: VoiceToneOverrides = {}
  for (const id of VOICE_TONE_IDS) {
    const v = r[id]
    if (!v || typeof v !== 'object') continue
    const o = v as Record<string, unknown>
    const item: NonNullable<VoiceToneOverrides[VoiceToneId]> = {}
    if (typeof o.prompt === 'string' && o.prompt.trim()) item.prompt = o.prompt.trim().slice(0, 400)
    const rf = Number(o.rateFactor)
    if (Number.isFinite(rf)) item.rateFactor = Math.min(1.15, Math.max(0.85, Math.round(rf * 100) / 100))
    if (typeof o.music === 'string' && MUSIC_OK.has(o.music)) item.music = o.music as ReelMusic
    if (Object.keys(item).length) out[id] = item
  }
  return out
}

export function resolveVoiceTone(id: VoiceToneId, overrides?: VoiceToneOverrides): VoiceTone {
  return { ...VOICE_TONES[id], ...(overrides?.[id] ?? {}) }
}
