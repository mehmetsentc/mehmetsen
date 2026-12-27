/**
 * NAHABER VOICE EDITOR — seçenekler (22 Ara 2026 uygulama talimatı, bölüm 4 ve 9).
 * Kategori üslubu, sunum tarzı, karakter sınırı, editoryal seçenekler ve metin işlemleri.
 * Saf modül: istemci, rota ve servis aynı listeyi kullanır.
 */
import { toneForNews, type VoiceToneId } from '../voiceTones'
import { isVoiceProfile, type VoiceProfileId } from './profiles'

/** Varsayılan üst sınır; kullanıcı değiştirebilir. */
export const VOICE_LIMIT_DEFAULT = 860
export const VOICE_LIMIT_PRESETS = [500, 860, 1500, 3000] as const
export const VOICE_LIMIT_MIN = 200
export const VOICE_LIMIT_HARD = 3000

/** Geçersiz ya da verilmemiş sınır 860 sayılır; özel sınır 200-3000 arasında kalır. */
export function voiceLimit(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() ? Number(raw) : NaN
  return Number.isFinite(n) ? Math.min(VOICE_LIMIT_HARD, Math.max(VOICE_LIMIT_MIN, Math.round(n))) : VOICE_LIMIT_DEFAULT
}

/** `tone`: yapının (TONE_STRUCTURE) alındığı kart. Ses ve müzik seçimi bundan ETKİLENMEZ. */
type VoiceCategory = { label: string; style: string; tone: VoiceToneId }
export const VOICE_CATEGORIES = {
  asayis: { label: 'Asayiş', style: 'Ciddi, kontrollü, dikkat çekici', tone: 'asayis' },
  trafik: { label: 'Trafik kazası', style: 'Duyarlı, bilgilendirici', tone: 'asayis' },
  yangin: { label: 'Yangın', style: 'Dinamik, gelişme odaklı', tone: 'sondakika' },
  magazin: { label: 'Magazin', style: 'Merak uyandırıcı, enerjik', tone: 'magazin' },
  spor: { label: 'Spor', style: 'Coşkulu, tempolu', tone: 'spor' },
  futbol: { label: 'Futbol', style: 'Heyecanlı, sonuç ve analiz odaklı', tone: 'spor' },
  siyaset: { label: 'Siyaset', style: 'Tarafsız, güçlü ve anlaşılır', tone: 'siyaset' },
  ekonomi: { label: 'Ekonomi', style: 'Açıklayıcı, sade ve rakam odaklı', tone: 'ekonomi' },
  gundem: { label: 'Gündem', style: 'Dinamik, profesyonel', tone: 'genel' },
  turizm: { label: 'Turizm', style: 'Pozitif, keşif odaklı', tone: 'turizm' },
  gezi: { label: 'Gezi', style: 'Sürükleyici, betimleyici', tone: 'turizm' },
  yerel: { label: 'Yerel haber', style: 'Samimi, bölge odaklı', tone: 'yerel' },
  insan: { label: 'İnsan hikâyeleri', style: 'Duygusal, insani ve saygılı', tone: 'genel' },
  saglik: { label: 'Sağlık', style: 'Ciddi, güvenilir ve bilgilendirici', tone: 'saglik' },
  teknoloji: { label: 'Teknoloji', style: 'Yenilikçi, merak uyandırıcı', tone: 'teknoloji' },
  kultur: { label: 'Kültür ve sanat', style: 'Akıcı, anlatı odaklı', tone: 'kultur' },
  tarih: { label: 'Tarih / belgesel', style: 'Belgesel anlatımı', tone: 'tarih' },
  sondakika: { label: 'Son dakika', style: 'Hızlı, doğrudan, bilgi odaklı', tone: 'sondakika' },
  afet: { label: 'Doğal afet', style: 'Duyarlı, sakin ve kamu güvenliği odaklı', tone: 'afet' },
  hava: { label: 'Hava durumu', style: 'Pratik, açık ve anlaşılır', tone: 'hava' },
  // talimatın «ve diğer kategoriler» bölümü: sitede olan öbür türler
  vefat: { label: 'Vefat', style: 'Saygılı, sade ve ölçülü', tone: 'vefat' },
  duyuru: { label: 'Duyuru / kesinti', style: 'Kısa, net ve hizmet odaklı', tone: 'duyuru' },
  egitim: { label: 'Eğitim', style: 'Açık, düzenli ve yol gösterici', tone: 'egitim' },
  tarim: { label: 'Tarım', style: 'Sıcak, net ve üretici odaklı', tone: 'tarim' },
  dunya: { label: 'Dünya', style: 'Ciddi, dengeli ve bağlam veren', tone: 'dunya' },
  bilim: { label: 'Bilim', style: 'Meraklı, açıklayıcı ve abartısız', tone: 'bilim' },
  cevre: { label: 'Çevre / iklim', style: 'Sakin, veriye dayalı', tone: 'cevre' },
  din: { label: 'Din / inanç', style: 'Saygılı, sakin ve ölçülü', tone: 'din' },
  gastronomi: { label: 'Gastronomi', style: 'Sıcak ve iştah açan, reklamsız', tone: 'gastronomi' },
  otomobil: { label: 'Otomobil', style: 'Dinamik, rakamları net', tone: 'otomobil' },
  oyun: { label: 'Oyun / e-spor', style: 'Genç, enerjik ve canlı', tone: 'oyun' },
  yasam: { label: 'Yaşam', style: 'Sıcak, samimi ve pratik', tone: 'yasam' },
  astroloji: { label: 'Burç yorumu', style: 'Sakin, yumuşak yorum dili', tone: 'astroloji' },
} as const satisfies Record<string, VoiceCategory>
export type VoiceCategoryId = keyof typeof VOICE_CATEGORIES
export const VOICE_CATEGORY_IDS = Object.keys(VOICE_CATEGORIES) as VoiceCategoryId[]
export const isVoiceCategory = (v: unknown): v is VoiceCategoryId => typeof v === 'string' && Object.prototype.hasOwnProperty.call(VOICE_CATEGORIES, v)

