/**
 * Ücretsiz görsel/video/stok motoru ve stüdyo kuyruğu: gerçek Postgres, gerçek yönlendirme ve kasa.
 * Firestore, dosya deposu ve sağlayıcı ağı taklittir. Çalıştırma: apiCenter.integration.test.ts ile aynı.
 */
import { randomBytes, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { FAKE_DATABASE_URL, installNeonLocal, runScript, runSql } from '../../../tests/api-center/neonLocal.mjs'
import { setTransportForTests, UpstreamFailure, type UpstreamRequest, type UpstreamResponse } from './upstream'

const PORT = Number(process.env.API_CENTER_TEST_PG || 0)
const DB = `acm_${randomUUID().slice(0, 8)}`
const KEY = 'TESTKEY-media-DO-NOT-LEAK-0001'
type Doc = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
const docs = new Map<string, Doc>()
/** Yönetim ucunun dakikalık istek sınırı kullanıcı başınadır; uzun test dosyası sınıra takılmasın. */
let turn = 0
const files = new Map<string, Buffer>()
vi.mock('@/lib/firebase/admin', () => {
  const update = (path: string, p: Doc) => {
    const d = docs.get(path)
    if (!d) throw new Error('yok')
    for (const [k, v] of Object.entries(p)) { const [a, b] = k.split('.'); if (b) d[a!] = { ...d[a!], [b]: v }; else d[k] = v }
  }
  const ref = (path: string) => ({
    path, get: async () => ({ exists: docs.has(path), data: () => (path.startsWith('users/') ? { role: 'super_admin' } : structuredClone(docs.get(path))), get: (k: string) => docs.get(path)?.[k] }),
    set: async (v: Doc) => void docs.set(path, structuredClone(v)), update: async (v: Doc) => update(path, structuredClone(v)),
  })
  const col = (name: string) => ({
    doc: (id: string) => ref(`${name}/${id}`),
    where: (f: string, _o: string, v: string[]) => ({ limit: () => ({ get: async () => ({ docs: [...docs].filter(([k, d]) => k.startsWith(`${name}/`) && v.includes(d[f])).map(([, d]) => ({ data: () => structuredClone(d) })) }) }) }),
  })
  const db = { collection: col, doc: ref, runTransaction: async (fn: (tx: unknown) => unknown) => fn({ get: (r: { get: () => unknown }) => r.get(), update: (r: { path: string }, v: Doc) => update(r.path, v), set: (r: { path: string }, v: Doc) => void docs.set(r.path, structuredClone(v)) }) }
  return {
    getAdminAuth: () => ({ verifyIdToken: async () => ({ uid: `root${Math.floor(turn++ / 250)}`, email: 'r@test', auth_time: Math.floor(Date.now() / 1000) }) }), getAdminFirestore: () => db,
    getAdminStorage: () => ({ bucket: () => ({ name: 'b', file: (p: string) => ({ save: async (b: Buffer) => void files.set(p, b), download: async () => [files.get(p)], getSignedUrl: async () => [`https://files.test/${p}`] }) }) }),
  }
})
vi.mock('@/lib/social/accounts/connect/routeHelpers', async (real) => ({ ...(await real<Doc>()), requireAccountManager: async () => ({ ctx: { uid: 'root', role: 'super_admin' } }) }))
vi.mock('@/lib/social/audit', () => ({ writeSocialAudit: async () => undefined }))
vi.mock('@/lib/draw/freeDraw', () => ({ toEnglish: async (t: string) => `EN ${t}` }))

let seen: UpstreamRequest[] = []
let upstream: (r: UpstreamRequest) => UpstreamResponse | Promise<UpstreamResponse>
const json = (b: unknown, status = 200): UpstreamResponse => ({ status, headers: {}, body: Buffer.from(JSON.stringify(b)) })
const file = (body: Buffer): UpstreamResponse => ({ status: 200, headers: {}, body })
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), randomBytes(30_000)])
let photo: Buffer

const q = async (query: string, params: unknown[] = []) => {
  const [r] = await runSql(PORT, DB, [{ query, params }])
  return r.rows.map((x: string[]) => Object.fromEntries(r.fields.map((f: { name: string }, i: number) => [f.name, x[i]])))
}
async function must(method: string, path: string, body?: unknown): Promise<Doc> {
  const { dispatch } = await import('./admin/dispatch')
  const res = await dispatch(new Request(`https://panel.test/api/admin/api-center/${path}`, { method, headers: { 'x-forwarded-proto': 'https', host: 'panel.test', origin: 'https://panel.test', authorization: 'Bearer root' }, body: body === undefined ? undefined : JSON.stringify(body) }), path.split('/'))
  const text = await res.text()
  if (res.status !== 200) throw new Error(`${method} ${path} → ${res.status} ${text}`)
  expect(text).not.toContain(KEY)
  return JSON.parse(text)
}
/** Panelin «Kaydet ve sına» akışıyla aynı uçlar. */
async function connect(id: string, o: { config?: Record<string, string>; media?: string; limit?: number; confirm?: boolean; fallback?: boolean } = {}) {
  await must('POST', 'catalog/install', { ids: [id] })
  const { account } = await must('POST', 'accounts', { providerId: id, environment: 'production', label: 'Ana', config: o.config ?? {} })
  const c = await must('POST', 'credentials', { accountId: account.id, label: 'K', secret: KEY })
  await must('POST', `credentials/${c.credentialId}/activate`, { versionId: c.versionId, acceptUnverified: true })
  const { quotas } = await must('GET', `providers/${id}`)
  for (const x of quotas) {
    if (o.limit !== undefined && x.period !== 'CONCURRENT') await must('PATCH', `quotas/${x.id}`, { limitAmount: o.limit })
    if (o.confirm !== false) await must('PATCH', `quotas/${x.id}`, { confirmLimit: true })
  }
  await must('PATCH', `accounts/${account.id}`, { enabled: true, overage: 'HARD_STOP', config: { ...(o.config ?? {}), media: o.media ?? 'acik', ...(o.fallback ? { fallback: 'acik' } : {}) } })
  await must('PATCH', `providers/${id}`, { enabled: true })
  return account.id as string
}
const CF = { config: { accountId: 'a'.repeat(32) } }
const image = { kind: 'image' as const, attempt: 1, prompt: 'a lighthouse', width: 1024, height: 1024, seconds: 0, image: null, taskId: randomUUID() }
const events = () => q('select provider_id p, status s, is_free f, units_actual::float8 u from api_usage_events order by created_at')
const cfImage = () => json({ result: { image: photo.toString('base64') } })
const job = (id: string) => docs.get(`aiStudioJobs/${id}`)!

