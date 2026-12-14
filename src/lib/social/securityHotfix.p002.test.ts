/**
 * Faz 00.2 — Acil güvenlik ve veri doğruluğu regresyon testleri (sahte Firestore; gerçek servis yok).
 *  S12: yalnız görüntüleme izni (`ai:use`: author, video_editor) GET ile yayın/cron rotalarını geçemez.
 *  S4 : eski sosyal tokenlar şifreli yazılır, düz metin alanlar silinir; anahtar yoksa yazım reddedilir.
 *  S15: update-token sırrı sabit zamanlı karşılaştırır.
 *  K3 : SMM kuyruğu sunucuda createdAt'e göre sıralı okunur.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { FakeFirestore } from './accounts/testing/fakeFirestore'

const DELETE = '__FIELD_DELETE__'
const h = vi.hoisted(() => ({
  db: null as unknown,
  cmsPermissions: [] as string[],
  audits: [] as Array<Record<string, unknown>>,
}))

vi.mock('firebase-admin/firestore', () => ({
  FieldValue: { delete: () => '__FIELD_DELETE__', serverTimestamp: () => 'ts' },
}))
vi.mock('@/lib/firebase/admin', () => ({
  getAdminFirestore: () => h.db,
  getAdminAuth: () => ({ verifyIdToken: async () => { throw new Error('no auth in test') } }),
}))
vi.mock('@/lib/cmsAuthServer', () => ({
  verifyCmsToken: async (_req: Request, permission: string) =>
    h.cmsPermissions.includes(permission) ? { uid: 'staff-1' } : null,
}))
vi.mock('@/lib/cmsSecrets.server', () => ({ getBootstrapAdminUids: () => [] }))
vi.mock('@/lib/eventSyncAuth', () => ({ isSyncSecretAuthorized: () => false }))
vi.mock('@/lib/social/accounts/audit', () => ({
  writeSocialAudit: async (e: Record<string, unknown>) => { h.audits.push(e) },
}))

import { isNewsroomAuthorized } from '@/lib/newsroomAuth'
import {
  getSocialTokens,
  invalidateTokenCache,
  legacyTokenPresence,
  LegacyTokenEncryptionUnavailableError,
  writeLegacySocialTokens,
} from './tokenStore'
import { POST as updateTokenPOST } from '@/app/api/admin/social/update-token/route'
import { listSmmQueue } from '@/services/newsroomOs/smmQueueService'

/** Minimal single-document store that honours merge + FieldValue.delete(). */
class ConfigDb {
  docs = new Map<string, Record<string, unknown>>()
  collection(c: string) {
    return {
      doc: (id: string) => {
        const key = `${c}/${id}`
        return {
          get: async () => ({ data: () => (this.docs.has(key) ? { ...this.docs.get(key) } : undefined) }),
          set: async (data: Record<string, unknown>, opts?: { merge?: boolean }) => {
            const next = opts?.merge ? { ...(this.docs.get(key) ?? {}) } : {}
            for (const [k, v] of Object.entries(data)) {
              if (v === DELETE) delete next[k]
              else next[k] = v
            }
            this.docs.set(key, next)
          },
        }
      },
    }
  }
}

const KEY = 'a'.repeat(64)
const ROOT = path.resolve(__dirname, '../../..')
const req = (method: string, headers: Record<string, string> = {}) =>
  new Request('https://example.test/api/x', { method, headers })

beforeEach(() => {
  h.cmsPermissions = []
  h.audits = []
  invalidateTokenCache()
  process.env.SECRET_ENCRYPTION_KEY = KEY
  process.env.CRON_SECRET = 'cron-secret-for-tests-0123456789'
  delete process.env.NEWSROOM_CRON_SECRET
  delete process.env.NEWS_INGEST_SECRET
  delete process.env.FACEBOOK_PAGE_ACCESS_TOKEN
  delete process.env.INSTAGRAM_ACCESS_TOKEN
})

