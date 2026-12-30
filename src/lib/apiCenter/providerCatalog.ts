/**
 * NH-AI-PROVIDER-2027: metin, araştırma, belge okuma, ücretli görsel/video, müzik ve efekt sağlayıcıları.
 * Fiyat ve kotalar resmî sayfalardan 30 Ara 2026'da okundu; sır içermez. Var olan kayıtla aynı `id` taşıyan
 * girdi (Gemini, Azure, ElevenLabs, Deepgram, Groq, Cloudflare, PixVerse) o kayda model ve fiyat ekler, ikinci entegrasyon açmaz.
 *
 * Okunamayan fiyat YAZILMAZ: fiyatı bilinmeyen model yönlendiricide `PRICE_UNKNOWN` ile kapalı kalır.
 * Saf modül: panel ve sunucu birlikte kullanır.
 */
import type { CatalogModel, CatalogPrice, CatalogProvider } from './catalog'
import type { MediaOperation, Metric, Operation, Period } from './types'

export const PROVIDERS_CHECKED_AT = '2026-12-30'

const m = (operation: MediaOperation, modelId: string, name: string, billingUnit: Metric, freeStatus: CatalogModel['freeStatus'], pool?: string, inputLimit: number | null = null): CatalogModel =>
  ({ modelId, name, operation, billingUnit, unitsPerChar: null, freeStatus, inputLimit, languages: ['tr'], pool })
const usd = (modelId: string, unit: Metric, unitPrice: number, from?: string): CatalogPrice => ({ modelId, unit, unitPrice, currency: 'USD', ...(from ? { from } : {}) })
/** Sağlayıcılar jeton fiyatını milyon başına yayımlar. */
const tokens = (modelId: string, input: number, output: number, from?: string): CatalogPrice[] => [usd(modelId, 'INPUT_TOKEN', input / 1e6, from), usd(modelId, 'OUTPUT_TOKEN', output / 1e6, from)]

const LLM = 'llm.generate' as const
const IMAGE = 'image-gen.generate' as const
const VIDEO = 'video-gen.generate' as const
const STT = 'stt.transcribe' as const
const MUSIC = 'music-gen.generate' as const
const SFX = 'music-gen.sfx' as const
const OCR = 'ocr.document' as const

type Base = Pick<CatalogProvider, 'id' | 'name' | 'description' | 'category' | 'baseUrl' | 'links' | 'planType' | 'notes' | 'models'> & Partial<CatalogProvider>
const p = (x: Base): CatalogProvider => ({ authType: 'BEARER', adapterId: x.id, allowedHosts: [new URL(x.baseUrl).hostname], turkish: 'YES', commercialUse: 'UNKNOWN', overage: 'UNKNOWN', voices: [], quotas: [], prices: [], ...x })
const day = (name: string, limit: number, pool?: string, metric: Metric = 'REQUEST') => ({ name, metric, period: 'DAY' as const, limit, pool })
const minute = (name: string, limit: number, pool?: string) => ({ name, metric: 'REQUEST' as const, period: 'MINUTE' as const, limit, pool })
const month = (name: string, metric: Metric, limit: number, pool?: string) => ({ name, metric, period: 'MONTH' as const, limit, pool })

const GROQ_TEXT = [['openai/gpt-oss-120b', 'GPT-OSS 120B (Groq)', 'oss120'], ['openai/gpt-oss-20b', 'GPT-OSS 20B (Groq)', 'oss20'], ['qwen/qwen3.8-27b', 'Qwen 3.8 27B (Groq)', 'qwen38']] as const

