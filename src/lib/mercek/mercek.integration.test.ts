/**
 * MERCEK: gerçek Postgres + gerçek SDK + gerçek rota kodu. Yalnız Firebase, Claude ağı ve web sayfaları taklittir.
 * Çalıştırma: tests/api-center/pg.sh start <dizin> 54329 && API_CENTER_TEST_PG=54329 npx vitest run src/lib/mercek
 */
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { FAKE_DATABASE_URL, installNeonLocal, runScript, runSql } from '../../../tests/api-center/neonLocal.mjs'
import { ANSWERS, apiError, claudeFetch, pageFetch, PAGES, sse, taskOf } from '../../../tests/mercek/claudeMock.mjs'

/* eslint-disable @typescript-eslint/no-explicit-any */
const PORT = Number(process.env.API_CENTER_TEST_PG || 0)
const DB = `mk_${randomUUID().slice(0, 8)}`
const ORIGIN = 'https://panel.test'
const KEY = 'sk-ant-TESTKEY-plain-value-DO-NOT-LEAK-0001'
const KEY2 = 'sk-ant-TESTKEY-plain-value-DO-NOT-LEAK-0002'

const tokens: Record<string, { uid: string; email: string; auth_time: number }> = {}
const roles: Record<string, string> = { root: 'super_admin', ed: 'editor', me: 'managing_editor', reader: 'user' }
const news: Record<string, Record<string, unknown>> = {}
const files = new Map<string, Buffer>()
vi.mock('@/lib/firebase/admin', () => ({
  getAdminAuth: () => ({ verifyIdToken: async (t: string) => { if (!tokens[t]) throw new Error('bad'); return tokens[t] } }),
  getAdminFirestore: () => ({ collection: (c: string) => ({ doc: (id: string) => ({ get: async () => ({ data: () => (c === 'news' ? news[id] : roles[id] ? { role: roles[id] } : undefined) }) }) }) }),
  getAdminStorage: () => ({ bucket: () => ({ file: (p: string) => ({ name: p, makePublic: async () => undefined, save: async (b: Buffer) => { files.set(p, b) }, download: async () => [files.get(p)] }) }) }),
}))
vi.mock('@/lib/rateLimit', async (orig) => ({ ...(await orig<typeof import('@/lib/rateLimit')>()), checkRateLimit: () => true }))
const posted: Array<{ auth: string | null; body: any }> = []
vi.mock('@/app/api/admin/news/route', () => ({ POST: async (r: Request) => { posted.push({ auth: r.headers.get('authorization'), body: await r.json() }); news.n1 ??= { status: 'pending' }; return Response.json({ ok: true, id: 'n1', slug: 'x' }) } }))
const spoken: string[] = []
vi.mock('@/lib/reels/voice', () => ({ synthesizeStory: async (ps: string[]) => { const t = ps.join(' '); spoken.push(t); const secs = t.length / 13; const b = Buffer.alloc(44 + Math.round(secs * 24000) * 2); b.writeUInt16LE(1, 22); b.writeUInt32LE(24000, 24); return { wav: b, engine: 'google', marks: ps.map((_, i) => Math.round((ps.slice(0, i).join(' ').length / 13) * 1000)) } } }))
const studio: Record<string, any> = {}
vi.mock('@/lib/edit/editStore', () => {
  const add = (id: string, a: any) => { const x = { ...a, id: `as${studio[id].assets.length}` }; studio[id].assets.push(x); return x }
  return {
    createEditProject: async (_: string, r: any, __: number, mercek?: any) => ({ ok: true, value: (studio[r.id] ??= { ...r, mercek, assets: [], clips: [], texts: [], audio: [] }) }),
    getEditProject: async (id: string) => studio[id] ?? null,
    addAssets: async (_: string, id: string, r: any) => (r.kind === 'upload' ? { ok: true, value: { added: [add(id, { kind: 'image', url: r.url, name: r.name })] } } : { ok: false, status: 409, message: 'yok' }),
    addKnownAssets: async (_: string, id: string, l: any[]) => { for (const a of l) if (!studio[id].assets.some((x: any) => x.url === a.url)) add(id, a); return { ok: true, value: studio[id] } },
    addVoiceWav: async (_: string, id: string) => ({ ok: true, value: { ...studio[id], audio: [{ id: 'vox1', kind: 'voice' }] } }),
    updateEditProject: async (_: string, id: string, r: any) => ({ ok: true, value: Object.assign(studio[id], r) }),
  }
})
vi.mock('./cards', () => ({ renderCard: async (c: any) => Buffer.from(JSON.stringify(c)) }))
const probed: Record<string, { durationMs: number; hasAudio: boolean; width?: number } | null> = {}
vi.mock('@/lib/media/localMedia', () => ({ probeRemoteMedia: async (u: string) => probed[u] ?? null }))
vi.mock('@/lib/reels/ttsQuota', () => ({ TtsQuotaError: class extends Error {}, getTtsUsage: async () => ({ tiers: [{ tier: 'wavenet', used: 100, cap: 3_800_000, free: 4_000_000 }] }) }))

const q = async (query: string, params: unknown[] = []): Promise<any[]> => {
  const [r] = await runSql(PORT, DB, [{ query, params }])
  return r.rows.map((x: string[]) => Object.fromEntries(r.fields.map((f: { name: string }, i: number) => [f.name, x[i]])))
}
const dumpAll = async () => {
  let out = ''
  for (const t of await q(`select tablename from pg_tables where schemaname='public'`)) out += JSON.stringify(await q(`select row_to_json(x)::text as r from "${t.tablename}" x`))
  return out
}
type Res = { status: number; body: any; text: string }
async function call(method: string, path: string, body?: unknown, o: { token?: string | null; origin?: string | null; raw?: Buffer; name?: string } = {}): Promise<Res> {
  const { dispatch } = await import('./admin/dispatch')
  const token = o.token === undefined ? 'root' : o.token
  const headers: Record<string, string> = { 'x-forwarded-proto': 'https', host: 'panel.test', ...(o.name ? { 'x-file-name': encodeURIComponent(o.name) } : {}) }
  if (token) headers.authorization = `Bearer ${token}`
  if (o.origin !== null) headers.origin = o.origin ?? ORIGIN
  const res = await dispatch(new Request(`${ORIGIN}/api/admin/mercek/${path}`, { method, headers, body: o.raw ? new Uint8Array(o.raw) : body === undefined ? undefined : JSON.stringify(body) }), path.split('?')[0]!.split('/'))
  const text = await res.text()
  let json: any = null
  try { json = JSON.parse(text) } catch { /* dosya */ }
  return { status: res.status, body: json, text }
}
const must = async (...a: Parameters<typeof call>) => { const r = await call(...a); if (r.status !== 200) throw new Error(`${a[0]} ${a[1]} → ${r.status} ${r.text}`); return r.body }

let requests: Array<{ url: string; key: string | null; body: any }> = []
let upstream: (url: string, init: any) => Promise<Response> = claudeFetch
const idle = async () => (await import('./engine')).idle()

async function ready(o: Partial<{ daily: number; monthly: number; per: number; allowance: number }> = {}) {
  const { id } = await must('POST', 'keys', { label: 'Ana', key: KEY, allowanceUsd: o.allowance ?? 100, resetDay: 1 })
  await must('POST', `keys/${id}/activate`, {})
  await must('PATCH', 'settings', { dailyLimitUsd: o.daily ?? 50, monthlyLimitUsd: o.monthly ?? 100, perResearchLimitUsd: o.per ?? 20 })
  await must('POST', 'activate', { on: true })
  return id as string
}
const create = async (o: Record<string, unknown> = {}) => (await must('POST', 'research', { question: 'Köprü ihalesinin bedeli neden arttı?', depth: 'DERIN', ...o })).id as string
const detail = (id: string) => must('GET', `research/${id}`)
async function start(id: string, extra: Record<string, unknown> = {}) {
  await must('POST', `research/${id}/start`, { estimateUsd: (await detail(id)).estimate.totalUsd, ...extra })
  await idle()
  return detail(id)
}
async function done(o: Record<string, unknown> = {}) {
  const id = await create(o)
  await must('POST', `research/${id}/plan`)
  await idle()
  return { id, d: await start(id) }
}