describe('S12 — yalnız görüntüleme izni GET ile yayın tetikleyemez', () => {
  it('ai:use (author/video_editor) varsayılan olarak GET/HEAD reddedilir', async () => {
    h.cmsPermissions = ['ai:use']
    expect(await isNewsroomAuthorized(req('GET'))).toBe(false)
    expect(await isNewsroomAuthorized(req('HEAD'))).toBe(false)
    expect(await isNewsroomAuthorized(req('POST'))).toBe(false)
  })

  it('ai:use yalnız açıkça izin veren salt okunur rotada GET ile geçer', async () => {
    h.cmsPermissions = ['ai:use']
    expect(await isNewsroomAuthorized(req('GET'), { allowViewerRead: true })).toBe(true)
    expect(await isNewsroomAuthorized(req('POST'), { allowViewerRead: true })).toBe(false)
  })

  it('cron:trigger yetkisi ve Bearer cron sırrı GET ile çalışmaya devam eder (Coolify görevleri)', async () => {
    h.cmsPermissions = ['cron:trigger']
    expect(await isNewsroomAuthorized(req('GET'))).toBe(true)
    h.cmsPermissions = []
    expect(await isNewsroomAuthorized(req('GET', { authorization: `Bearer ${process.env.CRON_SECRET}` }))).toBe(true)
    expect(await isNewsroomAuthorized(req('GET', { authorization: 'Bearer wrong' }))).toBe(false)
  })

  it('yalnız salt okunur ai/status, ai/logs, ai/queue GET izin veriyor; başka rota vermiyor', () => {
    const optIn = ['status', 'logs', 'queue'].map((r) =>
      readFileSync(path.join(ROOT, `src/app/api/ai/${r}/route.ts`), 'utf8'),
    )
    for (const src of optIn) expect(src).toContain('allowViewerRead: true')
    const pipeline = readFileSync(path.join(ROOT, 'src/app/api/ai/pipeline/route.ts'), 'utf8')
    expect(pipeline).not.toContain('allowViewerRead')
  })

  it('test-facebook rotasında GET yok (gerçek paylaşım yapıyor)', () => {
    const src = readFileSync(path.join(ROOT, 'src/app/api/admin/social/test-facebook/route.ts'), 'utf8')
    expect(src).not.toMatch(/export\s+(async\s+function|const)\s+GET\b/)
    expect(src).toMatch(/export\s+async\s+function\s+POST\b/)
  })
})

describe('S4 — eski sosyal tokenlar şifreli', () => {
  let db: ConfigDb
  beforeEach(() => {
    db = new ConfigDb()
    h.db = db
  })

  it('yazımda düz metin alan kalmaz, okuma şifreyi çözer', async () => {
    db.docs.set('config/socialMedia', { facebookPageToken: 'OLD-FB', instagramToken: 'OLD-IG', other: 1 })
    await writeLegacySocialTokens({ facebookPageToken: 'NEW-FB', instagramToken: 'NEW-IG' })
    const doc = db.docs.get('config/socialMedia')!
    expect(doc.facebookPageToken).toBeUndefined()
    expect(doc.instagramToken).toBeUndefined()
    expect(JSON.stringify(doc)).not.toContain('NEW-FB')
    expect(JSON.stringify(doc)).not.toContain('NEW-IG')
    expect(doc.other).toBe(1)
    expect(await getSocialTokens()).toEqual({ fbToken: 'NEW-FB', igToken: 'NEW-IG' })
    expect(legacyTokenPresence(doc)).toEqual({ hasFbToken: true, hasIgToken: true })
  })

  it('yeni IG tokenı verilmezse mevcut düz metin IG kaybolmaz, şifreliye taşınır', async () => {
    db.docs.set('config/socialMedia', { facebookPageToken: 'OLD-FB', instagramToken: 'KEEP-IG' })
    await writeLegacySocialTokens({ facebookPageToken: 'NEW-FB' })
    const doc = db.docs.get('config/socialMedia')!
    expect(doc.instagramToken).toBeUndefined()
    expect(JSON.stringify(doc)).not.toContain('KEEP-IG')
    expect(await getSocialTokens()).toEqual({ fbToken: 'NEW-FB', igToken: 'KEEP-IG' })
  })

  it('henüz göç etmemiş düz metin belge okunmaya devam eder', async () => {
    db.docs.set('config/socialMedia', { facebookPageToken: 'LEGACY-FB' })
    expect(await getSocialTokens()).toEqual({ fbToken: 'LEGACY-FB', igToken: 'LEGACY-FB' })
  })

  it('şifreleme anahtarı yoksa yazım reddedilir, belge değişmez', async () => {
    delete process.env.SECRET_ENCRYPTION_KEY
    delete process.env.GMAIL_TOKEN_ENCRYPTION_KEY
    db.docs.set('config/socialMedia', { facebookPageToken: 'OLD-FB' })
    await expect(writeLegacySocialTokens({ facebookPageToken: 'NEW-FB' })).rejects.toBeInstanceOf(
      LegacyTokenEncryptionUnavailableError,
    )
    expect(db.docs.get('config/socialMedia')).toEqual({ facebookPageToken: 'OLD-FB' })
  })
})