export const EXTRA_CATALOG: CatalogProvider[] = [
  // ── Kendi modellerimizi çalıştıran ekran kartı (services/modal/nahaber_studio.py) ──
  p({
    id: 'modal', name: 'Modal', description: 'Kendi modellerimiz: FLUX.2 görsel, Wan 2.2 video, ACE-Step müzik. Kart yalnız iş gelince açılır.', category: 'video-gen', baseUrl: 'https://modal.run', overage: 'BILLED',
    links: { docs: 'https://modal.com/docs/guide/webhook-proxy-auth', pricing: 'https://modal.com/pricing', terms: 'https://modal.com/legal/terms', console: 'https://modal.com/settings/proxy-auth-tokens' }, planType: 'FREEMIUM',
    notes: 'Aylık 30 $ kredi yalnız ekran kartı süresinde geçer; Modal’ın hazır «Model APIs» modellerinde geçmez. Tutar, uygulamanın bildirdiği kart süresinden hesaplanır. Kalan 2 $ kurulum ve ölçüm payıdır.',
    configFields: [{ key: 'workspaceId', label: 'Modal çalışma alanı adı', required: true, placeholder: 'modal.com/apps/ sonrasındaki ad' }],
    models: [m(IMAGE, 'flux2-klein-4b', 'FLUX.2 klein 4B', 'IMAGE', 'CREDIT'), m(VIDEO, 'wan22-5b', 'Wan 2.2 5B', 'VIDEO_SECOND', 'CREDIT'), m(MUSIC, 'ace-step-15', 'ACE-Step 1.5', 'AUDIO_SECOND', 'CREDIT')],
    quotas: [month('Aylık kredi (30 $’ın 28’i)', 'USD', 28)],
    // Kart süresinden tahmin (açılış, üretim ve kapanma beklemesi); iş bitince gerçek tutar yazılır.
    prices: [usd('flux2-klein-4b', 'IMAGE', 0.06), usd('wan22-5b', 'VIDEO_SECOND', 0.05), usd('ace-step-15', 'AUDIO_SECOND', 0.0015)],
  }),
  // ── Ekran kartı hesapları (modelleri yok) ───────────────────────────────
  p({
    id: 'kaggle', name: 'Kaggle', description: 'Haftalık ücretsiz ekran kartı süresi.', category: 'gpu', baseUrl: 'https://www.kaggle.com/api/v1',
    links: { docs: 'https://github.com/Kaggle/kaggle-cli/blob/main/docs/README.md', pricing: 'https://www.kaggle.com/docs/notebooks', console: 'https://www.kaggle.com/settings/api' }, planType: 'FREEMIUM', overage: 'HARD_STOP', notes: '', models: [],
  }),
  p({
    id: 'vast-ai', name: 'Vast.ai', description: 'Saatlik kiralık ekran kartı; ön ödemeli bakiye.', category: 'gpu', baseUrl: 'https://console.vast.ai/api/v0',
    links: { docs: 'https://docs.vast.ai/api-reference/introduction', pricing: 'https://docs.vast.ai/guides/instances/pricing', console: 'https://cloud.vast.ai/manage-keys/' }, planType: 'PAY_AS_YOU_GO', notes: '', models: [],
  }),
  // ── Var olan kayıtlara eklenenler ───────────────────────────────────────
  p({
    id: 'google-gemini-tts', name: 'Google Gemini', description: 'Gemini metin, özet, sınıflandırma ve görsel analiz (ücretsiz katman); Nano Banana görsel, Omni video ve Lyria müzik (ücretli).', category: 'llm',
    authType: 'API_KEY', authHeader: 'x-goog-api-key', baseUrl: 'https://generativelanguage.googleapis.com',
    links: { docs: 'https://ai.google.dev/gemini-api/docs', pricing: 'https://ai.google.dev/gemini-api/docs/pricing', terms: 'https://ai.google.dev/gemini-api/terms', console: 'https://aistudio.google.com/api-keys' },
    planType: 'FREEMIUM', notes: '',
    models: [
      m(LLM, 'gemini-3.8-flash', 'Gemini 3.8 Flash', 'INPUT_TOKEN', 'FREE_QUOTA', 'metin'), m(LLM, 'gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite', 'INPUT_TOKEN', 'FREE_QUOTA', 'metin'),
      m(IMAGE, 'gemini-nano-banana-3', 'Nano Banana 3', 'IMAGE', 'PAID'), m(IMAGE, 'gemini-nano-banana-2.1', 'Nano Banana 2.1', 'IMAGE', 'PAID'), m(IMAGE, 'gemini-3-pro-image', 'Gemini 3 Pro Image', 'IMAGE', 'PAID'),
      m(VIDEO, 'gemini-omni-1.2-flash', 'Gemini Omni 1.2 Flash', 'VIDEO_SECOND', 'PAID'),
      m(MUSIC, 'lyria-4', 'Lyria 4', 'REQUEST', 'PAID'), m(MUSIC, 'lyria-3.5', 'Lyria 3.5', 'REQUEST', 'PAID'), m(MUSIC, 'lyria-3-clip-preview', 'Lyria 3 Clip (30 sn)', 'REQUEST', 'PAID'),
    ],
    // Google günlük istek sınırını yayımlamıyor (AI Studio hesabında yazar); bu değer bizim güvenlik sınırımızdır.
    quotas: [day('Günlük metin isteği (yerel sınır)', 100, 'metin'), minute('Dakikalık metin isteği (yerel sınır)', 5, 'metin')],
    prices: [
      ...tokens('gemini-3.8-flash', 0.75, 3.75), ...tokens('gemini-3.8-flash', 1.5, 7.5, '2027-01-01T00:00:00Z'), ...tokens('gemini-3.5-flash-lite', 0.3, 2.5),
      // Görsel fiyatı 1K çıktı içindir; tarif jetonları için küçük pay eklendi.
      usd('gemini-nano-banana-3', 'IMAGE', 0.035), usd('gemini-nano-banana-2.1', 'IMAGE', 0.035), usd('gemini-3-pro-image', 'IMAGE', 0.137),
      usd('gemini-omni-1.2-flash', 'VIDEO_SECOND', 0.07), usd('lyria-4', 'REQUEST', 0.1), usd('lyria-3.5', 'REQUEST', 0.08), usd('lyria-3-clip-preview', 'REQUEST', 0.04),
    ],
  }),
  p({
    id: 'groq', name: 'Groq', description: 'Açık modellerle hızlı metin ve Whisper ile yazıya dökme.', category: 'llm', baseUrl: 'https://api.groq.com',
    links: { docs: 'https://console.groq.com/docs/models', pricing: 'https://console.groq.com/docs/rate-limits', console: 'https://console.groq.com/keys' }, planType: 'FREEMIUM', overage: 'HARD_STOP', notes: '',
    models: GROQ_TEXT.map(([id, name, pool]) => m(LLM, id, name, 'INPUT_TOKEN', 'FREE_QUOTA', pool)),
    quotas: GROQ_TEXT.flatMap(([, , pool]) => [minute(`Dakikalık metin isteği (${pool})`, 10, pool), day(`Günlük metin isteği (${pool})`, 100, pool), day(`Günlük jeton (${pool})`, 200_000, pool, 'PROVIDER_UNIT')]),
  }),
  p({
    id: 'cloudflare-workers-ai', name: 'Cloudflare Workers AI', description: 'Metin modelleri; görsel ve yazıya dökmeyle aynı günlük neuron hakkı.', category: 'llm', baseUrl: 'https://api.cloudflare.com/client/v4',
    links: { docs: 'https://developers.cloudflare.com/workers-ai/', pricing: 'https://developers.cloudflare.com/workers-ai/platform/pricing/', console: 'https://dash.cloudflare.com' }, planType: 'FREEMIUM', notes: '',
    models: [m(LLM, '@cf/openai/gpt-oss-120b', 'GPT-OSS 120B (Cloudflare)', 'NEURON', 'FREE_QUOTA'), m(LLM, '@cf/zai-org/glm-4.7-flash', 'GLM 4.7 Flash (Cloudflare)', 'NEURON', 'FREE_QUOTA'), m(LLM, '@cf/google/gemma-3-12b-it', 'Gemma 3 12B (Cloudflare)', 'NEURON', 'FREE_QUOTA')],
  }),
  p({
    id: 'pixverse', name: 'PixVerse', description: 'PixVerse V6 (sessiz 720p).', category: 'video-gen', authType: 'CUSTOM_HEADER', authHeader: 'API-KEY', baseUrl: 'https://app-api.pixverse.ai',
    links: { docs: 'https://docs.platform.pixverse.ai/', pricing: 'https://docs.platform.pixverse.ai/pixverse-api-pricing-2394995m0', console: 'https://platform.pixverse.ai/' }, planType: 'PROMOTIONAL_CREDIT', notes: '',
    models: [m(VIDEO, 'v6', 'PixVerse V6', 'CREDIT', 'CREDIT')],
  }),
  p({
    id: 'deepgram', name: 'Deepgram', description: 'Nova-3 ile Türkçe konuşmayı yazıya dökme; seslendirmeyle aynı kredi.', category: 'stt', authType: 'API_KEY', baseUrl: 'https://api.deepgram.com',
    links: { docs: 'https://developers.deepgram.com/docs', pricing: 'https://deepgram.com/pricing', console: 'https://console.deepgram.com' }, planType: 'PROMOTIONAL_CREDIT', notes: '',
    models: [m(STT, 'nova-3', 'Nova-3', 'AUDIO_SECOND', 'CREDIT')], prices: [usd('nova-3', 'AUDIO_SECOND', 0.0058 / 60)],
  }),
  p({
    id: 'azure-speech', name: 'Azure Speech', description: 'En çok 60 saniyelik kayıtları yazıya dökme (F0: ayda 5 saat).', category: 'stt', authType: 'API_KEY', baseUrl: 'https://swedencentral.stt.speech.microsoft.com',
    links: { docs: 'https://learn.microsoft.com/azure/ai-services/speech-service/rest-speech-to-text-short', pricing: 'https://azure.microsoft.com/pricing/details/speech/', console: 'https://portal.azure.com' }, planType: 'FREEMIUM', notes: '',
    models: [m(STT, 'azure-stt-short', 'Azure kısa kayıt dökümü', 'AUDIO_SECOND', 'FREE_QUOTA', 'azure-stt')], quotas: [month('Aylık yazıya dökme saniyesi', 'AUDIO_SECOND', 18_000, 'azure-stt')],
  }),
  p({
    id: 'elevenlabs', name: 'ElevenLabs', description: 'Eleven Music, ses efekti ve Scribe yazıya dökme (ücretli plan ister).', category: 'music-gen', authType: 'CUSTOM_HEADER', authHeader: 'xi-api-key', baseUrl: 'https://api.elevenlabs.io',
    links: { docs: 'https://elevenlabs.io/docs/api-reference', pricing: 'https://elevenlabs.io/pricing/api', terms: 'https://elevenlabs.io/terms-of-use', console: 'https://elevenlabs.io/app/settings/api-keys' }, planType: 'FREEMIUM', notes: '',
    models: [m(MUSIC, 'music_v2_5', 'Eleven Music v2.5', 'AUDIO_SECOND', 'PAID', 'muzik'), m(SFX, 'eleven_text_to_sound_v2', 'Eleven ses efekti', 'AUDIO_SECOND', 'PAID', 'muzik'), m(STT, 'scribe_v3', 'Scribe v3', 'AUDIO_SECOND', 'PAID', 'dokum')],
    prices: [usd('music_v2_5', 'AUDIO_SECOND', 0.15 / 60), usd('eleven_text_to_sound_v2', 'AUDIO_SECOND', 0.12 / 60), usd('scribe_v3', 'AUDIO_SECOND', 0.2 / 3600)],
  }),

  // ── Yeni: metin ve belge ────────────────────────────────────────────────
  p({
    id: 'openai', name: 'OpenAI', description: 'GPT-6 metin modelleri ve GPT Image görsel; yalnız onaylı bütçeyle.', category: 'llm', baseUrl: 'https://api.openai.com',
    links: { docs: 'https://developers.openai.com/api/docs', pricing: 'https://developers.openai.com/api/docs/pricing', terms: 'https://openai.com/policies/', console: 'https://platform.openai.com/api-keys' }, planType: 'PAY_AS_YOU_GO', overage: 'BILLED',
    notes: 'Ücretsiz katmanı yok. Eski TTS modelleri ve Whisper kapanıyor; yeni döküm modeli zaman damgası vermediği için ses tarafı bağlanmadı.',
    models: [m(LLM, 'gpt-6-luna', 'GPT-6 Luna', 'INPUT_TOKEN', 'PAID'), m(LLM, 'gpt-6.1-terra', 'GPT-6.1 Terra', 'INPUT_TOKEN', 'PAID'), m(LLM, 'gpt-6.2-sol', 'GPT-6.2 Sol', 'INPUT_TOKEN', 'PAID'), m(IMAGE, 'gpt-image-2.6-flare', 'GPT Image 2.6', 'IMAGE', 'PAID')],
    prices: [...tokens('gpt-6-luna', 0.1, 0.5), ...tokens('gpt-6.1-terra', 1, 5), ...tokens('gpt-6.2-sol', 2, 10), usd('gpt-image-2.6-flare', 'IMAGE', 0.045)],
  }),
  p({
    id: 'deepseek', name: 'DeepSeek', description: 'Uygun fiyatlı metin ve belge okuma (OCR).', category: 'llm', baseUrl: 'https://api.deepseek.com',
    links: { docs: 'https://api-docs.deepseek.com', pricing: 'https://api-docs.deepseek.com/quick_start/pricing/', console: 'https://platform.deepseek.com' }, planType: 'PAY_AS_YOU_GO', overage: 'HARD_STOP',
    notes: 'Yazılan fiyat yoğun saat fiyatıdır (üst sınır). Gönderilen veri model eğitiminde kullanılabilir; kişisel ve gizli içerik gönderilmez.',
    models: [m(LLM, 'deepseek-flash', 'DeepSeek Flash', 'INPUT_TOKEN', 'PAID'), m(LLM, 'deepseek-v4-pro', 'DeepSeek V4 Pro', 'INPUT_TOKEN', 'PAID'), m(OCR, 'deepseek-ocr', 'DeepSeek OCR', 'IMAGE', 'PAID')],
    prices: [...tokens('deepseek-flash', 0.3, 1.2), ...tokens('deepseek-v4-pro', 1.32, 3.96), usd('deepseek-ocr', 'IMAGE', 0.000225)],
  }),
  p({
    id: 'mistral', name: 'Mistral', description: 'Metin, Mistral OCR 4.1 ve Voxtral yazıya dökme.', category: 'llm', baseUrl: 'https://api.mistral.ai',
    links: { docs: 'https://docs.mistral.ai', pricing: 'https://mistral.ai/pricing', console: 'https://console.mistral.ai' }, planType: 'PAY_AS_YOU_GO', notes: 'Voxtral ve Medium fiyatı API fiyat sayfasında okunamadı; panelden fiyat girilmeden bu modeller açılmaz.',
    models: [m(LLM, 'mistral-large-2512', 'Mistral Large', 'INPUT_TOKEN', 'PAID'), m(OCR, 'mistral-ocr-4-1', 'Mistral OCR 4.1', 'IMAGE', 'PAID'), m(STT, 'voxtral-mini-transcribe-3', 'Voxtral Mini Transcribe', 'AUDIO_SECOND', 'PAID')],
    prices: [...tokens('mistral-large-2512', 0.5, 1.5), usd('mistral-ocr-4-1', 'IMAGE', 0.004)],
  }),
  p({
    id: 'openrouter', name: 'OpenRouter', description: 'Yalnız «:free» uçları: GLM 5.3, Nemotron 3 Ultra, Gemma 4.', category: 'llm', baseUrl: 'https://openrouter.ai/api',
    links: { docs: 'https://openrouter.ai/docs', pricing: 'https://openrouter.ai/docs/api_reference/limits', terms: 'https://openrouter.ai/terms', console: 'https://openrouter.ai/keys' }, planType: 'FREE', overage: 'HARD_STOP',
    notes: 'Bağdaştırıcı adı «:free» ile bitmeyen modeli göndermez. Hesaba bakiye yüklenmemelidir.',
    models: [m(LLM, 'z-ai/glm-5.3:free', 'GLM 5.3 (ücretsiz)', 'REQUEST', 'FREE_QUOTA'), m(LLM, 'nvidia/nemotron-3-ultra-550b-a55b:free', 'Nemotron 3 Ultra (ücretsiz)', 'REQUEST', 'FREE_QUOTA'), m(LLM, 'google/gemma-4-31b-it:free', 'Gemma 4 31B (ücretsiz)', 'REQUEST', 'FREE_QUOTA')],
    quotas: [minute('Dakikalık istek', 20), day('Günlük istek', 50)],
  }),

  // ── Yeni: görsel ve video ───────────────────────────────────────────────
  p({
    id: 'google-vertex', name: 'Google Cloud Veo', description: 'Veo 3.1 video (Vertex AI).', category: 'video-gen', authType: 'SERVICE_ACCOUNT', baseUrl: 'https://us-central1-aiplatform.googleapis.com', turkish: 'LIMITED',
    links: { docs: 'https://cloud.google.com/vertex-ai/generative-ai/docs/model-reference/veo-video-generation', pricing: 'https://cloud.google.com/model-garden/pricing', terms: 'https://cloud.google.com/terms/service-terms', console: 'https://console.cloud.google.com' }, planType: 'PAY_AS_YOU_GO', overage: 'BILLED',
    notes: 'Anahtar yerine hizmet hesabı JSON dosyasının tamamı yapıştırılır. Google’ın fiyat sayfası bu modeller için kullandıkça ödemeyi «desteklenmiyor» gösteriyor; hesapta açık olduğu doğrulanmadan bütçe onaylanmamalıdır.',
    configFields: [{ key: 'projectId', label: 'Google Cloud proje kimliği', required: true }],
    models: [m(VIDEO, 'veo-3.1-lite-generate-001', 'Veo 3.1 Lite', 'VIDEO_SECOND', 'PAID'), m(VIDEO, 'veo-3.1-fast-generate-001', 'Veo 3.1 Fast', 'VIDEO_SECOND', 'PAID'), m(VIDEO, 'veo-3.1-generate-001', 'Veo 3.1', 'VIDEO_SECOND', 'PAID')],
    prices: [usd('veo-3.1-lite-generate-001', 'VIDEO_SECOND', 0.05), usd('veo-3.1-fast-generate-001', 'VIDEO_SECOND', 0.1), usd('veo-3.1-generate-001', 'VIDEO_SECOND', 0.2)],
  }),
  p({
    id: 'black-forest-labs', name: 'Black Forest Labs', description: 'FLUX.2, FLUX 3 görsel ve FLUX 3.1 video.', category: 'image-gen', authType: 'CUSTOM_HEADER', authHeader: 'x-key', baseUrl: 'https://api.bfl.ai', turkish: 'LIMITED',
    links: { docs: 'https://docs.bfl.ml', pricing: 'https://bfl.ai/pricing', terms: 'https://bfl.ai/legal', console: 'https://dashboard.bfl.ai' }, planType: 'PAY_AS_YOU_GO', overage: 'HARD_STOP',
    notes: '1 kredi 0,01 $. Model fiyatları resmî sayfada hesaplayıcının içinde olduğu için okunamadı; fiyat panelden girilmeden üretim açılmaz.',
    models: [m(IMAGE, 'flux-2-klein-4b', 'FLUX.2 klein 4B (BFL)', 'IMAGE', 'PAID'), m(IMAGE, 'flux-2-pro', 'FLUX.2 pro', 'IMAGE', 'PAID'), m(IMAGE, 'flux-3-image-klein', 'FLUX 3 klein', 'IMAGE', 'PAID'), m(VIDEO, 'flux-3.1-video', 'FLUX 3.1 video', 'VIDEO_SECOND', 'PAID')],
  }),
  p({
    id: 'recraft', name: 'Recraft', description: 'Recraft V4.1 görsel ve V4.1 Flash.', category: 'image-gen', baseUrl: 'https://external.api.recraft.ai', turkish: 'LIMITED',
    links: { docs: 'https://www.recraft.ai/docs', pricing: 'https://www.recraft.ai/pricing?tab=api', terms: 'https://www.recraft.ai/terms', console: 'https://www.recraft.ai/profile/api' }, planType: 'PAY_AS_YOU_GO', overage: 'HARD_STOP', notes: 'Web uygulamasının ücretsiz planı API kredisi değildir.',
    models: [m(IMAGE, 'recraftv4_1_flash_v2', 'Recraft V4.1 Flash', 'IMAGE', 'PAID'), m(IMAGE, 'recraftv4_1', 'Recraft V4.1', 'IMAGE', 'PAID')], prices: [usd('recraftv4_1_flash_v2', 'IMAGE', 0.007), usd('recraftv4_1', 'IMAGE', 0.035)],
  }),
  p({
    id: 'fal', name: 'fal.ai', description: 'FLUX.2 klein görsel ve Wan 2.7 video.', category: 'video-gen', authType: 'API_KEY', baseUrl: 'https://queue.fal.run', turkish: 'LIMITED',
    links: { docs: 'https://fal.ai/docs', pricing: 'https://fal.ai/pricing', terms: 'https://fal.ai/terms', console: 'https://fal.ai/dashboard/keys' }, planType: 'PAY_AS_YOU_GO', overage: 'HARD_STOP', notes: 'Wan 3.0 sayfası 30 Ara’da bulunamadı; doğrulanan sürüm Wan 2.7.',
    models: [m(IMAGE, 'fal-ai/flux-2/klein/4b', 'FLUX.2 klein 4B (fal)', 'IMAGE', 'PAID'), m(VIDEO, 'fal-ai/wan/v2.7/text-to-video', 'Wan 2.7 720p (fal)', 'VIDEO_SECOND', 'PAID')],
    prices: [usd('fal-ai/flux-2/klein/4b', 'IMAGE', 0.015), usd('fal-ai/wan/v2.7/text-to-video', 'VIDEO_SECOND', 0.1)],
  }),
  p({
    id: 'replicate', name: 'Replicate', description: 'FLUX 1.1 Pro ve FLUX dev görsel.', category: 'image-gen', baseUrl: 'https://api.replicate.com', turkish: 'LIMITED',
    links: { docs: 'https://replicate.com/docs', pricing: 'https://replicate.com/pricing', terms: 'https://replicate.com/terms', console: 'https://replicate.com/account/api-tokens' }, planType: 'PAY_AS_YOU_GO', notes: 'Wan 2.1 fiyatı yayımlanmış ama güncel model adı doğrulanamadı; video bağlanmadı.',
    models: [m(IMAGE, 'black-forest-labs/flux-1.1-pro', 'FLUX 1.1 Pro (Replicate)', 'IMAGE', 'PAID'), m(IMAGE, 'black-forest-labs/flux-dev', 'FLUX dev (Replicate)', 'IMAGE', 'PAID')], prices: [usd('black-forest-labs/flux-1.1-pro', 'IMAGE', 0.04), usd('black-forest-labs/flux-dev', 'IMAGE', 0.025)],
  }),
  p({
    id: 'runway', name: 'Runway', description: 'Gen-4 Turbo, Gen-4.5, Wan 3, Kling 3.0, Hailuo 3 ve Seedance 2.0 Mini video.', category: 'video-gen', baseUrl: 'https://api.dev.runwayml.com', turkish: 'LIMITED',
    links: { docs: 'https://docs.dev.runwayml.com', pricing: 'https://docs.dev.runwayml.com/guides/pricing/', terms: 'https://runwayml.com/terms-of-use', console: 'https://dev.runwayml.com' }, planType: 'PAY_AS_YOU_GO', overage: 'HARD_STOP',
    notes: 'Başlamak için en az 10 $ kredi satın alınması gerekir. Web uygulamasının ücretsiz kredisi API’de geçmez.',
    models: [
      m(VIDEO, 'gen4_turbo', 'Gen-4 Turbo (görselden)', 'VIDEO_SECOND', 'PAID'), m(VIDEO, 'gen4.5', 'Gen-4.5', 'VIDEO_SECOND', 'PAID'), m(VIDEO, 'wan3', 'Wan 3.0 720p (Runway)', 'VIDEO_SECOND', 'PAID'),
      m(VIDEO, 'kling3.0_standard', 'Kling 3.0 Standard (Runway)', 'VIDEO_SECOND', 'PAID'), m(VIDEO, 'hailuo3', 'Hailuo 3.0 768p (Runway)', 'VIDEO_SECOND', 'PAID'), m(VIDEO, 'seedance2_mini', 'Seedance 2.0 Mini 720p (Runway)', 'VIDEO_SECOND', 'PAID'),
    ],
    // Hailuo görselden üretimde kare başına 2 kredi ekler; 5 saniyelik en kısa klipte saniyeye bölünüp fiyata katıldı.
    prices: [usd('gen4_turbo', 'VIDEO_SECOND', 0.05), usd('gen4.5', 'VIDEO_SECOND', 0.12), usd('wan3', 'VIDEO_SECOND', 0.1), usd('kling3.0_standard', 'VIDEO_SECOND', 0.09), usd('hailuo3', 'VIDEO_SECOND', 0.104), usd('seedance2_mini', 'VIDEO_SECOND', 0.15)],
  }),
  p({
    id: 'luma', name: 'Luma', description: 'Ray 3.2 video ve Uni-1 görsel.', category: 'video-gen', baseUrl: 'https://agents.lumalabs.ai', turkish: 'LIMITED',
    links: { docs: 'https://docs.lumalabs.ai', pricing: 'https://docs.lumalabs.ai/guides/pricing', terms: 'https://lumalabs.ai/legal/tos', console: 'https://platform.lumalabs.ai' }, planType: 'PAY_AS_YOU_GO',
    notes: 'Fiyat kredi olarak yayımlanıyor; kredinin dolar karşılığı hesabın planına bağlı. Panelden kredi fiyatı girilmeden üretim açılmaz.',
    models: [m(VIDEO, 'ray-3.2', 'Ray 3.2 720p', 'CREDIT', 'PAID'), m(IMAGE, 'uni-1', 'Uni-1', 'CREDIT', 'PAID')],
  }),

  // ── Yeni: yazıya dökme ──────────────────────────────────────────────────
  p({
    id: 'assemblyai', name: 'AssemblyAI', description: 'Universal-2 ile Türkçe yazıya dökme.', category: 'stt', authType: 'API_KEY', baseUrl: 'https://api.assemblyai.com',
    links: { docs: 'https://www.assemblyai.com/docs', pricing: 'https://www.assemblyai.com/pricing', terms: 'https://www.assemblyai.com/legal/terms-of-service', console: 'https://www.assemblyai.com/dashboard' }, planType: 'PROMOTIONAL_CREDIT', overage: 'HARD_STOP', notes: 'Kart eklenmezse kredi bitince servis durur.',
    models: [m(STT, 'universal-2', 'Universal-2', 'AUDIO_SECOND', 'CREDIT')], quotas: [{ name: 'Başlangıç kredisi', metric: 'USD', period: 'ONE_TIME', limit: 50 }], prices: [usd('universal-2', 'AUDIO_SECOND', 0.15 / 3600)],
  }),

  // ── Yeni: araştırma ve stok ─────────────────────────────────────────────
  p({
    id: 'tavily', name: 'Tavily', description: 'Araştırma için web araması ve sayfa metni.', category: 'search', baseUrl: 'https://api.tavily.com',
    links: { docs: 'https://docs.tavily.com', pricing: 'https://docs.tavily.com/documentation/api-credits', terms: 'https://www.tavily.com/terms', console: 'https://app.tavily.com' }, planType: 'FREEMIUM', overage: 'HARD_STOP', notes: '«Pay-as-you-go» açılmadığı sürece hak bitince servis durur.',
    models: [m('search.web', 'tavily-search', 'Web araması', 'CREDIT', 'FREE_QUOTA'), m('search.extract', 'tavily-extract', 'Sayfa metni', 'CREDIT', 'FREE_QUOTA')], quotas: [month('Aylık kredi', 'CREDIT', 1000)],
  }),
  p({
    id: 'firecrawl', name: 'Firecrawl', description: 'Web araması ve sayfayı temiz metne çevirme.', category: 'search', baseUrl: 'https://api.firecrawl.dev',
    links: { docs: 'https://docs.firecrawl.dev', pricing: 'https://www.firecrawl.dev/pricing', terms: 'https://www.firecrawl.dev/terms-of-service', console: 'https://www.firecrawl.dev/app/api-keys' }, planType: 'FREEMIUM', overage: 'HARD_STOP', notes: 'NaHaber crawler’ının yerine geçmez; yalnız araştırmada seçilen tek sayfayı okur. Otomatik yükleme açılmamalıdır.',
    models: [m('search.extract', 'firecrawl-scrape', 'Sayfa metni', 'CREDIT', 'FREE_QUOTA'), m('search.web', 'firecrawl-search', 'Web araması', 'CREDIT', 'FREE_QUOTA')], quotas: [month('Aylık kredi', 'CREDIT', 1000)],
  }),
  p({
    id: 'brave-search', name: 'Brave Search', description: 'Bağımsız web araması.', category: 'search', authType: 'CUSTOM_HEADER', authHeader: 'x-subscription-token', baseUrl: 'https://api.search.brave.com',
    links: { docs: 'https://api-dashboard.search.brave.com/app/documentation', pricing: 'https://brave.com/search/api/', terms: 'https://api-dashboard.search.brave.com/terms-of-service', console: 'https://api-dashboard.search.brave.com' }, planType: 'PROMOTIONAL_CREDIT', overage: 'BILLED', notes: 'Kart ister. Ayda 5 $ krediyi aşan arama karttan çekilir; yerel sınır bu yüzden 5 $’ın altında tutulur.',
    models: [m('search.web', 'brave-web', 'Web araması', 'REQUEST', 'CREDIT')], quotas: [month('Aylık kredi', 'USD', 4.9)], prices: [usd('brave-web', 'REQUEST', 0.005)],
  }),
  p({
    id: 'google-factcheck', name: 'Google Fact Check Tools', description: 'Yayımlanmış doğrulama yazılarında iddia arama.', category: 'search', authType: 'API_KEY', authHeader: 'x-goog-api-key', baseUrl: 'https://factchecktools.googleapis.com',
    links: { docs: 'https://developers.google.com/fact-check/tools/api', pricing: 'https://developers.google.com/fact-check/tools/api', terms: 'https://developers.google.com/terms', console: 'https://console.cloud.google.com/apis/library/factchecktools.googleapis.com' }, planType: 'FREE', overage: 'HARD_STOP', notes: 'Ücretsiz. Sonuç, başka kuruluşun değerlendirmesidir; iddia kendiliğinden doğrulanmış sayılmaz.',
    models: [m('search.factcheck', 'claims-search', 'İddia araması', 'REQUEST', 'FREE')], quotas: [minute('Dakikalık istek (yerel sınır)', 30)],
  }),
  p({
    id: 'wikimedia-commons', name: 'Wikimedia Commons', description: 'Özgür lisanslı fotoğraf arşivi; lisans ve atıf bilgisiyle.', category: 'search', authType: 'ADAPTER', baseUrl: 'https://commons.wikimedia.org',
    links: { docs: 'https://www.mediawiki.org/wiki/API:Main_page', pricing: 'https://www.mediawiki.org/wiki/API:Etiquette', terms: 'https://commons.wikimedia.org/wiki/Commons:Licensing', console: 'https://commons.wikimedia.org' }, planType: 'FREE', overage: 'HARD_STOP', commercialUse: 'ALLOWED', notes: 'Anahtar gerekmez. Her dosyanın lisansı ayrıdır; atıf metni dosyayla birlikte saklanır.',
    models: [m('search.stock', 'commons-search', 'Fotoğraf arama', 'REQUEST', 'FREE')], quotas: [minute('Dakikalık istek (yerel sınır)', 30)],
  }),
]
/** Anahtar istemeyen servis kasada bu yer tutucuyla durur; hiçbir yere gönderilmez. */
export const KEYLESS = 'anahtar-gerekmez'
export const isKeyless = (id: string) => id === 'wikimedia-commons'
/** Model satmayan, ekran kartı veren hesaplar. Bağlamak iş başlatmaz ve kart kiralamaz; yalnız anahtar ve kalan hak okunur. */
export const COMPUTE_PROVIDERS: ReadonlySet<string> = new Set(['kaggle', 'vast-ai'])

