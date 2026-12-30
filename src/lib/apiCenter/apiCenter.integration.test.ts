/**
 * Gerçek Postgres + gerçek drizzle/neon-http sürücüsü + gerçek rota kodu.
 * Yalnız Firebase kimliği, dosya deposu ve sağlayıcı ağı taklittir.
 *
 * Çalıştırma: tests/api-center/pg.sh start <dizin> 54329 && API_CENTER_TEST_PG=54329 npx vitest run src/lib/apiCenter
 */
import { randomBytes, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { FAKE_DATABASE_URL, installNeonLocal, runScript, runSql } from '../../../tests/api-center/neonLocal.mjs'
import { setTransportForTests, UpstreamFailure, type UpstreamRequest, type UpstreamResponse } from './upstream'
import { signedHeaders } from './client'

const PORT = Number(process.env.API_CENTER_TEST_PG || 0)
const DB = `ac_${randomUUID().slice(0, 8)}`
const ORIGIN = 'https://panel.test'
const KEY = 'TESTKEY-plain-value-DO-NOT-LEAK-0001'
const KEY2 = 'TESTKEY-plain-value-DO-NOT-LEAK-0002'

const tokens: Record<string, { uid: string; email: string; auth_time: number }> = {}
const roles: Record<string, string> = { root: 'super_admin', ed: 'editor', me: 'managing_editor', reader: 'user' }
vi.mock('@/lib/firebase/admin', () => ({
  getAdminAuth: () => ({ verifyIdToken: async (t: string) => { if (!tokens[t]) throw new Error('bad'); return tokens[t] } }),
  getAdminFirestore: () => ({ collection: () => ({ doc: (id: string) => ({ get: async () => ({ data: () => (roles[id] ? { role: roles[id] } : undefined) }) }) }) }),
}))
// Panel hız sınırı test sayısıyla dolmasın; gateway sınırı gerçek koddur ve ayrıca sınanır.
vi.mock('@/lib/rateLimit', async (orig) => {
  const real = await orig<typeof import('@/lib/rateLimit')>()
  return { ...real, checkRateLimit: (k: string, l: number, w: number) => k.startsWith('api-center-admin:') || real.checkRateLimit(k, l, w) }
})
const uploads = new Map<string, Buffer>()
vi.mock('@/lib/storage', () => ({
  isR2Configured: () => true,
  getStorage: () => ({ upload: async (k: string, b: Buffer) => { uploads.set(k, b); return { url: `https://media.test/${k}` } }, getPublicUrl: (k: string) => `https://media.test/${k}` }),
}))
const shared = { used: 0, cap: 1e9, over: false }
vi.mock('@/lib/reels/ttsQuota', () => {
  class TtsQuotaError extends Error {}
  return {
    TtsQuotaError,
    reserveTtsChars: async (t: string) => { if (shared.used + t.length > shared.cap && !shared.over) throw new TtsQuotaError(); shared.used += t.length; return { chars: t.length, overFree: shared.used > shared.cap } },
    refundTtsChars: async (r: { chars: number }) => { shared.used -= r.chars },
  }
})

const MP3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(400, 1)])
const okAudio = (headers: Record<string, string> = {}): UpstreamResponse => ({ status: 200, headers, body: MP3 })
const status = (s: number, b = '{}'): UpstreamResponse => ({ status: s, headers: {}, body: Buffer.from(b) })
let seen: UpstreamRequest[] = []
let upstream: (r: UpstreamRequest) => UpstreamResponse | Promise<UpstreamResponse> = () => okAudio()

const q = async (query: string, params: unknown[] = []) => {
  const [r] = await runSql(PORT, DB, [{ query, params }])
  return r.rows.map((x: string[]) => Object.fromEntries(r.fields.map((f: { name: string }, i: number) => [f.name, x[i]])))
}
const dumpAll = async () => {
  const tables = await q(`select tablename from pg_tables where schemaname='public'`)
  let out = ''
  for (const t of tables) out += JSON.stringify(await q(`select row_to_json(x)::text as r from "${t.tablename}" x`))
  return out
}

