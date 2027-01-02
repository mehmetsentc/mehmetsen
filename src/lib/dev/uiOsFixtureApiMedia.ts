/**
 * UI-OS-1 fikstür API — MEDYA STÜDYOSU / REELS / SESLENDİRME-MÜZİK ekranları (YALNIZ `next dev` + fikstür bayrağı).
 *
 * Kapsam: /admin/video (Kurgu ana sayfası: konu → video projeleri, medya projeleri, skor), /admin/media-studio/reels
 * (haber seçici, kayıtlı videolar, sunucular, sesler, müzik, kota, şablon ayarları, kendi şablonların),
 * /admin/media-studio/reels/ayarlar (Seslendirme ayarları: kategori sesleri, API Merkezi sesleri, müzik deposu, kotalar),
 * /admin/media-studio/* (içe aktarma oturumu: işler, kütüphane, çalışma alanları).
 *
 * Kurallar:
 * - Bütün veriler uydurmadır: gerçek kişi, kurum, marka ya da ses sağlayıcısı kişiliği yok.
 *   Ses/görsel/video adresleri null; zorunlu metin alanlarında çözülemeyen `ornek.invalid` alan adı kullanılır.
 * - Yazma uçları (POST/PATCH/PUT/DELETE) 403 döner; çizim (render), TTS, AI ve yayın asla başarılı gösterilmez.
 * - Sosyal modülün (uiOsFixtureApiSocial.ts) uçları burada tekrar kaydedilmez (`/reels/share` dahil).
 * - Yalnız tip içe aktarılır; uygulama kodundan çalışma zamanı içe aktarımı yok.
 */
import type { FixtureRoute } from './uiOsFixtureApiTypes'
import type { ReelVoiceSettings, VoiceInfo } from '@/lib/reels/voiceRules'
import type { ReelPersona } from '@/lib/reels/personas'
import type { VoiceSource } from '@/lib/reels/voiceEditor/quality'
import type { ReelIntro, ReelMusic, ReelOutro } from '@/lib/reels/reelOptions'
import type { DigestTransition } from '@/lib/reels/renderDigest'
import type { TtsUsageView } from '@/lib/reels/ttsQuota'
import type { ApiVoicesResponse } from '@/lib/reels/apiVoiceRules'
import type { LibraryTrack, MusicCategoryId } from '@/lib/reels/musicModel'
import type { ReelRecord } from '@/lib/reels/reelLibrary'
import type { LibraryEngagement, LibraryShare } from '@/app/api/admin/social/reels/library/route'
import type { TemplatePreset } from '@/lib/reels/templatePresets'
import type { CustomTemplate } from '@/lib/reels/customTemplate'
import type { TemplatePrefs } from '@/lib/reels/templatePrefs'
import type { StoryProject, StoryScene } from '@/lib/story/storyProject'
import type { storyAiReady, storyImageUsage, characterImagePriceUsd } from '@/lib/story/storyAi'
import type { storyAnimUsage } from '@/lib/story/storyAnimate'
import type { MediaProject, MediaClip } from '@/lib/media/mediaProject'
import type { ScoreLeagueGroup } from '@/lib/reels/scoreVideoService'
import type { ScoreTemplateInfo } from '@/lib/skor/scoreVideo'
import type { NewsVideo } from '@/lib/social/newsVideo'
import type { StudioSession } from '@/media-studio/session'
import type { SocialCategoryRule } from '@/lib/social/categoryRules'
import type { PersonasView } from '@/components/admin/social/ReelsStudio'
import type { VoicesResponse } from '@/components/admin/social/reelsApi'

// ─── ortak yardımcılar ───────────────────────────────────────────────────────

const WRITE_BLOCKED = { status: 403, json: { ok: false, error: 'UI-OS fikstür: yazma kapalı' } } as const
const blockWrites = (path: string | RegExp, note: string): FixtureRoute[] =>
  (['POST', 'PATCH', 'PUT', 'DELETE'] as const).map((method) => ({ method, path, respond: () => WRITE_BLOCKED, note }))

/** Sabit «şimdi»: 21 Ara 2026 09:00 (TR). Ekran görüntüleri her açılışta aynı kalsın. */
const T0 = Date.UTC(2026, 11, 21, 6, 0, 0)
const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
const iso = (ms: number) => new Date(ms).toISOString()
const MONTH = '2026-12'
const FIXTURE_UID = 'ui-os-fixture-uid'
const INVALID = 'https://ornek.invalid'

const LONG_TITLE =
  'Çanakkale Boğazı’nda sabah saatlerinden bu yana süren yoğun sis nedeniyle gemi geçişleri çift yönlü olarak geçici süreyle durduruldu, liman başkanlığı yeni açıklama yapacağını duyurdu'
const LONG_TITLE_2 =
  'Kuzey Ege kıyılarında belediye ekiplerinin yürüttüğü kapsamlı kıyı temizliği çalışmasında üç günde toplanan atık miktarı geçen yılın iki katına ulaştı, gönüllü sayısı da rekor kırdı'

// ─── Haber seçici (/reels/news) ─────────────────────────────────────────────

/** Sunucudaki `toItem` biçimi (src/app/api/admin/social/reels/news/route.ts). */
type NewsPickerItem = {
  newsId: string
  title: string
  category: string
  city: string | null
  district: string | null
  publishedAt: number | null
  imageUrl: string | null
  hasVideo: boolean
  videoKind: NewsVideo['kind']
  sourceVideoKind: NewsVideo['kind']
  boundVideo: string | null
  mediaOk: boolean
  rightsOk: boolean
  approved: boolean
  featured: boolean
  citySlug: string | null
}

/** Aynı kaynaktaki çizim görseller (public/media-studio/mock): gerçek haber fotoğrafı değildir, dış adres yoktur. */
const MOCK_ART = ['harbor', 'coast', 'city', 'market', 'shore', 'grove', 'night', 'stone'].map((n) => `/media-studio/mock/${n}.svg`)
const mockArt = (i: number) => MOCK_ART[(i - 1) % MOCK_ART.length]

function newsItem(i: number, p: Partial<NewsPickerItem> & Pick<NewsPickerItem, 'title' | 'category'>): NewsPickerItem {
  return {
    newsId: `fx-news-${String(i).padStart(3, '0')}`,
    city: 'Çanakkale',
    district: null,
    publishedAt: T0 - i * 40 * MIN,
    imageUrl: mockArt(i),
    hasVideo: false,
    videoKind: 'none',
    sourceVideoKind: 'none',
    boundVideo: null,
    mediaOk: true,
    rightsOk: true,
    approved: false,
    featured: false,
    citySlug: 'canakkale',
    ...p,
  }
}

