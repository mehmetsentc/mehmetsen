/**
 * Görsel, video ve stok servislerinin başlangıç kataloğu. Resmî sayfalardan 29–30 Ara 2026'da okundu; sır içermez.
 * Yalnız ücretsiz hakkı olan servisler vardır. Kotalar «doğrulanmadı» olarak eklenir, yönetici bağlarken onaylar.
 * Saf modül: panel ve sunucu birlikte kullanır.
 */
import type { CatalogModel, CatalogProvider } from './catalog'
import type { MediaOperation, Metric } from './types'

export const MEDIA_CHECKED_AT = '2026-12-29'

const m = (operation: MediaOperation, modelId: string, name: string, billingUnit: Metric, freeStatus: CatalogModel['freeStatus'], pool?: string): CatalogModel =>
  ({ modelId, name, operation, billingUnit, unitsPerChar: null, freeStatus, inputLimit: null, languages: ['tr'], pool })
const IMAGE = 'image-gen.generate' as const
const VIDEO = 'video-gen.generate' as const
const STT = 'stt.transcribe' as const
/** deAPI fiyatları iş başına hesaplanır. Bunlar belgedeki örneklerden yukarı yuvarlanmış ayırma payıdır; iş bitince servisin bildirdiği gerçek tutar yazılır. */
const DEAPI_PRICE: Array<[string, Metric, number]> = [
  ['Flux_2_Klein_4B_BF16', 'IMAGE', 0.008], ['Ltx2_5_22B_Dist_INT8', 'VIDEO_SECOND', 0.018], ['Ltx2_5_22B_Dist_INT8@ses', 'VIDEO_SECOND', 0.02],
  ['AceStep_1_5_XL_Turbo_INT8', 'AUDIO_SECOND', 0.00005], ['RealESRGAN_x4', 'IMAGE', 0.008], ['RealESRGAN_Vid_x2', 'VIDEO_SECOND', 0.02],
]

