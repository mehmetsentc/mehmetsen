/**
 * Workspace AI message-privacy policy (Faz 02 §19). Pure.
 *
 * Layering (the stricter wins, never the looser):
 *   1. Platform policy (K40, inbox/aiPolicy.ts): env switches, provider allow-list,
 *      DM off by default, background comment processing off by default.
 *   2. Workspace policy:
 *      - NaHaber corporate / publisher / personal (legacy kinds) → the platform
 *        policy as today (behaviour unchanged).
 *      - explicit customer workspace → OFF by default. Allowed only when the
 *        owner enabled `aiMessageProcessing`, accepted the data-processing
 *        terms, and the provider is in BOTH the workspace and platform lists.
 *   Gemini being the platform default is NOT treated as legal approval for
 *   customer data.
 *
 * Isolation: one draft call receives only ONE item of ONE account (text +
 * that conversation's history). There is no shared conversation memory or
 * cross-workspace cache in the inbox AI path; the router's cohortKey is a
 * redacted 64-char prefix used only for provider routing.
 */
import { NAHABER_WORKSPACE_ID, type WorkspaceSecuritySettings } from './types'

export function isLegacyWorkspaceId(id: string | null | undefined): boolean {
  return !!id && (id === NAHABER_WORKSPACE_ID || id.startsWith('ws_pub_') || id.startsWith('ws_usr_'))
}

export type WorkspaceAiDecision =
  | { allowed: true; providers: string[] }
  | { allowed: false; reason: 'workspace_unknown' | 'workspace_ai_off' | 'workspace_dpa_missing' | 'no_common_provider' }

export function workspaceAiDecision(
  workspaceId: string | null,
  settings: WorkspaceSecuritySettings | null,
  platformProviders: readonly string[],
): WorkspaceAiDecision {
  if (!workspaceId) return { allowed: false, reason: 'workspace_unknown' }
  if (isLegacyWorkspaceId(workspaceId)) return { allowed: true, providers: [...platformProviders] }
  if (!settings || !settings.aiMessageProcessing) return { allowed: false, reason: 'workspace_ai_off' }
  if (!settings.aiDpaAccepted) return { allowed: false, reason: 'workspace_dpa_missing' }
  const common = platformProviders.filter((p) => settings.aiAllowedProviders.includes(p))
  if (common.length === 0) return { allowed: false, reason: 'no_common_provider' }
  return { allowed: true, providers: common }
}
