/**
 * UI-OS-1 fikstür API — OPERASYON ekranları (YALNIZ `next dev` + fikstür bayrağı).
 *
 * Kapsam: Medya Merkezi (Kurgu projeleri, klasörler, video kütüphanesi), karakterler, ses klonları,
 * Görev Merkezi, AI maliyet, AI ekip / görevler, haber toplama (crawler) özeti ve ham haberler,
 * yayıncılar, 81 il ayarları, site ayarları, sistem durumu.
 *
 * Kurallar:
 * - Bütün veriler uydurmadır: gerçek kişi, kurum ya da hesap yok; dış adres yok (görsel/ses URL'leri null).
 *   Zorunlu URL alanlarında çözülemeyen `.invalid` alan adı kullanılır.
 * - Yazma uçları (POST/PATCH/PUT/DELETE) 403 döner; hiçbir AI üretimi, çizim (render) ya da yayın
 *   başarılı gibi gösterilmez.
 * - `/api/admin/social/*` ve `/api/social/*` burada KAYITLI DEĞİL (uiOsFixtureApiSocial.ts'nin alanı).
 * - Yalnız tip içe aktarılır; uygulama kodundan çalışma zamanı içe aktarımı yok.
 */
import type { FixtureRoute } from './uiOsFixtureApiTypes'
import type { AiEditorDocument, AiEditorPromptDocument } from '@/types/aiEditor'
import type { AiUsageAggregate } from '@/lib/ai/usage/aggregate'
import type { AgentTask, CityOpsSettings } from '@/types/newsroomOs'
import type { PublisherRecord } from '@/types/publisher'
import type { SiteSettings } from '@/lib/siteSettings'
import type { EditProject } from '@/lib/edit/editProject'
import type { FolderState } from '@/lib/media/projectFolders'
import type { VideoLibraryItem } from '@/video/domain/types'
import type { GorevTask } from '@/lib/jobs/gorevTypes'
import type { JobStep } from '@/lib/jobs/jobSteps'
import type { VideoCharacter } from '@/lib/characters/characterModel'
import type { AiVoice } from '@/lib/aiStudio/voices'
import type { GpuState } from '@/lib/aiStudio/model'
import { cardInfo, EMPTY_CARD, type CardInfo, type CardView } from '@/lib/aiStudio/cardRules'
import type { CrawlerEditorialStatus } from '@/services/crawler/types'

// ─── ortak yardımcılar ───────────────────────────────────────────────────────

/** JSON'a dönüşmüş biçim: Date alanları ISO metin olur. */
type Jsonify<T> = {
  [K in keyof T]: T[K] extends Date ? string : T[K] extends Date | null ? string | null : T[K]
}

const WRITE_BLOCKED = { status: 403, json: { ok: false, error: 'UI-OS fikstür: yazma kapalı' } } as const
const blockWrites = (path: string | RegExp, note: string): FixtureRoute[] =>
  (['POST', 'PATCH', 'PUT', 'DELETE'] as const).map((method) => ({ method, path, respond: () => WRITE_BLOCKED, note }))

/** Sabit «şimdi»: 21 Ara 2026 09:00 (TR). Ekran görüntüleri her açılışta aynı kalsın. */
const T0 = Date.UTC(2026, 11, 21, 6, 0, 0)
const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
const iso = (ms: number) => new Date(ms).toISOString()

const LONG_TITLE =
  'Çanakkale Boğazı’nda sabah saatlerinden bu yana süren yoğun sis nedeniyle gemi geçişleri çift yönlü olarak geçici süreyle durduruldu, liman başkanlığı yeni açıklama yapacağını duyurdu'

// ─── Medya Merkezi · Kurgu projeleri ve klasörler ───────────────────────────

const EMPTY_RENDER_STATE: EditProject['render'] = { status: 'none', key: null, outputUrl: null, coverUrl: null, seconds: null, error: null, renderedAt: null }

function editProject(i: number, p: Partial<EditProject> & Pick<EditProject, 'title'>): EditProject {
  return {
    id: `epfix${String(i).padStart(6, '0')}`,
    caption: '',
    aspect: '9:16',
    assets: [],
    clips: [],
    texts: [],
    audio: [],
    closing: true,
    linkedNewsId: null,
    newsVideo: false,
    newsApplied: null,
    render: EMPTY_RENDER_STATE,
    edit: { rev: 1, by: 'ui-os-fixture-uid', seq: 1 },
    createdBy: 'ui-os-fixture-uid',
    createdAt: T0 - (i + 1) * 5 * HOUR,
    updatedAt: T0 - i * 3 * HOUR,
    ...p,
  }
}

const EDIT_PROJECTS: EditProject[] = [
  editProject(1, { title: 'Kordon yürüyüş yolu açılışı — kısa kurgu', caption: 'Yeni yürüyüş yolu bugün açıldı.', render: { status: 'ready', key: 'fx-1', outputUrl: null, coverUrl: null, seconds: 42, error: null, renderedAt: T0 - 2 * HOUR } }),
  editProject(2, { title: LONG_TITLE, aspect: '16:9', linkedNewsId: 'fx-news-002' }),
  editProject(3, { title: 'Hafta sonu hava durumu özeti', aspect: '1:1', render: { status: 'failed', key: 'fx-3', outputUrl: null, coverUrl: null, seconds: null, error: 'Çizim zaman aşımına uğradı (fikstür örneği)', renderedAt: T0 - 6 * HOUR } }),
  editProject(4, { title: 'Belediye meclisi toplantısından notlar', aspect: '4:5' }),
  editProject(5, { title: 'Haber videosundan düzenleme', newsVideo: true, closing: false, linkedNewsId: 'fx-news-005' }),
  editProject(6, { title: 'Kendi videom', aspect: 'original' }),
  editProject(7, { title: 'Yerel pazar fiyatları — 3 dakikalık derleme', aspect: '16:9', render: { status: 'ready', key: 'fx-7', outputUrl: null, coverUrl: null, seconds: 178, error: null, renderedAt: T0 - 30 * HOUR } }),
]

const FOLDERS: FolderState = {
  folders: [
    { id: 'ffixture01', name: 'Yerel haberler', color: 'sky', createdAt: T0 - 9 * DAY },
    { id: 'ffixture02', name: 'Hava durumu', color: 'amber', createdAt: T0 - 6 * DAY },
    { id: 'ffixture03', name: 'Arşiv — çok uzun klasör adı denemesi', color: 'slate', createdAt: T0 - 3 * DAY },
  ],
  assign: {
    'edit:epfix000001': 'ffixture01',
    'edit:epfix000003': 'ffixture02',
    'edit:epfix000007': 'ffixture01',
  },
}

// ─── Video kütüphanesi (/admin/videos) ──────────────────────────────────────

type LibraryRowJson = Jsonify<VideoLibraryItem> & {
  posterPublicUrl?: string | null
  playbackPublicUrl?: string | null
  originalPublicUrl?: string | null
}

function libraryItem(i: number, p: Partial<LibraryRowJson> & Pick<LibraryRowJson, 'title' | 'status'>): LibraryRowJson {
  const id = `vfix${String(i).padStart(4, '0')}`
  return {
    id,
    platform: 'generic',
    platformVideoId: null,
    originalUrl: `https://ornek.invalid/video/${id}`,
    normalizedUrl: `https://ornek.invalid/video/${id}`,
    sourceProfileId: null,
    sourceUsername: null,
    sourceName: 'Fikstür Kaynak',
    sourceUrl: null,
    description: null,
    durationMs: 45_000 + i * 7_000,
    width: 1080,
    height: 1920,
    aspectRatio: '9:16',
    thumbnailUrl: null,
    posterStorageKey: null,
    originalStorageKey: null,
    playbackStorageKey: null,
    streamManifestKey: null,
    renditions: [],
    mimeType: 'video/mp4',
    fileSizeBytes: 4_000_000 + i * 750_000,
    playbackMimeType: null,
    playbackFileSizeBytes: null,
    videoCodec: 'h264',
    audioCodec: 'aac',
    fps: 30,
    publishedAt: iso(T0 - i * DAY),
    importedAt: iso(T0 - i * DAY + HOUR),
    publishedNewsId: null,
    rightsStatus: 'OWNED',
    contentHash: null,
    tags: [],
    importErrorCode: null,
    importErrorMessage: null,
    lastImportJobId: null,
    processErrorCode: null,
    processErrorMessage: null,
    lastProcessJobId: null,
    createdBy: 'ui-os-fixture-uid',
    updatedBy: null,
    createdAt: iso(T0 - i * DAY),
    updatedAt: iso(T0 - i * DAY + 2 * HOUR),
    posterPublicUrl: null,
    playbackPublicUrl: null,
    originalPublicUrl: null,
    ...p,
  }
}

const LIBRARY_ITEMS: LibraryRowJson[] = [
  libraryItem(1, { thumbnailUrl: '/reels/kartlar/turizm.jpg', title: 'Sahil yolu trafik görüntüsü', status: 'PLAYBACK_READY', tags: ['trafik', 'yerel'] }),
  libraryItem(2, { thumbnailUrl: '/reels/kartlar/yerel.jpg', title: LONG_TITLE, status: 'READY', width: 1920, height: 1080, aspectRatio: '16:9' }),
  libraryItem(3, { thumbnailUrl: '/reels/kartlar/tarim.jpg', title: 'Pazar yeri röportajı', status: 'PROCESSING' }),
  libraryItem(4, { title: 'İçe aktarma başarısız örnek', status: 'FAILED', importErrorCode: 'FETCH_FAILED', importErrorMessage: 'Kaynak dosya alınamadı (fikstür örneği)', durationMs: null, fileSizeBytes: null }),
  libraryItem(5, { thumbnailUrl: '/reels/kartlar/asayis.jpg', title: 'Hakları belirsiz kaynak videosu', status: 'INSPECTED', rightsStatus: 'UNKNOWN', importedAt: null }),
  libraryItem(6, { thumbnailUrl: '/reels/kartlar/etkinlik.jpg', title: 'Festival hazırlıkları', status: 'PLAYBACK_READY', rightsStatus: 'LICENSED', publishedNewsId: 'fx-news-006' }),
  libraryItem(7, { title: 'İşleme hatası örneği', status: 'PROCESSING_FAILED', processErrorCode: 'TRANSCODE', processErrorMessage: 'Dönüştürme tamamlanamadı (fikstür)' }),
  libraryItem(8, { title: 'Kuyrukta bekleyen içe aktarma', status: 'PENDING_IMPORT', importedAt: null }),
]