// ── Kayıt, ücret ve gizlilik bilgisi ──────────────────────────────────────
/** Gönderilen veri model eğitiminde kullanılıyor mu? OPT_OUT: varsayılan evet, hesaptan kapatılabilir. */
export type Training = 'NO' | 'YES' | 'OPT_OUT' | 'UNKNOWN'
export const FREE_KINDS = { MONTHLY: 'Yenilenen aylık hak', WEEKLY: 'Yenilenen haftalık hak', DAILY: 'Yenilenen günlük hak', FREE: 'Ücretsiz', CREDIT: 'Tek seferlik kredi', PAID: 'Ücretsiz hak yok' } as const
export type Section = 'ses' | 'gorsel' | 'metin' | 'muzik' | 'video' | 'dokum' | 'arastirma' | 'stok' | 'sunucu'
/** Ekranda bu sırayla görünür. `operations`: bölümde gösterilecek modeller. */
export const SECTIONS: Array<{ id: Section; name: string; operations: Operation[] }> = [
  { id: 'ses', name: 'Seslendirme', operations: ['tts.synthesize'] },
  { id: 'gorsel', name: 'Görsel', operations: ['image-gen.generate', 'image-gen.upscale'] },
  { id: 'metin', name: 'Yazı', operations: ['llm.generate'] },
  { id: 'muzik', name: 'Müzik ve ses efekti', operations: ['music-gen.generate', 'music-gen.sfx'] },
  { id: 'video', name: 'Video', operations: ['video-gen.generate', 'video-gen.avatar', 'video-processing.upscale'] },
  { id: 'dokum', name: 'Konuşmayı yazıya dökme', operations: ['stt.transcribe'] },
  { id: 'arastirma', name: 'Araştırma ve belge', operations: ['search.web', 'search.extract', 'search.factcheck', 'ocr.document'] },
  { id: 'stok', name: 'Hazır arşiv', operations: ['search.stock'] },
  { id: 'sunucu', name: 'Ekran kartı', operations: [] },
]
export type ProviderFact = {
  id: string
  name: string
  sections: Section[]
  uses: string
  signupUrl: string
  keyUrl: string
  pricingUrl: string
  docsUrl: string
  /** Alınacak anahtarın adı */
  key: string
  freeKind: keyof typeof FREE_KINDS
  free: string
  card: 'YES' | 'NO' | 'UNKNOWN'
  license: string
  training: Training
  /** Ücretsiz hak bitince servis ne yapar? */
  after: string
  checkedAt: string
  /** Bağlamadan önce işaretlenecek koşul */
  confirm: string
  /** Bağlanamayan servis: nedeni */
  waiting?: string
  /** Başka ekranın yönettiği servis */
  managedBy?: { name: string; href: string }
  /** Ücretli onay verilirse aynı anahtarın ücretsiz kullanımı da ücretlenir. */
  sharedBilling?: boolean
}
type Draft = Omit<ProviderFact, 'checkedAt' | 'signupUrl' | 'keyUrl' | 'pricingUrl' | 'docsUrl' | 'name'> & Partial<Pick<ProviderFact, 'signupUrl' | 'keyUrl' | 'pricingUrl' | 'docsUrl' | 'name'>>
const PAID_CONFIRM = 'Hesapta otomatik bakiye yükleme kapalı. Bağlamak ücretli kullanımı açmaz; bütçeyi ayrıca onaylayacağım.'
const NO_FREE = 'Ücretsiz hakkı yok.'
const STOPS = 'Bakiye bitince servis isteği reddeder.'
const drafts: Draft[] = [
  { id: 'google-gemini-tts', name: 'Google Gemini', sections: ['ses', 'gorsel', 'metin', 'muzik', 'video'], uses: 'Metin, özet, sınıflandırma, görsel analiz, senaryo; ücretli olarak görsel, video ve müzik', key: 'Gemini API anahtarı', freeKind: 'DAILY', free: 'Metin ve ses modellerinde ücretsiz katman; günlük sınır yalnız AI Studio hesabında yazar. Görsel, Omni video ve Lyria’da ücretsiz katman yok.', card: 'NO', license: 'Doğrulanmadı', training: 'YES', after: 'Faturalama bağlı değilse durur. Projeye faturalama bağlanırsa bütün çağrılar ücretlenir.', confirm: 'Bu anahtarın projesinde faturalama kapalı.', sharedBilling: true },
  { id: 'anthropic', name: 'Anthropic Claude', sections: ['metin', 'arastirma'], uses: 'MERCEK araştırması, kaynak karşılaştırma, uzun metin', signupUrl: 'https://platform.claude.com', keyUrl: 'https://platform.claude.com/settings/keys', pricingUrl: 'https://platform.claude.com/docs/en/about-claude/pricing', docsUrl: 'https://platform.claude.com/docs', key: 'Claude API anahtarı', freeKind: 'PAID', free: 'Opus 5.6: 4/20 $, Sonnet 5.6: 2/10 $, Haiku 5.5: 0,10/0,50 $ (1 milyon giriş/çıkış jetonu).', card: 'YES', license: 'Doğrulanmadı', training: 'NO', after: STOPS, confirm: '', managedBy: { name: 'MERCEK ayarları', href: '/admin/mercek/ayarlar' } },
  { id: 'openai', sections: ['metin', 'gorsel'], uses: 'Metin ve GPT Image görsel', key: 'OpenAI API anahtarı', freeKind: 'PAID', free: NO_FREE, card: 'YES', license: 'Doğrulanmadı', training: 'NO', after: 'Bakiye bitince durur; otomatik yükleme açıksa karttan çeker.', confirm: PAID_CONFIRM },
  { id: 'groq', sections: ['metin', 'dokum'], uses: 'Hızlı metin, Whisper ile yazıya dökme', key: 'Groq API anahtarı', freeKind: 'DAILY', free: 'Model başına günde 100 istek ve 200.000 jeton; günde 2 saat ses.', card: 'NO', license: 'Doğrulanmadı', training: 'UNKNOWN', after: 'Durur; ertesi gün yenilenir.', confirm: 'Hesabım ücretsiz planda; Developer planına geçmedim.' },
  { id: 'deepseek', sections: ['metin', 'arastirma'], uses: 'Metin ve belge okuma', key: 'DeepSeek API anahtarı', freeKind: 'PAID', free: NO_FREE, card: 'UNKNOWN', license: 'Doğrulanmadı', training: 'YES', after: STOPS, confirm: PAID_CONFIRM },
  { id: 'mistral', sections: ['metin', 'arastirma', 'dokum'], uses: 'Metin, belge okuma, Voxtral yazıya dökme', key: 'Mistral API anahtarı', freeKind: 'PAID', free: 'OCR 4.1: 1.000 sayfa 4 $. Ücretsiz deneme planının API sınırı yayımlanmamış.', card: 'UNKNOWN', license: 'Doğrulanmadı', training: 'UNKNOWN', after: 'Bilinmiyor.', confirm: PAID_CONFIRM },
  { id: 'openrouter', sections: ['metin'], uses: 'Yalnız doğrulanmış ücretsiz metin uçları', key: 'OpenRouter anahtarı', freeKind: 'DAILY', free: 'Günde 50, dakikada 20 istek.', card: 'NO', license: 'Doğrulanmadı', training: 'YES', after: 'Durur; ertesi gün yenilenir.', confirm: 'Hesaba bakiye yüklemedim.' },
  { id: 'cloudflare-workers-ai', sections: ['gorsel', 'metin', 'dokum'], uses: 'Metin, FLUX görsel, Whisper; kişisel veri içeren metin için tek ücretsiz seçenek', key: 'Workers AI jetonu ve hesap kimliği', freeKind: 'DAILY', free: 'Her gün 10.000 neuron.', card: 'NO', license: 'Doğrulanmadı', training: 'NO', after: 'Workers Free planında durur; ücretli planda ücret yazar.', confirm: 'Hesabım Workers Free planında; ücretli plana geçmedim.' },
  { id: 'black-forest-labs', sections: ['gorsel', 'video'], uses: 'FLUX görsel ve video', key: 'BFL API anahtarı', freeKind: 'PAID', free: NO_FREE, card: 'YES', license: 'Doğrulanmadı', training: 'UNKNOWN', after: STOPS, confirm: PAID_CONFIRM },
  { id: 'recraft', sections: ['gorsel'], uses: 'İllüstrasyon, afiş ve haber görseli', key: 'Recraft API anahtarı', freeKind: 'PAID', free: 'API’de ücretsiz hak yok. Flash 0,007 $, V4.1 0,035 $ (görsel başına).', card: 'YES', license: 'Ücretli kullanımda ticari serbest; ücretsiz planın görselleri ticari kullanılamaz', training: 'UNKNOWN', after: STOPS, confirm: PAID_CONFIRM },
  { id: 'fal', sections: ['gorsel', 'video'], uses: 'FLUX görsel, Wan 2.7 video', key: 'fal API anahtarı', freeKind: 'PAID', free: NO_FREE, card: 'YES', license: 'Doğrulanmadı', training: 'UNKNOWN', after: STOPS, confirm: PAID_CONFIRM },
  { id: 'replicate', sections: ['gorsel'], uses: 'FLUX görsel', key: 'Replicate jetonu', freeKind: 'PAID', free: NO_FREE, card: 'YES', license: 'Doğrulanmadı', training: 'UNKNOWN', after: 'Karttan aylık tahsil edilir.', confirm: PAID_CONFIRM },
  { id: 'runware', sections: ['gorsel', 'video'], uses: 'Düşük maliyetli görsel ve video', key: 'Runware API anahtarı', freeKind: 'CREDIT', free: 'İş e-postasıyla 2 $ kredi.', card: 'NO', license: 'Doğrulanmadı', training: 'UNKNOWN', after: STOPS, confirm: 'Hesapta ücretsiz kredi var, kart ve otomatik yükleme yok.' },
  { id: 'runway', sections: ['video'], uses: 'Gen-4, Wan 3, Kling, Hailuo, Seedance video', key: 'Runway API anahtarı', freeKind: 'PAID', free: 'Başlamak için en az 10 $ kredi satın alınır.', card: 'YES', license: 'Doğrulanmadı', training: 'UNKNOWN', after: STOPS, confirm: PAID_CONFIRM },
  { id: 'google-vertex', sections: ['video'], uses: 'Veo 3.1 video', key: 'Hizmet hesabı JSON dosyası', freeKind: 'PAID', free: NO_FREE, card: 'YES', license: 'Doğrulanmadı', training: 'NO', after: 'Faturaya yazılır.', confirm: PAID_CONFIRM },
  { id: 'pixverse', sections: ['video'], uses: 'PixVerse V7 ve V6 video', key: 'PixVerse API anahtarı', freeKind: 'CREDIT', free: 'AWS Activate üyelerine 3.000 kredi. V6 720p sessiz 0,04 $/sn.', card: 'UNKNOWN', license: 'Doğrulanmadı', training: 'UNKNOWN', after: STOPS, confirm: 'Hesabımda en az 3.000 ücretsiz kredi var.' },
  { id: 'alibaba-model-studio', sections: ['gorsel', 'video'], uses: 'Wan 3.0 video, Wan ve Qwen görsel', key: 'Model Studio anahtarı ve Workspace ID', freeKind: 'CREDIT', free: 'Singapur bölgesinde bir kez 30 saniye video, 120 görsel; 90 gün.', card: 'UNKNOWN', license: 'Doğrulanmadı', training: 'UNKNOWN', after: '«Free Quota Only» açık değilse ücret yazar.', confirm: 'Konsolda «Free Quota Only» açık ve kalan haklarım listedeki kadar.' },
  { id: 'luma', sections: ['video', 'gorsel'], uses: 'Ray 3.2 video, Uni-1 görsel', key: 'Luma API anahtarı', freeKind: 'PAID', free: 'Fiyat kredi olarak yayımlanıyor; dolar karşılığı plana bağlı.', card: 'YES', license: 'Doğrulanmadı', training: 'UNKNOWN', after: STOPS, confirm: PAID_CONFIRM },
  { id: 'agnes-ai', sections: ['gorsel'], uses: 'Kampanyada ücretsiz görsel', key: 'Agnes API anahtarı', freeKind: 'FREE', free: 'Şu an 0 $; bitiş tarihi yayımlanmamış.', card: 'NO', license: 'Doğrulanmadı', training: 'UNKNOWN', after: 'Bakiye yoksa durur.', confirm: 'Hesaba bakiye ve kart eklemedim, abonelik almadım.' },
  { id: 'deapi', sections: ['video', 'muzik', 'gorsel'], uses: 'Konuşan avatar, müzik, kalite artırma', key: 'deAPI anahtarı', freeKind: 'CREDIT', free: '5 $ kredi, 30 gün.', card: 'YES', license: 'Doğrulanmadı', training: 'UNKNOWN', after: STOPS, confirm: 'Hesabımda 5 $ ücretsiz kredi var; otomatik yükleme kapalı, bakiye satın almadım.' },
  { id: 'google-cloud-tts', sections: ['ses'], uses: 'Türkçe seslendirme (çalışan bağlantı)', key: 'Google Cloud anahtarı', freeKind: 'MONTHLY', free: 'Standard ve WaveNet 4’er milyon, Chirp 3 HD 1 milyon karakter.', card: 'YES', license: 'Doğrulanmadı', training: 'NO', after: 'Faturaya yazılır; bu yüzden yerel kota kilidi şart.', confirm: 'Aylık karakter sınırlarını hesabımda doğruladım.' },
  { id: 'azure-speech', sections: ['ses', 'dokum'], uses: 'Türkçe seslendirme ve 60 saniyeye kadar yazıya dökme', key: 'Azure Speech F0 anahtarı', freeKind: 'MONTHLY', free: '500.000 karakter ve 5 saat gerçek zamanlı döküm; toplu döküm F0’da yok.', card: 'UNKNOWN', license: 'Doğrulanmadı', training: 'NO', after: 'F0 katmanında durur.', confirm: 'Kaynağım F0 (ücretsiz) katmanında.' },
  { id: 'deepgram', sections: ['ses', 'dokum'], uses: 'Seslendirme ve Nova-3 yazıya dökme', key: 'Deepgram anahtarı', freeKind: 'CREDIT', free: '200 $ kredi.', card: 'NO', license: 'Doğrulanmadı', training: 'OPT_OUT', after: 'Kart yoksa durur.', confirm: 'Kredim duruyor, kart ve otomatik yükleme yok.' },
  { id: 'assemblyai', sections: ['dokum'], uses: 'Uzun konuşmaları yazıya dökme', key: 'AssemblyAI anahtarı', freeKind: 'CREDIT', free: '50 $ kredi (yaklaşık 185 saat kayıt).', card: 'NO', license: 'Doğrulanmadı', training: 'OPT_OUT', after: 'Kart yoksa durur.', confirm: 'Hesabımda ücretsiz kredi var, kart eklemedim.' },
  { id: 'elevenlabs', sections: ['ses', 'muzik', 'dokum'], uses: 'Seslendirme; ücretli planda müzik, efekt ve yazıya dökme', key: 'ElevenLabs anahtarı', freeKind: 'MONTHLY', free: 'Ayda 10.000 kredi yalnız kişisel kullanım; ticari yayın hakkı Starter planla başlar.', card: 'NO', license: 'Ücretsiz planda ticari kullanım yok', training: 'UNKNOWN', after: 'Durur.', confirm: 'Ücretsiz planın ticari yayın hakkı vermediğini biliyorum.' },
  { id: 'suno', name: 'Suno', sections: ['muzik'], uses: 'Şarkı ve jingle', signupUrl: 'https://platform.suno.com', keyUrl: 'https://platform.suno.com', pricingUrl: 'https://platform.suno.com', docsUrl: 'https://platform.suno.com', key: 'Suno REST API anahtarı', freeKind: 'PAID', free: 'Fiyat ve kota hesap içinde.', card: 'UNKNOWN', license: 'Hesap açılmadan okunamadı', training: 'UNKNOWN', after: 'Bilinmiyor.', confirm: '', waiting: 'Resmî API belgesi yalnız girişten sonra açılıyor. Hesabınızla girip belge sayfasını paylaşırsanız bağdaştırıcı yazılır; gayriresmî köprü kullanılmaz.' },
  { id: 'tavily', sections: ['arastirma'], uses: 'MERCEK için web araması', key: 'Tavily anahtarı', freeKind: 'MONTHLY', free: 'Ayda 1.000 kredi.', card: 'NO', license: 'Doğrulanmadı', training: 'UNKNOWN', after: 'Durur; ay başında yenilenir.', confirm: '«Pay-as-you-go» kapalı.' },
  { id: 'firecrawl', sections: ['arastirma'], uses: 'Seçilen sayfayı temiz metne çevirme', key: 'Firecrawl anahtarı', freeKind: 'MONTHLY', free: 'Ayda 1.000 kredi.', card: 'NO', license: 'Doğrulanmadı', training: 'UNKNOWN', after: 'Durur; ay başında yenilenir.', confirm: 'Ücretsiz plandayım, otomatik yükleme kapalı.' },
  { id: 'brave-search', sections: ['arastirma'], uses: 'Bağımsız web araması', key: 'Brave Search anahtarı', freeKind: 'MONTHLY', free: 'Ayda 5 $ kredi (1.000 arama).', card: 'YES', license: 'Doğrulanmadı', training: 'UNKNOWN', after: 'Karttan çekilir.', confirm: 'Brave panelinde aylık harcama sınırını 5 $ yaptım.' },
  { id: 'google-factcheck', sections: ['arastirma'], uses: 'İddia sorgusu', key: 'Google Cloud API anahtarı', freeKind: 'FREE', free: 'Ücretsiz.', card: 'UNKNOWN', license: 'Kaynak bağlantısıyla gösterilir', training: 'UNKNOWN', after: 'Ücretli sürümü yok.', confirm: 'Anahtarı yalnız Fact Check Tools API ile sınırladım.' },
  { id: 'pixabay', sections: ['stok'], uses: 'Hazır fotoğraf ve video', key: 'Pixabay anahtarı', freeKind: 'FREE', free: 'Dakikada 100 arama.', card: 'NO', license: 'Pixabay İçerik Lisansı', training: 'UNKNOWN', after: 'Ücretli sürümü yok.', confirm: 'Anahtar bana ait.' },
  { id: 'wikimedia-commons', sections: ['stok'], uses: 'Özgür lisanslı fotoğraf', key: 'Anahtar gerekmez', freeKind: 'FREE', free: 'Ücretsiz.', card: 'NO', license: 'Dosyaya göre değişir; atıf saklanır', training: 'UNKNOWN', after: 'Ücretli sürümü yok.', confirm: 'Her dosyanın lisansına göre atıf vereceğim.' },
  { id: 'pexels', name: 'Pexels', sections: ['stok'], uses: 'Hazır fotoğraf ve video', signupUrl: 'https://www.pexels.com/api/', keyUrl: 'https://www.pexels.com/api/', pricingUrl: 'https://www.pexels.com/api/', docsUrl: 'https://www.pexels.com/api/documentation/', key: 'Pexels anahtarı', freeKind: 'FREE', free: 'Ücretsiz.', card: 'NO', license: 'Pexels Lisansı', training: 'UNKNOWN', after: 'Ücretli sürümü yok.', confirm: '', waiting: 'Pexels yeni anahtar vermeyi geçici olarak durdurdu ve sistemde kayıtlı Pexels anahtarı yok. Yeniden açılınca eklenecek.' },
  { id: 'modal', sections: ['gorsel', 'muzik', 'video', 'sunucu'], uses: 'Kendi modellerimizle görsel, müzik ve video', signupUrl: 'https://modal.com/signup', key: 'Proxy Token (wk- ile ws- parçaları, arada nokta)', freeKind: 'MONTHLY', free: 'Ayda 30 $ ekran kartı kredisi. Hazır «Model APIs» modellerinde geçmez.', card: 'YES', license: 'Modellerin lisansına bağlı', training: 'UNKNOWN', after: 'Modal’da harcama sınırı koymadıysanız karttan çekilir.', confirm: 'Modal’da «Usage and billing» sayfasında harcama sınırını ayarladım; aylık 30 $ kredi bitince durur.' },
  { id: 'kaggle', sections: ['sunucu'], uses: 'Ses klonlama, müzik ve görsel için ücretsiz ekran kartı', key: 'Kaggle API jetonu («Generate New Token»)', freeKind: 'WEEKLY', free: 'Haftalık ekran kartı süresi Kaggle hesabından okunur.', card: 'NO', license: 'Kullanılan modele göre değişir', training: 'UNKNOWN', after: 'Durur; haftalık süre yenilenince sürer.', confirm: 'Jeton kendi Kaggle hesabıma ait.' },
  { id: 'vast-ai', sections: ['sunucu'], uses: 'Uzun ve toplu video için kiralık ekran kartı', key: 'Vast.ai API anahtarı', freeKind: 'PAID', free: NO_FREE, card: 'YES', license: 'Kullanılan modele göre değişir', training: 'UNKNOWN', after: 'Bakiye bitince kart durur; silinmeyen kartın disk ücreti işler.', confirm: 'Bağlamanın kart kiralamadığını, otomatik bakiye yüklemenin kapalı olduğunu biliyorum.' },
]

