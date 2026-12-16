/**
 * Faz 03 — müşteri Social Studio API'si uçtan uca (gerçek rotalar + gerçek yetki,
 * state, şifreleme); bellek içi Firestore, taklit platform uçları. Yayın yapılmaz.
 */
import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeFirestore } from '../accounts/testing/fakeFirestore'

const h = vi.hoisted(() => ({ db: null as unknown, objects: new Map<string, Buffer>() }))
vi.mock('@/lib/firebase/admin', () => ({
  getAdminFirestore: () => h.db,
  getAdminAuth: () => ({
    verifyIdToken: async (t: string) => {
      if (!t.startsWith('tok-')) throw new Error('bad token')
      const uid = t.slice(4)
      return { uid, email: `${uid}@example.com`, email_verified: true }
    },
    getUser: async (uid: string) => ({ uid, email: `${uid}@example.com`, disabled: false }),
    getUsers: async () => ({ users: [] }),
  }),
  getAdminStorage: () => ({
    bucket: () => ({
      file: (key: string) => ({
        save: async (b: Buffer) => void h.objects.set(key, b),
        delete: async () => void h.objects.delete(key),
        getSignedUrl: async (o: { expires: number }) => [`https://storage.test/${key}?exp=${o.expires}`],
      }),
    }),
  }),
}))
vi.mock('@/lib/cmsSecrets.server', () => ({ isSuperAdminEmailServer: () => false, getBootstrapAdminUids: () => [] }))

import { signCmsSessionToken } from '@/lib/cmsSession'
import { Collections } from '@/lib/firebase/collections'
import { handleOAuthCallback } from '../accounts/connect/flows'
import { createWorkspace, upsertBrand } from '../workspace/store'
import { membershipDocId, type WorkspaceRole } from '../workspace/types'
import { workspaceAccountCounts, invalidateAccountCounts, MAX_SCAN } from './accountPages'
import { sniffMedia } from './media'
import { PROVIDER_CAPABILITIES, PROVIDER_IDS, PROVIDERS, connectablePlatform } from '../providers/registry'
import { platformStatus, STATUS_FIELDS } from '../providers/status'
import { tokenHealth } from '../providers/health'
import * as list from '@/app/api/social-studio/workspaces/route'
import * as wsRoute from '@/app/api/social-studio/workspaces/[workspaceId]/route'
import * as accounts from '@/app/api/social-studio/workspaces/[workspaceId]/accounts/route'
import * as summary from '@/app/api/social-studio/workspaces/[workspaceId]/accounts/summary/route'
import * as connect from '@/app/api/social-studio/workspaces/[workspaceId]/accounts/connect/route'
import * as account from '@/app/api/social-studio/workspaces/[workspaceId]/accounts/[accountId]/route'
import * as check from '@/app/api/social-studio/workspaces/[workspaceId]/accounts/[accountId]/check/route'
import * as fbPages from '@/app/api/social-studio/workspaces/[workspaceId]/facebook-pages/route'
import * as providers from '@/app/api/social-studio/workspaces/[workspaceId]/providers/route'
import * as members from '@/app/api/social-studio/workspaces/[workspaceId]/members/route'
import * as invitations from '@/app/api/social-studio/workspaces/[workspaceId]/invitations/route'
import * as brands from '@/app/api/social-studio/workspaces/[workspaceId]/brands/route'
import * as settings from '@/app/api/social-studio/workspaces/[workspaceId]/settings/route'
import * as audit from '@/app/api/social-studio/workspaces/[workspaceId]/audit/route'
import * as content from '@/app/api/social-studio/workspaces/[workspaceId]/content/route'
import * as contentItem from '@/app/api/social-studio/workspaces/[workspaceId]/content/[contentId]/route'
import * as media from '@/app/api/social-studio/workspaces/[workspaceId]/media/route'
import * as mediaItem from '@/app/api/social-studio/workspaces/[workspaceId]/media/[assetId]/route'
import * as accept from '@/app/api/social-studio/workspaces/accept/route'

const ORIGIN = 'https://www.nahaber.com'
const ENV: Record<string, string> = {
  SOCIAL_WORKSPACES_ENABLED: 'true',
  SECRET_ENCRYPTION_KEY: 'd'.repeat(64),
  CMS_SESSION_SECRET: 'test-cms-session-secret',
  SOCIAL_OAUTH_BASE_URL: ORIGIN,
  SOCIAL_FB_APP_ID: '1111111',
  SOCIAL_FB_APP_SECRET: 'FB_APP_SECRET_VALUE',
  SOCIAL_THREADS_APP_ID: '3333333',
  SOCIAL_THREADS_APP_SECRET: 'TH_APP_SECRET_VALUE',
  SOCIAL_YT_CLIENT_ID: '4444444-abcdefgh12345678.apps.googleusercontent.com',
  SOCIAL_YT_CLIENT_SECRET: 'YT_CLIENT_SECRET_VALUE',
}
/** Yalnız bağlantı matrisi: beş platformun tamamı yapılandırılmış sayılır. */
const OAUTH_ENV = { SOCIAL_IG_APP_ID: '2222222', SOCIAL_IG_APP_SECRET: 'IG_APP_SECRET_VALUE', SOCIAL_TIKTOK_CLIENT_KEY: 'awtestclientkey01', SOCIAL_TIKTOK_CLIENT_SECRET: 'TT_SECRET_VALUE' }
const A = 'ws_test_a'
const B = 'ws_test_b'
const LIVE = 'ws_customer'
let fs: FakeFirestore
let net: Array<{ url: string; body: string }>