const NEWS_ITEMS: NewsPickerItem[] = [
  newsItem(1, { title: 'Kordon yürüyüş yolu yenilenen haliyle bugün yeniden açıldı', category: 'Yerel', district: 'Merkez', featured: true }),
  newsItem(2, { title: LONG_TITLE, category: 'Gündem', hasVideo: true, videoKind: 'file', sourceVideoKind: 'file', approved: true }),
  newsItem(3, { title: 'Fikstür Gücü SK deplasmanda 2-1 kazandı, seri dört maça çıktı', category: 'Spor', city: 'İzmir', citySlug: 'izmir', hasVideo: true, videoKind: 'youtube', sourceVideoKind: 'youtube' }),
  newsItem(4, { title: 'Kış lastiği uygulaması 1 Ocak’ta başlıyor: sürücülere hatırlatma', category: 'Gündem', city: null, citySlug: null }),
  newsItem(5, { title: LONG_TITLE_2, category: 'Yerel', district: 'Ayvacık', mediaOk: false, rightsOk: false }),
  newsItem(6, { title: 'Üniversite kampüsünde bilim şenliği hafta sonu ziyaretçilerini ağırlayacak', category: 'Eğitim', hasVideo: true, videoKind: 'file', sourceVideoKind: 'none', boundVideo: 'Fikstür yüklenen video 1' }),
  newsItem(7, { title: 'Hava sıcaklığı hafta sonu 5 derece düşecek, kuzey rüzgârı kuvvetleniyor', category: 'Hava durumu', imageUrl: null }),
  newsItem(8, { title: 'Şehir tiyatrosu yeni sezonu yerel yazarın oyunuyla açıyor', category: 'Kültür & Sanat', city: 'Ankara', citySlug: 'ankara', rightsOk: false, mediaOk: true }),
  // Hassas haber örneği: kart şablonu uyum denetimi (newsCardFit) bu kayıtla görülür.
  newsItem(9, { title: 'Fikstür: Çevre yolunda zincirleme kaza: 3 kişi hayatını kaybetti, 5 yaralı', category: 'Gündem' }),
]

function newsResponse(search: URLSearchParams) {
  const ids = search.get('ids')
  if (ids) {
    const want = new Set(ids.split(',').map((x) => x.trim()))
    const items = NEWS_ITEMS.filter((n) => want.has(n.newsId))
    return { items, nextBefore: null, scanned: want.size }
  }
  const q = (search.get('q') ?? '').trim().toLocaleLowerCase('tr-TR')
  const filter = search.get('filter')
  const items = NEWS_ITEMS.filter((n) => {
    if (q && ![n.title, n.city, n.district, n.category].some((v) => v?.toLocaleLowerCase('tr-TR').includes(q))) return false
    if (filter === 'video' && !n.hasVideo) return false
    if (filter === 'featured' && !n.featured) return false
    return true
  })
  // «Daha fazla» imleci: fikstürde ikinci sayfa yok
  return { items: search.get('before') ? [] : items, nextBefore: null, scanned: NEWS_ITEMS.length }
}

// ─── Sesler (/reels/voices) ─────────────────────────────────────────────────

const VOICES: VoiceInfo[] = [
  { name: 'tr-TR-Standard-A', gender: 'FEMALE', tier: 'standard' },
  { name: 'tr-TR-Standard-B', gender: 'MALE', tier: 'standard' },
  { name: 'tr-TR-Standard-C', gender: 'FEMALE', tier: 'standard' },
  { name: 'tr-TR-Standard-D', gender: 'FEMALE', tier: 'standard' },
  { name: 'tr-TR-Standard-E', gender: 'MALE', tier: 'standard' },
  { name: 'tr-TR-Wavenet-A', gender: 'FEMALE', tier: 'wavenet' },
  { name: 'tr-TR-Wavenet-B', gender: 'MALE', tier: 'wavenet' },
  { name: 'tr-TR-Wavenet-D', gender: 'FEMALE', tier: 'wavenet' },
  // kategorisi olmayan, cinsiyeti bilinmeyen ses (kenar durum)
  { name: 'tr-TR-Wavenet-E', gender: 'UNKNOWN', tier: 'wavenet' },
]

const API_VOICE_A = 'api:fikstur-a|model-1|ses-a'

const VOICE_SETTINGS: ReelVoiceSettings = {
  defaultVoice: 'tr-TR-Wavenet-D',
  rate: 1,
  categoryVoices: {
    gundem: 'tr-TR-Wavenet-D',
    spor: 'tr-TR-Wavenet-B',
    yerel: 'tr-TR-Standard-A',
    magazin: API_VOICE_A,
  },
  intro: 'soft',
  outro: 'mini',
  music: 'auto',
  cover: 'kategori',
  layout: 'dinamik',
  postTheme: 'nahaber',
  geminiEnabled: false,
  geminiMonthlyUsd: 10,
  alwaysUseMedia: true,
  presenterCharacterId: null,
  toneRates: false,
  categoryRecipes: { spor: { template: 'auto', music: 'enerjik' } },
  updatedAt: T0 - 2 * DAY,
  updatedBy: FIXTURE_UID,
}

const VOICES_RESPONSE = {
  voices: VOICES,
  catalogSource: 'static',
  settings: VOICE_SETTINGS,
  effective: { voice: 'tr-TR-Wavenet-D', rate: 1, source: 'default' },
  ttsReady: true,
} satisfies VoicesResponse & { effective: { source: 'reel' | 'category' | 'default' | 'env' | 'builtin' } }

// ─── Sunucular (/reels/personas) ────────────────────────────────────────────

const PERSONAS: ReelPersona[] = [
  {
    id: 'fikstur-a', name: 'Fikstür Sunucu A', title: 'Gündem sunucusu', styles: ['haber'], voice: 'tr-TR-Wavenet-D', rate: 1,
    writingStyle: 'Ciddi ve net haber dili; kısa cümleler (fikstür).', geminiStyle: '', geminiVoice: 'Fikstur', useGemini: false, photoUrl: null, showCard: true,
  },
  {
    id: 'fikstur-b', name: 'Fikstür Sunucu B', title: 'Spor sunucusu', styles: ['spor'], voice: 'tr-TR-Wavenet-B', rate: 1.05,
    writingStyle: 'Enerjik spor dili; skoru öne çıkar (fikstür).', geminiStyle: '', geminiVoice: 'Fikstur', useGemini: false, photoUrl: null, showCard: true,
  },
  {
    id: 'fikstur-c', name: 'Fikstür Sunucu C', title: '', styles: [], voice: 'tr-TR-Standard-A', rate: 0.95,
    writingStyle: '', geminiStyle: '', geminiVoice: 'Fikstur', useGemini: false, photoUrl: null, showCard: false,
  },
]