type Res = { status: number; body: any; text: string } // eslint-disable-line @typescript-eslint/no-explicit-any
async function admin(method: string, path: string, body?: unknown, o: { token?: string | null; origin?: string | null } = {}): Promise<Res> {
  const { dispatch } = await import('./admin/dispatch')
  const token = o.token === undefined ? 'root' : o.token
  const headers: Record<string, string> = { 'x-forwarded-proto': 'https', host: 'panel.test' }
  if (token) headers.authorization = `Bearer ${token}`
  if (o.origin !== null) headers.origin = o.origin ?? ORIGIN
  const res = await dispatch(new Request(`${ORIGIN}/api/admin/api-center/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), path.split('?')[0].split('/'))
  const text = await res.text()
  return { status: res.status, body: JSON.parse(text), text }
}
const must = async (...a: Parameters<typeof admin>) => { const r = await admin(...a); if (r.status !== 200) throw new Error(`${a[0]} ${a[1]} → ${r.status} ${r.text}`); return r.body }

type Svc = { id: string; secret: string }
let ip = 0
async function call(s: Svc, body: Record<string, unknown>, o: { headers?: Record<string, string>; sentBody?: string } = {}): Promise<Res> {
  const { POST } = await import('@/app/api/gateway/v1/tts/synthesize/route')
  const raw = JSON.stringify({ idempotencyKey: `job-${randomUUID()}`, text: 'Merhaba!!!', ...body })
  const headers = o.headers ?? signedHeaders({ serviceId: s.id, secret: s.secret, method: 'POST', path: '/api/gateway/v1/tts/synthesize', body: raw })
  const res = await POST(new Request('https://panel.test/api/gateway/v1/tts/synthesize', { method: 'POST', headers: { ...headers, 'x-forwarded-for': `10.0.${ip++ >> 8}.${ip & 255}` }, body: o.sentBody ?? raw }))
  const text = await res.text()
  return { status: res.status, body: JSON.parse(text), text }
}
async function service(name: string, o: Record<string, unknown> = {}): Promise<Svc> {
  const r = await must('POST', 'services', { name, type: 'CUSTOM', environment: 'production', allowedCategories: ['tts'], allowedProviders: ['*'], allowedModels: ['*'], allowedOperations: ['tts.synthesize'], dailyRequestLimit: 100000, minuteRequestLimit: 10000, ...o })
  return { id: r.serviceId, secret: r.signingSecretOnce }
}
/** Katalogdan sağlayıcıyı uçtan uca, panel uçlarıyla kullanılabilir hâle getirir. */
async function setup(provider: string, o: { env?: string; key?: string; account?: Record<string, unknown>; confirm?: boolean; limits?: Record<string, number>; label?: string } = {}) {
  await must('POST', 'catalog/install', { ids: [provider] })
  const env = o.env ?? 'production'
  const { account } = await must('POST', 'accounts', { providerId: provider, environment: env, label: o.label ?? 'Ana', ...(provider === 'azure-speech' ? { config: { region: 'swedencentral' } } : {}) })
  const c = await must('POST', 'credentials', { accountId: account.id, label: 'Anahtar', secret: o.key ?? KEY })
  await must('POST', `credentials/${c.credentialId}/activate`, { versionId: c.versionId, acceptUnverified: true })
  const quotas = (await must('GET', `providers/${provider}`)).quotas.filter((x: { accountIds: string[] }) => x.accountIds.includes(account.id))
  for (const x of quotas) {
    if (o.limits?.[x.name] !== undefined) await must('PATCH', `quotas/${x.id}`, { limitAmount: o.limits[x.name] })
    if (o.confirm !== false) await must('PATCH', `quotas/${x.id}`, { confirmLimit: true })
  }
  await must('PATCH', `providers/${provider}`, { enabled: true })
  await must('PATCH', `accounts/${account.id}`, { enabled: true, ...o.account })
  return { accountId: account.id as string, credentialId: c.credentialId as string, versionId: c.versionId as string, quotas: quotas as Array<{ id: string; name: string; metric: string; period: string }> }
}
const counter = async (policyId: string) => { const [r] = await q(`select used::float8 u, reserved::float8 r from api_quota_counters where policy_id=$1`, [policyId]); return r ? [Number(r.u), Number(r.r)] : [0, 0] }
const reset = async () => {
  const t = await q(`select string_agg('"'||tablename||'"', ',') l from pg_tables where schemaname='public' and tablename <> 'api_categories'`)
  await q(`truncate ${t[0].l}`)
}

describe.skipIf(!PORT)('API Merkezi — gerçek veritabanı', () => {
  let restore: () => void
  beforeAll(async () => {
    await runSql(PORT, 'postgres', [{ query: `create database ${DB}` }])
    await runScript(PORT, DB, readFileSync('src/db/manual-migrations/0048_api_center.manual.sql', 'utf8'))
    restore = installNeonLocal(PORT, DB)
    setTransportForTests(async (r) => { seen.push(r); return upstream(r) })
  })
  afterAll(async () => {
    setTransportForTests(null)
    restore()
    await runScript(PORT, DB, readFileSync('src/db/manual-migrations/0048_api_center.rollback.sql', 'utf8'))
    expect((await q(`select count(*) n from pg_tables where schemaname='public'`))[0].n).toBe('0')
    await runSql(PORT, 'postgres', [{ query: `drop database ${DB}` }])
  })
  beforeEach(async () => {
    vi.unstubAllEnvs()
    vi.useRealTimers()
    const env = { DATABASE_URL: FAKE_DATABASE_URL, API_CENTER_KEK: `k1:${'ab'.repeat(32)}`, API_CENTER_ENVIRONMENT: 'production', API_CENTER_ADMIN_ENABLED: 'true', API_GATEWAY_ENABLED: 'true', API_GATEWAY_TTS_ENABLED: 'true', API_USAGE_METERING_ENABLED: 'true', API_AUTO_ROUTING_ENABLED: 'true', API_PAID_ROUTING_ENABLED: '' }
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v)
    const fresh = Math.floor(Date.now() / 1000)
    for (const uid of ['root', 'ed', 'me', 'reader']) tokens[uid] = { uid, email: `${uid}@x.test`, auth_time: fresh }
    tokens.rootOld = { uid: 'root', email: 'root@x.test', auth_time: fresh - 3600 }
    seen = []
    upstream = () => okAudio()
    uploads.clear()
    Object.assign(shared, { used: 0, cap: 1e9, over: false })
    await reset()
  })

  describe('yönetim yetkisi', () => {
    it('bütün uçlar: bayrak kapalı 404; anonim, editör, yazı işleri ve okur 401', async () => {
      const { HANDLERS } = await import('./admin/dispatch')
      expect(HANDLERS.length).toBeGreaterThan(35)
      const rateSafe = HANDLERS.map((h) => [h.method, h.path.replace(':id', 'abc')] as const)
      for (const [m, p] of rateSafe) {
        for (const token of [null, 'bozuk', 'ed', 'me', 'reader']) expect((await admin(m, p, m === 'GET' ? undefined : {}, { token })).status, `${m} ${p} ${token}`).toBe(401)
      }
      vi.stubEnv('API_CENTER_ADMIN_ENABLED', '')
      for (const [m, p] of rateSafe) expect((await admin(m, p, m === 'GET' ? undefined : {})).status).toBe(404)
    })
    it('yazma uçları yabancı kökeni ve kökensiz isteği reddeder (CSRF)', async () => {
      expect((await admin('POST', 'catalog/install', { ids: ['murf'] }, { origin: 'https://evil.test' })).body.code).toBe('BAD_ORIGIN')
      expect((await admin('POST', 'catalog/install', { ids: ['murf'] }, { origin: null })).status).toBe(403)
      expect((await q('select * from api_providers')).length).toBe(0)
    })
    it('kritik işlemler eski oturumla yapılamaz', async () => {
      const { HANDLERS } = await import('./admin/dispatch')
      const critical = HANDLERS.filter((h) => h.reauth)
      expect(critical.map((h) => h.path)).toEqual(expect.arrayContaining(['credentials', 'credentials/:id/revoke', 'credentials/:id/activate', 'services', 'services/:id/rotate', 'accounts/:id', 'routing', 'settings']))
      for (const h of critical) expect((await admin(h.method, h.path.replace(':id', 'abc'), {}, { token: 'rootOld' })).body.code).toBe('REAUTH_REQUIRED')
      expect((await admin('GET', 'overview', undefined, { token: 'rootOld' })).status).toBe(200)
    })
    it('kimlik deseni dışındaki yol parçası eşleşmez', async () => {
      for (const p of ['providers/..%2f', "providers/a'b", 'credentials/x/secret', 'credentials/x/reveal']) expect((await admin('GET', p)).status).toBe(404)
    })
  })

  describe('kasa yaşam döngüsü', () => {
    it('düz anahtar hiçbir yanıtta, tabloda, denetimde veya dışa aktarmada görünmez', async () => {
      const s = await setup('onysoft')
      const svc = await service('W')
      const r = await call(svc, { provider: 'onysoft' })
      expect(r.status, r.text).toBe(200)
      expect(seen[0].headers?.authorization).toBe(`Bearer ${KEY}`)
      const { HANDLERS } = await import('./admin/dispatch')
      let all = r.text
      for (const h of HANDLERS.filter((x) => x.method === 'GET')) all += (await admin('GET', h.path.replace(':id', 'onysoft'))).text
      for (const k of ['usage', 'events', 'audit']) for (const f of ['csv', 'json']) all += (await admin('GET', `export?kind=${k}&format=${f}`)).text
      const db = await dumpAll()
      for (const hay of [all, db]) {
        expect(hay).not.toContain(KEY)
        expect(hay).not.toContain(svc.secret)
        expect(hay).not.toContain('Merhaba!!!')
      }
      expect(all).not.toContain('nhv1.')
      expect(all).not.toMatch(/secretSealed|secret_sealed/)
      expect(all).toContain('••••0001')
      expect(db).toContain('nhv1.k1.')
      expect(s.credentialId).toMatch(/^crd_/)
    })
    it('aşamalı rotasyon: test → etkinleştir → eskiyi sil; eski anahtar kesintisiz çalışır', async () => {
      const s = await setup('onysoft')
      const svc = await service('W')
      const v2 = await must('POST', `credentials/${s.credentialId}/versions`, { secret: KEY2 })
      await call(svc, { provider: 'onysoft', text: 'bir' })
      expect(seen.at(-1)?.headers?.authorization).toContain(KEY)
      expect((await admin('POST', `credentials/${s.credentialId}/activate`, { versionId: v2.versionId })).body.code).toBe('NOT_VERIFIED')
      upstream = (r) => (r.method === 'GET' ? status(200) : okAudio())
      expect((await must('POST', 'tests/check', { kind: 'connection', accountId: s.accountId, credentialId: s.credentialId, versionId: v2.versionId })).result.status).toBe('OK')
      expect(seen.at(-1)?.headers?.authorization).toContain(KEY2)
      await must('POST', `credentials/${s.credentialId}/activate`, { versionId: v2.versionId })
      await call(svc, { provider: 'onysoft', text: 'iki' })
      expect(seen.at(-1)?.headers?.authorization).toContain(KEY2)
      await must('POST', `credentials/${s.credentialId}/retire-old`, {})
      const rows = await q('select version, state, secret_sealed is null as empty from api_credential_versions order by version')
      expect(rows).toEqual([{ version: '1', state: 'REVOKED', empty: 't' }, { version: '2', state: 'ACTIVE', empty: 'f' }])
    })
    it('iptal anında etkilidir ve şifreli değer silinir', async () => {
      const s = await setup('onysoft')
      const svc = await service('W')
      await must('POST', `credentials/${s.credentialId}/revoke`, {})
      const r = await call(svc, { provider: 'onysoft' })
      expect(r.body.code).toBe('NO_ELIGIBLE_PROVIDER')
      expect(r.text).toContain('NOT_CONFIGURED')
      expect(seen).toHaveLength(0)
      expect((await q('select count(secret_sealed) n from api_credential_versions'))[0].n).toBe('0')
      expect((await admin('POST', `credentials/${s.credentialId}/versions`, { secret: KEY2 })).status).toBe(409)
    })
    it('veritabanı düz metni kabul etmez', async () => {
      await setup('onysoft')
      await expect(q(`update api_credential_versions set secret_sealed = 'düz'`)).rejects.toThrow(/sealed_ck/)
    })
    it('başka hesabın anahtarı hedeflenemez (IDOR)', async () => {
      const a = await setup('onysoft')
      const b = await setup('patientdesk', { key: KEY2 })
      expect((await admin('POST', 'tests/check', { kind: 'connection', accountId: a.accountId, credentialId: b.credentialId })).status).toBe(404)
      expect((await admin('POST', 'tests/synthesize', { accountId: a.accountId, credentialId: b.credentialId, model: 'ema/ema-lightning', text: 'x', consumptionAcknowledged: true, attemptId: 'deneme-0001' })).status).toBe(404)
      expect((await admin('POST', `credentials/${a.credentialId}/activate`, { versionId: b.versionId })).status).toBe(404)
      expect(seen).toHaveLength(0)
    })
  })

  describe('servis kimliği', () => {
    it('imza, zaman, gövde, yol ve tekrar denetimi', async () => {
      await setup('onysoft')
      const svc = await service('W')
      const raw = JSON.stringify({ idempotencyKey: 'sabit-anahtar-1', text: 'Selam', provider: 'onysoft' })
      const path = '/api/gateway/v1/tts/synthesize'
      const h = signedHeaders({ serviceId: svc.id, secret: svc.secret, method: 'POST', path, body: raw })
      expect((await call(svc, {}, { headers: h, sentBody: raw.replace('Selam', 'Salem') })).status).toBe(401)
      expect((await call(svc, {}, { headers: h, sentBody: raw })).status).toBe(200)
      expect((await call(svc, {}, { headers: h, sentBody: raw })).status).toBe(401) // aynı nonce
      const bad = [
        signedHeaders({ serviceId: svc.id, secret: 'yanlis', method: 'POST', path, body: raw }), signedHeaders({ serviceId: svc.id, secret: svc.secret, method: 'POST', path: '/baska', body: raw }),
        signedHeaders({ serviceId: svc.id, secret: svc.secret, method: 'POST', path, body: raw, now: Date.now() - 400_000 }), signedHeaders({ serviceId: `svc_${'0'.repeat(32)}`, secret: svc.secret, method: 'POST', path, body: raw }), {},
      ]
      for (const headers of bad) expect((await call(svc, {}, { headers, sentBody: raw })).status).toBe(401)
      expect(seen).toHaveLength(1)
    })
    it('kapsam dışı sağlayıcı / işlem; yetkisiz servis hiçbir şey çağıramaz', async () => {
      await setup('onysoft')
      const none = await service('Yetkisiz', { allowedCategories: [], allowedProviders: [], allowedModels: [], allowedOperations: [] })
      expect((await call(none, { provider: 'onysoft' })).status).toBe(403)
      const other = await service('Baska', { allowedProviders: ['murf'] })
      expect((await call(other, { provider: 'onysoft' })).text).toContain('SERVICE_SCOPE')
      expect(seen).toHaveLength(0)
    })
    it('serbest URL / başlık / alan kabul edilmez', async () => {
      await setup('onysoft')
      const svc = await service('W')
      for (const extra of [{ url: 'https://evil.test' }, { headers: {} }, { baseUrl: 'x' }, { model: 'm' }]) expect((await call(svc, extra)).status).toBe(400)
      expect(seen).toHaveLength(0)
    })
    it('rotasyon geçiş süresi, sonrasında eski imza ölür; iptal anında keser', async () => {
      await setup('onysoft')
      const svc = await service('W')
      const r = await must('POST', `services/${svc.id}/rotate`, { overlapMinutes: 10 })
      expect((await call(svc, { provider: 'onysoft', text: 'a' })).status).toBe(200)
      expect((await call({ id: svc.id, secret: r.signingSecretOnce }, { provider: 'onysoft', text: 'b' })).status).toBe(200)
      await q(`update api_connected_services set previous_valid_until = now() - interval '1 second'`)
      expect((await call(svc, { provider: 'onysoft', text: 'c' })).status).toBe(401)
      await must('POST', `services/${svc.id}/revoke`, {})
      expect((await call({ id: svc.id, secret: r.signingSecretOnce }, { provider: 'onysoft', text: 'd' })).status).toBe(401)
    })
    it('ortamlar ayrıdır; üretim dışı sunucu üretim servisini kabul etmez', async () => {
      await setup('onysoft', { env: 'test' })
      const prod = await service('P')
      expect((await call(prod, { provider: 'onysoft' })).body.code).toBe('NO_ELIGIBLE_PROVIDER')
      const t = await service('T', { environment: 'test' })
      expect((await call(t, { provider: 'onysoft' })).status).toBe(200)
      vi.stubEnv('API_CENTER_ENVIRONMENT', 'preview')
      expect((await call(prod, { provider: 'onysoft' })).status).toBe(401)
      const { openCredential } = await import('./store')
      const [c] = await q('select id from api_credentials')
      await expect(openCredential(c.id, 'production', 'ACTIVE')).rejects.toMatchObject({ code: 'NOT_CONFIGURED' })
    })
    it('servisin kendi istek sınırı', async () => {
      await setup('onysoft')
      const svc = await service('W', { dailyRequestLimit: 2 })
      const r = [await call(svc, { provider: 'onysoft', text: 'a' }), await call(svc, { provider: 'onysoft', text: 'b' }), await call(svc, { provider: 'onysoft', text: 'c' })]
      expect(r.map((x) => x.status)).toEqual([200, 200, 429])
      expect(seen).toHaveLength(2)
    })
    it('gateway hız sınırı: aynı adresten dakikada 300 istek', async () => {
      const { POST } = await import('@/app/api/gateway/v1/tts/synthesize/route')
      const hit = () => POST(new Request('https://panel.test/api/gateway/v1/tts/synthesize', { method: 'POST', headers: { 'x-forwarded-for': '203.0.113.9' }, body: '{}' }))
      let last = 0
      for (let i = 0; i < 300; i++) last = (await hit()).status
      expect(last).toBe(401)
      expect((await hit()).status).toBe(429)
    })
    it('bayraklar kapalıyken çağrı yapılmaz', async () => {
      await setup('onysoft')
      const svc = await service('W')
      for (const [f, s] of [['API_USAGE_METERING_ENABLED', 503], ['API_GATEWAY_TTS_ENABLED', 503], ['API_GATEWAY_ENABLED', 404]] as const) { vi.stubEnv(f, ''); expect((await call(svc, { provider: 'onysoft' })).status).toBe(s) }
      expect(seen).toHaveLength(0)
    })
  })

  describe('kota ve defter', () => {
    it('40 eşzamanlı istek 100 karakterlik sınırı aşamaz', async () => {
      const s = await setup('onysoft', { limits: { 'Günlük karakter': 100, 'Eşzamanlı istek': 100, 'Günlük istek': 1000 } })
      const svc = await service('W')
      const r = await Promise.all(Array.from({ length: 40 }, (_, i) => call(svc, { provider: 'onysoft', text: `metin ${String(i).padStart(4, '0')}` })))
      expect(r.filter((x) => x.status === 200)).toHaveLength(10)
      expect(r.filter((x) => x.body.code === 'QUOTA_EXHAUSTED')).toHaveLength(30)
      expect(seen).toHaveLength(10)
      expect(await counter(s.quotas.find((x) => x.metric === 'CHARACTER')!.id)).toEqual([100, 0])
      expect(await counter(s.quotas.find((x) => x.period === 'CONCURRENT')!.id)).toEqual([0, 0])
    })
    it('eşzamanlılık sınırı: aynı anda en çok 2', async () => {
      await setup('onysoft')
      const svc = await service('W')
      let live = 0, peak = 0
      upstream = async () => { peak = Math.max(peak, ++live); await new Promise((r) => setTimeout(r, 150)); live--; return okAudio() }
      const r = await Promise.all(Array.from({ length: 12 }, (_, i) => call(svc, { provider: 'onysoft', text: `x${i}` })))
      expect(peak).toBeLessThanOrEqual(2)
      expect(r.some((x) => x.status === 200)).toBe(true)
      expect(r.filter((x) => x.status !== 200).every((x) => x.status === 429)).toBe(true)
    })
    it('aynı idempotencyKey 15 kez birden: tek dış çağrı; farklı içerik 409', async () => {
      await setup('onysoft')
      const svc = await service('W')
      upstream = async () => { await new Promise((r) => setTimeout(r, 80)); return okAudio() }
      const body = { provider: 'onysoft', idempotencyKey: 'ayni-is-0001' }
      const r = await Promise.all(Array.from({ length: 15 }, () => call(svc, body)))
      expect(seen).toHaveLength(1)
      expect(r.filter((x) => x.status === 200).length).toBeGreaterThanOrEqual(1)
      const again = await call(svc, body)
      expect(again.body).toMatchObject({ status: 'SUCCEEDED', cached: true })
      expect((await call(svc, { ...body, text: 'başka' })).body.code).toBe('IDEMPOTENCY_CONFLICT')
      expect(seen).toHaveLength(1)
      expect((await q(`select sum(succeeded) n from api_usage_daily`))[0].n).toBe('1')
    })
    it('zaman aşımı belirsizdir: rezerv tutulur; uzlaştırma bir kez sayar', async () => {
      const s = await setup('onysoft')
      const svc = await service('W')
      const chars = s.quotas.find((x) => x.metric === 'CHARACTER')!.id
      upstream = () => { throw new UpstreamFailure('TIMEOUT', true) }
      const r = await call(svc, { provider: 'onysoft', idempotencyKey: 'zaman-asimi-1' })
      expect(r.body).toMatchObject({ code: 'TIMEOUT', details: { uncertain: true } })
      expect(await counter(chars)).toEqual([0, 10])
      expect((await call(svc, { provider: 'onysoft', idempotencyKey: 'zaman-asimi-1' })).body.code).toBe('ALREADY_UNCERTAIN')
      const [e] = await q(`select id from api_usage_events where status='UNCERTAIN'`)
      await must('POST', `usage/events/${e.id}/resolve`, { outcome: 'EXECUTED' })
      expect(await counter(chars)).toEqual([10, 0])
      expect((await admin('POST', `usage/events/${e.id}/resolve`, { outcome: 'EXECUTED' })).status).toBe(409)
      const { finalize } = await import('./store')
      expect(await finalize(e.id, 'SUCCEEDED', {}, {})).toMatchObject({ applied: false })
      expect(await counter(chars)).toEqual([10, 0])
      expect((await q(`select sum(requests) n from api_usage_daily`))[0].n).toBe('1')
    })
    it('gönderilemeyen istek iade edilir, 4xx yalnız isteği, 5xx tahmini sayar', async () => {
      const s = await setup('onysoft', { limits: { 'Eşzamanlı istek': 50 } })
      const svc = await service('W')
      const id = (m: string, p: string) => s.quotas.find((x) => x.metric === m && x.period === p)!.id
      upstream = () => { throw new UpstreamFailure('NETWORK', false) }
      expect((await call(svc, { provider: 'onysoft' })).status).toBe(502)
      expect([await counter(id('CHARACTER', 'DAY')), await counter(id('REQUEST', 'DAY'))]).toEqual([[0, 0], [0, 0]])
      upstream = () => status(400)
      await call(svc, { provider: 'onysoft' })
      expect([await counter(id('CHARACTER', 'DAY')), await counter(id('REQUEST', 'DAY'))]).toEqual([[0, 0], [1, 0]])
      upstream = () => status(500)
      await call(svc, { provider: 'onysoft' })
      expect([await counter(id('CHARACTER', 'DAY')), await counter(id('REQUEST', 'DAY'))]).toEqual([[10, 0], [2, 0]])
    })
    it('gerçek yeniden denemeler ayrı satırdır', async () => {
      await setup('onysoft', { account: { maxRetries: 2 } })
      await must('PUT', 'routing', { environment: 'production', operation: 'tts.synthesize', mode: 'FREE_ONLY', providerOrder: [], allowVoiceChange: false, maxAttempts: 5, enabled: true })
      const svc = await service('W')
      let n = 0
      upstream = () => (++n < 3 ? status(503) : okAudio())
      expect((await call(svc, { provider: 'onysoft' })).status).toBe(200)
      expect(await q(`select attempt, status from api_usage_events order by attempt`)).toEqual([{ attempt: '1', status: 'FAILED' }, { attempt: '2', status: 'FAILED' }, { attempt: '3', status: 'SUCCEEDED' }])
    })
    it('ortak havuz: iki model tek sayaçtan düşer', async () => {
      const s = await setup('inworld', { account: { overage: 'HARD_STOP' }, limits: { 'Tek seferlik bakiye (TTS-2 + Flash ortak)': 0.0004 } })
      await must('POST', 'voices', { providerId: 'inworld', voiceId: 'Ses1', name: 'Ses1', languages: ['tr'] })
      upstream = () => ({ status: 200, headers: {}, body: Buffer.from(JSON.stringify({ audioContent: MP3.toString('base64'), usage: { processedCharactersCount: 10 } })) })
      const svc = await service('W')
      expect((await call(svc, { provider: 'inworld', model: 'inworld-tts-2', voice: 'Ses1' })).status).toBe(200)
      expect((await call(svc, { provider: 'inworld', model: 'inworld-tts-2-flash', voice: 'Ses1' })).status).toBe(200)
      expect((await counter(s.quotas.find((x) => x.metric === 'USD')!.id))[0]).toBeCloseTo(0.00035)
      expect((await call(svc, { provider: 'inworld', model: 'inworld-tts-2-flash', voice: 'Ses1', text: 'Yeni metin' })).body.code).toBe('QUOTA_EXHAUSTED')
    })
    it('sağlayıcı sayacı yerel sayaçtan yüksekse karar ona göre verilir, yerel sayaç değişmez', async () => {
      const s = await setup('onysoft')
      const id = s.quotas.find((x) => x.metric === 'CHARACTER')!.id
      const { state } = await must('POST', `quotas/${id}/external`, { used: 99_995 })
      expect(state).toMatchObject({ used: 0, externalUsed: 99_995, effectiveUsed: 99_995 })
      expect((await call(await service('W'), { provider: 'onysoft' })).body.code).toBe('QUOTA_EXHAUSTED')
    })
    it('dönem sınırı Türkiye saatine göre değişir; kayan pencere eskileri düşürür', async () => {
      const p = async (at: string, tz: string) => (await q(`select period_key from api_center_period('DAY',$1,null,null,$2::timestamptz)`, [tz, at]))[0].period_key
      expect(await p('2026-12-20T20:59:59Z', 'Europe/Istanbul')).not.toBe(await p('2026-12-20T21:00:00Z', 'Europe/Istanbul'))
      expect(await p('2026-12-20T20:59:59Z', 'UTC')).toBe(await p('2026-12-20T21:00:00Z', 'UTC'))
      const s = await setup('onysoft')
      await must('POST', 'quotas', { providerId: 'onysoft', accountIds: [s.accountId], name: 'Kayan', scope: 'ACCOUNT', metric: 'CHARACTER', period: 'ROLLING', windowSeconds: 3600, limitAmount: 15 })
      const svc = await service('W')
      expect((await call(svc, { provider: 'onysoft' })).status).toBe(200)
      expect((await call(svc, { provider: 'onysoft', text: 'ikinci mtn' })).status).toBe(429)
      await q(`update api_quota_reservations set created_at = created_at - interval '2 hours'`)
      expect((await call(svc, { provider: 'onysoft', text: 'ikinci mtn' })).status).toBe(200)
    })
    it('bakım: süresi dolan rezerv belirsiz olur, kota iade edilmez', async () => {
      const s = await setup('onysoft')
      const { reserve } = await import('./store')
      const chars = s.quotas.find((x) => x.metric === 'CHARACTER')!.id
      expect(await reserve({ id: 'evt_x', request_id: 'r', attempt: 1, environment: 'production', service_id: 's', is_test: false, category: 'tts', operation: 'tts.synthesize', provider_id: 'onysoft' }, [{ policyId: chars, amount: 5 }], 60)).toEqual({ ok: true })
      await q(`update api_usage_events set lease_until = now() - interval '1 minute'`)
      const { runSweep } = await import('./maintenance')
      expect((await runSweep()).swept.uncertain).toBe(1)
      expect(await counter(chars)).toEqual([0, 5])
    })
  })

  describe('ücretsiz politika ve yönlendirme', () => {
    const route = (o = {}) => must('PUT', 'routing', { environment: 'production', operation: 'tts.synthesize', mode: 'FREE_ONLY', providerOrder: ['onysoft', 'patientdesk'], allowVoiceChange: false, maxAttempts: 3, enabled: true, ...o })
    it('doğrulanmamış kota ve izinsiz lisans üretimde çağrı yapmaz', async () => {
      await setup('onysoft', { confirm: false })
      await setup('elevenlabs')
      await must('POST', 'voices', { providerId: 'elevenlabs', voiceId: 'v1', name: 'v1', languages: ['tr'] })
      const svc = await service('W')
      expect((await call(svc, { provider: 'onysoft' })).text).toContain('FREE_QUOTA_UNVERIFIED')
      expect((await call(svc, { provider: 'elevenlabs' })).text).toContain('LICENSE_RESTRICTED')
      expect(seen).toHaveLength(0)
      expect((await q(`select sum(denied) n from api_usage_daily`))[0].n).toBe('2')
    })
    it('kesintide yedeğe geçer ve gerçek sağlayıcıyı kaydeder; kota bitince ücretliye geçmez', async () => {
      const a = { automaticUse: true, fallbackAllowed: true }
      await setup('onysoft', { account: a })
      await setup('patientdesk', { account: a, key: KEY2, limits: { 'Günlük istek': 1 } })
      await setup('sonex-labs', { account: { ...a, overage: 'HARD_STOP' }, confirm: true })
      await must('PATCH', `models/${(await q(`select id from api_models where provider_id='sonex-labs'`))[0].id}`, { freeStatus: 'PAID' })
      await must('POST', 'voices', { providerId: 'sonex-labs', voiceId: 'p', name: 'p', languages: ['tr'] })
      await route()
      const svc = await service('W')
      upstream = (r) => (r.url.includes('onysoft') ? status(503) : okAudio())
      const r = await call(svc, {})
      expect(r.body).toMatchObject({ provider: 'patientdesk', fallbackFrom: 'onysoft', voice: 'antalia-mini' })
      const r2 = await call(svc, { text: 'ikinci' })
      expect(r2.status).toBe(502)
      expect(seen.some((x) => x.url.includes('sonex'))).toBe(false)
      expect((await q(`select count(*) n from api_usage_events where is_free = false`))[0].n).toBe('0')
    })
    it('otomatik yönlendirme kapalıysa sağlayıcı belirtmek zorunludur', async () => {
      await setup('onysoft', { account: { automaticUse: true } })
      vi.stubEnv('API_AUTO_ROUTING_ENABLED', '')
      expect((await call(await service('W'), {})).body.code).toBe('PROVIDER_REQUIRED')
    })
    it('devre kesici art arda 3 hatada açılır, uyarı üretir', async () => {
      await setup('onysoft')
      const svc = await service('W')
      upstream = () => status(503)
      for (let i = 0; i < 3; i++) await call(svc, { provider: 'onysoft', text: `a${i}` })
      expect((await call(svc, { provider: 'onysoft' })).text).toContain('CIRCUIT_OPEN')
      expect(seen).toHaveLength(3)
      await must('POST', 'alerts/evaluate', {})
      expect((await must('GET', 'alerts')).alerts.map((a: { type: string }) => a.type)).toContain('PROVIDER_DOWN')
    })
    it('Google: Reels ile ortak sayaç dolunca çağrı yapılmaz, aşım onayı gateway\'i ücretli yapmaz', async () => {
      await setup('google-cloud-tts', { account: { commercialUse: 'ALLOWED' } })
      const svc = await service('W')
      const body = { provider: 'google-cloud-tts', model: 'standard', voice: 'tr-TR-Standard-A' }
      upstream = () => ({ status: 200, headers: {}, body: Buffer.from(JSON.stringify({ audioContent: MP3.toString('base64') })) })
      expect((await call(svc, body)).status).toBe(200)
      expect(shared.used).toBe(10)
      shared.cap = 15
      expect((await call(svc, { ...body, text: 'Başka bir metin' })).body.code).toBe('QUOTA_EXHAUSTED')
      shared.over = true
      expect((await call(svc, { ...body, text: 'Başka bir metin' })).body.code).toBe('QUOTA_EXHAUSTED')
      expect(shared.used).toBe(10)
      expect(seen).toHaveLength(1)
    })
  })

  describe('önbellek', () => {
    it('aynı metin ikinci kez dış çağrı yapmaz; başka servis göremez; kota bitse de çalışır', async () => {
      const s = await setup('onysoft', { limits: { 'Günlük karakter': 20 } })
      const a = await service('A'), b = await service('B')
      const body = { provider: 'onysoft', model: 'ema/ema-lightning', voice: 'default' }
      expect((await call(a, body)).body.cached).toBe(false)
      expect((await call(a, { ...body, text: ' Merhaba!!!  ' })).body).toMatchObject({ cached: true, audioUrl: expect.stringContaining('https://media.test/api-center/tts/production/') })
      expect((await call(b, body)).body.cached).toBe(false)
      expect(seen).toHaveLength(2)
      expect((await call(a, { ...body, text: 'yeni metin' })).body.code).toBe('QUOTA_EXHAUSTED')
      expect((await call(a, body)).body.cached).toBe(true)
      expect(await counter(s.quotas.find((x) => x.metric === 'CHARACTER')!.id)).toEqual([20, 0])
      expect((await q(`select sum(units_saved)::float8 n from api_usage_daily`))[0].n).toBe('20')
      for (const k of uploads.keys()) expect(k).not.toContain(KEY)
    })
  })

  describe('panel', () => {
    it('sınama: kota tüketimi onayı ister, 200 karakterle sınırlı, gerçek kullanımdan ayrı', async () => {
      const s = await setup('elevenlabs')
      await must('POST', 'voices', { providerId: 'elevenlabs', voiceId: 'v1', name: 'v1', languages: ['tr'] })
      const body = { accountId: s.accountId, credentialId: s.credentialId, model: 'eleven_v3', voice: 'v1', text: 'Deneme', attemptId: 'deneme-0001' }
      expect((await admin('POST', 'tests/synthesize', body)).status).toBe(400)
      expect((await admin('POST', 'tests/synthesize', { ...body, consumptionAcknowledged: true, text: 'a'.repeat(201) })).status).toBe(400)
      upstream = () => okAudio({ 'character-cost': '6' })
      expect((await must('POST', 'tests/synthesize', { ...body, consumptionAcknowledged: true })).result).toMatchObject({ units: 6, unitsState: 'PROVIDER_CONFIRMED' })
      const o = await must('GET', 'overview')
      expect(o.calls.today).toEqual({ value: null, state: 'NOT_MEASURED' })
      expect((await must('GET', 'providers/elevenlabs')).provider.adapterState).toBe('VERIFIED')
    })
    it('genel bakış: veri yokken 0 / %100 göstermez; varken gerçek sayar', async () => {
      const empty = await must('GET', 'overview')
      expect(empty.calls.successRateMonth).toEqual({ value: null, state: 'NOT_MEASURED' })
      await setup('onysoft')
      const svc = await service('W')
      await call(svc, { provider: 'onysoft', text: 'a' })
      upstream = () => status(429)
      await call(svc, { provider: 'onysoft', text: 'b' })
      const o = await must('GET', 'overview')
      expect(o.calls).toMatchObject({ today: { value: 2 }, rateLimitedMonth: { value: 1 }, successRateMonth: { value: 0.5, state: 'MEASURED' } })
      expect(o.providers).toMatchObject({ total: 1, active: 1 })
      expect((await must('GET', 'usage?group=service')).report.rows[0]).toMatchObject({ key: svc.id, succeeded: 1, failed: 1 })
    })
    it('adaptörlü sağlayıcının adresi değiştirilemez; veritabanında değişse bile anahtar oraya gitmez', async () => {
      await setup('onysoft')
      expect((await admin('PATCH', 'providers/onysoft', { baseUrl: 'https://evil.test' })).body.code).toBe('LOCKED_FIELD')
      await q(`update api_providers set base_url='https://evil.test', allowed_hosts='["evil.test"]'`)
      await call(await service('W'), { provider: 'onysoft' })
      expect(seen.map((r) => new URL(r.url).hostname)).toEqual(['api.onysoft.com'])
    })
    it('kota uyarısı aynı eşik için tekrar üretilmez; denetim kaydı her değişikliği içerir', async () => {
      await setup('onysoft', { limits: { 'Günlük karakter': 12 } })
      await call(await service('W'), { provider: 'onysoft' })
      await must('POST', 'alerts/evaluate', {})
      await must('POST', 'alerts/evaluate', {})
      expect((await must('GET', 'alerts')).alerts.filter((a: { type: string }) => a.type === 'QUOTA_THRESHOLD')).toHaveLength(1)
      const actions = (await must('GET', 'audit')).events.map((e: { action: string }) => e.action)
      expect(actions).toEqual(expect.arrayContaining(['catalog.install', 'account.create', 'credential.create', 'credential.activate', 'quota.confirm', 'provider.update', 'service.create']))
    })
    it('bakım ucu CRON_SECRET ister', async () => {
      const { GET } = await import('@/app/api/cron/api-center-sweep/route')
      vi.stubEnv('CRON_SECRET', '')
      expect((await GET(new Request('https://panel.test/x', { headers: { authorization: 'Bearer ' } }))).status).toBe(401)
      vi.stubEnv('CRON_SECRET', randomBytes(8).toString('hex'))
      expect((await GET(new Request('https://panel.test/x', { headers: { authorization: 'Bearer yanlis' } }))).status).toBe(401)
      expect((await GET(new Request('https://panel.test/x', { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } }))).status).toBe(200)
    })
  })

  it('Amazon Polly: eski bağdaştırıcısız kayıt tamamlanır; ses AWS kredisinden düşer', async () => {
    await must('POST', 'catalog/install', { ids: ['aws-polly'] })
    // Canlıdaki eski kayıt: bağdaştırıcı, üretken model, ek ses ve fiyat yok.
    await q(`update api_providers set adapter_id = null where id = 'aws-polly'`)
    await q(`delete from api_models where provider_id = 'aws-polly' and model_id = 'generative'`)
    await q(`delete from api_voices where provider_id = 'aws-polly' and voice_id = 'Burcu-generative'`)
    await q(`delete from api_pricing_versions where provider_id = 'aws-polly'`)
    const state = async () => (await must('GET', 'catalog')).templates.find((t: { id: string }) => t.id === 'aws-polly').installed
    expect(await state()).toBe(false)
    const s = await setup('aws-polly', { key: `AKIA${'A'.repeat(16)}:${'s'.repeat(40)}` })
    expect(await state()).toBe(true)
    await must('POST', 'catalog/install', { ids: ['aws-polly'] })
    expect(Number((await q(`select count(*)::int n from api_pricing_versions where provider_id = 'aws-polly'`))[0].n)).toBe(3)
    upstream = () => ({ status: 200, headers: { 'x-amzn-requestcharacters': '10' }, body: MP3 })
    seen = []
    const r = await must('POST', 'tests/synthesize', { accountId: s.accountId, credentialId: s.credentialId, model: 'generative', voice: 'Burcu-generative', text: 'Merhaba!!!', consumptionAcknowledged: true, attemptId: randomUUID() })
    expect(JSON.stringify(r)).not.toContain('AKIA')
    expect(JSON.parse(String(seen[0]!.body))).toMatchObject({ Engine: 'generative', VoiceId: 'Burcu' })
    const credit = s.quotas.find((x) => x.metric === 'USD')!
    expect((await counter(credit.id))[0]).toBeCloseTo(0.0003, 6)
  })

  it('kategori sesleri: bütün bağlı sesler, kalan kota ve gerekçe; sır dönmez; haber videosu kuralları korunur', async () => {
    const { listApiVoices, synthesizeApiVoice } = await import('@/lib/reels/apiVoices')
    const ony = await setup('onysoft', { account: { commercialUse: 'ALLOWED', overage: 'HARD_STOP' } })
    await setup('azure-speech', { account: { commercialUse: 'NOT_ALLOWED', overage: 'HARD_STOP' } })
    await setup('speechify', { account: { commercialUse: 'ALLOWED', overage: 'HARD_STOP', enabled: false } })
    await setup('elevenlabs', { account: { commercialUse: 'NOT_ALLOWED', overage: 'HARD_STOP' } }) // katalogda hazır sesi yok
    await must('POST', 'catalog/install', { ids: ['murf'] })

    const a = await listApiVoices()
    const by = (id: string) => a.providers.find((p) => p.id === id)
    expect(a.providers.map((p) => p.id).sort()).toEqual(['azure-speech', 'elevenlabs', 'onysoft', 'speechify'])
    expect(by('elevenlabs')).toMatchObject({ voices: 0 })
    expect(by('elevenlabs')!.quotas.length).toBeGreaterThan(0)
    expect(by('onysoft')?.blocked).toBeNull()
    expect(by('azure-speech')?.blocked).toBe('LICENSE_RESTRICTED')
    expect(by('speechify')?.blocked).toBe('ACCOUNT_DISABLED')
    const ema = a.voices.find((v) => v.label === 'Ema')!
    const emel = a.voices.find((v) => v.label === 'Emel')!
    expect(ema).toMatchObject({ name: 'api:onysoft|ema/ema-lightning|default', blocked: null, licence: 'ALLOWED' })
    expect(JSON.stringify(a)).not.toContain(KEY)
    expect(JSON.stringify(a)).not.toContain(ony.accountId)

    const before = by('onysoft')!.quotas[0]
    expect(before.remaining).toBe(before.limit)
    // ses çözümü burada sınanmıyor: taklit MP3 çözülemez, ama çağrı ve sayaç gerçektir
    await synthesizeApiVoice('Merhaba', ema.name).catch(() => undefined)
    expect(seen).toHaveLength(1)
    expect((await listApiVoices()).providers.find((p) => p.id === 'onysoft')!.quotas[0].remaining).toBeLessThan(before.limit)

    // izin olmayan ses videoda okumaz ve sağlayıcıya gidilmez; panelde dinlenebilir
    await expect(synthesizeApiVoice('Merhaba', emel.name)).rejects.toMatchObject({ code: 'LICENSE_RESTRICTED' })
    expect(seen).toHaveLength(1)
    await synthesizeApiVoice('Merhaba', emel.name, { sample: true }).catch(() => undefined)
    expect(seen).toHaveLength(2)

    vi.stubEnv('API_GATEWAY_TTS_ENABLED', 'false')
    expect((await listApiVoices()).voices.find((v) => v.name === ema.name)!.blocked).toBe('GATEWAY_DISABLED')
    await expect(synthesizeApiVoice('Merhaba', ema.name)).rejects.toMatchObject({ code: 'GATEWAY_DISABLED' })
    expect(seen).toHaveLength(2)
    vi.stubEnv('API_CENTER_ADMIN_ENABLED', 'false')
    expect(await listApiVoices()).toEqual({ providers: [], voices: [] })
  })
})