const LIBRARY_JOBS = [
  { id: 'jfix01', itemId: 'vfix0003', kind: 'process', status: 'RUNNING', attempts: 1, errorCode: null, lastError: null, sourceUrl: null, createdAt: iso(T0 - 20 * MIN), startedAt: iso(T0 - 18 * MIN), finishedAt: null, title: 'Pazar yeri röportajı', platform: 'generic', originalUrl: null },
  { id: 'jfix02', itemId: 'vfix0004', kind: 'import', status: 'FAILED', attempts: 3, errorCode: 'FETCH_FAILED', lastError: 'Kaynak dosya alınamadı (fikstür örneği)', sourceUrl: null, createdAt: iso(T0 - 5 * HOUR), startedAt: iso(T0 - 5 * HOUR), finishedAt: iso(T0 - 4 * HOUR), title: 'İçe aktarma başarısız örnek', platform: 'generic', originalUrl: null },
  { id: 'jfix03', itemId: 'vfix0008', kind: 'import', status: 'QUEUED', attempts: 0, errorCode: null, lastError: null, sourceUrl: null, createdAt: iso(T0 - 2 * MIN), startedAt: null, finishedAt: null, title: 'Kuyrukta bekleyen içe aktarma', platform: 'generic', originalUrl: null },
  { id: 'jfix04', itemId: 'vfix0001', kind: 'process', status: 'DONE', attempts: 1, errorCode: null, lastError: null, sourceUrl: null, createdAt: iso(T0 - DAY), startedAt: iso(T0 - DAY), finishedAt: iso(T0 - DAY + 4 * MIN), title: 'Sahil yolu trafik görüntüsü', platform: 'generic', originalUrl: null },
]

// ─── Karakterler ve ses klonları ─────────────────────────────────────────────

function character(i: number, p: Partial<VideoCharacter> & Pick<VideoCharacter, 'name' | 'status' | 'role'>): VideoCharacter {
  return {
    id: `chf1f1f1f1${String(i).padStart(6, '0')}`,
    description: 'Fikstür karakteri: sade kıyafetli, güler yüzlü, özgün tasarım.',
    personality: 'Sakin, açık ve kısa konuşur.',
    style: '3d-animasyon',
    voice: { name: null, rate: null },
    image: null,
    cutout: null,
    candidates: [],
    createdBy: 'ui-os-fixture-uid',
    createdAt: T0 - (i + 2) * DAY,
    updatedAt: T0 - i * DAY,
    approvedBy: p.status === 'onayli' ? 'ui-os-fixture-uid' : null,
    approvedAt: p.status === 'onayli' ? T0 - i * DAY : null,
    ...p,
  }
}

const CHARACTERS: VideoCharacter[] = [
  character(1, { name: 'Fikstür Sunucu A', role: 'sunucu', status: 'onayli' }),
  character(2, { name: 'Fikstür Maskot', role: 'maskot', status: 'onayli', style: 'cizgi-2d' }),
  character(3, { name: 'Fikstür Vlogcu', role: 'vlog', status: 'taslak', style: 'gercekci' }),
  character(4, { name: 'Çok uzun adlı fikstür hikâye karakteri', role: 'hikaye', status: 'onayli', style: 'kil' }),
  character(5, { name: 'Arşivlenmiş karakter', role: 'genclik', status: 'arsiv', style: 'anime' }),
]

type VoiceRow = AiVoice & {
  sampleUrl: string | null
  prevSampleUrl?: string | null
  test: { id: string; status: string; progress: number; message: string | null; error: string | null; url: string | null; gpuSeconds: number | null } | null
}

function voice(i: number, p: Partial<VoiceRow> & Pick<VoiceRow, 'name' | 'status' | 'gender'>): VoiceRow {
  return {
    id: `vcfix${i}`,
    samplePath: `ai-studio/voices/fixture-${i}.wav`,
    sampleText: null,
    consent: { by: 'ui-os-fixture-uid', at: T0 - (i + 3) * DAY, owner: `Fikstür Ses Sahibi ${i}` },
    createdBy: 'ui-os-fixture-uid',
    createdAt: T0 - (i + 3) * DAY,
    updatedAt: T0 - i * DAY,
    reviewedBy: p.status === 'taslak' ? null : 'ui-os-fixture-uid',
    reviewedAt: p.status === 'taslak' ? null : T0 - i * DAY,
    testJobId: null,
    testText: null,
    quality: null,
    prev: null,
    sampleUrl: null,
    test: null,
    ...p,
  }
}

const CLONE_VOICES: VoiceRow[] = [
  voice(1, { name: 'Fikstür Ses A', gender: 'kadin', status: 'onayli' }),
  voice(2, { name: 'Fikstür Ses B', gender: 'erkek', status: 'onayli' }),
  voice(3, { name: 'Fikstür Ses C (test bekliyor)', gender: 'kadin', status: 'taslak' }),
  voice(4, { name: 'Fikstür Ses D', gender: 'erkek', status: 'reddedildi' }),
  voice(5, {
    name: 'Fikstür Ses E (test hatası)',
    gender: 'kadin',
    status: 'taslak',
    testJobId: 'tfix5',
    test: { id: 'tfix5', status: 'hata', progress: 0, message: null, error: 'GPU bağlı değil (fikstür)', url: null, gpuSeconds: null },
  }),
]

const CLONE_GPU: GpuState | null = null

// ─── Görev Merkezi ───────────────────────────────────────────────────────────

const step = (id: string, label: string, state: JobStep['state'], extra: Partial<JobStep> = {}): JobStep => ({ id, label, state, ...extra })

const GOREV_TASKS: GorevTask[] = [
  {
    id: 'gfix01',
    source: 'is',
    label: 'Haber videosu',
    title: 'Sahil yolunda yenileme çalışması başladı',
    newsId: 'fx-news-001',
    href: '/admin/media-studio/reels',
    status: 'running',
    startedAt: T0 - 3 * MIN,
    finishedAt: null,
    error: null,
    outputUrl: null,
    steps: {
      updatedAt: T0 - MIN,
      steps: [
        step('oku', 'Haber okunuyor', 'done'),
        step('yonetmen', 'AI yönetmen planlıyor', 'done', { note: 'Konum — yerel haber' }),
        step('ses', 'Seslendirme', 'run', { pct: 0.4 }),
        step('medya', 'Görsel ve videolar hazırlanıyor', 'wait'),
        step('cizim', 'Sahneler çiziliyor', 'wait'),
        step('yukle', 'Video kaydediliyor', 'wait'),
      ],
    },
    category: 'yerel',
    account: null,
  },
  {
    id: 'gfix02',
    source: 'is',
    label: 'Haber videosu',
    title: LONG_TITLE,
    newsId: 'fx-news-002',
    href: '/admin/media-studio/reels',
    status: 'done',
    startedAt: T0 - 2 * HOUR,
    finishedAt: T0 - 2 * HOUR + 6 * MIN,
    error: null,
    outputUrl: null,
    steps: {
      updatedAt: T0 - 2 * HOUR + 6 * MIN,
      steps: [['oku', 'Haber okunuyor'], ['yonetmen', 'AI yönetmen planlıyor'], ['ses', 'Seslendirme'], ['medya', 'Görsel ve videolar hazırlanıyor'], ['cizim', 'Sahneler çiziliyor'], ['yukle', 'Video kaydediliyor']].map(([id, label]) => step(id, label, 'done')),
    },
    category: 'gundem',
    account: { id: 'fx-acc-ig-1', platform: 'instagram', name: 'Fikstür Hesap 1' },
  },
  {
    id: 'gfix03',
    source: 'is',
    label: 'Paylaşım',
    title: 'Kar yağışı uyarısı',
    newsId: 'fx-news-003',
    href: '/admin/media-studio/reels',
    status: 'failed',
    startedAt: T0 - 5 * HOUR,
    finishedAt: T0 - 5 * HOUR + 2 * MIN,
    error: 'Hesap izni yok — paylaşım gönderilmedi (fikstür)',
    outputUrl: null,
    steps: {
      updatedAt: T0 - 5 * HOUR + 2 * MIN,
      steps: [step('oku', 'Haber okunuyor', 'done'), step('ses', 'Seslendirme', 'done'), step('yukle', 'Gönderim', 'fail', { note: 'İzin eksik' })],
    },
    category: 'hava-durumu',
    account: { id: 'fx-acc-fb-2', platform: 'facebook', name: null },
  },
  {
    id: 'gfix04',
    source: 'gpu',
    label: 'AI Stüdyo · seslendirme',
    title: 'Fikstür metin seslendirmesi',
    newsId: null,
    href: '/admin/video',
    status: 'done',
    startedAt: T0 - DAY,
    finishedAt: T0 - DAY + 90_000,
    error: null,
    outputUrl: null,
    steps: { updatedAt: T0 - DAY + 90_000, steps: [step('ses', 'Seslendirme', 'done')] },
    category: null,
    account: null,
  },
  {
    id: 'gfix05',
    source: 'is',
    label: 'Haber videosu',
    title: 'Fikstür: Liman bölgesinde yeni feribot seferleri',
    newsId: 'fx-news-005',
    href: '/admin/media-studio/reels',
    status: 'failed',
    startedAt: T0 - 40 * MIN,
    finishedAt: T0 - 36 * MIN,
    error: 'Sahne çizimi zaman aşımına uğradı — yeniden başlatılabilir (fikstür)',
    outputUrl: null,
    steps: {
      updatedAt: T0 - 36 * MIN,
      steps: [
        step('oku', 'Haber okunuyor', 'done'),
        step('yonetmen', 'AI yönetmen planlıyor', 'done'),
        step('ses', 'Seslendirme', 'done'),
        step('medya', 'Görsel ve videolar hazırlanıyor', 'done'),
        step('cizim', 'Sahneler çiziliyor', 'fail', { note: 'Zaman aşımı' }),
        step('yukle', 'Video kaydediliyor', 'wait'),
      ],
    },
    category: 'ekonomi',
    account: null,
  },
  {
    id: 'gfix06',
    source: 'is',
    label: 'AI haber yazımı',
    title: 'Fikstür: Okul servis ücretleri belirlendi',
    newsId: 'fx-news-006',
    href: '/admin/news',
    status: 'done',
    startedAt: T0 - 3 * HOUR,
    finishedAt: T0 - 3 * HOUR + 50_000,
    error: null,
    outputUrl: null,
    steps: { updatedAt: T0 - 3 * HOUR + 50_000, steps: [step('oku', 'Kaynak okunuyor', 'done'), step('yaz', 'Metin yazılıyor', 'done'), step('kontrol', 'Doğrulama', 'done')] },
    category: 'yerel',
    account: null,
  },
]