const PERIOD_KIND: Partial<Record<Period, ProviderFact['freeKind']>> = { DAY: 'DAILY', MONTH: 'MONTHLY', ONE_TIME: 'CREDIT' }
/** Yalnız seslendirme yapan servisin bilgisi, seslendirme kataloğundan türetilir; aynı bilgi iki yere yazılmaz. */
const voiceDraft = (c: CatalogProvider): Draft => {
  const q = c.quotas.find((x) => PERIOD_KIND[x.period])
  return {
    id: c.id, sections: ['ses'], uses: c.description, key: `${c.name} anahtarı`, freeKind: q ? PERIOD_KIND[q.period]! : 'FREE', free: q ? `${q.name}: ${q.limit.toLocaleString('tr-TR')}.` : 'Şu an ücretsiz.', card: 'UNKNOWN',
    license: c.commercialUse === 'NOT_ALLOWED' ? 'Ücretsiz planda ticari kullanım yok' : 'Doğrulanmadı', training: 'UNKNOWN', after: c.overage === 'HARD_STOP' ? 'Durur.' : c.overage === 'BILLED' ? 'Faturaya yazılır.' : 'Bilinmiyor.', confirm: 'Hesabım ücretsiz planda; otomatik yükleme kapalı.',
  }
}
/** Katalogdaki adres ve adla tamamlanmış bilgi. Katalog dışarıdan verilir (döngüsel içe aktarma olmasın). */
export const providerFacts = (provider: (id: string) => CatalogProvider | undefined, voices: CatalogProvider[] = []): ProviderFact[] => [...drafts, ...voices.filter((v) => !drafts.some((d) => d.id === v.id)).map(voiceDraft)].map((d) => {
  const c = provider(d.id)
  const site = c?.links.console ?? c?.links.docs ?? ''
  // Seslendirme modeli de olan servis Seslendirme'de de görünür.
  const sections: Section[] = voices.some((v) => v.id === d.id) && !d.sections.includes('ses') ? [...d.sections, 'ses'] : d.sections
  return { ...d, sections, name: d.name ?? c?.name ?? d.id, signupUrl: d.signupUrl ?? site, keyUrl: d.keyUrl ?? site, pricingUrl: d.pricingUrl ?? c?.links.pricing ?? site, docsUrl: d.docsUrl ?? c?.links.docs ?? site, checkedAt: PROVIDERS_CHECKED_AT }
})
/**
 * Panelde gösterilmeyen servisler (kullanıcı kararı, 30 Ara 2026): ücretsiz hakkı yok, yeni anahtar vermiyor, Türkiye'den kayıt almıyor ya da hesap erişimi reddediliyor.
 * Bağdaştırıcıları durur; geri getirmek için kimliği buradan silmek yeter. Bu listedeki servis, geçerli anahtarı varsa gizlenmez.
 */