describe.skipIf(!PORT)('Ücretsiz medya motoru', () => {
  let restore: () => void
  beforeAll(async () => {
    photo = await sharp(randomBytes(512 * 512 * 3), { raw: { width: 512, height: 512, channels: 3 } }).png().toBuffer()
    await runSql(PORT, 'postgres', [{ query: `create database ${DB}` }])
    await runScript(PORT, DB, readFileSync('src/db/manual-migrations/0048_api_center.manual.sql', 'utf8'))
    restore = installNeonLocal(PORT, DB)
    setTransportForTests(async (r) => { seen.push(r); return upstream(r) })
  })
  afterAll(async () => {
    setTransportForTests(null)
    restore()
    await runSql(PORT, 'postgres', [{ query: `drop database ${DB} with (force)` }])
  })
  /** Panelden kaldırılmış servisin bağdaştırıcısı durur; davranışı yalnız kendi testinde görünür kılınarak sınanır. */
  const unhide = async (...ids: string[]) => {
    const c = await import('./providerCatalog')
    for (const m of [c.UNUSABLE_PROVIDERS, c.UNUSABLE_MODELS] as Array<Map<string, string>>) for (const id of ids) if (m.has(id)) { hiddenBack.push([m, id, m.get(id)!]); m.delete(id) }
  }
  const hiddenBack: Array<[Map<string, string>, string, string]> = []
  afterEach(() => { for (const [m, id, why] of hiddenBack.splice(0)) m.set(id, why) })
  beforeEach(async () => {
    vi.unstubAllEnvs()
    const env = { DATABASE_URL: FAKE_DATABASE_URL, API_CENTER_KEK: `t:${'ab'.repeat(32)}`, API_CENTER_ENVIRONMENT: 'production', API_CENTER_ADMIN_ENABLED: 'true', API_GATEWAY_ENABLED: 'true', API_GATEWAY_MEDIA_ENABLED: 'true', API_USAGE_METERING_ENABLED: 'true' }
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v)
    const t = await q(`select string_agg('"'||tablename||'"', ',') l from pg_tables where schemaname='public' and tablename <> 'api_categories'`)
    await q(`truncate ${t[0].l}`)
    docs.clear(); files.clear(); seen = []
    upstream = () => json({}, 500)
    ;(await import('./media')).clearEngineStatus()
  })

  it('bayrak kapalıyken dış çağrı yok', async () => {
    vi.stubEnv('API_GATEWAY_MEDIA_ENABLED', 'false')
    const { startMedia, engineStatus } = await import('./media')
    await expect(startMedia({ ...image, requestId: 'r' })).rejects.toMatchObject({ code: 'GATEWAY_DISABLED' })
    expect((await engineStatus()).on).toBe(false)
    expect(seen).toHaveLength(0)
  })

  it('Cloudflare görseli üretir, neuron düşer, ses ayarı değişmez', async () => {
    const acc = await connect('cloudflare-workers-ai', CF)
    upstream = cfImage
    const { startMedia, engineStatus } = await import('./media')
    const r = await startMedia({ ...image, requestId: 'r1' })
    expect(r).toMatchObject({ kind: 'file', provider: 'Cloudflare Workers AI' })
    expect(seen[0]!.headers!.authorization).toBe(`Bearer ${KEY}`)
    expect(seen[0]!.url).toContain('flux-2-klein-4b')
    const [c] = await q('select used::float8 u, reserved::float8 r from api_quota_counters')
    expect(Number(c.u)).toBeGreaterThan(50)
    expect(Number(c.r)).toBe(0)
    expect((await q('select automatic_use a from api_provider_accounts where id=$1', [acc]))[0].a).toMatch(/^f/)
    const s = await engineStatus()
    expect(s.image.ready).toBe(true)
    expect(s.video.ready).toBe(false)
    expect(s.image.providers[0]!.quotas[0]!.remaining).toBeLessThan(10_000)
  })

  it('medya anahtarı kapalıysa, kota onaysızsa ya da ücretli modelse kullanılmaz', async () => {
    await connect('cloudflare-workers-ai', { ...CF, media: 'kapali' })
    const { startMedia } = await import('./media')
    expect(await startMedia({ ...image, requestId: 'a' })).toEqual({ kind: 'none', reason: 'AUTOMATIC_USE_OFF' })
    await q(`update api_provider_accounts set config = config || '{"media":"acik"}'`)
    await q('update api_quota_policies set verified_at = null')
    expect(await startMedia({ ...image, requestId: 'b' })).toEqual({ kind: 'none', reason: 'FREE_QUOTA_UNVERIFIED' })
    await q(`update api_quota_policies set verified_at = now()`)
    await q(`update api_models set free_status = 'PAID'`)
    vi.stubEnv('API_PAID_ROUTING_ENABLED', 'true')
    expect(await startMedia({ ...image, requestId: 'c' })).toMatchObject({ kind: 'none' })
    expect(seen).toHaveLength(0)
  })

  it('günlük hak bitince gün dönümünü söyler ve servise gitmez', async () => {
    await connect('cloudflare-workers-ai', { ...CF, limit: 50 })
    const { startMedia } = await import('./media')
    const r = await startMedia({ ...image, requestId: 'r' })
    expect(r).toMatchObject({ kind: 'wait', reason: 'QUOTA_EXHAUSTED' })
    const next = new Date(); next.setUTCHours(24, 1, 0, 0)
    expect((r as { until: number }).until).toBe(next.getTime())
    expect(seen).toHaveLength(0)
  })

  it('yedek izni verilmemiş servise kendiliğinden geçmez', async () => {
    await unhide('runware')
    await connect('cloudflare-workers-ai', CF)
    await connect('runware')
    upstream = () => json({ errors: [{ message: 'x' }] }, 503)
    const { startMedia } = await import('./media')
    expect((await startMedia({ ...image, requestId: 'r' })).kind).not.toBe('file')
    expect(seen.every((r) => r.url.includes('cloudflare'))).toBe(true)
  })

  it('servis hata verirse yalnız yedek izni olan servise geçer; zaman aşımında geçmez', async () => {
    await unhide('runware')
    await connect('cloudflare-workers-ai', CF)
    await connect('runware', { fallback: true })
    upstream = (r) => (r.url.includes('cloudflare') ? json({ errors: [{ message: 'x' }] }, 503) : r.url.includes('runware') ? json({ data: [{ imageURL: 'https://im.runware.test/a.jpg', cost: 0.0011 }] }) : file(photo))
    const { startMedia } = await import('./media')
    expect(await startMedia({ ...image, requestId: 'r' })).toMatchObject({ kind: 'file', provider: 'Runware' })
    // İndirme isteğinde anahtar gönderilmez.
    expect(JSON.stringify(seen.at(-1)!.headers ?? {})).not.toContain(KEY)
    expect((await events()).map((e: Doc) => [e.p, e.s])).toEqual([['cloudflare-workers-ai', 'FAILED'], ['runware', 'SUCCEEDED']])
    seen = []
    upstream = () => { throw new UpstreamFailure('TIMEOUT', true) }
    expect(await startMedia({ ...image, requestId: 'r2' })).toMatchObject({ kind: 'failed', code: 'TIMEOUT' })
    expect(seen).toHaveLength(1)
  })

  it('elle seçilen servis kullanılır; hata verirse yedeğe geçilmez', async () => {
    await unhide('runware')
    await connect('cloudflare-workers-ai', CF)
    await connect('runware', { fallback: true })
    upstream = (r) => (r.url.includes('runware') ? json({ data: [{ imageURL: 'https://im.runware.test/a.jpg', cost: 0.0011 }] }) : file(photo))
    const { startMedia } = await import('./media')
    expect(await startMedia({ ...image, requestId: 'p1', provider: 'runware' })).toMatchObject({ kind: 'file', provider: 'Runware' })
    expect(seen.some((r) => r.url.includes('cloudflare'))).toBe(false)
    seen = []
    upstream = () => json({ errors: [{ message: 'x' }] }, 503)
    expect((await startMedia({ ...image, requestId: 'p2', provider: 'cloudflare-workers-ai' })).kind).not.toBe('file')
    expect(seen.length).toBeGreaterThan(0)
    expect(seen.every((r) => r.url.includes('cloudflare'))).toBe(true)
  })

  it('stüdyo görsel işi: çoklu görsel üretilir, Türkçe tarif çevrilir, dosyalar JPEG olur', async () => {
    await connect('cloudflare-workers-ai', CF)
    upstream = cfImage
    const { createApiJob, advanceApiJob } = await import('@/lib/aiStudio/apiEngine')
    const j = await createApiJob('root', 'image', { text: 'gün batımında deniz feneri', size: 'kare', count: 2 } as never)
    await Promise.all([advanceApiJob(j.id), advanceApiJob(j.id)])
    expect(job(j.id)).toMatchObject({ status: 'hazir', progress: 1 })
    expect(job(j.id).outputs).toHaveLength(2)
    expect(seen).toHaveLength(2)
    expect(seen[0]!.body!.toString()).toContain('EN gün')
    expect((await sharp([...files.values()][0]!).metadata()).format).toBe('jpeg')
  })

  it('hak yarıda biterse iş bekler, yenilenince kaldığı yerden sürer; bekleyen iş iptal edilir', async () => {
    await connect('cloudflare-workers-ai', { ...CF, limit: 150 })
    upstream = cfImage
    const { createApiJob, advanceApiJob, runDueApiJobs } = await import('@/lib/aiStudio/apiEngine')
    const j = await createApiJob('root', 'image', { text: 'a red boat', size: 'kare', count: 2 } as never)
    await advanceApiJob(j.id)
    expect(job(j.id)).toMatchObject({ status: 'bekliyor', progress: 0.5 })
    expect(job(j.id).message).toContain('Ücretsiz hak bitti')
    expect(await runDueApiJobs()).toEqual([])
    await q('update api_quota_policies set limit_amount = 10000')
    job(j.id).api.nextAt = 0
    expect(await runDueApiJobs()).toEqual([j.id])
    expect(job(j.id)).toMatchObject({ status: 'hazir' })
    expect(seen).toHaveLength(2)
    const k = await createApiJob('root', 'image', { text: 'x y z' } as never)
    const { cancelJob } = await import('@/lib/aiStudio/store')
    expect(await cancelJob(k.id)).toBe(true)
    await advanceApiJob(k.id)
    expect(job(k.id).status).toBe('iptal')
  })

  it('video işi: başlatılır, yoklanır, tek üretimle biter', async () => {
    await connect('zhipu-bigmodel')
    let ready = false
    upstream = (r) => (r.method === 'POST' ? json({ id: 'task-12345' }) : r.url.includes('async-result') ? json(ready ? { task_status: 'SUCCESS', video_result: [{ url: 'https://cdn.test/v.mp4' }] } : { task_status: 'PROCESSING' }) : file(MP4))
    const { createApiJob, advanceApiJob } = await import('@/lib/aiStudio/apiEngine')
    const j = await createApiJob('root', 'video', { text: 'waves', videoSize: 'dikey' } as never)
    const step = async () => { job(j.id).api.nextAt = 0; await advanceApiJob(j.id) }
    await step()
    expect(job(j.id)).toMatchObject({ status: 'uretiliyor', api: { task: { task: 'task-12345' }, starting: false } })
    // Aynı anda tek video hakkı: ikinci iş bekler.
    const k = await createApiJob('root', 'video', { text: 'wind', videoSize: 'dikey' } as never)
    await advanceApiJob(k.id)
    expect(job(k.id).status).toBe('bekliyor')
    await step()
    expect(job(j.id).status).toBe('uretiliyor')
    ready = true
    await step()
    expect(job(j.id)).toMatchObject({ status: 'hazir' })
    expect(seen.filter((r) => r.method === 'POST')).toHaveLength(1)
    expect(await events()).toMatchObject([{ s: 'SUCCEEDED' }])
  })

  it('yarıda kapanan süreç yeniden üretmez; ret gerekçesi yazılır', async () => {
    await connect('cloudflare-workers-ai', CF)
    const { createApiJob, advanceApiJob } = await import('@/lib/aiStudio/apiEngine')
    const j = await createApiJob('root', 'image', { text: 'a b c' } as never)
    Object.assign(job(j.id).api, { starting: true, lockUntil: 1 })
    await advanceApiJob(j.id)
    expect(job(j.id)).toMatchObject({ status: 'hata' })
    expect(seen).toHaveLength(0)
    upstream = () => json({ errors: [] }, 401)
    const k = await createApiJob('root', 'image', { text: 'a b c' } as never)
    await advanceApiJob(k.id)
    expect(job(k.id).error).toContain('API anahtarı geçersiz')
    expect((await q('select type from api_alerts')).map((a: Doc) => a.type)).toContain('INVALID_CREDENTIAL')
  })

  it('Agnes: ücretsiz modelle görsel ve video üretir; kampanya biterse ücretliye geçmez', async () => {
    await unhide('agnes-ai:agnes-video-2.5-flash')
    await connect('agnes-ai')
    let paid = false
    upstream = (r) => {
      if (paid) return json({ error: { message: 'insufficient balance' } }, 402)
      if (r.url.endsWith('/v1/images/generations')) return json({ created: 1, data: [{ url: 'https://cdn.test/a.png', b64_json: null }] })
      if (r.url.endsWith('/v1/videos')) return json({ id: 'task_1', task_id: 'task_1', video_id: 'video_YWJj_x==', status: 'queued' })
      if (r.url.includes('/agnesapi')) return json({ status: 'completed', url: 'https://cdn.test/v.mp4', seconds: '5' })
      return file(r.url.endsWith('.mp4') ? MP4 : photo)
    }
    const { startMedia, pollMedia } = await import('./media')
    expect(await startMedia({ ...image, width: 720, height: 1280, requestId: 'a1' })).toMatchObject({ kind: 'file', provider: 'Agnes AI' })
    expect(JSON.parse(seen[0]!.body!.toString())).toMatchObject({ model: 'agnes-image-2.5-flash', size: '1K', ratio: '9:16', extra_body: { response_format: 'url' } })
    const video = { ...image, kind: 'video' as const, width: 1280, height: 704, seconds: 5 }
    const v = await startMedia({ ...video, image: { dataUri: 'data:image/jpeg;base64,AAAA', url: 'https://files.test/k.jpg' }, requestId: 'a2' })
    expect(JSON.parse(seen.at(-1)!.body!.toString())).toEqual({ model: 'agnes-video-2.5-flash', prompt: video.prompt, seconds: '5', size: '720P', aspect_ratio: '16:9', mode: 'keyframe', first_frame: 'https://files.test/k.jpg' })
    if (v.kind !== 'task') throw new Error(JSON.stringify(v))
    // Aynı anda tek video: ikinci iş bekler, servise gitmez.
    const before = seen.length
    expect(await startMedia({ ...video, requestId: 'a3' })).toMatchObject({ kind: 'wait' })
    expect(seen).toHaveLength(before)
    expect(await pollMedia(v.task)).toMatchObject({ state: 'done' })
    expect(seen[before]!.url).toBe('https://apihub.agnes-ai.com/agnesapi?video_id=video_YWJj_x%3D%3D&model_name=agnes-video-2.5-flash')
    paid = true
    expect(await startMedia({ ...image, requestId: 'a4' })).toMatchObject({ kind: 'wait', reason: 'QUOTA_EXHAUSTED' })
    expect(seen.every((r) => !r.body || !/agnes-video-2\.5"|agnes-video-3/.test(r.body.toString()))).toBe(true)
  })

  it('AssemblyAI: anahtar bağlıysa yazıya dökmede hazır görünür, elle seçilince kaydı yükleyip metni döndürür', async () => {
    await connect('assemblyai')
    upstream = (r) => (r.url.endsWith('/v2/upload') ? json({ upload_url: 'https://cdn.assemblyai.com/upload/x' }) : r.method === 'POST' ? json({ id: 'tr-1', status: 'queued' }) : json({ status: 'completed', words: [{ text: 'Merhaba', start: 0, end: 500 }, { text: 'dünya.', start: 500, end: 1000 }] }))
    const { startMedia, engineStatus } = await import('./media')
    expect((await engineStatus()).stt.providers).toMatchObject([{ id: 'assemblyai', ready: true, reason: null }])
    const r = await startMedia({ kind: 'stt', provider: 'assemblyai', requestId: 'as1', attempt: 1, prompt: '', width: 0, height: 0, seconds: 7, image: null, taskId: randomUUID(), upload: { bytes: Buffer.from('ses'), name: 'k.mp3', type: 'audio/mpeg' } })
    expect(r).toMatchObject({ kind: 'segments', segments: [{ text: 'Merhaba dünya.' }] })
  })

  it('deAPI: avatar sesi dosya olarak gider, ayrılan tutar servisin bildirdiği gerçek tutara iner', async () => {
    await unhide('deapi')
    await connect('deapi')
    upstream = (r) => (r.method === 'POST' ? json({ data: { request_id: 'req-1' } }) : r.url.includes('/jobs/') ? json({ data: { status: 'done', result_url: 'https://cdn.test/v.mp4', price: { amount: 0.04, currency: 'USD' } } }) : file(MP4))
    const { startMedia, pollMedia, engineStatus } = await import('./media')
    const e = await engineStatus()
    expect(['avatar', 'music', 'upscaleImage', 'upscaleVideo', 'video', 'image'].every((k) => e[k as 'avatar'].ready)).toBe(true)
    expect(e.stt.ready).toBe(false)
    const face = { dataUri: `data:image/jpeg;base64,${photo.toString('base64')}`, url: 'https://files.test/k.jpg' }
    const r = await startMedia({ kind: 'avatar', requestId: 'd1', attempt: 1, prompt: 'presenter', width: 720, height: 1280, seconds: 8, image: face, taskId: randomUUID(), upload: { bytes: Buffer.from('RIFFses'), name: 'ses.wav', type: 'audio/wav' } })
    if (r.kind !== 'task') throw new Error(JSON.stringify(r))
    expect(seen[0]!.url).toBe('https://api.deapi.ai/api/v2/videos/audio-syncs')
    const body = seen[0]!.body!.toString('latin1')
    expect(body).toContain('RIFFses')
    expect(body).toContain('Ltx2_5_22B_Dist_INT8')
    expect(body).not.toContain('@ses')
    expect(await pollMedia(r.task)).toMatchObject({ state: 'done' })
    const usd = await q(`select c.used::float8 u, c.reserved::float8 r from api_quota_counters c join api_quota_policies p on p.id = c.policy_id where p.metric = 'USD'`)
    expect(Number(usd[0].u)).toBeCloseTo(0.04, 5)
    expect(Number(usd[0].r)).toBe(0)
  })

  it('deAPI görseli iş olarak döner; stüdyo aynı turda bekleyip bitirir', async () => {
    await unhide('deapi')
    await connect('deapi')
    upstream = (r) => (r.method === 'POST' ? json({ data: { request_id: 'req-2' } }) : r.url.includes('/jobs/') ? json({ data: { status: 'done', result_url: 'https://cdn.test/g.png' } }) : file(photo))
    const { createApiJob, advanceApiJob } = await import('@/lib/aiStudio/apiEngine')
    const j = await createApiJob('root', 'image', { text: 'a park', count: 1, size: 'kare' } as never)
    await advanceApiJob(j.id)
    expect(job(j.id)).toMatchObject({ status: 'hazir', outputs: [{ kind: 'image' }] })
  })

  it('yazıya dökme: Groq parçaları döndürür, saniye hakkı düşer', async () => {
    await connect('groq')
    upstream = () => json({ text: 'Merhaba.', segments: [{ start: 0, end: 1.5, text: ' Merhaba.' }] })
    const { startMedia } = await import('./media')
    const r = await startMedia({ kind: 'stt', requestId: 'g1', attempt: 1, prompt: '', width: 0, height: 0, seconds: 90, image: null, taskId: randomUUID(), upload: { bytes: Buffer.from('ses'), name: 'k.mp3', type: 'audio/mpeg' } })
    expect(r).toMatchObject({ kind: 'segments', segments: [{ start: 0, end: 1.5, text: 'Merhaba.' }] })
    expect(seen[0]!.url).toBe('https://api.groq.com/openai/v1/audio/transcriptions')
    const c = await q(`select c.used::float8 u from api_quota_counters c join api_quota_policies p on p.id = c.policy_id where p.metric = 'AUDIO_SECOND'`)
    expect(c.length).toBeGreaterThan(0)
    expect(c.every((x: Doc) => Number(x.u) === 90)).toBe(true)
  })

  it('Agnes anahtar sınaması: 401 geçersiz, 404 geçerli sayılır; model listesine sorulmaz', async () => {
    const { getMediaAdapter } = await import('./adapters/media')
    const a = getMediaAdapter('agnes-ai')!
    expect(a.check({ baseUrl: 'https://apihub.agnes-ai.com', config: {}, secret: KEY }).url).toContain('/agnesapi?')
    expect(a.checkProblem(json({ error: { message: 'Invalid token' } }, 401))).toBe('INVALID_CREDENTIAL')
    expect(a.checkProblem(json({}, 404))).toBeNull()
    expect(a.checkProblem(json({}, 503))).not.toBeNull()
  })

  it('stok araması önbellekten gelir; indirilen adres servisin yanıtından alınır', async () => {
    await connect('pixabay')
    upstream = (r) => (r.url.startsWith('https://pixabay.com/api') ? json({ hits: [{ id: 7, tags: 'deniz', user: 'ali', pageURL: 'https://pixabay.com/p/7', webformatURL: 'https://cdn.pixabay.test/s.jpg', largeImageURL: 'https://cdn.pixabay.test/l.jpg', imageWidth: 10, imageHeight: 10 }] }) : file(photo))
    const { searchStock, downloadStock } = await import('./media')
    const s = { q: 'Deniz', kind: 'image' as const, orientation: 'all' as const }
    expect(await searchStock(s)).toHaveLength(1)
    await searchStock({ ...s, q: ' deniz ' })
    expect(seen).toHaveLength(1)
    expect((await downloadStock('image', '7')).bytes.length).toBe(photo.length)
    expect(seen.at(-1)!.url).toBe('https://cdn.pixabay.test/l.jpg')
    expect(JSON.stringify(await q('select * from api_usage_events'))).not.toContain(KEY)
  })

  // ── NH-AI-PROVIDER-2027: zorunlu senaryolar ──
  const OPENAI = { provider: 'openai', model: 'gpt-image-2.6-flare' }
  const PRICE = 0.045
  async function paidOpenAi(dailyUsd = 1, monthlyUsd = 5) {
    vi.stubEnv('API_PAID_ROUTING_ENABLED', 'true')
    const accountId = await connect('openai')
    await must('POST', 'ai-services/openai/budget', { approve: true, accountId, dailyUsd, monthlyUsd })
    upstream = (r) => (r.url.includes('openai') ? json({ data: [{ b64_json: photo.toString('base64') }] }) : json({}, 500))
    return accountId
  }
  const services = async () => (await must('GET', 'ai-services')).services as Doc[]
  const service = async (id: string) => (await services()).find((x) => x.id === id)!
  const calls = (part: string) => seen.filter((r) => r.url.includes(part)).length

  it('kota dolar, kredi biter: servis kendiliğinden ücretliye ya da yedeğe geçmez', async () => {
    await unhide('runware')
    await paidOpenAi()
    await connect('cloudflare-workers-ai', { ...CF, limit: 1 })
    await connect('runware', { limit: 0.000001 })
    const { startMedia } = await import('./media')
    expect(['wait', 'none']).toContain((await startMedia({ ...image, requestId: 'k1' })).kind)
    expect(seen).toHaveLength(0)
    expect((await service('cloudflare-workers-ai')).quotas.length).toBeGreaterThan(0)
  })

  it('geçersiz anahtar: servis «Hata veriyor» olur, başka servise gidilmez', async () => {
    await connect('cloudflare-workers-ai', CF)
    await connect('runware')
    upstream = () => json({ errors: [{ message: 'auth' }] }, 401)
    const { startMedia } = await import('./media')
    expect(await startMedia({ ...image, requestId: 'g1' })).toMatchObject({ kind: 'failed', code: 'INVALID_CREDENTIAL' })
    expect(calls('runware')).toBe(0)
    expect((await service('cloudflare-workers-ai')).state).toBe('FAILED')
  })

  it('servisten kaldırılan model çağrılmaz; geri gelince açılır, elle kapatılan açılmaz', async () => {
    await connect('groq')
    const all = (await q(`select model_id m from api_models where provider_id='groq' and operation='llm.generate'`)).map((x: Doc) => x.m as string)
    const gone = all[0]!
    const status = async () => (await q(`select status s from api_models where provider_id='groq' and model_id=$1`, [gone]))[0].s
    const [key] = await q(`select id, account_id a from api_credentials`)
    const list = (ids: string[]) => { upstream = () => json({ data: ids.map((id) => ({ id })) }) }
    const check = () => must('POST', 'tests/check', { kind: 'models', accountId: key.a, credentialId: key.id })
    list(all.filter((m: string) => m !== gone)); await check()
    expect(await status()).toBe('DEPRECATED')
    list(all); await check()
    expect(await status()).toBe('ACTIVE')
    await q(`update api_models set status='INACTIVE' where model_id=$1`, [gone]); await check()
    expect(await status()).toBe('INACTIVE')
  })

  it('ücretli yol: bayrak, bütçe onayı ve azami tutar birlikte gerekir', async () => {
    const accountId = await connect('openai')
    upstream = () => json({ data: [{ b64_json: photo.toString('base64') }] })
    const { startMedia, quotePaid, engineStatus, clearEngineStatus } = await import('./media')
    const ask = { ...image, paid: { ...OPENAI, maxUsd: 1 } }
    expect((await service('openai')).state).toBe('VERIFICATION_REQUIRED')
    await q('update api_providers set adapter_verified_at = now()')
    expect((await service('openai')).state).toBe('PAID_APPROVAL_REQUIRED')
    expect((await startMedia({ ...ask, requestId: 'p1' })).kind).toBe('none')
    vi.stubEnv('API_PAID_ROUTING_ENABLED', 'true')
    expect((await startMedia({ ...ask, requestId: 'p2' })).kind).toBe('none')
    // Onay yalnız bütçe ucundan verilir; hesap ayarından açılamaz.
    await must('PATCH', `accounts/${accountId}`, { config: { media: 'acik', paid: 'onayli' } }).catch(() => undefined)
    expect((await service('openai')).account.paid).toBe(false)
    await must('POST', 'ai-services/openai/budget', { approve: true, accountId, dailyUsd: 1, monthlyUsd: 5 })
    clearEngineStatus()
    expect((await engineStatus()).paid).toMatchObject([{ kind: 'image', provider: 'openai', unitPrice: PRICE }])
    expect(await quotePaid('image', image, OPENAI)).toEqual({ ok: true, usd: PRICE })
    expect(seen).toHaveLength(0)
    // Ücretli seçim açıkça gelmedikçe aynı servis ücretsiz istekte kullanılmaz.
    expect((await startMedia({ ...image, requestId: 'p3' })).kind).toBe('none')
    expect(seen).toHaveLength(0)
    expect(await startMedia({ ...ask, requestId: 'p4' })).toMatchObject({ kind: 'file', provider: 'OpenAI' })
    const s = await service('openai')
    expect(s.state).toBe('READY_CREDIT')
    expect(s.cost.month).toBeCloseTo(PRICE, 6)
    expect(s.budget).toEqual({ day: 1, month: 5 })
    await must('POST', 'ai-services/openai/budget', { approve: false, accountId })
    expect((await startMedia({ ...ask, requestId: 'p5' })).kind).toBe('none')
    expect(seen).toHaveLength(1)
  })

  it('fiyat artarsa onaylanan tutarla üretim başlamaz', async () => {
    await paidOpenAi()
    await q(`update api_pricing_versions set unit_price = 0.09 where provider_id='openai' and unit='IMAGE'`)
    const { startMedia } = await import('./media')
    expect(await startMedia({ ...image, requestId: 'f1', paid: { ...OPENAI, maxUsd: PRICE } })).toMatchObject({ kind: 'none', reason: 'PRICE_CHANGED' })
    expect(seen).toHaveLength(0)
  })

  it('aynı istek ikinci kez ücretlendirilmez; paralel istekler bütçeyi aşamaz', async () => {
    await paidOpenAi(0.1, 0.1)
    const { startMedia } = await import('./media')
    const ask = { ...image, paid: { ...OPENAI, maxUsd: PRICE } }
    const same = await Promise.all([startMedia({ ...ask, requestId: 'ayni' }), startMedia({ ...ask, requestId: 'ayni' })])
    expect(same.filter((r) => r.kind === 'file')).toHaveLength(1)
    expect(seen).toHaveLength(1)
    const many = await Promise.all([1, 2, 3, 4, 5].map((n) => startMedia({ ...ask, requestId: `par${n}` })))
    expect(many.filter((r) => r.kind === 'file')).toHaveLength(1)
    expect(seen).toHaveLength(2)
    expect((await service('openai')).cost.today).toBeCloseTo(PRICE * 2, 6)
  })

  it('ticari kullanıma kapalı servis, kabul edilmeden kullanılmaz', async () => {
    const acc = await connect('cloudflare-workers-ai', CF)
    await must('PATCH', `accounts/${acc}`, { commercialUse: 'NOT_ALLOWED' })
    upstream = cfImage
    const { startMedia } = await import('./media')
    expect(await startMedia({ ...image, requestId: 'l1' })).toEqual({ kind: 'none', reason: 'LICENSE_RESTRICTED' })
    expect(seen).toHaveLength(0)
    await must('PATCH', `accounts/${acc}`, { config: { ...CF.config, media: 'acik', license: 'kabul' } })
    expect((await startMedia({ ...image, requestId: 'l2' })).kind).toBe('file')
  })

  it('kişisel veri, eğitimde kullanabilecek servise gitmez', async () => {
    await connect('openrouter')
    await connect('groq')
    upstream = (r) => (r.url.includes('cloudflare') ? json({ result: { response: 'tamam', choices: [{ message: { content: 'tamam' } }] }, choices: [{ message: { content: 'tamam' } }] }) : json({ choices: [{ message: { content: 'tamam' } }] }))
    const { runText } = await import('./research')
    const o = { sensitivity: 'PUBLIC' as const, purpose: 'test' }
    expect((await runText({ prompt: 'Ankara nerede?' }, o)).ok).toBe(true)
    seen = []
    expect(await runText({ prompt: 'Tanık: ali@example.com, 0532 111 22 33' }, o)).toMatchObject({ ok: false, reason: 'PRIVACY_RESTRICTED' })
    expect(await runText({ prompt: 'gizli belge özeti' }, { ...o, sensitivity: 'SENSITIVE' })).toMatchObject({ ok: false, reason: 'PRIVACY_RESTRICTED' })
    expect(seen).toHaveLength(0)
    await connect('cloudflare-workers-ai', CF)
    expect(await runText({ prompt: 'gizli belge özeti' }, { ...o, sensitivity: 'SENSITIVE' })).toMatchObject({ ok: true, provider: 'Cloudflare Workers AI' })
    expect(seen.every((r) => r.url.includes('cloudflare'))).toBe(true)
  })

  it('ücretli stüdyo işi: tutar önceden hesaplanır, hata olursa kendiliğinden yinelenmez, bitmiş parça kalır', async () => {
    await paidOpenAi()
    const { createApiJob, advanceApiJob, quoteJob, runDueApiJobs } = await import('@/lib/aiStudio/apiEngine')
    const input = { text: 'a harbor', size: 'kare' as const, count: 2 }
    const t = await quoteJob('image', input, OPENAI)
    expect(t).toEqual({ ok: true, usd: PRICE * 2, calls: 2 })
    const paid = { ...OPENAI, maxUsd: PRICE * 2 }
    const j = await createApiJob('root', 'image', { ...input, paid })
    let n = 0
    upstream = () => (++n === 1 ? json({ data: [{ b64_json: photo.toString('base64') }] }) : json({ error: { message: 'x' } }, 500))
    await advanceApiJob(j.id)
    expect(job(j.id)).toMatchObject({ status: 'hata', outputs: [{ kind: 'image' }] })
    expect(job(j.id).error).toContain('kendiliğinden yinelenmez')
    await runDueApiJobs()
    expect(seen).toHaveLength(2)
    // Zaman aşımının sonucu belirsizdir: iş durur, ikinci istek çıkmaz.
    seen = []
    upstream = () => { throw new UpstreamFailure('TIMEOUT', true) }
    const k = await createApiJob('root', 'image', { ...input, count: 1, paid: { ...paid, maxUsd: PRICE } })
    await advanceApiJob(k.id); await runDueApiJobs()
    expect(job(k.id).status).toBe('hata')
    expect(seen).toHaveLength(1)
    // Yarıda kapanan süreç, sonucu bilinmeyen ücretli isteği yinelemez.
    const m = await createApiJob('root', 'image', { ...input, count: 1, paid: { ...paid, maxUsd: PRICE } })
    Object.assign(job(m.id).api, { starting: true, lockUntil: 1 })
    await advanceApiJob(m.id)
    expect(job(m.id).status).toBe('hata')
    expect(seen).toHaveLength(1)
    // Onaylanan tutar bitince kalan bölüm üretilmez.
    upstream = () => json({ data: [{ b64_json: photo.toString('base64') }] })
    const y = await createApiJob('root', 'image', { ...input, paid: { ...paid, maxUsd: PRICE } })
    await advanceApiJob(y.id)
    expect(job(y.id)).toMatchObject({ status: 'hata', outputs: [{ kind: 'image' }] })
    expect(job(y.id).error).toContain('doldu')
  })

  it('ücretli işi yeniden denemek yeni onay ister; fiyat arttıysa eski tutar geçmez', async () => {
    await paidOpenAi()
    const { POST } = await import('@/app/api/admin/ai-studio/route')
    const call = async (body: Doc) => {
      const r = await POST(new Request('https://panel.test/api/admin/ai-studio', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }))
      return { status: r.status, ...(await r.json()) } as Doc
    }
    const content = { type: 'image', text: 'bir liman', size: 'kare', count: 1 }
    expect(await call({ action: 'quote', ...content, paid: OPENAI })).toMatchObject({ status: 200, usd: PRICE, calls: 1 })
    const { createApiJob, advanceApiJob } = await import('@/lib/aiStudio/apiEngine')
    const j = await createApiJob('root', 'image', { text: 'bir liman', size: 'kare', count: 1, paid: { ...OPENAI, maxUsd: PRICE } })
    upstream = () => json({ error: { message: 'x' } }, 500)
    await advanceApiJob(j.id)
    expect(job(j.id).status).toBe('hata')
    seen = []
    expect(await call({ action: 'retry', id: j.id })).toMatchObject({ status: 409, code: 'paid_approval', usd: PRICE })
    await q(`update api_pricing_versions set unit_price = 0.09 where provider_id='openai' and unit='IMAGE'`)
    expect(await call({ action: 'retry', id: j.id, approveUsd: PRICE })).toMatchObject({ status: 409, code: 'price_changed', usd: 0.09 })
    expect(seen).toHaveLength(0)
  })

  it('kataloğun tamamı tek seferde eklenir; hepsi kapalı gelir', async () => {
    const { templates } = await must('GET', 'catalog')
    await must('POST', 'catalog/install', { ids: templates.map((t: Doc) => t.id) })
    const rows = await q('select id, enabled::text e from api_providers')
    expect(rows).toHaveLength(templates.length)
    expect(rows.every((r: Doc) => r.e === 'false')).toBe(true)
  })

  it('panel: anahtarsız servis hazır görünmez, anahtar dönmez; anahtarsız kaynak bağlanır ve lisansıyla arar', async () => {
    const list = await services()
    expect(list).toHaveLength(29)
    expect(list.filter((s) => !s.keyHint && !s.external && s.state.startsWith('READY')).map((s) => s.id)).toEqual([])
    await connect('wikimedia-commons')
    upstream = (r) => (r.url.includes('wikimedia') && r.url.includes('api.php') ? json({ query: { pages: [{ pageid: 9, title: 'File:Liman.jpg', imageinfo: [{ url: 'https://upload.wikimedia.org/l.jpg', thumburl: 'https://upload.wikimedia.org/t.jpg', width: 1200, height: 800, mime: 'image/jpeg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Liman.jpg', extmetadata: { LicenseShortName: { value: 'CC BY-SA 4.0' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' }, Artist: { value: '<a href="x">Ayşe</a>' } } }] }] } }) : file(photo))
    const { searchStock } = await import('./media')
    const [hit] = await searchStock({ q: 'liman', kind: 'image', orientation: 'all', source: 'wikimedia-commons' })
    expect(hit).toMatchObject({ license: 'CC BY-SA 4.0', author: 'Ayşe', attribution: 'Ayşe · CC BY-SA 4.0 · Wikimedia Commons' })
  })

  it('Wikimedia meşgulse aynı arama yeniden denenir; hep meşgulse üç denemede durur', async () => {
    await connect('wikimedia-commons')
    const { searchStock, setStockPauseForTests } = await import('./media')
    setStockPauseForTests(1)
    const busy = json({ error: { code: 'cirrussearch-too-busy-error' } })
    const found = json({ query: { pages: [{ pageid: 9, title: 'File:Fener.jpg', imageinfo: [{ url: 'https://upload.wikimedia.org/l.jpg', width: 1200, height: 800, mime: 'image/jpeg', extmetadata: { LicenseShortName: { value: 'CC0' } } }] }] } })
    const find = (q: string) => searchStock({ q, kind: 'image', orientation: 'all', source: 'wikimedia-commons' })
    seen = []
    upstream = () => (seen.length < 3 ? busy : found)
    expect(await find('fener bir')).toHaveLength(1)
    expect(seen).toHaveLength(3)
    seen = []
    upstream = () => busy
    await expect(find('fener iki')).rejects.toMatchObject({ code: 'TEMPORARILY_UNAVAILABLE' })
    expect(seen).toHaveLength(3)
  })

  it('OpenRouter: yedek listesine yalnız ücretsiz modeller girer', async () => {
    await connect('openrouter')
    upstream = () => json({ choices: [{ message: { content: 'tamam' } }] })
    const { runText } = await import('./research')
    seen = []
    expect((await runText({ prompt: 'Ankara nerede?' }, { sensitivity: 'PUBLIC', purpose: 'test' })).ok).toBe(true)
    const body = JSON.parse(String(seen[0]!.body)) as { model: string; models: string[] }
    expect(body.models).toHaveLength(2)
    expect([body.model, ...body.models].every((m) => m.endsWith(':free'))).toBe(true)
    expect(body.models).not.toContain(body.model)
  })

  it('Kaggle ve Vast.ai: anahtar sınanır, kalan hak okunur; iş başlatılmaz, kart kiralanmaz', async () => {
    const read = async (id: string) => {
      const d = await must('GET', `providers/${id}`)
      return (await must('POST', 'tests/check', { kind: 'balance', accountId: d.accounts[0].id, credentialId: d.credentials[0].id })).result.status
    }
    const check = async (id: string) => {
      const d = await must('GET', `providers/${id}`)
      return (await must('POST', 'tests/check', { kind: 'connection', accountId: d.accounts[0].id, credentialId: d.credentials[0].id })).result.status
    }
    expect(await service('kaggle')).toMatchObject({ compute: true, sections: ['sunucu'], linkable: true })
    seen = []
    await connect('kaggle')
    await connect('vast-ai')
    let used: unknown = '45000.500s'
    upstream = (r) => (r.url.includes('kaggle') ? json({ gpuQuota: { timeUsed: used, totalTimeAllowed: '108000s' }, quotaRefreshTime: '2099-01-02T00:00:00Z' }) : json({ id: 1, credit: 7.25 }))
    expect([await check('kaggle'), await read('kaggle'), await check('vast-ai'), await read('vast-ai')]).toEqual(['OK', 'OK', 'OK', 'OK'])
    expect(await service('kaggle')).toMatchObject({ state: 'READY_FREE', balance: { metric: 'GPU_HOUR', remaining: 17.5, granted: 30, renewsAt: '2099-01-02T00:00:00.000Z' } })
    expect(await service('vast-ai')).toMatchObject({ state: 'PAID_APPROVAL_REQUIRED', balance: { metric: 'USD', remaining: 7.25 } })
    // Canlı Kaggle yanıtı süreyi nesne olarak verir (30 Ara 2026'da okundu).
    used = { seconds: 8371, nanos: 933000000 }
    expect(await read('kaggle')).toBe('OK')
    expect((await service('kaggle')).balance).toMatchObject({ remaining: 27.67, granted: 30 })
    used = '108000s'
    await read('kaggle')
    expect((await service('kaggle')).state).toBe('LIMIT_REACHED')
    upstream = () => json({ success: false, error: 'auth_error' }, 403)
    expect(await check('vast-ai')).toBe('INVALID_CREDENTIAL')
    expect(seen.every((r) => r.method === 'GET')).toBe(true)
    expect([...new Set(seen.map((r) => r.url))].sort()).toEqual(['https://console.vast.ai/api/v0/users/current/', 'https://www.kaggle.com/api/v1/kernels/quota'])
  })

  describe('kiralık ekran kartı (Vast.ai)', () => {
    const MIN = 60_000
    const offer = { id: 501, gpu_name: 'RTX 3090', gpu_ram: 24576, cpu_ram: 64000, num_gpus: 1, dph_total: 0.25, inet_down_cost: 0.003, inet_up_cost: 0.003, inet_down: 900, reliability: 0.996, verification: 'verified', hosting_type: 1, rentable: true, cuda_max_good: 13, disk_space: 300, duration: 9e6, geolocation: 'Czechia, CZ' }
    /** Sahte Vast.ai: gerçek gibi durum tutar. */
    let vast: { credit: number; cards: Array<{ id: number; label: string; actual_status: string; dph_total: number }>; rent: 'ok' | 'lost' | 'lost-empty' | 'refuse'; stuck: boolean; dph: number }
    const calls = (m: string, part: string) => seen.filter((r) => r.method === m && r.url.includes(part))
    const token = () => /NH_TOKEN=(\w+)/.exec(JSON.parse(calls('PUT', '/asks/').at(-1)!.body!.toString()).env)![1]!
    const state = (k = 'gorsel') => docs.get(`aiStudio/card-${k}`)!
    const cardJobDoc = (id: string) => docs.get(`aiStudioJobs/${id}`)!
    const alerts = () => q('select type, severity from api_alerts')
    const money = async () => (await q(`select max(c.used::float8) u, max(c.reserved::float8) r from api_quota_counters c join api_quota_policies p on p.id = c.policy_id where p.provider_id = 'vast-ai'`))[0]
    const rentReq = { kind: 'gorsel' as const, offerId: 501, usdPerHr: 0.25, maxUsd: 1, idleMinutes: 10, closeAfterJob: false }
    const SITE = 'https://admin.nahaber.com'
    const open = async (o: Doc = {}) => { const c = await import('@/lib/aiStudio/card'); await c.rentCard('u1', SITE, { ...rentReq, ...o }); return c }
    const worker = async (body: Doc, h: Doc = {}) => {
      const { POST } = await import('@/app/api/ai-studio/card/route')
      const r = await POST(new Request(`${SITE}/api/ai-studio/card`, { method: 'POST', headers: { authorization: `Bearer ${token()}`, 'x-card': 'gorsel', 'x-rent': state().rentalId, ...h }, body: JSON.stringify(body) }))
      return { status: r.status, ...((await r.json()) as Doc) } as Doc
    }
    /** Zaman ilerletmek yerine kayıttaki anlar geriye alınır. */
    const age = (min: number, k = 'gorsel') => { const s = state(k); for (const f of ['startedAt', 'endsAt', 'readyAt', 'lastSeenAt', 'lastActivityAt']) if (s[f]) s[f] -= min * MIN }
    const budget = async (dailyUsd = 3, monthlyUsd = 5) => {
      const accountId = await connect('vast-ai')
      await must('POST', 'ai-services/vast-ai/budget', { approve: true, accountId, dailyUsd, monthlyUsd })
      seen = []
      return accountId
    }
    beforeEach(() => {
      vi.stubEnv('API_CARD_RENTAL_ENABLED', 'true')
      vast = { credit: 4.8, cards: [], rent: 'ok', stuck: false, dph: 0.25 }
      let next = 9000
      upstream = (r) => {
        const u = new URL(r.url)
        if (u.pathname === '/api/v0/users/current/') return json({ id: 1, credit: vast.credit })
        if (u.pathname === '/api/v0/bundles/') return json({ offers: [offer] })
        if (r.method === 'PUT') {
          if (vast.rent === 'refuse') return json({ success: false, error: 'no_such_ask' }, 410)
          const b = JSON.parse(r.body!.toString())
          if (vast.rent !== 'lost-empty') vast.cards.push({ id: ++next, label: b.label, actual_status: 'loading', dph_total: vast.dph })
          if (vast.rent !== 'ok') throw new UpstreamFailure('TIMEOUT', true)
          return json({ success: true, new_contract: next })
        }
        if (u.pathname === '/api/v1/instances/') {
          const f = JSON.parse(u.searchParams.get('select_filters') ?? '{}').label?.eq
          return json({ success: true, instances: vast.cards.filter((c) => !f || c.label === f), next_token: null })
        }
        const id = Number(/instances\/(\d+)\/$/.exec(u.pathname)?.[1])
        if (r.method === 'DELETE') { if (!vast.stuck) vast.cards = vast.cards.filter((c) => c.id !== id); return json({ success: true }) }
        const one = vast.cards.find((c) => c.id === id)
        return one ? json({ instances: one }) : json({ success: false }, 404)
      }
    })

    it('bayrak, bütçe, bakiye ve dış adres olmadan kart kiralanmaz', async () => {
      const accountId = await connect('vast-ai')
      await expect(open()).rejects.toMatchObject({ code: 'blocked' })
      await must('POST', 'ai-services/vast-ai/budget', { approve: true, accountId, dailyUsd: 0.5, monthlyUsd: 5 })
      await expect(open()).rejects.toMatchObject({ code: 'budget' })
      await must('POST', 'ai-services/vast-ai/budget', { approve: true, accountId, dailyUsd: 3, monthlyUsd: 5 })
      vi.stubEnv('API_CARD_RENTAL_ENABLED', 'false')
      await expect(open()).rejects.toMatchObject({ code: 'blocked' })
      vi.stubEnv('API_CARD_RENTAL_ENABLED', 'true')
      vast.credit = 0.9
      await expect(open()).rejects.toMatchObject({ code: 'credit' })
      vast.credit = 4.8
      const c = await import('@/lib/aiStudio/card')
      await expect(c.rentCard('u1', null, rentReq)).rejects.toMatchObject({ code: 'invalid' })
      await expect(open({ usdPerHr: 0.2 })).rejects.toMatchObject({ code: 'price_changed', extra: { usdPerHr: 0.25 } })
      await expect(open({ offerId: 9 })).rejects.toMatchObject({ code: 'offer_gone' })
      await expect(open({ maxUsd: 50 })).rejects.toMatchObject({ code: 'invalid' })
      expect(calls('PUT', '')).toHaveLength(0)
    })

    it('ilan araması kart açmaz; site adresi yalnız dışarıdan ulaşılabilen https olur', async () => {
      await budget()
      const c = await import('@/lib/aiStudio/card')
      expect(await c.cardOffers('gorsel', 1)).toMatchObject({ credit: 4.8, offers: [{ offerId: 501, usdPerHr: 0.25 }] })
      expect(seen.every((r) => r.method === 'GET' || r.url.endsWith('/bundles/'))).toBe(true)
      const at = (host: string) => c.publicBase(new Request('http://localhost:3000/x', { headers: { host } }))
      vi.stubEnv('AI_STUDIO_SITE_BASE', ''); vi.stubEnv('NEXT_PUBLIC_APP_URL', 'http://localhost:3000')
      expect([at('admin.nahaber.com'), at('localhost:3000'), at('kotu-nahaber.com')]).toEqual([SITE, null, null])
    })

    it('kiralama: ana anahtar karta gitmez, tutar bütçeden ayrılır, aynı tür ikinci kez açılmaz', async () => {
      await budget()
      await open()
      const put = calls('PUT', '/asks/501/')
      expect(put).toHaveLength(1)
      const body = JSON.parse(put[0]!.body!.toString())
      expect(body).toMatchObject({ runtype: 'args', disk: 50, label: state().label })
      expect(body.label).toMatch(/^nahaber-kart-p-gorsel-/)
      expect(JSON.stringify(body)).not.toContain(KEY)
      expect(JSON.stringify([...docs.values()])).not.toContain(token())
      expect(state()).toMatchObject({ status: 'aciliyor', instanceId: 9001, maxUsd: 1 })
      expect(Number((await money()).r)).toBeCloseTo(1, 5)
      await expect(open()).rejects.toMatchObject({ code: 'busy' })
      expect(calls('PUT', '')).toHaveLength(1)
    })

    it('baştan sona: kart bağlanır, işi alır, dosyası denetlenir, elle kapatılınca gerçek tutar yazılır', async () => {
      await budget()
      const c = await open()
      expect((await worker({ action: 'claim' }, { authorization: 'Bearer yanlis' })).status).toBe(401)
      expect((await worker({ action: 'claim' }, { 'x-card': 'video' })).status).toBe(401)
      expect((await worker({ action: 'code' })).program).toContain('ENGINES')
      const j = await c.createCardJob('u1', 'image', { text: 'bir liman', count: 2, size: 'dikey', place: 'kart' })
      expect((await worker({ action: 'claim' })).job).toBeNull()
      expect(await worker({ action: 'beat', ready: true, stage: '' })).toMatchObject({ exit: false })
      expect(state().status).toBe('hazir')
      const { job } = await worker({ action: 'claim' })
      expect(job).toMatchObject({ id: j.id, type: 'image', count: 2, width: 720, height: 1280 })
      expect(job.uploads).toHaveLength(2)
      expect((await worker({ action: 'claim' })).job).toBeNull()
      await worker({ action: 'beat', job: j.id, progress: 0.5 })
      expect(cardJobDoc(j.id).progress).toBe(0.5)
      // İlk dosya sağlam, ikincisi bozuk: yalnız sağlam olan işe eklenir.
      const { outputPlan } = await import('@/lib/aiStudio/store')
      const [a, b] = outputPlan(cardJobDoc(j.id) as never)
      files.set(a!.path, photo); files.set(b!.path, Buffer.from('bozuk'))
      await worker({ action: 'done', id: j.id, seconds: 20 })
      expect(cardJobDoc(j.id)).toMatchObject({ status: 'hazir', outputs: [a], made: { model: 'FLUX.2 klein 4B' } })
      age(60)
      expect(await c.closeCard('gorsel', 'Elle kapatıldı')).toBe(true)
      expect(vast.cards).toHaveLength(0)
      expect(state()).toMatchObject({ status: 'kapali', last: { reason: 'Elle kapatıldı' } })
      const m = await money()
      expect(Number(m.u)).toBeCloseTo(0.25 + 24 * 0.003 + 0.006, 2)
      expect(Number(m.r)).toBe(0)
      expect(await worker({ action: 'beat' })).toMatchObject({ exit: true })
    })

    it('bekçi: boşta kalan ve süresi dolan kartı siler, bekleyen işi hatayla kapatır; bayrak kapalı olsa da', async () => {
      await budget()
      const c = await open()
      await worker({ action: 'beat', ready: true })
      vi.stubEnv('API_CARD_RENTAL_ENABLED', 'false')
      await c.cardWatchdog()
      expect(vast.cards).toHaveLength(1)
      age(11); state().lastSeenAt = Date.now()
      await c.cardWatchdog()
      expect(vast.cards).toHaveLength(0)
      expect(state().last.reason).toContain('boşta')
      vi.stubEnv('API_CARD_RENTAL_ENABLED', 'true')
      await open()
      await worker({ action: 'beat', ready: true })
      const j = await c.createCardJob('u1', 'image', { text: 'bir liman', place: 'kart' })
      state().endsAt = Date.now() - 1
      await c.cardWatchdog()
      expect(vast.cards).toHaveLength(0)
      expect(cardJobDoc(j.id)).toMatchObject({ status: 'hata' })
      expect(calls('PUT', '')).toHaveLength(2)
    })

    it('silindiği doğrulanmayan kart «kapandı» yazılmaz; uyarı verilir, denemeye devam edilir', async () => {
      await budget()
      const c = await open()
      vast.stuck = true
      expect(await c.closeCard('gorsel', 'Elle kapatıldı')).toBe(false)
      await c.cardWatchdog(); await c.cardWatchdog()
      expect(state()).toMatchObject({ status: 'kapaniyor', closeTries: 3 })
      expect(await alerts()).toContainEqual({ type: 'CARD_NOT_DELETED', severity: 'CRITICAL' })
      expect((await c.cardView()).cards.gorsel.stuck).toBe(true)
      vast.stuck = false
      await c.cardWatchdog()
      expect(state().status).toBe('kapali')
    })

    it('yanıtı kaybolan kiralama yinelenmez; kart etiketinden bulunur', async () => {
      await budget()
      vast.rent = 'lost'
      const c = await open()
      expect(state()).toMatchObject({ status: 'kiralaniyor', instanceId: null })
      age(2)
      await c.cardWatchdog()
      expect(state()).toMatchObject({ status: 'aciliyor', instanceId: 9001 })
      expect(calls('PUT', '')).toHaveLength(1)
    })

    it('hiç kiralanmamış kart ücret yazmaz; reddedilen kiralama bütçeyi geri verir', async () => {
      await budget()
      vast.rent = 'lost-empty'
      const c = await open()
      expect(await c.closeCard('gorsel', 'Elle kapatıldı')).toBe(false)
      expect(state().closeTries).toBe(0)
      age(11)
      await c.cardWatchdog()
      expect(state()).toMatchObject({ status: 'kapali', last: { usd: 0 } })
      vast.rent = 'refuse'
      await expect(open()).rejects.toMatchObject({ code: 'refused' })
      expect(state().status).toBe('kapali')
      const m = await money()
      expect([Number(m.u), Number(m.r)]).toEqual([0, 0])
      expect(await alerts()).toEqual([])
    })

    it('kaydı kaybolan kart silinir; başka projelerin kartlarına dokunulmaz', async () => {
      await budget()
      const c = await open()
      vast.cards.push({ id: 1, label: 'ai-media-engine-x', actual_status: 'running', dph_total: 1 }, { id: 2, label: 'nahaber-kart-d-video-x', actual_status: 'running', dph_total: 1 }, { id: 3, label: 'nahaber-kart-p-video-eski', actual_status: 'running', dph_total: 1 })
      await c.cardWatchdog()
      expect(vast.cards.map((x) => x.id).sort()).toEqual([1, 2, 9001])
      expect(calls('DELETE', '')).toHaveLength(1)
      expect((await alerts()).map((x: Doc) => x.type)).toEqual(['CARD_ORPHAN'])
    })

    it('onaylanandan pahalı çıkan ya da duran kart hemen silinir', async () => {
      await budget()
      vast.dph = 0.4
      const c = await open()
      await c.cardWatchdog()
      expect([vast.cards.length, state().last.reason]).toEqual([0, 'Saatlik ücret onaylanandan yüksek çıktı'])
      vast.dph = 0.25
      await open()
      vast.cards[0]!.actual_status = 'exited'
      await c.cardWatchdog()
      expect([vast.cards.length, state().last.reason]).toEqual([0, 'Kart durdu'])
    })

    it('kapalı karta iş gönderilmez ve kart kendiliğinden açılmaz; kişisel veri karta gitmez', async () => {
      await budget()
      const c = await import('@/lib/aiStudio/card')
      await expect(c.createCardJob('u1', 'image', { text: 'bir liman', place: 'kart' })).rejects.toMatchObject({ code: 'card_off' })
      await expect(c.createCardJob('u1', 'film', { text: 'bir liman', place: 'kart' })).rejects.toMatchObject({ code: 'card_none' })
      expect(calls('PUT', '')).toHaveLength(0)
      await open()
      await expect(c.createCardJob('u1', 'image', { text: 'ali@example.com adresli kişi', place: 'kart' })).rejects.toMatchObject({ code: 'sensitive' })
      await expect(c.createCardJob('u1', 'video', { text: 'bir liman', place: 'kart' })).rejects.toMatchObject({ code: 'card_off' })
    })

    it('hesap kapatılsa ve bütçe geri alınsa da açık kart silinir', async () => {
      const accountId = await budget()
      const c = await open()
      await must('POST', 'ai-services/vast-ai/budget', { approve: false, accountId })
      await must('PATCH', `accounts/${accountId}`, { enabled: false })
      await c.closeCard('gorsel', 'Elle kapatıldı')
      expect(vast.cards).toHaveLength(0)
      expect(state().status).toBe('kapali')
    })
  })

  it('üretmeyen servis anahtarı olsa da panelde ve üretimde yok; anahtarı silinmez, kasada görünür', async () => {
    await connect('runware'); await connect('agnes-ai')
    const { engineStatus, startMedia } = await import('./media')
    for (const p of ['providers', 'ai-services', 'models', 'quotas', 'media']) expect(JSON.stringify(await must('GET', p)), p).not.toMatch(/"(id|providerId|provider)":"(runware|deapi|pixverse|ditfa|fish-audio)"/)
    expect((await must('GET', 'credentials')).credentials).toHaveLength(2)
    const e = await engineStatus()
    expect([e.image.providers.map((p) => p.id), e.video.providers.map((p) => p.id)]).toEqual([['agnes-ai'], []])
    expect((await service('agnes-ai')).models.map((m: Doc) => m.id)).not.toContain('agnes-video-2.5-flash')
    expect((await startMedia({ ...image, requestId: 'u1', provider: 'runware' })).kind).toBe('none')
    expect(seen).toHaveLength(0)
  })

  it('Modal: kendi uygulamamıza gider, iş bitince ve düşünce gerçek tutar yazılır; Otomatik’te en son denenir', async () => {
    await connect('cloudflare-workers-ai', CF)
    await connect('modal', { config: { workspaceId: 'Ornek-Alan' }, fallback: true })
    let out: Doc = { state: 'running' }
    upstream = (r) => (r.url.includes('cloudflare') ? json({ result: { image: photo.toString('base64') } }) : r.method === 'POST' ? json({ id: 'fc-1' }) : json(out, out.state === 'running' ? 202 : 200))
    const { startMedia, pollMedia, engineStatus } = await import('./media')
    const e = await engineStatus()
    expect(['image', 'video', 'music'].map((k) => e[k as 'image'].providers.some((p) => p.id === 'modal' && p.ready))).toEqual([true, true, true])
    expect(await startMedia({ ...image, requestId: 'm0' })).toMatchObject({ kind: 'file', provider: 'Cloudflare Workers AI' })
    seen = []
    const v = await startMedia({ ...image, kind: 'video', width: 704, height: 1280, seconds: 5, image: { dataUri: 'data:image/jpeg;base64,AAAA', url: 'https://files.test/k.jpg' }, requestId: 'm1', provider: 'modal' })
    if (v.kind !== 'task') throw new Error(JSON.stringify(v))
    expect(seen[0]!.url).toBe('https://ornek-alan--nahaber-studio.modal.run/jobs')
    expect(JSON.parse(seen[0]!.body!.toString())).toEqual({ model: 'wan22-5b', prompt: image.prompt, width: 480, height: 832, seconds: 5, image: 'AAAA' })
    expect(await pollMedia(v.task)).toEqual({ state: 'running' })
    out = { state: 'done', file: MP4.toString('base64'), type: 'video/mp4', usd: 0.21 }
    expect(await pollMedia(v.task)).toMatchObject({ state: 'done', provider: 'Modal' })
    const m = await startMedia({ ...image, kind: 'music', seconds: 60, lyrics: 'söz', language: 'tr', image: null, requestId: 'm2', provider: 'modal' } as never)
    if (m.kind !== 'task') throw new Error(JSON.stringify(m))
    expect(JSON.parse(seen.at(-1)!.body!.toString())).toMatchObject({ model: 'ace-step-15', width: 0, seconds: 60, lyrics: 'söz', language: 'tr' })
    out = { state: 'done', error: 'TIMEOUT', usd: 0.4 }
    expect(await pollMedia(m.task)).toMatchObject({ state: 'failed', code: 'TIMEOUT' })
    const usd = await q(`select c.used::float8 u, c.reserved::float8 r from api_quota_counters c join api_quota_policies p on p.id = c.policy_id where p.provider_id = 'modal' and p.metric = 'USD'`)
    expect(Number(usd[0].u)).toBeCloseTo(0.61, 5)
    expect(Number(usd[0].r)).toBe(0)
    out = { state: 'done' }
    upstream = () => json({}, 404)
    expect((await startMedia({ ...image, requestId: 'm3', provider: 'modal' }))).toMatchObject({ kind: 'failed', code: 'MODEL_UNAVAILABLE' })
  })

  it('kaldırılan servis panelin hiçbir listesinde yok; anahtarı varsa görünür, iptal edilince yine kalkar', async () => {
    const { RETIRED_PROVIDERS } = await import('./providerCatalog')
    const paths = ['catalog', 'providers', 'ai-services', 'media', 'models', 'quotas', 'balances', 'routing', 'credentials']
    const found = async () => {
      const ids = new Set<string>()
      for (const p of paths) for (const [k, v] of Object.entries(await must('GET', p))) {
        if (Array.isArray(v)) for (const x of v as Doc[]) for (const id of [x.id, x.providerId, x.provider]) if (typeof id === 'string' && RETIRED_PROVIDERS.has(id)) ids.add(`${p}.${k}:${id}`)
      }
      return [...ids]
    }
    await must('POST', 'catalog/install', { ids: ['openai', 'groq'] })
    expect(await found()).toEqual([])
    expect((await must('GET', 'overview')).providers.total).toBe(1)
    await connect('openai')
    expect(await found()).toEqual(expect.arrayContaining(['credentials.accounts:openai', 'providers.providers:openai', 'ai-services.services:openai']))
    const [c] = await q('select id from api_credentials')
    await must('POST', `credentials/${c.id}/revoke`, {})
    expect(await found()).toEqual([])
    expect((await must('GET', 'credentials')).credentials).toEqual([])
    expect((await must('GET', 'providers')).providers.map((p: Doc) => p.id)).toEqual(['groq'])
  })

  it('Radar: söz kalkınca bir kez uyarır, okunamayan sayfayı saymaz; panel ucu durumu verir', async () => {
    const { runRadar } = await import('./radar')
    const { RADAR_WATCHES } = await import('./mediaCatalog')
    const full = Buffer.from(`<html><body>${RADAR_WATCHES.map((w) => w.phrase).join(' ')} ${'metin '.repeat(400)}</body></html>`)
    upstream = () => file(full)
    expect((await runRadar()).items.every((i) => i.state === 'ok')).toBe(true)
    upstream = () => json({}, 503)
    expect((await runRadar()).items[0]!.state).toBe('ok')
    upstream = () => file(Buffer.from('metin '.repeat(400)))
    await runRadar(); await runRadar()
    const a = await q(`select count::int n from api_alerts where type='FREE_OFFER_CHANGED'`)
    expect(a).toHaveLength(RADAR_WATCHES.length)
    expect(a.every((x: Doc) => Number(x.n) === 1)).toBe(true)
    const m = await must('GET', 'media')
    expect(m.services).toHaveLength(5)
    expect(m.radar.items[0].state).toBe('gone')
  })
})
