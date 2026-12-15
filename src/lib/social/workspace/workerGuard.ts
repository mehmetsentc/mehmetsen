/**
 * Worker isolation (Faz 02 §14). A queued job is NEVER authorised by its own
 * payload: right before the platform call the worker re-reads the account and
 * re-checks
 *   - the account still belongs to the workspace the job / rule was created for
 *     (an account moved, quarantined or re-owned → cancel, no publish);
 *   - for workspace-owned accounts the scheduling user is STILL an active
 *     member with content:publish (removed / suspended member → cancel);
 *   - connection status (handled by the existing automationBlocker).
 * Cancelled jobs are never retried automatically and never touch the ledger,
 * so duplicate-publish protection is unchanged.
 */
import { ownershipKind, type SocialAccountOwnership } from '../accounts/types'
import { effectiveWorkspaceId } from './legacyClassification'

export interface WorkerTargetInput {
  /** workspaceId stamped on the job when it was queued (optional, legacy jobs have none). */
  jobWorkspaceId?: string | null
  /** Ownership copied onto the rule(s) at creation (automation jobs). */
  ruleOwnerships?: SocialAccountOwnership[]
  account: { id: string; ownership: SocialAccountOwnership }
}

export type WorkerTargetResult = { ok: true; workspaceId: string } | { ok: false; code: 'workspace_mismatch' | 'workspace_unknown'; message: string }

export function accountWorkspaceOf(account: { id: string; ownership: SocialAccountOwnership }): string | null {
  return effectiveWorkspaceId({ id: account.id, ownership: account.ownership })
}

export function workerTargetCheck(input: WorkerTargetInput): WorkerTargetResult {
  const ws = accountWorkspaceOf(input.account)
  if (!ws) return { ok: false, code: 'workspace_unknown', message: 'Hesabın çalışma alanı doğrulanamadı — yayın yapılmadı' }
  if (input.jobWorkspaceId && input.jobWorkspaceId !== ws) {
    return { ok: false, code: 'workspace_mismatch', message: 'Görev başka bir çalışma alanına ait — yayın yapılmadı' }
  }
  for (const o of input.ruleOwnerships ?? []) {
    // Pre-ownership legacy rules (no owner fields) keep today's behaviour on
    // corporate/publisher/personal accounts; a workspace account never accepts them.
    if (!ownershipKind(o)) {
      if (isWorkspaceOwned(input.account.ownership)) return { ok: false, code: 'workspace_mismatch', message: 'Kural çalışma alanına bağlı değil — yayın yapılmadı' }
      continue
    }
    const ruleWs = effectiveWorkspaceId({ id: input.account.id, ownership: o })
    if (ruleWs !== ws) return { ok: false, code: 'workspace_mismatch', message: 'Kural başka bir çalışma alanına ait — yayın yapılmadı' }
  }
  return { ok: true, workspaceId: ws }
}

export function isWorkspaceOwned(o: SocialAccountOwnership): boolean {
  return ownershipKind(o) === 'workspace'
}