export const MEDIA_CATALOG: CatalogProvider[] = [
  {
    id: 'agnes-ai', name: 'Agnes AI', description: 'Agnes Image 2.5 Flash görsel ve Agnes Video 2.5 Flash 720p video; kampanya süresince ücretsiz.', category: 'video-gen',
    authType: 'BEARER', baseUrl: 'https://apihub.agnes-ai.com', allowedHosts: ['apihub.agnes-ai.com'], adapterId: 'agnes-ai', turkish: 'LIMITED',
    links: { docs: 'https://agnes-ai.com/en/docs/agnes-video-25-flash', pricing: 'https://agnes-ai.com/en/docs/pricing', console: 'https://platform.agnes-ai.com/' },
    planType: 'FREE', commercialUse: 'UNKNOWN', overage: 'HARD_STOP',
    notes: 'Bağdaştırıcı yalnız şu an 0 $ olan modellere izin verir. Ücretsiz dönemin bitiş tarihi yayımlanmamış; hesaba bakiye yüklenmezse kampanya bitince üretim durur. Hız sınırları Agnes’in Haziran 2026 tablosundandır.',
    models: [m(IMAGE, 'agnes-image-2.5-flash', 'Agnes Image 2.5 Flash', 'IMAGE', 'FREE', 'gorsel'), m(IMAGE, 'agnes-image-2.1-flash', 'Agnes Image 2.1 Flash', 'IMAGE', 'FREE', 'gorsel'), m(VIDEO, 'agnes-video-2.5-flash', 'Agnes Video 2.5 Flash', 'VIDEO_SECOND', 'FREE', 'video')],
    voices: [], prices: [],
    quotas: [
      { name: 'Dakikalık görsel isteği', metric: 'REQUEST', period: 'MINUTE', limit: 20, pool: 'gorsel' },
      { name: 'Dakikalık video isteği', metric: 'REQUEST', period: 'MINUTE', limit: 1, pool: 'video' },
      { name: 'Aynı anda video işi', metric: 'REQUEST', period: 'CONCURRENT', limit: 1, pool: 'video' },
    ],
  },
  {
    id: 'zhipu-bigmodel', name: 'Zhipu BigModel', description: 'CogView-3-Flash görsel ve CogVideoX-Flash video; ikisi de ücretsiz model.', category: 'video-gen',
    authType: 'BEARER', baseUrl: 'https://open.bigmodel.cn/api', allowedHosts: ['open.bigmodel.cn'], adapterId: 'zhipu-bigmodel', turkish: 'LIMITED',
    links: { docs: 'https://docs.bigmodel.cn/cn/guide/models/free/cogvideox-flash', pricing: 'https://bigmodel.cn/pricing', console: 'https://bigmodel.cn/usercenter/proj-mgmt/apikeys' },
    planType: 'FREE', commercialUse: 'UNKNOWN', overage: 'HARD_STOP',
    notes: 'Bağdaştırıcı yalnız iki ücretsiz modele izin verir. Günlük adet sınırı yayımlanmıyor; eşzamanlı iş sınırı hesaptaki «rate limits» sayfasında yazar, buradaki 1 değeri güvenli başlangıçtır. Hesapta filigran kaldırma onayı verilmezse çıktıda filigran olur.',
    configFields: [{ key: 'watermark', label: 'Filigran («kapali» ya da boş)', required: false, placeholder: 'kapali' }],
    models: [m(IMAGE, 'cogview-3-flash', 'CogView-3-Flash', 'IMAGE', 'FREE', 'gorsel'), m(VIDEO, 'cogvideox-flash', 'CogVideoX-Flash', 'VIDEO_SECOND', 'FREE', 'video')],
    voices: [], prices: [],
    quotas: [
      { name: 'Aynı anda görsel işi', metric: 'REQUEST', period: 'CONCURRENT', limit: 1, pool: 'gorsel' },
      { name: 'Aynı anda video işi', metric: 'REQUEST', period: 'CONCURRENT', limit: 1, pool: 'video' },
    ],
  },
  {
    // Ses kaydıyla aynı sağlayıcı: aynı anahtar, aynı günlük neuron havuzu. Kurulumda yalnız modelleri birleşir.
    id: 'cloudflare-workers-ai', name: 'Cloudflare Workers AI', description: 'FLUX.2 klein ve FLUX.1 schnell görsel modelleri, Whisper ile konuşmayı yazıya dökme.', category: 'image-gen',
    authType: 'BEARER', baseUrl: 'https://api.cloudflare.com/client/v4', allowedHosts: ['api.cloudflare.com'], adapterId: 'cloudflare-workers-ai', turkish: 'LIMITED',
    links: { docs: 'https://developers.cloudflare.com/workers-ai/', pricing: 'https://developers.cloudflare.com/workers-ai/platform/pricing/', console: 'https://dash.cloudflare.com' },
    planType: 'FREEMIUM', commercialUse: 'UNKNOWN', overage: 'UNKNOWN', notes: '',
    configFields: [{ key: 'accountId', label: 'Hesap kimliği', required: true }],
    models: [m(IMAGE, '@cf/black-forest-labs/flux-2-klein-4b', 'FLUX.2 klein 4B', 'NEURON', 'FREE_QUOTA'), m(IMAGE, '@cf/black-forest-labs/flux-1-schnell', 'FLUX.1 schnell (kare)', 'NEURON', 'FREE_QUOTA'), m(STT, '@cf/openai/whisper-large-v3-turbo', 'Whisper Large v3 Turbo (Cloudflare)', 'NEURON', 'FREE_QUOTA')],
    voices: [], quotas: [{ name: 'Günlük ücretsiz neuron', metric: 'NEURON', period: 'DAY', limit: 10_000 }], prices: [],
  },
  {
    id: 'pixabay', name: 'Pixabay', description: 'Hazır fotoğraf ve video arşivi.', category: 'search',
    authType: 'API_KEY', baseUrl: 'https://pixabay.com/api', allowedHosts: ['pixabay.com'], adapterId: 'pixabay', turkish: 'YES',
    links: { docs: 'https://pixabay.com/api/docs/', pricing: 'https://pixabay.com/api/docs/', terms: 'https://pixabay.com/service/license-summary/', console: 'https://pixabay.com/api/docs/' },
    planType: 'FREE', commercialUse: 'UNKNOWN', overage: 'HARD_STOP',
    notes: 'Arama sonuçları 24 saat saklanır, seçilen dosya kendi depomuza indirilir. Aramada kaynağın Pixabay olduğu gösterilir.',
    models: [m('search.stock', 'pixabay-search', 'Fotoğraf ve video arama', 'REQUEST', 'FREE')],
    voices: [], quotas: [{ name: 'Dakikalık arama', metric: 'REQUEST', period: 'MINUTE', limit: 100 }], prices: [],
  },
  {
    id: 'alibaba-model-studio', name: 'Alibaba Model Studio', description: 'Wan ve Qwen görselleri, Wan 3.0 video (Singapur bölgesi).', category: 'video-gen',
    authType: 'BEARER', baseUrl: 'https://dashscope-intl.aliyuncs.com', allowedHosts: [], adapterId: 'alibaba-model-studio', turkish: 'LIMITED',
    links: { docs: 'https://www.alibabacloud.com/help/en/model-studio/wan3-video-generation-api-reference', pricing: 'https://www.alibabacloud.com/help/en/model-studio/new-free-quota', console: 'https://modelstudio.console.alibabacloud.com/' },
    planType: 'FREE_TRIAL', commercialUse: 'UNKNOWN', overage: 'UNKNOWN',
    notes: 'Her modelin ayrı, tek seferlik ve 90 günlük hakkı vardır. Hak bitince servis ücretli sürer; bu yüzden konsolda «Free Quota Only» açılmadan bağlanmaz.',
    configFields: [{ key: 'workspaceId', label: 'Workspace ID', required: true }],
    models: [
      m(IMAGE, 'wan2.7-image', 'Wan 2.7 görsel', 'IMAGE', 'CREDIT', 'wan27'), m(IMAGE, 'wan2.7-image-pro', 'Wan 2.7 görsel Pro', 'IMAGE', 'CREDIT', 'wan27pro'),
      m(IMAGE, 'qwen-image-2.1-turbo', 'Qwen görsel 2.1 Turbo', 'IMAGE', 'CREDIT', 'qwenturbo'), m(IMAGE, 'qwen-image-2.1-pro', 'Qwen görsel 2.1 Pro', 'IMAGE', 'CREDIT', 'qwenpro'),
      m(VIDEO, 'wan3.0-video', 'Wan 3.0 video', 'VIDEO_SECOND', 'CREDIT', 'wan3'),
    ],
    voices: [], prices: [],
    quotas: [
      { name: 'Wan 2.7 görsel hakkı', metric: 'IMAGE', period: 'ONE_TIME', limit: 50, pool: 'wan27', validDays: 90 }, { name: 'Wan 2.7 Pro hakkı', metric: 'IMAGE', period: 'ONE_TIME', limit: 50, pool: 'wan27pro', validDays: 90 },
      { name: 'Qwen 2.1 Turbo hakkı', metric: 'IMAGE', period: 'ONE_TIME', limit: 10, pool: 'qwenturbo', validDays: 90 }, { name: 'Qwen 2.1 Pro hakkı', metric: 'IMAGE', period: 'ONE_TIME', limit: 10, pool: 'qwenpro', validDays: 90 },
      { name: 'Wan 3.0 video saniyesi', metric: 'VIDEO_SECOND', period: 'ONE_TIME', limit: 30, pool: 'wan3', validDays: 90 },
    ],
  },
  {
    id: 'pixverse', name: 'PixVerse', description: 'PixVerse V7 video; ön ödemeli kredi.', category: 'video-gen',
    authType: 'CUSTOM_HEADER', authHeader: 'API-KEY', baseUrl: 'https://app-api.pixverse.ai', allowedHosts: ['app-api.pixverse.ai'], adapterId: 'pixverse', turkish: 'LIMITED',
    links: { docs: 'https://docs.platform.pixverse.ai/', pricing: 'https://docs.platform.pixverse.ai/', console: 'https://platform.pixverse.ai/' },
    planType: 'PROMOTIONAL_CREDIT', commercialUse: 'UNKNOWN', overage: 'HARD_STOP', notes: 'V7 720p saniyede 16 kredi. 3.000 kredilik başlangıç hakkı AWS Activate üyelerine verilir; kredi yoksa üretim yapılamaz.',
    models: [m(VIDEO, 'v7', 'PixVerse V7', 'CREDIT', 'CREDIT')],
    voices: [], prices: [],
    quotas: [{ name: 'Başlangıç kredisi', metric: 'CREDIT', period: 'ONE_TIME', limit: 3000 }, { name: 'Aynı anda video işi', metric: 'REQUEST', period: 'CONCURRENT', limit: 1 }],
  },
  {
    id: 'runware', name: 'Runware', description: 'FLUX.2 klein görsel ve P-Video; ön ödemeli kredi.', category: 'image-gen',
    authType: 'BEARER', baseUrl: 'https://api.runware.ai/v1', allowedHosts: ['api.runware.ai'], adapterId: 'runware', turkish: 'LIMITED',
    links: { docs: 'https://runware.ai/docs', pricing: 'https://runware.ai/pricing', console: 'https://my.runware.ai/' },
    planType: 'PROMOTIONAL_CREDIT', commercialUse: 'UNKNOWN', overage: 'HARD_STOP', notes: 'İş e-postasıyla kayıtta 2 $ kredi. Startup programı kabul ederse sınır «Kullanım ve Kotalar» bölümünden yükseltilir. Hesaba kart ve otomatik yükleme eklenmemelidir.',
    models: [m(IMAGE, 'runware:400@4', 'FLUX.2 klein 4B (Runware)', 'IMAGE', 'CREDIT'), m(VIDEO, 'prunaai:p-video@0', 'P-Video', 'VIDEO_SECOND', 'CREDIT')],
    voices: [], quotas: [{ name: 'Başlangıç kredisi', metric: 'USD', period: 'ONE_TIME', limit: 2 }],
    prices: [{ modelId: 'runware:400@4', unit: 'IMAGE', unitPrice: 0.0011, currency: 'USD' }, { modelId: 'prunaai:p-video@0', unit: 'VIDEO_SECOND', unitPrice: 0.02, currency: 'USD' }],
  },
  {
    id: 'deapi', name: 'deAPI', description: 'Tek anahtarla konuşan avatar, müzik, video, görsel ve kalite artırma.', category: 'video-gen',
    authType: 'BEARER', baseUrl: 'https://api.deapi.ai', allowedHosts: ['api.deapi.ai'], adapterId: 'deapi', turkish: 'LIMITED',
    links: { docs: 'https://docs.deapi.ai/', pricing: 'https://docs.deapi.ai/pricing', console: 'https://app.deapi.ai/settings/api-keys' },
    planType: 'PROMOTIONAL_CREDIT', commercialUse: 'UNKNOWN', overage: 'HARD_STOP',
    notes: '5 $ başlangıç kredisi kart doğrulaması ister ve 30 gün geçerlidir. Bakiye bitince servis isteği reddeder; otomatik yükleme açılmamalıdır. Ayrılan tutar tahminidir, iş bitince servisin bildirdiği gerçek tutar yazılır.',
    models: [
      m(IMAGE, 'Flux_2_Klein_4B_BF16', 'FLUX.2 klein 4B (deAPI)', 'IMAGE', 'CREDIT', 'gorsel'), m(VIDEO, 'Ltx2_5_22B_Dist_INT8', 'LTX-2.5 video', 'VIDEO_SECOND', 'CREDIT', 'video'),
      m('video-gen.avatar', 'Ltx2_5_22B_Dist_INT8@ses', 'LTX-2.5 konuşan avatar', 'VIDEO_SECOND', 'CREDIT', 'avatar'), m('music-gen.generate', 'AceStep_1_5_XL_Turbo_INT8', 'ACE-Step 1.5 XL Turbo', 'AUDIO_SECOND', 'CREDIT', 'muzik'),
      m('image-gen.upscale', 'RealESRGAN_x4', 'RealESRGAN görsel 4×', 'IMAGE', 'CREDIT', 'gorsel-buyutme'), m('video-processing.upscale', 'RealESRGAN_Vid_x2', 'RealESRGAN video 2×', 'VIDEO_SECOND', 'CREDIT', 'video-buyutme'),
    ],
    voices: [], prices: DEAPI_PRICE.map(([modelId, unit, unitPrice]) => ({ modelId, unit, unitPrice, currency: 'USD' })),
    quotas: [
      { name: 'Başlangıç kredisi', metric: 'USD', period: 'ONE_TIME', limit: 5, validDays: 30 },
      ...([['gorsel', 'görsel', 3, 100], ['video', 'video', 1, 15], ['avatar', 'avatar', 1, 15], ['muzik', 'müzik', 3, 50], ['gorsel-buyutme', 'görsel büyütme', 5, 100], ['video-buyutme', 'video büyütme', 5, 100]] as const).flatMap(([pool, label, minute, day]) => [
        { name: `Dakikalık ${label}`, metric: 'REQUEST' as const, period: 'MINUTE' as const, limit: minute, pool }, { name: `Günlük ${label}`, metric: 'REQUEST' as const, period: 'DAY' as const, limit: day, pool },
      ]),
    ],
  },
  {
    id: 'groq', name: 'Groq', description: 'Whisper Large v3 ile konuşmayı yazıya dökme (video çevirisi ve altyazı).', category: 'stt',
    authType: 'BEARER', baseUrl: 'https://api.groq.com', allowedHosts: ['api.groq.com'], adapterId: 'groq', turkish: 'YES',
    links: { docs: 'https://console.groq.com/docs/speech-to-text', pricing: 'https://console.groq.com/docs/rate-limits', console: 'https://console.groq.com/keys' },
    planType: 'FREEMIUM', commercialUse: 'UNKNOWN', overage: 'HARD_STOP', notes: 'Kartsız ücretsiz plan. Her istek en az 10 saniye sayılır, dosya en çok 25 MB olabilir.',
    models: [m(STT, 'whisper-large-v3-turbo', 'Whisper Large v3 Turbo', 'AUDIO_SECOND', 'FREE_QUOTA', 'turbo'), m(STT, 'whisper-large-v3', 'Whisper Large v3', 'AUDIO_SECOND', 'FREE_QUOTA', 'large')],
    voices: [], prices: [],
    quotas: (['turbo', 'large'] as const).flatMap((pool) => [
      { name: `Dakikalık istek (${pool})`, metric: 'REQUEST' as const, period: 'MINUTE' as const, limit: 10, pool }, { name: `Günlük istek (${pool})`, metric: 'REQUEST' as const, period: 'DAY' as const, limit: 100, pool },
      { name: `Saatlik ses saniyesi (${pool})`, metric: 'AUDIO_SECOND' as const, period: 'HOUR' as const, limit: 1800, pool }, { name: `Günlük ses saniyesi (${pool})`, metric: 'AUDIO_SECOND' as const, period: 'DAY' as const, limit: 7200, pool },
    ]),
  },
]

