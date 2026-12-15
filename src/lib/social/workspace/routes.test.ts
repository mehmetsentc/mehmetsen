/**
 * Faz 02 §28 — yeni workspace API uçları bayrak kapalıyken ve açıkken
 * yetkisiz erişime kapalı. Gerçek Firebase yok: Admin SDK sahteyle değiştirilir.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeFirestore } from '../accounts/testing/fakeFirestore'

const h = vi.hoisted(() => ({ db: null as unknown, uidByToken: {} as Record<string, string> }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/firebase/admin', () => ({
  getAdminFirestore: () => h.db,
  getAdminAuth: () => ({
    verifyIdToken: async (t: string) => {
      const uid = h.uidByToken[t]
      if (!uid) throw new Error('bad token')
      return { uid, email: `${uid}@ornek.test`, email_verified: true }
    },
    getUsers: async () => ({ users: [] }),
  }),
}))
vi.mock('@/lib/cmsAuthServer', () => ({ resolveCmsAuthForUid: async () => null }))
vi.mock('../accounts/connect/routeHelpers', () => ({ isSameOriginRequest: (r: Request) => r.headers.get('origin') === 'https://www.nahaber.com' }))

import { createWorkspace } from './store'
import * as wsRoute from '@/app/api/admin/social/workspaces/[workspaceId]/route'
import * as membersRoute from '@/app/api/admin/social/workspaces/[workspaceId]/members/route'
import * as accountsRoute from '@/app/api/admin/social/workspaces/[workspaceId]/accounts/route'
import * as auditRoute from '@/app/api/admin/social/workspaces/[workspaceId]/audit/route'
import * as invRoute from '@/app/api/admin/social/workspaces/[workspaceId]/invitations/route'
import * as createRoute from '@/app/api/admin/social/workspaces/route'

const ctx = (workspaceId: string) => ({ params: Promise.resolve({ workspaceId }) })
const req = (token: string | null, init: RequestInit = {}) =>
  new Request('https://www.nahaber.com/api/x', { ...init, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), origin: 'https://www.nahaber.com', 'content-type': 'application/json', ...(init.headers ?? {}) } })

let A = ''
beforeEach(async () => {
  const db = new FakeFirestore()
  h.db = db
  h.uidByToken = { tA: 'ownerA', tB: 'ownerB' }
  const a = await createWorkspace(db, { name: 'Alan A', kind: 'agency', ownerUid: 'ownerA', createdBy: 'p', isTest: true, id: 'ws_route_a' })
  await createWorkspace(db, { name: 'Alan B', kind: 'agency', ownerUid: 'ownerB', createdBy: 'p', isTest: true, id: 'ws_route_b' })
  if (!a.ok) throw new Error('setup')
  A = a.workspace.id
})

describe('workspace API — bayrak kapalı', () => {
  beforeEach(() => vi.stubEnv('SOCIAL_WORKSPACES_ENABLED', ''))
  it('girişsiz istek 401, girişli istek 404 feature_disabled (veri dönmez)', async () => {
    expect((await wsRoute.GET(req(null), ctx(A))).status).toBe(401)
    const r = await wsRoute.GET(req('tA'), ctx(A))
    expect(r.status).toBe(404)
    expect(await r.json()).toMatchObject({ code: 'feature_disabled' })
    expect((await membersRoute.GET(req('tA'), ctx(A))).status).toBe(404)
    expect((await accountsRoute.GET(req('tA'), ctx(A))).status).toBe(404)
    expect((await createRoute.POST(req('tA', { method: 'POST', body: '{"name":"x","kind":"agency","isTest":true}' }))).status).toBe(404)
  })
})

describe('workspace API — bayrak açık', () => {
  beforeEach(() => vi.stubEnv('SOCIAL_WORKSPACES_ENABLED', '1'))
  it('üye kendi alanını görür; başka kiracı 404 alır', async () => {
    expect((await wsRoute.GET(req('tA'), ctx(A))).status).toBe(200)
    expect((await wsRoute.GET(req('tB'), ctx(A))).status).toBe(404)
    expect((await auditRoute.GET(req('tB'), ctx(A))).status).toBe(404)
    expect((await membersRoute.PATCH(req('tB', { method: 'PATCH', body: '{"uid":"ownerA","status":"removed"}' }), ctx(A))).status).toBe(404)
  })
  it('geçersiz token 401; başka kaynaklı değişiklik 403', async () => {
    expect((await wsRoute.GET(req('sahte'), ctx(A))).status).toBe(401)
    const cross = await invRoute.POST(req('tA', { method: 'POST', body: '{"email":"x@ornek.test","role":"VIEWER"}', headers: { origin: 'https://evil.test' } }), ctx(A))
    expect(cross.status).toBe(403)
  })
  it('platform yöneticisi olmayan kullanıcı alan oluşturamaz', async () => {
    expect((await createRoute.POST(req('tA', { method: 'POST', body: '{"name":"Yeni","kind":"agency","isTest":true}' }))).status).toBe(403)
  })
  it('davet yanıtı ham token içerir ama liste içermez', async () => {
    const r = await invRoute.POST(req('tA', { method: 'POST', body: '{"email":"x@ornek.test","role":"VIEWER"}' }), ctx(A))
    expect(r.status).toBe(200)
    const body = (await r.json()) as { acceptPath: string }
    const token = body.acceptPath.split('#')[1]
    const list = await (await invRoute.GET(req('tA'), ctx(A))).text()
    expect(list).not.toContain(token)
    expect(r.headers.get('cache-control')).toBe('no-store')
  })
})