// ─── AI maliyet (/admin/ai-usage) ───────────────────────────────────────────

const RETRY_OPT_EMPTY: AiUsageAggregate['stage1RetryOptimizationCanary']['control'] = {
  newsCount: 0,
  stage1Calls: 0,
  callsPerNews: null,
  tokensPerNews: null,
  avgWordCount: null,
  continuationRate: null,
  qualityRetryRate: null,
  maxCallsPerNews: 0,
  draftRate: null,
  publishRate: null,
  avgPublishScore: null,
  avgCategoryConfidence: null,
  incompleteContentRate: null,
  actualTruncationRate: null,
  stage3CallsPerNews: null,
}
const VARIANT_EMPTY: AiUsageAggregate['stage3CompactCanary']['control'] = { requests: 0, avgInputTokens: null, avgOutputTokens: null, avgLatencyMs: null, errorRate: null }
const AGREE_EMPTY: AiUsageAggregate['stage3CompactCanary']['compactQuality'] = { comparablePairs: 0, agree: 0, disagree: 0, agreementRate: null, genericRate: null }
const REPEAT_BUCKET = { groups: 0, extraCalls: 0, extraTokens: 0 }

function aiUsage(range: AiUsageAggregate['range']): AiUsageAggregate & { pricingConfigured: boolean; telemetryEnabled: boolean; deepseekTokenWarningThreshold: number | null } {
  const k = range === 'today' ? 1 : range === '7d' ? 7 : 30
  const days = range === 'today' ? 1 : k
  return {
    range,
    timezone: 'Europe/Istanbul',
    startMs: T0 - days * DAY,
    endMs: T0,
    scanned: 412 * k,
    totalInRange: 412 * k,
    truncated: false,
    requests: 412 * k,
    inputTokens: 1_240_000 * k,
    outputTokens: 286_000 * k,
    totalTokens: 1_526_000 * k,
    cacheHitTokens: 310_000 * k,
    cacheMissTokens: 930_000 * k,
    cacheHitRate: 0.25,
    estimatedCostUsd: 0.4123 * k,
    failures: 9 * k,
    retries: 21 * k,
    usageCoverage: 0.97,
    tokenTelemetryBeganAt: T0 - 40 * DAY,
    perPublished: { available: true, attributedArticles: 58 * k, calls: 236 * k, tokens: 910_000 * k, estimatedCostUsd: 0.2611 * k },
    agents: [
      { agent: 'stage1_writer', requests: 180 * k, input: 720_000 * k, output: 190_000 * k, total: 910_000 * k, retry: 14 * k, error: 4 * k, estimatedCostUsd: 0.2402 * k },
      { agent: 'stage3_category', requests: 120 * k, input: 260_000 * k, output: 18_000 * k, total: 278_000 * k, retry: 3 * k, error: 1 * k, estimatedCostUsd: 0.0611 * k },
      { agent: 'fact_checker', requests: 64 * k, input: 170_000 * k, output: 42_000 * k, total: 212_000 * k, retry: 2 * k, error: 2 * k, estimatedCostUsd: 0.0702 * k },
      { agent: 'seo_editor', requests: 48 * k, input: 90_000 * k, output: 36_000 * k, total: 126_000 * k, retry: 2 * k, error: 2 * k, estimatedCostUsd: null },
    ],
    models: [
      { provider: 'deepseek', model: 'fikstur-model-a', requests: 230 * k, input: 960_000 * k, output: 230_000 * k, cacheHit: 300_000 * k, estimatedCostUsd: 0.3802 * k },
      { provider: 'groq', model: 'fikstur-model-b', requests: 140 * k, input: 210_000 * k, output: 44_000 * k, cacheHit: 10_000 * k, estimatedCostUsd: 0.0321 * k },
      { provider: 'gemini', model: 'fikstur-model-c', requests: 42 * k, input: 70_000 * k, output: 12_000 * k, cacheHit: 0, estimatedCostUsd: null },
    ],
    operations: [
      { operation: 'write_article', requests: 180 * k, avgInput: 4000, avgOutput: 1050, avgLatencyMs: 8200, errorRate: 0.022, estimatedCostUsd: 0.2402 * k },
      { operation: 'classify_category', requests: 120 * k, avgInput: 2160, avgOutput: 150, avgLatencyMs: 1400, errorRate: 0.008, estimatedCostUsd: 0.0611 * k },
      { operation: 'fact_check', requests: 64 * k, avgInput: 2650, avgOutput: 650, avgLatencyMs: 5100, errorRate: 0.031, estimatedCostUsd: 0.0702 * k },
      { operation: 'seo_title', requests: 48 * k, avgInput: null, avgOutput: null, avgLatencyMs: null, errorRate: null, estimatedCostUsd: null },
    ],
    retriesByAgent: [
      { agent: 'stage1_writer', firstAttempts: 166 * k, retries: 14 * k, retryRate: 0.084 },
      { agent: 'stage3_category', firstAttempts: 117 * k, retries: 3 * k, retryRate: 0.026 },
    ],
    daily: Array.from({ length: Math.min(days, 14) }, (_, d) => ({
      date: new Date(T0 - d * DAY).toISOString().slice(0, 10),
      requests: 380 + ((d * 37) % 90),
      tokens: 1_400_000 + ((d * 91_000) % 400_000),
      estimatedCostUsd: d === 3 ? null : 0.38 + ((d * 7) % 10) / 100,
    })),
    topTokenAgents: [
      { agent: 'stage1_writer', totalTokens: 910_000 * k, requests: 180 * k },
      { agent: 'stage3_category', totalTokens: 278_000 * k, requests: 120 * k },
    ],
    topCostOperations: [
      { operation: 'write_article', estimatedCostUsd: 0.2402 * k, totalTokens: 910_000 * k, requests: 180 * k },
      { operation: 'fact_check', estimatedCostUsd: 0.0702 * k, totalTokens: 212_000 * k, requests: 64 * k },
    ],
    repeatedInputs: [{ inputHash: 'fx1a2b3c', operation: 'write_article', calls: 3 }],
    providers: [
      { provider: 'deepseek', requests: 230 * k, input: 960_000 * k, output: 230_000 * k, total: 1_190_000 * k, error: 5 * k },
      { provider: 'groq', requests: 140 * k, input: 210_000 * k, output: 44_000 * k, total: 254_000 * k, error: 3 * k },
      { provider: 'gemini', requests: 42 * k, input: 70_000 * k, output: 12_000 * k, total: 82_000 * k, error: 1 * k },
    ],
    savings: {
      cheapSuccessRequests: 120 * k,
      deepseekRequests: 230 * k,
      deepseekFallbackRequests: 12 * k,
      cheapSuccessRate: 0.68,
      fallbackRate: 0.05,
      estimatedDeepSeekCallsAvoided: 120 * k,
      estimatedSavingsUsd: null,
    },
    deepseekDrivers: [
      { agent: 'stage1_writer', requests: 180 * k, input: 720_000 * k, output: 190_000 * k, total: 910_000 * k, pctOfDeepSeek: 0.76, avgTokens: 5055 },
      { agent: 'fact_checker', requests: 50 * k, input: 160_000 * k, output: 40_000 * k, total: 200_000 * k, pctOfDeepSeek: 0.17, avgTokens: 4000 },
    ],
    potentialSavings: [{ agent: 'stage1_writer', currentTotal: 910_000 * k, p10: 91_000 * k, p25: 227_500 * k, p50: 455_000 * k, p75: 682_500 * k }],
    duplicateStage1Calls: { groups: 2 * k, extraCalls: 3 * k },
    repeatedStage1Inputs: {
      groups: 2 * k,
      extraCalls: 3 * k,
      extraTokens: 12_000 * k,
      byClass: {
        unchanged_quality_retry: { groups: 1 * k, extraCalls: 1 * k, extraTokens: 4_000 * k },
        continuation_repeat: REPEAT_BUCKET,
        provider_retry: { groups: 1 * k, extraCalls: 2 * k, extraTokens: 8_000 * k },
        cross_queue_duplicate: REPEAT_BUCKET,
        lease_reprocess: REPEAT_BUCKET,
        independent_manual: REPEAT_BUCKET,
        other: REPEAT_BUCKET,
      },
    },
    unchangedQualityRetrySuppression: { events: 4 * k, estimatedCallsAvoided: 4 * k, estimatedInputTokensAvoided: 16_000 * k, estimatedOutputTokensAvoided: 4_000 * k, estimatedTokensAvoided: 20_000 * k },
    stage3QualityRetryReuse: { reused: 6 * k, avoidedStage3Calls: 6 * k, estimatedAvoidedStage3Tokens: 13_000 * k, billedStage3Calls: 114 * k, newsCount: 58 * k, stage3CallsPerNews: 1.97 },
    stage3ClassifierOverlap: { both: 40 * k, stage3Only: 70 * k, classifierOnly: 10 * k, compared: 40 * k, exactAgreement: 33 * k, agreementRate: 0.825 },
    geminiFailureRate: 0.024,
    groqFailureRate: 0.021,
    geminiErrors: { rate_limit: 1 * k },
    groqErrors: { timeout: 2 * k, rate_limit: 1 * k },
    stage3CompactCanary: {
      control: { requests: 60 * k, avgInputTokens: 2300, avgOutputTokens: 150, avgLatencyMs: 1500, errorRate: 0.01 },
      compact: { requests: 60 * k, avgInputTokens: 1600, avgOutputTokens: 140, avgLatencyMs: 1200, errorRate: 0.012 },
      controlFallback: VARIANT_EMPTY,
      tokenSaving: { controlAvgInput: 2300, compactAvgInput: 1600, difference: 700, reductionPct: 0.304 },
      compactQuality: { comparablePairs: 40 * k, agree: 34 * k, disagree: 6 * k, agreementRate: 0.85, genericRate: 0.05 },
      controlQuality: AGREE_EMPTY,
    },
    stage1CostAnalysis: {
      newsCount: 58 * k,
      stage1Requests: 180 * k,
      callsPerNews: 3.1,
      tokensPerNews: 15_690,
      inputTokensPerNews: 12_400,
      outputTokensPerNews: 3_290,
      avgInputTokens: 4000,
      avgOutputTokens: 1055,
      maxCallsPerNews: 6,
      reasonCounts: { initial: 58 * k, continuation: 70 * k, quality_retry: 30 * k, provider_retry: 14 * k, pipeline_retry: 6 * k, unknown: 2 * k, total: 180 * k },
      reasonRates: { initial: 0.322, continuation: 0.389, quality_retry: 0.167, provider_retry: 0.078, pipeline_retry: 0.033, unknown: 0.011 },
      newsWithContinuation: 31 * k,
      newsWithQualityRetry: 14 * k,
      extraContinuationTokens: 280_000 * k,
      extraQualityRetryStage1Tokens: 120_000 * k,
      extraProviderRetryTokens: 56_000 * k,
      retryTokenShare: 0.5,
      retryTriggers: {
        body_too_short: 22 * k,
        incomplete_segment: 18 * k,
        title_incomplete: 4 * k,
        actual_truncation: 9 * k,
        schema_failure: 2 * k,
        draft: 6 * k,
        publish_score_low: 11 * k,
        category_confidence_zero: 3 * k,
        body_short: 5 * k,
        incomplete_content: 4 * k,
        short_body_quality: 1 * k,
      },
      qualityRetryDownstream: { extraStage3Calls: 6 * k, extraFactCheckerCalls: 4 * k, extraChiefEditorCalls: 2 * k },
      duplicate: { groups: 2 * k, extraCalls: 3 * k, extraTokens: 12_000 * k },
      promptParts: { avgSystemTokens: 900, avgSourceTokens: 2400, avgInstructionTokens: 600, avgOtherTokens: 100, sourceShare: 0.6, instructionShare: 0.15 },
      shadow: { requests: 0, successRate: null, avgInputTokens: null, avgOutputTokens: null, avgLatencyMs: null, providers: {} },
      productionVsShadow: { productionAvgInput: 4000, shadowAvgInput: null, productionAvgOutput: 1055, shadowAvgOutput: null, productionAvgLatencyMs: 8200, shadowAvgLatencyMs: null, inputReductionPct: null },
      projectedSavings: {
        p10: { tokens: 91_000 * k, usd: null },
        p25: { tokens: 227_500 * k, usd: null },
        p50: { tokens: 455_000 * k, usd: null },
        p100: { tokens: 910_000 * k, usd: null },
      },
    },
    stage1RetryOptimizationCanary: { enabled: false, control: RETRY_OPT_EMPTY, optimized: RETRY_OPT_EMPTY, estimatedTokensSaved: null, callDropPct: null, tokenDropPct: null },
    automaticAiCost: { crawlerUsd: 0.3011 * k, legacyUsd: 0.0402 * k, manualEditorUsd: 0.071 * k, crawlerRequests: 300 * k, legacyRequests: 40 * k, manualEditorRequests: 72 * k },
    pricingConfigured: true,
    telemetryEnabled: true,
    deepseekTokenWarningThreshold: 3_000_000,
  }
}

