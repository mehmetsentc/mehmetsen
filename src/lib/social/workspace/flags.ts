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
 */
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

/** Bayrak kapalıyken hiçbir alan (test alanı dahil) platforma gönderemez. */
export function publishOpen(ws: { isTest: boolean }): boolean {
  return isWorkspacePublishingEnabled() && (ws.isTest || isWorkspaceOnboardingEnabled())
}