const jsonRes = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } })
async function platformFetch(input: RequestInfo | URL, init?: RequestInit) {
  const u = new URL(String(input))
  net.push({ url: String(input), body: init?.body ? String(init.body) : '' })
  const p = u.pathname
  if (u.host === 'graph.threads.com' && p === '/oauth/access_token') return jsonRes({ access_token: 'THQ_SHORT', user_id: '4440001' })
  if (u.host === 'graph.threads.net') {
    if (p === '/access_token') return jsonRes({ access_token: 'THQ_LONG', token_type: 'bearer', expires_in: 5183944 })
    if (p.endsWith('/debug_token')) return jsonRes({ data: { is_valid: true, scopes: ['threads_basic', 'threads_content_publish'], user_id: '4440001' } })
    return jsonRes({ id: '4440001', username: 'musteri.th', name: 'Müşteri Threads' })
  }
  if (u.host === 'graph.facebook.com') {
    if (p.endsWith('/oauth/access_token')) return jsonRes({ access_token: 'EAAG_USER', expires_in: 5184000 })
    if (p.endsWith('/me/permissions')) return jsonRes({ data: ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts'].map((permission) => ({ permission, status: 'granted' })) })
    if (p.endsWith('/me/accounts')) return jsonRes({ data: [{ id: '5001', name: 'Müşteri Sayfası', tasks: ['CREATE_CONTENT'], access_token: 'EAAG_PAGE_5001' }] })
    if (p.endsWith('/debug_token')) return jsonRes({ data: { is_valid: true, type: 'PAGE', profile_id: '5001', expires_at: 0, app_id: '1111111' } })
    return jsonRes({ id: '5001', name: 'Müşteri Sayfası', access_token: 'EAAG_PAGE_5001' })
  }
  if (u.host === 'oauth2.googleapis.com') return jsonRes({ access_token: 'GOOG_ACCESS', refresh_token: 'GOOG_REFRESH', expires_in: 3599, scope: 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly' })
  if (u.host === 'www.googleapis.com') return jsonRes({ items: [{ id: 'UCmusteriAAAAAAAAAAAAAAA', snippet: { title: 'Müşteri Kanalı' } }] })
  return jsonRes({}, 404)
}

async function member(ws: string, uid: string, role: WorkspaceRole, status = 'active') {
  await fs.collection(Collections.SOCIAL_WORKSPACE_MEMBERS).doc(membershipDocId(ws, uid)).set({ workspaceId: ws, uid, role, status, invitedBy: 'seed', acceptedAt: 1, createdAt: 1, updatedAt: 1, expiresAt: null })
}
async function seedAccount(id: string, workspaceId: string | null, extra: Record<string, unknown> = {}) {
  const platform = id.split('_')[0]!
  await fs.collection(Collections.SOCIAL_ACCOUNTS).doc(id).set({
    platform,
    externalId: id.slice(platform.length + 1),
    ...(platform === 'facebook' ? { facebook: { pageId: id.slice(9) } } : { threads: { threadsUserId: id.slice(8) } }),
    displayName: `Hesap ${id}`,
    username: id.toLowerCase(),
    status: 'active',
    connectionMethod: platform === 'facebook' ? 'facebook_login' : 'threads_oauth',
    ownership: workspaceId ? { citySlug: null, publisherId: null, workspaceId } : { citySlug: null, publisherId: null, central: true },
    tokenExpiresAt: null,
    tokenExpiryVerified: true,
    grantedPermissions: ['pages_manage_posts', 'pages_show_list', 'pages_read_engagement', 'threads_basic', 'threads_content_publish'],
    permissionsVerifiedAt: 1,
    connectedBy: 'secret-uid',
    connectedAt: 1000,
    createdAt: 1,
    updatedAt: 1,
    ...extra,
  })
}

type Opt = { method?: string; uid?: string | null; body?: unknown; query?: string; origin?: string | null; cookie?: string; raw?: BodyInit; headers?: Record<string, string> }
function req(o: Opt = {}) {
  const headers: Record<string, string> = { ...o.headers }
  if (o.uid !== null) headers.authorization = `Bearer tok-${o.uid ?? 'ownerA'}`
  if (o.origin !== null) headers.origin = o.origin ?? ORIGIN
  if (o.cookie) headers.cookie = o.cookie
  return new Request(`${ORIGIN}/api/social-studio/workspaces/x${o.query ?? ''}`, { method: o.method ?? 'GET', headers, body: o.raw ?? (o.body === undefined ? undefined : JSON.stringify(o.body)) })
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ctx = (workspaceId: string, extra: Record<string, string> = {}): any => ({ params: Promise.resolve({ workspaceId, ...extra }) })
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const body = async (r: Response): Promise<any> => r.json()

beforeEach(async () => {
  Object.assign(process.env, ENV)
  fs = new FakeFirestore()
  h.db = fs
  h.objects.clear()
  net = []
  vi.stubGlobal('fetch', platformFetch)
  for (const l of ['log', 'warn', 'error', 'info'] as const) vi.spyOn(console, l).mockImplementation(() => undefined)
  for (const [id, owner, isTest] of [[A, 'ownerA', true], [B, 'ownerB', true], [LIVE, 'ownerL', false]] as const) {
    const r = await createWorkspace(fs, { name: id, kind: 'agency', ownerUid: owner, createdBy: 'platform', isTest, id })
    if (!r.ok) throw new Error(`setup ${r.code}`)
    invalidateAccountCounts(id)
  }
  await member(A, 'viewerA', 'VIEWER')
  await member(A, 'editorA', 'CONTENT_EDITOR')
  await member(A, 'managerA', 'SOCIAL_MEDIA_MANAGER')
  await fs.collection('users').doc('cmsEditor').set({ role: 'managing_editor' })
  await seedAccount('threads_1001', A)
  await seedAccount('facebook_1002', A)
  await seedAccount('threads_2001', B)
  await seedAccount('facebook_9001', null)
})
afterEach(() => {
  // Düz metin anahtar veritabanına yazılmamalı.
  for (const [path, doc] of fs.store) for (const s of ['THQ_LONG', 'EAAG_PAGE_5001', 'EAAG_USER', 'GOOG_REFRESH', 'FB_APP_SECRET_VALUE']) expect(JSON.stringify(doc), path).not.toContain(s)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  for (const k of [...Object.keys(ENV), ...Object.keys(OAUTH_ENV), 'SOCIAL_WORKSPACE_ONBOARDING']) delete process.env[k]
})

/** Her çalışma alanı uç noktası, yöntem ve gövdesiyle. */
const ENDPOINTS: Array<[string, (r: Request, c: ReturnType<typeof ctx>) => Promise<Response>, Opt, Record<string, string>?]> = [
  ['workspace GET', wsRoute.GET, {}],
  ['workspace PATCH', wsRoute.PATCH, { method: 'PATCH', body: { name: 'x' } }],
  ['accounts GET', accounts.GET, {}],
  ['summary GET', summary.GET, {}],
  ['connect POST', connect.POST, { method: 'POST', body: { provider: 'threads' } }],
  ['account GET', account.GET, {}, { accountId: 'threads_1001' }],
  ['account DELETE', account.DELETE, { method: 'DELETE' }, { accountId: 'threads_1001' }],
  ['check POST', check.POST, { method: 'POST', body: {} }, { accountId: 'threads_1001' }],
  ['fbPages GET', fbPages.GET, { query: '?session=x' }],
  ['fbPages POST', fbPages.POST, { method: 'POST', body: {} }],
  ['providers GET', providers.GET, {}],
  ['members GET', members.GET, {}],
  ['members PATCH', members.PATCH, { method: 'PATCH', body: { uid: 'viewerA', role: 'VIEWER' } }],
  ['invitations GET', invitations.GET, {}],
  ['invitations POST', invitations.POST, { method: 'POST', body: { email: 'a@b.co', role: 'VIEWER' } }],
  ['invitations DELETE', invitations.DELETE, { method: 'DELETE', query: `?id=${'a'.repeat(64)}` }],
  ['brands GET', brands.GET, {}],
  ['brands POST', brands.POST, { method: 'POST', body: { name: 'x' } }],
  ['brands PATCH', brands.PATCH, { method: 'PATCH', body: { id: 'x', name: 'x' } }],
  ['settings PATCH', settings.PATCH, { method: 'PATCH', body: {} }],
  ['audit GET', audit.GET, {}],
  ['content GET', content.GET, {}],
  ['content POST', content.POST, { method: 'POST', body: { text: 'x' } }],
  ['content PATCH', contentItem.PATCH, { method: 'PATCH', body: { text: 'x' } }, { contentId: 'abc' }],
  ['content action', contentItem.POST, { method: 'POST', body: { action: 'submit' } }, { contentId: 'abc' }],
  ['media GET', media.GET, {}],
  ['media POST', media.POST, { method: 'POST', body: {} }],
  ['media sign', mediaItem.GET, {}, { assetId: 'abcdefgh1234' }],
  ['media DELETE', mediaItem.DELETE, { method: 'DELETE' }, { assetId: 'abcdefgh1234' }],
]

describe('yetki: her uç nokta', () => {
  it.each(ENDPOINTS)('%s — girişsiz 401, yabancı alan 404, CMS editörü 404, bayrak kapalı 404', async (_n, fn, o, extra) => {
    expect((await fn(req({ ...o, uid: null }), ctx(A, extra))).status).toBe(401)
    expect((await fn(req({ ...o, uid: 'ownerB' }), ctx(A, extra))).status).toBe(404)
    expect((await fn(req({ ...o, uid: 'cmsEditor' }), ctx(A, extra))).status).toBe(404)
    process.env.SOCIAL_WORKSPACES_ENABLED = 'false'
    expect((await fn(req(o), ctx(A, extra))).status).toBe(404)
    expect(net).toEqual([])
  })
  it.each(ENDPOINTS.filter((e) => e[2].method))('%s — başka kaynaktan istek 403 (CSRF)', async (_n, fn, o, extra) => {
    expect((await fn(req({ ...o, origin: 'https://evil.example' }), ctx(A, extra))).status).toBe(403)
  })
  it('İzleyici yazma işlemi yapamaz', async () => {
    const denied = ENDPOINTS.filter((e) => e[2].method)
    for (const [name, fn, o, extra] of denied) expect((await fn(req({ ...o, uid: 'viewerA' }), ctx(A, extra))).status, name).toBe(403)
  })
  it('alan listesi yalnız açık üyelikleri verir; CMS rolü alan kazandırmaz', async () => {
    expect((await body(await list.GET(req({ uid: 'cmsEditor' })))).workspaces).toEqual([])
    const a = (await body(await list.GET(req({ uid: 'viewerA' })))).workspaces
    expect(a.map((w: { id: string }) => w.id)).toEqual([A])
  })
})

describe('hesap listesi', () => {
  it('yalnız kendi alanı; NaHaber hesabı ve başka alan görünmez; iç alanlar çıkmaz', async () => {
    const r = await body(await accounts.GET(req({ uid: 'viewerA' }), ctx(A)))
    expect(r.accounts.map((a: { id: string }) => a.id)).toEqual(['facebook_1002', 'threads_1001'])
    expect(JSON.stringify(r)).not.toMatch(/secret-uid|connectedBy|ownership|workspaceId/)
  })
  it('başka alanın hesap kimliği 404', async () => {
    for (const id of ['threads_2001', 'facebook_9001', '../x', 'threads_yok']) {
      expect((await account.GET(req(), ctx(A, { accountId: id }))).status, id).toBe(404)
      expect((await account.DELETE(req({ method: 'DELETE' }), ctx(A, { accountId: id }))).status, id).toBe(404)
      expect((await check.POST(req({ method: 'POST', body: {} }), ctx(A, { accountId: id }))).status, id).toBe(404)
      expect((await connect.POST(req({ method: 'POST', body: { reconnectAccountId: id } }), ctx(A))).status, id).toBe(404)
    }
    expect(net).toEqual([])
    expect((await fs.collection(Collections.SOCIAL_ACCOUNTS).doc('threads_2001').get()).data()!.status).toBe('active')
  })
  it('650 hesap imleçle eksiksiz ve tekrarsız gezilir; sayfa başına okuma sınırlı', async () => {
    for (let i = 0; i < 648; i++) await seedAccount(`threads_${70000 + i}`, A, { connectedAt: 1000 + (i % 7) })
    for (const sort of ['platform', 'recent']) {
      const seen: string[] = []
      let cursor = ''
      do {
        const r = await body(await accounts.GET(req({ query: `?limit=100&sort=${sort}${cursor ? `&cursor=${cursor}` : ''}` }), ctx(A)))
        expect(r.accounts.length).toBeLessThanOrEqual(100)
        seen.push(...r.accounts.map((a: { id: string }) => a.id))
        cursor = r.nextCursor ?? ''
      } while (cursor)
      expect(seen, sort).toHaveLength(650)
      expect(new Set(seen).size, sort).toBe(650)
    }
  })
  it('arama sınırlı tarar ve kaldığı yerden devam eder', async () => {
    for (let i = 0; i < MAX_SCAN + 50; i++) await seedAccount(`threads_${70000 + i}`, A)
    await seedAccount('threads_99999', A, { displayName: 'ÇİÇEK Dükkânı' })
    const one = await body(await accounts.GET(req({ query: '?q=çiçek' }), ctx(A)))
    expect(one.accounts).toEqual([])
    expect(one.nextCursor).toBeTruthy()
    const two = await body(await accounts.GET(req({ query: `?q=çiçek&cursor=${one.nextCursor}` }), ctx(A)))
    expect(two.accounts.map((a: { id: string }) => a.id)).toEqual(['threads_99999'])
  })
  it('imleç yetki taşımaz: A imleci B’de yalnız B kayıtlarını verir; bozuk imleç 400', async () => {
    const a = await body(await accounts.GET(req({ query: '?limit=1' }), ctx(A)))
    const b = await body(await accounts.GET(req({ uid: 'ownerB', query: `?cursor=${a.nextCursor}` }), ctx(B)))
    expect(b.accounts.map((x: { id: string }) => x.id)).toEqual(['threads_2001'])
    expect((await accounts.GET(req({ query: '?cursor=%%%' }), ctx(A))).status).toBe(400)
  })
  it('marka süzgeci; başka alanın markası 404', async () => {
    const wsOf = async (id: string) => ((await fs.collection(Collections.SOCIAL_ACCOUNTS).doc(id).get()).data()?.ownership as { workspaceId?: string })?.workspaceId ?? null
    const ba = await upsertBrand(fs, { workspaceId: A, actorUid: 'ownerA', raw: { name: 'Marka', accountIds: ['threads_1001'] } }, wsOf)
    const bb = await upsertBrand(fs, { workspaceId: B, actorUid: 'ownerB', raw: { name: 'Marka B', accountIds: [] } }, wsOf)
    if (!ba.ok || !bb.ok) throw new Error('brand')
    expect((await body(await accounts.GET(req({ query: `?brand=${ba.brand.id}` }), ctx(A)))).accounts.map((x: { id: string }) => x.id)).toEqual(['threads_1001'])
    expect((await accounts.GET(req({ query: `?brand=${bb.brand.id}` }), ctx(A))).status).toBe(404)
  })
  it('sayaçlar alan bazlı', async () => {
    expect((await body(await summary.GET(req(), ctx(A)))).counts).toMatchObject({ total: 2, active: 2, needsReauth: 0 })
    expect((await workspaceAccountCounts(fs, B, ['threads'])).total).toBe(1)
  })
})

describe('OAuth: müşteri akışı', () => {
  const start = async (o: { uid?: string; provider?: string; ws?: string; body?: Record<string, unknown> } = {}) => {
    const r = await connect.POST(req({ method: 'POST', uid: o.uid, body: { provider: o.provider ?? 'threads', ...o.body } }), ctx(o.ws ?? A))
    const j = await body(r)
    const url = j.authorizeUrl ? new URL(j.authorizeUrl) : null
    return { status: r.status, j, url, state: url?.searchParams.get('state') ?? '', cookie: (r.headers.get('set-cookie') ?? '').split(';')[0]! }
  }
  const cb = (s: { state: string; cookie: string }, platform = 'threads', extra: Record<string, string> = { code: 'CODE' }) => handleOAuthCallback({ platform, params: new URLSearchParams({ state: s.state, ...extra }), cookieHeader: s.cookie })
  const res = (o: { redirect: string }) => new URL(o.redirect)

  it('Facebook: müşteri girişinde yalnız üç yayın izni istenir (business_management istenmez)', async () => {
    const s = await start({ provider: 'facebook' })
    expect(s.url?.searchParams.get('scope')).toBe('pages_show_list,pages_read_engagement,pages_manage_posts')
  })

  it('bağlanan hesap başlatılan alana yazılır; istemcinin gönderdiği sahiplik yok sayılır; CMS oturumu gerekmez', async () => {
    const s = await start({ body: { workspaceId: B, ownership: { workspaceId: B, central: true } } })
    const u = res(await cb(s))
    expect(u.pathname).toBe('/social-studio/accounts')
    expect(u.searchParams.get('social')).toBe('connected')
    expect(u.searchParams.get('ws')).toBe(A)
    expect((await fs.collection(Collections.SOCIAL_ACCOUNTS).doc('threads_4440001').get()).data()!.ownership).toMatchObject({ workspaceId: A })
  })
  it('state tek kullanımlık; çerezsiz ve başka platformla kullanılamaz', async () => {
    const s = await start()
    expect(res(await cb({ ...s, cookie: '' })).searchParams.get('social')).toBe('state_invalid')
    const t = await start()
    expect(res(await cb(t, 'facebook')).searchParams.get('social')).toBe('state_invalid')
    const v = await start()
    await cb(v)
    net = []
    expect(res(await cb(v)).searchParams.get('social')).toBe('state_invalid')
    expect(net).toEqual([])
  })
  it('dönüşten önce üyelik kaldırılırsa ya da rol düşerse bağlantı tamamlanmaz', async () => {
    for (const [role, status] of [['SOCIAL_MEDIA_MANAGER', 'removed'], ['SOCIAL_MEDIA_MANAGER', 'suspended'], ['VIEWER', 'active'], ['CONTENT_EDITOR', 'active']] as const) {
      await member(A, 'managerA', 'SOCIAL_MEDIA_MANAGER')
      const s = await start({ uid: 'managerA' })
      expect(s.status).toBe(200)
      await member(A, 'managerA', role, status)
      net = []
      expect(res(await cb(s)).searchParams.get('social'), `${role}/${status}`).toBe('forbidden')
      expect(net).toEqual([])
    }
    expect((await fs.collection(Collections.SOCIAL_ACCOUNTS).doc('threads_4440001').get()).exists).toBe(false)
  })
  it('üyelik platform isteği sürerken kaldırılırsa kayıt işlemi içinde reddedilir', async () => {
    const s = await start({ uid: 'managerA' })
    vi.stubGlobal('fetch', async (i: RequestInfo | URL, init?: RequestInit) => {
      await member(A, 'managerA', 'SOCIAL_MEDIA_MANAGER', 'removed')
      return platformFetch(i, init)
    })
    expect(res(await cb(s)).searchParams.get('social')).toBe('forbidden')
    expect((await fs.collection(Collections.SOCIAL_ACCOUNTS).doc('threads_4440001').get()).exists).toBe(false)
  })
  it('askıya alınan çalışma alanına hesap bağlanmaz', async () => {
    const s = await start()
    await fs.collection(Collections.SOCIAL_WORKSPACES).doc(A).update({ status: 'suspended' })
    expect(res(await cb(s)).searchParams.get('social')).toBe('forbidden')
  })
  it('platform uygulaması değişirse kod takası yapılmaz', async () => {
    const s = await start()
    process.env.SOCIAL_THREADS_APP_ID = '7777777'
    net = []
    expect(res(await cb(s)).searchParams.get('social')).toBe('app_mismatch')
    expect(net).toEqual([])
  })
  it('başka sahibin hesabı taşınmaz (owned_elsewhere)', async () => {
    await seedAccount('threads_4440001', B)
    expect(res(await cb(await start())).searchParams.get('social')).toBe('owned_elsewhere')
    expect((await fs.collection(Collections.SOCIAL_ACCOUNTS).doc('threads_4440001').get()).data()!.ownership).toMatchObject({ workspaceId: B })
    await seedAccount('threads_4440001', null)
    expect(res(await cb(await start())).searchParams.get('social')).toBe('owned_elsewhere')
  })
  it('YouTube PKCE: doğrulayıcı gönderilen S256 karşılığıyla eşleşir ve kullanılınca silinir', async () => {
    const s = await start({ provider: 'youtube' })
    expect(s.url!.searchParams.get('code_challenge_method')).toBe('S256')
    expect(s.url!.toString()).not.toContain('code_verifier')
    expect(res(await cb(s, 'youtube')).searchParams.get('social')).toBe('connected')
    const verifier = new URLSearchParams(net.find((c) => c.url.includes('oauth2.googleapis.com'))!.body).get('code_verifier')!
    expect(createHash('sha256').update(verifier).digest('base64url')).toBe(s.url!.searchParams.get('code_challenge'))
    for (const [p, d] of fs.store) expect(JSON.stringify(d), p).not.toContain(verifier)
  })
  it('Facebook sayfa oturumu alana bağlıdır: başka alandan okunamaz ve tüketilemez', async () => {
    await member(B, 'ownerA', 'WORKSPACE_ADMIN')
    const s = await start({ provider: 'facebook' })
    const o = await cb(s, 'facebook')
    const session = res(o).searchParams.get('fbSelect')!
    const cookie = o.cookies.filter((c) => c.value).map((c) => `${c.name}=${c.value}`).join('; ')
    const get = (ws: string, uid = 'ownerA') => fbPages.GET(req({ uid, cookie, query: `?session=${session}` }), ctx(ws))
    const post = (ws: string, uid = 'ownerA') => fbPages.POST(req({ method: 'POST', uid, cookie, body: { session, pageId: '5001' } }), ctx(ws))
    expect((await get(B)).status).toBe(410)
    expect((await post(B)).status).toBe(410)
    expect((await get(A, 'managerA')).status).toBe(410)
    const pages = await body(await get(A))
    expect(pages.pages).toHaveLength(1)
    expect(JSON.stringify(pages)).not.toContain('EAAG')
    expect((await post(A)).status).toBe(200)
    expect((await post(A)).status).toBe(410)
    expect((await fs.collection(Collections.SOCIAL_ACCOUNTS).doc('facebook_5001').get()).data()!.ownership).toMatchObject({ workspaceId: A })
  })
  it.each(['facebook', 'instagram', 'threads', 'tiktok', 'youtube'])('regresyon matrisi: %s', async (p) => {
    Object.assign(process.env, OAUTH_ENV)
    const social = async (c: Promise<{ redirect: string }>) => res(await c).searchParams.get('social')
    const at = (s: { state: string; cookie: string }, now: number) => handleOAuthCallback({ platform: p, params: new URLSearchParams({ state: s.state, code: 'CODE' }), cookieHeader: s.cookie, now })
    // Dönüş adresi sunucudan gelir; istemcinin gönderdiği adres ve alan yok sayılır.
    const s = await start({ provider: p, body: { redirectUri: 'https://evil.example/cb', redirect_uri: 'https://evil.example/cb', workspaceId: B } })
    expect(s.status).toBe(200)
    expect(s.url!.searchParams.get('redirect_uri')).toBe(`${ORIGIN}/api/admin/social/oauth/${p}/callback`)
    expect(s.url!.toString()).not.toContain('evil.example')
    expect(s.state.length).toBeGreaterThanOrEqual(32)
    net = []
    // çerezsiz · yanlış çerez · yanlış state · başka platform
    expect(await social(cb({ ...s, cookie: '' }, p))).toBe('state_invalid')
    expect(await social(cb({ ...(await start({ provider: p })), cookie: 'nh_social_oauth=yanlis' }, p))).toBe('state_invalid')
    expect(await social(cb({ ...(await start({ provider: p })), state: 'x'.repeat(43) }, p))).toBe('state_invalid')
    expect(await social(cb(await start({ provider: p }), p === 'threads' ? 'facebook' : 'threads'))).toBe('state_invalid')
    // süresi geçmiş · başka kullanıcının oturumu
    expect(await social(at(await start({ provider: p }), Date.now() + 11 * 60_000))).toBe('state_expired')
    const other = await start({ provider: p })
    const session = await signCmsSessionToken({ uid: 'ownerB', role: 'editor', exp: Math.floor(Date.now() / 1000) + 3600 })
    expect(await social(cb({ ...other, cookie: `${other.cookie}; cms_session=${session}` }, p))).toBe('session_mismatch')
    // üyeliği kaldırılan kişi · platformda iptal, sonra aynı state
    const m = await start({ provider: p, uid: 'managerA' })
    await member(A, 'managerA', 'SOCIAL_MEDIA_MANAGER', 'removed')
    expect(await social(cb(m, p))).toBe('forbidden')
    await member(A, 'managerA', 'SOCIAL_MEDIA_MANAGER')
    const c = await start({ provider: p })
    expect(await social(cb(c, p, { error: 'access_denied' }))).toBe('cancelled')
    expect(await social(cb(c, p))).toBe('state_invalid')
    // Hiçbir ret durumunda platforma kod gönderilmez ve hesap yazılmaz.
    expect(net).toEqual([])
    expect(fs.docs(Collections.SOCIAL_ACCOUNTS).map((d) => d.id).sort()).toEqual(['facebook_1002', 'facebook_9001', 'threads_1001', 'threads_2001'])
    // Alan değişse de sonuç, akışın başlatıldığı alana aittir.
    await member(B, 'ownerA', 'WORKSPACE_ADMIN')
    expect(res(await cb(await start({ provider: p }), p, { error: 'access_denied' })).searchParams.get('ws')).toBe(A)
  })
  it('gerçek müşteri alanı, herkese açık bağlantı bayrağı kapalıyken hesap bağlayamaz', async () => {
    expect((await start({ ws: LIVE, uid: 'ownerL' })).j.code).toBe('public_onboarding_closed')
    process.env.SOCIAL_WORKSPACE_ONBOARDING = 'true'
    expect((await start({ ws: LIVE, uid: 'ownerL' })).status).toBe(200)
  })
  it('WhatsApp, X ve bilinmeyen platform bağlanamaz; eksik ayar adı müşteriye sızmaz', async () => {
    expect((await start({ provider: 'whatsapp' })).j.code).toBe('provider_not_available')
    expect((await start({ provider: 'x' })).j.code).toBe('provider_not_available')
    expect((await start({ provider: 'myspace' })).status).toBe(400)
    const r = await start({ provider: 'tiktok' })
    expect(r.j.code).toBe('not_configured')
    expect(JSON.stringify(r.j)).not.toMatch(/SOCIAL_|_ID|SECRET/)
  })
  it('bağlantı kaldırma anahtarı siler ve denetim kaydı bırakır', async () => {
    await cb(await start())
    expect((await fs.collection(Collections.SOCIAL_ACCOUNT_SECRETS).doc('threads_4440001').get()).exists).toBe(true)
    expect((await account.DELETE(req({ method: 'DELETE' }), ctx(A, { accountId: 'threads_4440001' }))).status).toBe(200)
    expect((await fs.collection(Collections.SOCIAL_ACCOUNT_SECRETS).doc('threads_4440001').get()).exists).toBe(false)
    expect((await body(await audit.GET(req(), ctx(A)))).entries.map((e: { action: string }) => e.action)).toContain('account.disconnect')
  })
})

describe('medya izolasyonu (K51)', () => {
  const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
  const up = (bytes: Uint8Array<ArrayBuffer>, uid = 'ownerA', name = 'a.png', ws = A) => {
    const f = new FormData()
    f.set('file', new File([bytes], name))
    return media.POST(req({ method: 'POST', uid, raw: f, headers: { 'content-length': String(bytes.length + 300) } }), ctx(ws))
  }
  it('yükleme özel anahtara gider; anahtar ve alan kimliği yanıtta yok; başka alan okuyamaz, silemez', async () => {
    const r = await body(await up(PNG))
    const id = r.media.id
    expect([...h.objects.keys()][0]).toMatch(new RegExp(`^workspaces/${A}/media/${id}/`))
    expect(JSON.stringify(r)).not.toContain('workspaces/')
    const signed = await body(await mediaItem.GET(req({ uid: 'viewerA' }), ctx(A, { assetId: id })))
    expect(signed.expiresInSec).toBe(300)
    expect((await mediaItem.GET(req({ uid: 'ownerB' }), ctx(B, { assetId: id }))).status).toBe(404)
    expect((await mediaItem.DELETE(req({ method: 'DELETE', uid: 'ownerB' }), ctx(B, { assetId: id }))).status).toBe(404)
    expect((await body(await media.GET(req({ uid: 'ownerB' }), ctx(B)))).media).toEqual([])
    expect(h.objects.size).toBe(1)
    expect((await mediaItem.DELETE(req({ method: 'DELETE' }), ctx(A, { assetId: id }))).status).toBe(200)
    expect(h.objects.size).toBe(0)
  })
  it('tür içerikten anlaşılır; SVG/HTML, boyutsuz ve büyük dosya reddedilir', async () => {
    expect((await up(new TextEncoder().encode('<svg onload=alert(1)>') as Uint8Array<ArrayBuffer>, 'ownerA', 'x.png')).status).toBe(415)
    expect(sniffMedia(new TextEncoder().encode('<!DOCTYPE html>'))).toBeNull()
    expect((await media.POST(req({ method: 'POST', body: {} }), ctx(A))).status).toBe(411)
    expect((await media.POST(req({ method: 'POST', body: {}, headers: { 'content-length': '99999999' } }), ctx(A))).status).toBe(413)
  })
  it('görsel ölçüsü dosyadan okunur; EXIF yönü uygulanır; bozuk görselde boş kalır', async () => {
    const { default: sharp } = await import('sharp')
    const img = sharp({ create: { width: 80, height: 60, channels: 3, background: '#123' } }).jpeg()
    const ok = (b: Buffer) => up(Uint8Array.from(b), 'ownerA', 'a.jpg').then(body)
    expect((await ok(await img.clone().toBuffer())).media).toMatchObject({ width: 80, height: 60 })
    expect((await ok(await img.clone().withMetadata({ orientation: 6 }).toBuffer())).media).toMatchObject({ width: 60, height: 80 })
    expect((await body(await up(PNG))).media).toMatchObject({ width: null, height: null })
  })
  it('saat dilimi yalnız geçerli IANA adı olabilir', async () => {
    for (const [timezone, want] of [['Europe/Berlin', 200], ['Mars/Olympus', 400], ['../etc', 400], [3, 400]] as const) expect((await settings.PATCH(req({ method: 'PATCH', body: { timezone } }), ctx(A))).status, String(timezone)).toBe(want)
  })
  it('kayıttaki anahtar başka alanı gösteriyorsa dosya yok sayılır', async () => {
    await fs.collection(Collections.SOCIAL_WORKSPACE_MEDIA).doc('abcdefgh1234').set({ workspaceId: A, key: `workspaces/${B}/media/abcdefgh1234/x.png`, contentType: 'image/png', fileName: 'x.png' })
    expect((await mediaItem.GET(req(), ctx(A, { assetId: 'abcdefgh1234' }))).status).toBe(404)
  })
})

describe('içerik ve deneme yayını', () => {
  const act = (id: string, action: string, uid = 'ownerA', ws = A) => contentItem.POST(req({ method: 'POST', uid, body: { action } }), ctx(ws, { contentId: id }))
  it('deneme yayını platforma istek göndermez ve öyle kaydedilir', async () => {
    const r = await body(await content.POST(req({ method: 'POST', uid: 'editorA', body: { text: 'Merhaba', accountIds: ['threads_1001'] } }), ctx(A)))
    const id = r.content.id
    expect((await act(id, 'test_publish', 'editorA')).status).toBe(403)
    const t = await body(await act(id, 'test_publish'))
    expect(t).toMatchObject({ simulated: true, results: [{ ok: true }] })
    expect(net).toEqual([])
    expect(fs.docs(Collections.SOCIAL_PUBLISH_RECORDS)).toHaveLength(0)
  })
  it('başka alanın hesabı, medyası ve içeriği kullanılamaz', async () => {
    const mk = (b: unknown, uid = 'ownerA', ws = A) => content.POST(req({ method: 'POST', uid, body: b }), ctx(ws))
    expect((await mk({ text: 'x', accountIds: ['threads_2001'] })).status).toBe(404)
    expect((await mk({ text: 'x', accountIds: ['facebook_9001'] })).status).toBe(404)
    expect((await mk({ text: 'x', mediaIds: ['abcdefgh1234'] })).status).toBe(404)
    const id = (await body(await mk({ text: 'B' }, 'ownerB', B))).content.id
    for (const a of ['submit', 'approve', 'test_publish']) expect((await act(id, a)).status, a).toBe(404)
    expect((await contentItem.PATCH(req({ method: 'PATCH', body: { text: 'ele geçirildi' } }), ctx(A, { contentId: id }))).status).toBe(404)
    expect((await body(await content.GET(req(), ctx(A)))).content).toEqual([])
  })
  it('onay zorunluysa onaysız deneme 409; düzenleme onayı düşürür', async () => {
    expect((await settings.PATCH(req({ method: 'PATCH', body: { requirePublishApproval: true } }), ctx(A))).status).toBe(200)
    const id = (await body(await content.POST(req({ method: 'POST', body: { text: 'x', accountIds: ['threads_1001'] } }), ctx(A)))).content.id
    expect((await act(id, 'test_publish')).status).toBe(409)
    await act(id, 'submit')
    expect((await act(id, 'approve', 'editorA')).status).toBe(403)
    await act(id, 'approve')
    await contentItem.PATCH(req({ method: 'PATCH', body: { text: 'y', accountIds: ['threads_1001'] } }), ctx(A, { contentId: id }))
    expect((await act(id, 'test_publish')).status).toBe(409)
  })
  it('gerçek müşteri alanında deneme yayını da kapalı', async () => {
    const id = (await body(await content.POST(req({ method: 'POST', uid: 'ownerL', body: { text: 'x' } }), ctx(LIVE)))).content.id
    expect((await act(id, 'test_publish', 'ownerL', LIVE)).status).toBe(409)
  })
})

describe('ekip', () => {
  it('davet bağlantısı müşteri paneline gider; kabul, tek kullanım, kaldırınca erişim biter', async () => {
    const inv = await body(await invitations.POST(req({ method: 'POST', body: { email: 'yeni@example.com', role: 'VIEWER' } }), ctx(A)))
    expect(inv.acceptPath).toMatch(/^\/social-studio\/invite#/)
    const token = inv.acceptPath.split('#')[1]
    expect((await accept.POST(req({ method: 'POST', uid: 'baskasi', body: { token } }))).status).toBe(403)
    expect((await accept.POST(req({ method: 'POST', uid: 'yeni', body: { token } }))).status).toBe(200)
    expect((await accept.POST(req({ method: 'POST', uid: 'yeni', body: { token } }))).status).not.toBe(200)
    expect((await accounts.GET(req({ uid: 'yeni' }), ctx(A))).status).toBe(200)
    expect((await members.PATCH(req({ method: 'PATCH', body: { uid: 'yeni', status: 'removed' } }), ctx(A))).status).toBe(200)
    expect((await accounts.GET(req({ uid: 'yeni' }), ctx(A))).status).toBe(404)
  })
  it('rol yükseltme: kimse kendini ya da üstünü yükseltemez', async () => {
    await member(A, 'adminA', 'WORKSPACE_ADMIN')
    for (const [uid, b] of [['viewerA', { uid: 'viewerA', role: 'WORKSPACE_OWNER' }], ['managerA', { uid: 'managerA', role: 'WORKSPACE_ADMIN' }], ['adminA', { uid: 'adminA', role: 'WORKSPACE_OWNER' }], ['adminA', { uid: 'ownerA', role: 'VIEWER' }]] as const)
      expect((await members.PATCH(req({ method: 'PATCH', uid, body: b }), ctx(A))).status, JSON.stringify(b)).toBe(403)
  })
})

describe('provider registry', () => {
  it('yedi platform, on beş yetenek, sekiz elle/canlı durum alanı eksiksiz', () => {
    expect(PROVIDER_IDS).toHaveLength(7)
    for (const id of PROVIDER_IDS) {
      expect(Object.keys(PROVIDERS[id].capabilities).sort()).toEqual([...PROVIDER_CAPABILITIES].sort())
      const st = platformStatus(id, { onboardingOpen: false, configured: true, connectable: !!connectablePlatform(id) })
      expect(Object.keys(st).sort()).toEqual([...STATUS_FIELDS].sort())
      for (const f of STATUS_FIELDS) expect(st[f].source === 'live' || /^\d{4}-\d\d-\d\d$/.test(st[f].checkedAt ?? ''), `${id}.${f}`).toBe(true)
      expect(st.public_onboarding.tone).toBe('off')
    }
    expect(connectablePlatform('whatsapp')).toBeNull()
    expect(connectablePlatform('x')).toBeNull()
  })
  it('sağlayıcı yanıtı sır ya da ortam adı içermez', async () => {
    const t = await (await providers.GET(req(), ctx(A))).text()
    expect(t).not.toMatch(/SOCIAL_|SECRET|1111111|FB_APP/)
  })
  it('anahtar sağlığı yalnız kayıttan', () => {
    const now = 1_000_000_000
    const t = (status: 'active' | 'needs_reauth' | 'disabled', tokenExpiresAt: number | null, tokenExpiryVerified = false) => tokenHealth({ status, tokenExpiresAt, tokenExpiryVerified }, now)
    expect([t('active', null), t('active', null, true), t('active', now - 1), t('active', now + 1000), t('active', now + 9e8), t('needs_reauth', null), t('disabled', null)]).toEqual(['unknown', 'no_expiry', 'expired', 'expiring', 'valid', 'rejected', 'removed'])
  })
})