// ─── AI ekip ve görevler ─────────────────────────────────────────────────────

/** /admin/ai-org sayfasındaki yerel tiplerin aynası (sayfa tipleri dışa aktarmıyor). */
type AgentTreeNode = {
  id: string
  displayName: string
  roleLabel: string
  departmentLabel: string
  status: string
  managerAgentId?: string | null
  depth: number
  children: string[]
  territories: string[]
  autonomyLevel: number
}
type AgentRuntime = {
  roleLabel: string
  departmentLabel: string
  manager: { id: string; displayName: string; roleTemplateId: string } | null
  subordinates: Array<{ id: string; displayName: string; roleTemplateId: string; status: string }>
  canCommunicateWith: string[]
  allowedTaskTypes: string[]
  deniedTaskTypes: string[]
  escalationRules: string[]
  reportResultToAgentId?: string | null
}

const SMM_CITIES = ['canakkale', 'istanbul', 'ankara', 'izmir', 'bursa', 'antalya', 'trabzon', 'van'] as const
const LOCAL_CITIES = ['canakkale', 'izmir', 'erzurum'] as const

const AGENT_TREE: AgentTreeNode[] = [
  { id: 'eic', displayName: 'Genel Yayın Yönetmeni AI', roleLabel: 'Genel Yayın Yönetmeni', departmentLabel: 'Yönetim', status: 'active', managerAgentId: null, depth: 0, children: ['desk-gundem', 'desk-yerel', 'fact', 'seo'], territories: [], autonomyLevel: 3 },
  { id: 'desk-gundem', displayName: 'Gündem Masası AI', roleLabel: 'Masa Editörü', departmentLabel: 'Gündem', status: 'active', managerAgentId: 'eic', depth: 1, children: [], territories: [], autonomyLevel: 2 },
  { id: 'desk-yerel', displayName: 'Yerel Masalar AI', roleLabel: 'Masa Editörü', departmentLabel: 'Yerel', status: 'active', managerAgentId: 'eic', depth: 1, children: [...LOCAL_CITIES.map((c) => `local-${c}`), ...SMM_CITIES.map((c) => `smm-${c}`)], territories: [], autonomyLevel: 2 },
  { id: 'fact', displayName: 'Doğrulama AI', roleLabel: 'Fact Check', departmentLabel: 'Kalite', status: 'active', managerAgentId: 'eic', depth: 1, children: [], territories: [], autonomyLevel: 1 },
  { id: 'seo', displayName: 'SEO Editörü AI', roleLabel: 'SEO Editörü', departmentLabel: 'Dağıtım', status: 'paused', managerAgentId: 'eic', depth: 1, children: [], territories: [], autonomyLevel: 1 },
  ...LOCAL_CITIES.map((c, i): AgentTreeNode => ({ id: `local-${c}`, displayName: `Yerel Editör · ${c}`, roleLabel: 'Yerel Editör', departmentLabel: 'Yerel', status: i === 2 ? 'paused' : 'active', managerAgentId: 'desk-yerel', depth: 2, children: [], territories: [c], autonomyLevel: 1 })),
  ...SMM_CITIES.map((c, i): AgentTreeNode => ({ id: `smm-${c}`, displayName: `İl SMM · ${c}`, roleLabel: 'İl SMM', departmentLabel: 'Sosyal', status: i < 5 ? 'active' : 'inactive', managerAgentId: 'desk-yerel', depth: 2, children: [], territories: [c], autonomyLevel: 1 })),
]

const ROLE_TEMPLATE: Record<string, string> = { eic: 'editor-in-chief', 'desk-gundem': 'desk-editor', 'desk-yerel': 'desk-editor', fact: 'fact-checker', seo: 'seo-editor' }
const roleTemplateOf = (id: string) => ROLE_TEMPLATE[id] ?? (id.startsWith('smm-') ? 'city-smm' : 'local-editor')

const AGENTS_FLAT = AGENT_TREE.map((n) => ({ id: n.id, displayName: n.displayName, roleTemplateId: roleTemplateOf(n.id), status: n.status, territories: n.territories }))

function agentRuntime(id: string): AgentRuntime | null {
  const n = AGENT_TREE.find((a) => a.id === id)
  if (!n) return null
  const mgr = n.managerAgentId ? AGENT_TREE.find((a) => a.id === n.managerAgentId) ?? null : null
  return {
    roleLabel: n.roleLabel,
    departmentLabel: n.departmentLabel,
    manager: mgr ? { id: mgr.id, displayName: mgr.displayName, roleTemplateId: roleTemplateOf(mgr.id) } : null,
    subordinates: n.children.map((c) => AGENT_TREE.find((a) => a.id === c)).filter((a): a is AgentTreeNode => !!a).map((a) => ({ id: a.id, displayName: a.displayName, roleTemplateId: roleTemplateOf(a.id), status: a.status })),
    canCommunicateWith: mgr ? [mgr.id, ...n.children] : n.children,
    allowedTaskTypes: n.id.startsWith('smm-') ? ['SOCIAL_GENERATE'] : ['AI_WRITE', 'CATEGORY_EDIT', 'QUALITY_CHECK'],
    deniedTaskTypes: ['PUBLISH', 'SOCIAL_PUBLISH'],
    escalationRules: ['Hukuki risk → insan editör', 'Düşük güven (< 0,6) → üst ajan'],
    reportResultToAgentId: mgr?.id ?? null,
  }
}

function agentTask(i: number, p: Partial<AgentTask> & Pick<AgentTask, 'type' | 'status'>): AgentTask {
  return {
    id: `atfix${String(i).padStart(3, '0')}`,
    newsId: `fx-news-${String(i).padStart(3, '0')}`,
    createdByAgentId: 'eic',
    assignedAgentId: 'desk-gundem',
    priority: 'normal',
    confidence: 0.82,
    createdAt: T0 - i * 17 * MIN,
    updatedAt: T0 - i * 11 * MIN,
    ...p,
  }
}

const AGENT_TASKS: AgentTask[] = [
  agentTask(1, { type: 'AI_WRITE', status: 'PROCESSING', priority: 'high', startedAt: T0 - 4 * MIN, input: { title: 'Sahil yolunda yenileme çalışması başladı' } }),
  agentTask(2, { type: 'FACT_CHECK', status: 'NEEDS_HUMAN', priority: 'critical', assignedAgentId: 'fact', confidence: 0.41, input: { title: LONG_TITLE } }),
  agentTask(3, { type: 'CATEGORY_EDIT', status: 'COMPLETED', completedAt: T0 - 30 * MIN, confidence: 0.93 }),
  agentTask(4, { type: 'SEO', status: 'FAILED', assignedAgentId: 'seo', errorMessage: 'Model yanıtı boş döndü (fikstür)', confidence: null }),
  agentTask(5, { type: 'QUALITY_CHECK', status: 'PENDING', priority: 'low' }),
  agentTask(6, { type: 'SOCIAL_GENERATE', status: 'RETRYING', assignedAgentId: 'smm-canakkale' }),
  agentTask(7, { type: 'LEGAL_RISK', status: 'NEEDS_HUMAN', priority: 'high', confidence: 0.55 }),
  agentTask(8, { type: 'NEWS_VALUE', status: 'COMPLETED', completedAt: T0 - 2 * HOUR }),
  agentTask(9, { type: 'VISUAL', status: 'PENDING', newsId: null }),
]

