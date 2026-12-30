/**
 * Provider adapter'ları: registry'deki her `available`/`limited` hesap işlemini
 * MEVCUT servise bağlar. Burada yeni OAuth, yayın ya da token kodu yazılmaz.
 * WhatsApp ve X için adapter yoktur (registry `planned`).
 */
import 'server-only'
import type { SocialActor } from '../accounts/access'
import type { SocialAccountPlatform } from '../accounts/types'
import { handleOAuthCallback, listSelectablePages, selectFacebookPage, startConnection } from '../accounts/connect/flows'
import { checkAccountConnection } from '../accounts/connectionCheck'
import { refreshDueTokens } from '../accounts/tokenRefresh'
import { disconnectAccountForActor } from '../actorSocial'
import { getPlatformConfigStatus } from '../accounts/connect/oauthConfig'
import { absentFromFeed, isCustomerPublishPlatform, lookPost, manageCustomerPost, publishCustomerPost, readPost, reconcileCustomerPost } from './customerPublish'
import { absentCustomerTikTok, lookCustomerTikTok, manageCustomerTikTok, publishCustomerTikTok, readCustomerTikTok, reconcileCustomerTikTok } from './customerTikTok'
import { connectablePlatform, customerPublishSpec, type CustomerPublishSpec, type ProviderId } from './registry'
import { isTikTokCustomerPublishingEnabled } from '../workspace/flags'

export interface ProviderAdapter {
  platform: SocialAccountPlatform
  configured(): boolean
  start(input: { actor: SocialActor; workspaceId: string; reconnectAccountId?: string | null }): ReturnType<typeof startConnection>
  callback: typeof handleOAuthCallback
  /** Yalnız Facebook: girişten sonra sayfa listesi ve seçim. */
  selection: { list: typeof listSelectablePages; select: typeof selectFacebookPage } | null
  check: typeof checkAccountConnection
  /** Ortak zamanlanmış yenileme turu (Instagram, Threads). TikTok ve YouTube anahtarı kullanım anında yenilenir. */
  refreshDue: typeof refreshDueTokens
  disconnect: typeof disconnectAccountForActor
  /** Müşteri yayını. Registry türleri + platform çağrıları; null = bu platformda yok. */
  customer: { spec: CustomerPublishSpec; publish: typeof publishCustomerPost; read: typeof readPost; look: typeof lookPost; absent: typeof absentFromFeed; manage: typeof manageCustomerPost; reconcile: typeof reconcileCustomerPost } | null
}

function customerAdapter(id: ProviderId, platform: SocialAccountPlatform): ProviderAdapter['customer'] {
  const spec = customerPublishSpec(id, isTikTokCustomerPublishingEnabled())
  if (!spec) return null
  if (platform === 'tiktok') return { spec, publish: publishCustomerTikTok, read: readCustomerTikTok, look: lookCustomerTikTok, absent: absentCustomerTikTok, manage: manageCustomerTikTok, reconcile: reconcileCustomerTikTok }
  return isCustomerPublishPlatform(platform) ? { spec, publish: publishCustomerPost, read: readPost, look: lookPost, absent: absentFromFeed, manage: manageCustomerPost, reconcile: reconcileCustomerPost } : null
}

export function providerAdapter(id: ProviderId): ProviderAdapter | null {
  const platform = connectablePlatform(id)
  if (!platform) return null
  return {
    platform,
    configured: () => getPlatformConfigStatus(platform).ready,
    start: ({ actor, workspaceId, reconnectAccountId }) =>
      startConnection({
        actor,
        platform,
        ownership: { kind: 'workspace', workspaceId },
        reconnectAccountId: reconnectAccountId ?? null,
        returnTo: 'studio',
      }),
    callback: handleOAuthCallback,
    selection: platform === 'facebook' ? { list: listSelectablePages, select: selectFacebookPage } : null,
    check: checkAccountConnection,
    refreshDue: refreshDueTokens,
    disconnect: disconnectAccountForActor,
    customer: customerAdapter(id, platform),
  }
}
