/**
 * TTS başlangıç kataloğu. Resmî sayfalardan 20 Ara 2026'da okundu; CANLI DEĞER DEĞİLDİR ve
 * sır içermez. Katalogdan eklenen sağlayıcı kapalı gelir; kotalar "doğrulanmadı" olarak eklenir
 * ve yönetici hesabındaki gerçek sınırı onaylayana kadar üretimde kullanılmaz.
 */
import { MEDIA_CATALOG } from './mediaCatalog'
import { EXTRA_CATALOG } from './providerCatalog'
import type { Metric, Operation, Period } from './types'

export const CATALOG_CHECKED_AT = '2026-12-20'

export type CatalogModel = {
  modelId: string
  name: string
  billingUnit: Metric
  /** 1 karakter = kaç birim. null: bilinmiyor → otomatik kullanım kapalı. */
  unitsPerChar: number | null
  freeStatus: 'FREE' | 'FREE_QUOTA' | 'CREDIT' | 'PAID' | 'UNKNOWN'
  inputLimit: number | null
  languages: string[]
  /** Aynı anahtarı taşıyan modeller ortak kotadan düşer. */
  pool?: string
  /** Boşsa seslendirme. */
  operation?: Operation
}
export type CatalogVoice = { voiceId: string; name: string; gender: 'MALE' | 'FEMALE' | 'UNKNOWN'; modelId?: string; languages?: string[] }
export type CatalogQuota = {
  name: string
  metric: Metric
  period: Period
  limit: number
  timezone?: string
  pool?: string
  /** Hak belirli gün sonra bitiyorsa (Alibaba: 90 gün). */
  validDays?: number
}
/** `from`: yürürlük tarihi; boşsa hemen geçerli. */
export type CatalogPrice = { modelId: string | null; unit: Metric; unitPrice: number; currency: 'USD'; from?: string }
export type CatalogProvider = {
  id: string
  name: string
  description: string
  /** Boşsa 'tts'. */
  category?: string
  authType: string
  authHeader?: string
  baseUrl: string
  allowedHosts: string[]
  adapterId: string | null
  turkish: 'YES' | 'NO' | 'LIMITED' | 'UNKNOWN'
  links: { docs: string; pricing: string; terms?: string; console?: string }
  planType: string
  commercialUse: 'ALLOWED' | 'NOT_ALLOWED' | 'UNKNOWN'
  overage: 'HARD_STOP' | 'BILLED' | 'UNKNOWN'
  notes: string
  /** Hesapta doldurulması gereken, gizli olmayan ayarlar. */
  configFields?: Array<{ key: string; label: string; required: boolean; placeholder?: string }>
  models: CatalogModel[]
  voices: CatalogVoice[]
  quotas: CatalogQuota[]
  prices: CatalogPrice[]
}

const TR = ['tr']
const m = (modelId: string, name: string, billingUnit: Metric, unitsPerChar: number | null, freeStatus: CatalogModel['freeStatus'], inputLimit: number | null, more: Partial<CatalogModel> = {}): CatalogModel =>
  ({ modelId, name, billingUnit, unitsPerChar, freeStatus, inputLimit, languages: TR, ...more })
const v = (voiceId: string, gender: CatalogVoice['gender'], name = voiceId, modelId?: string): CatalogVoice => ({ voiceId, name, gender, modelId })

const CHIRP_F = ['Achernar', 'Aoede', 'Autonoe', 'Callirrhoe', 'Despina', 'Erinome', 'Gacrux', 'Kore', 'Laomedeia', 'Leda', 'Pulcherrima', 'Sulafat', 'Vindemiatrix', 'Zephyr']
const CHIRP_M = ['Achird', 'Algenib', 'Algieba', 'Alnilam', 'Charon', 'Enceladus', 'Fenrir', 'Iapetus', 'Orus', 'Puck', 'Rasalgethi', 'Sadachbia', 'Sadaltager', 'Schedar', 'Umbriel', 'Zubenelgenubi']
const AE = [['A', 'FEMALE'], ['B', 'MALE'], ['C', 'FEMALE'], ['D', 'FEMALE'], ['E', 'MALE']] as const