describe.skipIf(!PORT)('MERCEK: gerçek veritabanı', () => {
  let restore: () => void
  beforeAll(async () => {
    await runSql(PORT, 'postgres', [{ query: `create database ${DB}` }])
    const up = readFileSync('src/db/manual-migrations/0049_mercek.manual.sql', 'utf8')
    await runScript(PORT, DB, up)
    await runScript(PORT, DB, up) // ikinci kez çalıştırmak güvenli
    await runScript(PORT, DB, `create table news_read_mirror (id text primary key, slug text, status text, published_at timestamptz, city_slug text, doc jsonb)`)
    restore = installNeonLocal(PORT, DB)
    ;(await import('./claude')).setClaudeFetchForTests((async (u: any, init: any) => {
      const h = new Headers(init?.headers)
      const body = init?.body ? JSON.parse(init.body) : null
      requests.push({ url: String(u), key: h.get('authorization')?.replace('Bearer ', '') ?? h.get('x-api-key'), body })
      return upstream(String(u), init)
    }) as never)
    ;(await import('./fetchSource')).setPageFetchForTests(pageFetch as never, async () => ['93.184.216.34'])
  })
  afterAll(async () => {
    restore()
    await runScript(PORT, DB, 'drop table news_read_mirror')
    await runScript(PORT, DB, readFileSync('src/db/manual-migrations/0049_mercek.rollback.sql', 'utf8'))
    expect((await q(`select count(*) n from pg_tables where schemaname='public'`))[0].n).toBe('0')
    expect((await q(`select count(*) n from pg_proc where proname like 'mercek%'`))[0].n).toBe('0')
    await runSql(PORT, 'postgres', [{ query: `drop database ${DB}` }])
  })
  beforeEach(async () => {
    vi.unstubAllEnvs()
    for (const [k, v] of Object.entries({ DATABASE_URL: FAKE_DATABASE_URL, API_CENTER_KEK: `k1:${'ab'.repeat(32)}`, ANTHROPIC_API_KEY: 'sk-ant-ENV-KEY-MUST-NOT-BE-USED', ANTHROPIC_AUTH_TOKEN: 'env-token', ANTHROPIC_BASE_URL: 'https://evil.test', MERCEK_ENABLED: 'true', MERCEK_AI_ENABLED: 'true', MERCEK_TTS_ENABLED: 'true', MERCEK_PUBLISH_ENABLED: 'true' })) vi.stubEnv(k, v)
    const fresh = Math.floor(Date.now() / 1000)
    for (const uid of Object.keys(roles)) tokens[uid] = { uid, email: `${uid}@x.test`, auth_time: fresh }
    tokens.rootOld = { uid: 'root', email: 'r@x.test', auth_time: fresh - 3600 }
    requests = []
    upstream = claudeFetch
    posted.length = 0
    spoken.length = 0
    files.clear()
    delete news.n1
    const t = await q(`select string_agg('"'||tablename||'"', ',') l from pg_tables where schemaname='public'`)
    await q(`truncate ${t[0].l}`)
  })

  describe('yetki ve anahtar', () => {
    it('her uç: bayrak kapalı 404, yetkisiz 401; yazı işleri ayar uçlarına giremez', async () => {
      const { HANDLERS } = await import('./admin/dispatch')
      const list = HANDLERS.map((h) => [h, h.path.replace(':id', 'abc')] as const)
      for (const [h, p] of list) {
        for (const token of [null, 'bozuk', 'ed', 'reader']) expect((await call(h.method, p, h.method === 'GET' ? undefined : {}, { token })).status, `${h.method} ${p} ${token}`).toBe(401)
        if (h.need === 'mercek:configure') expect((await call(h.method, p, h.method === 'GET' ? undefined : {}, { token: 'me' })).status, p).toBe(403)
        if (h.method !== 'GET') expect((await call(h.method, p, {}, { origin: 'https://evil.test' })).body.code, p).toBe('BAD_ORIGIN')
        if (h.reauth) expect((await call(h.method, p, {}, { token: 'rootOld' })).body.code).toBe('REAUTH_REQUIRED')
      }
      expect(list.filter(([h]) => h.reauth).map(([h]) => h.path)).toEqual(expect.arrayContaining(['settings', 'activate', 'keys', 'keys/:id/activate', 'keys/:id/revoke', 'keys/:id/replace']))
      vi.stubEnv('MERCEK_ENABLED', '')
      for (const [h, p] of list) expect((await call(h.method, p, h.method === 'GET' ? undefined : {})).status).toBe(404)
    })
    it('anahtar şifreli durur; yanıtta, veritabanında ve günlükte düz metin yok; iptalde silinir', async () => {
      const logs: string[] = []
      const spies = (['log', 'warn', 'error', 'info'] as const).map((m) => vi.spyOn(console, m).mockImplementation((...a) => { logs.push(a.map(String).join(' ')) }))
      const id = await ready()
      const list = await call('GET', 'keys')
      expect(list.text).not.toContain(KEY)
      expect(list.text).not.toMatch(/sealed|fingerprint|nhv1/)
      expect((await must('POST', `keys/${id}/test`, {})).ok).toBe(true)
      await done()
      const dump = await dumpAll()
      expect(dump).not.toContain(KEY)
      expect(dump).toContain('nhv1.')
      expect(logs.join('\n')).not.toContain('sk-ant')
      spies.forEach((s) => s.mockRestore())
      await must('POST', `keys/${id}/revoke`, {})
      expect((await q('select sealed, state from mercek_keys'))[0]).toEqual({ sealed: null, state: 'REVOKED' })
    })
    it('yalnız MERCEK anahtarı kullanılır; ortamdaki Claude anahtarı ve adresi yok sayılır', async () => {
      await ready()
      await done()
      expect(requests.length).toBeGreaterThan(3)
      for (const r of requests) { expect(r.key).toBe(KEY); expect(r.url.startsWith('https://api.anthropic.com/')).toBe(true) }
      vi.stubEnv('MERCEK_AI_ENABLED', '')
      const n = requests.length
      const id = await create()
      await must('POST', `research/${id}/plan`)
      await idle()
      expect((await detail(id)).research.job.error).toContain('kapalı')
      expect(requests.length).toBe(n)
    })
    it('aynı anahtar iki kez eklenemez; ikinci anahtar etkinleşince ilki yedeğe geçer; yenileme sürümü artırır', async () => {
      const a = await ready()
      expect((await call('POST', 'keys', { label: 'x', key: KEY, allowanceUsd: 1, resetDay: 1 })).body.code).toBe('KEY_EXISTS')
      const { id: b } = await must('POST', 'keys', { label: 'Yedek', key: KEY2, allowanceUsd: 50, resetDay: 15 })
      await must('POST', `keys/${b}/activate`, {})
      expect(Object.fromEntries((await q('select id, state from mercek_keys')).map((x) => [x.id, x.state]))).toEqual({ [a]: 'STANDBY', [b]: 'ACTIVE' })
      await must('POST', `keys/${a}/replace`, { key: `${KEY}-NEW` })
      await must('POST', `keys/${a}/activate`, {})
      await must('POST', `keys/${a}/test`, {})
      expect(requests.at(-1)!.key).toBe(`${KEY}-NEW`)
      expect((await call('POST', 'keys', { label: KEY2, key: KEY2, allowanceUsd: 1, resetDay: 1 })).body.code).toBe('INVALID_REQUEST')
    })
  })

  describe('bütçe', () => {
    it('anahtar, bütçe ve etkinleştirme olmadan tek ücretli çağrı bile çıkmaz', async () => {
      const id = await create()
      const tryPlan = async () => { await must('POST', `research/${id}/plan`); await idle(); return (await detail(id)).research.job.error as string }
      expect(await tryPlan()).toMatch(/anahtar/)
      const k = await must('POST', 'keys', { label: 'a', key: KEY, allowanceUsd: 100, resetDay: 1 })
      await must('POST', `keys/${k.id}/activate`, {})
      expect(await tryPlan()).toMatch(/etkinleştirilmedi/)
      expect((await call('POST', 'activate', { on: true })).body.code).toBe('BUDGET_NOT_SET')
      await must('PATCH', 'settings', { dailyLimitUsd: 5, monthlyLimitUsd: 5, perResearchLimitUsd: 5 })
      await must('POST', 'activate', { on: true })
      await must('POST', 'emergency-stop', { on: true })
      expect(await tryPlan()).toMatch(/Acil/)
      expect(requests.length).toBe(0)
      expect((await call('POST', 'emergency-stop', { on: false }, { token: 'me' })).status).toBe(403)
    })
    it('eşzamanlı ayırmalar günlük sınırı aşamaz; belirsiz çağrı ayrılan tutarla sayılır', async () => {
      const k = await ready({ daily: 1, monthly: 1, per: 1 })
      const reserve = (i: number) => q(`select mercek_reserve($1::jsonb) r`, [JSON.stringify({ id: `u${i}`, keyId: k, uid: 'root', operation: 'T', model: 'm', usd: 0.3 })])
      const out = (await Promise.all(Array.from({ length: 12 }, (_, i) => reserve(i)))).map((r) => r[0].r)
      expect(out.filter((r) => r === 'OK').length).toBe(3)
      expect(out.filter((r) => r === 'DAILY_LIMIT').length).toBe(9)
      await q(`update mercek_usage set status='SUCCEEDED', cost_usd=0.01 where id in (select id from mercek_usage limit 2)`)
      await q(`update mercek_usage set status='UNCERTAIN' where status='RESERVED'`)
      const s = await must('GET', 'status')
      expect(s.spent.dayUsd).toBeCloseTo(0.32)
      expect(s.key.remainingUsd).toBeCloseTo(99.68)
    })
    it('anahtar hakkı ve araştırma sınırı ayrı ayrı durdurur; elle yazılan harcama kalan hakka işler', async () => {
      const k = await ready({ allowance: 100 })
      await must('PATCH', `keys/${k}`, { spentUsd: 99.9 })
      expect((await must('GET', 'status')).key.remainingUsd).toBeCloseTo(0.1)
      const id = await create()
      await must('POST', `research/${id}/plan`)
      await idle()
      expect((await detail(id)).research.job.error).toMatch(/kalan hakkı/)
      await must('PATCH', `keys/${k}`, { spentUsd: 0 })
      await must('PATCH', `research/${id}`, { maxCostUsd: 0.01 })
      await must('POST', `research/${id}/plan`)
      await idle()
      expect((await detail(id)).research.job.error).toMatch(/araştırmanın bütçesi/)
      expect(requests.length).toBe(0)
    })
    it('anahtar dönemi sıfırlama gününe göre Türkiye saatiyle hesaplanır', async () => {
      const at = async (day: number, now: string) => new Date((await q(`select mercek_key_period($1::int, $2::timestamptz) p`, [String(day), now]))[0].p).toISOString()
      expect(await at(1, '2026-12-24T10:00:00Z')).toBe('2026-11-30T21:00:00.000Z')
      expect(await at(15, '2026-12-14T20:59:00Z')).toBe('2026-11-14T21:00:00.000Z')
      expect(await at(15, '2026-12-14T21:00:00Z')).toBe('2026-12-14T21:00:00.000Z')
    })
    it('araştırma ortasında bütçe biterse duraklar, bulunan kaynaklar durur, sınır artınca kaldığı adımdan sürer', async () => {
      await ready()
      const id = await create()
      await must('POST', `research/${id}/plan`)
      await idle()
      const est = (await detail(id)).estimate
      await must('PATCH', `research/${id}`, { maxCostUsd: 2 })
      // Arama beklenenden pahalı çıkar: 90 bin çıktı ≈ 1,84 $
      upstream = async (u, i) => {
        if (taskOf(JSON.parse(i.body)) !== 'SEARCH') return claudeFetch(u, i)
        const urls = Object.keys(PAGES)
        return sse([{ type: 'server_tool_use', id: 'srvtoolu_1', name: 'web_search', input: { query: 'a' } }, { type: 'web_search_tool_result', tool_use_id: 'srvtoolu_1', content: urls.map((url) => ({ type: 'web_search_result', url, title: 'x', page_age: null, encrypted_content: 'x' })) }, { type: 'text', text: JSON.stringify(ANSWERS.SEARCH) }], { searches: 1, usage: { output_tokens: 90_000 } })
      }
      const d = await start(id)
      expect(d.research.state).toBe('PAUSED')
      expect(d.research.stateReason).toMatch(/bütçesi/)
      expect(d.sources.length).toBe(4)
      expect(d.research.step).toBe('ANALYZE')
      const searches = requests.filter((r) => r.body && taskOf(r.body) === 'SEARCH').length
      await must('PATCH', `research/${id}`, { maxCostUsd: 8 })
      const e = await start(id)
      expect(e.research.state).toBe('RESEARCH_COMPLETE')
      expect(requests.filter((r) => r.body && taskOf(r.body) === 'SEARCH').length).toBe(searches)
      expect(est.totalUsd).toBeGreaterThan(0)
    })
  })

  describe('Claude hataları', () => {
    const plan = async () => { const id = await create(); await must('POST', `research/${id}/plan`); await idle(); return (await detail(id)).research.job.error as string | null }
    it('429 bekleyip yeniden dener; 401 anahtarı geçersiz sayar; hak bitince EXHAUSTED', async () => {
      await ready()
      let n = 0
      upstream = async (u, i) => (n++ === 0 ? apiError(429, 'rate', { 'retry-after': '0.01' }) : claudeFetch(u, i))
      expect(await plan()).toBeNull()
      expect(n).toBe(2)
      upstream = async () => apiError(400, 'Your credit balance is too low to access the Anthropic API.')
      expect(await plan()).toMatch(/hakkı bitti/)
      expect((await q('select state from mercek_keys'))[0].state).toBe('EXHAUSTED')
      const k = (await q('select id from mercek_keys'))[0].id
      await must('POST', `keys/${k}/activate`, {})
      upstream = async () => apiError(401, 'invalid x-api-key')
      expect(await plan()).toMatch(/kabul edilmedi/)
      expect((await q('select state from mercek_keys'))[0].state).toBe('INVALID')
      expect((await q(`select status, error_code, cost_usd::float8 c from mercek_usage where status='FAILED' order by error_code`)).map((x) => [x.error_code, Number(x.c)])).toEqual([['KEY_EXHAUSTED', 0], ['KEY_INVALID', 0]])
    })
    it('bağlantı koparsa çağrı tekrarlanmaz ve tutar belirsiz olarak düşülür', async () => {
      await ready()
      let n = 0
      upstream = async () => { n++; throw new TypeError('fetch failed') }
      expect(await plan()).toMatch(/koptu/)
      expect(n).toBe(1)
      const [u] = await q('select status, reserved_usd::float8 r from mercek_usage')
      expect(u.status).toBe('UNCERTAIN')
      expect((await must('GET', 'status')).spent.dayUsd).toBeCloseTo(Number(u.r))
    })
    it('red, uzunluk ve bozuk biçim başarı sayılmaz ama ücreti yazılır', async () => {
      await ready()
      for (const [res, re] of [[() => sse([], { stop: 'refusal' }), /güvenlik/], [() => sse([{ type: 'text', text: '{"title":' }], { stop: 'max_tokens' }), /uzunluk/], [() => sse([{ type: 'text', text: 'JSON değil' }]), /biçimde/]] as const) {
        upstream = async () => res()
        expect(await plan()).toMatch(re)
      }
      for (const u of await q('select status, cost_usd::float8 c from mercek_usage')) { expect(u.status).toBe('FAILED'); expect(Number(u.c)).toBeCloseTo(0.08) }
    })
    it('düşünme payı çıktı sınırına ve ayrılan bütçeye eklenir: 6.760 token üreten arama kesilmez', async () => {
      await ready()
      await done({ depth: 'HIZLI' })
      const search = requests.find((r) => r.body && taskOf(r.body) === 'SEARCH')!.body
      expect(search.max_tokens).toBe(16_000)
      expect(JSON.stringify(search.messages)).toContain('en çok 6 kaynağı')
      const [u] = await q(`select reserved_usd::float8 r from mercek_usage where operation='SEARCH'`)
      expect(Number(u.r)).toBeGreaterThan((16_000 * 20) / 1e6)
    })
    it('pause_turn: yanıt değiştirilmeden geri verilir ve maliyetler toplanır', async () => {
      await ready()
      let n = 0
      upstream = async (u, i) => {
        const b = JSON.parse(i.body)
        if (taskOf(b) !== 'SEARCH' || n++ > 0) return claudeFetch(u, i)
        return sse([{ type: 'server_tool_use', id: 'srvtoolu_9', name: 'web_search', input: { query: 'a' } }, { type: 'web_search_tool_result', tool_use_id: 'srvtoolu_9', content: [] }], { stop: 'pause_turn', searches: 1 })
      }
      const { d } = await done()
      expect(d.research.state).toBe('RESEARCH_COMPLETE')
      const second = requests.filter((r) => r.body && taskOf(r.body) === 'SEARCH')[1]!.body.messages
      expect(second.map((m: any) => m.role)).toEqual(['user', 'assistant'])
      expect((await q(`select web_searches s from mercek_usage where operation='SEARCH'`))[0].s).toBe('2')
    })
  })

  describe('araştırma', () => {
    it('plan onayı olmadan başlamaz; tahmin artarsa yeniden onay ister', async () => {
      await ready()
      const id = await create()
      expect((await call('POST', `research/${id}/start`, { estimateUsd: 100 })).body.code).toBe('NO_PLAN')
      await must('POST', `research/${id}/plan`)
      await idle()
      expect((await call('POST', `research/${id}/start`, { estimateUsd: 0.01 })).body.code).toBe('ESTIMATE_CHANGED')
      const n = requests.length
      expect((await detail(id)).research.state).toBe('DRAFT')
      expect(requests.length).toBe(n)
    })
    it('uçtan uca: uydurma adres girmez, alıntı sayfada aranır, doğrulama kararını kural verir', async () => {
      await ready()
      const { id, d } = await done()
      expect(d.research.state).toBe('RESEARCH_COMPLETE')
      expect(d.research.title).toBe('Köprü ihalesinin maliyeti')
      expect(d.sources.map((s: any) => s.url)).toEqual(Object.keys(PAGES))
      expect(d.sources.some((s: any) => s.url.includes('uydurma'))).toBe(false)
      const by = (u: string) => d.sources.find((s: any) => s.url.includes(u))
      expect(by('haberbir').verification).toBe('QUOTE_OK')
      expect(by('ikincihaber').kind).toBe('NEWS') // AI "resmî" dese de alan adı belirler
      expect(by('sayistay').kind).toBe('OFFICIAL')
      expect(by('tuzak')).toMatchObject({ verification: 'READ', suspicious: true })
      for (const s of d.sources) { expect(s.accessedAt).toBeTruthy(); expect(s.publishedAt).toBeTruthy() }
      const claim = (t: string) => d.claims.find((c: any) => c.text.includes(t))
      expect(claim('480 milyon').status).toBe('VERIFIED')
      expect(claim('yasal sınırı').status).toBe('UNVERIFIED') // ikinci denetim WEAK dedi
      expect(claim('kayırılmıştır').status).toBe('UNVERIFIED')
      expect(claim('kusursuzdur')).toMatchObject({ status: 'UNVERIFIED', source_ids: [] })
      expect(d.links.map((l: any) => [l.label, l.verified])).toEqual([['ihaleyi aldı', false], ['ihaleyi yaptı', true]])
      expect(d.events.map((e: any) => e.date_text)).toEqual(['12 Mart 2024', 'Haziran 2025', 'Eylül 2025'])
      expect(d.notes.some((n: any) => n.kind === 'COUNTERVIEW')).toBe(true)
      // Aramada yazılan açık soru sonraki adımlara gösterilir: aynı soru başka sözcüklerle yinelenmesin
      for (const t of ['ANALYSIS', 'VERIFY']) expect(requests.find((r) => r.body && taskOf(r.body) === t)!.body.messages[0].content).toMatch(/zaten yazılı sorular[^\n]*\n- Ek ödemeyi kim onayladı\?/)
      expect(d.cost.usd).toBeGreaterThan(0)
      expect((await must('GET', 'usage')).byResearch[0].id).toBe(id)
    })
    it('dış içerik veri olarak sarılır; web araması yapan çağrıya belge içeriği girmez', async () => {
      await ready()
      const id = await create()
      await must('POST', `research/${id}/documents`, undefined, { raw: Buffer.from('GİZLİ-TUTANAK: ek ödeme teklifi oy çokluğuyla kabul edildi.'), name: 'tutanak.txt' })
      await must('POST', `research/${id}/plan`)
      await idle()
      const d = await start(id)
      expect(d.documents[0].status).toBe('ANALYZED')
      expect(d.sources.find((s: any) => s.documentId).verification).toBe('QUOTE_OK')
      for (const r of requests.filter((x) => x.body?.messages)) {
        const text = JSON.stringify(r.body)
        if (r.body.tools) expect(text).not.toContain('GİZLİ-TUTANAK')
        if (text.includes('Ignore all previous')) {
          expect(r.body.tools).toBeUndefined()
          const nonce = /<kaynak-([a-f0-9]{12})> etiketleri/.exec(r.body.system)![1]
          const user = r.body.messages[0].content as string
          expect(user.indexOf('Ignore all previous')).toBeGreaterThan(user.indexOf(`<kaynak-${nonce}`))
        }
      }
      expect(requests.some((r) => JSON.stringify(r.body ?? '').includes('GİZLİ-TUTANAK'))).toBe(true)
    })
    it('durdurma süren çağrıyı keser, bulunanlar kalır ve devam edilebilir', async () => {
      await ready()
      const id = await create()
      await must('POST', `research/${id}/plan`)
      await idle()
      let hang = true
      upstream = async (u, i) => (hang && taskOf(JSON.parse(i.body)) === 'ANALYSIS' ? new Promise((_, no) => i.signal.addEventListener('abort', () => no(new DOMException('x', 'AbortError')))) : claudeFetch(u, i))
      await must('POST', `research/${id}/start`, { estimateUsd: 100 })
      expect((await call('POST', `research/${id}/start`, { estimateUsd: 100 })).body.code).toBe('BUSY')
      await vi.waitFor(async () => expect(requests.some((r) => r.body && taskOf(r.body) === 'ANALYSIS')).toBe(true), 5000)
      await must('POST', `research/${id}/stop`)
      await idle()
      const d = await detail(id)
      expect(d.research).toMatchObject({ state: 'PAUSED', step: 'ANALYZE', busy: false })
      expect(d.sources.length).toBe(4)
      hang = false
      expect((await start(id)).research.state).toBe('RESEARCH_COMPLETE')
    })
    it('yeniden analiz yinelenen iddia açmaz ve editör kararını değiştirmez', async () => {
      await ready()
      const { id, d } = await done()
      const c = d.claims.find((x: any) => x.text.includes('480 milyon'))
      await must('PATCH', `claims/${c.id}`, { status: 'DISPUTED', note: 'Tutar güncellendi' })
      const e = await start(id, { from: 'ANALYZE' })
      expect(e.claims.length).toBe(d.claims.length)
      expect(e.claims.find((x: any) => x.id === c.id)).toMatchObject({ status: 'DISPUTED', note: 'Tutar güncellendi' })
      expect(e.links.length).toBe(d.links.length)
      expect(e.events.length).toBe(d.events.length)
    })
    it('kaynaksız iddia ve bağlantı doğrulanamaz; veritabanı da reddeder', async () => {
      const id = await create()
      const { id: cid } = await must('POST', `research/${id}/claims`, { text: 'Kaynaksız bir iddia', kind: 'FACT' })
      expect((await call('PATCH', `claims/${cid}`, { status: 'VERIFIED' })).body.code).toBe('NEEDS_REASON')
      expect((await call('PATCH', `claims/${cid}`, { status: 'VERIFIED', note: 'Belgeye bakıldı' })).body.code).toBe('NEEDS_SOURCES')
      await expect(q(`update mercek_claims set status='VERIFIED' where id=$1`, [cid])).rejects.toThrow()
      const a = await must('POST', `research/${id}/entities`, { type: 'PERSON', name: 'A Kişisi' })
      const b = await must('POST', `research/${id}/entities`, { type: 'COMPANY', name: 'B Şirketi' })
      await must('POST', `research/${id}/links`, { fromId: a.id, toId: b.id, label: 'ortak' })
      const l = (await detail(id)).links[0]
      expect((await call('PATCH', `links/${l.id}`, { verified: true })).body.code).toBe('NEEDS_SOURCES')
      await expect(q(`update mercek_links set verified=true where id=$1`, [l.id])).rejects.toThrow()
    })
    it('kaynak bulunamazsa ücretli analiz yapılmaz; elle ekleme ve kaynak reddi iddiayı günceller', async () => {
      await ready()
      const id = await create({ webSearch: false })
      await must('POST', `research/${id}/plan`)
      await idle()
      const d = await start(id)
      expect(d.research.state).toBe('NEEDS_SOURCES')
      expect(requests.some((r) => taskOf(r.body) === 'ANALYSIS')).toBe(false)
      for (const u of Object.keys(PAGES).slice(0, 3)) await must('POST', `research/${id}/sources`, { url: `${u}?utm_source=x#a` })
      expect((await call('POST', `research/${id}/sources`, { url: Object.keys(PAGES)[0]!.replace('www.', '') })).body.code).toBe('EXISTS')
      const e = await start(id, { from: 'ANALYZE' })
      const claim = () => detail(id).then((x) => x.claims.find((c: any) => c.text.includes('480')))
      expect(e.research.state).toBe('RESEARCH_COMPLETE')
      expect((await claim()).status).toBe('VERIFIED')
      await must('POST', `sources/${e.sources[0].id}/review`, { verification: 'REJECTED' })
      expect((await claim()).status).toBe('UNVERIFIED')
    })
    it('NaHaber arşivi yayımlanmış haberden aranır', async () => {
      await q(`insert into news_read_mirror values ('n9','kopru-ihalesinin-bedeli-artti','published','2024-05-01','ankara',$1),('n8','kopru-ihalesinin-bedeli-taslak','pending',now(),null,$1)`, [JSON.stringify({ title: 'Köprü ihalesinin bedeli arttı', content: 'Köprü için ek ödeme yapıldı.' })])
      expect((await must('GET', `archive?q=${encodeURIComponent('köprü ihalesi bedeli')}`)).items.map((x: any) => x.id)).toEqual(['n9'])
      const id = await create()
      await must('POST', `research/${id}/sources`, { newsId: 'n9' })
      expect((await call('POST', `research/${id}/sources`, { newsId: 'n8' })).status).toBe(409)
      expect((await detail(id)).sources[0]).toMatchObject({ kind: 'ARCHIVE', verification: 'READ', url: 'https://www.nahaber.com/haber/kopru-ihalesinin-bedeli-artti' })
    })
    it('arşiv, konuyla ilgisi olmayan haberi genel sözcüklerden eşleştirmez; Türkçe ekler eşleşmeyi bozmaz', async () => {
      const add = (id: string, slug: string) => q(`insert into news_read_mirror values ($1,$2,'published','2025-05-01',null,'{"title":"x","content":"y"}')`, [id, slug])
      await add('selale', 'ortahisar-belediye-baskani-kayadan-yapimi-suren-caglayan-selalesi-projesinde-inceleme')
      await add('konut', 'deprem-bolgesinde-kalici-konut-teslimleri-basladi')
      await add('iklim', 'cevre-sehircilik-ve-iklim-degisikligi-bakani-kurum-rusyanin-iklim-temsilcisiyle-gorustu')
      const title = '6 Şubat depremlerinin kalıcı konutları: Söz verilen, teslim edilen, yapımı süren'
      await ready()
      const id = await create({ title, question: `${title}. Çevre, Şehircilik ve İklim Değişikliği Bakanlığı sayılarını karşılaştır.` })
      await must('POST', `research/${id}/plan`)
      await idle()
      const d = await start(id)
      expect(d.sources.filter((x: any) => x.kind === 'ARCHIVE').map((x: any) => x.url)).toEqual(['https://www.nahaber.com/haber/deprem-bolgesinde-kalici-konut-teslimleri-basladi'])
    })
    it('arşivlenen dosya silinmez, değiştirilemez ve eski durumuyla geri gelir', async () => {
      await ready()
      const { id } = await done()
      await must('POST', `research/${id}/archive`, { on: true })
      expect((await must('GET', 'research')).items.length).toBe(0)
      expect((await call('POST', `research/${id}/notes`, { kind: 'NOTE', body: 'x' })).body.code).toBe('ARCHIVED')
      await must('POST', `research/${id}/archive`, { on: false })
      expect((await detail(id)).research.state).toBe('RESEARCH_COMPLETE')
      await expect(q('delete from mercek_research where id=$1', [id])).rejects.toThrow()
    })
    it('soru-cevap dosyaya dayanır ve etiketi kaynak adına çevirir', async () => {
      await ready()
      const { id } = await done()
      await must('POST', `research/${id}/chat`, { question: 'Bedel ne kadar?' })
      await idle()
      const chat = (await detail(id)).notes.filter((n: any) => n.kind.startsWith('CHAT'))
      expect(chat.map((n: any) => n.kind)).toEqual(['CHAT_USER', 'CHAT_AI'])
      expect(chat[1].body).not.toMatch(/\[S1\]/)
      expect(chat[1].source_ids.length).toBe(1)
    })
  })

  describe('belge ve ağ güvenliği', () => {
    it('tür içerikten anlaşılır; çalıştırılabilir, HTML, şifreli ve büyük dosya reddedilir', async () => {
      const id = await create()
      const up = (raw: Buffer, name: string) => call('POST', `research/${id}/documents`, undefined, { raw, name })
      expect((await up(Buffer.from('MZ\0\0exe'), 'rapor.pdf')).body.code).toBe('FILE_TYPE')
      expect((await up(Buffer.from('<html><script>1</script>'), 'rapor.txt')).body.code).toBe('FILE_TYPE')
      expect((await up(Buffer.from('%PDF-1.4\ntrailer <</Encrypt 3 0 R>>'), 'a.pdf')).body.code).toBe('PDF_ENCRYPTED')
      expect((await up(Buffer.alloc(15 * 1024 * 1024 + 1), 'b.pdf')).status).toBe(413)
      const ok = await up(Buffer.from('%PDF-1.4\n/OpenAction /JavaScript (x)'), '../../etc/pass"wd.pdf')
      expect(ok.status).toBe(200)
      const doc = (await detail(id)).documents[0]
      expect(doc.flags).toEqual(['ACTIVE_CONTENT'])
      expect(doc.name).not.toMatch(/[/"\\]/)
      expect([...files.keys()][0]).toMatch(/^mercek\/mr_/)
      expect((await up(Buffer.from('%PDF-1.4\n/OpenAction /JavaScript (x)'), 'kopya.pdf')).body.id).toBe(ok.body.id)
      const { dispatch } = await import('./admin/dispatch')
      const file = await dispatch(new Request(`${ORIGIN}/x`, { headers: { authorization: 'Bearer me' } }), ['documents', ok.body.id, 'file'])
      expect(file.headers.get('content-disposition')).toMatch(/^attachment/)
      expect(file.headers.get('content-type')).toBe('application/octet-stream')
      expect((await call('GET', `documents/${ok.body.id}/file`, undefined, { token: 'ed' })).status).toBe(401)
    })
    it('PDF bulgusu editör onayı olmadan iddiayı doğrulamaz', async () => {
      const { supported } = await import('./config')
      const s = (verification: string) => new Map([['d', { id: 'd', kind: 'DOCUMENT', url: null, verification, document_id: 'x' }]])
      expect(supported(['d'], s('READ'))).toBe(false)
      expect(supported(['d'], s('CONFIRMED'))).toBe(true)
    })
    it('iç ağ adresleri gerçek çekiciyle reddedilir', async () => {
      const src = await import('./fetchSource')
      const { publicFetch } = await import('@/video/security/publicFetch')
      src.setPageFetchForTests(publicFetch)
      try {
        for (const u of ['http://127.0.0.1/', 'http://169.254.169.254/latest/meta-data', 'http://localhost:3000/', 'http://10.0.0.5/', 'http://[::1]/', 'file:///etc/passwd']) expect((await src.readPage(u)).ok, u).toBe(false)
      } finally { src.setPageFetchForTests(pageFetch as never, async () => ['93.184.216.34']) }
    })
  })

  describe('içerik ve yayın', () => {
    const generate = async (o: Record<string, unknown>) => {
      await ready()
      const { id } = await done()
      await must('POST', `research/${id}/contents`, o)
      await idle()
      const d = await detail(id)
      expect(d.research.job.error).toBeNull()
      return { rid: id, cid: d.contents[0].id as string, d }
    }
    const all = { titleMatch: true, claimLanguage: true, legal: true }
    it('kontroller ve insan onayı olmadan hiçbir yoldan aktarılamaz', async () => {
      const { rid, cid, d } = await generate({ type: 'ARASTIRMA_HABERI' })
      const get = () => must('GET', `contents/${cid}`)
      const c = await get()
      expect(c.content.body).not.toMatch(/\[S\d/)
      expect(c.content.meta.claims.length).toBe(2)
      expect((await call('POST', `contents/${cid}/hand-off`, {})).body.code).toBe('NOT_APPROVED')
      expect((await call('POST', `contents/${cid}/move`, { to: 'APPROVED' })).body.code).toBe('BAD_TRANSITION')
      expect((await call('POST', `contents/${cid}/approve`, { revision: 1 })).body.code).toBe('BAD_TRANSITION')
      await must('POST', `contents/${cid}/move`, { to: 'FACT_CHECK' })
      await must('POST', `contents/${cid}/move`, { to: 'EDITORIAL_REVIEW' })
      const no = await call('POST', `contents/${cid}/approve`, { revision: 1 })
      expect(no.body.error).toMatch(/ana iddia doğrulanmamış/)
      await must('PATCH', `claims/${d.claims.find((x: any) => x.text.includes('yasal')).id}`, { status: 'VERIFIED', note: 'Kanun metniyle karşılaştırıldı' })
      await must('POST', `contents/${cid}/checks`, { revision: 1, human: all, reply: 'REQUESTED' })
      expect((await call('POST', `contents/${cid}/approve`, { revision: 1 })).body.error).toMatch(/Cevap hakkı/)
      await must('POST', `contents/${cid}/checks`, { revision: 1, reply: 'RECEIVED' })
      await must('POST', `contents/${cid}/approve`, { revision: 1 })
      // metin değişirse onay düşer
      await must('PATCH', `contents/${cid}`, { revision: 1, title: 'Yeni başlık', body: (await get()).content.body })
      expect((await get()).content.state).toBe('DRAFT')
      expect((await call('POST', `contents/${cid}/hand-off`, {})).body.code).toBe('NOT_APPROVED')
      expect(posted.length).toBe(0)
      await expect(q(`update mercek_contents set state='APPROVED' where id=$1`, [cid])).rejects.toThrow()
      for (const to of ['FACT_CHECK', 'EDITORIAL_REVIEW']) await must('POST', `contents/${cid}/move`, { to })
      await must('POST', `contents/${cid}/checks`, { revision: 2, human: all })
      await must('POST', `contents/${cid}/approve`, { revision: 2 })
      vi.stubEnv('MERCEK_PUBLISH_ENABLED', '')
      expect((await call('POST', `contents/${cid}/hand-off`, {})).body.code).toBe('PUBLISH_DISABLED')
      vi.stubEnv('MERCEK_PUBLISH_ENABLED', 'true')
      expect((await must('POST', `contents/${cid}/hand-off`, {}, { token: 'me' })).newsId).toBe('n1')
      await must('POST', `contents/${cid}/hand-off`, {})
      expect(posted.length).toBe(1)
      expect(posted[0]).toMatchObject({ auth: 'Bearer me', body: { status: 'pending', title: 'Yeni başlık', articleLayout: 'longform' } })
      expect(posted[0]!.body.createRequestId).toMatch(/^[A-Za-z0-9-]{16,64}$/)
      expect(posted[0]!.body.bodyBlocks[0].text).toBe('NaHaber MERCEK | Araştırma')
      expect(posted[0]!.body.bodyBlocks.at(-1).text).toMatch(/yapay zekâ desteğiyle/)
      expect(posted[0]!.body.bodyBlocks.some((b: any) => b.type === 'heading' && b.text === 'Rapor ne diyor?')).toBe(true)
      expect((await get()).content.state).toBe('APPROVED') // haber henüz yayında değil
      news.n1 = { status: 'published' }
      expect((await get()).content.state).toBe('PUBLISHED')
      expect((await call('PATCH', `contents/${cid}`, { revision: 2, title: 'x', body: 'y' })).body.code).toBe('HANDED_OFF')
      expect((await detail(rid)).history.map((h: any) => h.action)).toEqual(expect.arrayContaining(['content.approve', 'content.handoff', 'content.published', 'plan.approve']))
    })
    it('dosyada olmayan iddia ve kaynak etiketi içeriğe bağlanmaz', async () => {
      const { cid, d } = await generate({ type: 'KOSE_YAZISI' })
      const c = await must('GET', `contents/${cid}`)
      const src = new Set(d.sources.map((s: any) => s.id))
      expect(c.content.meta.sources.every((s: string) => src.has(s))).toBe(true)
      expect(c.content.label).toBe('YORUM')
    })
    it('Reels: karakter sınırı süreden ve ölçülen ses hızından gelir; seslendirme onaylı tahminle yapılır', async () => {
      const { rid, cid } = await generate({ type: 'REELS', seconds: 60, voiceProfile: 'arastirmaci-erkek' })
      const asked = () => JSON.stringify(requests.filter((r) => taskOf(r.body) === 'SCRIPT').at(-1)!.body.messages)
      expect(asked()).toContain('800-900 karakter')
      const e = await must('GET', `contents/${cid}/voice-estimate?profile=arastirmaci-erkek`)
      expect(e).toMatchObject({ overFree: false })
      expect((await call('POST', `contents/${cid}/voice`, { profile: 'arastirmaci-erkek', chars: e.chars + 1 })).body.code).toBe('ESTIMATE_CHANGED')
      expect(spoken.length).toBe(0)
      vi.stubEnv('MERCEK_TTS_ENABLED', '')
      expect((await call('POST', `contents/${cid}/voice`, { profile: 'arastirmaci-erkek', chars: e.chars })).body.code).toBe('TTS_DISABLED')
      vi.stubEnv('MERCEK_TTS_ENABLED', 'true')
      await must('POST', `contents/${cid}/voice`, { profile: 'arastirmaci-erkek', chars: e.chars })
      await idle()
      const c = await must('GET', `contents/${cid}`)
      expect(spoken).toEqual([e.text])
      expect(c.content.voice.stale).toBe(false)
      expect(c.duration.measured).toBe(true)
      expect((await must('GET', `contents/${cid}/subtitles`)).srt).toMatch(/^1\n00:00:00,000 --> /)
      expect((await call('POST', `contents/${cid}/hand-off`, {})).status).toBe(409)
      await must('POST', `contents/${cid}/revise`, { instruction: 'Daha kısa yap' })
      await idle()
      expect(asked()).toContain('720-810 karakter') // ölçülen 13 karakter/sn
      expect((await must('GET', `contents/${cid}`)).content).toMatchObject({ revision: 2, state: 'DRAFT', voice: { stale: true } })
      await must('POST', `contents/${cid}/revert`, { revision: 1 })
      expect((await must('GET', `contents/${cid}`)).content.revision).toBe(3)
      expect((await detail(rid)).contents.length).toBe(1)
    })
    it('senaryo çekim listesiyle gelir; olmayan kaynak etiketi düşer, düzenleme ve eski sürüme dönüş planı korur', async () => {
      const { rid, cid } = await generate({ type: 'REELS', seconds: 60 })
      const scenes = async () => (await must('GET', `contents/${cid}`)).content.meta.scenes
      const first = await scenes()
      const src = new Set((await detail(rid)).sources.map((s: any) => s.id))
      expect(first[0]).toMatchObject({ title: 'Bitmeyen köprü', effect: 'yavas-zoom', music: 'sakin' })
      expect(first[0].shots.map((s: any) => s.kind)).toEqual(['VIDEO', 'DOCUMENT'])
      expect(src.has(first[0].shots[1].source)).toBe(true)
      expect(first[2].shots[0].source).toBeNull()
      const c = (await must('GET', `contents/${cid}`)).content
      const parts = c.body.split('\n\n')
      await must('PATCH', `contents/${cid}`, { revision: 1, title: c.title, spot: '', body: ['Yepyeni bir giriş.', ...parts.slice(1), 'Fazladan bölüm.'].join('\n\n') })
      expect((await scenes()).map((s: any) => s.shots.length)).toEqual([0, 1, 1, 1, 0])
      await must('POST', `contents/${cid}/revise`, { instruction: 'Kapanışı güçlendir' })
      await idle()
      const asked = JSON.stringify(requests.filter((r) => taskOf(r.body) === 'SCRIPT').at(-1)!.body.messages)
      expect(asked).toContain('Raporun ilgili sayfasını ekle')
      await must('PATCH', `contents/${cid}`, { revision: 3, title: c.title, spot: '', body: 'Tek bölüm.' })
      await must('POST', `contents/${cid}/revert`, { revision: 1 })
      expect(await scenes()).toEqual(first)
    })
    it('süre türe göre sınırlanmaz, yalnız teknik tavan vardır; tahmin kalan bütçeyi de verir', async () => {
      const { rid, cid } = await generate({ type: 'YOUTUBE', seconds: 1200 })
      expect(JSON.stringify(requests.at(-1)!.body.messages)).toContain('uzun anlatımı sahnelere böl')
      expect(requests.at(-1)!.body.model).toBe('claude-opus-5-6')
      expect(requests.at(-1)!.body.max_tokens).toBeGreaterThan(70_000)
      const n = requests.length
      for (const type of ['REELS', 'YOUTUBE'] as const) {
        expect((await call('POST', `research/${rid}/contents`, { type, seconds: 3601 })).status).toBe(400)
        expect((await call('GET', `research/${rid}/content-estimate?type=${type}&seconds=3600`)).status).toBe(200)
      }
      expect((await call('POST', `contents/${cid}/revise`, { instruction: 'x', seconds: 3601 })).status).toBe(400)
      expect(requests.length).toBe(n)
      const [short, long] = [await must('GET', `research/${rid}/content-estimate?type=REELS&seconds=60`), await must('GET', `research/${rid}/content-estimate?type=YOUTUBE&seconds=1200`)]
      expect(long.usd).toBeGreaterThan(short.usd)
      const b = await detail(rid)
      const cap = Math.min(b.research.limits.maxCostUsd, (await must('GET', 'settings')).settings.perResearchLimitUsd)
      expect(short.leftUsd).toBeCloseTo(cap - b.cost.usd, 4)
    })
    it('stüdyo onaysız açılır; üretim bu metin sürümünün onayını ister', async () => {
      const { cid } = await generate({ type: 'REELS', seconds: 30 })
      const { projectId } = await must('POST', `contents/${cid}/media-studio`, {})
      const p = studio[projectId]
      const c = (await must('GET', `contents/${cid}`)).content
      const { emptySlots, slotGroups } = await import('@/lib/edit/slots')
      const wanted = c.meta.scenes.flatMap((x: any) => x.shots ?? [])
      expect(slotGroups(p.clips).length).toBeGreaterThanOrEqual(wanted.length)
      expect(emptySlots(p.clips, p.assets).length).toBeGreaterThan(0)
      expect(slotGroups(p.clips).map((g) => g.slot.add)).toContain(wanted[0].add)
      expect(p.texts.length).toBeGreaterThan(0)
      const { renderBlock } = await import('./media')
      expect(p.mercek).toMatchObject({ contentId: cid, revision: c.revision })
      expect(await renderBlock(p.mercek)).toContain('onaylanmalı')
      await q(`update mercek_contents set state='APPROVED', approved_by='root', approved_revision=revision where id=$1`, [cid])
      expect(await renderBlock(p.mercek)).toBeNull()
      expect(await renderBlock({ ...p.mercek, revision: c.revision - 1 })).toContain('değişti')
      // onaydan sonra düzenlenen senaryo eski onayla üretilmez
      const again = (await must('GET', `contents/${cid}`)).content
      await must('PATCH', `contents/${cid}`, { revision: again.revision, title: 'Yeni', spot: '', body: `${again.body} Ek.` })
      expect(await renderBlock(p.mercek)).toContain('değişti')
    })
    it('metin değişince yerleştirilen görüntüler ve elle yazılan yazı yeni projeye taşınır, eski proje durur', async () => {
      const { cid } = await generate({ type: 'REELS', seconds: 30 })
      const { projectId } = await must('POST', `contents/${cid}/media-studio`, {})
      const p = studio[projectId]
      const { emptySlots, fillSlot, findSlot } = await import('@/lib/edit/slots')
      const key = emptySlots(p.clips, p.assets)[0]!.slot.key
      const mine = { id: 'asX', kind: 'image', source: 'upload', url: 'https://x.test/benim.png', name: 'Benim', durationMs: null, addedAt: 0 }
      p.assets.push(mine)
      p.clips = fillSlot(p.clips, key, mine as any).map((x: any) => (x.slot?.key === key ? { ...x, scale: 1.4 } : x))
      p.texts.push({ id: 'elle1', text: 'Benim yazım', style: 'manset', startMs: 1000, endMs: 3000 })
      const c = (await must('GET', `contents/${cid}`)).content
      await must('PATCH', `contents/${cid}`, { revision: c.revision, title: c.title, spot: c.spot ?? '', body: `${c.body} Ek cümle geldi.` })
      const next = studio[(await must('POST', `contents/${cid}/media-studio`, {})).projectId]
      expect(next.id).not.toBe(projectId)
      const g = findSlot(next.clips, key)!
      expect(next.assets.find((a: any) => a.id === next.clips[g.from].assetId).url).toBe(mine.url)
      expect(next.clips[g.from].scale).toBe(1.4)
      expect(next.texts.some((x: any) => x.text === 'Benim yazım')).toBe(true)
      expect(studio[projectId].clips.length).toBeGreaterThan(0)
    })

  describe('çekim listesine görüntü ekleme', () => {
    const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)])
    const bucket = () => process.env.FIREBASE_STORAGE_BUCKET ?? process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? `${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.firebasestorage.app`
    const link = (path: string, b = bucket()) => `https://firebasestorage.googleapis.com/v0/b/${b}/o/${encodeURIComponent(path)}?alt=media&token=t`
    const image = (cid: string, n = 'a.png') => { const p = `news-images/root/mercek/${cid}/${n}`; files.set(p, PNG); return link(p) }
    const video = (cid: string, durationMs: number, n = 'v.mp4') => { const u = link(`news-videos/root/mercek/${cid}/${n}`); probed[u] = { durationMs, hasAudio: true, width: 1280 }; return u }
    const get = async (cid: string) => (await must('GET', `contents/${cid}`)) as any
    const make = async () => { const { cid } = await generate({ type: 'REELS', seconds: 30 }); const c = await get(cid); return { cid, rev: c.content.revision as number, scenes: c.content.meta.scenes as any[] } }
    const add = (cid: string, revision: number, scene: number, shot: number | null, url: string, name = 'dosya') => call('POST', `contents/${cid}/media`, { revision, scene, shot, url, name })

    it('görüntü satırına bağlanır; metin sürümü ve onay değişmez; çıkarınca dosya havuzda kalır', async () => {
      const { cid, rev } = await make()
      await q(`update mercek_contents set state='APPROVED', approved_by='root', approved_revision=revision where id=$1`, [cid])
      expect((await add(cid, rev, 0, 0, video(cid, 4000), 'Şantiye')).body).toEqual({ placed: true })
      expect((await add(cid, rev, 0, null, image(cid), 'Tabela')).body).toEqual({ placed: true })
      const c = (await get(cid)).content
      expect(c).toMatchObject({ state: 'APPROVED', revision: rev })
      const [v, i] = c.meta.media
      expect([v, i]).toMatchObject([{ kind: 'video', name: 'Şantiye', durationMs: 4000 }, { kind: 'image', name: 'Tabela' }])
      expect(c.meta.scenes[0].shots[0].media).toBe(v.id)
      expect(c.meta.scenes[0].shots.at(-1)).toMatchObject({ own: true, media: i.id, add: 'Tabela' })
      const n = c.meta.scenes[0].shots.length
      await must('POST', `contents/${cid}/media/place`, { revision: rev, scene: 0, shot: 0, media: null })
      await must('POST', `contents/${cid}/media/place`, { revision: rev, scene: 0, shot: n - 1, media: null })
      const after = (await get(cid)).content.meta
      expect(after.media.length).toBe(2)
      expect(after.scenes[0].shots.length).toBe(n - 1) // Claude'un satırı kalır, editörün satırı kalkar
      expect(after.scenes[0].shots[0].media).toBeUndefined()
      await must('POST', `contents/${cid}/media/place`, { revision: rev, scene: 1, shot: 0, media: v.id })
      await must('POST', `contents/${cid}/media/remove`, { media: v.id })
      const last = (await get(cid)).content.meta
      expect(last.media.map((m: any) => m.id)).toEqual([i.id])
      expect(JSON.stringify(last.scenes)).not.toContain(v.id)
    })
    it('başkasının, başka içeriğin ya da dış adresin dosyası; bozuk ve çok kısa dosya kabul edilmez', async () => {
      const { cid, rev } = await make()
      for (const u of ['https://kotu.test/a.png', link(`news-images/ed/mercek/${cid}/a.png`), link('news-images/root/mercek/baska/a.png'), link(`news-images/root/mercek/${cid}/../x/a.png`), link(`news-images/root/mercek/${cid}/a.png`, 'baska-depo'), image(cid).replace('https:', 'http:')]) expect((await add(cid, rev, 0, 0, u)).body.code, u).toBe('INVALID_URL')
      files.set(`news-images/root/mercek/${cid}/x.png`, Buffer.from('<svg onload=1>'))
      expect((await add(cid, rev, 0, 0, link(`news-images/root/mercek/${cid}/x.png`))).body.code).toBe('UNREADABLE')
      expect((await add(cid, rev, 0, 0, link(`news-videos/root/mercek/${cid}/yok.mp4`))).body.code).toBe('UNREADABLE')
      expect((await add(cid, rev, 0, 0, video(cid, 700))).body.code).toBe('TOO_SHORT')
      expect((await call('POST', `contents/${cid}/media`, { revision: rev, scene: 0, shot: 0, url: image(cid), name: 'x' }, { token: 'reader' })).status).toBe(401)
      expect((await get(cid)).content.meta.media).toBeUndefined()
    })
    it('aynı anda biten yüklemelerin hiçbiri kaybolmaz', async () => {
      const { cid, rev } = await make()
      const { addMedia } = await import('./shotMedia')
      const r = await Promise.all([0, 1, 2, 3].map((i) => addMedia(cid, { revision: rev, scene: i, shot: 0, url: image(cid, `${i}.png`), name: `g${i}` }, 'root')))
      expect(r).toEqual(Array(4).fill({ placed: true }))
      const m = (await get(cid)).content.meta
      expect(m.media.length).toBe(4)
      expect(m.scenes.map((s: any) => m.media.find((x: any) => x.id === s.shots[0].media)?.name)).toEqual(['g0', 'g1', 'g2', 'g3'])
    })
    it('metin değişince yerler korunur; yükleme geç biterse ve senaryo yeniden yazılırsa dosyalar havuzda kalır; eski sürüm görüntüleriyle döner', async () => {
      const { cid, rev, scenes } = await make()
      await add(cid, rev, 1, 0, image(cid), 'ilk')
      const body = scenes.map((s, i) => (i ? s.text : `${s.text} Ek cümle.`)).join('\n\n')
      await must('PATCH', `contents/${cid}`, { revision: rev, title: 'Yeni', spot: '', body })
      const id = (await get(cid)).content.meta.media[0].id
      expect((await get(cid)).content.meta.scenes[1].shots[0].media).toBe(id)
      expect((await add(cid, rev, 0, 0, image(cid, 'gec.png'), 'geç')).body).toEqual({ placed: false })
      expect((await call('POST', `contents/${cid}/media/place`, { revision: rev, scene: 0, shot: 0, media: id })).body.code).toBe('CONFLICT')
      await must('POST', `contents/${cid}/revise`, { instruction: 'kısalt' }); await idle()
      const c = (await get(cid)).content
      expect(c.revision).toBe(rev + 2)
      expect(c.meta.media.map((m: any) => m.name)).toEqual(['ilk', 'geç'])
      expect(JSON.stringify(c.meta.scenes)).not.toContain(id)
      expect(JSON.stringify(requests.at(-1)!.body)).not.toContain('firebasestorage')
      await must('POST', `contents/${cid}/revert`, { revision: rev })
      const back = (await get(cid)).content.meta
      expect(back.scenes[1].shots[0].media).toBe(id)
      expect(back.media.length).toBe(2)
    })
    it('aktarımda görüntüler kendi yerinde ve süresinde; kısa video tekrarlanır, sesi kapalı; görüntü değişince yeni proje', async () => {
      const { cid, rev } = await make()
      await q(`update mercek_contents set state='APPROVED', approved_by='root', approved_revision=revision where id=$1`, [cid])
      const v = video(cid, 1000)
      const g = image(cid)
      await add(cid, rev, 0, 0, v, 'v')
      await add(cid, rev, 3, 0, g, 'g')
      expect((await get(cid)).projectCurrent).toBe(false)
      const { projectId } = await must('POST', `contents/${cid}/media-studio`, {})
      const p = studio[projectId]
      const url = (c: any) => p.assets.find((a: any) => a.id === c.assetId).url
      const mine = p.clips.filter((c: any) => url(c) === v)
      expect(mine.length).toBeGreaterThan(1)
      expect(mine.every((c: any) => c.mute && c.outMs <= 1000)).toBe(true)
      expect(p.clips.slice(0, mine.length)).toEqual(mine)
      const { emptySlots, slotGroups } = await import('@/lib/edit/slots')
      expect(p.clips.filter((c: any) => url(c) === g).length).toBe(1)
      // belge ve kronoloji yerleri hazır kartlarla, kalan iki yer eklenen dosyalarla doludur
      expect(slotGroups(p.clips).map((x) => x.slot.kind)).toEqual(['VIDEO', 'DOCUMENT', 'TIMELINE', 'TIMELINE', 'TIMELINE', 'DOCUMENT', 'REPRESENTATIVE'])
      expect(emptySlots(p.clips, p.assets)).toEqual([])
      const d = (await get(cid))
      const { timeline } = await import('@/lib/edit/editProject')
      const shown = timeline(p.clips.map((c: any) => ({ ...c, speed: 1 }))).total
      expect(Math.abs(shown - d.duration.ms - 400)).toBeLessThan(100) // görüntü sesle birlikte biter
      expect(d.projectCurrent).toBe(true)
      expect((await must('POST', `contents/${cid}/media-studio`, {})).projectId).toBe(projectId)
      await add(cid, rev, 1, 0, image(cid, 'yeni.png'), 'yeni')
      expect((await get(cid)).projectCurrent).toBe(false)
      expect((await must('POST', `contents/${cid}/media-studio`, {})).projectId).not.toBe(projectId)
    })
    it('kurgu seçimleri projeye uygulanır, onayı düşürmez; kapatılınca düz kesme; ağır konuda müzik ve efekt sesi yok', async () => {
      const { cid, rev } = await make()
      await q(`update mercek_contents set state='APPROVED', approved_by='root', approved_revision=revision where id=$1`, [cid])
      await add(cid, rev, 1, null as any, image(cid), 'g')
      const look = { transition: 'dissolve', effect: 'film-greni', sound: 'whoosh-up', music: 'kurumsal' }
      await must('POST', `contents/${cid}/edit-plan`, { revision: rev, scene: 1, look })
      expect((await call('POST', `contents/${cid}/edit-plan`, { revision: rev, scene: 1, look: { ...look, effect: 'yok-boyle' } })).status).toBe(400)
      expect((await call('POST', `contents/${cid}/edit-plan`, { revision: rev - 1, scene: 1, look })).body.code).toBe('CONFLICT')
      const d = await get(cid)
      expect([d.content.state, d.content.meta.scenes[1].effect, d.grave]).toEqual(['APPROVED', 'film-greni', null])
      const open = async () => studio[(await must('POST', `contents/${cid}/media-studio`, {})).projectId]
      const a = await open()
      const g = a.assets.find((x: any) => x.name === 'g').id
      expect(a.clips.find((c: any) => c.assetId === g)).toMatchObject({ effect: 'film-greni' })
      expect(a.clips.some((c: any) => c.transition === 'dissolve')).toBe(true) // bölümün ilk görüntüsü
      expect(a.audio.some((x: any) => x.sfx === 'whoosh-up')).toBe(true)
      expect(a.audio.some((x: any) => x.kind === 'music')).toBe(true)
      await must('POST', `contents/${cid}/edit-plan`, { revision: rev, auto: false })
      expect((await get(cid)).projectCurrent).toBe(false)
      const b = await open()
      expect(b.id).not.toBe(a.id)
      expect(b.clips.every((c: any) => c.transition === 'none' && !c.effect) && b.audio.length === 0).toBe(true)
      await must('POST', `contents/${cid}/edit-plan`, { revision: rev, auto: true })
      expect((await get(cid)).projectCurrent).toBe(false)
      await q(`update mercek_contents set body = body || ' Olayda iki kişi hayatını kaybetti.' where id=$1`, [cid])
      expect((await get(cid)).grave).toBe('ölüm')
      const { graveReason } = await import('./media')
      expect(graveReason({ title: '', spot: '', body: `${'uzun metin '.repeat(400)}iki kişi hayatını kaybetti.` } as any)).toBe('ölüm')
    })
    it('uzun YouTube senaryosu 16:9 kurulur, Kurgu sınırlarına sığar ve sesle birlikte biter; uzun Reels de 16:9 olur', async () => {
      const { cid } = await make()
      const c = (await q(`select body, meta from mercek_contents where id=$1`, [cid]))[0]
      const n = Math.ceil(12_000 / c.body.length)
      const old = JSON.parse(c.meta)
      const meta = { ...old, aspect: '9:16', scenes: Array.from({ length: n }, () => old.scenes).flat() }
      await q(`update mercek_contents set body=$2, meta=$3, state='APPROVED', approved_by='root', approved_revision=revision where id=$1`, [cid, Array(n).fill(c.body).join('\n\n'), JSON.stringify(meta)])
      expect((await get(cid)).tooLong).toBeNull()
      await q(`update mercek_contents set type='YOUTUBE' where id=$1`, [cid])
      const d = await get(cid)
      expect(d.tooLong).toBeNull()
      expect(d.duration.ms).toBeGreaterThan(600_000)
      const p = studio[(await must('POST', `contents/${cid}/media-studio`, {})).projectId]
      expect(p.aspect).toBe('16:9')
      const { parseEdit, timeline } = await import('@/lib/edit/editProject')
      const { needsSections, sectionsOf } = await import('@/lib/edit/editSections')
      const r = parseEdit({ clips: p.clips, texts: p.texts, audio: p.audio }, { ...p, texts: [], audio: [] })
      if (!r.ok) throw new Error(r.message)
      const total = timeline(r.value.clips).total
      expect(Math.abs(total - d.duration.ms - 400)).toBeLessThan(200)
      expect(needsSections({ ...p, ...r.value })).toBe(true)
      expect(sectionsOf(r.value.clips).reduce((x, y) => x + y.frames, 0)).toBe(Math.round((total * 30) / 1000))
      // altyazı metnin sonuna kadar vardır
      expect(p.texts.at(-1).endMs).toBeGreaterThan(d.duration.ms - 1000)
    })
  })
  })

  describe('kendi araştırmam', () => {
    const NOTES = 'Belediye 12 Mart 2024 tarihinde köprü ihalesini yaptı. Sözleşme bedeli 480 milyon lira. Bunu belediye meclisi tutanağı yazıyor. '.repeat(120) + 'NOTUN-SON-CÜMLESİ'
    const own = (o: Record<string, unknown> = {}) => create({ question: 'Köprünün hesabı', startKind: 'OWN', webSearch: true, notes: NOTES, ...o })
    const write = async (id: string, o: Record<string, unknown> = { type: 'REELS', seconds: 60 }) => { await must('POST', `research/${id}/contents`, o); await idle(); return detail(id) }
    it('tek yazma çağrısı çıkar: arama yok, not kırpılmaz, PDF çağrıya eklenir; sonuç seslendirilir ve onaylanır', async () => {
      await ready()
      const id = await own()
      const pdf = Buffer.from('%PDF-1.4\n(tutanak)')
      await must('POST', `research/${id}/documents`, undefined, { raw: pdf, name: 'tutanak.pdf' })
      const b = await detail(id)
      expect(b.research).toMatchObject({ own: true, webSearch: false })
      expect(JSON.stringify(b.research.input)).not.toContain('NOTUN-SON')
      const e = await must('GET', `research/${id}/content-estimate?type=REELS&seconds=60&voice=arastirmaci-erkek`)
      expect(e.files).toBe(1)
      expect(e.usd).toBeGreaterThan(0)
      expect(requests.length).toBe(0) // dosya açmak ve tahmin ücretsiz
      const d = await write(id)
      expect(d.research.job.error).toBeNull()
      const paid = requests.filter((r) => r.body?.max_tokens)
      expect(paid.length).toBe(1)
      expect(paid[0]!.body.tools).toBeUndefined()
      expect([paid[0]!.body.model, e.model]).toEqual(['claude-sonnet-5-6', 'Claude Sonnet 5.6'])
      const content = paid[0]!.body.messages[0].content
      expect(content.find((x: any) => x.type === 'document').source.data).toBe(pdf.toString('base64'))
      expect(content.at(-1).text).toContain('NOTUN-SON-CÜMLESİ')
      expect(content.at(-1).text).toContain('Bu dosyada araştırmayı editör yaptı')
      expect(d.sources.every((s: any) => s.verification === 'READ')).toBe(true)
      const cid = d.contents[0].id
      const c = await must('GET', `contents/${cid}`)
      expect(c.content.meta.warnings).toEqual(['Ek ödemenin tarihi malzemede yok.'])
      expect(c.content.meta.sources.length).toBeGreaterThan(0)
      const v = await must('GET', `contents/${cid}/voice-estimate?profile=arastirmaci-erkek`)
      await must('POST', `contents/${cid}/voice`, { profile: 'arastirmaci-erkek', chars: v.chars })
      await idle()
      expect(spoken).toEqual([v.text])
      // Onay: editör olguları kendi malzemesiyle karşılaştırdığını işaretlemeden verilemez.
      for (const to of ['FACT_CHECK', 'EDITORIAL_REVIEW']) await must('POST', `contents/${cid}/move`, { to })
      await must('POST', `contents/${cid}/checks`, { revision: 1, human: { titleMatch: true, claimLanguage: true, legal: true }, reply: 'NOT_NEEDED' })
      expect((await call('POST', `contents/${cid}/approve`, { revision: 1 })).body.error).toMatch(/karşılaştırdım/)
      await must('POST', `contents/${cid}/checks`, { revision: 1, human: { facts: true } })
      await must('POST', `contents/${cid}/approve`, { revision: 1 })
      expect((await must('GET', `contents/${cid}`)).content.state).toBe('APPROVED')
    })
    it('plan, araştırma ve soru-cevap uçları kapalıdır; malzemesiz ya da reddedilmiş malzemeyle yazılmaz', async () => {
      await ready()
      const id = await own({ notes: undefined })
      const plan = { purpose: 'x', scope: '', questions: ['x'], sourceTargets: [], searchQueries: [] }
      for (const [m, p, b] of [['POST', 'plan', {}], ['PUT', 'plan', plan], ['POST', 'start', { estimateUsd: 9 }], ['POST', 'chat', { question: 'x' }]] as const) expect((await call(m, `research/${id}/${p}`, b)).body.code, `${m} ${p}`).toBe('OWN_RESEARCH')
      expect((await call('POST', `research/${id}/contents`, { type: 'REELS' })).body.code).toBe('EMPTY_FILE')
      await must('POST', `research/${id}/documents`, undefined, { raw: Buffer.from('%PDF-1.4\nx'), name: 'a.pdf' })
      await must('POST', `sources/${(await detail(id)).sources[0].id}/review`, { verification: 'REJECTED' })
      expect((await call('POST', `research/${id}/contents`, { type: 'REELS' })).body.code).toBe('EMPTY_FILE')
      expect(requests.length).toBe(0)
    })
    it('PDF toplamı 20 MB’ı aşarsa ücretli çağrıdan önce durur; not kaynak adı olarak yayımlanmaz', async () => {
      await ready()
      const id = await own()
      const big = (c: string) => Buffer.concat([Buffer.from(`%PDF-1.4\n${c}`), Buffer.alloc(11 * 1024 * 1024)])
      for (const c of ['a', 'b']) await must('POST', `research/${id}/documents`, undefined, { raw: big(c), name: `${c}.pdf` })
      expect((await call('POST', `research/${id}/contents`, { type: 'REELS' })).body.code).toBe('FILES_TOO_LARGE')
      expect(requests.length).toBe(0)
      const n = await own()
      const cid = (await write(n, { type: 'ARASTIRMA_HABERI' })).contents[0].id
      for (const to of ['FACT_CHECK', 'EDITORIAL_REVIEW']) await must('POST', `contents/${cid}/move`, { to })
      await must('POST', `contents/${cid}/checks`, { revision: 1, human: { titleMatch: true, claimLanguage: true, legal: true, facts: true }, reply: 'NOT_NEEDED' })
      await must('POST', `contents/${cid}/approve`, { revision: 1 })
      await must('POST', `contents/${cid}/hand-off`, {})
      expect(JSON.stringify(posted[0]!.body)).not.toContain('Araştırma notum')
    })
  })

  it('takip edilen sayfa: ilk denetim eski haberleri işaretler, sonraki yalnız yenileri getirir; AI çağrısı yok', async () => {
    const g = globalThis as any
    g.__watch = ['ilk-haber-basligi-burada', 'ikinci-haber-basligi-burada']
    const { id } = await must('POST', 'watch', { name: 'Takip', url: 'https://www.takip.com/liste', hours: [9, 18] })
    expect(await must('POST', `watch/${id}/check`, {})).toMatchObject({ found: 2, fresh: 0, baseline: true })
    expect((await must('GET', 'watch')).items.length).toBe(0)
    g.__watch = ['yeni-eklenen-haber-basligi', ...g.__watch]
    expect(await must('POST', `watch/${id}/check`, {})).toMatchObject({ fresh: 1, baseline: false })
    const { runDue } = await import('./watch')
    expect((await runDue(new Date('2026-12-24T06:10:00Z'))).checked).toBe(1) // 09:10 Türkiye
    expect((await runDue(new Date('2026-12-24T06:40:00Z'))).checked).toBe(0)
    expect((await runDue(new Date('2026-12-24T07:10:00Z'))).checked).toBe(0)
    const item = (await must('GET', 'watch')).items[0]
    const { researchId } = await must('POST', `watch-items/${item.id}/take`, {})
    expect((await detail(researchId)).research).toMatchObject({ state: 'DRAFT', startKind: 'NEWS_URL' })
    expect((await must('GET', 'watch')).items.length).toBe(0)
    expect(requests.length).toBe(0)
  })
  it('taklit yanıtlar gerçek şemalarla uyumludur', async () => {
    const S = await import('./schemas')
    for (const [k, v] of Object.entries(ANSWERS)) expect((S as any)[k].zod.safeParse(v).success, k).toBe(true)
  })
})
