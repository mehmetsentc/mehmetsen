/** MERCEK sabitleri ve saf kuralları. Tarayıcı ve sunucu aynı dosyayı okur; sır ya da ağ çağrısı içermez. */

// ── Araştırma ────────────────────────────────────────────────────────────────
export const DEPTHS = ['HIZLI', 'STANDART', 'DERIN', 'KAPSAMLI'] as const
export type Depth = (typeof DEPTHS)[number]
export type DepthLimits = { maxSources: number; searchRounds: number; maxSearches: number; maxMinutes: number; maxOutputTokens: number; maxCostUsd: number; verifyPass: boolean }
export const DEPTH_LABEL: Record<Depth, string> = { HIZLI: 'Hızlı değerlendirme', STANDART: 'Standart', DERIN: 'Derin araştırma', KAPSAMLI: 'Kapsamlı dosya' }
export const DEFAULT_DEPTHS: Record<Depth, DepthLimits> = {
  HIZLI: { maxSources: 6, searchRounds: 1, maxSearches: 3, maxMinutes: 10, maxOutputTokens: 8_000, maxCostUsd: 1.5, verifyPass: false },
  STANDART: { maxSources: 12, searchRounds: 2, maxSearches: 4, maxMinutes: 20, maxOutputTokens: 12_000, maxCostUsd: 4, verifyPass: false },
  DERIN: { maxSources: 24, searchRounds: 3, maxSearches: 5, maxMinutes: 40, maxOutputTokens: 20_000, maxCostUsd: 8, verifyPass: true },
  KAPSAMLI: { maxSources: 40, searchRounds: 5, maxSearches: 6, maxMinutes: 75, maxOutputTokens: 28_000, maxCostUsd: 15, verifyPass: true },
}
/** Yöneticinin girebileceği tavanlar: sınırsız döngü ayarla da kurulamaz. */
export const DEPTH_CEILING: Omit<DepthLimits, 'verifyPass'> = { maxSources: 60, searchRounds: 8, maxSearches: 10, maxMinutes: 180, maxOutputTokens: 60_000, maxCostUsd: 50 }

export const START_KINDS = ['TOPIC', 'QUESTION', 'NEWS_URL', 'NEWS_LIST', 'ARCHIVE', 'PERSON', 'ORGANIZATION', 'DOCUMENT', 'IMAGE', 'TRANSCRIPT', 'DATE_RANGE', 'REGION'] as const
export type StartKind = (typeof START_KINDS)[number]
/** "Kendi araştırmam": malzemeyi editör getirir; Claude plan, arama ve analiz yapmaz, yalnız yazar. Araştırma başlangıç listesinde görünmez. */
export const OWN_KIND = 'OWN'
/** Editörün yapıştırdığı araştırma metninin kaynak kaydındaki işareti: yayında kaynak adı olarak yazılmaz. */
export const OWN_NOTE = 'editor-notu'
export const OWN_NOTE_MAX = 60_000
export const START_LABEL: Record<StartKind, string> = {
  TOPIC: 'Konu', QUESTION: 'Soru', NEWS_URL: 'Haber bağlantısı', NEWS_LIST: 'Birden fazla haber', ARCHIVE: 'NaHaber arşivi', PERSON: 'Kişi', ORGANIZATION: 'Kurum veya şirket',
  DOCUMENT: 'PDF veya resmî belge', IMAGE: 'Fotoğraf / ekran görüntüsü', TRANSCRIPT: 'Video / ses dökümü', DATE_RANGE: 'Tarih aralığı', REGION: 'İl / ilçe / bölge',
}

