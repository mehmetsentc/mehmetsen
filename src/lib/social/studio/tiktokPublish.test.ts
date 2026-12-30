/**
 * Müşteri TikTok yayını: gerçek rotalar, gerçek defter, gerçek çalışan; Firestore bellek içi,
 * TikTok uçları TAKLİT. Hiçbir gerçek platforma istek gitmez.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createHash } from 'node:crypto'
import { FakeFirestore } from '../accounts/testing/fakeFirestore'

const h = vi.hoisted(() => ({ db: null as unknown }))
const bucket = { file: (key: string) => ({ getSignedUrl: async () => [`https://storage.googleapis.com/b/${key}?X-Goog-Signature=SIGNED_SECRET`] }) }
vi.mock('next/server', async (orig) => ({ ...(await orig<typeof import('next/server')>()), after: () => undefined }))
vi.mock('@/lib/firebase/admin', () => ({
  getAdminFirestore: () => h.db,
  getAdminAuth: () => ({
    verifyIdToken: async (t: string) => ({ uid: t.slice(4), email: `${t.slice(4)}@example.com`, email_verified: true }),
    getUser: async (uid: string) => ({ uid, email: `${uid}@example.com`, disabled: false }),
  }),
  getAdminStorage: () => ({ bucket: () => bucket }),
}))
vi.mock('@/lib/cmsSecrets.server', () => ({ isSuperAdminEmailServer: () => false, getBootstrapAdminUids: () => [] }))

import { Collections } from '@/lib/firebase/collections'
import { saveEncryptedAccessToken } from '../accounts/secretStore'
import { providerAdapter } from '../providers/adapters'
import { createWorkspace } from '../workspace/store'
import { membershipDocId } from '../workspace/types'
import { contentHash, type WorkspaceContent } from './content'
import { runWorkspaceJob, workspaceJobId } from './publish'
import { parseTikTokChoices, tiktokChoicesProblem } from './tiktokOptions'
import * as list from '@/app/api/social-studio/workspaces/[workspaceId]/content/route'
import * as item from '@/app/api/social-studio/workspaces/[workspaceId]/content/[contentId]/route'
import * as creator from '@/app/api/social-studio/workspaces/[workspaceId]/accounts/[accountId]/tiktok/route'

const ORIGIN = 'https://www.nahaber.com'
const ENV: Record<string, string> = { SOCIAL_WORKSPACES_ENABLED: 'true', SOCIAL_WORKSPACE_PUBLISHING: 'true', SOCIAL_TIKTOK_CUSTOMER_PUBLISHING: 'true', SECRET_ENCRYPTION_KEY: 'd'.repeat(64), CMS_SESSION_SECRET: 'test-cms-session-secret', SOCIAL_TIKTOK_CLIENT_KEY: 'awtestclientkey01', SOCIAL_TIKTOK_CLIENT_SECRET: 'x' }
const A = 'ws_test_a'
const TT = 'tiktok_-000openA'
const VID = 'vidAssetA1'
const PUB = 'v_pub_file~v2-1.7300'
const CHOICES = { privacyLevel: 'SELF_ONLY', allowComment: true, consent: true }

type Call = { method: string; url: string; json: Record<string, unknown> | null; type: string | null }
let fs: FakeFirestore
let calls: Call[]
let status: string
let failReason: string | undefined
let info: Record<string, unknown>
let upload: 'ok' | 'lost' | 'reject'
let init: 'ok' | 'spam' | 'dead'
let onDownload: (() => Promise<void>) | null
let onUpload: (() => void) | null

const res = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s })
const data = (d: unknown) => res({ data: d, error: { code: 'ok' } })
async function platform(input: RequestInfo | URL, o?: RequestInit): Promise<Response> {
  const url = String(input)
  const body = typeof o?.body === 'string' && o.body.startsWith('{') ? JSON.parse(o.body) : null
  calls.push({ method: o?.method ?? 'GET', url, json: body, type: new Headers(o?.headers).get('content-type') })
  if (url.includes('/oauth/token')) return res({ access_token: 'ACCESSTOKEN_X', expires_in: 86400, refresh_token: 'PLAINTOKEN_TT', refresh_expires_in: 9999999, open_id: '-000openA', scope: 'user.info.basic,video.publish' })
  if (url.includes('creator_info')) return data(info)
  if (url.startsWith('https://storage.googleapis.com/')) {
    await onDownload?.()
    return new Response(new Uint8Array(2000))
  }
  if (url.includes('/video/init/')) return init === 'ok' ? data({ publish_id: PUB, upload_url: 'https://upload.test/UPLOAD_SECRET' }) : res({ error: { code: init === 'dead' ? 'access_token_invalid' : 'spam_risk_too_many_posts', message: 'ham metin EAAG_LEAK' } }, init === 'dead' ? 401 : 403)
  if (url.startsWith('https://upload.test/')) {
    onUpload?.()
    if (upload === 'lost') throw new TypeError('fetch failed')
    return new Response(null, { status: upload === 'reject' ? 400 : 201 })
  }
  if (url.includes('/status/fetch/')) return data({ status, fail_reason: failReason })
  throw new Error(`beklenmeyen istek ${url}`)
}
const hits = (part: string) => calls.filter((c) => c.url.includes(part))

const req = (uid: string, method: string, body?: unknown) => new Request(`${ORIGIN}/api/social-studio/x`, { method, headers: { authorization: `Bearer tok-${uid}`, origin: ORIGIN }, body: body === undefined ? undefined : JSON.stringify(body) })
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ctx = (extra: Record<string, string> = {}, workspaceId = A): any => ({ params: Promise.resolve({ workspaceId, ...extra }) })
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const json = async (r: Response): Promise<any> => ({ ...((await r.json()) as object), status: r.status })
const create = async (extra: Record<string, unknown> = {}) => (await json(await list.POST(req('ownerA', 'POST', { text: 'Merhaba #dünya', accountIds: [TT], mediaIds: [VID], tiktok: { [TT]: CHOICES }, ...extra }), ctx()))).content.id as string
const act = async (id: string, action: string, extra: Record<string, unknown> = {}) => json(await item.POST(req('ownerA', 'POST', { action, ...extra }), ctx({ contentId: id })))
const info_ = async (uid = 'ownerA', accountId = TT) => json(await creator.POST(req(uid, 'POST'), ctx({ accountId })))
const doc = <T = Record<string, unknown>>(c: string, id: string) => fs.store.get(`${c}/${id}`) as T | undefined
const content = (id: string) => doc<WorkspaceContent>(Collections.SOCIAL_WORKSPACE_CONTENT, id)!
const ledger = (id: string) => doc(Collections.SOCIAL_PUBLISH_RECORDS, `${id}__${TT}__reel`)
const run = (id: string) => runWorkspaceJob({ db: fs, bucket, sleep: async () => undefined }, workspaceJobId(id, TT))
const go = async (extra: Record<string, unknown> = {}) => {
  const id = await create(extra)
  const r = await act(id, 'publish')
  expect(r.status, JSON.stringify(r)).toBe(202)
  return { id, out: await run(id) }
}

beforeEach(async () => {
  Object.assign(process.env, ENV)
  fs = new FakeFirestore()
  h.db = fs
  calls = []
  status = 'PUBLISH_COMPLETE'
  failReason = undefined
  info = { creator_nickname: 'Deneme', creator_username: 'deneme', privacy_level_options: ['PUBLIC_TO_EVERYONE', 'SELF_ONLY'], comment_disabled: false, duet_disabled: true, stitch_disabled: false, max_video_post_duration_sec: 600 }
  upload = 'ok'
  init = 'ok'
  onDownload = onUpload = null
  vi.stubGlobal('fetch', platform)
  for (const l of ['log', 'warn', 'error', 'info'] as const) vi.spyOn(console, l).mockImplementation(() => undefined)
  const r = await createWorkspace(fs, { name: A, kind: 'agency', ownerUid: 'ownerA', createdBy: 'platform', isTest: true, id: A })
  if (!r.ok) throw new Error(r.code)
  await fs.collection(Collections.SOCIAL_WORKSPACE_MEMBERS).doc(membershipDocId(A, 'viewer')).set({ workspaceId: A, uid: 'viewer', role: 'VIEWER', status: 'active', invitedBy: 'seed', acceptedAt: 1, createdAt: 1, updatedAt: 1, expiresAt: null })
  await fs.collection(Collections.SOCIAL_ACCOUNTS).doc(TT).set({ platform: 'tiktok', externalId: '-000openA', tiktok: { openId: '-000openA' }, displayName: 'Deneme', username: null, status: 'active', connectionMethod: 'tiktok_oauth', ownership: { citySlug: null, publisherId: null, workspaceId: A }, tokenExpiresAt: null, tokenExpiryVerified: true, grantedPermissions: ['user.info.basic', 'video.publish'], permissionsVerifiedAt: 1, connectedBy: 'x', connectedAt: 1, createdAt: 1, updatedAt: 1 })
  await saveEncryptedAccessToken(TT, 'PLAINTOKEN_TT', 'tiktok_refresh')
  await fs.collection(Collections.SOCIAL_WORKSPACE_MEDIA).doc(VID).set({ workspaceId: A, key: `workspaces/${A}/media/${VID}/a.mov`, fileName: 'a.mov', contentType: 'video/quicktime', size: 2000, uploadedBy: 'x', createdAt: 1 })
})
afterEach(() => {
  const logs = JSON.stringify([console.log, console.warn, console.error, console.info].map((f) => (f as unknown as { mock: { calls: unknown[] } }).mock.calls))
  for (const s of ['PLAINTOKEN', 'ACCESSTOKEN', 'SIGNED_SECRET', 'UPLOAD_SECRET', 'EAAG_LEAK']) {
    expect(logs).not.toContain(s)
    for (const [path, d] of fs.store) expect(JSON.stringify(d), path).not.toContain(s)
  }
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  for (const k of Object.keys(ENV)) delete process.env[k]
})

describe('bayrak kapalıyken bugünkü davranış', () => {
  beforeEach(() => void delete process.env.SOCIAL_TIKTOK_CUSTOMER_PUBLISHING)
  it('yayın, hesap bilgisi ve seçim kaydı yok; TikTok’a istek gitmez', async () => {
    expect(providerAdapter('tiktok')!.customer).toBeNull()
    const id = await create({ texts: { tiktok: 'özel' } })
    expect(content(id)).toMatchObject({ tiktok: {}, texts: {} })
    expect(await act(id, 'publish')).toMatchObject({ status: 422, code: 'target_problem', error: expect.stringMatching(/sandbox/) })
    expect(await info_()).toMatchObject({ status: 409, code: 'publishing_closed' })
    expect(calls).toHaveLength(0)
  })
  it('sıradaki iş, bayrak kapanınca gönderilmez', async () => {
    process.env.SOCIAL_TIKTOK_CUSTOMER_PUBLISHING = 'true'
    const id = await create()
    await act(id, 'publish')
    delete process.env.SOCIAL_TIKTOK_CUSTOMER_PUBLISHING
    expect(await run(id)).toMatchObject({ status: 'FAILED', code: 'validation' })
    expect(calls).toHaveLength(0)
  })
})

describe('seçimler', () => {
  it('hiçbir seçimin varsayılanı yok; eksik seçimle yayın yapılamaz', async () => {
    expect(parseTikTokChoices({})).toMatchObject({ privacyLevel: null, allowComment: false, consent: false })
    expect(parseTikTokChoices({ privacyLevel: 'toString', yourBrand: true })).toMatchObject({ privacyLevel: null, yourBrand: false })
    const bad: Array<[unknown, RegExp]> = [[undefined, /ayarlarını/], [{ consent: true }, /kimlerin/], [{ privacyLevel: 'SELF_ONLY' }, /müzik/], [{ ...CHOICES, commercial: true }, /Ticari/], [{ ...CHOICES, commercial: true, brandedContent: true }, /Markalı/]]
    for (const [c, why] of bad) {
      expect(tiktokChoicesProblem(parseTikTokChoices(c))).toMatch(why)
      expect(await act(await create({ tiktok: c ? { [TT]: c } : {} }), 'publish')).toMatchObject({ status: 422, error: expect.stringMatching(why) })
    }
    expect(calls).toHaveLength(0)
  })
  it('yalnız video ve en çok 2.200 karakter; seçili olmayan hesabın seçimi saklanmaz', async () => {
    expect((await act(await create({ mediaIds: [] }), 'publish')).status).toBe(422)
    expect((await act(await create({ text: 'a'.repeat(2201) }), 'publish')).status).toBe(422)
    expect(content(await create({ accountIds: [] })).tiktok).toEqual({})
  })
  it('seçim değişince eski onay geçmez', async () => {
    await fs.collection(Collections.SOCIAL_WORKSPACES).doc(A).update({ settings: { ...(doc(Collections.SOCIAL_WORKSPACES, A)!.settings as object), requirePublishApproval: true } })
    const id = await create()
    await act(id, 'submit')
    await act(id, 'approve')
    await fs.collection(Collections.SOCIAL_WORKSPACE_CONTENT).doc(id).update({ tiktok: { [TT]: { ...content(id).tiktok[TT], privacyLevel: 'PUBLIC_TO_EVERYONE' } } })
    expect(await act(id, 'publish')).toMatchObject({ status: 409, code: 'approval_required' })
  })
  it('TikTok’suz içeriğin onay özeti eskisiyle birebir aynı', () => {
    const c = { text: 'a', texts: { threads: 'b' }, link: null, mediaIds: ['m'], accountIds: ['threads_2', 'facebook_1'], tiktok: {} }
    const old = createHash('sha256').update(JSON.stringify(['a', null, ['m'], ['facebook_1', 'threads_2'], [null, null, 'b']])).digest('hex')
    expect(contentHash(c)).toBe(old)
    expect(contentHash({ ...c, texts: { ...c.texts, tiktok: 'x' } })).not.toBe(old)
  })
})

describe('hesap bilgisi rotası', () => {
  it('güncel bilgiyi döner; izleyici ve başka platform göremez', async () => {
    const r = await info_()
    expect(r).toMatchObject({ status: 200, info: { nickname: 'Deneme', duetDisabled: true, privacyLevelOptions: ['PUBLIC_TO_EVERYONE', 'SELF_ONLY'] } })
    expect(JSON.stringify(r)).not.toMatch(/TOKEN/)
    expect((await info_('viewer')).status).toBe(403)
    expect((await info_('ownerA', 'tiktok_baskasi')).status).toBe(404)
  })
})

describe('yayın', () => {
  it('metin aynen gider, kimlik yüklemeden önce deftere yazılır, TikTok «yayınlandı» deyince biter', async () => {
    let id = ''
    let before: unknown
    onUpload = () => void (before = ledger(id)?.containerId)
    id = await create({ text: 'Kaza: 3 ölü #haber https://a.example' })
    await act(id, 'publish')
    expect(await run(id)).toMatchObject({ status: 'PUBLISHED', externalPostId: PUB })
    expect(before).toBe(PUB)
    expect(hits('/video/init/')[0]!.json).toMatchObject({ post_info: { title: 'Kaza: 3 ölü #haber https://a.example', privacy_level: 'SELF_ONLY', disable_comment: false, disable_duet: true, disable_stitch: true, brand_content_toggle: false, brand_organic_toggle: false, is_aigc: false }, source_info: { source: 'FILE_UPLOAD', video_size: 2000, total_chunk_count: 1 } })
    expect(hits('upload.test')).toMatchObject([{ method: 'PUT', type: 'video/quicktime' }])
    expect(ledger(id)).toMatchObject({ status: 'succeeded', workspaceId: A, externalPostId: PUB })
    expect((await act(id, 'publish')).status).toBe(409)
    expect(hits('upload.test')).toHaveLength(1)
  })
  it('hesabın güncel ayarına uymayan seçim gönderilmez', async () => {
    const { out } = await go({ tiktok: { [TT]: { ...CHOICES, allowDuet: true } } })
    expect(out).toMatchObject({ status: 'FAILED', message: expect.stringMatching(/Duet kapalı/) })
    info.privacy_level_options = ['PUBLIC_TO_EVERYONE']
    expect((await go()).out).toMatchObject({ status: 'FAILED', message: expect.stringMatching(/gizlilik/) })
    expect(hits('/video/init/')).toHaveLength(0)
  })
  it('üyelik dosya indirilirken düşerse TikTok’ta hiçbir şey başlatılmaz', async () => {
    onDownload = async () => void (await fs.collection(Collections.SOCIAL_WORKSPACE_MEMBERS).doc(membershipDocId(A, 'ownerA')).update({ status: 'removed' }))
    expect((await go()).out).toMatchObject({ status: 'CANCELLED', code: 'member_not_allowed' })
    expect(hits('/video/init/')).toHaveLength(0)
  })
  it('kesin retler başarısızdır; ham platform metni yazılmaz', async () => {
    init = 'spam'
    expect((await go()).out).toMatchObject({ status: 'FAILED', message: expect.stringMatching(/bugünkü paylaşım sınırı/) })
    init = 'ok'
    upload = 'reject'
    expect((await go()).out).toMatchObject({ status: 'FAILED' })
    upload = 'ok'
    status = 'FAILED'
    failReason = 'duration_check_failed'
    expect((await go()).out).toMatchObject({ status: 'FAILED', message: 'Video süresi TikTok sınırına uymuyor' })
  })
  it('anahtar reddedilirse hesap yeniden bağlanmayı bekler', async () => {
    init = 'dead'
    expect((await go()).out).toMatchObject({ status: 'FAILED', code: 'token_invalid' })
    expect(doc(Collections.SOCIAL_ACCOUNTS, TT)).toMatchObject({ status: 'needs_reauth' })
  })
  it('kaybolan yükleme yanıtı belirsizdir: yeniden gönderilmez, denetleme netleştirir', async () => {
    upload = 'lost'
    const { id, out } = await go()
    expect(out).toMatchObject({ status: 'UNCERTAIN', message: expect.stringMatching(/birkaç dakika/) })
    expect((await act(id, 'publish')).status).toBe(409)
    status = 'PROCESSING_UPLOAD'
    expect((await act(id, 'check', { accountId: TT })).target.status).toBe('UNCERTAIN')
    status = 'PUBLISH_COMPLETE'
    expect((await act(id, 'check', { accountId: TT })).target).toMatchObject({ status: 'PUBLISHED', externalPostId: PUB })
    expect(hits('upload.test')).toHaveLength(1)
  })
  it('işleme uzarsa belirsiz kalır; TikTok reddederse yayınlanmadı olur', async () => {
    status = 'PROCESSING_UPLOAD'
    const { id, out } = await go()
    expect(out).toMatchObject({ status: 'UNCERTAIN' })
    status = 'FAILED'
    failReason = 'spam_risk'
    expect((await act(id, 'check', { accountId: TT })).target).toMatchObject({ status: 'FAILED', code: 'tiktok_spam_risk', category: 'PLATFORM' })
  })
  it('yayınlanmış video panelden düzenlenemez ve silinemez', async () => {
    const { id } = await go()
    expect(await act(id, 'remove_post', { accountId: TT })).toMatchObject({ status: 409, code: 'unsupported' })
    expect(await act(id, 'edit_post', { accountId: TT, text: 'yeni' })).toMatchObject({ status: 409, code: 'unsupported' })
  })
})