const TRAFFIC = /trafik kazas|(?:otomobil|araç|kamyon|tır|motosiklet|minibüs|otobüs|traktör|sürücü)\p{L}*[^.!?]*(?:kaza|çarp|devril|takla)|zincirleme kaza/u
const FIRE = /(?<!\p{L})yangın/u
const HUMAN = /yalnızlık|yaşam mücadelesi|yıl(?:lar)? sonra (?:kavuş|buluş)|hayata tutun|hikâyesi|hikayesi/u

/** Kategoriyi site kategorisinden ve metinden bulur (AI çağrısı yok). */
export function detectVoiceCategory(i: { categoryId: string; title: string; summary?: string; breaking?: boolean; tone?: VoiceToneId }): VoiceCategoryId {
  const cat = (i.categoryId || '').toLowerCase()
  const text = `${i.title} ${i.summary ?? ''}`.toLocaleLowerCase('tr-TR')
  const tone = i.tone ?? toneForNews({ categoryId: cat, title: i.title, summary: i.summary, breaking: i.breaking })
  if (/futbol|super-?lig/.test(cat)) return 'futbol'
  // olay türü yalnız olay haberlerinde aranır («transfer yangını» gibi mecazlar spor / ekonomide sayılmaz)
  if (['asayis', 'vefat', 'sondakika', 'yerel', 'genel', 'afet'].includes(tone)) {
    if (TRAFFIC.test(text)) return 'trafik'
    if (FIRE.test(text)) return 'yangin'
    if (/insan-hik|yasam-oyku/.test(cat) || (tone !== 'afet' && HUMAN.test(text))) return 'insan'
  }
  if (tone === 'yasam' && HUMAN.test(text)) return 'insan'
  if (tone === 'turizm' && /gezi|seyahat|rota/.test(cat)) return 'gezi'
  // ölümlü asayiş haberi okuma kartında «vefat» sayılır; yazım üslubu asayiş kalır (vefat: taziye, cenaze haberi)
  if (tone === 'vefat' && cat.includes('asayis')) return 'asayis'
  if (tone === 'genel') return 'gundem'
  return tone
}