const INTROS: ReelIntro[] = ['soft', 'slide', 'perde', 'zoom', 'minimal']
const OUTROS: ReelOutro[] = ['mini', 'logo', 'follow', 'short']
const MUSIC: ReelMusic[] = ['auto', 'sakin', 'modern', 'akustik', 'kurumsal', 'enerjik', 'sondakika', 'lofi', 'none']
const TRANSITIONS: DigestTransition[] = ['fade', 'slide', 'number']

const PERSONAS_VIEW = {
  personas: PERSONAS,
  defaults: { intro: 'soft', outro: 'mini', music: 'auto', cover: 'kategori', layout: 'dinamik', postTheme: 'nahaber', alwaysUseMedia: true },
  // AI ses bütçesi kapalı; kullanım 0 (ölçülmüş sıfır, fikstür)
  gemini: { enabled: false, monthlyUsd: 10, usedUsd: 0, month: MONTH },
  options: {
    intros: INTROS,
    outros: OUTROS,
    music: MUSIC,
    transitions: TRANSITIONS,
    covers: [{ id: 'kategori', label: 'Videoyla aynı' }, { id: 'bulten', label: 'Bülten' }, { id: 'manset', label: 'Manşet' }, { id: 'panel', label: 'Panel' }],
  },
} satisfies PersonasView

// ─── Kota (/reels/tts-usage) ────────────────────────────────────────────────

const TTS_USAGE: TtsUsageView = {
  month: MONTH,
  overageApproved: false,
  approvedBy: null,
  tiers: [
    { tier: 'standard', used: 1_284_300, cap: 3_800_000, free: 4_000_000, requests: 2_140, overFree: 0 },
    // kalan kota sıfır (kenar durum): üst sınıra ulaşıldı
    { tier: 'wavenet', used: 3_800_000, cap: 3_800_000, free: 4_000_000, requests: 6_022, overFree: 0 },
    { tier: 'neural2', used: 0, cap: 950_000, free: 1_000_000, requests: 0, overFree: 0 },
    { tier: 'chirp', used: 412_870, cap: 950_000, free: 1_000_000, requests: 388, overFree: 0 },
    { tier: 'studio', used: 0, cap: 950_000, free: 1_000_000, requests: 0, overFree: 0 },
  ],
}

// ─── API Merkezi sesleri (/reels/api-voices) ────────────────────────────────

const API_VOICES: ApiVoicesResponse = {
  providers: [
    {
      id: 'fikstur-a', name: 'Fikstür Sağlayıcı A', licence: 'ALLOWED', blocked: null, voices: 2,
      quotas: [{ name: 'Aylık karakter', metric: 'CHARACTER', period: 'MONTH', limit: 10_000, remaining: 6_420, resetsAt: iso(Date.UTC(2027, 0, 1)), verified: true }],
    },
    {
      // kalan kota sıfır (kenar durum)
      id: 'fikstur-b', name: 'Fikstür Sağlayıcı B', licence: 'ALLOWED', blocked: 'QUOTA_EXHAUSTED', voices: 1,
      quotas: [{ name: 'Aylık karakter', metric: 'characters', period: 'month', limit: 5_000, remaining: 0, resetsAt: iso(Date.UTC(2027, 0, 1)), verified: true }],
    },
    {
      // ölçülemeyen kota: «Bilinmiyor» gösterilmeli, 0 değil
      id: 'fikstur-c', name: 'Fikstür Sağlayıcı C', licence: 'UNKNOWN', blocked: 'LICENSE_UNKNOWN', voices: 1,
      quotas: [{ name: 'Günlük istek', metric: 'requests', period: 'day', limit: 100, remaining: null, resetsAt: null, verified: false }],
    },
  ],
  voices: [
    { name: API_VOICE_A, label: 'Fikstür Ses A', provider: 'fikstur-a', providerName: 'Fikstür Sağlayıcı A', modelName: 'Fikstür Model 1', gender: 'FEMALE', licence: 'ALLOWED', speed: true, blocked: null },
    { name: 'api:fikstur-a|model-1|ses-b', label: 'Fikstür Ses B', provider: 'fikstur-a', providerName: 'Fikstür Sağlayıcı A', modelName: 'Fikstür Model 1', gender: 'MALE', licence: 'ALLOWED', speed: false, blocked: null },
    { name: 'api:fikstur-b|model-2|ses-c', label: 'Fikstür Ses C', provider: 'fikstur-b', providerName: 'Fikstür Sağlayıcı B', modelName: 'Fikstür Model 2', gender: 'FEMALE', licence: 'ALLOWED', speed: true, blocked: 'QUOTA_EXHAUSTED' },
    { name: 'api:fikstur-c|model-3|ses-d', label: 'Fikstür Ses D', provider: 'fikstur-c', providerName: 'Fikstür Sağlayıcı C', modelName: 'Fikstür Model 3', gender: 'UNKNOWN', licence: 'UNKNOWN', speed: false, blocked: 'LICENSE_UNKNOWN' },
  ],
}

// ─── Müzik deposu (/reels/music) ────────────────────────────────────────────

const MUSIC_CATEGORY_LABEL: Record<MusicCategoryId, string> = {
  tum: 'Tüm kategoriler', gundem: 'Gündem', sondakika: 'Son Dakika', asayis: 'Asayiş', yerel: 'Yerel', spor: 'Spor', ekonomi: 'Ekonomi',
  siyaset: 'Siyaset', dunya: 'Dünya', magazin: 'Magazin', teknoloji: 'Teknoloji', saglik: 'Sağlık', egitim: 'Eğitim', hava: 'Hava durumu',
  kultur: 'Kültür & Sanat', tarim: 'Tarım', anma: 'Anma / vefat', etkinlik: 'Etkinlik', turizm: 'Turizm',
}
const MUSIC_CATEGORIES = (Object.keys(MUSIC_CATEGORY_LABEL) as MusicCategoryId[]).map((id) => ({ id, label: MUSIC_CATEGORY_LABEL[id] }))