export const RESEARCH_STATES = ['DRAFT', 'RESEARCHING', 'RESEARCH_COMPLETE', 'PAUSED', 'NEEDS_SOURCES', 'FAILED', 'ARCHIVED'] as const
export type ResearchState = (typeof RESEARCH_STATES)[number]
export const CONTENT_STATES = ['DRAFT', 'FACT_CHECK', 'EDITORIAL_REVIEW', 'APPROVED', 'PUBLISHED', 'NEEDS_SOURCES', 'NEEDS_RESPONSE', 'REJECTED', 'ARCHIVED'] as const
export type ContentState = (typeof CONTENT_STATES)[number]
export const STATE_LABEL: Record<ResearchState | ContentState, string> = {
  DRAFT: 'Taslak', RESEARCHING: 'Araştırılıyor', RESEARCH_COMPLETE: 'Araştırma tamam', FACT_CHECK: 'Doğrulamada', EDITORIAL_REVIEW: 'Editör incelemesinde', APPROVED: 'Onaylandı', PUBLISHED: 'Yayımlandı',
  PAUSED: 'Duraklatıldı', NEEDS_SOURCES: 'Kaynak gerekiyor', NEEDS_RESPONSE: 'Cevap hakkı bekliyor', REJECTED: 'Reddedildi', FAILED: 'Hata', ARCHIVED: 'Arşivde',
}
/** İçerikte editörün elle yapabileceği geçişler. APPROVED ve PUBLISHED burada yoktur: kendi denetimli yollarından geçer. */
export const CONTENT_MOVES: Record<ContentState, ContentState[]> = {
  DRAFT: ['FACT_CHECK', 'REJECTED', 'ARCHIVED'],
  FACT_CHECK: ['EDITORIAL_REVIEW', 'NEEDS_SOURCES', 'NEEDS_RESPONSE', 'DRAFT', 'REJECTED'],
  EDITORIAL_REVIEW: ['FACT_CHECK', 'NEEDS_SOURCES', 'NEEDS_RESPONSE', 'DRAFT', 'REJECTED'],
  NEEDS_SOURCES: ['FACT_CHECK', 'DRAFT', 'REJECTED', 'ARCHIVED'],
  NEEDS_RESPONSE: ['FACT_CHECK', 'DRAFT', 'REJECTED', 'ARCHIVED'],
  APPROVED: ['EDITORIAL_REVIEW', 'ARCHIVED'],
  REJECTED: ['DRAFT', 'ARCHIVED'],
  PUBLISHED: ['ARCHIVED'],
  ARCHIVED: ['DRAFT'],
}

// ── Profiller ────────────────────────────────────────────────────────────────
export const PROFILE_IDS = ['arastirmaci', 'siyasi-analist', 'kamu-harcamalari', 'hukuk', 'ekonomi', 'yerel-yonetim', 'medya', 'yorumcu', 'dogrulama'] as const
export type ProfileId = (typeof PROFILE_IDS)[number]
export type Profile = { name: string; focus: string; tone: string }
export const DEFAULT_PROFILES: Record<ProfileId, Profile> = {
  arastirmaci: { name: 'Araştırmacı gazeteci', focus: 'Olayın görünmeyen tarafını belge ve tanık açıklamalarıyla ortaya çıkarmak; eksik parçayı ve sorulmamış soruyu bulmak.', tone: 'Sorgulayıcı, cesur, somut. Her iddianın arkasında belge arar.' },
  'siyasi-analist': { name: 'Siyasi analist', focus: 'Aktörlerin geçmiş açıklamaları, tutum değişiklikleri, karar süreçleri ve sonuçları.', tone: 'Mesafeli, karşılaştırmalı. Hiçbir partiye yakın durmaz.' },
  'kamu-harcamalari': { name: 'Kamu harcamaları araştırmacısı', focus: 'İhale, bütçe, sözleşme, denetim raporu, maliyet artışı ve paranın izlediği yol.', tone: 'Rakam odaklı, sade; büyük sayıları anlaşılır karşılaştırmalarla açıklar.' },
  hukuk: { name: 'Hukuk araştırmacısı', focus: 'Mevzuat, yargı süreci, karar metinleri, usul; soruşturma ile hüküm arasındaki fark.', tone: 'Titiz. Masumiyet karinesini korur, hukuki terimi açıklar.' },
  ekonomi: { name: 'Ekonomi araştırmacısı', focus: 'Resmî veri, şirket bildirimi, fiyat ve gelir etkisi, uzun dönem karşılaştırma.', tone: 'Veriyi yorumdan ayırır; serinin başlangıcını ve yöntemini belirtir.' },
  'yerel-yonetim': { name: 'Yerel yönetim araştırmacısı', focus: 'Belediye meclis kararları, imar, ruhsat, yerel ihale, hizmet aksaklığı ve sakinlere etkisi.', tone: 'Yakın, somut, mahalle ölçeğinde.' },
  medya: { name: 'Medya araştırmacısı', focus: 'Haberin kaynağı, dolaşıma girişi, değişen başlıklar, sahiplik ve dezenformasyon izleri.', tone: 'Kaynak zincirini adım adım gösterir.' },
  yorumcu: { name: 'Eleştirel yorumcu', focus: 'Doğrulanmış olguların anlamı, sorumluluk, kamu yararı ve cevapsız sorular.', tone: 'Eleştirel, gerektiğinde ince ironili; kişiye değil karara ve sonuca yönelir.' },
  dogrulama: { name: 'Doğrulama editörü', focus: 'İddiayı çürütmeye çalışmak, çelişki, bağlam kaybı, eksik karşı görüş ve zayıf kaynak.', tone: 'Şüpheci, kısa, kesin.' },
}