function agentTaskCounts(tasks: AgentTask[]) {
  return {
    pending: tasks.filter((t) => t.status === 'PENDING' || t.status === 'RETRYING').length,
    processing: tasks.filter((t) => t.status === 'PROCESSING').length,
    needsHuman: tasks.filter((t) => t.status === 'NEEDS_HUMAN').length,
    failed: tasks.filter((t) => t.status === 'FAILED').length,
    completed: tasks.filter((t) => t.status === 'COMPLETED').length,
  }
}

// ─── Haber toplama (crawler) ─────────────────────────────────────────────────

const CRAWLER_DASHBOARD = {
  enabled: true,
  aiDispatchEnabled: false,
  postgres: true,
  activeSources: 46,
  sourcesDue: 7,
  urlsDiscovered: 3812,
  uniqueUrls: 3120,
  newUrls: 214,
  articlesFetched: 1904,
  extractionSuccess: 1786,
  extractionFailed: 118,
  lowQualityExcluded: 61,
  duplicatesRemoved: 402,
  aiRequests: 300,
  aiRequestsAvoided: 512,
  httpRequests: 4120,
  browserRequests: 0,
  lowConfidence: 37,
  degradedSources: 3,
  pausedSources: 2,
  windows: {
    '15dk': { articlesFetched: 22, successfulExtraction: 21, lowConfidence: 1, duplicates: 4 },
    '1sa': { articlesFetched: 96, successfulExtraction: 90, lowConfidence: 3, duplicates: 18 },
    '24sa': { articlesFetched: 1904, successfulExtraction: 1786, lowConfidence: 37, duplicates: 402 },
  },
  sources: [
    { name: 'Fikstür Yerel Gazete', status: 'ACTIVE', healthScore: 96, qualityTier: 'A' },
    { name: 'Fikstür Bölge Haber', status: 'ACTIVE', healthScore: 88, qualityTier: 'B' },
    { name: 'Fikstür Ajans Akışı', status: 'DEGRADED', healthScore: 54, qualityTier: 'B' },
    { name: 'Çok uzun adlı fikstür kaynak sitesi — il ve ilçe haberleri portalı', status: 'ACTIVE', healthScore: 79, qualityTier: 'C' },
    { name: 'Fikstür Spor Sitesi', status: 'PAUSED', healthScore: 0, qualityTier: 'C' },
    { name: 'Fikstür Ekonomi Bülteni', status: 'FAILING', healthScore: 12, qualityTier: 'D' },
  ],
  funnel: {
    rawArticles: 1904,
    uniqueEvents: 812,
    aiEligibleEvents: 140,
    watching: 230,
    rejected: 442,
    highPriority: 18,
    potentialArticleLevelAiJobs: 1786,
    uniqueEventCandidates: 812,
    aiEligibleEventJobs: 140,
    avoidedDuplicateEventJobs: 672,
    duplicateArticleJobsAvoided: 402,
    actualAiRequests: 300,
    multiSourceClusters: 96,
    aiCostUsd: 0.3011,
    estimatedCostLabel: 'tahmini',
  },
  articlesWithPrimaryImage: 1610,
  articlesWithoutImage: 294,
  imageCandidatesFound: 5120,
  imageCandidatesRejected: 1480,
  imageExtractionFailed: 22,
  legacyRssIngest: 'crawler',
  ingestionLanes: {
    crawler: 'açık',
    legacyRssDiscovery: 'crawler’a yönlendiriliyor',
    legacyDirectAi: 'kapalı',
    crawlerAiDispatch: 'kapalı',
    manualEditor: 'açık',
    last24h: { crawlerUrls: 3812, legacyRssUrls: 0, duplicates: 402, rawArticles: 1904, clusters: 812, automaticAiRequests: 300, unmappedLegacySources: 1, forwardedToCrawler: 12, legacyDirectAiBlocked: 0 },
    automaticAiCostUsd: { crawler: 0.3011, legacy: 0.0402, manualEditor: null },
  },
  editorial: {
    approvedForAi: 120,
    editorRejected: 64,
    archived: 210,
    inReview: 38,
    watching: 230,
    eligible: 140,
    aiWaiting: 9,
    highPriority: 18,
    breaking: 2,
    staleApproved: 3,
    olderThan24h: 41,
    rawArticles: 1904,
    uniqueEvents: 812,
    automaticAiRequests: 300,
    automaticAiCostUsd: 0.3011,
    actualAiCostUsd: 0.3011,
    estimatedCostLabel: 'tahmini',
    dispatchEnabled: false,
    pipeline: { discovered: 3812, rawArticles: 1904, clusters: 812, preAi: 140, editorApproved: 120, aiDispatch: 0 },
  },
  rebuild24h: { status: 'idle', statusTr: 'Beklemede', maintenanceMode: 'off', cutoffAt: null, rebuildStartedAt: null, discovered: 0, pending: 0, extracted: 0, failed: 0, events: 0, multiSource: 0, windowHours: 24 },
  freshness: {
    status: 'Güncel',
    reason: 'Son 15 dakikada yeni haber bulundu (fikstür)',
    sonHaberKesfi: iso(T0 - 2 * MIN),
    sonFullScrape: iso(T0 - 4 * MIN),
    sonKumeleme: iso(T0 - 6 * MIN),
    bekleyenUrl: 57,
    enEskiBekleyen: iso(T0 - 38 * MIN),
    son15dkYeniUrl: 31,
    son15dkFullScrape: 22,
    son15dkOlustanOlay: 9,
  },
}

/** RawArticlesPanel içindeki satır tipinin aynası (panel tipleri dışa aktarmıyor). */
type RawArticleRow = {
  id: string
  sourceId: string
  sourceName: string
  title: string | null
  countryCode: string | null
  city: string | null
  publishedAt: string | null
  fetchedAt: string | null
  wordCount: number | null
  extractionConfidence: number | null
  canonicalUrl: string | null
  originalUrl: string
  mainImageUrl: string | null
  isExactDuplicate: boolean
  qualityStatus: string
  editorialStatus: CrawlerEditorialStatus
  editorialNewsId: string | null
  aiSkipReason?: string | null
  clusterId: string | null
  clusterArticleCount?: number | null
  clusterUniqueSourceCount?: number | null
  clusterCategoryHint?: string | null
  clusterRealAgenda?: boolean
  articleBodyText?: string | null
  description?: string | null
  imageCandidateCount?: number | null
  imageRejectedCount?: number | null
  reviewMeta?: null
}

const RAW_SOURCES = [
  { sourceId: 'srcfix1', sourceName: 'Fikstür Yerel Gazete' },
  { sourceId: 'srcfix2', sourceName: 'Fikstür Bölge Haber' },
  { sourceId: 'srcfix3', sourceName: 'Fikstür Ajans Akışı' },
] as const

const RAW_SPECS: Array<[string | null, string | null, CrawlerEditorialStatus, string, Partial<RawArticleRow>]> = [
  ['Sahil yolunda yenileme çalışması başladı', 'Çanakkale', 'NEW', 'GOOD', { clusterArticleCount: 3, clusterUniqueSourceCount: 2, clusterCategoryHint: 'yerel', clusterRealAgenda: true }],
  [LONG_TITLE, 'Çanakkale', 'AI_CANDIDATE', 'GOOD', { clusterArticleCount: 5, clusterUniqueSourceCount: 3, clusterCategoryHint: 'gundem' }],
  ['Kar yağışı uyarısı: yüksek kesimlerde ulaşım aksayabilir', 'Erzurum', 'IN_REVIEW', 'PARTIAL', {}],
  ['Belediye meclisi bütçeyi onayladı', 'İzmir', 'PUBLISHED', 'GOOD', { editorialNewsId: 'fx-news-010' }],
  [null, null, 'NEW', 'EXTRACTION_FAILED', { wordCount: null, extractionConfidence: null }],
  ['Aynı haberin kopyası', 'Çanakkale', 'SKIPPED', 'GOOD', { isExactDuplicate: true, aiSkipReason: 'duplicate' }],
  ['Kısa içerikli duyuru', 'Bursa', 'REJECTED', 'TOO_SHORT', { wordCount: 42 }],
  ['Hasat şenliği hafta sonu yapılacak', 'Antalya', 'AI_QUEUED', 'GOOD', {}],
  ['Spor kulübünde yönetim değişikliği', 'Trabzon', 'ARCHIVED', 'LOW_CONFIDENCE', { extractionConfidence: 0.38 }],
  ['Okul servis ücretleri belirlendi', 'Ankara', 'DRAFT', 'GOOD', {}],
  ['Liman sahasında yeni düzenleme', 'İstanbul', 'AI_PROCESSING', 'GOOD', {}],
  ['Kütüphane hafta sonu da açık olacak', 'Van', 'NEW', 'GOOD', {}],
]

const RAW_ARTICLES: RawArticleRow[] = RAW_SPECS.map(([title, city, editorialStatus, qualityStatus, extra], i) => {
  const src = RAW_SOURCES[i % RAW_SOURCES.length]
  const id = `rafix${String(i + 1).padStart(4, '0')}`
  return {
    id,
    sourceId: src.sourceId,
    sourceName: src.sourceName,
    title,
    countryCode: 'TR',
    city,
    publishedAt: iso(T0 - (i + 1) * 23 * MIN),
    fetchedAt: iso(T0 - (i + 1) * 21 * MIN),
    wordCount: 180 + i * 37,
    extractionConfidence: 0.9,
    canonicalUrl: null,
    originalUrl: `https://ornek.invalid/haber/${id}`,
    mainImageUrl: null,
    isExactDuplicate: false,
    qualityStatus,
    editorialStatus,
    editorialNewsId: null,
    aiSkipReason: null,
    clusterId: `clfix${(i % 5) + 1}`,
    clusterArticleCount: 1,
    clusterUniqueSourceCount: 1,
    clusterCategoryHint: null,
    clusterRealAgenda: false,
    articleBodyText: title ? `${title}. Bu metin UI-OS fikstürü için uydurulmuş örnek haber gövdesidir.` : null,
    description: null,
    imageCandidateCount: i % 3,
    imageRejectedCount: i % 2,
    reviewMeta: null,
    ...extra,
  }
})