export const VOICE_STYLES = {
  haber: { label: 'Profesyonel haber', rule: 'Televizyon ana haber sunucusu: ağırbaşlı, net, güven veren; giriş güçlü ama ünlemsiz, kapanış son durum.' },
  reels: { label: 'Etkili sosyal medya Reels', rule: 'Reels sunucusu: ilk üç saniyede yakalayan giriş, sürükleyici akış, kısa vurgu cümleleri, etkili kapanış.' },
  sondakika: { label: 'Son dakika', rule: 'Son dakika sunucusu: gelişmenin kendisiyle aç, kısa ve kesin cümleler kur, bilinenleri sırala, son durumla kapat.' },
  magazin: { label: 'Magazin sunucusu', rule: 'Magazin sunucusu: merak uyandıran, enerjik ve sıcak; dönüm noktasını öne çıkar; iddiayı sahibine atfet.' },
  belgesel: { label: 'Belgesel anlatımı', rule: 'Belgesel anlatıcısı: sakin, derin ve akıcı; zamanı ve mekânı kur, olayı hikâye sırasıyla anlat; ünlem kullanma.' },
  duygusal: { label: 'Duygusal haber', rule: 'İnsan hikâyesi anlatıcısı: duyarlı ve saygılı; duyguyu haberdeki somut ayrıntı versin, acıyı sömürme, ünlem kullanma.' },
  spiker: { label: 'Spor spikeri', rule: 'Spor spikeri: coşkulu ve tempolu; skoru ve kırılma anını vurgula; taraf tutma.' },
} as const
export type VoiceStyleId = keyof typeof VOICE_STYLES
export const VOICE_STYLE_IDS = Object.keys(VOICE_STYLES) as VoiceStyleId[]

export type VoiceEditorOptions = {
  category: VoiceCategoryId | 'auto'
  style: VoiceStyleId
  limit: number
  /** Güçlü haber girişi */
  strongLead: boolean
  /** Olay tarihini belirt */
  eventDate: boolean
  /** Sosyal medyaya uygun yayın dili */
  socialSafe: boolean
  /** Doğal Türkçe TTS optimizasyonu */
  ttsReady: boolean
  /** EK BİLGİ: editörün bu haber için araştırıp yazdığı bilgi (habere aittir, başka habere taşınmaz) */
  notes?: string
  /** VOICE DIRECTOR: elle seçilen anlatım profili (yoksa haberden bulunur) */
  profile?: VoiceProfileId
  /** Seçilen süre biçimi (karakter sınırını da belirler) */
  duration?: VoiceDurationId
  /** Cümle durakları ve okuma talimatı sese uygulansın mı. Varsayılan kapalı: sesle dinlenip onaylanmadan mevcut okuma değişmez. */
  pauses?: boolean
}

/** SÜRE SEÇİMİ: saniye, sözcük ve karakter sınırı (sitenin ölçüsü: 14 karakter ≈ 1 sn, voiceTextSeconds) */
export const VOICE_DURATIONS = {
  flash: { label: 'Flaş', sec: [12, 20], words: [25, 45], limit: 280 },
  quick: { label: 'Kısa', sec: [20, 30], words: [45, 70], limit: 420 },
  standard: { label: 'Standart', sec: [30, 45], words: [70, 105], limit: 630 },
  deep: { label: 'Ayrıntılı', sec: [45, 60], words: [100, 140], limit: 840 },
  explainer: { label: 'Açıklayıcı', sec: [60, 90], words: [135, 200], limit: 1176 },
} as const
export type VoiceDurationId = keyof typeof VOICE_DURATIONS
export const VOICE_DURATION_IDS = Object.keys(VOICE_DURATIONS) as VoiceDurationId[]
export const isVoiceDuration = (v: unknown): v is VoiceDurationId => typeof v === 'string' && Object.prototype.hasOwnProperty.call(VOICE_DURATIONS, v)
/** Hedef aralığın ±%10 ya da ±3 sn (hangisi genişse) dışına çıkınca uyarı. */
export function durationProblem(seconds: number, id: VoiceDurationId): string | null {
  const [a, b] = VOICE_DURATIONS[id].sec
  const tol = Math.max(3, b * 0.1)
  return seconds < a - tol || seconds > b + tol ? `Metin yaklaşık ${seconds} sn; seçilen süre ${a}-${b} sn.` : null
}
export const VOICE_NOTES_MAX = 2000
const voiceNotes = (v: unknown): string => (typeof v === 'string' ? v.replace(/https?:\/\/\S+/g, ' ').replace(/[^\S\n]+/g, ' ').trim().slice(0, VOICE_NOTES_MAX) : '')
/** Varsayılan tarz «Reels»: kullanıcının kendi yazdığı örneklerin anlatımı. */
export const VOICE_OPTIONS_DEFAULT: VoiceEditorOptions = { category: 'auto', style: 'reels', limit: VOICE_LIMIT_DEFAULT, strongLead: true, eventDate: true, socialSafe: true, ttsReady: true }