export const TTS_CATALOG: CatalogProvider[] = [
  {
    id: 'google-cloud-tts', name: 'Google Cloud TTS', description: 'Standard, WaveNet ve Chirp 3 HD Türkçe sesler.',
    authType: 'API_KEY', authHeader: 'x-goog-api-key', baseUrl: 'https://texttospeech.googleapis.com', allowedHosts: ['texttospeech.googleapis.com'],
    adapterId: 'google-cloud-tts', turkish: 'YES',
    links: { docs: 'https://docs.cloud.google.com/text-to-speech/docs', pricing: 'https://cloud.google.com/text-to-speech/pricing', terms: 'https://cloud.google.com/terms/service-terms', console: 'https://console.cloud.google.com' },
    planType: 'FREEMIUM', commercialUse: 'UNKNOWN', overage: 'BILLED',
    notes: 'Faturalandırma açık olmak zorunda; ücretsiz hak bitince otomatik ücretlenir. Mevcut Reels seslendirmesi aynı aylık hakkı kullanır; adaptör bu yüzden ortak sayaçtan (ttsUsage) da düşer. Standard ve WaveNet aynı ücret kalemini paylaştığı için tek 4M havuz sayıldı (resmî sayfada açık yazmıyor). İstek sınırı 5.000 bayt.',
    models: [
      m('standard', 'Standard', 'CHARACTER', 1, 'FREE_QUOTA', 5000, { pool: 'std' }),
      m('wavenet', 'WaveNet', 'CHARACTER', 1, 'FREE_QUOTA', 5000, { pool: 'std' }),
      m('chirp3-hd', 'Chirp 3 HD', 'CHARACTER', 1, 'FREE_QUOTA', 5000, { pool: 'chirp' }),
    ],
    voices: [
      ...AE.map(([l, g]) => v(`tr-TR-Standard-${l}`, g, `Standard ${l}`, 'standard')),
      ...AE.map(([l, g]) => v(`tr-TR-Wavenet-${l}`, g, `WaveNet ${l}`, 'wavenet')),
      ...CHIRP_F.map((n) => v(`tr-TR-Chirp3-HD-${n}`, 'FEMALE', n, 'chirp3-hd')),
      ...CHIRP_M.map((n) => v(`tr-TR-Chirp3-HD-${n}`, 'MALE', n, 'chirp3-hd')),
    ],
    quotas: [
      { name: 'Standard + WaveNet aylık ücretsiz', metric: 'CHARACTER', period: 'MONTH', limit: 4_000_000, pool: 'std' },
      { name: 'Chirp 3 HD aylık ücretsiz', metric: 'CHARACTER', period: 'MONTH', limit: 1_000_000, pool: 'chirp' },
    ],
    prices: [
      { modelId: 'standard', unit: 'CHARACTER', unitPrice: 0.000004, currency: 'USD' },
      { modelId: 'wavenet', unit: 'CHARACTER', unitPrice: 0.000004, currency: 'USD' },
      { modelId: 'chirp3-hd', unit: 'CHARACTER', unitPrice: 0.00003, currency: 'USD' },
    ],
  },
  {
    id: 'google-gemini-tts', name: 'Google Gemini TTS', description: 'Gemini API üzerinden çok dilli seslendirme.',
    authType: 'API_KEY', authHeader: 'x-goog-api-key', baseUrl: 'https://generativelanguage.googleapis.com', allowedHosts: ['generativelanguage.googleapis.com'],
    adapterId: 'google-gemini-tts', turkish: 'YES',
    links: { docs: 'https://aistudio.google.com/docs/speech-generation', pricing: 'https://aistudio.google.com/docs/pricing', terms: 'https://aistudio.google.com/docs/terms', console: 'https://aistudio.google.com' },
    planType: 'FREEMIUM', commercialUse: 'UNKNOWN', overage: 'UNKNOWN',
    notes: 'Ücretsiz katman sınırı yayımlanmıyor; AI Studio\'dan okunup elle girilmeli. Projede faturalandırma açıksa kullanım ücretlidir. Ücretsiz katmanda metin Google tarafından eğitimde kullanılabilir; AB/İsviçre/BK kullanıcılarına sunum ve 18 yaş altı şartları hukuki değerlendirme ister. Adaptör generateContent yolunu kullanır; 3.8 modelleriyle çalıştığı denenmedi.',
    models: [
      m('gemini-3.8-flash-tts', 'Gemini 3.8 Flash TTS', 'OUTPUT_TOKEN', 2.5, 'FREE_QUOTA', null),
      m('gemini-3.8-flash-lite-tts', 'Gemini 3.8 Flash-Lite TTS', 'OUTPUT_TOKEN', 2.5, 'FREE_QUOTA', null),
      m('gemini-2.5-flash-preview-tts', 'Gemini 2.5 Flash TTS (önizleme)', 'OUTPUT_TOKEN', 2.5, 'FREE_QUOTA', null),
      m('gemini-2.5-pro-preview-tts', 'Gemini 2.5 Pro TTS (önizleme)', 'OUTPUT_TOKEN', 2.5, 'PAID', null),
    ],
    voices: [...CHIRP_F.map((n) => v(n, 'FEMALE')), ...CHIRP_M.map((n) => v(n, 'MALE'))],
    quotas: [],
    prices: [
      { modelId: 'gemini-3.8-flash-tts', unit: 'OUTPUT_TOKEN', unitPrice: 0.000009, currency: 'USD' },
      { modelId: 'gemini-3.8-flash-lite-tts', unit: 'OUTPUT_TOKEN', unitPrice: 0.000006, currency: 'USD' },
      { modelId: 'gemini-2.5-flash-preview-tts', unit: 'OUTPUT_TOKEN', unitPrice: 0.00001, currency: 'USD' },
      { modelId: 'gemini-2.5-pro-preview-tts', unit: 'OUTPUT_TOKEN', unitPrice: 0.00002, currency: 'USD' },
    ],
  },
  {
    id: 'azure-speech', name: 'Microsoft Azure Speech', description: 'Emel ve Ahmet nöral Türkçe sesler (nahaber-speech, swedencentral, F0).',
    authType: 'CUSTOM_HEADER', authHeader: 'Ocp-Apim-Subscription-Key', baseUrl: 'https://swedencentral.tts.speech.microsoft.com', allowedHosts: ['swedencentral.tts.speech.microsoft.com'],
    adapterId: 'azure-speech', turkish: 'YES',
    links: { docs: 'https://learn.microsoft.com/en-us/azure/ai-services/speech-service/rest-text-to-speech', pricing: 'https://azure.microsoft.com/en-us/pricing/details/speech/', terms: 'https://www.microsoft.com/licensing/terms/productoffering/MicrosoftAzure/MCA', console: 'https://portal.azure.com' },
    planType: 'FREE', commercialUse: 'NOT_ALLOWED', overage: 'HARD_STOP',
    notes: 'Microsoft Ürün Koşulları çıktı kullanım hakkını (ticari dahil) yalnız ÜCRETLİ katmana veriyor; F0 ile üretilen ses yayında kullanılmamalı. F0 bitince davranış resmî sayfada yazmıyor (sert durma varsayıldı). Ses listesi ucunun bölgesel adresi doğrulanmadı.',
    configFields: [{ key: 'region', label: 'Bölge', required: true, placeholder: 'swedencentral' }],
    models: [m('neural', 'Standard Neural', 'CHARACTER', 1, 'FREE_QUOTA', 10000)],
    voices: [v('tr-TR-EmelNeural', 'FEMALE', 'Emel', 'neural'), v('tr-TR-AhmetNeural', 'MALE', 'Ahmet', 'neural')],
    quotas: [
      { name: 'F0 aylık ücretsiz', metric: 'CHARACTER', period: 'MONTH', limit: 500_000 },
      { name: 'F0 dakika sınırı', metric: 'REQUEST', period: 'MINUTE', limit: 20 },
    ],
    prices: [{ modelId: 'neural', unit: 'CHARACTER', unitPrice: 0.000015, currency: 'USD' }],
  },
  {
    id: 'cloudflare-workers-ai', name: 'Cloudflare Workers AI', description: 'Aura-1 / Aura-2 (İngilizce, İspanyolca).',
    authType: 'BEARER', baseUrl: 'https://api.cloudflare.com/client/v4', allowedHosts: ['api.cloudflare.com'],
    adapterId: 'cloudflare-workers-ai', turkish: 'NO',
    links: { docs: 'https://developers.cloudflare.com/workers-ai/', pricing: 'https://developers.cloudflare.com/workers-ai/platform/pricing/', terms: 'https://www.cloudflare.com/service-specific-terms-developer-platform/', console: 'https://dash.cloudflare.com' },
    planType: 'FREEMIUM', commercialUse: 'UNKNOWN', overage: 'UNKNOWN',
    notes: 'Barındırılan seslendirme modellerinde Türkçe desteğine dair kanıt yok; Türkçe havuza alınmaz. Günlük 10.000 neuron bütün Workers AI modellerinde ortaktır. Workers Paid planında aşım ücretlidir. REST yanıt biçimi denenmedi.',
    configFields: [{ key: 'accountId', label: 'Hesap kimliği', required: true }],
    models: [
      m('@cf/deepgram/aura-1', 'Aura-1', 'NEURON', 1.36364, 'FREE_QUOTA', 2000, { languages: ['en'] }),
      m('@cf/deepgram/aura-2-en', 'Aura-2 EN', 'NEURON', 2.72727, 'FREE_QUOTA', 2000, { languages: ['en'] }),
    ],
    voices: [], quotas: [{ name: 'Günlük ücretsiz neuron', metric: 'NEURON', period: 'DAY', limit: 10_000 }],
    prices: [{ modelId: null, unit: 'NEURON', unitPrice: 0.000011, currency: 'USD' }],
  },
  {
    id: 'elevenlabs', name: 'ElevenLabs', description: 'Çok dilli yüksek kaliteli sesler.',
    authType: 'CUSTOM_HEADER', authHeader: 'xi-api-key', baseUrl: 'https://api.elevenlabs.io', allowedHosts: ['api.elevenlabs.io'],
    adapterId: 'elevenlabs', turkish: 'YES',
    links: { docs: 'https://elevenlabs.io/docs/api-reference/text-to-speech/convert', pricing: 'https://elevenlabs.io/pricing/api', terms: 'https://elevenlabs.io/terms-of-use', console: 'https://elevenlabs.io/app' },
    planType: 'FREE', commercialUse: 'NOT_ALLOWED', overage: 'UNKNOWN',
    notes: 'Ücretsiz plan ticari kullanıma kapalı; ücretsiz üretilen ses sonradan yükseltmeyle de ticari olmaz. Ses Kütüphanesi sesleri ücretsiz planda API\'den kullanılamaz. Türkçe ses kimlikleri için ses eşitlemesi gerekir.',
    models: [
      m('eleven_multilingual_v2', 'Multilingual v2', 'CREDIT', 1, 'FREE_QUOTA', 10000),
      m('eleven_v3', 'Eleven v3', 'CREDIT', 1, 'FREE_QUOTA', 5000),
      m('eleven_flash_v2_5', 'Flash v2.5', 'CREDIT', 0.5, 'FREE_QUOTA', 40000),
    ],
    voices: [],
    quotas: [
      { name: 'Aylık ücretsiz kredi', metric: 'CREDIT', period: 'MONTH', limit: 10_000 },
      { name: 'Eşzamanlı istek', metric: 'REQUEST', period: 'CONCURRENT', limit: 2 },
    ],
    prices: [],
  },
  {
    id: 'cartesia', name: 'Cartesia', description: 'Sonic 3.6. Not edilen Türkçe sesler: Leyla, Taylan, Kerem, Elif.',
    authType: 'BEARER', baseUrl: 'https://api.cartesia.ai', allowedHosts: ['api.cartesia.ai'],
    adapterId: 'cartesia', turkish: 'YES',
    links: { docs: 'https://docs.cartesia.ai/api-reference/tts/bytes', pricing: 'https://cartesia.ai/pricing', terms: 'https://cartesia.ai/legal/terms.html', console: 'https://play.cartesia.ai' },
    planType: 'FREE', commercialUse: 'NOT_ALLOWED', overage: 'HARD_STOP',
    notes: 'Ticari kullanım ücretli plan ister. Bakiye ve kullanım uçları ayrı yönetici anahtarı gerektirir. Ses adları resmî belgede yok; kimlikler ses eşitlemesiyle alınır.',
    models: [m('sonic-3.6', 'Sonic 3.6', 'CREDIT', 1, 'FREE_QUOTA', null)], voices: [],
    quotas: [
      { name: 'Aylık ücretsiz kredi (TTS + STT ortak)', metric: 'CREDIT', period: 'MONTH', limit: 20_000 },
      { name: 'Eşzamanlı istek', metric: 'REQUEST', period: 'CONCURRENT', limit: 2 },
    ],
    prices: [],
  },
  {
    id: 'fish-audio', name: 'Fish Audio', description: 's3-pro-free modeli ve topluluk sesleri.',
    authType: 'BEARER', baseUrl: 'https://api.fish.audio', allowedHosts: ['api.fish.audio'],
    adapterId: 'fish-audio', turkish: 'YES',
    links: { docs: 'https://docs.fish.audio', pricing: 'https://docs.fish.audio/developer-guide/models-pricing/pricing-and-rate-limits', terms: 'https://fish.audio/terms/' },
    planType: 'FREE', commercialUse: 'NOT_ALLOWED', overage: 'UNKNOWN',
    notes: 'Model adı başlıkta gider; tanınmayan model ÜCRETLİ s3-pro\'ya düşer, bu yüzden adaptör yalnız s3-pro-free gönderir. Ücretsiz katman ticari kullanıma kapalı. Birim UTF-8 bayttır (ç, ğ, ı, ö, ş, ü iki bayt).',
    models: [m('s3-pro-free', 'S3 Pro Free', 'BYTE', null, 'FREE', null)], voices: [],
    quotas: [{ name: 'Eşzamanlı istek', metric: 'REQUEST', period: 'CONCURRENT', limit: 5 }],
    prices: [],
  },
  {
    id: 'inworld', name: 'Inworld', description: 'TTS-2 ve TTS-2 Flash; ikisi aynı bakiyeyi kullanır.',
    authType: 'BASIC', baseUrl: 'https://api.inworld.ai', allowedHosts: ['api.inworld.ai'],
    adapterId: 'inworld', turkish: 'YES',
    links: { docs: 'https://docs.inworld.ai/tts/tts.md', pricing: 'https://inworld.ai/pricing', terms: 'https://inworld.ai/terms', console: 'https://platform.inworld.ai/' },
    planType: 'FREE_TRIAL', commercialUse: 'ALLOWED', overage: 'UNKNOWN',
    notes: 'Başlangıç notu: 1 $ bakiye görülmüştü. Ücretsiz hak "70 dakikaya kadar" deniyor, dönemi yazmıyor. Yerli Türkçe ses adı belgede yok.',
    models: [
      m('inworld-tts-2', 'Inworld TTS-2', 'CHARACTER', 1, 'CREDIT', 2000, { pool: 'main' }),
      m('inworld-tts-2-flash', 'Inworld TTS-2 Flash', 'CHARACTER', 1, 'CREDIT', 2000, { pool: 'main' }),
    ],
    voices: [],
    quotas: [
      { name: 'Tek seferlik bakiye (TTS-2 + Flash ortak)', metric: 'USD', period: 'ONE_TIME', limit: 1, pool: 'main' },
      { name: 'Eşzamanlı istek', metric: 'REQUEST', period: 'CONCURRENT', limit: 5 },
    ],
    prices: [
      { modelId: 'inworld-tts-2', unit: 'CHARACTER', unitPrice: 0.00002, currency: 'USD' },
      { modelId: 'inworld-tts-2-flash', unit: 'CHARACTER', unitPrice: 0.000015, currency: 'USD' },
    ],
  },
  {
    id: 'deepgram', name: 'Deepgram', description: 'Flux TTS (erken erişim): 7 Türkçe ses.',
    authType: 'CUSTOM_HEADER', authHeader: 'Authorization', baseUrl: 'https://api.deepgram.com', allowedHosts: ['api.deepgram.com'],
    adapterId: 'deepgram', turkish: 'YES',
    links: { docs: 'https://developers.deepgram.com/docs/flux-tts/batch.md', pricing: 'https://deepgram.com/pricing', terms: 'https://deepgram.com/terms', console: 'https://console.deepgram.com/' },
    planType: 'PROMOTIONAL_CREDIT', commercialUse: 'UNKNOWN', overage: 'BILLED',
    notes: 'Başlangıç notu: 199,94 $ tek seferlik kredi, otomatik yükleme kapalı. Kredinin süresi için resmî sayfalar çelişiyor (süresiz / 1 yıl). Otomatik yükleme kapalı kalmalı. Türkçede sayı / tarih okunuşu düzenlenmiyor; hız ayarı desteği belirsiz.',
    models: [m('flux', 'Flux TTS', 'CHARACTER', 1, 'CREDIT', 2000)],
    voices: [
      ...['dilek', 'ecem', 'gizem', 'zeynep'].map((n) => v(`flux-${n}-tr`, 'FEMALE', n[0].toUpperCase() + n.slice(1), 'flux')),
      ...['emre', 'mehmet', 'serkan'].map((n) => v(`flux-${n}-tr`, 'MALE', n[0].toUpperCase() + n.slice(1), 'flux')),
    ],
    quotas: [
      { name: 'Tek seferlik promosyon kredisi', metric: 'USD', period: 'ONE_TIME', limit: 199 },
      { name: 'Eşzamanlı istek', metric: 'REQUEST', period: 'CONCURRENT', limit: 5 },
    ],
    prices: [{ modelId: 'flux', unit: 'CHARACTER', unitPrice: 0.000045, currency: 'USD' }],
  },
  {
    id: 'speechify', name: 'Speechify', description: 'Simba 3.5; Yusuf ve Elif Türkçe sesler.',
    authType: 'BEARER', baseUrl: 'https://api.speechify.ai', allowedHosts: ['api.speechify.ai'],
    adapterId: 'speechify', turkish: 'YES',
    links: { docs: 'https://docs.speechify.ai', pricing: 'https://speechify.ai/pricing', terms: 'https://speechify.com/terms-ai-voice-api/', console: 'https://platform.speechify.ai' },
    planType: 'FREE', commercialUse: 'ALLOWED', overage: 'HARD_STOP',
    notes: 'Başlangıç notu: 5 $ bakiye görülmüştü. Fiyat sayfası ticari kullanıma izin veriyor, genel koşullar çelişiyor; yapay zekâ sesi olduğunu belirtmek zorunlu. Yalnız simba-3.5 Türkçe okur.',
    models: [m('simba-3.5', 'Simba 3.5', 'CHARACTER', 1, 'FREE_QUOTA', 2000)],
    voices: [v('yusuf', 'MALE', 'Yusuf', 'simba-3.5'), v('elif', 'FEMALE', 'Elif', 'simba-3.5')],
    quotas: [
      { name: 'Aylık ücretsiz karakter', metric: 'CHARACTER', period: 'MONTH', limit: 333_000 },
      { name: 'Saniye sınırı', metric: 'REQUEST', period: 'SECOND', limit: 1 },
      { name: 'Eşzamanlı istek', metric: 'REQUEST', period: 'CONCURRENT', limit: 3 },
    ],
    prices: [{ modelId: 'simba-3.5', unit: 'CHARACTER', unitPrice: 0.000015, currency: 'USD' }],
  },
  {
    id: 'murf', name: 'Murf', description: 'GEN3; Türkçe yalnız yerli olmayan seslerle.',
    authType: 'CUSTOM_HEADER', authHeader: 'api-key', baseUrl: 'https://api.murf.ai', allowedHosts: ['api.murf.ai'],
    adapterId: 'murf', turkish: 'LIMITED',
    links: { docs: 'https://murf.ai/api/docs', pricing: 'https://murf.ai/pricing?product=api', terms: 'https://murf.ai/legal/api-usage-agreement' },
    planType: 'FREE_TRIAL', commercialUse: 'NOT_ALLOWED', overage: 'HARD_STOP',
    notes: 'Tek seferlik deneme (10 $ ya da 100.000 karakter; sayfalar çelişiyor). Denemede ticari kullanım yok. Yerli Türkçe ses yok.',
    models: [m('GEN3', 'Murf GEN3', 'CHARACTER', 1, 'CREDIT', 3000)],
    voices: [v('en-US-ken', 'MALE', 'Ken'), v('en-US-ronnie', 'UNKNOWN', 'Ronnie'), v('en-UK-theo', 'MALE', 'Theo'), v('en-UK-ruby', 'FEMALE', 'Ruby'), v('en-UK-hazel', 'FEMALE', 'Hazel')],
    quotas: [
      { name: 'Tek seferlik deneme', metric: 'CHARACTER', period: 'ONE_TIME', limit: 100_000 },
      { name: 'Eşzamanlı istek', metric: 'REQUEST', period: 'CONCURRENT', limit: 5 },
    ],
    prices: [{ modelId: 'GEN3', unit: 'CHARACTER', unitPrice: 0.00003, currency: 'USD' }],
  },
  {
    id: 'voice-rss', name: 'Voice RSS', description: 'Günde 350 istek; tek Türkçe ses.',
    authType: 'ADAPTER', baseUrl: 'https://api.voicerss.org', allowedHosts: ['api.voicerss.org'],
    adapterId: 'voice-rss', turkish: 'YES',
    links: { docs: 'https://www.voicerss.org/api/', pricing: 'https://www.voicerss.org/pricing/', terms: 'https://www.voicerss.org/terms.aspx', console: 'https://www.voicerss.org/login.aspx' },
    planType: 'FREE', commercialUse: 'UNKNOWN', overage: 'HARD_STOP',
    notes: 'Anahtar yalnız istek gövdesinde gider. Kota harcamadan anahtar doğrulama ucu yok. Yenilenme saati belgede yok (UTC varsayıldı).',
    models: [m('default', 'Voice RSS', 'REQUEST', 0, 'FREE_QUOTA', 50000)], voices: [v('Omer', 'MALE', 'Ömer', 'default')],
    quotas: [{ name: 'Günlük istek', metric: 'REQUEST', period: 'DAY', limit: 350 }], prices: [],
  },
  {
    id: 'patientdesk', name: 'PatientDesk AI', description: 'Antalia Mini (açık model), günde 5.000 istek.',
    authType: 'BEARER', baseUrl: 'https://voice.patientdesk.ai', allowedHosts: ['voice.patientdesk.ai'],
    adapterId: 'patientdesk', turkish: 'YES',
    links: { docs: 'https://speech.patientdesk.ai/docs', pricing: 'https://speech.patientdesk.ai/docs/pricing', terms: 'https://speech.patientdesk.ai/en/terms', console: 'https://speech.patientdesk.ai/developers' },
    planType: 'FREE', commercialUse: 'ALLOWED', overage: 'HARD_STOP',
    notes: 'Model yazılmazsa ÜCRETLİ alania-v2.5 kullanılır; adaptör yalnız antalia-mini gönderir. Ücretsiz modelde hız ayarı yok.',
    models: [m('antalia-mini', 'Antalia Mini', 'REQUEST', 0, 'FREE_QUOTA', 20000)], voices: [v('antalia-mini', 'MALE', 'Antalia Mini', 'antalia-mini')],
    quotas: [
      { name: 'Günlük istek', metric: 'REQUEST', period: 'DAY', limit: 5000 },
      { name: 'Dakika sınırı', metric: 'REQUEST', period: 'MINUTE', limit: 60 },
      { name: 'Eşzamanlı istek', metric: 'REQUEST', period: 'CONCURRENT', limit: 8 },
    ],
    prices: [],
  },
  {
    id: 'onysoft', name: 'Onysoft', description: 'Ema Lightning (beta).',
    authType: 'BEARER', baseUrl: 'https://api.onysoft.com', allowedHosts: ['api.onysoft.com'],
    adapterId: 'onysoft', turkish: 'YES',
    links: { docs: 'https://api.onysoft.com/docs?lang=tr&section=audio-api', pricing: 'https://api.onysoft.com/docs?section=pricing', terms: 'https://api.onysoft.com/terms' },
    planType: 'FREE', commercialUse: 'ALLOWED', overage: 'HARD_STOP',
    notes: 'Beta süresince ücretsiz; fiyat yayımlanırsa kapatılmalı. Ses seçimi yok sayılır, sesin cinsiyeti belgede yok.',
    models: [m('ema/ema-lightning', 'Ema Lightning', 'CHARACTER', 1, 'FREE_QUOTA', 4096)], voices: [v('default', 'UNKNOWN', 'Ema', 'ema/ema-lightning')],
    quotas: [
      { name: 'Günlük istek', metric: 'REQUEST', period: 'DAY', limit: 100, timezone: 'Europe/Istanbul' },
      { name: 'Günlük karakter', metric: 'CHARACTER', period: 'DAY', limit: 100_000, timezone: 'Europe/Istanbul' },
      { name: 'Günlük ses süresi', metric: 'AUDIO_SECOND', period: 'DAY', limit: 7200, timezone: 'Europe/Istanbul' },
      { name: 'Eşzamanlı istek', metric: 'REQUEST', period: 'CONCURRENT', limit: 2 },
    ],
    prices: [],
  },
  {
    id: 'ditfa', name: 'Ditfa', description: 'fa-tts-v1; Türkçe çekirdek dil değil.',
    authType: 'BEARER', baseUrl: 'https://gateway.ditfa.com', allowedHosts: ['gateway.ditfa.com'],
    adapterId: 'ditfa', turkish: 'LIMITED',
    links: { docs: 'https://ditfa.com/docs/api', pricing: 'https://ditfa.com/models/ditfa/fa-tts-v1', terms: 'https://ditfa.com/terms', console: 'https://platform.ditfa.com' },
    planType: 'FREE', commercialUse: 'UNKNOWN', overage: 'HARD_STOP',
    notes: 'Ücretli kullanıma izin başlığı hiçbir zaman gönderilmez. Belgeler ses uç desteği konusunda çelişkili; çalıştığı denenmedi.',
    models: [m('ditfa/fa-tts-v1', 'FA TTS v1', 'REQUEST', 0, 'FREE_QUOTA', 4096)], voices: [v('default', 'UNKNOWN', 'Varsayılan', 'ditfa/fa-tts-v1')],
    quotas: [
      { name: 'Günlük istek', metric: 'REQUEST', period: 'DAY', limit: 300 },
      { name: 'Günlük ses süresi', metric: 'AUDIO_SECOND', period: 'DAY', limit: 1800 },
      { name: 'Eşzamanlı istek', metric: 'REQUEST', period: 'CONCURRENT', limit: 1 },
    ],
    prices: [],
  },
  {
    id: 'sonex-labs', name: 'Sonex Labs', description: 'Tek seferlik deneme kredisi; yerli Türkçe ses yok.',
    authType: 'BEARER', baseUrl: 'https://api.sonexlabs.com', allowedHosts: ['api.sonexlabs.com'],
    adapterId: 'sonex-labs', turkish: 'LIMITED',
    links: { docs: 'https://docs.sonexlabs.com/quickstart', pricing: 'https://sonexlabs.com/pricing', terms: 'https://sonexlabs.com/terms', console: 'https://sonexlabs.com/login' },
    planType: 'FREE_TRIAL', commercialUse: 'ALLOWED', overage: 'UNKNOWN',
    notes: 'Başlangıç notu: 19.040 kredi görülmüştü (yaklaşık 10.000 karakter). Cüzdanda para varsa aşım ücretlenir.',
    models: [m('default', 'Sonex Speech', 'CREDIT', 2, 'CREDIT', 5000)], voices: [],
    quotas: [
      { name: 'Tek seferlik kredi', metric: 'CREDIT', period: 'ONE_TIME', limit: 19_040 },
      { name: 'Saniye sınırı', metric: 'REQUEST', period: 'SECOND', limit: 5 },
    ],
    prices: [{ modelId: 'default', unit: 'CREDIT', unitPrice: 0.000015625, currency: 'USD' }],
  },
  {
    id: 'aws-polly', name: 'Amazon Polly', description: 'Burcu (üretken ve nöral) ile Filiz (standart) Türkçe sesler; AWS kredisinden düşer.',
    authType: 'ACCESS_KEY_SECRET', baseUrl: 'https://polly.eu-central-1.amazonaws.com', allowedHosts: ['polly.eu-central-1.amazonaws.com'],
    adapterId: 'aws-polly', turkish: 'YES',
    configFields: [{ key: 'region', label: 'Bölge (eu-central-1 ya da eu-north-1)', required: false, placeholder: 'eu-central-1' }],
    links: { docs: 'https://docs.aws.amazon.com/polly/latest/dg/', pricing: 'https://aws.amazon.com/polly/pricing/', terms: 'https://aws.amazon.com/polly/faqs/', console: 'https://console.aws.amazon.com/iam/home#/users' },
    planType: 'PROMOTIONAL_CREDIT', commercialUse: 'ALLOWED', overage: 'BILLED',
    notes: 'Anahtar tek satır girilir: Access Key ID, iki nokta, Secret Access Key. Bölge boşsa Frankfurt (eu-central-1); hesap Stockholm’e bağlıysa eu-north-1 yazın, orada yalnız Filiz (standart) çalışır. Polly SSS sayfası üretilen sesin saklanmasını ve yeniden kullanılmasını kısıtlamıyor. AWS yeni hesaba 200 $’a kadar kredi verir; sınır 100 $ yazıldı, AWS Billing › Credits sayfasındaki gerçek tutara göre düzeltin. Kredi yalnız burada sayılır, aynı AWS hesabındaki başka kullanım bu sayaçta görünmez. Ücretli plana geçilirse kredi bitince fatura çıkar; Ücretsiz Plan 6 ay sürer.',
    models: [
      m('generative', 'Üretken', 'CHARACTER', 1, 'CREDIT', 3000),
      m('neural', 'Nöral', 'CHARACTER', 1, 'CREDIT', 3000),
      m('standard', 'Standart', 'CHARACTER', 1, 'CREDIT', 3000),
    ],
    voices: [v('Burcu-generative', 'FEMALE', 'Burcu (üretken)', 'generative'), v('Burcu', 'FEMALE', 'Burcu (nöral)', 'neural'), v('Filiz', 'FEMALE', 'Filiz', 'standard')],
    quotas: [
      { name: 'AWS hediye kredisi', metric: 'USD', period: 'ONE_TIME', limit: 100, validDays: 180 },
      { name: 'Saniye sınırı', metric: 'REQUEST', period: 'SECOND', limit: 8 },
      { name: 'Eşzamanlı istek', metric: 'REQUEST', period: 'CONCURRENT', limit: 8 },
    ],
    prices: [
      { modelId: 'generative', unit: 'CHARACTER', unitPrice: 0.00003, currency: 'USD' },
      { modelId: 'neural', unit: 'CHARACTER', unitPrice: 0.000016, currency: 'USD' },
      { modelId: 'standard', unit: 'CHARACTER', unitPrice: 0.000004, currency: 'USD' },
    ],
  },
]