function track(i: number, p: Partial<LibraryTrack> & Pick<LibraryTrack, 'name'>): LibraryTrack {
  const id = `mu${String(i).padStart(16, '0')}`
  return {
    id,
    url: `${INVALID}/muzik/${id}.m4a`,
    storagePath: `fixture/music/${id}.m4a`,
    durationMs: 95_000,
    startMs: 0,
    volume: 1,
    categories: [],
    active: true,
    isDefault: false,
    createdBy: FIXTURE_UID,
    createdAt: T0 - (i + 3) * DAY,
    updatedAt: T0 - i * DAY,
    ...p,
  }
}

const MUSIC_TRACKS: LibraryTrack[] = [
  track(1, { name: 'Fikstür Müzik 1', categories: ['tum'], isDefault: true, durationMs: 128_000 }),
  track(2, { name: 'Fikstür Müzik 2', categories: ['spor', 'etkinlik'], volume: 1.2, startMs: 4_500 }),
  track(3, { name: 'Fikstür Müzik 3', categories: ['anma'], volume: 0.6 }),
  // kategorisi olmayan parça (kenar durum)
  track(4, { name: 'Fikstür Müzik 4 — kategorisiz', categories: [] }),
  // pasif parça
  track(5, { name: 'Fikstür Müzik 5 (pasif)', categories: ['magazin'], active: false }),
]

// ─── Kayıtlı videolar (/reels/library) ──────────────────────────────────────

type LibraryItem = ReelRecord & {
  categoryId: string | null
  categoryName: string | null
  citySlug: string | null
  cityName: string | null
  districtName: string | null
  newsStatus: string | null
  engagement: LibraryEngagement | null
  shares: LibraryShare[]
}

function reel(i: number, p: Partial<LibraryItem> & Pick<LibraryItem, 'headline'>): LibraryItem {
  const newsId = `fx-news-${String(i).padStart(3, '0')}`
  return {
    newsId,
    slug: `fikstur-haber-${i}`,
    url: `${INVALID}/reels/${newsId}.mp4`,
    coverUrl: mockArt(i),
    seconds: 38,
    persona: 'fikstur-a',
    style: 'haber',
    media: 'photos',
    by: FIXTURE_UID,
    createdAt: iso(T0 - i * 6 * HOUR),
    updatedAt: iso(T0 - i * 5 * HOUR),
    renders: 1,
    categoryId: 'gundem',
    categoryName: 'Gündem',
    citySlug: 'canakkale',
    cityName: 'Çanakkale',
    districtName: null,
    newsStatus: 'published',
    engagement: null,
    shares: [],
    ...p,
  }
}

const LIBRARY_ITEMS: LibraryItem[] = [
  reel(1, {
    headline: 'Kordon yürüyüş yolu yenilenen haliyle bugün yeniden açıldı',
    categoryId: 'yerel',
    categoryName: 'Yerel',
    renders: 2,
    engagement: {
      totals: { views: 4_210, likes: 318, comments: 22, shares: 15 },
      video: { views: 4_210, likes: 318 },
      platforms: [
        { platform: 'instagram', accountName: '@fikstur_hesap_1', format: 'reel', permalink: null, metrics: { views: 3_100, likes: 250, comments: 18 }, state: 'ok', missing: [] },
        { platform: 'facebook', accountName: 'Fikstür Sayfa 1', format: 'reel', permalink: null, metrics: { views: 1_110, likes: 68 }, state: 'partial', missing: ['shares'] },
      ],
      updatedAt: T0 - 30 * MIN,
    },
    shares: [
      { accountName: '@fikstur_hesap_1', platform: 'instagram', format: 'reel', status: 'succeeded', at: T0 - 4 * HOUR, permalink: null },
      { accountName: 'Fikstür Sayfa 1', platform: 'facebook', format: 'reel', status: 'succeeded', at: T0 - 4 * HOUR, permalink: null },
    ],
  }),
  // uzun başlık + sonucu belirsiz paylaşım
  reel(2, {
    headline: LONG_TITLE,
    seconds: 61,
    media: 'video',
    shares: [{ accountName: '@fikstur_hesap_2', platform: 'instagram', format: 'reel', status: 'uncertain', at: T0 - 2 * HOUR, permalink: null }],
  }),
  // hiç paylaşılmamış, il bilgisi olmayan
  reel(3, { headline: 'Fikstür Gücü SK deplasmanda 2-1 kazandı, seri dört maça çıktı', categoryId: 'spor', categoryName: 'Spor', persona: 'fikstur-b', style: 'spor', citySlug: null, cityName: null }),
  // haberi yayından kaldırılmış, süre bilinmiyor
  reel(5, { headline: LONG_TITLE_2, seconds: null, newsStatus: 'archived', districtName: 'Ayvacık', persona: null }),
]

// ─── Şablon ayarları (/reels/presets) ve kendi şablonların (/reels/custom-templates) ──

const PRESETS: TemplatePreset[] = [
  { id: 'spor-flas', name: 'Spor', base: 'd_spor', looks: ['spor'], note: 'Lacivert zemin, kırmızı hız şeritleri', voice: 'tr-TR-Wavenet-B', rate: 1.08, music: 'enerjik', musicTrackId: null, intro: 'zoom', outro: 'follow', personaId: null, builtin: true, edited: false, updatedAt: null, updatedBy: null },
  { id: 'asayis-dosya', name: 'Asayiş', base: 'd_asayis', looks: ['asayis'], note: 'Siyah zemin, sakin anlatım', voice: 'tr-TR-Wavenet-E', rate: 0.95, music: 'sakin', musicTrackId: null, intro: 'minimal', outro: 'mini', personaId: null, builtin: true, edited: true, updatedAt: T0 - 3 * DAY, updatedBy: FIXTURE_UID },
  { id: 'p_fikstur01', name: 'Fikstür ayarı — uzun adlı özel şablon ayarı denemesi', base: 'standart', looks: [], note: '', voice: null, rate: null, music: null, musicTrackId: MUSIC_TRACKS[1]!.id, intro: null, outro: null, personaId: 'fikstur-a', builtin: false, edited: false, updatedAt: T0 - DAY, updatedBy: FIXTURE_UID },
]