export function parseVoiceOptions(raw: unknown): VoiceEditorOptions {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const on = (k: 'strongLead' | 'eventDate' | 'socialSafe' | 'ttsReady') => (typeof r[k] === 'boolean' ? (r[k] as boolean) : VOICE_OPTIONS_DEFAULT[k])
  return {
    category: isVoiceCategory(r.category) ? r.category : 'auto',
    style: typeof r.style === 'string' && Object.prototype.hasOwnProperty.call(VOICE_STYLES, r.style) ? (r.style as VoiceStyleId) : VOICE_OPTIONS_DEFAULT.style,
    limit: voiceLimit(r.limit),
    strongLead: on('strongLead'),
    eventDate: on('eventDate'),
    socialSafe: on('socialSafe'),
    ttsReady: on('ttsReady'),
    ...(voiceNotes(r.notes) ? { notes: voiceNotes(r.notes) } : {}),
    ...(isVoiceProfile(r.profile) ? { profile: r.profile } : {}),
    ...(isVoiceDuration(r.duration) ? { duration: r.duration } : {}),
    ...(r.pauses === true ? { pauses: true } : {}),
  }
}

export const VOICE_ACTIONS = {
  etkili: { label: 'Daha etkili', ask: 'Metni daha etkili yap: girişi ve dönüm noktasını güçlendir, zayıf ve genel cümleleri somut olguyla değiştir.' },
  kisa: { label: 'Daha kısa', ask: 'Metni belirgin biçimde kısalt: girişi, en önemli olguları ve son durumu koru; ikincil ayrıntıları çıkar.' },
  dogal: { label: 'Daha doğal', ask: 'Metni konuşma diline yaklaştır: resmî kalıpları at, cümleleri bir sunucunun ağzından çıkacağı gibi kur.' },
  ciddi: { label: 'Daha ciddi', ask: 'Metni daha ciddi yap: ünlem ve soru kullanma, ağırbaşlı ve ölçülü haber diliyle yaz.' },
  enerjik: { label: 'Daha enerjik', ask: 'Metni daha enerjik yap: cümleleri kısalt, tempoyu ve etken fiilleri artır. Haber ağırsa ünlem ekleme.' },
  giris: { label: 'Alternatif giriş', ask: 'Yalnız ilk cümleyi yeniden yaz: aynı habere başka açıdan giren güçlü bir açılış kur. Kalan cümleleri olduğu gibi bırak.' },
  yeniden: { label: 'Yeniden oluştur', ask: '' },
} as const
export type VoiceActionId = keyof typeof VOICE_ACTIONS
export const VOICE_ACTION_IDS = Object.keys(VOICE_ACTIONS) as VoiceActionId[]
/** «yeniden» baştan yazdırır, mevcut metni göndermez. */
export const parseVoiceAction = (v: unknown): Exclude<VoiceActionId, 'yeniden'> | null =>
  typeof v === 'string' && v !== 'yeniden' && Object.prototype.hasOwnProperty.call(VOICE_ACTIONS, v) ? (v as Exclude<VoiceActionId, 'yeniden'>) : null