/** Seslendirme, medya ve öbür AI kayıtları tek katalogdur; aynı sağlayıcının modelleri, havuzlu kotaları ve fiyatları birleşir. */
const merge = (a: CatalogProvider, b: CatalogProvider): CatalogProvider => ({
  ...a,
  models: [...a.models, ...b.models.filter((m) => !a.models.some((x) => x.modelId === m.modelId))],
  quotas: [...a.quotas, ...b.quotas.filter((q) => q.pool && !a.quotas.some((x) => x.name === q.name))],
  prices: [...a.prices, ...b.prices],
  configFields: a.configFields ?? b.configFields,
})
const ALL_CATALOG = new Map<string, CatalogProvider>()
let ready = false
// İlk kullanımda kurulur: katalog dosyaları birbirinin türlerini içe aktarır.
const all = () => {
  if (!ready) {
    for (const c of [...TTS_CATALOG, ...MEDIA_CATALOG, ...EXTRA_CATALOG]) ALL_CATALOG.set(c.id, ALL_CATALOG.has(c.id) ? merge(ALL_CATALOG.get(c.id)!, c) : c)
    ready = true
  }
  return ALL_CATALOG
}
export const catalogProvider = (id: string): CatalogProvider | undefined => all().get(id)
export const FULL_CATALOG = (): CatalogProvider[] => [...all().values()]