const CUSTOM_TEMPLATES: CustomTemplate[] = [
  {
    id: 'c_fikstur01',
    name: 'Fikstür Şablon 1',
    bg: { color1: '#0f172a', color2: '#7f1d1d' },
    backdrop: 'foto',
    audio: 'voice',
    elements: [
      { id: 'e1', kind: 'photo', x: 90, y: 360, w: 900, h: 680, color: '#ffffff', bg: null, font: 'inter', size: 64, align: 'left', upper: false, radius: 24, border: '#ffffff', borderW: 8, opacity: 100, text: '' },
      { id: 'e2', kind: 'headline', x: 90, y: 1080, w: 840, h: 260, color: '#ffffff', bg: null, font: 'anton', size: 76, align: 'left', upper: true, radius: 0, border: null, borderW: 0, opacity: 100, text: '' },
      { id: 'e3', kind: 'chip', x: 90, y: 240, w: 320, h: 80, color: '#ffffff', bg: '#dc2626', font: 'inter', size: 40, align: 'center', upper: true, radius: 12, border: null, borderW: 0, opacity: 100, text: 'FİKSTÜR' },
    ],
    updatedAt: T0 - 2 * DAY,
    updatedBy: FIXTURE_UID,
  },
  // boş şablon (kenar durum): hiç öge yok
  { id: 'c_fikstur02', name: 'Fikstür Şablon 2 (boş)', bg: { color1: '#111827', color2: '#111827' }, backdrop: 'zemin', audio: 'music', elements: [], updatedAt: T0 - 5 * DAY, updatedBy: FIXTURE_UID },
]

const TEMPLATE_PREFS: TemplatePrefs = {
  cat: { spor: { d_spor: { n: 4, at: T0 - DAY } }, gundem: { standart: { n: 2, at: T0 - 2 * DAY } } },
  place: { canakkale: { standart: { n: 3, at: T0 - DAY } } },
}

// ─── Konu → Video projeleri (/story-projects) ───────────────────────────────

const EMPTY_RENDER: StoryProject['render'] = { status: 'none', key: null, outputUrl: null, coverUrl: null, seconds: null, error: null, renderedAt: null }

function scene(id: string, text: string): StoryScene {
  return { id, text, highlights: [], label: null, visual: { kind: 'card' }, keepAudio: false, reason: null, need: null, headline: null, sub: null }
}

function story(i: number, p: Partial<StoryProject> & Pick<StoryProject, 'title'>): StoryProject {
  return {
    id: `st${String(i).padStart(16, '0')}`,
    format: 'vertical',
    targetMin: 1,
    topic: p.title,
    script: '',
    caption: '',
    style: 'haber',
    seriesLabel: 'NaHaber',
    rights: { kind: 'owned', sourceName: null, note: null },
    voice: { name: 'tr-TR-Wavenet-D', rate: 1 },
    music: 'none',
    sfx: false,
    newsId: null,
    gravity: null,
    characterIds: [],
    imageMode: 'ucretsiz',
    motion: 'otomatik',
    assets: [],
    scenes: [],
    plannedAt: null,
    render: EMPTY_RENDER,
    createdBy: FIXTURE_UID,
    createdAt: T0 - (i + 1) * 7 * HOUR,
    updatedAt: T0 - i * 4 * HOUR,
    ...p,
  }
}

const STORY_PROJECTS: StoryProject[] = [
  story(1, {
    title: 'Kordon yürüyüş yolu — konu videosu',
    newsId: 'fx-news-001',
    plannedAt: T0 - 3 * HOUR,
    assets: ['egitim', 'dunya', 'asayis'].map((f, i) => ({ id: `as0${i + 1}`, kind: 'image' as const, source: 'news' as const, ref: `/reels/kartlar/${f}.jpg`, previewUrl: `/reels/kartlar/${f}.jpg`, name: `Haber görseli ${i + 1}`, durationMs: null, description: null, describeError: null, addedAt: T0 })),
    scenes: ['Kordon yürüyüş yolu bugün yeniden açıldı.', 'Yol boyunca yeni oturma alanları yapıldı.', 'Açılışa yüzlerce kişi katıldı.'].map((t, i) => ({ ...scene(`sa0${i + 1}`, t), visual: { kind: 'asset' as const, assetId: `as0${i + 1}`, offsetMs: 0 } })),
  }),
  // çizimi başarısız olmuş proje (kenar durum)
  story(2, {
    title: LONG_TITLE,
    style: 'dosya',
    format: 'horizontal',
    targetMin: 3,
    scenes: [scene('sb01', 'Boğazda sis nedeniyle gemi geçişleri durduruldu.'), scene('sb02', 'Liman başkanlığı yeni açıklama yapacak.')],
    render: { status: 'failed', key: null, outputUrl: null, coverUrl: null, seconds: null, error: 'Fikstür: video çizimi tamamlanamadı (örnek hata)', renderedAt: T0 - 2 * HOUR },
  }),
  // sahnesi olmayan boş taslak
  story(3, { title: 'Fikstür boş taslak', topic: 'Henüz sahne yok', style: 'paper' }),
]

const STORY_AI: ReturnType<typeof storyAiReady> = { text: false, images: false }
const STORY_USAGE: Awaited<ReturnType<typeof storyImageUsage>> & { charPrice: ReturnType<typeof characterImagePriceUsd> } = { month: MONTH, usd: 0, images: 0, budget: 15, price: 0.039, charPrice: 0.039 }
const STORY_ANIM: Awaited<ReturnType<typeof storyAnimUsage>> = { usd: 0, seconds: 0, budget: 5, perSec: 0.1, draftPerSec: 0.05, ready: false }

// ─── Medya projeleri (/media-projects) ──────────────────────────────────────

function clip(id: string, p: Partial<MediaClip> & Pick<MediaClip, 'name'>): MediaClip {
  return {
    id,
    startMs: 0,
    endMs: 20_000,
    title: p.name,
    options: { frame: 'vertical', showTitle: true, showLogo: true, showSource: true, mute: false },
    status: 'draft',
    renderKey: null,
    outputUrl: null,
    coverUrl: null,
    seconds: null,
    error: null,
    renderedAt: null,
    ...p,
  }
}

