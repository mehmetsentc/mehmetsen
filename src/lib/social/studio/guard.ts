/**
 * Social Studio (müşteri) API koruması. `/api/admin` korumalarından bağımsızdır ve
 * onları gevşetmez: kimlik = aynı Firebase oturumu, yetki = YALNIZ açık çalışma
 * alanı üyeliği. CMS rolü burada hiçbir hak vermez.
 */
import 'server-only'
import { Collections } from '@/lib/firebase/collections'
import { parseSocialAccount, type SocialAccount } from '../accounts/types'
import { resolveSocialActorForUid } from '../accounts/actor'
import type { SocialActor } from '../accounts/access'
import { assertInWorkspace, requireWorkspace, wsJson } from '../workspace/guard'
import { isWorkspaceOnboardingEnabled } from '../workspace/flags'
import { REVIEWER_PLATFORMS, reviewerAccountAllowed } from '../workspace/reviewerGate'
import type { WorkspacePermission } from '../workspace/permissions'
import type { WorkspaceAccess } from '../workspace/authorize'
import { db } from '../workspace/routeKit'

export type AccountCtx = { params: Promise<{ workspaceId: string; accountId: string }> }

/**
 * Üyelik + izin + kayıt sahipliği. Başka alanın hesabı «yok» gibi yanıtlanır.
 * `actor`, mevcut servislerin (connect / disconnect) istediği kimliktir: yalnız bu
 * alanın rolünü taşır; kişinin CMS ya da diğer alanlardaki hakları aktarılmaz.
 */
export async function requireWorkspaceAccount(
  request: Request,
  workspaceId: string,
  accountId: string,
  permission: WorkspacePermission,
  options: { mutation: boolean },
): Promise<{ access: WorkspaceAccess; account: SocialAccount } | { response: Response }> {
  const g = await requireWorkspace(request, workspaceId, permission, options)
  if ('response' in g) return g
  const missing = { response: wsJson({ error: 'Hesap bulunamadı', code: 'not_found' }, 404) }
  if (!/^[a-z]+_[0-9A-Za-z_-]{1,64}$/.test(accountId)) return missing
  const snap = await db().collection(Collections.SOCIAL_ACCOUNTS).doc(accountId).get()
  const a = snap.exists ? parseSocialAccount(snap.id, snap.data()) : null
  const own = assertInWorkspace(a ? { workspaceId: a.ownership.workspaceId } : null, g.access.workspace.id)
  if (!own.ok || !a) return missing
  // İnceleme alanında platforma giden işlemler (kontrol, yeniden bağlama) yalnız izin listesindeki hesapla.
  if ((permission === 'accounts:health' || permission === 'accounts:connect') && !reviewerAccountAllowed(g.access.workspace, g.access.reviewer, a.id)) return { response: wsJson({ error: 'Bu hesap inceleme izin listesinde değil', code: 'account_not_allowlisted' }, 403) }
  return { access: g.access, account: a }
}

export async function workspaceActor(access: WorkspaceAccess): Promise<SocialActor | null> {
  // Güncel rol yeniden çözülür (üyelik bu arada kaldırıldıysa hak kalmaz).
  const full = await resolveSocialActorForUid(access.uid)
  const role = full?.workspaceRoles?.[access.workspace.id]
  if (!full || !role) return null
  return { uid: full.uid, central: false, provinces: [], publisherManage: [], publisherPublish: [], isStaff: false, workspaceRoles: { [access.workspace.id]: role } }
}

/**
 * Gerçek müşteri alanlarında hesap bağlama, herkese açık onboarding bayrağı
 * açılana kadar kapalıdır. Test / inceleme alanları yalnız bayraklı ortamda vardır.
 */
export function connectGate(access: WorkspaceAccess, provider?: string): Response | null {
  if (access.workspace.kind === 'reviewer') {
    if (access.reviewer && (!provider || (REVIEWER_PLATFORMS as readonly string[]).includes(provider))) return null
    return wsJson({ error: 'Bu platform inceleme alanında kapalı', code: 'provider_not_available' }, 409)
  }
  if (access.workspace.isTest || isWorkspaceOnboardingEnabled()) return null
  return wsJson({ error: 'Hesap bağlama henüz açılmadı', code: 'public_onboarding_closed' }, 409)
}
