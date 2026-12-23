/**
 * Hesap bazlı otomasyon uçtan uca: kural → reconcile → kuyruk → worker →
 * publishOneSocial → ledger → taklit Meta. Gerçek Meta / Firebase yok.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeFirestore } from '../accounts/testing/fakeFirestore'
import { cannedMetaResponse, type RecordedCall } from '../accounts/testing/fetchRecorder'

const h = vi.hoisted(() => ({
  db: null as unknown,
  users: {} as Record<string, { email: string }>,
}))
vi.mock('@/lib/firebase/admin', () => ({
  getAdminFirestore: () => h.db,
  getAdminAuth: () => ({
    verifyIdToken: async (t: string) => {
      const uid = t.replace(/^tok-/, '')
      if (!h.users[uid]) throw new Error('bad token')
      return { uid, email: h.users[uid].email }
    },
    getUser: async (uid: string) => {
      if (!h.users[uid]) throw new Error('nope')
      return { uid, email: h.users[uid].email, disabled: false }
    },
  }),
}))
vi.mock('@/lib/cmsSecrets.server', () => ({ isSuperAdminEmailServer: () => false, getBootstrapAdminUids: () => [] }))
vi.mock('@/services/metaAiRewriteService', () => ({
  rewriteForPlatform: vi.fn(async () => ({ enabled: false })),
  rewriteForSocial: vi.fn(async () => ({ enabled: false })),
  logAiRewrite: vi.fn(async () => {}),
}))
vi.mock('@/lib/social/aiSocialEditor', () => ({
  generateSocialContent: vi.fn(async () => ({
    headline: 'Antalya’da tramvay hattı açıldı',
    storySummary: 'Yeni hat 12 durakla şehir merkezini havalimanına bağlıyor.',
    caption: 'Yeni tramvay hattı 12 durakla şehir merkezini havalimanına bağlıyor.',
    hashtags: ['#Antalya'],
    altText: 'Tramvay',
  })),
}))
vi.mock('@/lib/social/carouselImages', () => ({
  buildSocialImagePayload: vi.fn(async () => ({ imageUrl: 'https://img.example/og.jpg', mode: 'single' })),
  materializeBrandedOgForPublish: vi.fn(async () => 'https://img.example/story.jpg'),
  resolveCarouselUrls: () => undefined,
}))
vi.mock('@/lib/social/tokenStore', () => ({
  getSocialTokens: vi.fn(async () => ({ fbToken: 'LEGACY_FB_TOKEN', igToken: 'LEGACY_IG_TOKEN' })),
  invalidateTokenCache: vi.fn(),
}))
vi.mock('@/lib/social/facebookCredentials', () => ({
  resolveFacebookCredentials: vi.fn(async () => ({
    mode: 'global', siteId: 'onyeditivi', pageId: '1001', accessToken: 'LEGACY_FB_TOKEN', appId: null, appName: 'Publisher', source: 'global',
  })),
}))
vi.mock('@/lib/social/facebookRateLimit', () => ({
  checkFacebookRateLimit: vi.fn(async () => ({ allowed: true })),
  recordFacebookPublish: vi.fn(async () => {}),
}))
vi.mock('@/lib/social/twitter', () => ({ publishToTwitter: vi.fn(async () => ({ success: false, error: 'x not configured' })) }))
vi.mock('@/services/newsDraftService', () => ({ ensurePublicNewsSlug: vi.fn(async () => 'antalya-tramvay') }))
vi.mock('sharp', () => ({ default: () => ({ metadata: async () => ({ width: 1200 }) }) }))
const reelJobs = vi.hoisted(() => ({ started: [] as string[] }))
vi.mock('@/lib/reels/reelJobs', () => ({
  reelJobId: (p: string[]) => p.join('_'),
  isReelJobId: () => true,
  readReelJob: async () => null,
  startReelJob: async (i: { jobId: string }) => {
    reelJobs.started.push(i.jobId)
    return { jobId: i.jobId, status: 'running', result: null, error: null, httpStatus: null }
  },
}))

import { publishOneSocial } from '../publishOneSocial'
import { buildEncryptedSecretRecord } from '../accounts/secretStore'
import { accountIdFor, requiredPermissionsFor, type SocialAccount } from '../accounts/types'
import { withLegacyPublishLock } from '../accounts/legacyLock'
import { createRule, setRuleEnabled, setLegacyHandoff, listRules } from './ruleStore'
import { runAutomationTick } from './worker'
import { claimDueJobs, enqueueJob, JOB_LEASE_MS, listAwaitingApproval, recoverExpiredLeases, resolveApprovalJob } from './jobs'
import type { AutomationRuleInput } from './types'
import { istanbulParts } from './limits'

let calls: RecordedCall[] = []
let logs: string[] = []
let failRule: ((url: string, method: string) => 'throw' | 'token' | 'rate' | null) | null = null
async function fakeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = String(input)
  const method = (init?.method ?? 'GET').toUpperCase()
  calls.push({ url, method, body: init?.body ? String(init.body) : '' })
  const f = failRule?.(url, method)
  if (f === 'throw') throw new TypeError('fetch failed')
  if (f === 'token') return new Response(JSON.stringify({ error: { message: 'Error validating access token', code: 190, error_subcode: 460 } }), { status: 400 })
  if (f === 'rate') return new Response(JSON.stringify({ error: { message: 'Application request limit reached', code: 4 } }), { status: 400 })
  return cannedMetaResponse(url, method)
}
const publishes = () => calls.filter((c) => /\/(media_publish|threads_publish|photos|photo_stories)$/.test(new URL(c.url).pathname) && c.method === 'POST')

let fs: FakeFirestore
const T0 = Date.now() - 10 * 60 * 1000
const SECRETS = ['IGAA_TOKEN_A', 'EAAG_PAGE_ONY', 'THQ_TOKEN_A', 'LEGACY_FB_TOKEN', 'LEGACY_IG_TOKEN', 'LEGACY_TH_TOKEN']

function account(over: Partial<SocialAccount> & Pick<SocialAccount, 'platform' | 'externalId' | 'connectionMethod'>): SocialAccount {
  const platformPart =
    over.platform === 'facebook'
      ? { facebook: { pageId: over.externalId } }
      : over.platform === 'instagram'
        ? { instagram: { igUserId: over.externalId, linkedFacebookPageId: null } }
        : { threads: { threadsUserId: over.externalId } }
  return {
    id: accountIdFor(over.platform, over.externalId),
    displayName: 'Test',
    username: null,
    ownership: { citySlug: 'antalya', publisherId: null },
    status: 'active',
    statusReason: null,
    connectedBy: 'admin1',
    connectedAt: T0,
    createdAt: T0,
    updatedAt: T0,
    updatedBy: 'admin1',
    tokenExpiresAt: null,
    tokenExpiryVerified: true,
    grantedPermissions: [...requiredPermissionsFor(over.platform, over.connectionMethod)],
    permissionsVerifiedAt: T0,
    platformAccountType: over.platform === 'instagram' ? 'BUSINESS' : null,
    ...platformPart,
    ...over,
  } as SocialAccount
}
async function seed(a: SocialAccount, token: string, type: 'facebook_page' | 'instagram_user' | 'threads_user') {
  await fs.collection('socialAccounts').doc(a.id).set({ ...a })
  await fs.collection('socialAccountSecrets').doc(a.id).set({ ...(await buildEncryptedSecretRecord(token, type)) })
}
const IG_ANTALYA = account({ platform: 'instagram', externalId: '7771', connectionMethod: 'instagram_login' })
// Onyeditivi'nin legacy FB sayfası (1001) aynı dış hesap — resmî bağlantıyla da bağlı.
const FB_ONY = account({ platform: 'facebook', externalId: '1001', connectionMethod: 'facebook_login', ownership: { citySlug: 'canakkale', publisherId: null } })

async function seedNews(id: string, over: Record<string, unknown> = {}) {
  await fs.collection('news').doc(id).set({
    title: `Antalya’da yeni tramvay hattı hizmete açıldı ${id}`,
    spot: 'Yeni hat 12 durakla şehir merkezini havalimanına bağlıyor ve günde 40 bin yolcu taşıyacak.',
    content: 'Antalya Büyükşehir Belediyesi yeni tramvay hattını hizmete açtı. Hat 12 duraktan oluşuyor ve günlük 40 bin yolcu kapasitesine sahip.',
    citySlug: 'antalya',
    cityName: 'Antalya',
    categoryId: 'yerel-gundem',
    thumbnail: 'https://img.example/cover.jpg',
    slug: `antalya-tramvay-${id}`,
    status: 'published',
    publishedAt: T0 + 60_000,
    ...over,
  })
}

function ruleInput(over: Partial<AutomationRuleInput> = {}): AutomationRuleInput {
  return {
    name: 'Antalya yerel',
    accountId: IG_ANTALYA.id,
    geo: { kind: 'provinces', citySlugs: ['antalya'] },
    categoryIds: ['yerel-gundem', 'yerel-asayis'],
    allCategories: false,
    featuredMode: 'categories_only',
    featuredKind: 'either',
    formats: ['post'],
    dailyLimit: 10,
    minIntervalMinutes: 5,
    quietHours: null,
    ...over,
  }
}

async function enabledRule(over: Partial<AutomationRuleInput> = {}, at = T0) {
  const c = await createRule(ruleInput(over), 'admin1', at)
  if (!c.ok) throw new Error(c.message)
  const e = await setRuleEnabled(c.rule.id, true, 'admin1', at)
  if (!e.ok) throw new Error(e.message)
  return e.rule
}

const job = (newsId: string, accountId = IG_ANTALYA.id, format = 'post') => fs.store.get(`smmQueue/auto__${newsId}__${accountId}__${format}`) as Record<string, unknown> | undefined
let clock = Date.now()
const tick = (publish?: typeof publishOneSocial) => runAutomationTick({ now: () => clock, ...(publish ? { publish } : {}) })

beforeEach(async () => {
  fs = new FakeFirestore()
  h.db = fs
  h.users = { admin1: { email: 'me@nahaber.com' }, editor1: { email: 'ed@nahaber.com' }, scoped1: { email: 'il@nahaber.com' } }
  await fs.collection('users').doc('admin1').set({ role: 'managing_editor' })
  await fs.collection('users').doc('editor1').set({ role: 'editor' })
  await fs.collection('users').doc('scoped1').set({ role: 'managing_editor', cmsScope: { kind: 'city', citySlugs: ['antalya'] } })
  process.env.SECRET_ENCRYPTION_KEY = 'e'.repeat(64)
  process.env.NEXT_PUBLIC_APP_URL = 'https://www.nahaber.com'
  process.env.INSTAGRAM_BUSINESS_ID = '2001'
  process.env.THREADS_USER_ID = '3001'
  process.env.THREADS_ACCESS_TOKEN = 'LEGACY_TH_TOKEN'
  delete process.env.SOCIAL_TEST_MODE
  delete process.env.VERCEL_ENV
  await seed(IG_ANTALYA, 'IGAA_TOKEN_A', 'instagram_user')
  await seed(FB_ONY, 'EAAG_PAGE_ONY', 'facebook_page')
  clock = Date.now()
  calls = []
  logs = []
  failRule = null
  vi.stubGlobal('fetch', fakeFetch)
  vi.stubGlobal('setTimeout', ((fn: () => void) => { fn(); return 0 }) as unknown as typeof setTimeout)
  for (const lvl of ['log', 'warn', 'error', 'info'] as const) {
    vi.spyOn(console, lvl).mockImplementation((...a: unknown[]) => {
      logs.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '))
    })
  }
})

afterEach(() => {
  for (const [path, doc] of fs.store) {
    const raw = JSON.stringify(doc)
    for (const s of SECRETS) expect(raw, `firestore plaintext ${s} in ${path}`).not.toContain(s)
  }
  for (const s of SECRETS) expect(logs.join('\n'), `log leak ${s}`).not.toContain(s)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('kurallar kapalı teslim edilir', () => {
  it('yeni kural kapalı oluşur; açık kural yokken worker haber taramaz', async () => {
    const c = await createRule(ruleInput(), 'admin1', T0)
    expect(c.ok && c.rule.enabled).toBe(false)
    await seedNews('n1')
    await tick() // ilk çalışma: tek seferlik sosyal etkileşim geçmiş kontrolü (sunucu örneği başına bir kez)
    const readsBefore = fs.reads
    const r = await tick()
    expect(r.reconcile?.ran).toBe(false)
    expect(publishes()).toHaveLength(0)
    // boşta: kural sorgusu + vadesi gelen iş + süresi dolan kira (3 küçük sorgu), haber taraması yok
    // + 2 token-expiry sorgusu + 1 sosyal etkileşim kuyruğu sorgusu (yalnız vadesi gelen satırlar)
    // + 2 sosyal gelen kutusu kuyruğu sorgusu (yorum + DM; 30 dakikalık bakım turu ilk çalışmada yapıldı)
    expect(fs.reads - readsBefore).toBeLessThanOrEqual(8)
    expect(job('n1')).toBeUndefined()
  })

  it('yayın izni olmayan / yeniden bağlantı bekleyen hesapta kural açılamaz', async () => {
    await fs.collection('socialAccounts').doc(IG_ANTALYA.id).update({ status: 'needs_reauth' })
    const c = await createRule(ruleInput(), 'admin1', T0)
    if (!c.ok) throw new Error('create')
    const e = await setRuleEnabled(c.rule.id, true, 'admin1', T0)
    expect(e.ok).toBe(false)
  })

  it('desteklenmeyen biçim reddedilir (Threads hikâye yok)', async () => {
    const th = account({ platform: 'threads', externalId: '8881', connectionMethod: 'threads_oauth' })
    await seed(th, 'THQ_TOKEN_A', 'threads_user')
    const c = await createRule(ruleInput({ accountId: th.id, formats: ['story'] }), 'admin1', T0)
    expect(c.ok).toBe(false)
  })
})

describe('eşleşme → iş → yayın', () => {
  it('Antalya haberi Antalya hesabına tek kez gider; Ankara ve kural öncesi haber gitmez', async () => {
    await enabledRule()
    await seedNews('n1')
    await seedNews('n2', { citySlug: 'ankara', cityName: 'Ankara' })
    await seedNews('n0', { publishedAt: T0 - 60_000 })
    const r = await tick()
    expect(r.reconcile?.enqueued).toBe(1)
    expect(job('n2')).toBeUndefined()
    expect(job('n0')).toBeUndefined()
    expect(job('n1')).toMatchObject({ status: 'published', kind: 'account_automation' })
    expect(publishes()).toHaveLength(1)
    expect(publishes()[0].url).toContain('/7771/media_publish')
    expect(fs.store.get(`socialPublishRecords/n1__${IG_ANTALYA.id}__post`)).toMatchObject({ status: 'succeeded', lastTrigger: 'automation' })
    // Onyeditivi alanları başka hesabın yayınıyla doldurulmaz
    expect((fs.store.get('news/n1') as Record<string, unknown>).instagramMediaId).toBeUndefined()
    // Tekrar tick: yeni iş / yeni yayın yok
    clock += 10 * 60_000
    await tick()
    expect(publishes()).toHaveLength(1)
  })

  it('aynı hesaba iki kural eşleşse de tek iş, tek gönderi', async () => {
    const a = await enabledRule()
    const b = await enabledRule({ name: 'Antalya hepsi', categoryIds: [], allCategories: true })
    await seedNews('n1')
    await tick()
    expect(job('n1')?.ruleIds).toEqual([a.id, b.id])
    expect(publishes()).toHaveLength(1)
  })

  it('otomasyon AI metin üretmez', async () => {
    const ai = await import('@/lib/social/aiSocialEditor')
    await enabledRule()
    await seedNews('n1')
    await tick()
    expect(ai.generateSocialContent).not.toHaveBeenCalled()
  })

  it('harici kaynak kuyruğa girmez; NaHaber’in videolu haberi girer', async () => {
    await enabledRule()
    await seedNews('n1', { sourceUrl: 'https://baska-site.com/haber' })
    await seedNews('n2', { hasVideo: true })
    await tick()
    expect(job('n1')).toBeUndefined()
    expect(job('n2')).toBeDefined()
  })
})

describe('eşzamanlılık: manuel + otomasyon + legacy tek gönderi', () => {
  it('worker ile manuel paylaşım aynı anda → platformda tek gönderi', async () => {
    await enabledRule()
    await seedNews('n1')
    const [, manual] = await Promise.all([
      tick(),
      publishOneSocial('n1', { mode: 'post', manual: true, actorUid: 'admin1', targets: { instagram: IG_ANTALYA.id }, overrides: { platforms: { facebook: false, instagram: true, threads: false, twitter: false } } }),
    ])
    expect(publishes()).toHaveLength(1)
    expect(manual).toBeDefined()
    expect(['published', 'queued']).toContain(job('n1')?.status)
  })

  it('iki worker aynı işi alamaz', async () => {
    await enabledRule()
    await seedNews('n1')
    await enqueueJob({ newsId: 'n1', accountId: IG_ANTALYA.id, platform: 'instagram', format: 'post', ruleIds: ['x'], citySlug: 'antalya', newsTitle: 't', dueAt: clock, now: clock })
    const [a, b] = await Promise.all([claimDueJobs(clock, 3), claimDueJobs(clock, 3)])
    expect(a.length + b.length).toBe(1)
  })

  it('legacy cron ile otomasyon aynı Onyeditivi hesabına → tek gönderi (ortak kilit)', async () => {
    await enabledRule({ accountId: FB_ONY.id, geo: { kind: 'provinces', citySlugs: ['antalya'] } })
    await seedNews('n1')
    const legacy = withLegacyPublishLock({ platform: 'facebook', format: 'post', newsId: 'n1', options: { trigger: 'cron' } }, async () => {
      calls.push({ url: 'https://graph.facebook.com/v25.0/1001/photos', method: 'POST', body: '' })
      return { success: true, platformId: 'fb-post-legacy' }
    })
    await Promise.all([tick(), legacy])
    expect(publishes()).toHaveLength(1)
  })
})

describe('legacy devri', () => {
  it('devredilen hesapta eski otomatik yol (cron/after) yayın yapmaz; manuel legacy yapar', async () => {
    const h1 = await setLegacyHandoff(FB_ONY.id, true, 'admin1', clock)
    expect(h1.ok).toBe(true)
    await seedNews('n1')
    let ran = 0
    const run = async () => { ran++; return { success: true, platformId: 'fb-x' } }
    const cron = await withLegacyPublishLock({ platform: 'facebook', format: 'post', newsId: 'n1', options: { trigger: 'cron' } }, run)
    const after = await withLegacyPublishLock({ platform: 'facebook', format: 'post', newsId: 'n1', options: { trigger: 'after' } }, run)
    expect(cron.code).toBe('legacy_handed_off')
    expect(after.code).toBe('legacy_handed_off')
    expect(ran).toBe(0)
    const manual = await withLegacyPublishLock({ platform: 'facebook', format: 'post', newsId: 'n1', options: { trigger: 'composer' } }, run)
    expect(manual.success).toBe(true)
    expect(ran).toBe(1)
    // geri alma → eski davranış
    await setLegacyHandoff(FB_ONY.id, false, 'admin1', clock)
    const cron2 = await withLegacyPublishLock({ platform: 'facebook', format: 'story', newsId: 'n1', options: { trigger: 'cron' } }, run)
    expect(cron2.success).toBe(true)
  })

  it('devir kaydı yokken eski davranış aynen sürer', async () => {
    await seedNews('n1')
    const r = await withLegacyPublishLock({ platform: 'facebook', format: 'post', newsId: 'n1', options: { trigger: 'cron' } }, async () => ({ success: true, platformId: 'fb-1' }))
    expect(r.success).toBe(true)
  })

  it('eski (legacy) kayıt devredilemez', async () => {
    const leg = account({ platform: 'threads', externalId: '3001', connectionMethod: 'legacy' })
    await fs.collection('socialAccounts').doc(leg.id).set({ ...leg })
    const r = await setLegacyHandoff(leg.id, true, 'admin1', clock)
    expect(r.ok).toBe(false)
  })
})

describe('iptal, sınırlar, hatalar', () => {
  it('kural kapatılınca bekleyen işler iptal edilir; yayımlanmış gönderiye dokunulmaz', async () => {
    const r = await enabledRule()
    await seedNews('n1')
    await enqueueJob({ newsId: 'n1', accountId: IG_ANTALYA.id, platform: 'instagram', format: 'post', ruleIds: [r.id], citySlug: 'antalya', newsTitle: 't', dueAt: clock + 3600_000, now: clock })
    const off = await setRuleEnabled(r.id, false, 'admin1', clock)
    expect(off.ok && off.cancelledJobs).toBe(1)
    expect(job('n1')).toMatchObject({ status: 'cancelled', errorCode: 'rule_disabled', autoDueAt: null })
    expect(publishes()).toHaveLength(0)
  })

  it('haber kaldırılınca / hesap duraklatılınca yayın öncesi kontrol iptal eder', async () => {
    await enabledRule()
    await seedNews('n1', { status: 'archived', publishedAt: null })
    await enqueueJob({ newsId: 'n1', accountId: IG_ANTALYA.id, platform: 'instagram', format: 'post', ruleIds: ['r'], citySlug: 'antalya', newsTitle: 't', dueAt: clock, now: clock })
    await tick()
    expect(job('n1')).toMatchObject({ status: 'cancelled', errorCode: 'news_unpublished' })
    await seedNews('n2')
    // n2 imleçten önce kaldı (bilerek) — iş doğrudan kuyruğa konur
    await enqueueJob({ newsId: 'n2', accountId: IG_ANTALYA.id, platform: 'instagram', format: 'post', ruleIds: ['r'], citySlug: 'antalya', newsTitle: 't', dueAt: clock, now: clock })
    await fs.collection('socialAccounts').doc(IG_ANTALYA.id).update({ status: 'paused' })
    await tick()
    expect(job('n2')).toMatchObject({ status: 'cancelled', errorCode: 'status_paused' })
    expect(publishes()).toHaveLength(0)
  })

  it('günlük sınır ve paylaşım aralığı uygulanır', async () => {
    await enabledRule({ dailyLimit: 1, minIntervalMinutes: 5 })
    await seedNews('n1')
    await seedNews('n2', { publishedAt: T0 + 70_000 })
    await tick()
    expect(publishes()).toHaveLength(1)
    const statuses = [job('n1')?.status, job('n2')?.status].sort()
    // ikinci iş: ya aralık nedeniyle ertelendi ya da günlük sınırda atlandı — asla yayımlanmadı
    expect(statuses).toContain('published')
    const second = job('n1')?.status === 'published' ? job('n2') : job('n1')
    expect(['queued', 'skipped']).toContain(second?.status)
    clock += 10 * 60_000
    await tick()
    expect(publishes()).toHaveLength(1)
    const s2 = job('n1')?.status === 'published' ? job('n2') : job('n1')
    expect(s2).toMatchObject({ status: 'skipped', errorCode: 'daily_limit' })
  })

  it('otomatik video: hesap başına günde en fazla 5 (kural sınırı daha yüksek olsa da)', async () => {
    await enabledRule({ formats: ['reel'], dailyLimit: 20, minIntervalMinutes: 0 })
    for (let i = 1; i <= 7; i++) await seedNews(`v${i}`, { publishedAt: T0 + i * 1000 })
    const fake = (async (newsId: string) => ({ ok: true, newsId, skipped: false, reel: { attempted: true, instagram: { success: true, platformId: `m_${newsId}` } } })) as unknown as typeof publishOneSocial
    for (let k = 0; k < 4; k++) await tick(fake)
    const st = Array.from({ length: 7 }, (_, i) => job(`v${i + 1}`, IG_ANTALYA.id, 'reel'))
    expect(st.filter((j) => j?.status === 'published')).toHaveLength(5)
    expect(st.filter((j) => j?.status === 'skipped' && j?.errorCode === 'video_daily_limit')).toHaveLength(2)
  })

  it('sessiz saatte iş ertelenir (deneme sayılmaz), saat bitince yayımlanır', async () => {
    const { hour } = istanbulParts(clock)
    await enabledRule({ quietHours: { startHour: hour, endHour: (hour + 1) % 24 } })
    await seedNews('n1')
    await tick()
    const j = job('n1')!
    expect(j).toMatchObject({ status: 'queued', errorCode: 'quiet_hours', attempts: 0 })
    expect(publishes()).toHaveLength(0)
    clock = j.autoDueAt as number
    await tick()
    expect(job('n1')?.status).toBe('published')
  })

  it('sessiz saat haberi 12 saatten fazla bekletecekse paylaşılmaz (eski haber)', async () => {
    const { hour } = istanbulParts(clock)
    await enabledRule({ quietHours: { startHour: hour, endHour: (hour + 23) % 24 } })
    await seedNews('n1')
    await tick()
    expect(job('n1')).toMatchObject({ status: 'skipped', errorCode: 'stale' })
  })

  it('yetki iptali (190) → hesap yeniden bağlantı bekler, iş başarısız, kuyruk durur', async () => {
    await enabledRule()
    await seedNews('n1')
    failRule = (url) => (url.includes('/7771/media') ? 'token' : null)
    await tick()
    expect(job('n1')).toMatchObject({ status: 'failed', errorCode: 'token_invalid' })
    expect(fs.store.get(`socialAccounts/${IG_ANTALYA.id}`)).toMatchObject({ status: 'needs_reauth' })
    expect(fs.store.get(`socialAutomationCounters/${IG_ANTALYA.id}`)).toMatchObject({ count: 0 })
  })

  it('hız sınırı → sınırlı gecikmeli yeniden deneme', async () => {
    await enabledRule()
    await seedNews('n1')
    failRule = (url) => (url.includes('/7771/media') ? 'rate' : null)
    await tick()
    expect(job('n1')).toMatchObject({ status: 'queued', errorCode: 'rate_limited' })
    expect((job('n1')!.autoDueAt as number) > clock).toBe(true)
  })

  it('belirsiz sonuç otomatik tekrar edilmez', async () => {
    await enabledRule()
    await seedNews('n1')
    failRule = (url, m) => (url.includes('/media_publish') && m === 'POST' ? 'throw' : null)
    await tick()
    expect(job('n1')?.status).toBe('uncertain')
    const n = publishes().length
    failRule = null
    clock += 60 * 60_000
    await tick()
    expect(publishes().length).toBe(n)
    expect(job('n1')?.status).toBe('uncertain')
  })

  it('elle paylaşım belirsiz kaldıysa bekleyen otomasyon işi ikinci gönderim yapmaz; «yayınlandı» doğrulanınca da yapmaz', async () => {
    await enabledRule()
    await seedNews('n1')
    failRule = (url, m) => (url.includes('/media_publish') && m === 'POST' ? 'throw' : null)
    await publishOneSocial('n1', { mode: 'post', manual: true, actorUid: 'admin1', targets: { instagram: IG_ANTALYA.id }, overrides: { platforms: { facebook: false, instagram: true, threads: false, twitter: false } } })
    const rec = `socialPublishRecords/n1__${IG_ANTALYA.id}__post`
    expect((fs.store.get(rec) as { status: string }).status).toBe('uncertain')
    const n = publishes().length
    expect(n).toBe(1)
    failRule = null
    await tick()
    expect(job('n1')?.status).toBe('uncertain')
    expect(publishes()).toHaveLength(n)
    // yönetici platformda doğruladı: kayıt kapanır; bekleyen/yeni çalışan yine göndermez
    await fs.collection('socialPublishRecords').doc(`n1__${IG_ANTALYA.id}__post`).set({ ...(fs.store.get(rec) as object), status: 'succeeded', externalPostId: 'ig-1' })
    await fs.collection('smmQueue').doc(`auto__n1__${IG_ANTALYA.id}__post`).set({ ...job('n1'), status: 'queued', autoDueAt: clock })
    clock += 60 * 60_000
    await tick()
    expect(publishes()).toHaveLength(n)
    expect(job('n1')?.status).toBe('published')
  })

  it('kira süresi dolan iş: ledger yoksa yeniden kuyruğa, ledger "publishing" ise belirsiz', async () => {
    await seedNews('n1')
    await seedNews('n2')
    for (const id of ['n1', 'n2']) {
      await enqueueJob({ newsId: id, accountId: IG_ANTALYA.id, platform: 'instagram', format: 'post', ruleIds: ['r'], citySlug: 'antalya', newsTitle: 't', dueAt: clock, now: clock })
    }
    const claimed = await claimDueJobs(clock, 5)
    expect(claimed).toHaveLength(2)
    await fs.collection('socialPublishRecords').doc(`n2__${IG_ANTALYA.id}__post`).set({ status: 'publishing', attemptId: 'a', leaseUntil: clock })
    const later = clock + JOB_LEASE_MS + 1
    const n = await recoverExpiredLeases(later, async (j) => {
      const s = fs.store.get(`socialPublishRecords/${j.newsId}__${j.accountId}__${j.format}`) as { status: string } | undefined
      return s ? { status: s.status, externalPostId: null } : null
    })
    expect(n).toBe(2)
    expect(job('n1')?.status).toBe('queued')
    expect(job('n2')?.status).toBe('uncertain')
  })

  it('test (preview) ortamında worker hiçbir şey yapmaz', async () => {
    process.env.SOCIAL_TEST_MODE = '1'
    await enabledRule()
    await seedNews('n1')
    const r = await tick()
    expect(r.skipped).toBe('test_mode')
    expect(publishes()).toHaveLength(0)
    delete process.env.SOCIAL_TEST_MODE
  })

  it('otomasyon çağrısı tek hedef / tek platform dışında reddedilir', async () => {
    await seedNews('n1')
    const r = await publishOneSocial('n1', {
      mode: 'post',
      actorUid: 'system:social-automation',
      automation: { jobId: 'j', attemptId: 'a' },
      targets: { instagram: IG_ANTALYA.id, facebook: FB_ONY.id },
      overrides: { platforms: { facebook: true, instagram: true, threads: false, twitter: false } },
    })
    expect(r.skipped).toBe(true)
    expect(publishes()).toHaveLength(0)
    expect((await listRules()).length).toBe(0)
  })
})

describe('yönetim API’leri (merkez yönetici)', () => {
  const ORIGIN = 'https://www.nahaber.com'
  const req = (path: string, uid: string | null, init: { method?: string; body?: unknown } = {}) =>
    new Request(`${ORIGIN}${path}`, {
      method: init.method ?? 'GET',
      headers: {
        ...(uid ? { authorization: `Bearer tok-${uid}` } : {}),
        origin: ORIGIN,
        'content-type': 'application/json',
      },
      ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    })

  it('yetkisiz / editör / il kapsamlı kullanıcı kural göremez ve oluşturamaz', async () => {
    const { GET, POST } = await import('@/app/api/admin/social/automation/rules/route')
    expect((await GET(req('/api/admin/social/automation/rules', null))).status).toBe(401)
    expect([401, 403]).toContain((await GET(req('/api/admin/social/automation/rules', 'editor1'))).status)
    expect([401, 403]).toContain((await POST(req('/api/admin/social/automation/rules', 'scoped1', { method: 'POST', body: ruleInput() }))).status)
    expect(fs.docs('socialAutomationRules')).toHaveLength(0)
  })

  it('oluşturulan kural kapalıdır; istemcinin gönderdiği enabled/ownership yok sayılır; açmak onay ister', async () => {
    const { POST } = await import('@/app/api/admin/social/automation/rules/route')
    const res = await POST(req('/api/admin/social/automation/rules', 'admin1', { method: 'POST', body: { ...ruleInput(), enabled: true, ownership: { citySlug: 'ankara' } } }))
    expect(res.status).toBe(201)
    const { rule } = (await res.json()) as { rule: { id: string; enabled: boolean; ownership: { citySlug: string }; summary: string } }
    expect(rule.enabled).toBe(false)
    expect(rule.ownership.citySlug).toBe('antalya')
    expect(rule.summary).toContain('İl: Antalya')
    const { PATCH } = await import('@/app/api/admin/social/automation/rules/[id]/route')
    const ctx = { params: Promise.resolve({ id: rule.id }) }
    expect((await PATCH(req(`/api/admin/social/automation/rules/${rule.id}`, 'admin1', { method: 'PATCH', body: { action: 'enable' } }), ctx)).status).toBe(400)
    const ok = await PATCH(req(`/api/admin/social/automation/rules/${rule.id}`, 'admin1', { method: 'PATCH', body: { action: 'enable', confirm: true } }), { params: Promise.resolve({ id: rule.id }) })
    expect(ok.status).toBe(200)
    expect(fs.store.get(`socialAutomationRules/${rule.id}`)).toMatchObject({ enabled: true })
    const audits = fs.docs('cmsAuditLogs').map((d) => d.data.action)
    expect(audits).toEqual(expect.arrayContaining(['social.automation.rule_create', 'social.automation.rule_enable']))
  })

  it('önizleme eşleşen haberleri gerekçesiyle döner ve hiçbir şey yayımlamaz', async () => {
    await seedNews('n1')
    await seedNews('n2', { citySlug: 'ankara', cityName: 'Ankara' })
    const { POST } = await import('@/app/api/admin/social/automation/preview/route')
    const res = await POST(req('/api/admin/social/automation/preview', 'admin1', { method: 'POST', body: ruleInput() }))
    expect(res.status).toBe(200)
    const body = (await res.json()) as { matched: number; items: Array<{ newsId: string; match: boolean; reasons: string[] }> }
    expect(body.items.find((i) => i.newsId === 'n1')?.match).toBe(true)
    expect(body.items.find((i) => i.newsId === 'n2')?.reasons[0]).toContain('İl eşleşmedi')
    expect(publishes()).toHaveLength(0)
    expect(fs.docs('smmQueue')).toHaveLength(0)
  })

  it('devir onaysız yapılmaz', async () => {
    const { POST } = await import('@/app/api/admin/social/automation/handoff/route')
    expect((await POST(req('/api/admin/social/automation/handoff', 'admin1', { method: 'POST', body: { accountId: FB_ONY.id, on: true } }))).status).toBe(400)
    expect((await POST(req('/api/admin/social/automation/handoff', 'admin1', { method: 'POST', body: { accountId: FB_ONY.id, on: true, confirm: true } }))).status).toBe(200)
  })

  it('cron ucu sırsız çağrıyı reddeder', async () => {
    process.env.CRON_SECRET = 'cron-secret-value'
    const { GET } = await import('@/app/api/cron/social-automation/route')
    expect((await GET(new Request(`${ORIGIN}/api/cron/social-automation`))).status).toBe(401)
    const ok = await GET(new Request(`${ORIGIN}/api/cron/social-automation`, { headers: { authorization: 'Bearer cron-secret-value' } }))
    expect(ok.status).toBe(200)
  })
})

describe('Görev 15 — yayın kancası, zamanlanmış haber, yeniden değerlendirme', () => {
  const sync = async (newsId: string, becamePublished: boolean, wasPublished: boolean) => {
    const { onNewsWritten } = await import('./events')
    const data = (fs.store.get(`news/${newsId}`) ?? null) as Record<string, unknown> | null
    return onNewsWritten({ newsId, data, becamePublished, wasPublished, now: clock })
  }

  it('açık kural yokken taslak kaydı hiç okuma yapmaz; yayın kancası da iş açmaz', async () => {
    await seedNews('d1', { status: 'draft', publishedAt: null })
    const before = fs.reads
    expect(await sync('d1', false, false)).toEqual([])
    expect(fs.reads).toBe(before)
    await seedNews('n1')
    expect(await sync('n1', true, false)).toEqual([])
    expect(fs.docs('smmQueue')).toHaveLength(0)
  })

  it('CMS yayını işi yanıt dönmeden kalıcı yazar ve hemen başlatılabilir; çalışan aynı işi tekrar göndermez', async () => {
    const { startAutomationJobs } = await import('./events')
    await enabledRule()
    await seedNews('n1')
    const due = await sync('n1', true, false)
    expect(due).toEqual([`auto__n1__${IG_ANTALYA.id}__post`])
    expect(job('n1')).toMatchObject({ status: 'queued' })
    await startAutomationJobs(due, () => clock)
    expect(job('n1')).toMatchObject({ status: 'published' })
    expect(publishes()).toHaveLength(1)
    clock += 6 * 60_000
    await tick()
    await sync('n1', false, true)
    expect(publishes()).toHaveLength(1)
  })

  it('after() kaybolsa da iş kuyrukta kalır ve 5 dk’lık çalışan gönderir', async () => {
    await enabledRule()
    await seedNews('n1')
    await sync('n1', true, false)
    await tick()
    expect(job('n1')?.status).toBe('published')
    expect(publishes()).toHaveLength(1)
  })

  it('ileri tarihli haber yayın saatini bekler, imleç tarafından kaybedilmez', async () => {
    await enabledRule()
    const at = clock + 30 * 60_000
    await seedNews('f1', { publishedAt: at })
    const due = await sync('f1', true, false)
    expect(due).toEqual([])
    expect(job('f1')).toMatchObject({ status: 'queued', autoDueAt: at })
    await tick()
    expect(publishes()).toHaveLength(0)
    clock = at + 60_000
    await tick()
    expect(job('f1')?.status).toBe('published')
    expect(publishes()).toHaveLength(1)
  })

  it('kancasız yol: ileri tarihli haber imleç geçtikten sonra yayın saati gelince yakalanır', async () => {
    await enabledRule()
    const at = clock + 20 * 60_000
    await seedNews('f2', { publishedAt: at })
    await tick()
    expect(job('f2')).toBeUndefined()
    clock = at + 3 * 60_000
    await tick()
    expect(job('f2')?.status).toBe('published')
  })

  it('il / kategori değişince bekleyen iş iptal edilir, koşul dönerse yeniden kuyruğa girer', async () => {
    await enabledRule({ minIntervalMinutes: 60 })
    await seedNews('n1', { publishedAt: clock - 60_000 })
    await sync('n1', true, false)
    await fs.collection('socialAutomationCounters').doc(IG_ANTALYA.id).set({ accountId: IG_ANTALYA.id, day: 'x', count: 0, lastSentAt: null, updatedAt: clock })
    await fs.collection('news').doc('n1').update({ citySlug: 'ankara', cityName: 'Ankara' })
    await sync('n1', false, true)
    expect(job('n1')).toMatchObject({ status: 'cancelled', errorCode: 'conditions_changed' })
    await fs.collection('news').doc('n1').update({ citySlug: 'antalya', cityName: 'Antalya', categoryId: 'ekonomi' })
    await sync('n1', false, true)
    expect(job('n1')?.status).toBe('cancelled')
    await fs.collection('news').doc('n1').update({ categoryId: 'yerel-asayis' })
    await sync('n1', false, true)
    expect(job('n1')).toMatchObject({ status: 'queued', errorCode: 'reevaluated' })
    expect(publishes()).toHaveLength(0)
  })

  it('yayından kalkan haberin bekleyen işi iptal edilir', async () => {
    await enabledRule()
    await seedNews('n1', { publishedAt: clock + 60 * 60_000 })
    await sync('n1', true, false)
    await fs.collection('news').doc('n1').update({ status: 'archived', publishedAt: null })
    await sync('n1', false, true)
    expect(job('n1')).toMatchObject({ status: 'cancelled', errorCode: 'news_unpublished' })
  })

  it('sonradan öne çıkarılan haber (VEYA kuralı) iş açar; yayımlanmış gönderi tekrar gönderilmez', async () => {
    await enabledRule({ featuredMode: 'categories_or_featured', categoryIds: ['asayis'], featuredKind: 'local' })
    await seedNews('n1', { categoryId: 'yerel-gundem' })
    await sync('n1', true, false)
    expect(job('n1')).toBeUndefined()
    await fs.collection('news').doc('n1').update({ localFeatured: true })
    const due = await sync('n1', false, true)
    expect(due).toHaveLength(1)
    await tick()
    expect(publishes()).toHaveLength(1)
    await fs.collection('news').doc('n1').update({ localFeatured: false })
    await sync('n1', false, true)
    await fs.collection('news').doc('n1').update({ localFeatured: true })
    await sync('n1', false, true)
    clock += 30 * 60_000
    await tick()
    expect(publishes()).toHaveLength(1)
    expect(job('n1')?.status).toBe('published')
  })

  it('kural açılmadan önce yayımlanmış haber düzenlense de gönderilmez; eski tarihli taslak şimdi yayına geçerse gönderilir', async () => {
    await enabledRule({}, clock - 60_000)
    await seedNews('old', { publishedAt: clock - 2 * 60 * 60_000 })
    await sync('old', false, true)
    expect(job('old')).toBeUndefined()
    await seedNews('draftOld', { publishedAt: clock - 2 * 60 * 60_000 })
    await sync('draftOld', true, false)
    expect(job('draftOld')?.status).toBe('queued')
    await tick()
    expect(job('draftOld')?.status).toBe('published')
  })

  it('otomasyonda Meta AI yeniden yazımı ve kaydırmalı görsel kullanılmaz; manuel yayın global ayarı izler', async () => {
    const rewrite = await import('@/services/metaAiRewriteService')
    const images = await import('@/lib/social/carouselImages')
    vi.mocked(rewrite.rewriteForPlatform).mockClear()
    vi.mocked(images.buildSocialImagePayload).mockClear()
    await enabledRule()
    await seedNews('n1', { additionalImages: ['https://img.example/2.jpg', 'https://img.example/3.jpg'] })
    await tick()
    expect(publishes()).toHaveLength(1)
    expect(rewrite.rewriteForPlatform).not.toHaveBeenCalled()
    expect(images.buildSocialImagePayload).not.toHaveBeenCalled()
    const body = publishes()[0]
    const create = calls.find((c) => c.url.includes('/7771/media') && !c.url.includes('media_publish'))
    expect(create?.url + (create?.body ?? '')).not.toContain('CAROUSEL')
    expect(body).toBeDefined()
    await seedNews('m1')
    await publishOneSocial('m1', { mode: 'post', manual: true, actorUid: 'admin1', targets: { instagram: IG_ANTALYA.id }, overrides: { platforms: { facebook: false, instagram: true, threads: false, twitter: false } } })
    expect(rewrite.rewriteForPlatform).toHaveBeenCalled()
  })

  it('biçim bazlı devir: yalnız gönderi devredilince eski otomatik hikâye sürer', async () => {
    await setLegacyHandoff(FB_ONY.id, true, 'admin1', clock, ['post'])
    await seedNews('n1')
    let ran = 0
    const run = async () => { ran++; return { success: true, platformId: 'x' } }
    const post = await withLegacyPublishLock({ platform: 'facebook', format: 'post', newsId: 'n1', options: { trigger: 'cron' } }, run)
    const story = await withLegacyPublishLock({ platform: 'facebook', format: 'story', newsId: 'n1', options: { trigger: 'after' } }, run)
    expect(post.code).toBe('legacy_handed_off')
    expect(story.success).toBe(true)
    expect(ran).toBe(1)
  })

  it('publishedAt alanı olmadan yayımlanan haber (kuyruk / AFAD yolu) createdAt imleciyle yakalanır', async () => {
    await enabledRule()
    await seedNews('q1', { publishedAt: undefined, createdAt: T0 + 90_000 })
    await fs.collection('news').doc('q1').set({ ...(fs.store.get('news/q1') as object), publishedAt: null })
    await tick()
    expect(job('q1')?.status).toBe('published')
  })
})

describe('Görev 18 — çalışan ve token gözlemlenebilirliği', () => {
  it('açık kural yokken token kontrolü atlanmaz; haber taranmaz; kalp atışı tek belgeye yazılır (token değeri yok)', async () => {
    // Bir hesabın erişimi 10 gün içinde bitiyor (yenileme penceresi) — süre DEĞİŞTİRİLMEZ, yalnız sayılır.
    await fs.collection('socialAccounts').doc(IG_ANTALYA.id).update({ tokenExpiresAt: clock + 10 * 86_400_000, connectedAt: clock - 1000 })
    expect(fs.docs('socialAutomationRules').filter((d) => d.data.enabled)).toHaveLength(0)
    const before = fs.docs('news').length
    const r = await tick()
    expect(r.reconcile?.ran).toBe(false)
    expect(r.tokens).toMatchObject({ dueFound: 1, refreshed: 0 })
    const hb = fs.store.get('socialAutomationState/workerHeartbeat') as Record<string, unknown>
    expect(hb).toMatchObject({ lastRunAt: clock, enabledRules: 0, reconcileRan: false, tokenCheckedAt: expect.any(Number), tokenError: null })
    expect((hb.tokens as Record<string, number>).dueFound).toBe(1)
    expect(JSON.stringify(hb)).not.toMatch(/IGAA|EAAG|access_token/)
    // Süre değişmedi (yeni bağlanmış anahtar 24 saatten genç → yenileme denenmez, zorlanmaz).
    expect((fs.store.get(`socialAccounts/${IG_ANTALYA.id}`) as { tokenExpiresAt: number }).tokenExpiresAt).toBe(clock + 10 * 86_400_000)
    expect(fs.docs('news').length).toBe(before)
  })
})

describe('TIKTOK-AUTO-1 — TikTok onay kuyruğu', () => {
  const TT = {
    ...account({ platform: 'threads', externalId: 'ttopen1', connectionMethod: 'threads_oauth' }),
    id: accountIdFor('tiktok', 'ttopen1'),
    platform: 'tiktok',
    connectionMethod: 'tiktok_oauth',
    grantedPermissions: [...requiredPermissionsFor('tiktok', 'tiktok_oauth')],
    tiktok: { openId: 'ttopen1' },
  } as unknown as SocialAccount
  beforeEach(async () => {
    delete (TT as unknown as Record<string, unknown>).threads
    await fs.collection('socialAccounts').doc(TT.id).set({ ...TT })
    reelJobs.started = []
  })

  it('TikTok kuralı yalnız reel biçimiyle oluşur', async () => {
    expect((await createRule(ruleInput({ accountId: TT.id, formats: ['post'] }), 'admin1', T0)).ok).toBe(false)
    expect((await createRule(ruleInput({ accountId: TT.id, formats: ['reel'] }), 'admin1', T0)).ok).toBe(true)
  })

  it('eşleşen haber yayımlanmaz, video hazırlanır ve onay bekler; onaylanınca kapanır', async () => {
    await enabledRule({ accountId: TT.id, formats: ['reel'] })
    await seedNews('t1')
    await seedNews('t2', { citySlug: 'ankara', cityName: 'Ankara' })
    await tick()
    expect(job('t1', TT.id, 'reel')).toMatchObject({ status: 'awaiting_approval', autoDueAt: null })
    expect(job('t2', TT.id, 'reel')).toBeUndefined()
    // TikTok'a hiçbir istek gitmedi; yalnız video derlemesi başlatıldı
    expect(calls.filter((c) => c.url.includes('tiktok'))).toHaveLength(0)
    expect(reelJobs.started).toEqual(['build_t1'])
    // tekrar tick: iş yeniden işlenmez
    clock += 10 * 60_000
    await tick()
    expect(reelJobs.started).toEqual(['build_t1'])
    const q = await listAwaitingApproval('tiktok')
    expect(q.map((x) => x.newsId)).toEqual(['t1'])
    expect(await resolveApprovalJob(q[0].id, { status: 'published', externalPostId: 'p1', code: 'approved' }, clock)).toBe(true)
    expect(job('t1', TT.id, 'reel')).toMatchObject({ status: 'published', externalPostId: 'p1' })
    // ikinci kez kapatılamaz
    expect(await resolveApprovalJob(q[0].id, { status: 'cancelled', code: 'dismissed', message: 'x' }, clock)).toBe(false)
    expect(await listAwaitingApproval('tiktok')).toHaveLength(0)
  })
})
