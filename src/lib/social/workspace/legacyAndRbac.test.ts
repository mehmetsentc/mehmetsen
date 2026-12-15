import { describe, expect, it } from 'vitest'
import { classifyLegacyAccount, summarize } from './legacyClassification'
import { canActOnMember, canGrantRole, roleAllows, WORKSPACE_PERMISSIONS, WORKSPACE_ROLE_PERMISSIONS } from './permissions'
import { WORKSPACE_ROLES } from './types'
import { ownershipKind, normalizeOwnership } from '../accounts/types'
import { canViewAccount, type SocialActor } from '../accounts/access'

describe('eski hesap sınıflandırması (workspaceId yoksa NaHaber varsayılmaz)', () => {
  it('central=true → NaHaber kurumsal, kanıtla', () => {
    const r = classifyLegacyAccount({ id: 'facebook_1', ownership: { central: true, citySlug: null, publisherId: null }, connectionMethod: 'page', displayName: 'NaHaber Spor' })
    expect(r).toMatchObject({ state: 'corporate_verified', proposedWorkspaceId: 'ws_nahaber', risk: 'low', update: { workspaceId: 'ws_nahaber' } })
  })
  it('81 il içinden citySlug → NaHaber kurumsal', () => {
    expect(classifyLegacyAccount({ id: 'instagram_2', ownership: { citySlug: 'burdur' } }).proposedWorkspaceId).toBe('ws_nahaber')
  })
  it('bilinmeyen il, boş sahiplik, çift sahiplik → karantina', () => {
    expect(classifyLegacyAccount({ id: 'x_1', ownership: { citySlug: 'atlantis' } }).state).toBe('quarantine')
    expect(classifyLegacyAccount({ id: 'x_2', ownership: {} }).state).toBe('quarantine')
    expect(classifyLegacyAccount({ id: 'x_3' }).state).toBe('quarantine')
    expect(classifyLegacyAccount({ id: 'x_4', ownership: { central: true, publisherId: 'p1' } }).state).toBe('quarantine')
  })
  it('yayıncı / kişisel hesaplar kendi alanlarına gider, NaHaber\'e değil', () => {
    expect(classifyLegacyAccount({ id: 'a', ownership: { publisherId: 'p1' } }).proposedWorkspaceId).toBe('ws_pub_p1')
    expect(classifyLegacyAccount({ id: 'b', ownership: { ownerUid: 'u1' } }).proposedWorkspaceId).toBe('ws_usr_u1')
  })
  it('çelişkili workspaceId → karantina; tutarlı olan → already_assigned', () => {
    expect(classifyLegacyAccount({ id: 'a', ownership: { central: true }, workspaceId: 'ws_pub_x' }).state).toBe('quarantine')
    expect(classifyLegacyAccount({ id: 'a', ownership: { central: true }, workspaceId: 'ws_nahaber' }).state).toBe('already_assigned')
    expect(classifyLegacyAccount({ id: 'a', ownership: { workspaceId: 'ws_test_a' } }).state).toBe('already_assigned')
  })
  it('NaHaber markası olmayan kurumsal hesap → sahip teyidi', () => {
    const r = classifyLegacyAccount({ id: 'instagram_7', ownership: { central: true }, displayName: 'Ortak Radyo' })
    expect(r).toMatchObject({ state: 'corporate_verified', needsOwnerConfirmation: true, risk: 'medium' })
  })
  it('legacy bağlantı orta risk; çıktıda token alanı yok', () => {
    const r = classifyLegacyAccount({ id: 'facebook_9', ownership: { central: true }, connectionMethod: 'legacy' })
    expect(r.risk).toBe('medium')
    expect(JSON.stringify(r)).not.toMatch(/token|secret/i)
  })
  it('özet sayıları tutarlı', () => {
    const s = summarize([
      classifyLegacyAccount({ id: '1', ownership: { central: true } }),
      classifyLegacyAccount({ id: '2', ownership: { citySlug: 'adana' } }),
      classifyLegacyAccount({ id: '3', ownership: {} }),
    ])
    expect(s).toMatchObject({ total: 3, updates: 2, byState: { corporate_verified: 2, quarantine: 1 } })
  })
})

describe('workspace sahipliği hesap modelinde', () => {
  it('workspaceId başka sahip alanıyla birlikte → sahiplik geçersiz', () => {
    expect(ownershipKind({ citySlug: null, publisherId: null, workspaceId: 'ws_a1b2' })).toBe('workspace')
    expect(ownershipKind({ citySlug: 'adana', publisherId: null, workspaceId: 'ws_a1b2' })).toBeNull()
    expect(normalizeOwnership({ citySlug: null, publisherId: null, workspaceId: 'ws_a1b2' })).toEqual({ citySlug: null, publisherId: null, workspaceId: 'ws_a1b2' })
  })
  it('merkez (platform) yöneticisi müşteri hesabını varsayılan olarak görmez', () => {
    const central: SocialActor = { uid: 'admin', central: true, provinces: [], publisherManage: [], publisherPublish: [], isStaff: true }
    expect(canViewAccount(central, { citySlug: null, publisherId: null, workspaceId: 'ws_a1b2' })).toBe(false)
    expect(canViewAccount(central, { citySlug: null, publisherId: null, central: true })).toBe(true)
  })
})

describe('rol / izin matrisi', () => {
  it('her rolün izinleri bilinen izinlerden oluşur', () => {
    for (const r of WORKSPACE_ROLES) for (const p of WORKSPACE_ROLE_PERMISSIONS[r]) expect(WORKSPACE_PERMISSIONS).toContain(p)
  })
  it('AI veri işleme izni yalnız sahipte', () => {
    expect(WORKSPACE_ROLES.filter((r) => roleAllows(r, 'ai:policy'))).toEqual(['WORKSPACE_OWNER'])
  })
  it('yayın izni yalnız owner/admin/SMM/approver', () => {
    expect(WORKSPACE_ROLES.filter((r) => roleAllows(r, 'content:publish')).sort()).toEqual(['APPROVER', 'SOCIAL_MEDIA_MANAGER', 'WORKSPACE_ADMIN', 'WORKSPACE_OWNER'])
  })
  it('kimse kendinden güçlü rol veremez', () => {
    expect(canGrantRole('WORKSPACE_ADMIN', 'WORKSPACE_OWNER')).toBe(false)
    expect(canGrantRole('WORKSPACE_ADMIN', 'SOCIAL_MEDIA_MANAGER')).toBe(true)
    expect(canGrantRole('SOCIAL_MEDIA_MANAGER', 'VIEWER')).toBe(false) // members:invite yok
    expect(canGrantRole('WORKSPACE_OWNER', 'WORKSPACE_OWNER')).toBe(true)
    expect(canActOnMember('WORKSPACE_ADMIN', 'WORKSPACE_OWNER')).toBe(false)
  })
})