const MEDIA_PROJECTS: MediaProject[] = [
  {
    id: 'mpfix000001',
    title: 'Fikstür sahil çekimi — kesitler',
    caption: 'Sahil yürüyüşünden kısa kesitler (fikstür).',
    videoItemId: 'fx-video-001',
    videoTitle: 'Fikstür video 1',
    sourceUrl: null,
    durationMs: 184_000,
    posterUrl: null,
    rights: { kind: 'owned', sourceName: null, note: null },
    linkedNewsId: 'fx-news-001',
    sourceKind: 'library',
    newsApplied: null,
    clips: [
      clip('c1aaaa', { name: 'Açılış', startMs: 2_000, endMs: 17_000 }),
      // çizimi başarısız kesit (kenar durum)
      clip('c2bbbb', { name: 'Kalabalık', startMs: 40_000, endMs: 62_000, status: 'failed', error: 'Fikstür: kesit çizilemedi (örnek hata)', options: { frame: 'square', fit: 'crop', showTitle: false, showLogo: true, showSource: true, mute: true } }),
    ],
    createdBy: FIXTURE_UID,
    createdAt: T0 - 2 * DAY,
    updatedAt: T0 - 5 * HOUR,
  },
  {
    id: 'mpfix000002',
    title: LONG_TITLE_2,
    caption: '',
    videoItemId: 'fx-video-002',
    videoTitle: null,
    sourceUrl: null,
    durationMs: null,
    posterUrl: null,
    rights: { kind: 'permission', sourceName: 'Fikstür Kaynak', note: 'Fikstür izin notu' },
    linkedNewsId: null,
    clips: [],
    createdBy: FIXTURE_UID,
    createdAt: T0 - 4 * DAY,
    updatedAt: T0 - 3 * DAY,
  },
]

// ─── Skor (/reels/skor) ─────────────────────────────────────────────────────

const SCORE_LEAGUES: ScoreLeagueGroup[] = [
  {
    leagueId: 'fx-lig-1',
    leagueName: 'Fikstür Ligi',
    country: 'Türkiye',
    season: '2026',
    matches: [
      { id: 'fxm1', leagueId: 'fx-lig-1', leagueName: 'Fikstür Ligi', kickoff: iso(T0 - DAY + 11 * HOUR), dateYmd: '2026-12-20', status: 'finished', homeTeam: 'Fikstür Gücü SK', homeLogo: '', awayTeam: 'Örnekspor', awayLogo: '', homeGoals: 2, awayGoals: 1 },
      { id: 'fxm2', leagueId: 'fx-lig-1', leagueName: 'Fikstür Ligi', kickoff: iso(T0 - DAY + 13 * HOUR), dateYmd: '2026-12-20', status: 'finished', homeTeam: 'Deneme Belediyespor', homeLogo: '', awayTeam: 'Kıyı FK', awayLogo: '', homeGoals: 0, awayGoals: 0 },
      { id: 'fxm3', leagueId: 'fx-lig-1', leagueName: 'Fikstür Ligi', kickoff: iso(T0 + 8 * HOUR), dateYmd: '2026-12-21', status: 'upcoming', homeTeam: 'Ova Gücü', homeLogo: '', awayTeam: 'Liman SK', awayLogo: '', homeGoals: null, awayGoals: null },
      { id: 'fxm4', leagueId: 'fx-lig-1', leagueName: 'Fikstür Ligi', kickoff: iso(T0 - 2 * DAY), dateYmd: '2026-12-19', status: 'postponed', homeTeam: 'Tepe Spor', homeLogo: '', awayTeam: 'Vadi FK', awayLogo: '', homeGoals: null, awayGoals: null },
    ],
  },
]
/** Şablon listesi istemcide kendi sabitinden okunur; fikstür boş döner. */
const SCORE_TEMPLATES_EMPTY: ScoreTemplateInfo[] = []

// ─── Kategori paylaşım kuralları (/category-rules) ──────────────────────────

const CATEGORY_RULES: Record<string, SocialCategoryRule> = {
  gundem: { defaultMode: 'both', autoPost: true, autoStory: true },
  spor: { defaultMode: 'post', autoPost: true, autoStory: false },
  anma: { defaultMode: 'none', autoPost: false, autoStory: false },
}
const DEFAULT_CATEGORY_RULE: SocialCategoryRule = { defaultMode: 'post', autoPost: true, autoStory: false }

// ─── İçe aktarma oturumu (/api/admin/media-studio) ──────────────────────────

const EMPTY_TEXT = { title: '', description: '', caption: '', tags: '', notes: '', source: '', originalUrl: '' }

