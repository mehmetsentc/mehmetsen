import { randomBytes } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { classifyError, endpointFor, getTtsAdapter, signAws, sniffAudio } from './adapters/tts'
import { looksSecret, parse } from './admin/shared'
import { toCsv } from './admin/reports'
import { TTS_CATALOG } from './catalog'
import { apiCenterFlags } from './flags'
import { denialCode, rankCandidates, type RouteRequest, type RoutingConfig, type Snapshot } from './router'
import { ApiCenterError } from './types'
import { assertAllowedUrl, callUpstream, guardedLookup, isPublicAddress, type UpstreamRequest } from './upstream'
import { fingerprint, maskedHint, openSecret, sealSecret, vaultStatus } from './vault'
import { z } from 'zod'

const KEK = (id: string) => `${id}:${randomBytes(32).toString('hex')}`
const SECRET = 'unit-secret-value-0123456789-ABCD'
const ref = { kind: 'credential' as const, id: 'ver_1', version: 1, environment: 'production' }

beforeEach(() => vi.stubEnv('API_CENTER_KEK', KEK('k1')))
afterEach(() => vi.unstubAllEnvs())

describe('bayraklar', () => {
  it('hepsi varsayılan kapalı; yalnız tam "true" açar', () => {
    for (const k of Object.keys(apiCenterFlags())) vi.stubEnv(k, '')
    expect(Object.values(apiCenterFlags()).some(Boolean)).toBe(false)
    vi.stubEnv('API_PAID_ROUTING_ENABLED', '1')
    expect(apiCenterFlags().API_PAID_ROUTING_ENABLED).toBe(false)
  })
})

describe('kasa', () => {
  it('şifreler, açar; düz metin çıktıda yoktur ve her seferinde farklıdır', () => {
    const a = sealSecret(SECRET, ref).sealed
    const b = sealSecret(SECRET, ref).sealed
    expect(a).not.toBe(b)
    expect(a.startsWith('nhv1.k1.')).toBe(true)
    expect(a + Buffer.from(a.split('.')[3], 'base64url').toString('latin1')).not.toContain(SECRET)
    expect(openSecret(a, ref)).toBe(SECRET)
  })
  it('başka kayda, sürüme veya ortama taşınan şifreli metin açılmaz', () => {
    const { sealed } = sealSecret(SECRET, ref)
    for (const other of [{ ...ref, id: 'ver_2' }, { ...ref, version: 2 }, { ...ref, environment: 'test' }, { ...ref, kind: 'service' as const }]) expect(() => openSecret(sealed, other)).toThrow(ApiCenterError)
  })
  it('bozulmuş metin açılmaz ve hata sır sızdırmaz', () => {
    const parts = sealSecret(SECRET, ref).sealed.split('.')
    const raw = Buffer.from(parts[3], 'base64url')
    raw[15] ^= 1
    try { openSecret([...parts.slice(0, 3), raw.toString('base64url')].join('.'), ref); expect.unreachable() } catch (e) { expect(String((e as Error).stack)).not.toContain(SECRET) }
  })
  it('ana anahtar yoksa kapalıdır, SECRET_ENCRYPTION_KEY kullanılmaz', () => {
    vi.stubEnv('API_CENTER_KEK', '')
    vi.stubEnv('SECRET_ENCRYPTION_KEY', randomBytes(32).toString('hex'))
    expect(vaultStatus().state).toBe('NOT_CONFIGURED')
    expect(() => sealSecret(SECRET, ref)).toThrow(/API_CENTER_KEK/)
    vi.stubEnv('API_CENTER_KEK', 'k1:kisa')
    expect(vaultStatus().state).toBe('MISCONFIGURED')
  })
  it('ana anahtar rotasyonu: eski kayıt okunur, yenisi yeni anahtarla yazılır', () => {
    const old = KEK('k1')
    vi.stubEnv('API_CENTER_KEK', old)
    const { sealed } = sealSecret(SECRET, ref)
    vi.stubEnv('API_CENTER_KEK', `${KEK('k2')},${old}`)
    expect(openSecret(sealed, ref)).toBe(SECRET)
    expect(sealSecret(SECRET, ref).kekId).toBe('k2')
    vi.stubEnv('API_CENTER_KEK', KEK('k2'))
    expect(() => openSecret(sealed, ref)).toThrow(ApiCenterError)
  })
  it('ipucu en çok 4 karakter; kısa anahtarda hiç; parmak izi ana anahtara bağlı', () => {
    expect(maskedHint(SECRET)).toBe('••••ABCD')
    expect(maskedHint('short-key')).toBe('••••')
    const f = fingerprint(SECRET)
    vi.stubEnv('API_CENTER_KEK', KEK('k1'))
    expect(fingerprint(SECRET)).not.toBe(f)
  })
})