export const RETIRED_PROVIDERS: ReadonlySet<string> = new Set([
  'openai', 'deepseek', 'mistral', 'black-forest-labs', 'recraft', 'fal', 'replicate', 'runway', 'google-vertex', 'luma', 'suno', 'pexels', 'alibaba-model-studio', 'zhipu-bigmodel',
])
/**
 * Canlı denemede üretmeyen servisler (30 Ara 2026) ve nedeni. Anahtarları olsa da panelde ve stüdyoda görünmez, yönlendirici seçmez.
 * Hesap, anahtar ve geçmiş silinmez: anahtar kasada durur, kimlik buradan çıkarılınca servis geri gelir.
 */
export const UNUSABLE_PROVIDERS: ReadonlyMap<string, string> = new Map([
  ['runware', 'Servis kredinin bittiğini bildiriyor.'],
  ['deapi', 'Servis kredinin bittiğini bildiriyor.'],
  ['pixverse', 'Hesapta üretim kredisi yok.'],
  ['ditfa', 'Ücretsiz hak bitmiş.'],
  ['fish-audio', 'Anahtar geçerli, üç üretim denemesinin üçü de 30 saniyede yanıtsız kaldı.'],
])
/** Servisi çalışan ama kendisi üretmeyen modeller (`sağlayıcı:model`). */
export const UNUSABLE_MODELS: ReadonlyMap<string, string> = new Map([['agnes-ai:agnes-video-2.5-flash', 'Servis her denemede «geçici kesinti» döndürüyor (40’tan çok deneme).']])
export const usableModel = (providerId: string, modelId: string) => !UNUSABLE_MODELS.has(`${providerId}:${modelId}`)
export const trainingOf = (id: string): Training => drafts.find((d) => d.id === id)?.training ?? 'UNKNOWN'
export const sharesBilling = (id: string) => Boolean(drafts.find((d) => d.id === id)?.sharedBilling)

