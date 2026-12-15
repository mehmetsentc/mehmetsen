/**
 * Müşteriye dönen hesap görünümü. Beyaz liste: `connectedBy`, sahiplik kimlikleri,
 * ham hata ve anahtar alanları çıkmaz.
 */
import { accountCapabilities, type CapabilityRow } from '../accounts/capabilityMatrix'
import { toPublicSocialAccount, type SocialAccount, type SocialAccountPlatform, type SocialConnectionMethod } from '../accounts/types'
import { connectionState, tokenHealth, type ConnectionState, type TokenHealth } from '../providers/health'

export interface StudioAccount {
  id: string
  platform: SocialAccountPlatform
  displayName: string
  username: string | null
  connection: ConnectionState
  token: TokenHealth
  tokenExpiresAt: number | null
  statusReason: string | null
  connectedAt: number | null
  checkedAt: number | null
  publishReady: boolean
}

export interface StudioAccountDetail extends StudioAccount {
  externalId: string
  method: SocialConnectionMethod
  grantedPermissions: string[] | null
  requiredPermissions: readonly string[]
  permissionsVerifiedAt: number | null
  capabilities: CapabilityRow[]
}

export function toStudioAccount(a: SocialAccount, now: number): StudioAccount {
  const token = tokenHealth(a, now)
  const pub = toPublicSocialAccount(a)
  return {
    id: a.id,
    platform: a.platform,
    displayName: a.displayName,
    username: a.username,
    connection: connectionState(a),
    token,
    tokenExpiresAt: a.tokenExpiresAt,
    statusReason: a.statusReason,
    connectedAt: a.connectedAt,
    checkedAt: a.connectionCheckedAt ?? null,
    publishReady: a.status === 'active' && token !== 'expired' && pub.publishPermission === 'verified',
  }
}

export function toStudioAccountDetail(a: SocialAccount, now: number): StudioAccountDetail {
  const pub = toPublicSocialAccount(a)
  return {
    ...toStudioAccount(a, now),
    externalId: a.externalId,
    method: a.connectionMethod,
    grantedPermissions: pub.grantedPermissions,
    requiredPermissions: pub.requiredPermissions,
    permissionsVerifiedAt: pub.permissionsVerifiedAt,
    capabilities: accountCapabilities(pub),
  }
}
