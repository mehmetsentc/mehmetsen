/**
 * Legacy account → workspace migration engine (Faz 02 §23). db-injected.
 *
 * Modes:
 *   inventory  counts + per-record ownership (read-only)
 *   dry-run    classification + planned updates (read-only, NO writes)
 *   validate   re-checks a plan against current data (read-only)
 *   apply      writes ONLY top-level `workspaceId` + `workspaceMigration`
 *              on records classified with evidence; quarantined records are
 *              never touched. Idempotent (already-set records are skipped),
 *              resumable (batches; re-run continues), needs explicit confirm.
 *   verify     every applied record's workspaceId equals its classification
 *   rollback   removes workspaceId/workspaceMigration written by ONE runId
 *
 * What is NOT changed: `ownership` (all existing access checks keep reading
 * it), tokens / secrets (never read), status, rules, ledger. No re-authorisation
 * is needed for any account.
 */
import { Collections } from '@/lib/firebase/collections'
import { classifyLegacyAccount, summarize, type ClassificationResult, type DryRunSummary } from './legacyClassification'
import type { Db } from './store'

export const MIGRATION_FIELDS = ['platform', 'externalId', 'status', 'connectionMethod', 'connectedBy', 'workspaceId', 'ownership', 'workspaceMigration', 'displayName', 'username'] as const

export interface PlanRow extends ClassificationResult {
  /** non-secret display only */
  status: string | null
}

export async function loadAccountsForMigration(db: Db, limit = 1000): Promise<Array<{ id: string; data: Record<string, unknown> }>> {
  // Field mask: never reads token-like fields (they live in socialAccountSecrets anyway).
  const snap = await db.collection(Collections.SOCIAL_ACCOUNTS).select(...MIGRATION_FIELDS).limit(limit).get()
  return snap.docs.map((d: { id: string; data: () => Record<string, unknown> }) => ({ id: d.id, data: d.data() }))
}

export function planFrom(rows: Array<{ id: string; data: Record<string, unknown> }>): { rows: PlanRow[]; summary: DryRunSummary } {
  const out = rows.map((r) => ({
    ...classifyLegacyAccount({ id: r.id, ...r.data }),
    status: typeof r.data.status === 'string' ? r.data.status : null,
  }))
  return { rows: out, summary: summarize(out) }
}

export async function dryRun(db: Db) {
  return planFrom(await loadAccountsForMigration(db))
}

export interface ApplyResult {
  runId: string
  written: number
  skippedAlreadySet: number
  skippedQuarantine: number
  skippedNeedsConfirmation: number
  changedSincePlan: number
}

/**
 * Apply. `confirmRunId` must equal `runId` (two-man rule from the CLI).
 * Each record is updated in its own transaction that re-classifies the CURRENT
 * data — if ownership changed since the plan, the record is skipped.
 */
export async function applyPlan(
  db: Db,
  input: { runId: string; confirmRunId: string; actor: string; maxWrites?: number; ownerConfirmedIds?: string[] },
  now = Date.now(),
): Promise<ApplyResult> {
  if (!/^mig_[a-z0-9_-]{6,40}$/.test(input.runId) || input.confirmRunId !== input.runId) throw new Error('confirm_mismatch')
  const { rows } = planFrom(await loadAccountsForMigration(db))
  const result: ApplyResult = { runId: input.runId, written: 0, skippedAlreadySet: 0, skippedQuarantine: 0, skippedNeedsConfirmation: 0, changedSincePlan: 0 }
  const confirmed = new Set(input.ownerConfirmedIds ?? [])
  for (const row of rows) {
    if (row.state === 'quarantine') {
      result.skippedQuarantine++
      continue
    }
    if (!row.update) {
      result.skippedAlreadySet++
      continue
    }
    if (row.needsOwnerConfirmation && !confirmed.has(row.accountId)) {
      result.skippedNeedsConfirmation++
      continue
    }
    if (input.maxWrites !== undefined && result.written >= input.maxWrites) break
    const ref = db.collection(Collections.SOCIAL_ACCOUNTS).doc(row.accountId)
    const outcome = await db.runTransaction(async (tx: Db) => {
      const snap = await tx.get(ref)
      if (!snap.exists) return 'changed'
      const current = classifyLegacyAccount({ id: snap.id, ...(snap.data() as Record<string, unknown>) })
      if (current.state === 'already_assigned') return 'already'
      if (!current.update || current.update.workspaceId !== row.update!.workspaceId) return 'changed'
      tx.update(ref, {
        workspaceId: current.update.workspaceId,
        workspaceMigration: { runId: input.runId, at: now, by: input.actor, evidence: current.evidence.join(', ') },
      })
      return 'written'
    })
    if (outcome === 'written') result.written++
    else if (outcome === 'already') result.skippedAlreadySet++
    else result.changedSincePlan++
  }
  return result
}

export async function verify(db: Db): Promise<{ ok: boolean; checked: number; mismatches: Array<{ accountId: string; reason: string }> }> {
  const rows = await loadAccountsForMigration(db)
  const mismatches: Array<{ accountId: string; reason: string }> = []
  let checked = 0
  for (const r of rows) {
    if (typeof r.data.workspaceId !== 'string') continue
    checked++
    const c = classifyLegacyAccount({ id: r.id, ...r.data })
    if (c.state !== 'already_assigned') mismatches.push({ accountId: r.id, reason: c.uncertainty ?? c.state })
  }
  return { ok: mismatches.length === 0, checked, mismatches }
}

export async function rollback(db: Db, input: { runId: string; confirmRunId: string }): Promise<{ reverted: number }> {
  if (input.confirmRunId !== input.runId) throw new Error('confirm_mismatch')
  const rows = await loadAccountsForMigration(db)
  let reverted = 0
  for (const r of rows) {
    const m = r.data.workspaceMigration as { runId?: unknown } | undefined
    if (!m || m.runId !== input.runId) continue
    const ref = db.collection(Collections.SOCIAL_ACCOUNTS).doc(r.id)
    // Admin SDK: FieldValue.delete(); FakeFirestore: null. Both leave ownership untouched.
    await ref.update({ workspaceId: deleteSentinel(), workspaceMigration: deleteSentinel() })
    reverted++
  }
  return { reverted }
}

let sentinel: () => unknown = () => null
/** CLI injects FieldValue.delete. */
export function setDeleteSentinel(fn: () => unknown) {
  sentinel = fn
}
function deleteSentinel() {
  return sentinel()
}

/** Markdown table without any secret-bearing field. */
export function planToMarkdown(rows: PlanRow[]): string {
  const head = '| Hesap ID | Platform | Durum | Mevcut sahiplik | Önerilen workspace | Kanıt | Güncelleme | Belirsizlik | Risk |\n|---|---|---|---|---|---|---|---|---|'
  const body = rows
    .map((r) => `| ${r.accountId} | ${r.platform ?? '-'} | ${r.status ?? '-'} | ${r.currentOwnership.kind}${r.currentOwnership.detail ? ` (${r.currentOwnership.detail})` : ''} | ${r.proposedWorkspaceId ?? '—'} | ${r.evidence.join(', ') || '—'} | ${r.update ? `workspaceId=${r.update.workspaceId}` : 'yok'} | ${r.uncertainty ?? '—'} | ${r.risk}${r.needsOwnerConfirmation ? ' · teyit' : ''} |`)
    .join('\n')
  return `${head}\n${body}`
}