describe('S4/S15 — update-token ucu', () => {
  let db: ConfigDb
  beforeEach(() => {
    db = new ConfigDb()
    h.db = db
  })
  const call = (auth: string, body: unknown) =>
    updateTokenPOST(
      new Request('https://example.test/api/admin/social/update-token', {
        method: 'POST',
        headers: { authorization: auth, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    )

  it('yanlış sır 401, yazım yok', async () => {
    const res = await call('Bearer wrong', { facebookPageToken: 'X' })
    expect(res.status).toBe(401)
    expect(db.docs.size).toBe(0)
  })

  it('doğru sır: şifreli yazar ve denetim kaydı bırakır (token kayıtta yok)', async () => {
    const res = await call(`Bearer ${process.env.CRON_SECRET}`, { facebookPageToken: 'SCRIPT-FB' })
    expect(res.status).toBe(200)
    const doc = db.docs.get('config/socialMedia')!
    expect(doc.facebookPageToken).toBeUndefined()
    expect(typeof doc.facebookPageTokenEnc).toBe('string')
    expect(h.audits).toHaveLength(1)
    expect(h.audits[0].action).toBe('social.legacy_token.update')
    expect(JSON.stringify(h.audits)).not.toContain('SCRIPT-FB')
  })

  it('anahtar yoksa 503', async () => {
    delete process.env.SECRET_ENCRYPTION_KEY
    delete process.env.GMAIL_TOKEN_ENCRYPTION_KEY
    const res = await call(`Bearer ${process.env.CRON_SECRET}`, { facebookPageToken: 'SCRIPT-FB' })
    expect(res.status).toBe(503)
    expect(db.docs.size).toBe(0)
  })
})

describe('K3 — SMM kuyruğu en yeni kayıtlar', () => {
  it('belge kimliği sırasından bağımsız olarak createdAt azalan, sınırlı', async () => {
    const fs = new FakeFirestore()
    h.db = fs
    // Kimlik sırası (a…) eski kayıtları öne koyar; yeniler kimlik sırasında sonda.
    for (let i = 0; i < 200; i++) {
      const id = `${i < 150 ? 'a' : 'z'}${String(i).padStart(3, '0')}`
      await fs.collection('smmQueue').doc(id).set({ status: 'published', createdAt: 1_000 + i, updatedAt: 1_000 + i })
    }
    const rows = await listSmmQueue(80)
    expect(rows).toHaveLength(80)
    expect(rows[0].createdAt).toBe(1_199)
    expect(rows[79].createdAt).toBe(1_120)
  })
})