// ── İçerik türleri ───────────────────────────────────────────────────────────
export type ContentLabel = 'ARASTIRMA' | 'ANALIZ' | 'YORUM'
export const LABEL_TEXT: Record<ContentLabel, string> = { ARASTIRMA: 'Araştırma', ANALIZ: 'Analiz', YORUM: 'Yorum' }
export type ContentGroup = 'YAZI' | 'YORUM' | 'VIDEO'
export type ContentType = { label: ContentLabel; group: ContentGroup; name: string; brief: string }
export const CONTENT_TYPES = {
  ARASTIRMA_HABERI: { label: 'ARASTIRMA', group: 'YAZI', name: 'Araştırma haberi', brief: '700-1200 sözcük. En önemli yeni bulguyla açılır; belge ve kaynakları metnin içinde anar; yorum içermez; karşı görüşe yer verir.' },
  DERIN_ANALIZ: { label: 'ANALIZ', group: 'YAZI', name: 'Derinlemesine analiz', brief: '1000-1600 sözcük. Neden ve sonuç ilişkisini, geçmişi ve olası sonuçları olgu/değerlendirme ayrımıyla kurar.' },
  ELESTIREL_YORUM: { label: 'YORUM', group: 'YORUM', name: 'Eleştirel yorum', brief: '600-900 sözcük. Tezini ilk paragrafta söyler, doğrulanmış olgularla savunur, en güçlü karşı görüşü dürüstçe aktarıp yanıtlar.' },
  KOSE_YAZISI: { label: 'YORUM', group: 'YORUM', name: 'Köşe yazısı', brief: '500-800 sözcük. Kişisel sesi olan, akıcı, tek ana fikirli yazı.' },
  GUNDEM: { label: 'YORUM', group: 'YORUM', name: 'Gündem değerlendirmesi', brief: '400-600 sözcük. Günün gelişmesini bağlama oturtur: ne oldu, neden önemli, ne izlenmeli.' },
  BELGE_INCELEMESI: { label: 'ARASTIRMA', group: 'YAZI', name: 'Belge incelemesi', brief: '600-1000 sözcük. Belgenin ne dediğini, neyi söylemediğini ve kritik maddeleri sayfa/madde göstererek anlatır.' },
  KAMU_HARCAMALARI: { label: 'ARASTIRMA', group: 'YAZI', name: 'Kamu harcamaları dosyası', brief: '800-1400 sözcük. Tutar, yüklenici, süreç ve denetim bulgularını sırayla verir; her rakamın kaynağını anar.' },
  UNUTULAN_OLAY: { label: 'ARASTIRMA', group: 'YAZI', name: 'Unutulan olaylar', brief: '700-1100 sözcük. O gün ne oldu, sonra ne oldu, bugün hangi soru hâlâ açık.' },
  KARSILASTIRMALI: { label: 'ANALIZ', group: 'YAZI', name: 'Karşılaştırmalı analiz', brief: '800-1300 sözcük. Aynı ölçütlerle karşılaştırır; ölçütleri baştan açıklar.' },
  SORUSTURMA_KRONOLOJISI: { label: 'ARASTIRMA', group: 'YAZI', name: 'Soruşturma kronolojisi', brief: 'Tarih sırasıyla kısa bölümler. Her adımda tarih, olay, kaynak. Yargı aşamasını doğru adlandırır.' },
  REELS: { label: 'YORUM', group: 'VIDEO', name: 'Reels anlatımı', brief: 'Konuşma dilinde, izleyiciyle birebir konuşan anlatım.' },
  YOUTUBE: { label: 'ANALIZ', group: 'VIDEO', name: 'YouTube senaryosu', brief: 'Bölümlü anlatım; her bölümün başında izleyicinin merak edeceği soru.' },
  MINI_BELGESEL: { label: 'ARASTIRMA', group: 'VIDEO', name: 'Mini belgesel', brief: 'Sahne sahne belgesel anlatımı; arşiv, belge ve kronoloji ağırlıklı.' },
  PODCAST: { label: 'YORUM', group: 'VIDEO', name: 'Podcast senaryosu', brief: 'Tek anlatıcı, kulağa göre yazılmış; görsele gönderme yapmaz.' },
  SOSYAL_GONDERI: { label: 'YORUM', group: 'YAZI', name: 'Sosyal medya gönderisi', brief: 'En çok 900 karakter. Tek bulgu, tek kaynak, tek soru. Etiket yığmaz.' },
} as const satisfies Record<string, ContentType>
export type ContentTypeId = keyof typeof CONTENT_TYPES
export const CONTENT_TYPE_IDS = Object.keys(CONTENT_TYPES) as ContentTypeId[]
export const contentType = (id: string): ContentType | null => (CONTENT_TYPES as Record<string, ContentType>)[id] ?? null