/** Anahtarı nereden alınır, panelde ne onaylanır. Panel kartları ve belge aynı metni kullanır. */
export type MediaGuide = {
  id: string
  use: Array<'görsel' | 'video' | 'avatar' | 'müzik' | 'kalite' | 'yazıya dökme' | 'stok'>
  gives: string
  signupUrl: string
  keyUrl: string
  steps: string[]
  /** Bağlamadan önce kullanıcının doğrulaması gereken koşul; işaretlenmeden hesap açılmaz. */
  confirm: string
  note?: string
}
export const MEDIA_GUIDE: MediaGuide[] = [
  {
    id: 'modal', use: ['görsel', 'video', 'müzik'], gives: 'Her ay 30 $ ekran kartı kredisi. Görsel, 5 saniyelik video ve 5 dakikaya kadar müzik kendi modellerimizle üretilir.',
    signupUrl: 'https://modal.com/signup', keyUrl: 'https://modal.com/settings/proxy-auth-tokens',
    steps: [
      'Üretim uygulaması Modal hesabınıza yüklenmiş olmalı (bir kez yapılır).',
      'Modal’da «Usage and billing» sayfasında «Set spend limit» ile sınır koyun; kredi bitince karttan çekilmesin.',
      '«Proxy Auth Tokens» sayfasında «+ New Token» ile anahtar oluşturun; «Environments» bölümünde «main» seçili olsun, yoksa anahtar geçersiz sayılır. «Model APIs» sayfasındaki örnekler bu iş için kullanılmaz.',
      'Token ID ile Token Secret’i arada nokta olacak biçimde tek satır girin: wk-….ws-…',
    ],
    confirm: 'Modal’da harcama sınırını ayarladım; aylık 30 $ kredi bitince durur.', note: 'Kart yalnız iş gelince açılır ve iş bitince kapanır. İlk iş, model karta yüklenirken birkaç dakika sürebilir.',
  },
  {
    id: 'deapi', use: ['avatar', 'müzik', 'kalite', 'video', 'görsel'], gives: 'Bir kez 5 $ kredi, 30 gün geçerli; yaklaşık 50–80 beş saniyelik video. Günde en çok 15 video ve 15 avatar klibi.',
    signupUrl: 'https://app.deapi.ai/', keyUrl: 'https://app.deapi.ai/settings/api-keys',
    steps: ['Açılan sayfada yeni hesap oluşturun; 5 $ kredinin açılması için kart doğrulaması istenir (sanal ve ön ödemeli kart kabul edilmiyor).', 'Otomatik bakiye yüklemeyi açmayın, bakiye satın almayın.', 'Panelde «API Keys» bölümünden normal (admin olmayan) anahtar oluşturup kopyalayın.'],
    confirm: 'Hesabımda 5 $ ücretsiz kredi var; otomatik yükleme kapalı, bakiye satın almadım.', note: 'Konuşan avatar, müzik ve kalite artırmanın bulduğum tek ücretsiz kapısı budur. 30 gün sonra kalan kredi silinir.',
  },
  {
    id: 'groq', use: ['yazıya dökme'], gives: 'Her gün 2 saat konuşma; kart istemez.',
    signupUrl: 'https://console.groq.com/login', keyUrl: 'https://console.groq.com/keys',
    steps: ['Google hesabınızla ya da e-postayla girin.', '«API Keys» → «Create API Key» ile anahtar oluşturup kopyalayın.'], confirm: 'Hesabım ücretsiz planda; Developer planına geçmedim.', note: 'Video çevirisinde konuşmayı yazıya döker.',
  },
  {
    id: 'agnes-ai', use: ['görsel'], gives: 'Görsel şu an 0 $; dakikada 20 görsel. Bitiş tarihi yayımlanmamış.',
    signupUrl: 'https://platform.agnes-ai.com/', keyUrl: 'https://platform.agnes-ai.com/',
    steps: ['Google hesabınızla ya da e-postayla kaydolun.', 'Konsolda «API Key» bölümünden yeni anahtar oluşturun; anahtar bir kez gösterilir, hemen kopyalayın.', 'Token Plan ya da bakiye satın almayın.'],
    confirm: 'Hesaba bakiye ve kart eklemedim, abonelik almadım.',
  },
  {
    id: 'zhipu-bigmodel', use: ['görsel', 'video'], gives: 'Ücretsiz görsel ve 5 saniyelik video; günlük adet sınırı yayımlanmamış.',
    signupUrl: 'https://open.bigmodel.cn/login', keyUrl: 'https://bigmodel.cn/usercenter/proj-mgmt/apikeys',
    steps: ['Telefon ülkesini +90 seçip numaranızla kaydolun.', 'API keys sayfasında yeni anahtar oluşturup kopyalayın.', 'Filigransız çıktı için: Kişisel merkez → Güvenlik yönetimi → filigran kaldırma onayı. Onay verdiyseniz aşağıdaki filigran alanına «kapali» yazın.'],
    confirm: 'Yalnız ücretsiz iki model kullanılacak; hesaba bakiye yüklemedim.', note: 'Sayfalar Çince; tarayıcının çevirisini açın.',
  },
  {
    id: 'cloudflare-workers-ai', use: ['görsel', 'yazıya dökme'], gives: 'Her gün 10.000 neuron; yaklaşık 95 görsel ya da 3,5 saat konuşma.',
    signupUrl: 'https://dash.cloudflare.com/sign-up', keyUrl: 'https://dash.cloudflare.com/profile/api-tokens',
    steps: ['Var olan Cloudflare hesabınıza girin.', 'API Tokens → Create Token → «Workers AI» şablonunu seçip jetonu kopyalayın.', 'Hesap kimliğini (32 karakter) Workers AI → REST API sayfasından alın.'],
    confirm: 'Hesabım Workers Free planında; ücretli plana geçmedim.', note: 'Günlük hak, sitedeki ücretsiz çizim aracıyla ortaktır.',
  },
  {
    id: 'pixabay', use: ['stok'], gives: 'Hazır fotoğraf ve video; dakikada 100 arama.',
    signupUrl: 'https://pixabay.com/accounts/register/', keyUrl: 'https://pixabay.com/api/docs/',
    steps: ['Ücretsiz üye olup giriş yapın.', 'API belgesi sayfasını açın; anahtar «Parameters» bölümünde «key» satırında yazar.'], confirm: 'Anahtar bana ait.',
  },
  {
    id: 'alibaba-model-studio', use: ['görsel', 'video'], gives: 'Bir kez: 120 görsel ve 30 saniye video; 90 gün geçerli.',
    signupUrl: 'https://account.alibabacloud.com/register/intl_register.htm', keyUrl: 'https://modelstudio.console.alibabacloud.com/',
    steps: ['Kaydolup Model Studio’yu Singapur bölgesinde etkinleştirin.', 'Önce modellerin «Free Quota Only» ayarını açın.', 'API Key sayfasından anahtarı, Workspace sayfasından Workspace ID’yi alın.'],
    confirm: 'Konsolda «Free Quota Only» açık ve kalan haklarım listedeki kadar.', note: '«Free Quota Only» kapalı kalırsa hak bitince Alibaba ücret yazar.',
  },
  {
    id: 'pixverse', use: ['video'], gives: 'AWS Activate üyelerine 3.000 kredi; yaklaşık 187 saniye video.',
    signupUrl: 'https://platform.pixverse.ai/', keyUrl: 'https://platform.pixverse.ai/',
    steps: ['Önce AWS Activate üyeliğini alıp PixVerse teklifine başvurun.', 'Krediler hesaba geçince API anahtarını oluşturun.'], confirm: 'Hesabımda en az 3.000 ücretsiz kredi var.', note: 'Kredi gelmeden bağlamanın yararı yok.',
  },
  {
    id: 'runware', use: ['görsel', 'video'], gives: 'İş e-postasıyla 2 $ kredi; yaklaşık 1.800 görsel ya da 100 saniye video.',
    signupUrl: 'https://my.runware.ai/signup', keyUrl: 'https://my.runware.ai/keys',
    steps: ['nahaber.com uzantılı e-postayla kaydolun.', 'API Keys sayfasında anahtar oluşturun.', 'İsterseniz Startup programına başvurun.'], confirm: 'Hesapta ücretsiz kredi var, kart ve otomatik yükleme yok.',
  },
]

