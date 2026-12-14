/**
 * Faz 00.1 — Kritik bakım regresyon testleri (in-memory Firestore; gerçek servis yok).
 *  1. Graph API sürümü tek kaynaktan gelir, başka yerde sabit sürüm yok.
 *  2. Eski BYO Facebook OAuth state: tarayıcıya bağlı, tek kullanımlık, 10 dk, oturum sahibi.
 *  3. Cron sırrı yalnız başlıkta kabul edilir; ?secret= / ?cron_secret= reddedilir.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { FakeFirestore } from './accounts/testing/fakeFirestore'

const h = vi.hoisted(() => ({ db: null as unknown }))
vi.mock('@/lib/firebase/admin', () => ({
  getAdminFirestore: () => h.db,
  getAdminAuth: () => ({ verifyIdToken: async () => { throw new Error('no auth in test') } }),
}))
vi.mock('@/lib/cmsAuthServer', () => ({ verifyCmsToken: async () => null }))
vi.mock('@/lib/cmsSecrets.server', () => ({ getBootstrapAdminUids: () => [] }))

import { FACEBOOK_GRAPH_BASE, META_GRAPH_API_VERSION } from './graphConfig'
import {
  consumeLegacyFacebookAppOAuthState,
  createLegacyFacebookAppOAuthState,
  LEGACY_FB_APP_COOKIE_DEV,
  LEGACY_FB_APP_COOKIE_SECURE,
  LEGACY_FB_APP_STATE_PLATFORM,
  readLegacyFacebookAppBindingCookie,
} from './legacyFacebookAppOAuthState'
import { consumeSocialOAuthState } from './accounts/oauthState'
import { isNewsroomAuthorized, secretsEqual } from '@/lib/newsroomAuth'

const NOW = 1_800_000_000_000
const sha = (v: string) => createHash('sha256').update(v).digest('hex')
let fs: FakeFirestore

beforeEach(() => {
  fs = new FakeFirestore()
  h.db = fs
})

describe('Graph API sürümü', () => {
  it('v25.0 ve tek kaynaktan türetiliyor', () => {
    expect(META_GRAPH_API_VERSION).toBe('v25.0')
    expect(FACEBOOK_GRAPH_BASE).toBe('https://graph.facebook.com/v25.0')
  })

  it('graphConfig dışında sabit Graph sürümü yok', () => {
    const root = path.resolve(__dirname, '../..')
    const offenders: string[] = []
    const re = /graph\.(facebook|instagram)\.com\/v\d+\.\d+|facebook\.com\/v\d+\.\d+\/dialog/
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = path.join(dir, name)
        if (statSync(p).isDirectory()) { walk(p); continue }
        if (!/\.(ts|tsx|mjs|js)$/.test(name) || /\.test\.tsx?$/.test(name)) continue
        if (p.endsWith(path.join('social', 'graphConfig.ts'))) continue
        if (re.test(readFileSync(p, 'utf8'))) offenders.push(path.relative(root, p))
      }
    }
    walk(root)
    expect(offenders).toEqual([])
  })
})

describe('eski BYO Facebook OAuth state', () => {
  const start = () => createLegacyFacebookAppOAuthState({ siteId: 'onyeditivi', uid: 'admin-1', now: NOW, secure: true })

  it('Firestore yalnız hash saklar; çerez HttpOnly, __Host-, 10 dk', async () => {
    const s = await start()
    expect(s.state).toMatch(/^[A-Za-z0-9_-]{43}$/)
    const doc = fs.store.get(`socialOAuthStates/${sha(s.state)}`) as Record<string, unknown>
    expect(doc.platform).toBe(LEGACY_FB_APP_STATE_PLATFORM)
    expect(doc.bindingHash).toBe(sha(s.cookie.value))
    expect(JSON.stringify(doc)).not.toContain(s.state)
    expect(JSON.stringify(doc)).not.toContain(s.cookie.value)
    expect(s.cookie.name).toBe(LEGACY_FB_APP_COOKIE_SECURE)
    expect(s.cookie.options).toMatchObject({ httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 600 })
  })

  it('doğru çerez + aynı oturum → kabul; ikinci kullanım reddedilir', async () => {
    const s = await start()
    const args = { state: s.state, bindingCookie: s.cookie.value, sessionUid: 'admin-1', now: NOW + 1000 }
    expect(await consumeLegacyFacebookAppOAuthState(args)).toEqual({ ok: true, uid: 'admin-1', siteId: 'onyeditivi' })
    expect(await consumeLegacyFacebookAppOAuthState(args)).toEqual({ ok: false, code: 'already_used' })
  })

  it('çerez yok / yanlış → reddedilir ve state yakılır', async () => {
    const s = await start()
    expect(await consumeLegacyFacebookAppOAuthState({ state: s.state, bindingCookie: null, sessionUid: 'admin-1', now: NOW + 1 }))
      .toEqual({ ok: false, code: 'binding_mismatch' })
    expect(await consumeLegacyFacebookAppOAuthState({ state: s.state, bindingCookie: s.cookie.value, sessionUid: 'admin-1', now: NOW + 2 }))
      .toEqual({ ok: false, code: 'already_used' })
  })

  it('CMS oturumu yok ya da başka kullanıcı → reddedilir', async () => {
    const a = await start()
    expect(await consumeLegacyFacebookAppOAuthState({ state: a.state, bindingCookie: a.cookie.value, sessionUid: null, now: NOW + 1 }))
      .toEqual({ ok: false, code: 'user_mismatch' })
    const b = await start()
    expect(await consumeLegacyFacebookAppOAuthState({ state: b.state, bindingCookie: b.cookie.value, sessionUid: 'other', now: NOW + 1 }))
      .toEqual({ ok: false, code: 'user_mismatch' })
  })

  it('10 dk sonra süresi dolar', async () => {
    const s = await start()
    expect(await consumeLegacyFacebookAppOAuthState({ state: s.state, bindingCookie: s.cookie.value, sessionUid: 'admin-1', now: NOW + 10 * 60 * 1000 + 1 }))
      .toEqual({ ok: false, code: 'expired' })
  })

  it('eski biçimli (şifreli siteId:uid:ts) state artık kabul edilmez', async () => {
    expect(await consumeLegacyFacebookAppOAuthState({ state: 'aGVsbG86d29ybGQ6MTIz.abc:def', bindingCookie: 'x', sessionUid: 'admin-1', now: NOW }))
      .toEqual({ ok: false, code: 'invalid' })
  })

  it('sosyal hesap bağlama akışı bu state ile çalışamaz (platform ayrımı)', async () => {
    const s = await start()
    const r = await consumeSocialOAuthState({ state: s.state, bindingCookie: s.cookie.value, expectedPlatform: 'facebook', now: NOW + 1 })
    expect(r.ok).toBe(false)
  })

  it('çerez okuyucu güvenli ve geliştirme adlarını tanır', () => {
    expect(readLegacyFacebookAppBindingCookie(`a=1; ${LEGACY_FB_APP_COOKIE_SECURE}=v1`)).toBe('v1')
    expect(readLegacyFacebookAppBindingCookie(`${LEGACY_FB_APP_COOKIE_DEV}=v2`)).toBe('v2')
    expect(readLegacyFacebookAppBindingCookie(null)).toBeNull()
  })
})

describe('cron sırrı yalnız başlıkta', () => {
  const SECRET = 'test-cron-secret-value-0123456789'
  beforeEach(() => {
    process.env.NEWSROOM_CRON_SECRET = SECRET
    delete process.env.EVENTS_SYNC_SECRET
    delete process.env.CRON_SECRET
  })
  afterEach(() => {
    delete process.env.NEWSROOM_CRON_SECRET
  })

  it('Bearer başlığı kabul edilir', async () => {
    const req = new Request('https://x.test/api/cron/social', { headers: { authorization: `Bearer ${SECRET}` } })
    expect(await isNewsroomAuthorized(req)).toBe(true)
  })

  it('x-vercel-cron-auth-token kabul edilir', async () => {
    const req = new Request('https://x.test/api/cron/social', { headers: { 'x-vercel-cron-auth-token': SECRET } })
    expect(await isNewsroomAuthorized(req)).toBe(true)
  })

  it('?secret= ve ?cron_secret= artık reddedilir', async () => {
    expect(await isNewsroomAuthorized(new Request(`https://x.test/api/cron/social?secret=${SECRET}`))).toBe(false)
    expect(await isNewsroomAuthorized(new Request(`https://x.test/api/cron/social?cron_secret=${SECRET}`))).toBe(false)
  })

  it('yanlış / boş sır reddedilir', async () => {
    expect(await isNewsroomAuthorized(new Request('https://x.test/a', { headers: { authorization: 'Bearer wrong' } }))).toBe(false)
    expect(await isNewsroomAuthorized(new Request('https://x.test/a', { headers: { authorization: 'Bearer ' } }))).toBe(false)
    expect(await isNewsroomAuthorized(new Request('https://x.test/a'))).toBe(false)
  })

  it('secretsEqual sabit zamanlı karşılaştırma doğru sonuç verir', () => {
    expect(secretsEqual(SECRET, SECRET)).toBe(true)
    expect(secretsEqual(SECRET + 'x', SECRET)).toBe(false)
    expect(secretsEqual('', SECRET)).toBe(false)
    expect(secretsEqual(null, SECRET)).toBe(false)
  })
})