/** Dosya açılırken seçilen hedef çıktı: plan bilgisidir. */
export const OUTPUTS = ['UZUN_VIDEO_YAZI', 'UZUN_VIDEO', 'KISA_VIDEO', 'YAZI'] as const
export type Output = (typeof OUTPUTS)[number]
export const OUTPUT_LABEL: Record<Output, string> = { UZUN_VIDEO_YAZI: 'Uzun video + yazı', UZUN_VIDEO: 'Uzun video', KISA_VIDEO: 'Kısa video', YAZI: 'Yazı' }

export const DURATIONS = [30, 45, 60, 90, 120, 180, 300, 480, 600, 900, 1200, 1800, 2700, 3600] as const
export const DURATION_MIN = 15
/** Türe göre süre sınırı yoktur. Bu değer Claude'un tek yanıtına çekim listesiyle birlikte sığan en uzun senaryodur. */
export const DURATION_MAX = 3600
/** Bir görüntünün ekranda kalacağı süre (sn). Çok uzun videoda görüntü daha uzun durur; liste de yanıta sığar. */
export const shotSeconds = (seconds: number): [number, number] => (seconds > 1200 ? [8, 15] : [3, 7])
export const VIDEO_ASPECTS = ['9:16', '16:9', '1:1', '4:5'] as const

// ── Ses ──────────────────────────────────────────────────────────────────────
export const VOICE_PROFILE_IDS = ['arastirmaci-erkek', 'arastirmaci-kadin', 'sakin-analist', 'elestirel-yorumcu', 'belgesel', 'duygulu-erkek', 'duygulu-kadin'] as const
export type VoiceProfileId = (typeof VOICE_PROFILE_IDS)[number]
export type VoiceProfile = { name: string; voice: string; rate: number }
export const DEFAULT_VOICES: Record<VoiceProfileId, VoiceProfile> = {
  'arastirmaci-erkek': { name: 'Araştırmacı erkek', voice: 'tr-TR-Wavenet-B', rate: 1 },
  'arastirmaci-kadin': { name: 'Araştırmacı kadın', voice: 'tr-TR-Wavenet-A', rate: 1 },
  'sakin-analist': { name: 'Sakin analist', voice: 'tr-TR-Wavenet-B', rate: 0.94 },
  'elestirel-yorumcu': { name: 'Eleştirel yorumcu', voice: 'tr-TR-Wavenet-E', rate: 1 },
  belgesel: { name: 'Belgesel anlatıcısı', voice: 'tr-TR-Wavenet-B', rate: 0.88 },
  // Chirp 3 HD: vurgu ve tonlaması WaveNet'ten doğal; aylık hakkı ayrı ve daha küçük
  'duygulu-erkek': { name: 'Duygulu anlatım, erkek', voice: 'tr-TR-Chirp3-HD-Charon', rate: 1 },
  'duygulu-kadin': { name: 'Duygulu anlatım, kadın', voice: 'tr-TR-Chirp3-HD-Kore', rate: 1 },
}
/** Ses hiç ölçülmediyse kullanılan başlangıç değeri (karakter/saniye). İlk seslendirmeden sonra gerçek ölçüm geçer. */
export const DEFAULT_CPS = 14.5