function rawArticlesList(search: URLSearchParams) {
  const pageSize = Math.max(1, Math.min(100, Number(search.get('pageSize')) || 25))
  const page = Math.max(1, Number(search.get('page')) || 1)
  const q = (search.get('search') ?? '').toLocaleLowerCase('tr-TR')
  const source = search.get('source')
  const rows = RAW_ARTICLES.filter((r) => (!q || (r.title ?? '').toLocaleLowerCase('tr-TR').includes(q)) && (!source || r.sourceId === source))
  const slice = rows.slice((page - 1) * pageSize, page * pageSize)
  const count = (s: CrawlerEditorialStatus[]) => RAW_ARTICLES.filter((r) => s.includes(r.editorialStatus)).length
  return {
    articles: slice,
    groups: RAW_SOURCES.map((s) => {
      const articles = slice.filter((r) => r.sourceId === s.sourceId)
      return { sourceId: s.sourceId, sourceName: s.sourceName, articleCount: articles.length, articles }
    }).filter((g) => g.articleCount > 0),
    total: rows.length,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(rows.length / pageSize)),
    summary: {
      total: RAW_ARTICLES.length,
      sourceCount: RAW_SOURCES.length,
      lastHour: 3,
      withImage: 0,
      withoutImage: RAW_ARTICLES.length,
      duplicates: RAW_ARTICLES.filter((r) => r.isExactDuplicate).length,
    },
    sources: RAW_SOURCES.map((s) => ({ ...s, articleCount: RAW_ARTICLES.filter((r) => r.sourceId === s.sourceId).length })),
    cities: [...new Set(RAW_ARTICLES.map((r) => r.city))].map((city) => ({ city, articleCount: RAW_ARTICLES.filter((r) => r.city === city).length })),
    categories: [
      { category: 'yerel', articleCount: 5 },
      { category: 'gundem', articleCount: 4 },
      { category: null, articleCount: 3 },
    ],
    queueCounts: {
      active: count(['NEW', 'IN_REVIEW', 'AI_CANDIDATE', 'DRAFT', 'EDITING']),
      published: count(['PUBLISHED']),
      review: count(['IN_REVIEW']),
      rejected: count(['REJECTED']),
      archived: count(['ARCHIVED']),
      aiQueue: count(['AI_QUEUED', 'AI_PROCESSING']),
      hiddenDuplicates: RAW_ARTICLES.filter((r) => r.isExactDuplicate).length,
    },
  }
}

// ─── Yayıncılar ─────────────────────────────────────────────────────────────

function publisher(i: number, p: Partial<Jsonify<PublisherRecord>> & Pick<Jsonify<PublisherRecord>, 'displayName' | 'verificationStatus' | 'status'>): Jsonify<PublisherRecord> {
  const slug = `fikstur-yayinci-${i}`
  return {
    id: `pubfix${i}`,
    name: p.displayName,
    slug,
    publisherType: 'LOCAL_MEDIA',
    description: null,
    logoUrl: null,
    coverImageUrl: null,
    websiteUrl: null,
    primaryDomain: `${slug}.invalid`,
    countryCode: 'TR',
    city: null,
    district: null,
    accentColorHex: null,
    claimedAt: null,
    verifiedAt: null,
    createdAt: iso(T0 - (i + 10) * DAY),
    updatedAt: iso(T0 - i * DAY),
    ...p,
  }
}

const PUBLISHERS: Array<Jsonify<PublisherRecord>> = [
  publisher(1, { displayName: 'Fikstür Yerel Gazete', status: 'ACTIVE', verificationStatus: 'VERIFIED', city: 'Çanakkale', claimedAt: iso(T0 - 20 * DAY), verifiedAt: iso(T0 - 18 * DAY) }),
  publisher(2, { displayName: 'Fikstür Bölge Haber', status: 'ACTIVE', verificationStatus: 'PENDING', city: 'İzmir', claimedAt: iso(T0 - 2 * DAY) }),
  publisher(3, { displayName: 'Fikstür Ajans Akışı', status: 'UNCLAIMED', verificationStatus: 'UNCLAIMED', publisherType: 'AGENCY' }),
  publisher(4, { displayName: 'Çok uzun adlı fikstür yayıncı — il ve ilçe haberleri, ekonomi ve spor portalı', status: 'UNCLAIMED', verificationStatus: 'UNCLAIMED', city: 'Erzurum' }),
  publisher(5, { displayName: 'Fikstür Dergi', status: 'INACTIVE', verificationStatus: 'REJECTED', publisherType: 'MAGAZINE', primaryDomain: null }),
  publisher(6, { displayName: 'Fikstür Spor Sitesi', status: 'SUSPENDED', verificationStatus: 'VERIFIED', city: 'Trabzon', verifiedAt: iso(T0 - 60 * DAY) }),
  publisher(7, { displayName: 'Fikstür Blog', status: 'UNCLAIMED', verificationStatus: 'UNCLAIMED', publisherType: 'BLOG', city: 'Van' }),
]

const PUBLISHER_FILTER: Record<string, Array<Jsonify<PublisherRecord>['verificationStatus']> | null> = {
  all: null,
  unclaimed: ['UNCLAIMED'],
  pending: ['PENDING'],
  verified: ['VERIFIED'],
  rejected: ['REJECTED'],
}

// ─── 81 il ayarları ─────────────────────────────────────────────────────────

function cityOps(citySlug: string): CityOpsSettings {
  const configured = ['canakkale', 'istanbul', 'izmir', 'ankara'].includes(citySlug)
  return {
    citySlug,
    active: configured,
    localEditorHumanId: null,
    localAiEditorId: configured ? `local-${citySlug}` : null,
    smmAgentId: configured ? `smm-${citySlug}` : null,
    seoTitle: configured ? `${citySlug} haberleri — fikstür SEO başlığı` : null,
    seoDescription: configured ? 'Fikstür açıklaması: ilin son dakika ve yerel haberleri.' : null,
    feedEnabled: configured,
    pushSegment: configured ? `city-${citySlug}` : null,
    adSlotIds: [],
    socialAccountIds: configured ? ['fx-acc-ig-1'] : [],
    matrixRules: configured
      ? [
          { match: { isBreaking: true }, priority: 'HIGH' },
          { match: { categoryId: 'spor' }, priority: 'LOW' },
          { match: { categoryId: 'magazin' }, priority: 'OFF' },
        ]
      : [],
    updatedAt: T0 - 3 * DAY,
    updatedBy: configured ? 'ui-os-fixture-uid' : null,
  }
}

// ─── Site ayarları ve sistem durumu ─────────────────────────────────────────

const SITE_SETTINGS: SiteSettings = {
  siteName: 'NaHaber (fikstür)',
  tagline: 'Dijital Gazete — Türkiye',
  description: 'UI-OS fikstür ortamı: bu değerler yerel test içindir ve kaydedilmez.',
  contactEmail: 'fixture@example.invalid',
  social: { x: '', facebook: '', instagram: '', youtube: '' },
  notificationsEnabled: false,
  analyticsEnabled: false,
  cmsFlags: {
    aiNewsroomEnabled: true,
    learningEngineEnabled: false,
    algorithmAgentEnabled: false,
    socialAutomationEnabled: false,
    autoPublishEnabled: false,
    pageBuilderEnabled: true,
    scopedRbacEnabled: true,
    smmNetworkEnabled: true,
    videoLibraryEnabled: true,
    mediaStudioEnabled: true,
  },
  updatedAt: T0 - 5 * DAY,
  updatedBy: 'ui-os-fixture-uid',
}

type HealthCheck = { id: string; label: string; status: 'HEALTHY' | 'DEGRADED' | 'DOWN' | 'UNKNOWN'; detail: string; href?: string }

const HEALTH_CHECKS: HealthCheck[] = [
  { id: 'db', label: 'Veritabanı', status: 'HEALTHY', detail: 'Fikstür: yanıt 38 ms' },
  { id: 'firestore', label: 'Firestore', status: 'UNKNOWN', detail: 'Fikstür ortamında bağlantı yok — ölçülmedi' },
  { id: 'ai', label: 'AI sağlayıcıları', status: 'DEGRADED', detail: 'Fikstür: bir sağlayıcıda gecikme (örnek)', href: '/admin/ai-usage' },
  { id: 'social', label: 'Sosyal hesaplar', status: 'DEGRADED', detail: 'Fikstür: 3 hesapta izin eksik (örnek)', href: '/admin/sosyal' },
  { id: 'queue', label: 'İş kuyruğu', status: 'HEALTHY', detail: 'Fikstür: 1 süren, 0 takılı iş' },
  { id: 'crawler', label: 'Haber toplama', status: 'HEALTHY', detail: 'Fikstür: son keşif 2 dk önce', href: '/admin/crawler' },
  { id: 'cron', label: 'Zamanlanmış görevler', status: 'DOWN', detail: 'Fikstür: bir görev 2 saattir çalışmadı (örnek)' },
]

const SMM_QUEUE = [
  { id: 'smmfix1', newsId: 'fx-news-001', citySlug: 'canakkale', platform: 'instagram', status: 'queued', createdAt: T0 - 5 * MIN, errorMessage: null },
  { id: 'smmfix2', newsId: 'fx-news-002', citySlug: 'izmir', platform: 'facebook', status: 'failed', createdAt: T0 - HOUR, errorMessage: 'İzin eksik (fikstür)' },
  { id: 'smmfix3', newsId: 'fx-news-003', citySlug: 'ankara', platform: 'x', status: 'published', createdAt: T0 - 3 * HOUR, errorMessage: null },
]

// ─── yol tablosu ─────────────────────────────────────────────────────────────

const AI_EDITOR_DETAIL = /^\/api\/admin\/ai-editors\/[^/]+$/

