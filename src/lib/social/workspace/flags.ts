/**
 * Faz 02 feature flags. Both default OFF: production behaviour is unchanged
 * until the owner turns them on (no migration, no new data).
 *
 *   SOCIAL_WORKSPACES_ENABLED   explicit workspaces, memberships, invitations,
 *                               brands and the workspace UI/API.
 *   SOCIAL_WORKSPACE_ONBOARDING external customer self-service (create own
 *                               workspace). Stays OFF until public launch —
 *                               in Faz 02 only a platform super admin creates
 *                               workspaces.
 *   SOCIAL_WORKSPACE_PUBLISHING müşteri içeriğinin platforma GERÇEKTEN gönderilmesi
 *                               (Faz 03.1). Diğer bayraklar açık olsa da ayrıca açılmalıdır.
 *   SOCIAL_TIKTOK_CUSTOMER_PUBLISHING müşteri alanlarında TikTok'a video. TikTok uygulaması
 *                               incelemeden geçene kadar KAPALI kalır; tek başına yayın açmaz,
 *                               yukarıdaki yayın bayrakları da gerekir.
 *   SOCIAL_REVIEWER_ACCESS      yalnız izin listesindeki inceleyici (bkz. reviewerGate.ts).
 *                               Diğer bayraklar kapalıyken de çalışır; onları açmaz.
 */
import { isReviewerAccessEnabled, type ReviewerGate } from './reviewerGate'

const on = (v: string | undefined) => ['1', 'true', 'yes', 'on'].includes((v ?? '').trim().toLowerCase())

export function isWorkspacesEnabled(): boolean {
  return on(process.env.SOCIAL_WORKSPACES_ENABLED)
}

export function isWorkspaceOnboardingEnabled(): boolean {
  return isWorkspacesEnabled() && on(process.env.SOCIAL_WORKSPACE_ONBOARDING)
}

export function isWorkspacePublishingEnabled(): boolean {
  return isWorkspacesEnabled() && on(process.env.SOCIAL_WORKSPACE_PUBLISHING)
}

/** Kapalıyken TikTok müşteri panelinde bugünkü gibi yalnız bağlanabilir, yayınlanamaz. */
export function isTikTokCustomerPublishingEnabled(): boolean {
  return isWorkspacesEnabled() && on(process.env.SOCIAL_TIKTOK_CUSTOMER_PUBLISHING)
}

/** Social Studio yolu var mı? Kimin gireceğini requireWorkspace ve kapı belirler. */
export function isStudioReachable(): boolean {
  return isWorkspacesEnabled() || isReviewerAccessEnabled()
}

/** Çalışan turu gerekli mi? */
export function isAnyWorkspacePublishingPossible(): boolean {
  return isWorkspacePublishingEnabled() || isReviewerAccessEnabled()
}

/**
 * Bayrak kapalıyken hiçbir alan (test alanı dahil) platforma gönderemez. İnceleme alanı
 * genel yayın bayrağına değil, yalnız kendi kapısına bakar.
 */
export function publishOpen(ws: { isTest: boolean; kind?: string }, gate: ReviewerGate | null = null): boolean {
  if (ws.kind === 'reviewer') return ws.isTest && !!gate && gate.publishing
  return isWorkspacePublishingEnabled() && (ws.isTest || isWorkspaceOnboardingEnabled())
}