// ── Modeller ─────────────────────────────────────────────────────────────────
/** USD / 1M token. Kaynak: platform.claude.com/docs/en/about-claude/pricing (24 Ara 2026). */
export const MODELS = {
  'claude-opus-5-6': { name: 'Claude Opus 5.6', in: 4, out: 20, cacheRead: 0.2, cacheWrite: 5, note: 'En yüksek kalite. Anthropic verileri 30 gün saklar.' },
  'claude-sonnet-5-6': { name: 'Claude Sonnet 5.6', in: 2, out: 10, cacheRead: 0.1, cacheWrite: 2.5, note: 'Yarı fiyat, dengeli.' },
  'claude-haiku-5-5': { name: 'Claude Haiku 5.5', in: 0.1, out: 0.5, cacheRead: 0.01, cacheWrite: 0.125, note: 'En ucuz; karmaşık analiz için önerilmez.' },
} as const
export type ModelId = keyof typeof MODELS
export const MODEL_IDS = Object.keys(MODELS) as ModelId[]
export const WEB_SEARCH_USD = 0.01
export const ROLES = ['plan', 'search', 'analyze', 'write', 'writeOwn', 'chat'] as const
export type Role = (typeof ROLES)[number]
export const ROLE_LABEL: Record<Role, string> = { plan: 'Plan', search: 'Kaynak arama', analyze: 'Analiz ve doğrulama', write: 'Yazım', writeOwn: 'Kendi araştırmam: yazım', chat: 'Soru-cevap' }

export type Usage = { input: number; output: number; cacheRead: number; cacheWrite: number; searches: number }
export function costUsd(model: string, u: Usage): number {
  // Tanınmayan model (sunucu tarafı yedeği) en pahalı tarifeyle sayılır: sayaç eksik göstermez.
  const m = MODELS[model as ModelId] ?? { in: 10, out: 50, cacheRead: 1, cacheWrite: 12.5 }
  // Haiku 100 bin tokenı aşan istemde beş kat tarifeyle ücretlenir.
  const k = model === 'claude-haiku-5-5' && u.input + u.cacheRead + u.cacheWrite > 100_000 ? 5 : 1
  return (k * (u.input * m.in + u.output * m.out + u.cacheRead * m.cacheRead + u.cacheWrite * m.cacheWrite)) / 1e6 + u.searches * WEB_SEARCH_USD
}
/** Türkçe metin için temkinli token tahmini. */
export const tokensOf = (chars: number) => Math.ceil(chars / 2.3)
/** Bir arama sonucunun bağlama getirdiği yaklaşık girdi; sonuçlar turun sonraki adımlarında yeniden okunur. */
const TOKENS_PER_SEARCH = 11_000
/** Claude'un düşünmesi de çıktı sınırına ve faturaya girer. Bu pay olmadan yanıt JSON bitmeden kesilir (24 Ara 2026, ilk canlı araştırma). */
export const THINKING_TOKENS = 10_000
/** Seçilebilen bütün modellerin yanıt tavanı, düşünme dahil (platform.claude.com/docs/en/models/overview, 28 Ara 2026). */
export const MODEL_MAX_OUTPUT = 128_000
/** Çekim listesinde bir görüntünün JSON karşılığı; sıklığı shotSeconds belirler. */
const TOKENS_PER_SHOT = 130
/** Video senaryosunun yanıt sınırı: başlıklar + seslendirme metni + çekim listesi. Kullanılmayan pay faturaya girmez. */
export const scriptTokens = (maxChars: number, seconds: number, shots: boolean): number =>
  Math.min(MODEL_MAX_OUTPUT - THINKING_TOKENS, 6_000 + Math.ceil(maxChars / 1.5) + (shots ? Math.ceil(seconds / shotSeconds(seconds)[0]) * TOKENS_PER_SHOT : 0))
/** Uzun yanıt ayardaki süreye sığmaz (ölçülen hız ≈115 token/sn). Üst sınır 20 dakikalık iş kilidinin altındadır. */
export const callTimeoutMs = (settingSec: number, maxOutput: number): number =>
  Math.max(settingSec * 1000, Math.min(18 * 60_000, Math.round((maxOutput + THINKING_TOKENS) / 80) * 1000))
