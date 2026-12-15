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
import { connectablePlatform, type ProviderId } from './registry'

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
  }
}