const aiEditor = (id: string, name: string, desk: string, categoryIds: string[], extra: Partial<AiEditorDocument> = {}): AiEditorDocument => ({
  id, authorUid: `ai-${id}`, name, slug: id, avatarUrl: null, coverUrl: null, title: `${desk} editörü`, shortBio: 'Fikstür editörü', bio: 'Yalnız yerel görsel test içindir.', columnName: null,
  primarySpecialization: desk, specializations: [desk], categoryIds, languages: ['tr'], status: 'active', isAI: true, verified: false,
  capabilities: { newsEnabled: true, columnEnabled: false, analysisEnabled: true, videoEnabled: false, seoEnabled: true, breakingEnabled: false, selfReviewEnabled: true, secondReviewEnabled: false, factCheckEnabled: true, memoryEnabled: true },
  publishPolicy: 'REQUIRES_APPROVAL', maxDailyNews: 40, maxDailyColumns: 1, maxDailyVideos: 0, modelAssignments: { news: { provider: 'deepseek', model: 'fikstur-model' } },
  preferredSourceIds: [], allowedSourceIds: [], desk, tone: 'Sade', version: 3, createdAt: T0 - 90 * DAY, updatedAt: T0 - 4 * DAY, joinDate: T0 - 90 * DAY, lastActiveAt: T0 - 2 * HOUR, createdBy: null, ...extra,
})
const AI_EDITORS: AiEditorDocument[] = [
  aiEditor('fikstur-editor', 'Fikstür Gündem', 'Gündem', ['gundem']),
  aiEditor('fikstur-spor', 'Fikstür Spor', 'Spor', ['spor']),
  aiEditor('fikstur-ekonomi', 'Fikstür Ekonomi', 'Ekonomi', ['ekonomi'], { status: 'disabled' }),
  ...LOCAL_CITIES.map((c) => aiEditor(`fikstur-yerel-${c}`, `Fikstür Yerel ${c}`, 'Yerel', ['yerel'], { citySlug: c, editorLayer: 'province' })),
]

const AGENT_DETAIL = /^\/api\/admin\/newsroom-agents\/[^/]+$/
const KURGU_PROJECT = /^\/api\/admin\/video\/projects\/[^/]+$/

/* AI Stüdyo: servisler, haklar ve işler örnektir; görseller stüdyonun kapak görselleridir. */
const aiKind = (...providers: Array<[id: string, name: string, ready: boolean, reason: string | null, model: string, left: number, limit: number, metric: string]>) => ({
  ready: providers.some((p) => p[2] || p[3] === 'QUOTA_EXHAUSTED'),
  reason: null,
  providers: providers.map(([id, name, ready, reason, model, remaining, limit, metric]) => ({ id, name, ready, reason, models: [model], quotas: [{ metric, period: 'DAY', limit, remaining }] })),
})
const aiJob = (id: string, type: string, title: string, minutes: number, outputs: Array<[path: string, kind: string, url: string]>, extra: Record<string, unknown> = {}) => ({
  id, type, title, status: 'hazir', progress: 1, message: null, error: null, createdAt: T0 - minutes * 60_000, createdBy: 'fixture', gpuSeconds: 0, madeBy: 'Örnek servis', input: { text: title },
  outputs: outputs.map(([path, kind]) => ({ path, kind, contentType: '' })), urls: outputs.map((o) => o[2]), ...extra,
})
const CLIP = '/reels/kartlar/gundem.mp4'
const kapak = (n: string) => `/media-studio/kapak/studyo-${n}.jpg`
const kart = (o: Partial<CardInfo> = {}): CardInfo => ({ ...cardInfo(EMPTY_CARD, T0), ...o })
const AI_STUDIO_CARD: CardView = {
  block: null,
  cards: { ses: kart({ last: { reason: '10 dakika boşta kaldı', usd: 0.14, at: T0 } }), gorsel: kart(), muzik: kart({ status: 'hazir', gpuName: 'RTX 3090', usdPerHr: 0.25, maxUsd: 1, spentUsd: 0.21, startedAt: Date.now() - 30 * 60_000, endsAt: Date.now() + 2.4 * 3_600_000 }), video: kart() },
}
const AI_STUDIO = {
  card: AI_STUDIO_CARD,
  configured: false, gpu: null, stopped: null, balance: null, presenterUrl: null, voices: [],
  avatars: [{ id: 'selin', name: 'Selin', look: 'Lacivert ceket', gender: 'kadin', url: kapak('avatar') }, { id: 'mert', name: 'Mert', look: 'Gri takım', gender: 'erkek', url: kapak('sunum') }],
  characters: [],
  skecCast: [{ id: 'a', name: 'Kemal Usta', look: 'mechanic', seed: 1, voiceId: null, tone: 'normal', preset: true }, { id: 'b', name: 'Nermin Teyze', look: 'neighbour', seed: 2, voiceId: null, tone: 'normal', preset: true }],
  freeEngine: {
    on: true, stock: true, voice: true, stockSources: [{ id: 'openverse', name: 'Openverse' }], paid: [],
    image: aiKind(['kapali-servis', 'Kapalı servis', false, 'PAID_FORBIDDEN', 'Ücretli model', 0, 0, 'USD'], ['cloudflare-workers-ai', 'Cloudflare', true, null, 'FLUX.2 klein 4B', 8200, 10000, 'NEURON'], ['agnes', 'Agnes AI', true, null, 'Image 2.5 Flash', 40, 50, 'IMAGE'], ['modal', 'Modal', true, null, 'FLUX.2 klein 4B', 26.4, 28, 'USD']),
    video: aiKind(['modal', 'Modal', true, null, 'Wan 2.2 5B', 26.4, 28, 'USD']),
    avatar: aiKind(), music: aiKind(), sfx: aiKind(), stt: aiKind(['groq', 'Groq', true, null, 'Whisper Large v3', 28800, 28800, 'AUDIO_SECOND']),
    upscaleImage: aiKind(), upscaleVideo: aiKind(),
  },
  jobs: [
    aiJob('j1', 'tts', 'Akşam bülteni açılışı', 12, [['o/ses.mp3', 'audio', CLIP]]),
    aiJob('j2', 'tts', 'Hava durumu, hafta sonu', 48, [['o/ses.mp3', 'audio', CLIP]]),
    aiJob('j3', 'muzik', 'Gece vapuru', 90, [['o/m.mp3', 'audio', CLIP]], { input: { text: 'sakin piyano', lyrics: 'x', musicKind: 'muzik' } }),
    aiJob('j4', 'image', 'Sahilde deniz feneri', 100, ['metg', 'ses', 'film'].map((n, i) => [`o/${i}.jpg`, 'image', kapak(n)] as [string, string, string]), { input: { text: 'x', size: 'yatay' } }),
    aiJob('j5', 'image', 'Eski çarşı', 130, ['skec', 'yuz'].map((n, i) => [`o/${i}.jpg`, 'image', kapak(n)] as [string, string, string]), { input: { text: 'x', size: 'dikey' } }),
    aiJob('j6', 'image', 'Kare kapak', 150, [['o/0.jpg', 'image', kapak('klon')]], { input: { text: 'x', size: 'kare' } }),
    aiJob('j7', 'kalite', 'Büyütülmüş liman görseli', 160, [['o/0.jpg', 'image', kapak('kalite')]]),
    aiJob('j8', 'kalite', 'Büyütülmüş meydan görseli', 190, [['o/0.jpg', 'image', kapak('metv')]]),
    aiJob('j11', 'video', 'Kıyıda dalgalar', 200, [['o/v.mp4', 'video', CLIP]], { input: { text: 'x', videoSize: 'dikey' } }),
    aiJob('j12', 'video', 'Şehir ışıkları', 220, [['o/v.mp4', 'video', '/reels/kartlar/yerel.mp4']], { input: { text: 'x', videoSize: 'dikey' } }),
    aiJob('j9', 'video', 'Boğazda gün doğumu', 1, [], { status: 'uretiliyor', progress: 0.42, urls: [] }),
    aiJob('j10', 'yazi', 'Basın toplantısı kaydı', 30, [['o/metin.txt', 'text', 'data:text/plain;charset=utf-8,Belediye%20ba%C5%9Fkan%C4%B1%20toplant%C4%B1da%20konu%C5%9Ftu.'], ['o/altyazi.srt', 'text', 'data:text/plain,1']]),
  ],
}