const STUDIO_SESSION: StudioSession = {
  analyses: [],
  selectedAnalysisIds: [],
  assetSelection: {},
  jobs: [
    { id: 'fxjob1', title: 'Fikstür içe aktarma 1', source: 'Fikstür Kaynak', status: 'COMPLETED', createdLabel: '2 saat önce', sizeLabel: '84 MB', thumbHue: 210, workspaceId: 'fxws1', progress: null, resultLabel: 'Video · 4 Görsel', mock: true },
    // başarısız iş (kenar durum)
    { id: 'fxjob2', title: LONG_TITLE, source: 'Fikstür Kaynak', status: 'FAILED', createdLabel: 'dün', sizeLabel: '—', thumbHue: 8, workspaceId: null, progress: null, errorTitle: 'İndirme tamamlanamadı', errorDetail: 'Fikstür: kaynak yanıt vermedi (örnek hata)', mock: true },
    { id: 'fxjob3', title: 'Fikstür içe aktarma 3', source: 'Fikstür Kaynak', status: 'CANCELLED', createdLabel: '3 gün önce', sizeLabel: '—', thumbHue: 120, workspaceId: null, progress: null, mock: true },
  ],
  library: [
    { id: 'fxlib1', workspaceId: 'fxws1', title: 'Fikstür içe aktarma 1', source: 'Fikstür Kaynak', mediaCount: 5, sizeBytes: 84_000_000, sizeLabel: '84 MB', createdLabel: '2 saat önce', createdAt: T0 - 2 * HOUR, retentionLabel: '22 saat kaldı', status: 'COMPLETED', flags: ['today', 'video', 'images', 'imported'], thumbHue: 210, mock: true },
    // boş çalışma alanı (kenar durum): hiç dosya yok
    { id: 'fxlib2', workspaceId: 'fxws2', title: 'Fikstür boş klasör', source: 'Fikstür Kaynak', mediaCount: 0, sizeBytes: 0, sizeLabel: '0 B', createdLabel: 'dün', createdAt: T0 - DAY, retentionLabel: 'Kalıcı', status: 'COMPLETED', flags: ['saved'], thumbHue: 40, mock: true },
  ],
  libraryQuery: '',
  libraryFilter: 'all',
  librarySort: 'newest',
  libraryView: 'grid',
  workspaces: [
    {
      id: 'fxws1', title: 'Fikstür içe aktarma 1', source: 'Fikstür Kaynak', originalUrl: `${INVALID}/kaynak/1`, importedLabel: '2 saat önce', sizeLabel: '84 MB',
      retention: { mode: 'temporary', label: '22 saat kaldı' }, status: 'COMPLETED', thumbHue: 210,
      video: { filename: 'fikstur-video-1.mp4', resolution: '1080×1920', duration: '0:42', format: 'MP4', sizeLabel: '80 MB' },
      images: [{ id: 'im1', filename: 'fikstur-gorsel-1.jpg', width: 1080, height: 1350, sizeLabel: '1 MB', format: 'JPG', cover: true, hue: 200 }],
      originalText: { ...EMPTY_TEXT, title: 'Fikstür içe aktarma 1', description: 'Fikstür açıklama metni.', source: 'Fikstür Kaynak' },
      editedText: { ...EMPTY_TEXT, title: 'Fikstür içe aktarma 1' },
      savedText: { ...EMPTY_TEXT, title: 'Fikstür içe aktarma 1' },
      files: [
        { id: 'f1', name: 'fikstur-video-1.mp4', type: 'video', sizeLabel: '80 MB', modifiedLabel: '2 saat önce', depth: 0 },
        { id: 'f2', name: 'fikstur-gorsel-1.jpg', type: 'image', sizeLabel: '1 MB', modifiedLabel: '2 saat önce', depth: 0 },
      ],
      createdAt: T0 - 2 * HOUR,
      mock: true,
    },
    {
      id: 'fxws2', title: 'Fikstür boş klasör', source: 'Fikstür Kaynak', originalUrl: `${INVALID}/kaynak/2`, importedLabel: 'dün', sizeLabel: '0 B',
      retention: { mode: 'saved', label: 'Kalıcı' }, status: 'COMPLETED', thumbHue: 40,
      video: null, images: [], originalText: EMPTY_TEXT, editedText: EMPTY_TEXT, savedText: EMPTY_TEXT, files: [], createdAt: T0 - DAY, mock: true,
    },
  ],
  imageSelection: {},
  notice: null,
  settings: {
    mock: true, concurrentDownloads: 2, defaultQuality: 'En uygun kalite', temporaryHours: 24,
    quota: { usedLabel: '0,1 GB', capLabel: '5 GB', usedRatio: 0.02 },
    includeVideo: true, includeImages: true, includeMetadata: true, autoRetry: false, zipRetentionHours: 1,
  },
  quota: { usedLabel: '0,1 GB', capLabel: '5 GB', usedRatio: 0.02 },
}

// ─── yol tablosu ─────────────────────────────────────────────────────────────

const R = '/api/admin/social/reels'
const STORY_DETAIL = /^\/api\/admin\/social\/story-projects\/[^/]+$/
const STORY_ANY = /^\/api\/admin\/social\/story-projects(\/.*)?$/
const MEDIA_DETAIL = /^\/api\/admin\/social\/media-projects\/[^/]+$/
const MEDIA_ANY = /^\/api\/admin\/social\/media-projects(\/.*)?$/
/** `/reels/share` sosyal modülde; burada yalnız diğer reels uçlarının yazmaları kapatılır. */
const REELS_WRITES = /^\/api\/admin\/social\/reels\/(render|digest|digest\/share|preview|media-approval|voices|personas|music(\/[^/]+)?|tts-usage|presets|custom-templates|skor|template-prefs|branding|api-voices|library|news)$/
const lastSeg = (pathname: string) => pathname.split('/').pop() ?? ''