/** Çağrı öncesi ayrılan üst tahmin. `maxOutput` yalnız yanıt metnidir; düşünme payı burada eklenir. */
export function reserveUsd(model: string, inputTokens: number, maxOutput: number, searches = 0): number {
  let input = inputTokens
  for (let i = 1; i <= searches; i++) input += inputTokens * 0.25 + TOKENS_PER_SEARCH * (1 + (i - 1) * 0.35)
  return Math.round(costUsd(model, { input: Math.round(input), output: maxOutput + THINKING_TOKENS, cacheRead: 0, cacheWrite: 0, searches }) * 1e6) / 1e6
}

// ── Genel ayarlar ────────────────────────────────────────────────────────────
export type MercekSettings = {
  activated: boolean
  emergencyStop: boolean
  dailyLimitUsd: number
  monthlyLimitUsd: number
  perResearchLimitUsd: number
  timeoutSec: number
  maxRetries: number
  models: Record<Role, ModelId>
  depths: Record<Depth, DepthLimits>
  profiles: Record<ProfileId, Profile>
  voices: Record<VoiceProfileId, VoiceProfile>
  blockedDomains: string[]
}
export const DEFAULT_SETTINGS: MercekSettings = {
  activated: false, emergencyStop: false, dailyLimitUsd: 0, monthlyLimitUsd: 0, perResearchLimitUsd: 0, timeoutSec: 600, maxRetries: 2,
  models: { plan: 'claude-opus-5-6', search: 'claude-opus-5-6', analyze: 'claude-opus-5-6', write: 'claude-opus-5-6', writeOwn: 'claude-sonnet-5-6', chat: 'claude-opus-5-6' },
  depths: DEFAULT_DEPTHS, profiles: DEFAULT_PROFILES, voices: DEFAULT_VOICES, blockedDomains: [],
}

/** Bütün adımların üst tahmini: plan onayında kullanıcıya gösterilir. */
export function estimateResearch(s: Pick<MercekSettings, 'models'>, l: DepthLimits, o: { webSearch: boolean; documents: number; urls: number }): { totalUsd: number; steps: Array<{ name: string; usd: number }> } {
  const steps: Array<{ name: string; usd: number }> = []
  if (o.webSearch) steps.push({ name: `Kaynak arama (${l.searchRounds} tur, tur başına en çok ${l.maxSearches} arama)`, usd: l.searchRounds * reserveUsd(s.models.search, 3_000, 6_000, l.maxSearches) })
  if (o.documents) steps.push({ name: `Belge analizi (${o.documents} belge)`, usd: o.documents * reserveUsd(s.models.analyze, 40_000, 10_000) })
  const sources = Math.min(l.maxSources, o.webSearch ? l.maxSources : Math.max(1, o.urls + o.documents))
  steps.push({ name: 'Analiz: iddia, bağlantı, kronoloji', usd: reserveUsd(s.models.analyze, 4_000 + sources * EXCERPT_TOKENS, l.maxOutputTokens) })
  if (l.verifyPass) steps.push({ name: 'Karşı doğrulama', usd: reserveUsd(s.models.analyze, 6_000 + sources * EXCERPT_TOKENS, Math.min(l.maxOutputTokens, 10_000)) })
  return { totalUsd: Math.round(steps.reduce((a, x) => a + x.usd, 0) * 100) / 100, steps: steps.map((x) => ({ ...x, usd: Math.round(x.usd * 100) / 100 })) }
}
export const EXCERPT_CHARS = 5_000
const EXCERPT_TOKENS = tokensOf(EXCERPT_CHARS)