export const OPS_FIXTURE_ROUTES: FixtureRoute[] = [
  // Medya Merkezi · Kurgu
  { method: 'GET', path: '/api/admin/video/projects', note: 'Kurgu projeleri → /admin/video (Ana sayfa, Projeler)', respond: () => ({ json: { projects: EDIT_PROJECTS } }) },
  {
    method: 'GET',
    path: KURGU_PROJECT,
    note: 'Tek Kurgu projesi → Kurgu editörü',
    respond: ({ pathname }) => {
      const project = EDIT_PROJECTS.find((p) => p.id === pathname.split('/').pop())
      return project ? { json: { project } } : { status: 404, json: { error: 'Proje bulunamadı (fikstür)' } }
    },
  },
  ...blockWrites('/api/admin/video/projects', 'Kurgu proje oluşturma'),
  ...blockWrites(KURGU_PROJECT, 'Kurgu proje değişikliği / çizim'),
  { method: 'GET', path: '/api/admin/video/folders', note: 'Proje klasörleri → /admin/video', respond: () => ({ json: { state: FOLDERS } }) },
  ...blockWrites('/api/admin/video/folders', 'Klasör işlemleri'),

  // Video kütüphanesi
  {
    method: 'GET',
    path: '/api/admin/videos/library',
    note: 'Video kütüphanesi + içe aktarma kuyruğu → /admin/videos',
    respond: ({ search }) =>
      search.get('view') === 'jobs'
        ? { json: { jobs: LIBRARY_JOBS, importEnabled: false } }
        : { json: { items: LIBRARY_ITEMS, total: LIBRARY_ITEMS.length, importEnabled: false } },
  },
  ...blockWrites('/api/admin/videos/library', 'İnceleme / içe aktarma / yükleme'),

  // Karakterler ve ses klonları
  {
    method: 'GET',
    path: '/api/admin/characters',
    note: 'Karakterler → AvatarPanel, StartV2, sunucu seçici',
    respond: ({ search }) => {
      const st = search.get('status')
      const characters = st && st !== 'all' ? CHARACTERS.filter((c) => c.status === st) : CHARACTERS
      return { json: { characters, free: false } }
    },
  },
  ...blockWrites('/api/admin/characters', 'Karakter üretimi (AI)'),
  ...blockWrites(/^\/api\/admin\/characters\/[^/]+$/, 'Karakter işlemleri (AI)'),
  {
    method: 'GET',
    path: '/api/admin/ai-studio/voices',
    note: 'Ses klonları → Seslendirme ayarları / ses galerisi',
    respond: ({ search }) =>
      search.get('approved') === '1'
        ? { json: { voices: CLONE_VOICES.filter((v) => v.status === 'onayli').map((v) => ({ id: v.id, name: v.name, gender: v.gender, owner: v.consent.owner, previewUrl: null })) } }
        : { json: { configured: false, gpu: CLONE_GPU, voices: CLONE_VOICES } },
  },
  ...blockWrites('/api/admin/ai-studio/voices', 'Ses klonu oluşturma / test (GPU)'),
  {
    method: 'GET',
    path: '/api/admin/instructions',
    note: 'AI talimat setleri ve sürümleri (sahte metin) → /admin/ai-instructions',
    respond: ({ search }) => {
      const id = search.get('setId')
      const row = (setId: string, version: number, content: string, changelog: string | null) => ({ id: `${setId}__v${version}`, setId, version, content, changelog, createdAt: T0 - DAY })
      const base = 'Fikstür talimatı\nBaşlık en çok 90 karakter olsun.\nKaynağı yaz.'
      if (id && search.get('versions') === '1') {
        const rows = [row(id, 1, base, null), row(id, 2, `${base}\nSayıları kaynaktaki gibi yaz.`, 'Sayı kuralı eklendi (fikstür)')]
        // Genel sette v3 hazır ama etkin değil: ekran etkin v2'yi göstermeli
        return { json: { versions: id === 'global__default' ? [...rows, row(id, 3, base.replace('90', '80'), 'Başlık kısaldı (fikstür)')] : rows } }
      }
      const set = (setId: string, layer: string, title: string, scopeKey: string) => ({ id: setId, layer, title, scopeKey, status: 'active', activeVersionId: `${setId}__v2`, activeVersion: 2, createdAt: T0 - DAY, updatedAt: T0 - DAY })
      return { json: { sets: [set('global__default', 'global', 'Genel talimat (fikstür)', 'default'), set('department__spor', 'department', 'Spor masası (fikstür)', 'spor')] } }
    },
  },
  { method: 'GET', path: '/api/admin/ai-studio', note: 'AI Stüdyo durumu — ücretsiz motor açık, ekran kartı yok, örnek işler', respond: () => ({ json: AI_STUDIO }) },
  ...blockWrites('/api/admin/ai-studio', 'AI Stüdyo üretimi (GPU)'),

  // Görev Merkezi
  { method: 'GET', path: '/api/admin/gorev-merkezi', note: 'Üretim görevleri → /admin/gorev-merkezi, Medya Merkezi', respond: () => ({ json: { tasks: GOREV_TASKS } }) },
  ...blockWrites('/api/admin/gorev-merkezi', 'Görev işlemleri'),

  // AI maliyet
  {
    method: 'GET',
    path: '/api/admin/ai-usage',
    note: 'AI kullanım ve maliyet → /admin/ai-usage',
    respond: ({ search }) => {
      const r = search.get('range')
      return { json: aiUsage(r === '7d' || r === '30d' ? r : 'today') }
    },
  },

  // AI editörler
  { method: 'GET', path: '/api/admin/ai-editors', note: 'AI editör listesi', respond: () => ({ json: { success: true, editors: AI_EDITORS } }) },
  {
    method: 'GET',
    path: AI_EDITOR_DETAIL,
    note: 'Tek AI editör',
    respond: ({ pathname }) => {
      const editor = AI_EDITORS.find((e) => e.id === pathname.split('/').pop())
      if (!editor) return { status: 404, json: { error: 'Not found' } }
      const prompt = (promptType: 'core' | 'news', content: string): AiEditorPromptDocument => ({ id: `${editor.id}-${promptType}`, editorId: editor.id, promptType, version: 3, content, previousVersion: 2, changedBy: null, changedAt: T0 - 4 * DAY, changeReason: 'Fikstür', isActive: true })
      return { json: { success: true, editor, prompts: { core: prompt('core', 'Fikstür talimatı: kısa ve açık cümle kur. Kaynakta olmayan bilgi ekleme.'), news: prompt('news', 'Fikstür haber talimatı: ilk cümlede ne olduğunu söyle.') } } }
    },
  },
  ...blockWrites('/api/admin/ai-editors', 'AI editör kadrosu'),
  ...blockWrites(AI_EDITOR_DETAIL, 'AI editör değişikliği'),

  // AI ekip ve görevler
  {
    method: 'GET',
    path: '/api/admin/newsroom-agents',
    note: 'AI ekip ağacı → /admin/ai-org',
    respond: () => ({
      json: {
        tree: AGENT_TREE,
        agents: AGENTS_FLAT,
        counts: {
          total: AGENT_TREE.length,
          active: AGENT_TREE.filter((n) => n.status === 'active').length,
          smm: SMM_CITIES.length,
          local: LOCAL_CITIES.length,
        },
      },
    }),
  },
  {
    method: 'GET',
    path: AGENT_DETAIL,
    note: 'Ajan ayrıntısı → /admin/ai-org çekmece',
    respond: ({ pathname }) => {
      const runtime = agentRuntime(decodeURIComponent(pathname.split('/').pop() ?? ''))
      return runtime ? { json: { runtime } } : { status: 404, json: { error: 'Ajan bulunamadı (fikstür)' } }
    },
  },
  ...blockWrites('/api/admin/newsroom-agents', 'Ajan kurulumu / eşitleme'),
  ...blockWrites(AGENT_DETAIL, 'Ajan değişikliği'),
  {
    method: 'GET',
    path: '/api/admin/agent-tasks',
    note: 'AI görevleri → /admin/ai-tasks',
    respond: ({ search }) => {
      const limit = Number(search.get('limit')) || AGENT_TASKS.length
      return { json: { tasks: AGENT_TASKS.slice(0, limit), counts: agentTaskCounts(AGENT_TASKS) } }
    },
  },
  ...blockWrites('/api/admin/agent-tasks', 'Görev oluşturma / güncelleme'),

  // Haber toplama
  { method: 'GET', path: '/api/admin/crawler/dashboard', note: 'Haber toplama özeti → /admin/crawler', respond: () => ({ json: CRAWLER_DASHBOARD }) },
  {
    method: 'GET',
    path: '/api/admin/crawler/articles',
    note: 'Ham haberler listesi + ayrıntı (?id=) → /admin/crawler/raw-articles',
    respond: ({ search }) => {
      const id = search.get('id')
      if (id) {
        const article = RAW_ARTICLES.find((r) => r.id === id)
        return article ? { json: { article, media: [], mediaSummary: null } } : { status: 404, json: { error: 'Haber bulunamadı (fikstür)' } }
      }
      return { json: rawArticlesList(search) }
    },
  },
  ...blockWrites('/api/admin/crawler/articles/ai-publish', 'AI ile yazdır/yayınla'),
  ...blockWrites('/api/admin/crawler/articles/bulk', 'Toplu işlem'),
  ...blockWrites('/api/admin/crawler/editorial/open', 'Editörde aç (taslak oluşturur)'),

  // Yayıncılar
  {
    method: 'GET',
    path: '/api/admin/publishers',
    note: 'Yayıncı listesi → /admin/publishers',
    respond: ({ search }) => {
      const allow = PUBLISHER_FILTER[search.get('filter') ?? 'all'] ?? null
      const items = allow ? PUBLISHERS.filter((p) => allow.includes(p.verificationStatus)) : PUBLISHERS
      return { json: { items, total: items.length } }
    },
  },
  ...blockWrites('/api/admin/publishers/bootstrap', 'Kaynaklardan yayıncı oluşturma'),

  // 81 il
  {
    method: 'GET',
    path: '/api/admin/city-ops',
    note: 'İl ayarları → /admin/locations',
    respond: ({ search }) => {
      const city = search.get('city')
      return city ? { json: { settings: cityOps(city) } } : { status: 400, json: { error: 'city gerekli' } }
    },
  },
  ...blockWrites('/api/admin/city-ops', 'İl ayarı kaydetme'),

  // Site ayarları
  { method: 'GET', path: '/api/admin/site-settings', note: 'Site ayarları → /admin/settings', respond: () => ({ json: { settings: SITE_SETTINGS } }) },
  ...blockWrites('/api/admin/site-settings', 'Ayar kaydetme'),
  ...blockWrites('/api/admin/migrate/fix-timestamps', 'Veri taşıma'),
  ...blockWrites('/api/admin/migrate/backfill-published-at', 'Veri taşıma'),

  { method: 'GET', path: '/api/admin/ai-policy', note: 'Otomasyon durumu (salt okunur)', respond: () => ({ json: { crawlerAiDispatchEnabled: false, legacyDirectAiEnabled: false } }) },
  // Ziyaret toplama kapalıyken gerçek uç da sıfır döner; ekran bunu «—» gösterir
  { method: 'GET', path: '/api/admin/analytics', note: 'Analiz → telefon ve /admin/analytics', respond: () => ({ json: { totalViews: 0, uniqueVisitors: 0, sessions: 0, totalUsers: 12, totalPosts: 48, topPosts: [], period: '7d', dates: [], bounceRate: 0, averageDurationMs: 0, averageScrollDepth: 0, days: [], topPages: [], referrers: [], sources: [], countries: [], languages: [], browsers: [], timezones: [], devices: { mobile: 0, tablet: 0, desktop: 0 }, os: {}, recentVisits: [], vitals: [], meta: { hasDailyDocs: false, deviceRecords: 0 } } }) },

  // Sistem durumu ve eski SMM kuyruğu
  {
    method: 'GET',
    path: '/api/admin/os-ops',
    note: 'resource=health → /admin/system-health; resource=smm-queue → /admin/smm/queue',
    respond: ({ search }) => {
      const resource = search.get('resource')
      if (resource === 'health') return { json: { checks: HEALTH_CHECKS, at: T0 } }
      if (resource === 'smm-queue') {
        return {
          json: {
            items: SMM_QUEUE,
            counts: {
              queued: SMM_QUEUE.filter((q) => q.status === 'queued').length,
              failed: SMM_QUEUE.filter((q) => q.status === 'failed').length,
              published: SMM_QUEUE.filter((q) => q.status === 'published').length,
            },
          },
        }
      }
      return { status: 503, json: { error: `UI-OS fikstür: os-ops resource=${resource ?? '—'} tanımlı değil` } }
    },
  },
  ...blockWrites('/api/admin/os-ops', 'os-ops yazma'),
]
