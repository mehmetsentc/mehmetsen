/**
 * Faz 02 §26 — zorunlu çapraz kiracı (cross-tenant) güvenlik testleri.
 * In-memory Firestore (FakeFirestore); gerçek hesap, gerçek kullanıcı yok.
 * Her test başlığı direktifteki madde numarasını taşır (T01…T24).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeFirestore } from '../accounts/testing/fakeFirestore'
import { canManageAccount, canPublishToAccount, canUseForManual, canViewAccount, ownershipFor, ruleScopeProblem, type SocialActor } from '../accounts/access'
import type { SocialAccountOwnership } from '../accounts/types'
import { Collections } from '@/lib/firebase/collections'
import { authorizeCore } from './authorize'
import { resolveWorkspaceRoles } from './membership'
import { acceptInvitation, changeMember, createInvitation, createWorkspace, revokeInvitation, upsertBrand, INVITE_TTL_MS } from './store'
import { authorizeMediaKey, workspaceMediaKey } from './media'
import { workerTargetCheck } from './workerGuard'
import { routeWebhookEntry } from './webhookRouting'
import { effectiveWorkspaceId } from './legacyClassification'
import { partitionForCompliance } from './complianceScope'
import { workspaceAiDecision } from './aiPolicy'
import { WorkspaceScopedCache } from './clientScope'
import { dropCustomerWorkspaceRows } from './platformBoundary'
import { membershipDocId, NAHABER_WORKSPACE_ID, type WorkspaceRole } from './types'

const T0 = 1_800_000_000_000
let db: FakeFirestore
let A: string
let B: string
let R: string

const own = (workspaceId: string): SocialAccountOwnership => ({ citySlug: null, publisherId: null, workspaceId })
const CORPORATE: SocialAccountOwnership = { citySlug: null, publisherId: null, central: true }
const PROVINCE: SocialAccountOwnership = { citySlug: 'antalya', publisherId: null }

function actor(uid: string, workspaceRoles: Record<string, WorkspaceRole>, extra: Partial<SocialActor> = {}): SocialActor {
  return { uid, central: false, provinces: [], publisherManage: [], publisherPublish: [], isStaff: false, workspaceRoles, ...extra }
}

async function addMember(ws: string, uid: string, role: WorkspaceRole, status: 'active' | 'suspended' = 'active') {
  await db.collection(Collections.SOCIAL_WORKSPACE_MEMBERS).doc(membershipDocId(ws, uid)).set({
    workspaceId: ws,
    uid,
    role,
    status,
    invitedBy: 'seed',
    acceptedAt: T0,
    createdAt: T0,
    updatedAt: T0,
    expiresAt: null,
  })
}

async function rolesOf(uid: string, now = T0) {
  return resolveWorkspaceRoles(db, uid, now)
}

afterEach(() => vi.unstubAllEnvs())
beforeEach(async () => {
  db = new FakeFirestore()
  const a = await createWorkspace(db, { name: 'Ajans A', kind: 'agency', ownerUid: 'ownerA', createdBy: 'platform', isTest: true, id: 'ws_test_a' }, T0)
  const b = await createWorkspace(db, { name: 'İşletme B', kind: 'business', ownerUid: 'ownerB', createdBy: 'platform', isTest: true, id: 'ws_test_b' }, T0)
  const r = await createWorkspace(db, { name: 'Meta Reviewer', kind: 'reviewer', ownerUid: 'reviewerOwner', createdBy: 'platform', id: 'ws_test_reviewer' }, T0)
  if (!a.ok || !b.ok || !r.ok) throw new Error('setup')
  A = a.workspace.id
  B = b.workspace.id
  R = r.workspace.id
  await addMember(A, 'adminA', 'WORKSPACE_ADMIN')
  await addMember(A, 'editorA', 'CONTENT_EDITOR')
  await addMember(A, 'viewerA', 'VIEWER')
  await addMember(A, 'suspendedA', 'SOCIAL_MEDIA_MANAGER', 'suspended')
  await addMember(R, 'reviewer1', 'SOCIAL_MEDIA_MANAGER')
  for (const [id, o] of [
    ['instagram_1001', own(A)],
    ['instagram_2002', own(B)],
    ['facebook_3003', CORPORATE],
    ['instagram_4004', PROVINCE],
    ['instagram_5005', own(R)],
  ] as const) {
    await db.collection(Collections.SOCIAL_ACCOUNTS).doc(id).set({ platform: id.split('_')[0], externalId: id.split('_')[1], ownership: o, status: 'active' })
  }
})

describe('Faz 02 çapraz kiracı izolasyonu', () => {
  it('T01 A kullanıcısı B hesabını okuyamaz', async () => {
    const a = actor('ownerA', await rolesOf('ownerA'))
    expect(canViewAccount(a, own(B))).toBe(false)
    expect(canViewAccount(a, own(A))).toBe(true)
    expect((await authorizeCore(db, 'ownerA', B, 'accounts:view', T0)).ok).toBe(false)
  })

  it('T02 A kullanıcısı B hesabını güncelleyemez / B adına hesap bağlayamaz', async () => {
    const a = actor('ownerA', await rolesOf('ownerA'))
    expect(canManageAccount(a, own(B))).toBe(false)
    expect(ownershipFor(a, { kind: 'workspace', workspaceId: B })).toBeNull()
    expect(ownershipFor(a, { kind: 'workspace', workspaceId: A })).toEqual(own(A))
  })

  it('T03 A kullanıcısı B hesabıyla yayın yapamaz', async () => {
    const a = actor('ownerA', await rolesOf('ownerA'))
    expect(canPublishToAccount(a, own(B))).toBe(false)
    expect(canUseForManual(a, own(B), 'scope_editors')).toBe(false)
  })

  it('T04 A kullanıcısı B tokenını kullanamaz (hedef yetkisi yok, işçi de reddeder)', async () => {
    const a = actor('ownerA', await rolesOf('ownerA'))
    // Token is resolved only after canPublishToAccount; that gate is closed.
    expect(canPublishToAccount(a, own(B))).toBe(false)
    const r = workerTargetCheck({ jobWorkspaceId: A, account: { id: 'instagram_2002', ownership: own(B) } })
    expect(r.ok).toBe(false)
  })

  it('T05 A kullanıcısı B mesajlarını göremez; merkez yönetici de müşteri DM\'lerini görmez', async () => {
    expect((await authorizeCore(db, 'ownerA', B, 'inbox:read', T0)).ok).toBe(false)
    const rows = [
      { accountId: 'instagram_2002', text: 'B gizli DM' },
      { accountId: 'facebook_3003', text: 'NaHaber DM' },
    ]
    const visible = await dropCustomerWorkspaceRows(db, rows)
    expect(visible.map((r) => r.accountId)).toEqual(['facebook_3003'])
  })

  it('T06 A kullanıcısı B yorumlarını göremez', async () => {
    expect((await authorizeCore(db, 'ownerA', B, 'comments:read', T0)).ok).toBe(false)
    const visible = await dropCustomerWorkspaceRows(db, [{ accountId: 'instagram_2002' }, { accountId: 'instagram_4004' }])
    expect(visible).toEqual([{ accountId: 'instagram_4004' }])
  })

  it('T07 A kullanıcısı B analizlerini göremez', async () => {
    const r = await authorizeCore(db, 'ownerA', B, 'analytics:view', T0)
    expect(r).toMatchObject({ ok: false, status: 404 })
  })

  it('T08 A kullanıcısı B medya dosyasını alamaz (anahtar bilmek yetmez)', () => {
    const keyB = workspaceMediaKey(B, 'abcdEFGH1234', 'gizli.mp4')
    expect(authorizeMediaKey(keyB, A)).toBe(false)
    expect(authorizeMediaKey(keyB, B)).toBe(true)
    expect(authorizeMediaKey(`workspaces/${A}/media/abcdEFGH1234/../../${B}/x.jpg`, A)).toBe(false)
    expect(authorizeMediaKey(`workspaces/${A}/media/abcdEFGH1234/%2e%2e`, A)).toBe(false)
    expect(authorizeMediaKey('news/image/123/a.jpg', A)).toBe(false)
  })

  it('T09 A kullanıcısı B yayın görevini iptal edemez', async () => {
    expect((await authorizeCore(db, 'ownerA', B, 'content:cancel', T0)).ok).toBe(false)
    const a = actor('ownerA', await rolesOf('ownerA'))
    expect(canPublishToAccount(a, own(B))).toBe(false)
  })

  it('T10 A kullanıcısı B otomasyonunu değiştiremez', async () => {
    const a = actor('ownerA', await rolesOf('ownerA'))
    expect(canManageAccount(a, own(B))).toBe(false)
    expect(ruleScopeProblem(a, own(B), { geo: { kind: 'all' } as never, dailyLimit: 1 })).not.toBeNull()
    expect(ruleScopeProblem(a, own(A), { geo: { kind: 'all' } as never, dailyLimit: 1 })).toBeNull()
  })

  it('T11 A kullanıcısı B üyelerini yönetemez', async () => {
    expect((await authorizeCore(db, 'ownerA', B, 'members:role', T0)).ok).toBe(false)
    // Even with A's owner role, a B member is not reachable through A's workspace id.
    const r = await changeMember(db, { workspaceId: A, actorUid: 'ownerA', actorRole: 'WORKSPACE_OWNER', targetUid: 'ownerB', change: { status: 'removed' } }, T0)
    expect(r).toMatchObject({ ok: false, status: 404 })
    expect((await db.collection(Collections.SOCIAL_WORKSPACE_MEMBERS).doc(membershipDocId(B, 'ownerB')).get()).data()).toMatchObject({ status: 'active' })
  })

  it('T12 Viewer içerik yayınlayamaz', async () => {
    const v = actor('viewerA', await rolesOf('viewerA'))
    expect(canViewAccount(v, own(A))).toBe(true)
    expect(canPublishToAccount(v, own(A))).toBe(false)
    expect(await authorizeCore(db, 'viewerA', A, 'content:publish', T0)).toMatchObject({ ok: false, status: 403 })
  })

  it('T13 Editör kendine yönetici rolü veremez; yönetici sahip rolü veremez', async () => {
    const self = await changeMember(db, { workspaceId: A, actorUid: 'editorA', actorRole: 'CONTENT_EDITOR', targetUid: 'editorA', change: { role: 'WORKSPACE_ADMIN' } }, T0)
    expect(self.ok).toBe(false)
    const inv = await createInvitation(db, { workspaceId: A, email: 'x@ornek.test', role: 'WORKSPACE_ADMIN', actorUid: 'editorA', actorRole: 'CONTENT_EDITOR', inviteDomain: null }, T0)
    expect(inv).toMatchObject({ ok: false, code: 'role_escalation' })
    const adm = await changeMember(db, { workspaceId: A, actorUid: 'adminA', actorRole: 'WORKSPACE_ADMIN', targetUid: 'viewerA', change: { role: 'WORKSPACE_OWNER' } }, T0)
    expect(adm).toMatchObject({ ok: false, code: 'role_escalation' })
    const onOwner = await changeMember(db, { workspaceId: A, actorUid: 'adminA', actorRole: 'WORKSPACE_ADMIN', targetUid: 'ownerA', change: { status: 'suspended' } }, T0)
    expect(onOwner).toMatchObject({ ok: false, status: 403 })
  })

  it('T14 Pasif üyelik erişim sağlamaz; kaldırılan üyenin erişimi hemen biter', async () => {
    expect(await rolesOf('suspendedA')).toEqual({})
    expect((await authorizeCore(db, 'suspendedA', A, 'accounts:view', T0)).ok).toBe(false)
    expect((await authorizeCore(db, 'editorA', A, 'content:draft', T0)).ok).toBe(true)
    await changeMember(db, { workspaceId: A, actorUid: 'ownerA', actorRole: 'WORKSPACE_OWNER', targetUid: 'editorA', change: { status: 'removed' } }, T0)
    expect((await authorizeCore(db, 'editorA', A, 'content:draft', T0)).ok).toBe(false)
    expect(await rolesOf('editorA')).toEqual({})
  })

  it('T15 Süresi dolmuş davet kabul edilemez', async () => {
    const inv = await createInvitation(db, { workspaceId: A, email: 'yeni@ornek.test', role: 'VIEWER', actorUid: 'ownerA', actorRole: 'WORKSPACE_OWNER', inviteDomain: null }, T0)
    if (!inv.ok) throw new Error('inv')
    const r = await acceptInvitation(db, { token: inv.token, uid: 'newUser', email: 'yeni@ornek.test', emailVerified: true }, T0 + INVITE_TTL_MS + 1)
    expect(r).toMatchObject({ ok: false, code: 'expired' })
    expect(await rolesOf('newUser', T0 + INVITE_TTL_MS + 2)).toEqual({})
  })

  it('T16 Kullanılmış davet tekrar kullanılamaz; başka e-posta kabul edemez', async () => {
    const inv = await createInvitation(db, { workspaceId: A, email: 'yeni@ornek.test', role: 'VIEWER', actorUid: 'ownerA', actorRole: 'WORKSPACE_OWNER', inviteDomain: null }, T0)
    if (!inv.ok) throw new Error('inv')
    const wrong = await acceptInvitation(db, { token: inv.token, uid: 'intruder', email: 'baska@ornek.test', emailVerified: true }, T0 + 1)
    expect(wrong).toMatchObject({ ok: false, code: 'email_mismatch' })
    const unverified = await acceptInvitation(db, { token: inv.token, uid: 'newUser', email: 'yeni@ornek.test', emailVerified: false }, T0 + 1)
    expect(unverified).toMatchObject({ ok: false, code: 'email_mismatch' })
    const first = await acceptInvitation(db, { token: inv.token, uid: 'newUser', email: 'yeni@ornek.test', emailVerified: true }, T0 + 2)
    expect(first).toMatchObject({ ok: true, workspaceId: A, role: 'VIEWER' })
    const again = await acceptInvitation(db, { token: inv.token, uid: 'otherUser', email: 'yeni@ornek.test', emailVerified: true }, T0 + 3)
    expect(again).toMatchObject({ ok: false, code: 'already_used' })
    // Raw token never stored: the doc id is its hash.
    expect([...db.store.keys()].some((k) => k.includes(inv.token))).toBe(false)
  })

  it('T17 Sahte workspaceId ile erişim sağlanamaz', async () => {
    for (const fake of ['ws_doesnotexist', 'not-a-ws', '', '../ws_test_a', NAHABER_WORKSPACE_ID, B]) {
      expect((await authorizeCore(db, 'ownerA', fake, 'workspace:view', T0)).ok).toBe(false)
    }
    // A client-supplied ownership request for a workspace the actor isn't in → refused.
    expect(ownershipFor(actor('ownerA', await rolesOf('ownerA')), { kind: 'workspace', workspaceId: 'ws_doesnotexist' })).toBeNull()
  })

  it('T18 Başka workspace\'e ait recordId ile veri okunamaz / değiştirilemez', async () => {
    const invB = await createInvitation(db, { workspaceId: B, email: 'b@ornek.test', role: 'VIEWER', actorUid: 'ownerB', actorRole: 'WORKSPACE_OWNER', inviteDomain: null }, T0)
    if (!invB.ok) throw new Error('inv')
    expect(await revokeInvitation(db, A, invB.invitation.id, 'ownerA', T0)).toMatchObject({ ok: false, status: 404 })
    const brandB = await upsertBrand(db, { workspaceId: B, actorUid: 'ownerB', raw: { name: 'Marka B' } }, async () => B, T0)
    if (!brandB.ok) throw new Error('brand')
    expect(await upsertBrand(db, { workspaceId: A, actorUid: 'ownerA', brandId: brandB.brand.id, raw: { name: 'Ele geçir' } }, async () => A, T0)).toMatchObject({ ok: false, status: 404 })
    const ws = (id: string) => Promise.resolve(effectiveWorkspaceId({ id, ownership: id === 'instagram_2002' ? own(B) : own(A) }))
    expect(await upsertBrand(db, { workspaceId: A, actorUid: 'ownerA', raw: { name: 'Marka A', accountIds: ['instagram_2002'] } }, ws, T0)).toMatchObject({ ok: false, code: 'account_not_found' })
  })

  it('T19 Workspace değişiminde önbellek verisi sızmaz (sekme bazlı, geç gelen yanıt atılır)', () => {
    const cache = new WorkspaceScopedCache<string[]>()
    cache.switchTo(A)
    const req = { workspaceId: cache.workspaceId, generation: cache.generation }
    cache.put('accounts', ['A-hesap'], req)
    expect(cache.get('accounts')).toEqual(['A-hesap'])
    const inflight = { workspaceId: cache.workspaceId, generation: cache.generation }
    cache.switchTo(B)
    expect(cache.get('accounts')).toBeUndefined()
    expect(cache.size()).toBe(0)
    expect(cache.put('accounts', ['A-geç-yanıt'], inflight)).toBe(false)
    expect(cache.get('accounts')).toBeUndefined()
  })

  it('T20 Reviewer NaHaber kurumsal hesaplarını göremez', async () => {
    // Faz 04B: kapı kaydı ve ortam bayrağı olmadan inceleme alanı hiç açılmaz.
    expect(await rolesOf('reviewer1')).toEqual({})
    await db.collection(Collections.SOCIAL_REVIEWER_ACCESS).doc(R).set({ workspaceId: R, enabled: true, publishing: false, userIds: ['reviewer1'], accountIds: [], dailyPerAccount: 5, until: T0 + 90 * 86_400_000 })
    expect(await rolesOf('reviewer1')).toEqual({})
    vi.stubEnv('SOCIAL_REVIEWER_ACCESS', 'true')
    const rv = actor('reviewer1', await rolesOf('reviewer1'))
    expect(Object.keys(rv.workspaceRoles ?? {})).toEqual([R])
    for (const o of [CORPORATE, PROVINCE, own(A), own(B)]) {
      expect(canViewAccount(rv, o)).toBe(false)
      expect(canPublishToAccount(rv, o)).toBe(false)
    }
    expect(canViewAccount(rv, own(R))).toBe(true)
    expect((await authorizeCore(db, 'reviewer1', NAHABER_WORKSPACE_ID, 'accounts:view', T0)).ok).toBe(false)
    // Reviewer workspace is test-only and time-boxed; access ends at expiry.
    const wsDoc = (await db.collection(Collections.SOCIAL_WORKSPACES).doc(R).get()).data() as { isTest: boolean; expiresAt: number }
    expect(wsDoc.isTest).toBe(true)
    expect(await rolesOf('reviewer1', wsDoc.expiresAt + 1)).toEqual({})
  })

  it('T21 İşçi başka kiracının tokenıyla çalışamaz', () => {
    expect(workerTargetCheck({ jobWorkspaceId: A, account: { id: 'instagram_2002', ownership: own(B) } }).ok).toBe(false)
    expect(workerTargetCheck({ ruleOwnerships: [own(A)], account: { id: 'instagram_2002', ownership: own(B) } }).ok).toBe(false)
    expect(workerTargetCheck({ ruleOwnerships: [{ citySlug: null, publisherId: null }], account: { id: 'instagram_2002', ownership: own(B) } }).ok).toBe(false)
    expect(workerTargetCheck({ ruleOwnerships: [own(B)], account: { id: 'instagram_2002', ownership: own(B) } })).toEqual({ ok: true, workspaceId: B })
    // Corporate behaviour unchanged: province rule on a province account.
    expect(workerTargetCheck({ ruleOwnerships: [PROVINCE], account: { id: 'instagram_4004', ownership: PROVINCE } })).toEqual({ ok: true, workspaceId: NAHABER_WORKSPACE_ID })
  })

  it('T22 Webhook yanlış workspace\'e yazılmaz', () => {
    const resolve = (a: { id: string; ownership: Record<string, unknown> }) => effectiveWorkspaceId(a)
    expect(routeWebhookEntry({ platform: 'instagram', externalId: '2002', account: { id: 'instagram_2002', ownership: own(B) as never }, resolveWorkspace: resolve })).toEqual({ ok: true, accountId: 'instagram_2002', workspaceId: B })
    expect(routeWebhookEntry({ platform: 'instagram', externalId: '9999', account: null, resolveWorkspace: resolve })).toEqual({ ok: false, reason: 'unknown_account' })
    // Payload id must equal the loaded account (no substitution).
    expect(routeWebhookEntry({ platform: 'instagram', externalId: '1001', account: { id: 'instagram_2002', ownership: own(B) as never }, resolveWorkspace: resolve })).toEqual({ ok: false, reason: 'unknown_account' })
    // Ambiguous ownership → review, not written anywhere.
    expect(routeWebhookEntry({ platform: 'instagram', externalId: '7007', account: { id: 'instagram_7007', ownership: { citySlug: 'atlantis' } }, resolveWorkspace: resolve })).toEqual({ ok: false, reason: 'workspace_unresolved' })
  })

  it('T23 Veri silme talebi ilgisiz hesapları etkilemez', () => {
    const matched = ['instagram_2002', 'instagram_7007', 'instagram_gone']
    const ws = new Map<string, string | null | 'gone'>([
      ['instagram_2002', B],
      ['instagram_7007', null],
      ['instagram_gone', 'gone'],
    ])
    const p = partitionForCompliance(matched, ws)
    expect(p.act).toEqual(matched)
    expect(p.review).toEqual(['instagram_7007'])
    expect(p.workspaces).toEqual([B])
    // Accounts that were not matched by the platform user id are never in the list.
    expect(p.act).not.toContain('instagram_1001')
  })

  it('T24 AI veri aktarımı kiracı sınırını aşmaz; yeni workspace\'te varsayılan kapalı', async () => {
    const wsA = (await db.collection(Collections.SOCIAL_WORKSPACES).doc(A).get()).data() as { settings: never }
    expect(workspaceAiDecision(A, wsA.settings, ['gemini'])).toEqual({ allowed: false, reason: 'workspace_ai_off' })
    const on = { aiMessageProcessing: true, aiAllowedProviders: ['gemini'], aiDpaAccepted: true, aiPolicyUpdatedBy: 'ownerA', aiPolicyUpdatedAt: T0, allowSupportAccess: false, inviteDomain: null, requirePublishApproval: false, timezone: 'Europe/Istanbul' }
    expect(workspaceAiDecision(A, on, ['gemini', 'groq'])).toEqual({ allowed: true, providers: ['gemini'] })
    expect(workspaceAiDecision(A, { ...on, aiDpaAccepted: false }, ['gemini'])).toMatchObject({ allowed: false, reason: 'workspace_dpa_missing' })
    expect(workspaceAiDecision(A, { ...on, aiAllowedProviders: ['openrouter'] }, ['gemini'])).toMatchObject({ allowed: false, reason: 'no_common_provider' })
    expect(workspaceAiDecision(null, on, ['gemini'])).toMatchObject({ allowed: false })
    // NaHaber corporate keeps the K40 platform policy (behaviour unchanged).
    expect(workspaceAiDecision(NAHABER_WORKSPACE_ID, null, ['gemini'])).toEqual({ allowed: true, providers: ['gemini'] })
  })
})

describe('Faz 02 üyelik kuralları', () => {
  it('son sahip kaldırılamaz veya düşürülemez', async () => {
    expect(await changeMember(db, { workspaceId: A, actorUid: 'ownerA', actorRole: 'WORKSPACE_OWNER', targetUid: 'ownerA', change: { status: 'removed' } }, T0)).toMatchObject({ ok: false, code: 'last_owner' })
    await addMember(A, 'owner2', 'WORKSPACE_OWNER')
    expect((await changeMember(db, { workspaceId: A, actorUid: 'ownerA', actorRole: 'WORKSPACE_OWNER', targetUid: 'owner2', change: { status: 'removed' } }, T0)).ok).toBe(true)
  })

  it('davet alan adı kısıtı ve e-posta biçimi uygulanır', async () => {
    expect(await createInvitation(db, { workspaceId: A, email: 'x@baska.test', role: 'VIEWER', actorUid: 'ownerA', actorRole: 'WORKSPACE_OWNER', inviteDomain: 'ajans.test' }, T0)).toMatchObject({ ok: false, code: 'domain_mismatch' })
    expect(await createInvitation(db, { workspaceId: A, email: 'bozuk', role: 'VIEWER', actorUid: 'ownerA', actorRole: 'WORKSPACE_OWNER', inviteDomain: null }, T0)).toMatchObject({ ok: false, code: 'invalid_email' })
  })

  it('denetim kaydı her değişiklikte yazılır ve token içermez', async () => {
    const inv = await createInvitation(db, { workspaceId: A, email: 'y@ornek.test', role: 'ANALYST', actorUid: 'ownerA', actorRole: 'WORKSPACE_OWNER', inviteDomain: null }, T0)
    if (!inv.ok) throw new Error('inv')
    const audit = db.docs(Collections.SOCIAL_WORKSPACE_AUDIT).map((d) => d.data)
    expect(audit.some((e) => e.action === 'invite.create' && e.workspaceId === A)).toBe(true)
    expect(JSON.stringify(audit)).not.toContain(inv.token)
  })
})