/** Kampanya Radarı: sayfadaki söz kaybolursa ya da geri gelirse uyarı çıkar. Kayıt ve başvuru her zaman kullanıcınındır. */
export type RadarWatch = { id: string; name: string; offer: string; url: string; phrase: string; providerId?: string; applyUrl: string }
export const RADAR_WATCHES: RadarWatch[] = [
  { id: 'deapi', name: 'deAPI', offer: '5 $ başlangıç kredisi', url: 'https://docs.deapi.ai/limits-and-quotas.md', phrase: '$5 bonus', providerId: 'deapi', applyUrl: 'https://app.deapi.ai/' },
  { id: 'groq', name: 'Groq Whisper', offer: 'Günde 2 saat konuşma', url: 'https://console.groq.com/docs/rate-limits', phrase: 'whisper-large-v3-turbo', providerId: 'groq', applyUrl: 'https://console.groq.com/keys' },
  { id: 'agnes-image', name: 'Agnes Image Flash', offer: 'Görsel modelleri 0 $', url: 'https://agnes-ai.com/en/docs/pricing.md', phrase: 'All output-resolution tiers and input reference images are currently free', providerId: 'agnes-ai', applyUrl: 'https://platform.agnes-ai.com/' },
  { id: 'agnes-video', name: 'Agnes Video 2.5 Flash', offer: 'Video modeli 0 $', url: 'https://agnes-ai.com/en/docs/agnes-video-25-flash.md', phrase: 'currently free for a limited time', providerId: 'agnes-ai', applyUrl: 'https://platform.agnes-ai.com/' },
  { id: 'cloudflare', name: 'Cloudflare Workers AI', offer: 'Günde 10.000 neuron', url: 'https://developers.cloudflare.com/workers-ai/platform/pricing/index.md', phrase: '10,000 Neurons per day at no charge', providerId: 'cloudflare-workers-ai', applyUrl: 'https://dash.cloudflare.com' },
  { id: 'runware', name: 'Runware', offer: 'İş e-postasıyla 2 $ kredi', url: 'https://runware.ai/pricing', phrase: '$2 in free credits', providerId: 'runware', applyUrl: 'https://my.runware.ai/signup' },
  { id: 'runware-startup', name: 'Runware Startup', offer: 'Başvuruyla ücretsiz kredi', url: 'https://runware.ai/startup-program', phrase: 'Startup Program for free credits', applyUrl: 'https://runware.ai/startup-program' },
  { id: 'aws-activate', name: 'AWS Activate', offer: 'Girişim kredisi (PixVerse teklifinin kapısı)', url: 'https://aws.amazon.com/startups/credits/', phrase: 'AWS Activate Credits', applyUrl: 'https://aws.amazon.com/startups/credits/' },
]