describe('SSRF koruması', () => {
  it.each(['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '::1', '::ffff:127.0.0.1', '::ffff:7f00:1', 'fd00::1', 'fe80::1', '64:ff9b::7f00:1', '2002:7f00:1::', '2001:db8::1', 'x'])('iç / özel adres: %s', (ip) => expect(isPublicAddress(ip)).toBe(false))
  it.each(['8.8.8.8', '2606:4700:4700::1111'])('genel adres: %s', (ip) => expect(isPublicAddress(ip)).toBe(true))
  it.each(['http://api.x.com/', 'https://api.x.com:8443/', 'https://u:p@api.x.com/', 'https://evil.com/', 'https://api.x.com.evil.com/', 'https://127.0.0.1/', 'https://[::1]/', 'https://2130706433/', 'file:///etc/passwd', 'https://api.x.com@evil.com/', 'değil'])('reddedilen adres: %s', (u) => expect(() => assertAllowedUrl(u, ['api.x.com', '127.0.0.1'])).toThrow('BLOCKED_HOST'))
  it('DNS iç adrese çözülürse bağlanmaz (rebinding)', async () => {
    const err = await new Promise<NodeJS.ErrnoException | null>((ok) => guardedLookup('localhost', { all: true }, ((e: NodeJS.ErrnoException | null) => ok(e)) as never))
    expect(err?.code).toBe('EBLOCKED')
  })
  it('izinli listede olsa bile localhost\'a gerçek bağlantı kurulmaz', async () => {
    await expect(callUpstream({ method: 'GET', url: 'https://localhost/' }, { allowedHosts: ['localhost'], timeoutMs: 3000 })).rejects.toMatchObject({ code: 'BLOCKED_HOST', sent: false })
  })
})

describe('katalog ve adaptörler', () => {
  const base = { config: { region: 'swedencentral', accountId: 'a'.repeat(32) } }
  const ready = TTS_CATALOG.filter((p) => p.adapterId)
  it('17 sağlayıcının adaptörü var, notlar sırsız', () => {
    expect(ready).toHaveLength(17)
    expect(looksSecret(JSON.stringify(TTS_CATALOG.map((p) => p.notes)))).toBe(false)
  })
  it.each(ready.map((p) => [p.id, p] as const))('%s: izinli adrese gider, anahtar URL\'de değildir', (_id, p) => {
    const ctx = { config: { ...base.config, region: p.id === 'aws-polly' ? 'eu-north-1' : base.config.region }, secret: p.id === 'aws-polly' ? `AKIA${'A'.repeat(16)}:${'s'.repeat(40)}` : SECRET }
    const a = getTtsAdapter(p.adapterId)!
    const e = endpointFor(p.adapterId, ctx.config)
    const m = p.models[0].modelId
    const reqs = [a.synthesize({ ...ctx, baseUrl: e.baseUrl }, { text: 'Merhaba <b>&', model: m, voice: 'ses', language: 'tr', speed: 1 }), ...[a.check, a.voices?.request, a.models?.request].flatMap((f) => (f ? [f({ ...ctx, baseUrl: e.baseUrl })] : []))]
    for (const r of reqs) {
      expect(() => assertAllowedUrl(r.url, e.hosts)).not.toThrow()
      expect(r.url).not.toContain(ctx.secret)
      expect(JSON.stringify(r)).not.toContain('s'.repeat(40))
    }
    for (const x of a.onlyModels ?? []) expect(p.models.map((y) => y.modelId)).toContain(x)
    expect(p.models.every((y) => a.onlyModels?.includes(y.modelId) ?? true)).toBe(true)
  })
  it('Polly: motor ve ses eşleşir, hız SSML ile gider, imza AWS örneğiyle aynı düzendedir', () => {
    const a = getTtsAdapter('aws-polly')!
    const c = { baseUrl: endpointFor('aws-polly', {}).baseUrl, config: {}, secret: `AKIA${'A'.repeat(16)}:${'s'.repeat(40)}` }
    const say = (voice: string, model: string, speed = 1) => JSON.parse(a.synthesize(c, { text: 'A & B', model, voice, language: 'tr', speed }).body as string)
    expect(say('Burcu-generative', 'generative')).toEqual({ Engine: 'generative', VoiceId: 'Burcu', LanguageCode: 'tr-TR', OutputFormat: 'mp3', Text: 'A & B' })
    expect(say('Burcu', 'neural', 1.1)).toMatchObject({ Engine: 'neural', TextType: 'ssml', Text: '<speak><prosody rate="110%">A &#38; B</prosody></speak>' })
    const h = a.check!(c).headers!
    expect(h.authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=AKIAA{16}\/\d{8}\/eu-central-1\/polly\/aws4_request, SignedHeaders=accept;host;x-amz-date, Signature=[0-9a-f]{64}$/)
    expect(() => a.check!({ ...c, secret: SECRET })).toThrow('INVALID_CREDENTIAL')
    const err = (status: number, t: string) => classifyError({ status, headers: { 'x-amzn-errortype': t }, body: Buffer.from('') })
    expect([err(400, 'ThrottlingException'), err(403, 'UnrecognizedClientException'), err(403, 'AccessDeniedException')]).toEqual(['RATE_LIMITED', 'INVALID_CREDENTIAL', 'FORBIDDEN'])
  })
  it('Polly bölgesi: boşsa Frankfurt, Stockholm seçilince adres ve imza oraya döner, bilinmeyen bölge reddedilir', () => {
    expect(endpointFor('aws-polly', { region: '' }).hosts).toEqual(['polly.eu-central-1.amazonaws.com'])
    const north = endpointFor('aws-polly', { region: 'eu-north-1' })
    expect(north).toEqual({ baseUrl: 'https://polly.eu-north-1.amazonaws.com', hosts: ['polly.eu-north-1.amazonaws.com'] })
    const c = { baseUrl: north.baseUrl, config: {}, secret: `AKIA${'A'.repeat(16)}:${'s'.repeat(40)}` }
    expect(getTtsAdapter('aws-polly')!.check!(c).headers!.authorization).toContain('/eu-north-1/polly/aws4_request')
    for (const region of ['us-east-1', 'evil.com/#']) expect(() => endpointFor('aws-polly', { region })).toThrow('INVALID_REQUEST')
  })
  it('Polly imzası curl --aws-sigv4 çıktısıyla birebir aynı', () => {
    const key = `AKIA${'A'.repeat(16)}:${'s'.repeat(40)}`
    const host = 'https://polly.eu-central-1.amazonaws.com'
    const sig = (r: UpstreamRequest, at: string) => signAws(r, key, new Date(at)).headers!.authorization!.split('Signature=')[1]
    expect(sig({ method: 'GET', url: `${host}/v1/voices?LanguageCode=tr-TR`, headers: { accept: 'application/json' } }, '2026-12-29T21:53:27Z')).toBe('01d2e43cfd1a5909ebadc00ea7496746b6c586843ac2e489e6e7144bb07318b7')
    expect(sig({ method: 'POST', url: `${host}/v1/speech`, headers: { 'content-type': 'application/json' }, body: '{"Engine":"neural","VoiceId":"Burcu","OutputFormat":"mp3","Text":"Şöyle"}' }, '2026-12-29T21:53:38Z')).toBe('7eb94dcdda9a99ebb1e35732300d8ca7786285de28a9025e2fd4a6cd92eb8baf')
  })
  it('Azure bölgesi adres enjeksiyonuna kapalı, SSML kaçışlı', () => {
    const ctx = { ...base, secret: SECRET }
    expect(() => endpointFor('azure-speech', { region: 'evil.com/#' })).toThrow()
    const body = getTtsAdapter('azure-speech')!.synthesize({ ...ctx, baseUrl: '' }, { text: '</voice><x>&', model: 'neural', voice: "a'b", language: 'tr', speed: 1 }).body!
    expect(body).not.toContain('</voice><x>')
    expect(body).not.toContain("a'b")
  })
  it('ses olmayan 200 yanıtı ses sayılmaz', () => {
    const r = (b: string) => ({ status: 200, headers: {}, body: Buffer.from(b) })
    expect(sniffAudio(Buffer.from('{"error":"x"}'.padEnd(100)))).toBeNull()
    expect(() => getTtsAdapter('elevenlabs')!.parse(r('<html>'.padEnd(200)))).toThrow('PROVIDER_ERROR')
    expect(() => getTtsAdapter('voice-rss')!.parse(r('ERROR: The subscription is expired or requests count limitation is exceeded!'))).toThrow('QUOTA_EXHAUSTED')
  })
  it('hata sınıfları', () => {
    const c = (status: number, b = '') => classifyError({ status, headers: {}, body: Buffer.from(b) })
    expect([c(401), c(402), c(403), c(403, 'quota exceeded'), c(403, 'commercial license needed'), c(404), c(429), c(429, 'monthly quota'), c(503), c(500), c(400, 'API key not valid')]).toEqual(['INVALID_CREDENTIAL', 'QUOTA_EXHAUSTED', 'FORBIDDEN', 'QUOTA_EXHAUSTED', 'LICENSE_RESTRICTED', 'MODEL_UNAVAILABLE', 'RATE_LIMITED', 'QUOTA_EXHAUSTED', 'TEMPORARILY_UNAVAILABLE', 'PROVIDER_ERROR', 'INVALID_CREDENTIAL'])
  })
})

describe('girdi koruması', () => {
  it('anahtara benzeyen metin serbest alana yazılamaz', () => {
    for (const s of ['sk-abc123', 'not: AIzaSyXXXX', 'Z'.repeat(44), '-----BEGIN PRIVATE KEY']) expect(looksSecret(s)).toBe(true)
    for (const s of ['Ana hesap', 'https://example.com/cok/uzun/yol/1234567890123456789012345678901234567890', 'Aylık 500 bin karakter']) expect(looksSecret(s)).toBe(false)
  })
  it('doğrulama hatası gönderilen değeri geri yazmaz', () => {
    try { parse(z.object({ secret: z.string().max(3) }), { secret: SECRET }); expect.unreachable() } catch (e) { expect(JSON.stringify((e as ApiCenterError).details)).not.toContain(SECRET) }
  })
  it('CSV formül enjeksiyonu etkisiz', () => {
    expect(toCsv([{ a: '=HYPERLINK("x")', b: -5, c: 'x,y' }])).toBe('a,b,c\r\n"\'=HYPERLINK(""x"")",-5,"x,y"')
  })
})

// ── Yönlendirici ────────────────────────────────────────────────────────────
const now = Date.now()
function snap(over: { account?: object; model?: object; policy?: object | null; price?: object | null; state?: object; provider?: object } = {}): Snapshot {
  const id = 'onysoft'
  return {
    providers: [{ id, category: 'tts', enabled: true, adapterId: id, name: id, ...over.provider }], accounts: [{ id: 'acc', providerId: id, environment: 'production', enabled: true, automaticUse: true, fallbackAllowed: true, freeOnly: true, commercialUse: 'ALLOWED', overage: 'HARD_STOP', priority: 1, circuitOpenUntil: null, ...over.account }],
    credentials: [{ id: 'crd', accountId: 'acc', environment: 'production', status: 'ACTIVE', activeVersionId: 'v', expiresAt: null }],
    models: [{ providerId: id, modelId: 'm', operation: 'tts.synthesize', status: 'ACTIVE', languages: ['tr'], billingUnit: 'CHARACTER', unitsPerChar: 1, freeStatus: 'FREE_QUOTA', commercialUse: 'INHERIT', inputLimit: 1000, ...over.model }],
    voices: [{ providerId: id, modelId: null, voiceId: 'a', enabled: true, languages: ['tr'], gender: 'FEMALE' }, { providerId: id, modelId: null, voiceId: 'b', enabled: true, languages: ['tr'], gender: 'MALE' }],
    policies: over.policy === null ? [] : [{ id: 'q', providerId: id, accountIds: [], credentialIds: [], modelIds: [], metric: 'CHARACTER', period: 'DAY', limitAmount: 100, hard: true, enabled: true, verifiedAt: new Date(now), source: 'MANUAL', validUntil: null, ...over.policy }],
    prices: over.price ? [{ id: 'p', providerId: id, modelId: null, unit: 'CHARACTER', unitPrice: 0.01, currency: 'USD', effectiveFrom: new Date(0), ...over.price }] : [],
    states: { q: { used: 0, reserved: 0, effectiveUsed: 0, externalUsed: null, ...over.state } }, adapters: { [id]: { voiceRequired: true } },
  } as unknown as Snapshot
}
const req: RouteRequest = { environment: 'production', operation: 'tts.synthesize', text: 'Merhaba', language: 'tr', allowVoiceChange: false, isTest: false, scope: null }
const cfg: RoutingConfig = { mode: 'FREE_ONLY', providerOrder: [], allowVoiceChange: false, autoRouting: true, paidRouting: false }
const why = (s: Snapshot, r: Partial<RouteRequest> = {}, c: Partial<RoutingConfig> = {}) => { const x = rankCandidates({ ...req, ...r }, s, { ...cfg, ...c }, now); return x.eligible.length ? 'OK' : x.rejected.map((y) => y.reason).join(',') }

describe('yönlendirici: belirsizlikte kapalı', () => {
  it.each<[string, Parameters<typeof snap>[0], string]>([
    ['uygun', {}, 'OK'],
    ['lisans bilinmiyor', { account: { commercialUse: 'UNKNOWN' } }, 'LICENSE_UNKNOWN'],
    ['ticari değil', { account: { commercialUse: 'NOT_ALLOWED' } }, 'LICENSE_RESTRICTED'],
    ['model lisansı hesabı ezer', { model: { commercialUse: 'NOT_ALLOWED' } }, 'LICENSE_RESTRICTED'],
    ['kota tanımsız', { policy: null }, 'FREE_QUOTA_UNDEFINED'],
    ['kota doğrulanmamış', { policy: { verifiedAt: null } }, 'FREE_QUOTA_UNVERIFIED'],
    ['yalnız hız sınırı hak sayılmaz', { policy: { period: 'MINUTE' } }, 'FREE_QUOTA_UNDEFINED'],
    ['aşım davranışı bilinmiyor', { account: { overage: 'UNKNOWN' } }, 'OVERAGE_UNKNOWN'],
    ['aşım ücretli, sınır başka birimde', { account: { overage: 'BILLED' }, policy: { metric: 'REQUEST' } }, 'HARD_CAP_REQUIRED'],
    ['fiyat durumu bilinmiyor', { model: { freeStatus: 'UNKNOWN' } }, 'PRICE_UNKNOWN'],
    ['ücretli model', { model: { freeStatus: 'PAID' }, price: {} }, 'PAID_FORBIDDEN'],
    ['birim çevrimi bilinmiyor', { model: { billingUnit: 'CREDIT', unitsPerChar: null } }, 'UNIT_UNKNOWN'],
    ['ölçülemeyen kota yok sayılmaz', { policy: { metric: 'USD' } }, 'QUOTA_UNMEASURABLE'],
    ['kota dolu', { state: { effectiveUsed: 95 } }, 'QUOTA_EXHAUSTED'],
    ['rezerveler de sayılır', { state: { reserved: 95 } }, 'QUOTA_EXHAUSTED'],
    ['otomatik kullanım kapalı', { account: { automaticUse: false } }, 'AUTOMATIC_USE_OFF'],
    ['devre açık', { account: { circuitOpenUntil: new Date(now + 1e5) } }, 'CIRCUIT_OPEN'],
    ['adaptör yok', { provider: { adapterId: null } }, 'ADAPTER_REQUIRED'],
    ['hak süresi bitmiş', { policy: { validUntil: new Date(now - 1) } }, 'QUOTA_EXPIRED'],
    ['başka ortamın hesabı', { account: { environment: 'test' } }, ''],
  ])('%s', (_n, over, want) => expect(why(snap(over))).toBe(want))

  it('ücretli: bayrak + hesap izni + mod + fiyat + harcama sınırı birlikte gerekir', () => {
    const s = (o = {}) => snap({ model: { freeStatus: 'PAID' }, price: {}, account: { freeOnly: false }, policy: { metric: 'USD', limitAmount: 1 }, ...o })
    const paid = { paidRouting: true, mode: 'COST_OPTIMIZED_WITHIN_APPROVED_BUDGET' as const }
    expect(why(s(), {}, paid)).toBe('OK')
    expect(why(s(), {}, { ...paid, paidRouting: false })).toBe('PAID_FORBIDDEN')
    expect(why(s(), {}, { ...paid, mode: 'FREE_ONLY' })).toBe('PAID_FORBIDDEN')
    expect(why(s({ account: {} }), {}, paid)).toBe('PAID_FORBIDDEN')
    expect(why(s({ price: null }), {}, paid)).toBe('PRICE_UNKNOWN')
    expect(why(s({ policy: { metric: 'CHARACTER' } }), {}, paid)).toBe('SPENDING_CAP_REQUIRED')
    expect(why(s({ policy: { metric: 'USD', limitAmount: 0.01 } }), {}, paid)).toBe('QUOTA_EXHAUSTED')
  })
  it('seçilen ses değişmez; bilinmeyen ses reddedilir', () => {
    expect(rankCandidates({ ...req, provider: 'onysoft', voice: 'b' }, snap(), cfg, now).eligible[0].voice).toBe('b')
    expect(why(snap(), { provider: 'onysoft', voice: 'yok' })).toBe('VOICE_UNKNOWN')
    expect(rankCandidates({ ...req, gender: 'MALE' }, snap(), cfg, now).eligible[0].voice).toBe('b')
  })
  it('servis kapsamı ve dil', () => {
    const scope = { allowedCategories: ['tts'], allowedProviders: ['baska'], allowedModels: ['*'], allowedOperations: ['tts.synthesize'] } as RouteRequest['scope']
    expect(why(snap(), { scope })).toBe('SERVICE_SCOPE')
    expect(why(snap(), { language: 'ar' })).toBe('LANGUAGE_UNSUPPORTED')
  })
  it('ret kodu', () => {
    expect(denialCode([{ provider: 'a', reason: 'LICENSE_UNKNOWN' }])).toBe('NO_ELIGIBLE_PROVIDER')
    expect(denialCode([{ provider: 'a', reason: 'QUOTA_EXHAUSTED' }])).toBe('QUOTA_EXHAUSTED')
  })
})
