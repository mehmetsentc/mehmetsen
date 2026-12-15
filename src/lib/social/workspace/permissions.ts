/**
 * Workspace RBAC — action permissions per workspace role (Faz 02 §8).
 * Pure. Enforced on the server (guard.ts); UI visibility is never a control.
 *
 * Platform roles (PLATFORM_SUPER_ADMIN) are deliberately NOT in this table:
 * a platform operator gets workspace *metadata* (inventory, counts, health)
 * through platformView(), never message bodies, tokens or customer media,
 * unless a time-boxed, audited support grant exists (supportAccess.ts).
 */
import type { WorkspaceRole } from './types'

export const WORKSPACE_PERMISSIONS = [
  'workspace:view',
  'workspace:manage', // name, logo, kind-independent settings
  'workspace:settings', // security & data-processing settings
  'members:view',
  'members:invite',
  'members:remove',
  'members:role',
  'brands:view',
  'brands:manage',
  'accounts:view',
  'accounts:connect',
  'accounts:disconnect',
  'accounts:health',
  'content:draft',
  'content:approve',
  'content:publish',
  'content:schedule',
  'content:cancel',
  'inbox:read',
  'inbox:reply',
  'comments:read',
  'comments:moderate',
  'analytics:view',
  'reports:export',
  'automation:manage',
  'media:view',
  'media:upload',
  'media:delete',
  'compliance:request',
  'audit:view',
  'ai:policy',
] as const
export type WorkspacePermission = (typeof WORKSPACE_PERMISSIONS)[number]

const ALL = [...WORKSPACE_PERMISSIONS]

const READ_BASE: WorkspacePermission[] = ['workspace:view', 'brands:view', 'accounts:view', 'media:view']

export const WORKSPACE_ROLE_PERMISSIONS: Record<WorkspaceRole, readonly WorkspacePermission[]> = {
  WORKSPACE_OWNER: ALL,
  // Everything except deciding AI data processing (owner-only: legal impact).
  WORKSPACE_ADMIN: ALL.filter((p) => p !== 'ai:policy'),
  SOCIAL_MEDIA_MANAGER: [
    ...READ_BASE,
    'members:view',
    'accounts:connect',
    'accounts:disconnect',
    'accounts:health',
    'brands:manage',
    'content:draft',
    'content:approve',
    'content:publish',
    'content:schedule',
    'content:cancel',
    'inbox:read',
    'inbox:reply',
    'comments:read',
    'comments:moderate',
    'analytics:view',
    'reports:export',
    'automation:manage',
    'media:upload',
    'media:delete',
  ],
  CONTENT_EDITOR: [...READ_BASE, 'content:draft', 'content:schedule', 'media:upload', 'analytics:view'],
  APPROVER: [...READ_BASE, 'content:draft', 'content:approve', 'content:publish', 'content:cancel', 'analytics:view'],
  COMMUNITY_MANAGER: [...READ_BASE, 'inbox:read', 'inbox:reply', 'comments:read', 'comments:moderate', 'analytics:view'],
  ANALYST: [...READ_BASE, 'analytics:view', 'reports:export', 'accounts:health'],
  VIEWER: [...READ_BASE],
}

/** Rank for "no escalation" checks: lower number = more powerful. */
export const ROLE_RANK: Record<WorkspaceRole, number> = {
  WORKSPACE_OWNER: 0,
  WORKSPACE_ADMIN: 1,
  SOCIAL_MEDIA_MANAGER: 2,
  APPROVER: 3,
  COMMUNITY_MANAGER: 3,
  CONTENT_EDITOR: 4,
  ANALYST: 4,
  VIEWER: 5,
}

export function roleAllows(role: WorkspaceRole | null | undefined, permission: WorkspacePermission): boolean {
  if (!role) return false
  return WORKSPACE_ROLE_PERMISSIONS[role]?.includes(permission) ?? false
}

/**
 * May `actorRole` give `targetRole` to someone (invite or role change)?
 *   - needs members:invite / members:role;
 *   - nobody grants a role more powerful than their own;
 *   - only an owner creates another owner.
 */
export function canGrantRole(actorRole: WorkspaceRole | null | undefined, targetRole: WorkspaceRole): boolean {
  if (!actorRole) return false
  if (!roleAllows(actorRole, 'members:role') && !roleAllows(actorRole, 'members:invite')) return false
  if (targetRole === 'WORKSPACE_OWNER') return actorRole === 'WORKSPACE_OWNER'
  return ROLE_RANK[targetRole] >= ROLE_RANK[actorRole]
}

/**
 * May `actorRole` change / remove a member who currently has `memberRole`?
 * An admin cannot touch an owner; nobody edits a more powerful member.
 */
export function canActOnMember(actorRole: WorkspaceRole | null | undefined, memberRole: WorkspaceRole): boolean {
  if (!actorRole) return false
  if (memberRole === 'WORKSPACE_OWNER') return actorRole === 'WORKSPACE_OWNER'
  return ROLE_RANK[memberRole] >= ROLE_RANK[actorRole]
}

export const ROLE_LABELS_TR: Record<WorkspaceRole, string> = {
  WORKSPACE_OWNER: 'Sahip',
  WORKSPACE_ADMIN: 'Yönetici',
  SOCIAL_MEDIA_MANAGER: 'Sosyal medya yöneticisi',
  CONTENT_EDITOR: 'İçerik editörü',
  APPROVER: 'Onaylayıcı',
  COMMUNITY_MANAGER: 'Topluluk yöneticisi',
  ANALYST: 'Analist',
  VIEWER: 'İzleyici',
}

export const PERMISSION_LABELS_TR: Record<WorkspacePermission, string> = {
  'workspace:view': 'Çalışma alanını görme',
  'workspace:manage': 'Çalışma alanını yönetme',
  'workspace:settings': 'Güvenlik ve veri ayarları',
  'members:view': 'Üyeleri görme',
  'members:invite': 'Üye davet etme',
  'members:remove': 'Üye kaldırma',
  'members:role': 'Rol değiştirme',
  'brands:view': 'Markaları görme',
  'brands:manage': 'Marka yönetimi',
  'accounts:view': 'Hesapları görme',
  'accounts:connect': 'Hesap bağlama',
  'accounts:disconnect': 'Hesap kaldırma',
  'accounts:health': 'Hesap sağlık kontrolü',
  'content:draft': 'İçerik hazırlama',
  'content:approve': 'İçerik onaylama',
  'content:publish': 'İçerik yayınlama',
  'content:schedule': 'Zamanlama',
  'content:cancel': 'Yayın iptali',
  'inbox:read': 'Mesaj okuma',
  'inbox:reply': 'Mesaj yanıtlama',
  'comments:read': 'Yorum okuma',
  'comments:moderate': 'Yorum moderasyonu',
  'analytics:view': 'Analiz görme',
  'reports:export': 'Rapor dışa aktarma',
  'automation:manage': 'Otomasyon yönetimi',
  'media:view': 'Medya görme',
  'media:upload': 'Medya yükleme',
  'media:delete': 'Medya silme',
  'compliance:request': 'Veri silme talebi',
  'audit:view': 'Denetim kaydı',
  'ai:policy': 'AI veri işleme izni',
}