// ── Video modeli karşılaştırması ──────────────────────────────────────────
/** `null`: resmî belgede bulunamadı; ekranda «bilinmiyor» yazar. */
export type VideoSpec = {
  family: string; provider: string; providerName: string; model: string
  text: boolean | null; image: boolean | null; edit: boolean | null; extend: boolean | null; reference: boolean | null; audio: 'sesli' | 'sessiz' | 'seçmeli' | null
  seconds: string | null; resolution: string | null; ratios: string[] | null; usdPerSecond: number | null; free: string | null; commercial: string | null; watermark: string | null; wait: string | null
  /** Stüdyodan seçilebiliyor mu? */
  linked: boolean
}
const w = (family: string, provider: string, providerName: string, model: string, x: Partial<VideoSpec>): VideoSpec =>
  ({ family, provider, providerName, model, text: null, image: null, edit: null, extend: null, reference: null, audio: null, seconds: null, resolution: null, ratios: null, usdPerSecond: null, free: null, commercial: null, watermark: null, wait: null, linked: true, ...x })
const ALL = ['9:16', '16:9', '1:1']
export const VIDEO_MATRIX: VideoSpec[] = [
  w('Wan', 'alibaba-model-studio', 'Alibaba', 'wan3.0-video', { text: true, image: true, audio: 'seçmeli', resolution: '720p', ratios: ALL, free: 'Bir kez 30 sn', watermark: 'Kapatılabilir' }),
  w('Wan', 'runway', 'Runway', 'wan3', { text: true, image: true, reference: true, audio: 'seçmeli', seconds: '2–30', resolution: '480p–1080p', ratios: ALL, usdPerSecond: 0.1 }),
  w('Wan', 'fal', 'fal.ai', 'fal-ai/wan/v2.7/text-to-video', { text: true, audio: 'sesli', seconds: '2–15', resolution: '720p–1080p', ratios: ALL, usdPerSecond: 0.1 }),
  w('Kling', 'runway', 'Runway', 'kling3.0_standard', { text: true, image: true, audio: 'seçmeli', seconds: '3–15', resolution: '720p', ratios: ALL, usdPerSecond: 0.09 }),
  w('Veo', 'google-vertex', 'Google Cloud', 'veo-3.1-lite-generate-001', { text: true, image: true, audio: 'seçmeli', seconds: '4, 6, 8', resolution: '720p–1080p', ratios: ['9:16', '16:9'], usdPerSecond: 0.05 }),
  w('Veo', 'google-vertex', 'Google Cloud', 'veo-3.1-fast-generate-001', { text: true, image: true, audio: 'seçmeli', seconds: '4, 6, 8', resolution: '720p–1080p', ratios: ['9:16', '16:9'], usdPerSecond: 0.1 }),
  w('Veo', 'runway', 'Runway', 'veo3.1_fast', { text: true, image: true, audio: 'seçmeli', seconds: '4, 6, 8', resolution: '720p–1080p', ratios: ['9:16', '16:9'], usdPerSecond: 0.1, linked: false }),
  w('Seedance', 'runway', 'Runway', 'seedance2_mini', { text: true, image: true, reference: true, audio: 'seçmeli', resolution: '480p–720p', ratios: ALL, usdPerSecond: 0.15 }),
  w('PixVerse', 'pixverse', 'PixVerse', 'v7', { text: true, image: true, resolution: '720p', ratios: ALL, usdPerSecond: 16 / 225, free: 'AWS Activate: 3.000 kredi' }),
  w('PixVerse', 'pixverse', 'PixVerse', 'v6', { text: true, image: true, audio: 'sessiz', resolution: '540p–1080p', ratios: ALL, usdPerSecond: 0.04, free: 'AWS Activate: 3.000 kredi' }),
  w('Hailuo', 'runway', 'Runway', 'hailuo3', { text: true, image: true, reference: true, seconds: '5–15', resolution: '768p–2K', ratios: ALL, usdPerSecond: 0.1 }),
  w('Luma', 'luma', 'Luma', 'ray-3.2', { text: true, image: true, seconds: '5, 10', resolution: '360p–1080p', ratios: ALL }),
  w('Runway', 'runway', 'Runway', 'gen4_turbo', { text: false, image: true, audio: 'sessiz', seconds: '2–10', resolution: '720p', ratios: ALL, usdPerSecond: 0.05 }),
  w('Runway', 'runway', 'Runway', 'gen4.5', { text: true, image: true, seconds: '2–10', resolution: '720p', ratios: ['9:16', '16:9'], usdPerSecond: 0.12 }),
  w('Gemini Omni', 'google-gemini-tts', 'Google Gemini', 'gemini-omni-1.2-flash', { text: true, image: true, audio: 'sesli', seconds: '3–15', resolution: '360p–1080p', ratios: ['9:16', '16:9'], usdPerSecond: 0.07 }),
  w('FLUX', 'black-forest-labs', 'Black Forest Labs', 'flux-3.1-video', { text: true, image: true, edit: true, reference: true, audio: 'sesli', seconds: '5–20', resolution: '720p–4K', ratios: ALL }),
  w('Agnes', 'agnes-ai', 'Agnes AI', 'agnes-video-2.5-flash', { text: true, image: true, seconds: '4–12', resolution: '720p', ratios: ALL, usdPerSecond: 0, free: 'Kampanyada 0 $' }),
  w('LTX', 'deapi', 'deAPI', 'Ltx2_5_22B_Dist_INT8', { text: true, image: true, seconds: '2–10', resolution: '576p', ratios: ALL, usdPerSecond: 0.018, free: '5 $ kredi, 30 gün' }),
  w('Wan', 'modal', 'Modal', 'wan22-5b', { text: true, image: true, audio: 'sessiz', seconds: '2–5', resolution: '480p', ratios: ALL, usdPerSecond: 0.05, free: 'Ayda 30 $ kredi', watermark: 'Yok' }),
  w('P-Video', 'runware', 'Runware', 'prunaai:p-video@0', { text: true, image: true, audio: 'seçmeli', resolution: '720p', ratios: ALL, usdPerSecond: 0.02, free: '2 $ kredi' }),
]