// ── Kaynak türleri ───────────────────────────────────────────────────────────
export const SOURCE_KINDS = { OFFICIAL: 'Resmî kaynak', NEWS: 'Haber sitesi', ARCHIVE: 'NaHaber arşivi', DOCUMENT: 'Yüklenen belge', ACADEMIC: 'Akademik', COMPANY: 'Şirket / kurum sitesi', PRESS_RELEASE: 'Basın açıklaması', SOCIAL: 'Sosyal medya', OTHER: 'Diğer' } as const
export type SourceKind = keyof typeof SOURCE_KINDS
/** Erişim durumu dürüstçe yazılır: API bağlantısı olmayan kurum "bağlı" gösterilmez. */
export const INSTITUTIONS: Array<{ name: string; domain: string | null; access: 'SEARCH' | 'PARTIAL' | 'NONE'; note: string }> = [
  { name: 'Resmî Gazete', domain: 'resmigazete.gov.tr', access: 'SEARCH', note: 'Web araması ve sayfa okuma ile. PDF sayılar belge olarak yüklenmeli.' },
  { name: 'TBMM', domain: 'tbmm.gov.tr', access: 'SEARCH', note: 'Tutanak ve önerge sayfaları web aramasıyla.' },
  { name: 'Sayıştay', domain: 'sayistay.gov.tr', access: 'SEARCH', note: 'Rapor listeleri aramayla; raporun kendisi PDF olarak yüklenmeli.' },
  { name: 'TÜİK', domain: 'tuik.gov.tr', access: 'SEARCH', note: 'Haber bültenleri. Veri tabanı sorgusu yok.' },
  { name: 'KAP', domain: 'kap.org.tr', access: 'PARTIAL', note: 'Yalnız aramaya düşen bildirimler; resmî veri aboneliği yok.' },
  { name: 'EKAP', domain: 'ekap.kik.gov.tr', access: 'PARTIAL', note: 'İhale arama ekranı otomatik okunamaz; ilan ya da sonuç belgesi elle yüklenmeli.' },
  { name: 'Bakanlıklar ve belediyeler', domain: 'gov.tr', access: 'SEARCH', note: 'Duyuru ve karar sayfaları web aramasıyla.' },
  { name: 'Ticaret Sicili Gazetesi', domain: null, access: 'NONE', note: 'Üyelik ister; erişim yok. Belgeyi elle yükleyin.' },
  { name: 'X, Instagram, Facebook', domain: null, access: 'NONE', note: 'Bağlantı yok. Paylaşımın ekran görüntüsünü belge olarak ekleyin.' },
]
const OFFICIAL = /(^|\.)(gov\.tr|tbmm\.gov\.tr|bel\.tr|pol\.tr|tsk\.tr|kap\.org\.tr|europa\.eu|un\.org|coe\.int)$/
const SOCIAL = /(^|\.)(x\.com|twitter\.com|facebook\.com|instagram\.com|tiktok\.com|threads\.(net|com)|youtube\.com)$/
export function kindOfHost(host: string): SourceKind {
  if (OFFICIAL.test(host)) return 'OFFICIAL'
  if (/(^|\.)(edu\.tr|dergipark\.org\.tr|doi\.org)$/.test(host) || /\.edu$/.test(host)) return 'ACADEMIC'
  return SOCIAL.test(host) ? 'SOCIAL' : 'NEWS'
}
/** Bağımsızlık ölçüsü: aynı sitenin iki sayfası iki kaynak sayılmaz. */
export function siteOf(url: string | null): string | null {
  if (!url) return null
  try {
    const p = new URL(url).hostname.toLowerCase().split('.')
    const two = /^(com|org|net|gov|bel|edu|gen|web|info|pol|k12|av|dr|co|ac)$/.test(p[p.length - 2] ?? '') && p[p.length - 1]!.length === 2
    return p.slice(two ? -3 : -2).join('.')
  } catch { return null }
}
export type SourceLite = { id: string; kind: string; url: string | null; verification: string; document_id?: string | null }
const READABLE = new Set(['READ', 'QUOTE_OK', 'CONFIRMED'])
/**
 * Bir iddia ne zaman "doğrulanmış" sayılır? Kararı AI değil bu kural verir:
 * okunmuş bir resmî kaynak, metinde yeri denetlenmiş bir belge ya da birbirinden bağımsız en az iki okunmuş site.
 * PDF ve görseli AI okuduğu için tek başına yetmez; editör belgeyi onaylayınca (CONFIRMED) sayılır.
 */
export function supported(ids: string[], sources: Map<string, SourceLite>): boolean {
  const ok = ids.map((i) => sources.get(i)).filter((s): s is SourceLite => !!s && READABLE.has(s.verification))
  if (ok.some((s) => (s.document_id ? s.verification !== 'READ' : s.kind === 'OFFICIAL'))) return true
  return new Set(ok.filter((s) => !s.document_id && s.kind !== 'SOCIAL').map((s) => siteOf(s.url)).filter(Boolean)).size >= 2
}
