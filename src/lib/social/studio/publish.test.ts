/**
 * Faz 03.1 §22 — müşteri yayın geçidi güvenlik testleri (S01–S20) ve sonuç testleri.
 * Gerçek rotalar, gerçek yetki, gerçek defter ve gerçek çalışan; Firestore bellek içi,
 * platform uçları TAKLİT. Hiçbir gerçek platforma istek gitmez.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeFirestore } from '../accounts/testing/fakeFirestore'

const h = vi.hoisted(() => ({ db: null as unknown, after: [] as Array<() => Promise<unknown>>, signed: [] as string[] }))
const bucket = {
  file: (key: string) => ({
    getSignedUrl: async (o: { expires: number }) => {
      const url = `https://storage.test/${key}?X-Goog-Signature=SIGNED_SECRET&exp=${o.expires}`
      h.signed.push(url)
      return [url]
    },
  }),
}
vi.mock('next/server', async (orig) => ({ ...(await orig<typeof import('next/server')>()), after: (fn: () => Promise<unknown>) => void h.after.push(fn) }))
vi.mock('@/lib/firebase/admin', () => ({
  getAdminFirestore: () => h.db,
  getAdminAuth: () => ({
    verifyIdToken: async (t: string) => {
      if (!t.startsWith('tok-')) throw new Error('bad token')
      return { uid: t.slice(4), email: `${t.slice(4)}@example.com`, email_verified: true }
    },
    getUser: async (uid: string) => ({ uid, email: `${uid}@example.com`, disabled: false }),
  }),
  getAdminStorage: () => ({ bucket: () => bucket }),
}))
vi.mock('@/lib/cmsSecrets.server', () => ({ isSuperAdminEmailServer: () => false, getBootstrapAdminUids: () => [] }))

import { Collections } from '@/lib/firebase/collections'
import { saveEncryptedAccessToken } from '../accounts/secretStore'
import { claimPublish, countOpenUncertain, finishPublish, listOpenUncertain } from '../accounts/publishLedger'
import { claimDueJobs } from '../automation/jobs'
import { ENGAGEMENT_QUEUE } from '../engagement/collections'
import { PROVIDER_IDS, PROVIDERS } from '../providers/registry'
import { providerAdapter } from '../providers/adapters'
import { createWorkspace } from '../workspace/store'
import { membershipDocId, type WorkspaceRole } from '../workspace/types'
import { targetProblem, threadsLength, type WorkspaceContent } from './content'
import { fromZonedInput, toZonedInput } from './time'
import { authorizeCore } from '../workspace/authorize'
import { aggregateStatus, enqueuePublish, runWorkspaceJob, runWorkspacePublishTick, workspaceJobId, WS_LEASE_MS, type WorkspaceJob } from './publish'
import * as list from '@/app/api/social-studio/workspaces/[workspaceId]/content/route'
import * as postsRoute from '@/app/api/social-studio/workspaces/[workspaceId]/posts/route'
import * as item from '@/app/api/social-studio/workspaces/[workspaceId]/content/[contentId]/route'

const ORIGIN = 'https://www.nahaber.com'
const ENV: Record<string, string> = { SOCIAL_WORKSPACES_ENABLED: 'true', SOCIAL_WORKSPACE_PUBLISHING: 'true', SECRET_ENCRYPTION_KEY: 'd'.repeat(64), CMS_SESSION_SECRET: 'test-cms-session-secret' }
const A = 'ws_test_a'
const B = 'ws_test_b'
const LIVE = 'ws_customer'
const REVIEW = 'ws_reviewer'
const FB = 'facebook_1001'
const IG = 'instagram_1002'
const TH = 'threads_1003'
const IMG = 'imgAssetA1'
const MIN = 60_000
let fs: FakeFirestore

// ── Taklit platform ────────────────────────────────────────────────────────
type Mode = 'ok' | 'reject' | 'timeout_after_accept' | 'timeout_lost' | 'server_error' | 'no_id' | 'token_dead' | 'container_error' | 'container_slow' | 'unreadable' | 'ignored' | 'gone_unreadable' | 'access_lost'
let mode: Mode
let calls: Array<{ method: string; host: string; path: string; body: URLSearchParams }>
let posts: Array<{ id: string; owner: string; text: string; at: number }>
let containers: Map<string, { status: string; text: string }>
let onContainer: (() => Promise<void>) | null
const res = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'x-fb-trace-id': 'TraceAbc123' } })
const metaError = (code: number, status = 400, error_subcode?: number) => res({ error: { message: 'ham platform metni EAAG_LEAK', code, error_subcode, type: 'OAuthException' } }, status)
async function platform(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const u = new URL(String(input))
  const method = init?.method ?? 'GET'
  const body = new URLSearchParams(init?.body ? String(init.body) : '')
  calls.push({ method, host: u.host, path: u.pathname, body })
  const seg = u.pathname.split('/').filter(Boolean).slice(1)
  if (method === 'DELETE' || (method === 'POST' && seg.length === 1)) {
    const i = posts.findIndex((x) => x.id === seg[0])
    if (mode === 'token_dead') return metaError(190)
    if (mode === 'reject') return metaError(200, 403)
    if (mode === 'timeout_lost') throw new TypeError('fetch failed')
    if (mode === 'access_lost') return metaError(100, 400, 33)
    if (i < 0) return mode === 'gone_unreadable' ? metaError(100, 400, 33) : metaError(100, 404)
    if (mode !== 'ignored') {
      if (method === 'DELETE') posts.splice(i, 1)
      else posts[i]!.text = body.get('message') ?? ''
    }
    if (mode === 'timeout_after_accept') throw new TypeError('fetch failed')
    return res({ success: true })
  }
  if (method === 'POST') {
    const [owner, op] = seg as [string, string]
    if (mode === 'token_dead') return metaError(190)
    if (op === 'media' || op === 'threads') {
      const id = `c${containers.size + 1}`
      containers.set(id, { status: mode === 'container_error' ? 'ERROR' : mode === 'container_slow' ? 'IN_PROGRESS' : 'FINISHED', text: body.get('caption') ?? body.get('text') ?? '' })
      await onContainer?.()
      return res({ id })
    }
    if (mode === 'reject') return metaError(100)
    if (mode === 'server_error') return metaError(2, 503)
    if (mode === 'timeout_lost') throw new TypeError('fetch failed')
    const c = containers.get(body.get('creation_id') ?? '')
    if (c) c.status = 'PUBLISHED'
    const id = op === 'feed' || op === 'photos' ? `${owner}_${9000 + posts.length}` : `17841405793187${200 + posts.length}`
    posts.push({ id, owner, text: c?.text ?? body.get('message') ?? body.get('caption') ?? '', at: Date.now() })
    if (mode === 'timeout_after_accept') throw new TypeError('fetch failed')
    if (mode === 'no_id') return res({})
    return op === 'photos' ? res({ id: '777', post_id: id }) : res({ id })
  }
  const [id, feed] = seg as [string, string | undefined]
  if (mode === 'access_lost') return feed ? metaError(10, 403) : metaError(100, 400, 33)
  if (feed) return res({ data: posts.filter((p) => p.owner === id).map((p) => ({ id: p.id, message: p.text, caption: p.text, text: p.text, created_time: new Date(p.at).toISOString(), timestamp: new Date(p.at).toISOString(), permalink: `https://www.instagram.com/p/${p.id}/`, permalink_url: `https://www.facebook.com/${p.id}` })) })
  const c = containers.get(id)
  if (c) return res({ status_code: c.status, status: c.status, id })
  const p = posts.find((x) => x.id === id)
  return p && mode !== 'unreadable' ? res({ id, message: p.text, permalink: `https://www.threads.com/@x/post/${id}`, permalink_url: `https://www.facebook.com/${id}` }) : mode === 'gone_unreadable' ? metaError(10, 400) : metaError(100, 404)
}
const writes = () => calls.filter((c) => c.method !== 'GET')

// ── Kurulum ────────────────────────────────────────────────────────────────
const member = (ws: string, uid: string, role: WorkspaceRole, status = 'active') =>
  fs.collection(Collections.SOCIAL_WORKSPACE_MEMBERS).doc(membershipDocId(ws, uid)).set({ workspaceId: ws, uid, role, status, invitedBy: 'seed', acceptedAt: 1, createdAt: 1, updatedAt: 1, expiresAt: null })
const GRANTS = { facebook: ['pages_manage_posts', 'pages_show_list', 'pages_read_engagement'], instagram: ['instagram_business_basic', 'instagram_business_content_publish'], threads: ['threads_basic', 'threads_content_publish'] }
async function seedAccount(id: string, workspaceId: string | null, extra: Record<string, unknown> = {}) {
  const [platformId, externalId] = id.split('_') as [keyof typeof GRANTS, string]
  await fs.collection(Collections.SOCIAL_ACCOUNTS).doc(id).set({
    platform: platformId,
    externalId,
    ...(platformId === 'facebook' ? { facebook: { pageId: externalId } } : platformId === 'instagram' ? { instagram: { igUserId: externalId, accountType: 'BUSINESS' } } : { threads: { threadsUserId: externalId } }),
    displayName: id,
    username: id,
    status: 'active',
    connectionMethod: platformId === 'facebook' ? 'facebook_login' : platformId === 'instagram' ? 'instagram_login' : 'threads_oauth',
    ownership: workspaceId ? { citySlug: null, publisherId: null, workspaceId } : { citySlug: null, publisherId: null, central: true },
    tokenExpiresAt: null,
    tokenExpiryVerified: true,
    grantedPermissions: GRANTS[platformId],
    permissionsVerifiedAt: 1,
    connectedBy: 'x',
    connectedAt: 1,
    createdAt: 1,
    updatedAt: 1,
    ...extra,
  })
  await saveEncryptedAccessToken(id, `PLAINTOKEN_${id}`, platformId === 'facebook' ? 'facebook_page' : platformId === 'instagram' ? 'instagram_user' : 'threads_user')
}
const seedMedia = (id: string, ws: string, contentType = 'image/jpeg', size = 1000) =>
  fs.collection(Collections.SOCIAL_WORKSPACE_MEDIA).doc(id).set({ workspaceId: ws, key: `workspaces/${ws}/media/${id}/a.jpg`, fileName: 'a.jpg', contentType, size, uploadedBy: 'x', createdAt: 1 })

const req = (uid: string, method: string, body?: unknown) => new Request(`${ORIGIN}/api/social-studio/x`, { method, headers: { authorization: `Bearer tok-${uid}`, origin: ORIGIN }, body: body === undefined ? undefined : JSON.stringify(body) })
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ctx = (workspaceId: string, contentId = ''): any => ({ params: Promise.resolve({ workspaceId, contentId }) })
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const json = async (r: Response): Promise<any> => ({ ...((await r.json()) as object), status: r.status })
const create = async (body: Record<string, unknown>, uid = 'ownerA', ws = A) => json(await list.POST(req(uid, 'POST', body), ctx(ws)))
const newId = async (body: Record<string, unknown>, uid = 'ownerA', ws = A): Promise<string> => (await create(body, uid, ws)).content.id
const act = async (id: string, action: string, uid = 'ownerA', extra: Record<string, unknown> = {}, ws = A) => json(await item.POST(req(uid, 'POST', { action, ...extra }), ctx(ws, id)))
const edit = async (id: string, body: Record<string, unknown>, uid = 'ownerA') => json(await item.PATCH(req(uid, 'PATCH', body), ctx(A, id)))
const doc = <T = Record<string, unknown>>(c: string, id: string) => fs.store.get(`${c}/${id}`) as T | undefined
const content = (id: string) => doc<WorkspaceContent>(Collections.SOCIAL_WORKSPACE_CONTENT, id)!
const job = (id: string, acc: string) => doc<WorkspaceJob & Record<string, unknown>>(Collections.SMM_QUEUE, workspaceJobId(id, acc))
const ledger = (id: string, acc: string, f = 'post') => doc(Collections.SOCIAL_PUBLISH_RECORDS, `${id}__${acc}__${f}`)
const run = (id: string, acc: string, now?: () => number) => runWorkspaceJob({ db: fs, bucket, sleep: async () => undefined, ...(now ? { now } : {}) }, workspaceJobId(id, acc))
const tick = (at: number) => runWorkspacePublishTick({ db: fs, bucket, sleep: async () => undefined, now: () => at })
const setWs = (ws: string, patch: Record<string, unknown>) => fs.collection(Collections.SOCIAL_WORKSPACES).doc(ws).update(patch)
const requireApproval = () => setWs(A, { settings: { ...(doc(Collections.SOCIAL_WORKSPACES, A)!.settings as object), requirePublishApproval: true } })

beforeEach(async () => {
  Object.assign(process.env, ENV)
  fs = new FakeFirestore()
  h.db = fs
  h.after = []
  h.signed = []
  mode = 'ok'
  calls = []
  posts = []
  containers = new Map()
  onContainer = null
  vi.stubGlobal('fetch', platform)
  for (const l of ['log', 'warn', 'error', 'info'] as const) vi.spyOn(console, l).mockImplementation(() => undefined)
  for (const [id, owner, isTest] of [[A, 'ownerA', true], [B, 'ownerB', true], [LIVE, 'ownerL', false], [REVIEW, 'reviewer', true]] as const) {
    const r = await createWorkspace(fs, { name: id, kind: 'agency', ownerUid: owner, createdBy: 'platform', isTest, id })
    if (!r.ok) throw new Error(r.code)
  }
  for (const [uid, role] of [['manager', 'SOCIAL_MEDIA_MANAGER'], ['editor', 'CONTENT_EDITOR'], ['approver', 'APPROVER'], ['viewer', 'VIEWER']] as const) await member(A, uid, role)
  for (const a of [FB, IG, TH]) await seedAccount(a, A)
  await seedAccount('facebook_2001', B)
  await seedAccount('facebook_9001', null) // kurumsal
  await seedMedia(IMG, A)
  await seedMedia('imgAssetB1', B)
})
afterEach(() => {
  // Her testin sonunda: hiçbir belgede ve günlükte anahtar, imzalı adres ya da ham platform metni yok.
  const logs = JSON.stringify([console.log, console.warn, console.error, console.info].map((f) => (f as unknown as { mock: { calls: unknown[] } }).mock.calls))
  for (const s of ['PLAINTOKEN', 'SIGNED_SECRET', 'EAAG_LEAK']) {
    expect(logs).not.toContain(s)
    for (const [path, d] of fs.store) expect(JSON.stringify(d), path).not.toContain(s)
  }
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  for (const k of [...Object.keys(ENV), 'SOCIAL_WORKSPACE_ONBOARDING']) delete process.env[k]
})

describe('§22 zorunlu güvenlik testleri', () => {
  it('S01 A alanı, B alanının hesabıyla yayın yapamaz', async () => {
    expect((await create({ text: 'x', accountIds: ['facebook_2001'] })).status).toBe(404)
    // Kayıt elle bozulmuş olsa bile geçit ve çalışan yeniden denetler.
    const id = await newId({ text: 'x', accountIds: [FB] })
    await fs.collection(Collections.SOCIAL_WORKSPACE_CONTENT).doc(id).update({ accountIds: ['facebook_2001'] })
    expect((await act(id, 'publish')).status).toBe(404)
    expect((await act(id, 'publish', 'ownerB', {}, B)).status).toBe(404)
    expect((await act(id, 'publish', 'ownerB', {}, A)).status).toBe(404)
    expect(writes()).toHaveLength(0)
  })
  it('S02 A alanı, B alanının medyasını kullanamaz', async () => {
    expect((await create({ text: 'x', accountIds: [FB], mediaIds: ['imgAssetB1'] })).status).toBe(404)
    const id = await newId({ text: 'x', accountIds: [FB], mediaIds: [IMG] })
    await act(id, 'publish')
    await fs.collection(Collections.SOCIAL_WORKSPACE_MEDIA).doc(IMG).update({ workspaceId: B, key: `workspaces/${B}/media/${IMG}/a.jpg` })
    expect(await run(id, FB)).toMatchObject({ status: 'FAILED', code: 'media_not_found' })
    expect(h.signed).toHaveLength(0)
    expect(writes()).toHaveLength(0)
  })
  it('S03 izleyici yayınlayamaz, iptal edemez, denetleyemez', async () => {
    const id = await newId({ text: 'x', accountIds: [FB] })
    for (const a of ['publish', 'cancel', 'check', 'approve', 'submit']) expect((await act(id, a, 'viewer')).status, a).toBe(403)
    expect(job(id, FB)).toBeUndefined()
  })
  it('S04 editör onayı atlayamaz; onaylayan kendi içeriğini onaylayamaz (sahip hariç)', async () => {
    await requireApproval()
    const id = await newId({ text: 'x', accountIds: [FB] }, 'editor')
    for (const a of ['publish', 'approve']) expect((await act(id, a, 'editor')).status, a).toBe(403)
    expect(await act(id, 'publish', 'manager')).toMatchObject({ status: 409, code: 'approval_required' })
    // İstemcinin gönderdiği durum ve onay alanları yok sayılır.
    await edit(id, { text: 'x', accountIds: [FB], status: 'approved', approval: { id: 'sahte', hash: 'x' } }, 'editor')
    expect(content(id)).toMatchObject({ status: 'draft', approval: null })
    const own = await newId({ text: 'y', accountIds: [FB] }, 'manager')
    await act(own, 'submit', 'manager')
    expect(await act(own, 'approve', 'manager')).toMatchObject({ status: 403, code: 'self_approval' })
    expect((await act(own, 'approve', 'approver')).status).toBe(200)
    expect((await act(own, 'publish', 'manager')).status).toBe(202)
  })
  it('S05 içerik değişince eski onay kullanılamaz (zamanlanmış iş dahil)', async () => {
    await requireApproval()
    const id = await newId({ text: 'ilk', accountIds: [FB] })
    await act(id, 'submit')
    await act(id, 'approve')
    const at = Date.now() + 10 * MIN
    expect((await act(id, 'publish', 'ownerA', { scheduledAt: at })).status).toBe(202)
    expect((await edit(id, { text: 'değişti', accountIds: [FB] })).status).toBe(200)
    expect(await act(id, 'publish')).toMatchObject({ status: 409, code: 'approval_required' })
    await tick(at + 1000)
    expect(job(id, FB)).toMatchObject({ status: 'CANCELLED', code: 'content_changed' })
    // Onay belgesi yerinde bırakılıp metin doğrudan değiştirilse de özet tutmaz.
    const id2 = await newId({ text: 'a', accountIds: [FB] })
    await act(id2, 'submit')
    await act(id2, 'approve')
    await fs.collection(Collections.SOCIAL_WORKSPACE_CONTENT).doc(id2).update({ text: 'b' })
    expect((await act(id2, 'publish')).status).toBe(409)
    expect(writes()).toHaveLength(0)
  })
  it('S06 üyeliği kaldırılan ya da yetkisi düşen kişinin bekleyen işi yayınlanmaz', async () => {
    for (const change of [() => member(A, 'manager', 'SOCIAL_MEDIA_MANAGER', 'removed'), () => member(A, 'manager', 'CONTENT_EDITOR')]) {
      await member(A, 'manager', 'SOCIAL_MEDIA_MANAGER')
      const id = await newId({ text: 'x', accountIds: [FB] }, 'manager')
      expect((await act(id, 'publish', 'manager')).status).toBe(202)
      await change()
      expect(await run(id, FB)).toMatchObject({ status: 'CANCELLED', code: 'member_not_allowed' })
    }
    expect(writes()).toHaveLength(0)
  })
  it('S06b üyelik, platform medyayı hazırlarken kaldırılırsa yayın çağrısı yapılmaz', async () => {
    const id = await newId({ text: 'x', accountIds: [TH] }, 'manager')
    await act(id, 'publish', 'manager')
    onContainer = () => member(A, 'manager', 'SOCIAL_MEDIA_MANAGER', 'removed')
    expect(await run(id, TH)).toMatchObject({ status: 'CANCELLED', code: 'member_not_allowed' })
    expect(writes().map((c) => c.path.split('/').pop())).toEqual(['threads'])
    expect(ledger(id, TH)).toMatchObject({ status: 'failed', containerId: 'c1' })
  })
  it('S07 kapatılan / duraklatılan hesap yayınlayamaz', async () => {
    for (const status of ['disabled', 'paused', 'needs_reauth']) {
      await seedAccount(FB, A)
      const id = await newId({ text: 'x', accountIds: [FB] })
      await act(id, 'publish')
      await seedAccount(FB, A, { status })
      expect(await run(id, FB), status).toMatchObject({ status: 'CANCELLED', code: 'account_not_ready' })
      const id2 = await newId({ text: 'x', accountIds: [FB] })
      expect((await act(id2, 'publish')).status).toBe(422)
    }
    expect(writes()).toHaveLength(0)
  })
  it('S08 yayın izni verilmemiş hesap yayınlayamaz', async () => {
    const id = await newId({ text: 'x', accountIds: [FB] })
    await act(id, 'publish')
    await seedAccount(FB, A, { grantedPermissions: ['pages_show_list'] })
    expect(await run(id, FB)).toMatchObject({ status: 'FAILED', code: 'validation' })
    const id2 = await newId({ text: 'x', accountIds: [FB] })
    expect(await act(id2, 'publish')).toMatchObject({ status: 422, code: 'target_problem' })
    expect(writes()).toHaveLength(0)
  })
  it('S09 sandbox / planlanan platform müşteri yayını olarak sunulmaz', () => {
    for (const id of ['tiktok', 'whatsapp', 'x', 'youtube'] as const) {
      expect(PROVIDERS[id].customerPublish, id).toBeNull()
      expect(PROVIDERS[id].customerPublishNote, id).toBeTruthy()
      expect(providerAdapter(id)?.customer ?? null, id).toBeNull()
    }
    const tiktok = { platform: 'tiktok', status: 'active' } as never
    expect(targetProblem(tiktok, { text: 'x', texts: {}, link: null }, [], 1)).toMatch(/sandbox/)
  })
  it('S10 aynı istek ikinci gönderi üretmez: çift tıklama, iki çalışan, yeniden istek', async () => {
    const id = await newId({ text: 'tek', accountIds: [FB] })
    const auth = await authorizeCore(fs, 'ownerA', A, 'content:publish')
    if (!auth.ok) throw new Error('yetki')
    const both = await Promise.all([enqueuePublish(fs, { access: auth.access, id }), enqueuePublish(fs, { access: auth.access, id })])
    expect(both.map((r) => r.ok).sort()).toEqual([false, true])
    expect((await act(id, 'publish')).status).toBe(409)
    await Promise.all([run(id, FB), run(id, FB), tick(Date.now() + 1)])
    expect(posts).toHaveLength(1)
    expect((await act(id, 'publish')).status).toBe(409)
    // İş belgesi elle yeniden sıraya alınsa bile defter ikinci gönderiyi engeller.
    await fs.collection(Collections.SMM_QUEUE).doc(workspaceJobId(id, FB)).update({ status: 'QUEUED', wsDueAt: 1 })
    expect(await run(id, FB)).toMatchObject({ status: 'PUBLISHED' })
    expect(posts).toHaveLength(1)
    expect(ledger(id, FB)!.idempotencyKey).toMatch(/^[0-9a-f]{40}$/)
  })
  it('S11 zaman aşımından sonra kontrolsüz yeniden deneme olmaz', async () => {
    mode = 'timeout_after_accept'
    const id = await newId({ text: 'x', accountIds: [FB] })
    await act(id, 'publish')
    await run(id, FB)
    mode = 'ok'
    for (const m of [1, 6, 11, 60, 600]) await tick(Date.now() + m * MIN)
    expect((await act(id, 'publish')).status).toBe(409)
    expect(posts).toHaveLength(1)
    expect(writes()).toHaveLength(1)
  })
  it('S12 belirsiz sonuç «yayınlandı» görünmez', async () => {
    for (const m of ['timeout_after_accept', 'timeout_lost', 'server_error', 'no_id', 'unreadable'] as const) {
      mode = m
      const id = await newId({ text: `x ${m}`, accountIds: [FB] })
      await act(id, 'publish')
      expect((await run(id, FB))?.status, m).toBe('UNCERTAIN')
      expect(content(id).status, m).toBe('uncertain')
      expect(content(id).targets[FB]!.category).toBe('UNCERTAIN')
    }
  })
  it('S13 sonuç anahtarsız ve imzalı adressiz saklanır', async () => {
    const id = await newId({ text: 'görsel', accountIds: [IG], mediaIds: [IMG] })
    await act(id, 'publish')
    await run(id, IG)
    expect(h.signed).toHaveLength(1)
    expect(ledger(id, IG)).toMatchObject({ workspaceId: A, contentId: id, status: 'succeeded', containerId: 'c1', externalPostId: '17841405793187200', providerRequestId: 'TraceAbc123' })
    const out = JSON.stringify(await json(await list.GET(req('viewer', 'GET'), ctx(A))))
    expect(out).not.toMatch(/PLAINTOKEN|SIGNED_SECRET|access_token|storage\.test/)
    // (afterEach tüm belgeleri ve günlükleri ayrıca tarar.)
  })
  it('S14 platform yöneticisi rolü müşteri alanında yayın hakkı vermez', async () => {
    await fs.collection('users').doc('superadmin').set({ role: 'super_admin' })
    const id = await newId({ text: 'x', accountIds: [FB] })
    expect((await act(id, 'publish', 'superadmin')).status).toBe(404)
    expect((await list.GET(req('superadmin', 'GET'), ctx(A))).status).toBe(404)
  })
  it('S15 çalışan, hesap sahipliğini çalışma anında doğrular', async () => {
    const id = await newId({ text: 'x', accountIds: [FB] })
    for (const owner of [B, null]) {
      await seedAccount(FB, A)
      await act(id, 'publish')
      await seedAccount(FB, owner)
      expect(await run(id, FB)).toMatchObject({ status: 'CANCELLED', code: 'account_not_in_workspace' })
    }
    // İş belgesindeki alan değiştirilse de B'nin yetkisiyle A'nın hesabı kullanılamaz.
    await seedAccount(FB, A)
    await act(id, 'publish')
    await fs.collection(Collections.SMM_QUEUE).doc(workspaceJobId(id, FB)).update({ workspaceId: B, requestedBy: 'ownerB' })
    expect((await run(id, FB))?.status).toBe('CANCELLED')
    expect(writes()).toHaveLength(0)
  })
  it('S16 onayı geri alınan zamanlanmış yayın yapılmaz', async () => {
    await requireApproval()
    const id = await newId({ text: 'x', accountIds: [FB] })
    await act(id, 'submit')
    await act(id, 'approve')
    const at = Date.now() + 10 * MIN
    await act(id, 'publish', 'ownerA', { scheduledAt: at })
    expect(content(id).status).toBe('scheduled')
    expect((await act(id, 'reject', 'approver')).status).toBe(200)
    await tick(at + 1)
    expect(job(id, FB)).toMatchObject({ status: 'CANCELLED', code: 'approval_required' })
    expect(writes()).toHaveLength(0)
  })
  it('S17 inceleme hesabı kurumsal hesapları göremez ve kullanamaz', async () => {
    await fs.collection('users').doc('reviewer').set({ role: 'super_admin' }) // CMS rolü burada işe yaramaz
    for (const acc of ['facebook_9001', FB, 'facebook_2001']) expect((await create({ text: 'x', accountIds: [acc] }, 'reviewer', REVIEW)).status, acc).toBe(404)
    expect((await act('x', 'publish', 'reviewer', {}, A)).status).toBe(404)
    const id = await newId({ text: 'x' }, 'reviewer', REVIEW)
    await fs.collection(Collections.SOCIAL_WORKSPACE_CONTENT).doc(id).update({ accountIds: ['facebook_9001'] })
    expect((await act(id, 'publish', 'reviewer', {}, REVIEW)).status).toBe(404)
  })
  it('S18 bayrak kapalıyken müşteri yayını çalışmaz; kuyruktaki iş de durur', async () => {
    await seedAccount('facebook_3001', LIVE)
    const live = await newId({ text: 'x', accountIds: ['facebook_3001'] }, 'ownerL', LIVE)
    // Yayın bayrağı açık ama herkese açık onboarding kapalı: gerçek müşteri yayınlayamaz.
    expect(await act(live, 'publish', 'ownerL', {}, LIVE)).toMatchObject({ status: 409, code: 'publishing_closed' })
    const id = await newId({ text: 'x', accountIds: [FB] })
    await act(id, 'publish')
    delete process.env.SOCIAL_WORKSPACE_PUBLISHING
    const reads = fs.reads
    expect(await tick(Date.now() + MIN)).toEqual({ enabled: false, recovered: 0, processed: 0 })
    expect(fs.reads).toBe(reads) // kapalı bayrak: hiç okuma yok
    expect(await run(id, FB)).toMatchObject({ status: 'CANCELLED', code: 'publishing_closed' })
    expect((await act(id, 'publish')).status).toBe(409)
    expect(writes()).toHaveLength(0)
  })
  it('S19 kurumsal yayın motoru etkilenmez', async () => {
    const id = await newId({ text: 'x', accountIds: [FB, TH] })
    await act(id, 'publish')
    // Kurum çalışanı müşteri işini hiç almaz ve sırası tıkanmaz.
    await fs.collection(Collections.SMM_QUEUE).doc('auto__haber1__facebook_9001__post').set({ id: 'auto__haber1__facebook_9001__post', kind: 'account_automation', status: 'queued', autoDueAt: 5, attempts: 0, history: [] })
    expect((await claimDueJobs(Date.now() + MIN, 1)).map((j) => j.id)).toEqual(['auto__haber1__facebook_9001__post'])
    expect(job(id, FB)!.status).toBe('QUEUED')
    // Müşteri belirsizi kurum listesinde ve sayacında yok; etkileşim kuyruğuna satır düşmez.
    mode = 'timeout_lost'
    await run(id, FB)
    mode = 'ok'
    await run(id, TH)
    expect((await listOpenUncertain(Date.now()))).toEqual([])
    expect((await countOpenUncertain(Date.now())).count).toBe(0)
    expect(fs.docs(ENGAGEMENT_QUEUE)).toEqual([])
    // Haber kaydı bugünkü alanlarla yazılır, müşteri alanı eklenmez.
    const c = await claimPublish({ newsId: 'haber1', accountId: 'facebook_9001', platform: 'facebook', format: 'post', force: false, actorUid: 'cron', now: Date.now() })
    expect(c.ok).toBe(true)
    if (c.ok) await finishPublish({ recordId: c.recordId, attemptId: c.attemptId, status: 'succeeded', externalPostId: '9001_123456', errorCode: null, actorUid: 'cron', now: Date.now() })
    expect(Object.keys(ledger('haber1', 'facebook_9001')!)).not.toEqual(expect.arrayContaining(['workspaceId']))
    expect(fs.docs(ENGAGEMENT_QUEUE)).toHaveLength(1)
    // Haber yolu müşteri kaydını, müşteri yolu haber kaydını devralamaz.
    expect(await claimPublish({ newsId: id, accountId: TH, platform: 'threads', format: 'post', force: true, actorUid: 'x', now: Date.now() })).toMatchObject({ ok: false, code: 'invalid' })
  })
  it('S20 adaptör yalnız gerçekten desteklediği türleri bildirir', async () => {
    const kinds = Object.fromEntries(PROVIDER_IDS.map((p) => [p, PROVIDERS[p].customerPublish?.kinds ?? null]))
    expect(kinds).toEqual({ facebook: ['text', 'link', 'image'], instagram: ['image', 'video'], threads: ['text', 'link', 'image'], whatsapp: null, tiktok: null, x: null, youtube: null })
    for (const p of PROVIDER_IDS) expect(!!providerAdapter(p)?.customer, p).toBe(!!PROVIDERS[p].customerPublish)
    await seedMedia('vidAssetA1', A, 'video/mp4')
    await seedMedia('pngAssetA1', A, 'image/png')
    await seedMedia('webpAsset1', A, 'image/webp')
    const bad: Array<[string, Record<string, unknown>]> = [[IG, {}], [IG, { mediaIds: ['pngAssetA1'] }], [FB, { mediaIds: ['vidAssetA1'] }], [TH, { mediaIds: ['vidAssetA1'] }], [FB, { mediaIds: ['webpAsset1'] }], [FB, { mediaIds: [IMG, 'pngAssetA1'] }], [IG, { mediaIds: [IMG], link: 'https://example.com' }], [TH, { text: 'a'.repeat(501) }]]
    for (const [acc, extra] of bad) expect((await act(await newId({ text: 'x', accountIds: [acc], ...extra }), 'publish')).status, JSON.stringify([acc, extra]).slice(0, 90)).toBe(422)
    expect(writes()).toHaveLength(0)
  })
})

describe('yayın sonuçları', () => {
  const go = async (acc: string, extra: Record<string, unknown> = {}) => {
    const id = await newId({ text: 'Merhaba https://example.com/a', accountIds: [acc], ...extra })
    const r = await act(id, 'publish')
    expect(r.status, JSON.stringify(r)).toBe(202)
    return { id, out: await run(id, acc) }
  }
  it('Facebook metin, bağlantı ve görsel: metin aynen gider, kimlik ve bağlantı saklanır', async () => {
    const t = await go(FB)
    expect(t.out).toMatchObject({ status: 'PUBLISHED', externalPostId: '1001_9000', permalink: 'https://www.facebook.com/1001_9000' })
    expect(writes()[0]).toMatchObject({ host: 'graph.facebook.com', path: '/v25.0/1001/feed' })
    expect(writes()[0]!.body.get('message')).toBe('Merhaba https://example.com/a')
    await go(FB, { link: 'https://example.com/b' })
    expect(writes()[1]!.body.get('link')).toBe('https://example.com/b')
    const p = await go(FB, { mediaIds: [IMG] })
    expect(writes()[2]!.path).toBe('/v25.0/1001/photos')
    expect(ledger(p.id, FB)).toMatchObject({ externalMediaId: '777', externalPostId: '1001_9002' })
    expect(content(p.id).status).toBe('published')
  })
  it('Instagram görsel ve Reels: girişe göre doğru sunucu, kapsayıcı yayından önce deftere yazılır', async () => {
    onContainer = async () => undefined
    const { id, out } = await go(IG, { mediaIds: [IMG] })
    expect(out?.status).toBe('PUBLISHED')
    expect(writes().map((c) => [c.host, c.path])).toEqual([['graph.instagram.com', '/v25.0/1002/media'], ['graph.instagram.com', '/v25.0/1002/media_publish']])
    expect(ledger(id, IG)).toMatchObject({ containerId: 'c1', externalMediaId: '17841405793187200' })
    // Facebook Login ile bağlanmış Instagram, graph.facebook.com kullanır.
    await seedAccount(IG, A, { connectionMethod: 'facebook_login', grantedPermissions: ['instagram_basic', 'instagram_content_publish', 'pages_read_engagement', 'pages_show_list'] })
    await saveEncryptedAccessToken(IG, 'PLAINTOKEN_fb', 'facebook_page')
    await seedMedia('vidAssetA1', A, 'video/mp4')
    calls = []
    const v = await go(IG, { mediaIds: ['vidAssetA1'] })
    expect(v.out?.status).toBe('PUBLISHED')
    expect(writes()[0]).toMatchObject({ host: 'graph.facebook.com' })
    expect(writes()[0]!.body.get('media_type')).toBe('REELS')
    expect(ledger(v.id, IG, 'reel')).toMatchObject({ status: 'succeeded', format: 'reel' })
  })
  it('Threads metin ve görsel', async () => {
    expect((await go(TH)).out?.status).toBe('PUBLISHED')
    expect((await go(TH, { mediaIds: [IMG] })).out?.status).toBe('PUBLISHED')
    expect(writes().map((c) => c.body.get('media_type')).filter(Boolean)).toEqual(['TEXT', 'IMAGE'])
    expect(threadsLength('aé🎉')).toBe(6)
  })
  it('kapsayıcı hatalı ya da geç kalırsa yayın çağrısı yapılmaz; sonuç kesin başarısızdır', async () => {
    for (const m of ['container_error', 'container_slow'] as const) {
      mode = m
      calls = []
      expect((await go(TH)).out, m).toMatchObject({ status: 'FAILED' })
      expect(writes(), m).toHaveLength(1)
    }
  })
  it('platform reddi: güvenli metin, yalnız başarısız hedef yeniden gönderilir', async () => {
    const id = await newId({ text: 'x', accountIds: [FB, TH] })
    await act(id, 'publish')
    await run(id, FB)
    mode = 'reject'
    expect(await run(id, TH)).toMatchObject({ status: 'FAILED', code: 'platform_rejected' })
    expect(content(id)).toMatchObject({ status: 'partial' })
    expect((await edit(id, { text: 'y', accountIds: [FB, TH] })).status).toBe(409)
    mode = 'ok'
    expect(await act(id, 'publish')).toMatchObject({ status: 202, queued: 1 })
    expect((await run(id, TH))?.status).toBe('PUBLISHED')
    expect(posts.filter((p) => p.owner === '1001')).toHaveLength(1)
    expect(content(id).status).toBe('published')
  })
  it('geçersiz anahtar hesabı yeniden bağlantıya düşürür', async () => {
    mode = 'token_dead'
    expect((await go(FB)).out).toMatchObject({ status: 'FAILED', code: 'token_invalid' })
    expect(doc(Collections.SOCIAL_ACCOUNTS, FB)!.status).toBe('needs_reauth')
  })
  it('rota işi yanıt sonrasına bırakır; tarayıcı kapansa da tamamlanır', async () => {
    const id = await newId({ text: 'x', accountIds: [FB] })
    await act(id, 'publish')
    expect(content(id).status).toBe('publishing')
    expect(h.after).toHaveLength(1)
    await h.after[0]!()
    expect(content(id).status).toBe('published')
  })
  it('çalışan ölürse: yayın başlamadıysa yeniden sıraya, başladıysa belirsiz', async () => {
    const id = await newId({ text: 'x', accountIds: [FB, TH] })
    await act(id, 'publish')
    const t0 = Date.now()
    const dead = { status: 'PROCESSING', wsDueAt: null, wsLeaseUntil: t0 + WS_LEASE_MS, attemptId: 'olu', attempts: 1, claimedAt: t0 }
    for (const a of [FB, TH]) await fs.collection(Collections.SMM_QUEUE).doc(workspaceJobId(id, a)).update(dead)
    await claimPublish({ newsId: id, accountId: TH, platform: 'threads', format: 'post', force: false, actorUid: 'ownerA', workspace: { workspaceId: A, contentId: id, approvalId: null, idempotencyKey: 'k' }, now: t0 + 1 })
    await tick(t0 + MIN)
    expect(writes()).toHaveLength(0) // kira dolmadan dokunulmaz
    await tick(t0 + WS_LEASE_MS + 1)
    expect(job(id, FB)).toMatchObject({ status: 'PUBLISHED', attempts: 2 })
    expect(job(id, TH)).toMatchObject({ status: 'UNCERTAIN' })
    expect(posts).toHaveLength(1)
  })
  it('günlük sınır', async () => {
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date())
    await fs.collection(Collections.SOCIAL_AUTOMATION_COUNTERS).doc(`ws__${FB}`).set({ accountId: FB, day, count: 50, lastSentAt: 1, updatedAt: 1 })
    expect((await go(FB)).out).toMatchObject({ status: 'FAILED', code: 'daily_limit' })
    expect(writes()).toHaveLength(0)
  })
  it('zamanlama: sınırlar, saatinden önce çalışmaz, iptal edilebilir', async () => {
    const id = await newId({ text: 'x', accountIds: [FB] })
    for (const bad of [Date.now() - 1, Date.now() + MIN, Date.now() + 90 * 86_400_000, '2027', 1.5]) expect((await act(id, 'publish', 'ownerA', { scheduledAt: bad })).status).toBe(400)
    const at = Date.now() + 10 * MIN
    await act(id, 'publish', 'ownerA', { scheduledAt: at })
    expect(h.after).toHaveLength(0)
    await tick(at - 1)
    expect(posts).toHaveLength(0)
    expect((await act(id, 'cancel')).status).toBe(200)
    await tick(at + 1)
    expect(posts).toHaveLength(0)
    expect(content(id).status).toBe('cancelled')
    await act(id, 'publish', 'ownerA', { scheduledAt: at })
    await tick(at + 1)
    expect(posts).toHaveLength(1)
  })
})

describe('belirsiz sonucu denetleme (yalnız okur)', () => {
  const uncertain = async (acc: string, m: Mode) => {
    mode = m
    const id = await newId({ text: `Belirsiz ${m}`, accountIds: [acc] })
    await act(id, 'publish')
    await run(id, acc)
    expect(content(id).status).toBe('uncertain')
    mode = 'ok'
    calls = []
    return id
  }
  it('platform almışsa bulunur ve yayınlandı olur', async () => {
    for (const acc of [FB, TH]) {
      const id = await uncertain(acc, 'timeout_after_accept')
      expect((await act(id, 'check', 'ownerA', { accountId: acc })).target, acc).toMatchObject({ status: 'PUBLISHED' })
      expect(ledger(id, acc)).toMatchObject({ status: 'succeeded' })
      expect(writes()).toHaveLength(0)
    }
  })
  it('kimlik alınmış ama okunamamış gönderi sonradan doğrulanır', async () => {
    const id = await uncertain(FB, 'unreadable')
    expect(content(id).targets[FB]!.code).toBe('verification_pending')
    expect((await act(id, 'check', 'ownerA', { accountId: FB })).target.status).toBe('PUBLISHED')
    expect(ledger(id, FB)!.verifiedAt).toBeTypeOf('number')
  })
  it('Threads kapsayıcısı yayınlanmadıysa ancak bekleme süresinden sonra «yayınlanmadı» olur ve yeniden gönderilebilir', async () => {
    const id = await uncertain(TH, 'timeout_lost')
    expect((await act(id, 'check', 'ownerA', { accountId: TH })).target.status).toBe('UNCERTAIN')
    await fs.collection(Collections.SMM_QUEUE).doc(workspaceJobId(id, TH)).update({ claimedAt: Date.now() - 11 * MIN })
    expect((await act(id, 'check', 'ownerA', { accountId: TH })).target.status).toBe('FAILED')
    expect(writes()).toHaveLength(0)
    expect((await act(id, 'publish')).status).toBe(202)
    expect((await run(id, TH))?.status).toBe('PUBLISHED')
    expect(posts).toHaveLength(1)
  })
  it('Facebook’ta bulunamayan gönderi «yayınlanmadı» sayılmaz', async () => {
    const id = await uncertain(FB, 'timeout_lost')
    await fs.collection(Collections.SMM_QUEUE).doc(workspaceJobId(id, FB)).update({ claimedAt: Date.now() - 60 * MIN })
    expect((await act(id, 'check', 'ownerA', { accountId: FB })).target.status).toBe('UNCERTAIN')
    expect((await act(id, 'publish')).status).toBe(409)
  })
  it('başka alan denetleyemez', async () => {
    const id = await uncertain(FB, 'timeout_lost')
    expect((await act(id, 'check', 'ownerB', { accountId: FB }, B)).status).toBe(404)
    expect((await act(id, 'check', 'ownerA', { accountId: '__proto__' })).status).toBe(404)
  })
})

it('içerik durumu yalnız hedeflerden türetilir', () => {
  const t = (...s: string[]) => Object.fromEntries(s.map((status, i) => [i, { status }])) as never
  expect([aggregateStatus(t('PUBLISHED', 'PUBLISHED'), null), aggregateStatus(t('PUBLISHED', 'FAILED'), null), aggregateStatus(t('PUBLISHED', 'UNCERTAIN'), null), aggregateStatus(t('QUEUED'), 5), aggregateStatus(t('QUEUED', 'PROCESSING'), 5), aggregateStatus(t('CANCELLED'), null), aggregateStatus(t('FAILED', 'CANCELLED'), null)]).toEqual(['published', 'partial', 'uncertain', 'scheduled', 'publishing', 'cancelled', 'failed'])
})

describe('platforma özel metin, görsel ölçüsü, saat dilimi', () => {
  it('her platform kendi metnini alır; özel metin onay özetine girer', async () => {
    const id = await newId({ text: 'Ortak', texts: { threads: 'Yalnız Threads', instagram: 'seçili değil', tiktok: 'x' }, accountIds: [FB, TH] })
    expect(content(id).texts).toEqual({ threads: 'Yalnız Threads' })
    await act(id, 'submit')
    await act(id, 'approve')
    await fs.collection(Collections.SOCIAL_WORKSPACE_CONTENT).doc(id).update({ texts: { threads: 'sonradan' } })
    await requireApproval()
    expect((await act(id, 'publish')).status).toBe(409)
    await fs.collection(Collections.SOCIAL_WORKSPACE_CONTENT).doc(id).update({ texts: { threads: 'Yalnız Threads' } })
    expect((await act(id, 'publish')).status).toBe(202)
    for (const a of [FB, TH]) await run(id, a)
    expect(posts.map((p) => [p.owner, p.text])).toEqual([['1001', 'Ortak'], ['1003', 'Yalnız Threads']])
  })
  it('uzun ortak metin, kısa özel metinle Threads’e gider; belirsiz sonuç özel metinle aranır', async () => {
    const text = 'a'.repeat(600)
    expect((await act(await newId({ text, accountIds: [TH] }), 'publish')).status).toBe(422)
    mode = 'timeout_after_accept'
    const id = await newId({ text, texts: { threads: 'kısa' }, accountIds: [TH] })
    await act(id, 'publish')
    await run(id, TH)
    mode = 'ok'
    expect((await act(id, 'check', 'ownerA', { accountId: TH })).target.status).toBe('PUBLISHED')
  })
  it('belgelenen en-boy sınırı dışındaki görsel Instagram’a gönderilmez; Facebook’a gönderilir', async () => {
    const dims = (width: number, height: number) => fs.collection(Collections.SOCIAL_WORKSPACE_MEDIA).doc(IMG).update({ width, height })
    for (const [w, h2, want] of [[1080, 1350, 202], [1080, 1440, 422], [1910, 1000, 202], [2000, 1000, 422]] as const) {
      await dims(w, h2)
      const r = await act(await newId({ text: 'x', mediaIds: [IMG], accountIds: [IG] }), 'publish')
      expect(r.status, `${w}x${h2}`).toBe(want)
      if (want === 422) expect(r.error).toContain(`${w}×${h2}`)
    }
    expect((await act(await newId({ text: 'x', mediaIds: [IMG], accountIds: [FB] }), 'publish')).status).toBe(202)
  })
  it('duvar saati alanın diliminde çevrilir; var olmayan saat reddedilir', () => {
    expect(fromZonedInput('2027-01-10T09:30', 'Europe/Istanbul')).toBe(Date.UTC(2027, 0, 10, 6, 30))
    expect(fromZonedInput('2027-07-10T09:30', 'America/New_York')).toBe(Date.UTC(2027, 6, 10, 13, 30))
    expect(fromZonedInput('2027-03-14T02:30', 'America/New_York')).toBeNull()
    expect(fromZonedInput('2027-11-07T01:30', 'America/New_York')).toBe(Date.UTC(2027, 10, 7, 5, 30))
    expect(fromZonedInput('2027-02-31T10:00', 'UTC')).toBeNull()
    expect(toZonedInput(Date.UTC(2027, 0, 9, 21, 0), 'Europe/Istanbul')).toBe('2027-01-10T00:00')
  })
})

describe('Gönderi Merkezi', () => {
  const posted = async (extra: Record<string, unknown> = {}, accountIds = [FB]) => {
    const id = await newId({ text: 'İlk metin', accountIds, ...extra })
    await act(id, 'publish')
    for (const a of accountIds) await run(id, a)
    calls = []
    return id
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = async (q = '', uid = 'ownerA', ws = A): Promise<any> => json(await postsRoute.GET(new Request(`${ORIGIN}/api/x${q}`, { headers: { authorization: `Bearer tok-${uid}`, origin: ORIGIN } }), ctx(ws)))
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const detail = async (id: string, acc: string, uid = 'ownerA', ws = A): Promise<any> => json(await item.GET(new Request(`${ORIGIN}/api/x?account=${acc}`, { headers: { authorization: `Bearer tok-${uid}`, origin: ORIGIN } }), ctx(ws, id)))
  const manage = (id: string, action: 'edit_post' | 'remove_post', uid = 'ownerA', extra: Record<string, unknown> = {}) => act(id, action, uid, { accountId: FB, ...extra })

  it('hesap başına satır, süzgeç ve sayfalama; başka alan görünmez', async () => {
    const id = await posted({}, [FB, TH])
    await newId({ text: 'hesapsız taslak' })
    await newId({ text: 'B gizli' }, 'ownerB', B)
    const all = await rows()
    expect(all.posts.map((p: { state: string; accountId: string | null }) => [p.state, p.accountId]).sort()).toEqual([['draft', null], ['published', FB], ['published', TH]])
    expect((await rows('?state=published&platform=threads')).posts).toMatchObject([{ contentId: id, accountId: TH }])
    expect((await rows(`?account=${FB}`)).posts).toHaveLength(1)
    for (const bad of ['?state=x', '?platform=__proto__', '?cursor=../x']) expect((await rows(bad)).status, bad).toBe(400)
    expect(JSON.stringify(await rows('', 'ownerB', B))).not.toContain('İlk metin')
    expect((await rows('', 'ownerB', A)).status).toBe(404)
    for (let i = 0; i < 60; i++) await newId({ text: `t${i}` })
    const seen: string[] = []
    let cursor = ''
    do {
      const r = await rows(cursor ? `?cursor=${cursor}` : '')
      seen.push(...r.posts.map((p: { contentId: string; accountId: string }) => `${p.contentId}:${p.accountId}`))
      cursor = r.nextCursor ?? ''
    } while (cursor)
    expect(seen).toHaveLength(63)
    expect(new Set(seen).size).toBe(63)
  })
  it('ayrıntı: kim, ne zaman, geçmiş, yapılabilenler; sır ve nesne anahtarı yok', async () => {
    const id = await posted({ mediaIds: [IMG] }, [FB, IG])
    const f = await detail(id, FB)
    expect(f).toMatchObject({ status: 200, attempts: 1, history: [{ status: 'succeeded' }], actions: { remove: null } })
    expect(f.actions.edit).toMatch(/fotoğraflı/)
    expect((await detail(id, IG)).actions).toMatchObject({ edit: expect.stringMatching(/Instagram/), remove: expect.stringMatching(/Instagram/) })
    expect(JSON.stringify(f)).not.toMatch(/workspaces\/|PLAINTOKEN/)
    expect((await detail(id, 'facebook_2001')).status).toBe(404)
    expect((await detail(id, FB, 'ownerB', B)).status).toBe(404)
  })
  it('Facebook metni düzenlenir ve geri okunarak doğrulanır', async () => {
    const id = await posted()
    expect(await manage(id, 'edit_post', 'ownerA', { text: 'Yeni metin' })).toMatchObject({ status: 200, state: 'edited' })
    expect(writes()).toMatchObject([{ method: 'POST', path: '/v25.0/1001_9000' }])
    expect(posts[0]!.text).toBe('Yeni metin')
    expect(content(id)).toMatchObject({ status: 'published', text: 'İlk metin', targets: { [FB]: { status: 'PUBLISHED', edited: { text: 'Yeni metin', by: 'ownerA' } } } })
    expect((await rows()).posts[0]).toMatchObject({ text: 'Yeni metin' })
    mode = 'ignored'
    expect(await manage(id, 'edit_post', 'ownerA', { text: 'Üçüncü' })).toMatchObject({ status: 409, code: 'unconfirmed' })
    expect(content(id).targets[FB]!.edited!.text).toBe('Yeni metin')
  })
  it('Facebook gönderisi silinir; silinen içerik bir daha gönderilemez', async () => {
    const id = await posted()
    expect(await manage(id, 'remove_post')).toMatchObject({ status: 200, state: 'removed' })
    expect(writes()).toMatchObject([{ method: 'DELETE', path: '/v25.0/1001_9000' }])
    expect(content(id)).toMatchObject({ status: 'removed', targets: { [FB]: { status: 'REMOVED', permalink: null } } })
    expect(ledger(id, FB)).toMatchObject({ status: 'succeeded', removedBy: 'ownerA' })
    for (const a of ['publish', 'submit']) expect((await act(id, a)).status, a).toBe(409)
    expect((await edit(id, { text: 'yeniden', accountIds: [FB] })).status).toBe(409)
    expect((await manage(id, 'remove_post')).status).toBe(409)
    expect(posts).toHaveLength(0)
  })
  it('kısmen yayınlanmış içerikte silinen hedef yeniden gönderilmez', async () => {
    const id = await newId({ text: 'x', accountIds: [FB, TH] })
    await act(id, 'publish')
    await run(id, FB)
    mode = 'reject'
    await run(id, TH)
    mode = 'ok'
    await manage(id, 'remove_post')
    expect(content(id).status).toBe('partial')
    expect(await act(id, 'publish')).toMatchObject({ status: 202, queued: 1 })
    await run(id, TH)
    expect(posts.map((p) => p.owner)).toEqual(['1003'])
    expect(content(id).status).toBe('published')
  })
  it('silme kanıtlanmadan «silindi» denmez; kaybolan yanıt sonradan çözülür', async () => {
    const id = await posted()
    mode = 'ignored'
    expect(await manage(id, 'remove_post')).toMatchObject({ status: 409, code: 'unconfirmed' })
    expect(content(id).targets[FB]!.status).toBe('PUBLISHED')
    mode = 'reject'
    expect(await manage(id, 'remove_post')).toMatchObject({ status: 409, code: 'platform_rejected' })
    mode = 'timeout_after_accept'
    expect(await manage(id, 'remove_post')).toMatchObject({ status: 200, state: 'removed' })
    // Platformda elle silinmiş gönderi: bizim sildiğimiz kanıtlanamaz.
    const other = await (mode = 'ok', posted())
    posts = []
    expect(await manage(other, 'remove_post')).toMatchObject({ status: 409, code: 'missing_on_platform' })
    expect(content(other).targets[FB]!.status).toBe('PUBLISHED')
  })
  it('silinen gönderi okunamıyorsa ikinci silme isteğinin «yok» yanıtı kanıttır', async () => {
    const id = await posted()
    mode = 'gone_unreadable'
    expect(await manage(id, 'remove_post')).toMatchObject({ status: 200, state: 'removed' })
    expect(writes().map((c) => c.method)).toEqual(['DELETE', 'DELETE'])
    expect(content(id).targets[FB]!.status).toBe('REMOVED')
    // Canlıdaki kayıt: istek önceden kabul edildi, sonuç belirsiz kaldı; yeniden deneme çözer.
    const stuck = await (mode = 'ok', posted())
    mode = 'ignored'
    expect(await manage(stuck, 'remove_post')).toMatchObject({ code: 'unconfirmed' })
    mode = 'gone_unreadable'
    posts = []
    expect(await manage(stuck, 'remove_post')).toMatchObject({ status: 200, state: 'removed' })
    // Erişim düştüyse aynı 100/33 gelir; gönderi hâlâ yayındadır, «silindi» denmez.
    const live = await (mode = 'ok', posted())
    mode = 'ignored'
    expect(await manage(live, 'remove_post')).toMatchObject({ code: 'unconfirmed' })
    mode = 'access_lost'
    expect((await manage(live, 'remove_post')).status).toBe(409)
    expect(content(live).targets[FB]!.status).toBe('PUBLISHED')
    expect(posts).toHaveLength(1)
    posts = []
    // Bizim silme isteğimiz yoksa «yok» yanıtı silindi sayılmaz.
    const other = await (mode = 'ok', posted())
    mode = 'gone_unreadable'
    posts = []
    expect(await manage(other, 'remove_post')).toMatchObject({ status: 409, code: 'missing_on_platform' })
  })
  it('yetki: editör, izleyici ve başka alan yapamaz; onay zorunluysa metni yalnız sahip değiştirir', async () => {
    const id = await posted()
    for (const uid of ['editor', 'viewer']) for (const a of ['edit_post', 'remove_post'] as const) expect((await manage(id, a, uid, { text: 'y' })).status, uid).toBe(403)
    expect((await act(id, 'remove_post', 'ownerB', { accountId: FB }, B)).status).toBe(404)
    for (const accountId of ['__proto__', 'facebook_9001', null]) expect((await act(id, 'remove_post', 'ownerA', { accountId })).status).toBe(404)
    await requireApproval()
    expect((await manage(id, 'edit_post', 'manager', { text: 'y' })).status).toBe(403)
    expect((await detail(id, FB, 'manager')).actions.edit).toMatch(/Onay zorunlu/)
    delete process.env.SOCIAL_WORKSPACE_PUBLISHING
    expect((await manage(id, 'remove_post')).status).toBe(409)
    expect(writes()).toHaveLength(0)
  })
  it('yalnız defterdeki gönderiye dokunur: içerik belgesindeki sahte kimlik işe yaramaz', async () => {
    const id = await posted()
    const t = content(id).targets[FB]!
    await fs.collection(Collections.SOCIAL_WORKSPACE_CONTENT).doc(id).update({ targets: { [FB]: { ...t, externalPostId: '1001_1' } } })
    expect(await manage(id, 'remove_post')).toMatchObject({ status: 409, code: 'no_record' })
    expect(writes()).toHaveLength(0)
  })
  it('desteklenmeyen platformda istek gitmez; geçersiz anahtar hesabı yeniden bağlantıya düşürür', async () => {
    const t = await posted({}, [TH])
    expect(await act(t, 'remove_post', 'ownerA', { accountId: TH })).toMatchObject({ status: 409, code: 'unsupported' })
    expect(writes()).toHaveLength(0)
    const id = await posted()
    mode = 'token_dead'
    expect(await manage(id, 'remove_post')).toMatchObject({ status: 409, code: 'token_invalid' })
    expect(doc(Collections.SOCIAL_ACCOUNTS, FB)!.status).toBe('needs_reauth')
  })
})