export const MEDIA_FIXTURE_ROUTES: FixtureRoute[] = [
  // Reels Stüdyosu
  { method: 'GET', path: `${R}/news`, note: 'Haber seçici → /admin/media-studio/reels, /admin/video', respond: ({ search }) => ({ json: newsResponse(search) }) },
  {
    method: 'GET',
    path: `${R}/voice-source`,
    note: 'Elle yazılan metnin karşılaştırılacağı haber metni (7. haberde alınamaz)',
    respond: ({ search }) => {
      const id = search.get('newsId')
      // Sosyal modülün haberleri (fikstur-haber-…) bu listede yoktur; ilk haberin metniyle yanıtlanır
      const n = NEWS_ITEMS.find((x) => x.newsId === id) ?? NEWS_ITEMS[0]!
      if (id === 'fx-news-007') return { status: 404, json: { error: 'Haber bulunamadı' } }
      const source: VoiceSource = { title: n.title, summary: `${n.title}.`, body: 'Ekiplerin çalışması sürüyor. Ayrıntılar fikstür metnidir.', place: n.city, categoryId: 'gundem' }
      return { json: { source } }
    },
  },
  {
    method: 'GET',
    path: `${R}/library`,
    note: 'Kayıtlı videolar → /admin/media-studio/reels?mode=library',
    respond: ({ search }) => {
      const limit = Math.min(120, Math.max(1, Number(search.get('limit')) || 60))
      return { json: { items: LIBRARY_ITEMS.slice(0, limit) } }
    },
  },
  { method: 'GET', path: `${R}/voices`, note: 'Türkçe ses kataloğu + kategori sesleri → Seslendirme ayarları', respond: () => ({ json: VOICES_RESPONSE }) },
  // yalnız sayfa belleğindeki gibi yankılar; hiçbir yere yazılmaz
  { method: 'POST', path: `${R}/voices`, note: 'ses ayarı (yankı, kaydedilmez)', respond: ({ body }) => ({ json: { settings: { ...VOICE_SETTINGS, ...(body as Partial<ReelVoiceSettings>) } } }) },
  { method: 'GET', path: `${R}/personas`, note: 'Sunucular + stüdyo varsayılanları', respond: () => ({ json: PERSONAS_VIEW }) },
  { method: 'GET', path: `${R}/music`, note: 'Müzik deposu → Seslendirme ayarları · Müzik', respond: () => ({ json: { tracks: MUSIC_TRACKS, categories: MUSIC_CATEGORIES } }) },
  { method: 'GET', path: `${R}/tts-usage`, note: 'Aylık TTS kotası (wavenet dolu)', respond: () => ({ json: { usage: TTS_USAGE } }) },
  { method: 'GET', path: `${R}/api-voices`, note: 'API Merkezi sesleri ve kotaları', respond: () => ({ json: API_VOICES }) },
  { method: 'GET', path: `${R}/presets`, note: 'Şablon ayarları', respond: () => ({ json: { presets: PRESETS } }) },
  { method: 'GET', path: `${R}/custom-templates`, note: 'Kendi şablonların', respond: () => ({ json: { templates: CUSTOM_TEMPLATES } }) },
  { method: 'GET', path: `${R}/template-prefs`, note: 'Şablon seçim geçmişi (galeri önerisi)', respond: () => ({ json: { prefs: TEMPLATE_PREFS } }) },
  {
    method: 'GET',
    path: `${R}/skor`,
    note: 'Skor videosu maç listesi → /admin/video',
    respond: ({ search }) => {
      const date = /^\d{4}-\d{2}-\d{2}$/.test(search.get('date') ?? '') ? search.get('date')! : '2026-12-21'
      const range = search.get('range') === 'week' ? 'week' : 'day'
      return { json: { date, range, leagues: SCORE_LEAGUES, templates: SCORE_TEMPLATES_EMPTY } }
    },
  },
  {
    method: 'GET',
    path: `${R}/render`,
    note: 'Çizim durumu; iş sorgusu fikstürde yok (404)',
    respond: ({ search }) => (search.get('job') ? { status: 404, json: { error: 'İş bulunamadı (fikstür)' } } : { json: { enabled: true, voice: 'tr-TR-Wavenet-D', rate: 1, ttsReady: true } }),
  },
  {
    method: 'GET',
    path: `${R}/digest`,
    note: 'Toplu video listesi; iş sorgusu fikstürde yok (404)',
    respond: ({ search }) => (search.get('job') ? { status: 404, json: { error: 'İş bulunamadı (fikstür)' } } : { json: { digests: [], titles: ['Günün Öne Çıkanları', 'Sabah Bülteni', 'Akşam Bülteni', 'Haftanın Özeti'] } }),
  },
  ...blockWrites(REELS_WRITES, 'yazma kapalı (çizim / TTS / AI / ayar kaydı yok)'),

  // Konu → Video
  {
    method: 'GET',
    path: '/api/admin/social/story-projects',
    note: 'Konu → Video projeleri → /admin/video (KurguHome, Metinden Video)',
    respond: () => ({ json: { projects: STORY_PROJECTS, ai: STORY_AI, usage: STORY_USAGE, anim: STORY_ANIM, uid: FIXTURE_UID } }),
  },
  {
    method: 'GET',
    path: STORY_DETAIL,
    note: 'Tek konu projesi',
    respond: ({ pathname }) => {
      const project = STORY_PROJECTS.find((p) => p.id === lastSeg(pathname))
      return project ? { json: { project } } : { status: 404, json: { error: 'Proje bulunamadı', code: 'not_found' } }
    },
  },
  {
    method: 'POST',
    path: STORY_DETAIL,
    note: 'Sahne projesini kaydet (yalnız bu sekmede)',
    respond: ({ pathname, body }) => {
      const i = STORY_PROJECTS.findIndex((p) => p.id === lastSeg(pathname))
      if (i < 0) return { status: 404, json: { error: 'Proje bulunamadı', code: 'not_found' } }
      const cur = STORY_PROJECTS[i]!
      const { baseRev, editSession, editSeq, ...rest } = body as Partial<StoryProject> & { baseRev?: number; editSession?: string; editSeq?: number }
      if (cur.edit && cur.edit.by !== editSession && cur.edit.rev !== baseRev) return { status: 409, json: { error: 'Bu proje başka bir pencerede değiştirildi', code: 'edit_conflict' } }
      STORY_PROJECTS[i] = { ...cur, ...rest, edit: { rev: (cur.edit?.rev ?? 0) + 1, by: editSession ?? null, seq: editSeq ?? 0 }, updatedAt: Date.now() }
      return { json: { project: STORY_PROJECTS[i] } }
    },
  },
  ...blockWrites(STORY_ANY, 'yazma kapalı (plan / çizim / görsel / paylaşım yok)'),

  // Medya projeleri (Video kes)
  // Tek proje indeksi: diğer stüdyoların listeleri (yalnız indekste okunan alanlar)
  { method: 'GET', path: '/api/admin/list-studio', note: 'Liste / Teknoloji / Etkinlik → Projeler', respond: ({ search }) => { const studio = search.get('studio') ?? 'muzik'; return { json: { lists: [{ id: `fx-${studio}`, title: `Fikstür ${studio} videosu`, studio, items: [], render: { status: studio === 'etkinlik' ? 'failed' : 'ready', coverUrl: null, seconds: 48 }, updatedAt: T0 - 5 * HOUR }] } } } },
  { method: 'GET', path: '/api/admin/ad-studio', note: 'Reklam → Projeler', respond: () => ({ json: { ads: [{ id: 'fx-reklam', title: 'Fikstür reklam videosu', media: [], render: { status: 'idle', coverUrl: null, seconds: null }, updatedAt: T0 - 6 * HOUR }] } }) },
  { method: 'GET', path: '/api/admin/social/media-projects', note: 'Medya projeleri → Video kes', respond: () => ({ json: { projects: MEDIA_PROJECTS } }) },
  {
    method: 'GET',
    path: MEDIA_DETAIL,
    note: 'Tek medya projesi',
    respond: ({ pathname }) => {
      const project = MEDIA_PROJECTS.find((p) => p.id === lastSeg(pathname))
      return project ? { json: { project } } : { status: 404, json: { error: 'Proje bulunamadı', code: 'not_found' } }
    },
  },
  ...blockWrites(MEDIA_ANY, 'yazma kapalı (kesit çizimi / paylaşım yok)'),

  // Kategori paylaşım kuralları (Kategori önerileri)
  {
    method: 'GET',
    path: '/api/admin/social/category-rules',
    note: 'Kategori paylaşım kuralları',
    respond: () => ({ json: { categories: CATEGORY_RULES, default: DEFAULT_CATEGORY_RULE, updatedAt: null, updatedBy: null } }),
  },
  ...blockWrites('/api/admin/social/category-rules', 'yazma kapalı'),

  // Haber videosu yükleme
  ...blockWrites(/^\/api\/admin\/news\/[^/]+\/reel-video$/, 'yazma kapalı (video bağlama yok)'),

  // İçe aktarma oturumu (Medya Stüdyosu kabuğu)
  { method: 'GET', path: '/api/admin/media-studio', note: 'İçe aktarma oturumu → /admin/media-studio (işler, kütüphane, çalışma alanları)', respond: () => ({ json: { session: STUDIO_SESSION } }) },
  ...blockWrites(/^\/api\/admin\/media-studio(\/.*)?$/, 'yazma kapalı (indirme / analiz / zip yok)'),
]
