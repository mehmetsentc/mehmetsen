/**
 * Faz 04A — Meta compliance callbacks: signature, replay, idempotency,
 * ownership mapping and cross-platform isolation. Isolated fixtures only.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeFirestore } from '../accounts/testing/fakeFirestore'

const h = vi.hoisted(() => ({ db: null as unknown, rulesOff: [] as string[], cancelled: [] as string[], audits: [] as Array<{ action: string; meta?: unknown }> }))
vi.mock('@/lib/firebase/admin', () => ({ getAdminFirestore: () => h.db }))
vi.mock('../accounts/audit', () => ({ writeSocialAudit: async (e: { action: string; meta?: unknown }) => void h.audits.push(e) }))
vi.mock('../automation/ruleStore', () => ({
  listRules: async () => [
    { id: 'r1', accountId: 'instagram_17841400000000001', enabled: true },
    { id: 'r2', accountId: 'instagram_17841400000000999', enabled: true },
  ],
  setRuleEnabled: async (id: string) => void h.rulesOff.push(id),
}))
vi.mock('../automation/jobs', () => ({ cancelQueuedForAccount: async (id: string) => (h.cancelled.push(id), 2) }))
vi.mock('@/lib/seo', () => ({ getSiteUrl: () => 'https://www.nahaber.com' }))

import { buildSignedRequest, verifySignedRequest } from './signedRequest'
import { CONFIRMATION_CODE_RE, confirmationCodeFrom } from './model'
import { handleVerifiedCallback, lookupByConfirmationCode } from './store'
import { POST } from '@/app/api/social/compliance/[provider]/[event]/route'

const FB = 'fb-secret-test-0123456789'
const IG = 'ig-secret-test-0123456789'
const TH = 'th-secret-test-0123456789'
const now = Date.UTC(2026, 11, 14, 12)
const nowS = Math.floor(now / 1000)

function fs() {
  return h.db as FakeFirestore
}
function seed(id: string, data: Record<string, unknown>) {
  fs().store.set(`socialAccounts/${id}`, { id, status: 'active', displayName: 'X', username: 'x', ...data })
  fs().store.set(`socialAccountSecrets/${id}`, { kind: 'encrypted', accessTokenEncrypted: 'cipher' })
}

beforeEach(() => {
  h.db = new FakeFirestore()
  h.rulesOff = []
  h.cancelled = []
  h.audits = []
  // IG Login account, authorizer recorded at connect
  seed('instagram_17841400000000001', { platform: 'instagram', connectionMethod: 'instagram_login', externalId: '17841400000000001', authorizedPlatformUserId: '26000000000000001' })
  // unrelated IG Login account of another customer
  seed('instagram_17841400000000999', { platform: 'instagram', connectionMethod: 'instagram_login', externalId: '17841400000000999', authorizedPlatformUserId: '26000000000000999' })
  // legacy (Onyeditivi) IG account with the SAME external id pattern
  seed('instagram_17841400000000777', { platform: 'instagram', connectionMethod: 'legacy', externalId: '17841400000000777' })
  // Threads account; its id coincidentally equals the IG authorizer id
  seed('threads_26000000000000001', { platform: 'threads', connectionMethod: 'threads_oauth', externalId: '26000000000000001' })
  // Facebook Page connected before authorizer ids were recorded
  seed('facebook_100000000000001', { platform: 'facebook', connectionMethod: 'facebook_login', externalId: '100000000000001' })
  vi.stubEnv('SOCIAL_FB_APP_SECRET', FB)
  vi.stubEnv('SOCIAL_IG_APP_SECRET', IG)
  vi.stubEnv('SOCIAL_THREADS_APP_SECRET', TH)
})

describe('verifySignedRequest', () => {
  const p = { algorithm: 'HMAC-SHA256', issued_at: nowS, user_id: '26000000000000001' }
  it('accepts a correctly signed request', () => {
    const r = verifySignedRequest(buildSignedRequest(p, IG), IG, now)
    expect(r).toEqual({ ok: true, payload: { userId: '26000000000000001', algorithm: 'HMAC-SHA256', issuedAt: nowS } })
  })
  it('rejects another product’s secret (no cross-platform acceptance)', () => {
    expect(verifySignedRequest(buildSignedRequest(p, FB), IG, now)).toEqual({ ok: false, error: 'bad_signature' })
    expect(verifySignedRequest(buildSignedRequest(p, IG), TH, now)).toEqual({ ok: false, error: 'bad_signature' })
  })
  it('rejects a tampered payload', () => {
    const [sig] = buildSignedRequest(p, IG).split('.')
    const other = buildSignedRequest({ ...p, user_id: '1' }, IG).split('.')[1]
    expect(verifySignedRequest(`${sig}.${other}`, IG, now)).toEqual({ ok: false, error: 'bad_signature' })
  })
  it('rejects other algorithms, malformed input, missing secret', () => {
    expect(verifySignedRequest(buildSignedRequest({ ...p, algorithm: 'HMAC-SHA1' }, IG), IG, now)).toEqual({ ok: false, error: 'bad_algorithm' })
    expect(verifySignedRequest('abc', IG, now)).toEqual({ ok: false, error: 'malformed' })
    expect(verifySignedRequest('a.b.c', IG, now)).toEqual({ ok: false, error: 'malformed' })
    expect(verifySignedRequest('', IG, now)).toEqual({ ok: false, error: 'missing' })
    expect(verifySignedRequest(buildSignedRequest(p, IG), '', now)).toEqual({ ok: false, error: 'not_configured' })
    expect(verifySignedRequest(buildSignedRequest({ algorithm: 'HMAC-SHA256' }, IG), IG, now)).toEqual({ ok: false, error: 'no_user' })
  })
  it('replay window: stale and future issued_at refused', () => {
    expect(verifySignedRequest(buildSignedRequest({ ...p, issued_at: nowS - 2 * 86400 }, IG), IG, now)).toEqual({ ok: false, error: 'stale' })
    expect(verifySignedRequest(buildSignedRequest({ ...p, issued_at: nowS + 3600 }, IG), IG, now)).toEqual({ ok: false, error: 'future' })
  })
  it('keeps numeric ids above 2^53 exact', () => {
    const raw = `{"algorithm":"HMAC-SHA256","issued_at":${nowS},"user_id":17841405793187218}`
    const r = verifySignedRequest(buildSignedRequest(raw, IG), IG, now)
    expect(r.ok && r.payload.userId).toBe('17841405793187218')
  })
})

describe('confirmation code', () => {
  it('has the documented format and comes only from randomness', () => {
    const a = confirmationCodeFrom(new Uint8Array(20).fill(7))
    expect(a).toMatch(CONFIRMATION_CODE_RE)
    expect(confirmationCodeFrom(crypto.getRandomValues(new Uint8Array(20)))).toMatch(CONFIRMATION_CODE_RE)
  })
})

describe('handleVerifiedCallback — ownership mapping', () => {
  it('Instagram deauthorize revokes exactly the authorizing account', async () => {
    const r = await handleVerifiedCallback('instagram', 'deauthorize', '26000000000000001', nowS, now)
    expect(r).toMatchObject({ status: 'connection_revoked', matched: 1, duplicate: false })
    const acc = fs().store.get('socialAccounts/instagram_17841400000000001')!
    expect(acc).toMatchObject({ status: 'disabled', username: null, grantedPermissions: null, updatedBy: 'system:meta-compliance' })
    expect(fs().store.has('socialAccountSecrets/instagram_17841400000000001')).toBe(false)
    expect(h.rulesOff).toEqual(['r1'])
    expect(h.cancelled).toEqual(['instagram_17841400000000001'])
    // isolation: other customer, legacy and the Threads account with the same numeric id untouched
    expect(fs().store.get('socialAccounts/instagram_17841400000000999')).toMatchObject({ status: 'active' })
    expect(fs().store.get('socialAccounts/instagram_17841400000000777')).toMatchObject({ status: 'active' })
    expect(fs().store.get('socialAccounts/threads_26000000000000001')).toMatchObject({ status: 'active' })
    expect(fs().store.has('socialAccountSecrets/threads_26000000000000001')).toBe(true)
  })

  it('never matches legacy accounts', async () => {
    const r = await handleVerifiedCallback('instagram', 'deauthorize', '17841400000000777', nowS, now)
    expect(r).toMatchObject({ status: 'no_matching_account', matched: 0 })
    expect(fs().store.get('socialAccounts/instagram_17841400000000777')).toMatchObject({ status: 'active' })
  })

  it('Threads uninstall touches only the Threads connection', async () => {
    const r = await handleVerifiedCallback('threads', 'deauthorize', '26000000000000001', nowS, now)
    expect(r).toMatchObject({ status: 'connection_revoked', matched: 1 })
    expect(fs().store.get('socialAccounts/threads_26000000000000001')).toMatchObject({ status: 'disabled' })
    expect(fs().store.get('socialAccounts/instagram_17841400000000001')).toMatchObject({ status: 'active' })
  })

  it('Facebook: page id is never mistaken for the person id; no recorded authorizer → no change', async () => {
    const r = await handleVerifiedCallback('facebook', 'deauthorize', '100000000000001', nowS, now)
    expect(r).toMatchObject({ status: 'no_matching_account', matched: 0 })
    expect(fs().store.get('socialAccounts/facebook_100000000000001')).toMatchObject({ status: 'active' })
  })

  it('duplicate / replayed delivery is idempotent', async () => {
    const a = await handleVerifiedCallback('instagram', 'data-deletion', '26000000000000001', nowS, now)
    h.rulesOff = []
    h.cancelled = []
    const b = await handleVerifiedCallback('instagram', 'data-deletion', '26000000000000001', nowS, now + 1000)
    expect(b).toMatchObject({ duplicate: true, status: 'connection_revoked' })
    expect(h.cancelled).toEqual([])
    expect(fs().docs('socialComplianceRequests')).toHaveLength(1)
    expect(fs().docs('socialComplianceRequests')[0].data).toMatchObject({ deliveries: 2 })
    // both codes resolve to the same record; no raw ids stored
    expect((await lookupByConfirmationCode(a.confirmationCode))?.status).toBe('connection_revoked')
    expect((await lookupByConfirmationCode(b.confirmationCode))?.status).toBe('connection_revoked')
    expect(JSON.stringify(fs().docs('socialComplianceRequests'))).not.toContain('26000000000000001')
    expect(await lookupByConfirmationCode('ABCDEFGHJKMNPQRSTVWX')).toBeNull()
  })
})

describe('POST /api/social/compliance/[provider]/[event]', () => {
  const call = (provider: string, event: string, body: string, ip = '10.0.0.1') =>
    POST(
      new Request(`https://www.nahaber.com/api/social/compliance/${provider}/${event}`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-forwarded-for': ip },
        body,
      }),
      { params: Promise.resolve({ provider, event }) },
    )
  const form = (sr: string) => new URLSearchParams({ signed_request: sr }).toString()

  it('data deletion returns Meta’s {url, confirmation_code} shape', async () => {
    const sr = buildSignedRequest({ algorithm: 'HMAC-SHA256', issued_at: Math.floor(Date.now() / 1000), user_id: '26000000000000001' }, IG)
    const res = await call('instagram', 'data-deletion', form(sr))
    expect(res.status).toBe(200)
    const j = (await res.json()) as { url: string; confirmation_code: string }
    expect(j.confirmation_code).toMatch(CONFIRMATION_CODE_RE)
    expect(j.url).toBe(`https://www.nahaber.com/sosyal-hesap-veri-silme?code=${j.confirmation_code}`)
  })

  it('invalid signature → 400, nothing stored, nothing revoked', async () => {
    const sr = buildSignedRequest({ algorithm: 'HMAC-SHA256', issued_at: Math.floor(Date.now() / 1000), user_id: '26000000000000001' }, FB)
    const res = await call('instagram', 'deauthorize', form(sr), '10.0.0.2')
    expect(res.status).toBe(400)
    expect(fs().docs('socialComplianceRequests')).toHaveLength(0)
    expect(fs().store.get('socialAccounts/instagram_17841400000000001')).toMatchObject({ status: 'active' })
  })

  it('unknown provider/event → 404; missing secret → 503', async () => {
    expect((await call('tiktok', 'deauthorize', form('a.b'), '10.0.0.3')).status).toBe(404)
    vi.stubEnv('SOCIAL_THREADS_APP_SECRET', '')
    expect((await call('threads', 'deauthorize', form('a.b'), '10.0.0.3')).status).toBe(503)
  })

  it('deauthorize answers 200 {ok:true}', async () => {
    const sr = buildSignedRequest({ algorithm: 'HMAC-SHA256', issued_at: Math.floor(Date.now() / 1000), user_id: '26000000000000001' }, TH)
    const res = await call('threads', 'deauthorize', form(sr), '10.0.0.4')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
  })
})
