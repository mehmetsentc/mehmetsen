/**
 * Faz 04B §26 — inceleyici kapısı. Genel Social Studio bayrakları KAPALI, yalnız
 * SOCIAL_REVIEWER_ACCESS açık. Gerçek rotalar ve gerçek çalışan; Firestore bellek içi,
 * platform uçları TAKLİT (gerçek hiçbir platforma istek gitmez).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeFirestore } from '../accounts/testing/fakeFirestore'

const h = vi.hoisted(() => ({ db: null as unknown }))
const bucket = { file: (key: string) => ({ getSignedUrl: async () => [`https://storage.test/${key}`] }) }
vi.mock('next/server', async (orig) => ({ ...(await orig<typeof import('next/server')>()), after: () => undefined }))
vi.mock('@/lib/firebase/admin', () => ({
  getAdminFirestore: () => h.db,
  getAdminAuth: () => ({
    verifyIdToken: async (t: string) => {
      if (!t.startsWith('tok-')) throw new Error('bad token')
      return { uid: t.slice(4), email: `${t.slice(4)}@example.com`, email_verified: true }
    },
    getUser: async (uid: string) => ({ uid, email: `${uid}@example.com`, disabled: false }),
    getUserByEmail: async (email: string) => {
      const uid = email.split('@')[0]!
      if (uid === 'yok') throw new Error('not found')
      return { uid, email, disabled: false }
    },
    getUsers: async () => ({ users: [] }),
  }),
  getAdminStorage: () => ({ bucket: () => bucket }),
}))
vi.mock('@/lib/cmsSecrets.server', () => ({ isSuperAdminEmailServer: () => false, getBootstrapAdminUids: () => [] }))

import { Collections } from '@/lib/firebase/collections'
import { saveConnectedAccount } from '../accounts/connect/connectionStore'
import { saveEncryptedAccessToken } from '../accounts/secretStore'
import { runWorkspaceJob, runWorkspacePublishTick, workspaceJobId } from '../studio/publish'
import { createWorkspace } from './store'
import { membershipDocId } from './types'
import { parseReviewerGate, REVIEWER_MAX_DAILY } from './reviewerGate'
import { publishOpen } from './flags'
import * as admin from '@/app/api/admin/social/reviewer/route'
import * as list from '@/app/api/social-studio/workspaces/route'
import * as accounts from '@/app/api/social-studio/workspaces/[workspaceId]/accounts/route'
import * as check from '@/app/api/social-studio/workspaces/[workspaceId]/accounts/[accountId]/check/route'
import * as connect from '@/app/api/social-studio/workspaces/[workspaceId]/accounts/connect/route'
import * as content from '@/app/api/social-studio/workspaces/[workspaceId]/content/route'
import * as item from '@/app/api/social-studio/workspaces/[workspaceId]/content/[contentId]/route'
import * as members from '@/app/api/social-studio/workspaces/[workspaceId]/members/route'
import * as invitations from '@/app/api/social-studio/workspaces/[workspaceId]/invitations/route'
import * as settings from '@/app/api/social-studio/workspaces/[workspaceId]/settings/route'
import * as adminCreate from '@/app/api/admin/social/workspaces/route'
import * as legacyShare from '@/app/api/social/share/route'
import * as legacyConnect from '@/app/api/social/accounts/connect/route'
import * as legacyReconnect from '@/app/api/social/accounts/[id]/reconnect/route'

const ORIGIN = 'https://www.nahaber.com'
const ENV: Record<string, string> = {
  SOCIAL_REVIEWER_ACCESS: 'true', SECRET_ENCRYPTION_KEY: 'd'.repeat(64), CMS_SESSION_SECRET: 'test-cms-session-secret', SOCIAL_OAUTH_BASE_URL: ORIGIN,
  SOCIAL_FB_APP_ID: '1111111', SOCIAL_FB_APP_SECRET: 'fb', SOCIAL_THREADS_APP_ID: '3333333', SOCIAL_THREADS_APP_SECRET: 'th',
  SOCIAL_YT_CLIENT_ID: '4444444-abcdefgh12345678.apps.googleusercontent.com', SOCIAL_YT_CLIENT_SECRET: 'yt',
}
const FLAGS = ['SOCIAL_WORKSPACES_ENABLED', 'SOCIAL_WORKSPACE_ONBOARDING', 'SOCIAL_WORKSPACE_PUBLISHING']
const OK = 'threads_7001' // izinli test hesabı
const OTHER = 'threads_7002' // aynı alanda ama listede değil
const CORP = 'facebook_9001'
const CUSTOMER = 'ws_test_a'
let fs: FakeFirestore
let W: string
let calls: Array<{ method: string; path: string }>
let lost: boolean

const res = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status })
const writes = () => calls.filter((c) => c.method === 'POST' && c.path.endsWith('/threads_publish'))
async function platform(input: RequestInfo | URL, init?: RequestInit) {
  const u = new URL(String(input))
  const method = init?.method ?? 'GET'
  calls.push({ method, path: u.pathname })
  if (method === 'POST' && u.pathname.endsWith('/threads_publish')) {
    if (lost) throw new TypeError('fetch failed')
    return res({ id: '18000000000000001' })
  }
  if (method === 'POST') return res({ id: 'c1' })
  if (u.pathname.endsWith('/threads')) return res({ data: [] })
  return res({ id: u.pathname.split('/').pop(), status: 'FINISHED', permalink: 'https://www.threads.com/@x/post/1' })
}

const req = (uid: string, method = 'GET', body?: unknown) => new Request(`${ORIGIN}/api/x`, { method, headers: { authorization: `Bearer tok-${uid}`, origin: ORIGIN }, body: body === undefined ? undefined : JSON.stringify(body) })
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ctx = (extra: Record<string, string> = {}, ws = W): any => ({ params: Promise.resolve({ workspaceId: ws, ...extra }) })
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const json = async (r: Response): Promise<any> => ({ ...((await r.json()) as object), status: r.status })
const adminPost = async (body: unknown, uid = 'super') => json(await admin.POST(req(uid, 'POST', body)))
const update = (patch: Record<string, unknown>) => adminPost({ action: 'update', workspaceId: W, ...patch })
const spaces = async (uid: string) => (await json(await list.GET(req(uid)))).workspaces as Array<{ id: string; publishOpen: boolean }>
const account = async (id: string, workspaceId: string | null) => {
  const [p, externalId] = id.split('_') as [string, string]
  await fs.collection(Collections.SOCIAL_ACCOUNTS).doc(id).set({
    platform: p, externalId, ...(p === 'facebook' ? { facebook: { pageId: externalId } } : { threads: { threadsUserId: externalId } }), displayName: id, username: id, status: 'active',
    connectionMethod: p === 'facebook' ? 'facebook_login' : 'threads_oauth', ownership: workspaceId ? { citySlug: null, publisherId: null, workspaceId } : { citySlug: null, publisherId: null, central: true },
    tokenExpiresAt: null, tokenExpiryVerified: true, grantedPermissions: ['threads_basic', 'threads_content_publish'], permissionsVerifiedAt: 1, connectedBy: 'x', connectedAt: 1, createdAt: 1, updatedAt: 1,
  })
  await saveEncryptedAccessToken(id, `PLAINTOKEN_${id}`, p === 'facebook' ? 'facebook_page' : 'threads_user')
}
const draft = async (accountIds: string[], extra: Record<string, unknown> = {}) => json(await content.POST(req('rev', 'POST', { text: 'İnceleme metni', accountIds, ...extra }), ctx()))
const act = async (id: string, action: string, extra: Record<string, unknown> = {}) => json(await item.POST(req('rev', 'POST', { action, ...extra }), ctx({ contentId: id })))
const run = (id: string, acc: string) => runWorkspaceJob({ db: fs, bucket, sleep: async () => undefined } as never, workspaceJobId(id, acc))
const save = (externalId: string, workspaceId = W, actorUid = 'rev') =>
  saveConnectedAccount({ platform: 'threads', connectionMethod: 'threads_oauth', externalId, displayName: 'T', username: 't', platformAccountType: null, accessToken: 'PLAINTOKEN_NEW', tokenType: 'threads_user', tokenExpiresAt: null, tokenExpiryVerified: true, grantedPermissions: ['threads_basic', 'threads_content_publish'], permissionsVerifiedAt: 1, ownership: { citySlug: null, publisherId: null, workspaceId }, reconnectAccountId: null, actorUid, now: Date.now() })

beforeEach(async () => {
  for (const k of FLAGS) delete process.env[k]
  Object.assign(process.env, ENV)
  fs = new FakeFirestore()
  h.db = fs
  calls = []
  lost = false
  vi.stubGlobal('fetch', platform)
  for (const l of ['log', 'warn', 'error', 'info'] as const) vi.spyOn(console, l).mockImplementation(() => undefined)
  await fs.collection('users').doc('super').set({ role: 'super_admin' })
  await fs.collection('users').doc('cms').set({ role: 'managing_editor' })
  await createWorkspace(fs, { name: 'Ajans', kind: 'agency', ownerUid: 'ownerA', createdBy: 'p', isTest: true, id: CUSTOMER })
  const r = await adminPost({ action: 'create', email: 'rev@example.com', name: 'Meta İnceleme', days: 7 })
  expect(r.status, JSON.stringify(r)).toBe(200)
  W = r.workspaceId
  await account(CORP, null)
  await account('threads_8001', CUSTOMER)
  expect((await update({ enabled: true, publishing: true, accountIds: [OK], dailyPerAccount: 2 })).status).toBe(200)
  await account(OK, W)
  await account(OTHER, W)
})
afterEach(() => {
  for (const [path, d] of fs.store) expect(JSON.stringify(d), path).not.toContain('PLAINTOKEN')
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  for (const k of [...Object.keys(ENV), ...FLAGS]) delete process.env[k]
})

describe('§26 zorunlu güvenlik testleri', () => {
  it('R01–R02 inceleyici kurum ve müşteri hesaplarını göremez, onlarla yayın yapamaz', async () => {
    const a = await json(await accounts.GET(req('rev'), ctx()))
    expect(JSON.stringify(a)).not.toMatch(/9001|8001|PLAINTOKEN/)
    for (const id of [CORP, 'threads_8001']) expect((await draft([id])).status, id).toBe(404)
    expect((await json(await accounts.GET(req('rev'), ctx({}, CUSTOMER)))).status).toBe(404)
    expect((await json(await accounts.GET(req('rev'), ctx({}, 'ws_nahaber')))).status).toBe(404)
    expect(calls).toHaveLength(0)
  })
  it('R03–R04 yalnız listedeki hesap: bağlama, kontrol, yayın ve sonradan listeden çıkarma', async () => {
    expect(await save('7003')).toEqual({ ok: false, code: 'account_not_allowlisted' })
    expect(fs.store.has(`${Collections.SOCIAL_ACCOUNTS}/threads_7003`)).toBe(false)
    expect((await json(await admin.GET(req('super')))).items[0].refused).toEqual(['threads_7003'])
    expect((await json(await check.POST(req('rev', 'POST', {}), ctx({ accountId: OTHER })))).status).toBe(403)
    expect((await json(await connect.POST(req('rev', 'POST', { reconnectAccountId: OTHER, accountId: OTHER }), ctx()))).status).not.toBe(200)
    const bad = (await draft([OTHER])).content.id
    expect(await act(bad, 'publish')).toMatchObject({ status: 403, code: 'account_not_allowlisted' })
    const id = (await draft([OK])).content.id
    expect((await act(id, 'publish')).status).toBe(202)
    await update({ accountIds: [] })
    expect(await run(id, OK)).toMatchObject({ status: 'CANCELLED', code: 'account_not_allowlisted' })
    expect(calls).toHaveLength(0)
    await update({ accountIds: [OK] })
    const ok = (await draft([OK])).content.id
    await act(ok, 'publish')
    expect(await run(ok, OK)).toMatchObject({ status: 'PUBLISHED' })
    expect(writes()).toHaveLength(1)
  })
  it('R04b eski paylaşım uçları inceleme hesabına kapalıdır', async () => {
    await fs.collection(Collections.NEWS).doc('n1').set({ title: 'x', status: 'published' })
    expect((await json(await legacyShare.POST(req('rev', 'POST', { newsId: 'n1', accountId: OK, format: 'post' })))).status).toBeGreaterThanOrEqual(400)
    expect((await json(await legacyReconnect.POST(req('rev', 'POST', {}), { params: Promise.resolve({ id: OK }) }))).status).toBe(404)
    expect((await json(await legacyConnect.POST(req('rev', 'POST', { platform: 'threads', ownership: { kind: 'workspace', workspaceId: W } })))).status).toBe(403)
    expect(calls).toHaveLength(0)
  })
  it('R05–R06 public OAuth, onboarding ve diğer alanlar kapalı kalır', async () => {
    expect(await spaces('ownerA')).toEqual([])
    expect((await json(await accounts.GET(req('ownerA'), ctx({}, CUSTOMER)))).status).toBe(404)
    expect((await json(await connect.POST(req('ownerA', 'POST', { provider: 'threads' }), ctx({}, CUSTOMER)))).status).toBe(404)
    expect((await json(await adminCreate.POST(req('super', 'POST', { name: 'Yeni', kind: 'agency', isTest: true })))).status).toBe(404)
    for (const platform of ['facebook', 'instagram', 'threads']) expect(await json(await legacyConnect.POST(req('herkes', 'POST', { platform, ownership: { kind: 'user' } }))), platform).toMatchObject({ status: 409, code: 'public_onboarding_closed' })
    // İnceleme alanında yalnız üç Meta platformu.
    expect(await json(await connect.POST(req('rev', 'POST', { provider: 'youtube' }), ctx()))).toMatchObject({ status: 409 })
    expect((await json(await connect.POST(req('rev', 'POST', { provider: 'threads' }), ctx()))).status).toBe(200)
    expect(publishOpen({ isTest: true, kind: 'agency' })).toBe(false)
  })
  it('R07 süresi dolan üyelik, alan ya da kapı erişemez; kuyruktaki iş durur', async () => {
    const id = (await draft([OK])).content.id
    await act(id, 'publish')
    for (const [c, d, field] of [[Collections.SOCIAL_WORKSPACE_MEMBERS, membershipDocId(W, 'rev'), 'expiresAt'], [Collections.SOCIAL_WORKSPACES, W, 'expiresAt'], [Collections.SOCIAL_REVIEWER_ACCESS, W, 'until']] as const) {
      const before = (fs.store.get(`${c}/${d}`)! as Record<string, unknown>)[field]
      await fs.collection(c).doc(d).update({ [field]: Date.now() - 1 })
      expect(await spaces('rev'), c).toEqual([])
      expect((await json(await accounts.GET(req('rev'), ctx()))).status, c).toBe(404)
      expect(await save('7001'), c).toMatchObject({ ok: false, code: 'membership_revoked' })
      await fs.collection(c).doc(d).update({ [field]: before })
    }
    await fs.collection(Collections.SOCIAL_REVIEWER_ACCESS).doc(W).update({ until: Date.now() - 1 })
    expect(await run(id, OK)).toMatchObject({ status: 'CANCELLED' })
    expect(calls).toHaveLength(0)
  })
  it('R08 acil kapatma: kayıt ya da ortam bayrağı kapanınca istek, bağlama, kuyruk ve tur durur', async () => {
    const id = (await draft([OK])).content.id
    await act(id, 'publish')
    expect(await update({ enabled: false })).toMatchObject({ status: 200, gate: { enabled: false, publishing: false } })
    expect(await spaces('rev')).toEqual([])
    expect(await run(id, OK)).toMatchObject({ status: 'CANCELLED', code: 'member_not_allowed' })
    expect(await save('7001')).toMatchObject({ ok: false })
    // Yeniden açmak yayını açmaz.
    expect(await update({ enabled: true })).toMatchObject({ gate: { enabled: true, publishing: false } })
    const two = (await draft([OK])).content.id
    expect(await act(two, 'publish')).toMatchObject({ status: 409, code: 'publishing_closed' })
    delete process.env.SOCIAL_REVIEWER_ACCESS
    const reads = fs.reads
    expect(await runWorkspacePublishTick({ db: fs, bucket } as never)).toMatchObject({ enabled: false })
    expect(fs.reads).toBe(reads)
    expect((await json(await list.GET(req('rev')))).status).toBe(404)
    // Bayrak kapalıyken açılamaz ama kapatılabilir.
    expect((await update({ enabled: true })).status).toBe(409)
    expect((await update({ enabled: false })).status).toBe(200)
    expect(calls).toHaveLength(0)
  })
  it('R09 başka alanın medyası kullanılamaz', async () => {
    await fs.collection(Collections.SOCIAL_WORKSPACE_MEDIA).doc('imgAssetB1').set({ workspaceId: CUSTOMER, key: `workspaces/${CUSTOMER}/media/imgAssetB1/a.jpg`, fileName: 'a.jpg', contentType: 'image/jpeg', size: 10, uploadedBy: 'x', createdAt: 1 })
    expect((await draft([OK], { mediaIds: ['imgAssetB1'] })).status).toBe(404)
  })
  it('R10 onay zorunluysa inceleyici atlayamaz, ayarı da değiştiremez', async () => {
    await fs.collection(Collections.SOCIAL_WORKSPACES).doc(W).update({ settings: { requirePublishApproval: true } })
    const id = (await draft([OK])).content.id
    expect(await act(id, 'publish')).toMatchObject({ status: 409, code: 'approval_required' })
    await act(id, 'submit')
    expect((await act(id, 'approve')).status).toBe(403) // kendi içeriğini onaylayamaz
    expect(await act(id, 'publish')).toMatchObject({ status: 409 })
    expect((await json(await settings.PATCH(req('rev', 'PATCH', { requirePublishApproval: false }), ctx()))).status).toBe(403)
    expect((await json(await invitations.POST(req('rev', 'POST', { email: 'a@b.co', role: 'VIEWER' }), ctx()))).status).toBe(403)
    expect((await json(await members.PATCH(req('rev', 'PATCH', { uid: 'rev', role: 'WORKSPACE_OWNER' }), ctx()))).status).toBe(403)
  })
  it('R11 zaman aşımı mükerrer gönderi üretmez; günlük sınır kapıdan gelir', async () => {
    lost = true
    const id = (await draft([OK])).content.id
    await act(id, 'publish')
    expect(await run(id, OK)).toMatchObject({ status: 'UNCERTAIN' })
    await run(id, OK)
    await act(id, 'publish')
    await run(id, OK)
    expect(writes()).toHaveLength(1)
    lost = false
    const codes: unknown[] = []
    for (let i = 0; i < 2; i++) {
      const n = (await draft([OK], { text: `metin ${i}` })).content.id
      await act(n, 'publish')
      codes.push((await run(n, OK))?.code ?? null)
    }
    expect(codes[1]).toBe('daily_limit') // sınır 2: belirsiz gönderi de sayılır
    expect(writes()).toHaveLength(2)
  })
  it('R14 yönetim rolü ve inceleyici hakkı karışmaz', async () => {
    expect(await adminPost({ action: 'create', email: 'cms@example.com', name: 'X X' })).toMatchObject({ status: 409, code: 'user_has_cms_role' })
    expect(await adminPost({ action: 'create', email: 'yok@example.com', name: 'X X' })).toMatchObject({ status: 404 })
    for (const uid of ['rev', 'cms', 'ownerA']) {
      expect((await admin.GET(req(uid))).status, uid).toBe(403)
      expect((await adminPost({ action: 'update', workspaceId: W, enabled: true }, uid)).status, uid).toBe(403)
    }
    // Süper yönetici üye olmadan içeri giremez; inceleyiciye CMS rolü verilirse erişim durur.
    expect((await json(await accounts.GET(req('super'), ctx()))).status).toBe(404)
    await fs.collection('users').doc('rev').set({ role: 'editor' })
    expect((await json(await accounts.GET(req('rev'), ctx()))).status).toBe(404)
    expect(await spaces('rev')).toEqual([])
  })
})

describe('kapı kaydı', () => {
  it('kullanımdaki hesap test hesabı yapılamaz; biçim ve sınırlar denetlenir', async () => {
    expect(await update({ accountIds: [CORP] })).toMatchObject({ status: 409, code: 'account_in_use' })
    expect(await update({ accountIds: ['threads_8001'] })).toMatchObject({ status: 409, code: 'account_in_use' })
    for (const bad of [['youtube_1'], ['x'], 'threads_1', Array.from({ length: 7 }, (_, i) => `threads_${i}`)]) expect((await update({ accountIds: bad })).status).toBe(400)
    expect((await update({ dailyPerAccount: REVIEWER_MAX_DAILY + 1 })).status).toBe(400)
    expect((await adminPost({ action: 'update', workspaceId: CUSTOMER, enabled: true })).status).toBe(404)
    expect((await adminPost({ action: 'create', email: 'r2@example.com', name: 'X X', days: 31 })).status).toBe(400)
  })
  it('süre güncelleme kapı, alan ve üyeliği birlikte uzatır; 30 günü aşamaz ve birikmez', async () => {
    const ends = () => [`${Collections.SOCIAL_REVIEWER_ACCESS}/${W}`, `${Collections.SOCIAL_WORKSPACES}/${W}`, `${Collections.SOCIAL_WORKSPACE_MEMBERS}/${membershipDocId(W, 'rev')}`].map((k) => { const d = fs.store.get(k)! as Record<string, unknown>; return (d.until ?? d.expiresAt) as number })
    for (const days of [0, 31, 1.5, '30', null]) expect((await update({ days })).status, String(days)).toBe(400)
    // Süresi dolmuş erişim de aynı yolla yeniden geçerli olur.
    for (const [c, d, f] of [[Collections.SOCIAL_REVIEWER_ACCESS, W, 'until'], [Collections.SOCIAL_WORKSPACES, W, 'expiresAt'], [Collections.SOCIAL_WORKSPACE_MEMBERS, membershipDocId(W, 'rev'), 'expiresAt']] as const) await fs.collection(c).doc(d).update({ [f]: Date.now() - 1 })
    expect(await spaces('rev')).toEqual([])
    for (let i = 0; i < 2; i++) expect((await update({ days: 30 })).status).toBe(200)
    const e = ends()
    expect(new Set(e).size).toBe(1)
    expect(e[0]).toBeGreaterThan(Date.now() + 29 * 86_400_000)
    expect(e[0]).toBeLessThanOrEqual(Date.now() + 30 * 86_400_000)
    expect((await spaces('rev')).map((w) => w.id)).toContain(W)
    // Süre verilmeyen güncelleme bitişi değiştirmez.
    await update({ dailyPerAccount: 6 })
    expect(ends()).toEqual(e)
  })
  it('bozuk kayıt kapalı sayılır; genel bayraklar açıkken de kapı gerekir', async () => {
    expect(parseReviewerGate('w', { workspaceId: 'w', enabled: true })).toBeNull()
    expect(parseReviewerGate('w', { workspaceId: 'x', enabled: true, until: 9e15 })).toBeNull()
    expect(parseReviewerGate('w', { workspaceId: 'w', enabled: 'true', until: 9e15 })).toMatchObject({ enabled: false, publishing: false, userIds: [], accountIds: [] })
    for (const k of FLAGS) process.env[k] = 'true'
    await update({ enabled: false })
    expect((await spaces('rev')).map((w) => w.id)).not.toContain(W)
    delete process.env.SOCIAL_REVIEWER_ACCESS
    expect((await json(await accounts.GET(req('rev'), ctx()))).status).toBe(404)
  })
  it('değişiklikler denetim kaydına yazılır', () => {
    const actions = [...fs.store].filter(([p]) => p.startsWith(`${Collections.SOCIAL_WORKSPACE_AUDIT}/`)).map(([, d]) => (d as { action: string }).action)
    expect(actions).toEqual(expect.arrayContaining(['reviewer.create', 'reviewer.update']))
  })
})
