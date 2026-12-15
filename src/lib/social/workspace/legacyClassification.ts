/**
 * Legacy social account → workspace classification (Faz 02 §7, §23). Pure.
 *
 * A missing `workspaceId` NEVER means "NaHaber". A record is placed in the
 * corporate workspace only with positive evidence:
 *   - `ownership.central === true`                         (set by a central admin
 *                                                           at connect time), or
 *   - `ownership.citySlug` is one of the 81 canonical il slugs.
 * Publisher / personal ownership maps to the publisher / personal workspace.
 * Everything else (no owner fields, two owner kinds at once, unknown il slug,
 * explicit workspaceId that disagrees with ownership) is QUARANTINED for
 * manual review and is never moved automatically.
 *
 * Output never contains token values: the classifier reads only ownership,
 * platform, ids and status fields.
 */
import { PROVINCE_REGION_BY_SLUG } from '@/services/crawler/provinceRegions'
import { NAHABER_WORKSPACE_ID, isWorkspaceIdShape, personalWorkspaceId, publisherWorkspaceId } from './types'

export type RiskClass = 'low' | 'medium' | 'high'

export type ClassificationState =
  | 'already_assigned' // workspaceId present and consistent
  | 'corporate_verified'
  | 'publisher'
  | 'personal'
  | 'quarantine'

export interface LegacyAccountInput {
  id: string
  platform?: unknown
  externalId?: unknown
  status?: unknown
  connectionMethod?: unknown
  connectedBy?: unknown
  workspaceId?: unknown
  ownership?: unknown
  /** Display only — used for the brand-evidence check, never for access. */
  displayName?: unknown
  username?: unknown
}

export interface ClassificationResult {
  accountId: string
  platform: string | null
  currentOwnership: { kind: string; detail: string | null }
  currentWorkspaceId: string | null
  proposedWorkspaceId: string | null
  state: ClassificationState
  evidence: string[]
  update: { workspaceId: string } | null
  uncertainty: string | null
  risk: RiskClass
  /**
   * Corporate by ownership flag, but the account name carries no NaHaber brand
   * (e.g. a partner radio or a themed channel connected by a central admin).
   * Runtime access is unchanged; the migration APPLY skips it until the owner
   * confirms the id explicitly.
   */
  needsOwnerConfirmation: boolean
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)

export function isCanonicalProvinceSlug(slug: string | null): boolean {
  return !!slug && Object.prototype.hasOwnProperty.call(PROVINCE_REGION_BY_SLUG, slug)
}

export function classifyLegacyAccount(input: LegacyAccountInput): ClassificationResult {
  const own = (input.ownership && typeof input.ownership === 'object' ? input.ownership : {}) as Record<string, unknown>
  const ownerUid = str(own.ownerUid)
  const publisherId = str(own.publisherId)
  const citySlug = str(own.citySlug)
  const central = own.central === true
  const explicitWs = str(own.workspaceId) ?? str(input.workspaceId)
  const platform = str(input.platform)

  const kinds = [ownerUid ? 'user' : null, publisherId ? 'publisher' : null, central ? 'central' : null, citySlug && !central ? 'province' : null].filter(
    Boolean,
  ) as string[]

  const base = {
    accountId: input.id,
    platform,
    currentWorkspaceId: explicitWs,
    currentOwnership: {
      kind: kinds.length === 1 ? kinds[0] : kinds.length === 0 ? 'none' : 'conflict',
      detail: ownerUid ? 'kişisel' : publisherId ? `yayıncı ${publisherId}` : central ? 'merkez' : citySlug ? `il ${citySlug}` : null,
    },
  }

  const quarantine = (why: string, evidence: string[] = []): ClassificationResult => ({
    ...base,
    needsOwnerConfirmation: false,
    proposedWorkspaceId: null,
    state: 'quarantine',
    evidence,
    update: null,
    uncertainty: why,
    risk: 'high',
  })

  if (kinds.length === 0 && !explicitWs) return quarantine('Sahiplik alanı yok')
  if (kinds.length > 1) return quarantine(`Birden fazla sahip türü: ${kinds.join(', ')}`)

  let derived: { ws: string; state: ClassificationState; evidence: string[]; risk: RiskClass } | null = null
  if (ownerUid) derived = { ws: personalWorkspaceId(ownerUid), state: 'personal', evidence: ['ownership.ownerUid'], risk: 'low' }
  else if (publisherId) derived = { ws: publisherWorkspaceId(publisherId), state: 'publisher', evidence: ['ownership.publisherId'], risk: 'low' }
  else if (central) derived = { ws: NAHABER_WORKSPACE_ID, state: 'corporate_verified', evidence: ['ownership.central=true'], risk: 'low' }
  else if (citySlug) {
    if (!isCanonicalProvinceSlug(citySlug)) return quarantine(`Bilinmeyen il kodu: ${citySlug}`, ['ownership.citySlug'])
    derived = { ws: NAHABER_WORKSPACE_ID, state: 'corporate_verified', evidence: ['ownership.citySlug ∈ 81 il'], risk: 'low' }
  }

  if (explicitWs) {
    if (!isWorkspaceIdShape(explicitWs)) return quarantine('Geçersiz workspaceId biçimi', ['workspaceId'])
    if (!derived) {
      // Workspace-only ownership (Faz 02 customer accounts): consistent by construction.
      return { ...base, proposedWorkspaceId: explicitWs, state: 'already_assigned', evidence: ['workspaceId'], update: null, uncertainty: null, risk: 'low', needsOwnerConfirmation: false }
    }
    if (derived.ws !== explicitWs) return quarantine(`workspaceId (${explicitWs}) sahiplikle çelişiyor (${derived.ws})`, ['workspaceId', ...derived.evidence])
    return { ...base, proposedWorkspaceId: explicitWs, state: 'already_assigned', evidence: ['workspaceId', ...derived.evidence], update: null, uncertainty: null, risk: 'low', needsOwnerConfirmation: false }
  }

  if (!derived) return quarantine('Sahiplik türetilemedi')
  // Legacy (pre-OAuth) records carry a slightly higher risk: they were created by
  // the old Onyeditivi flow; ownership is still explicit, so they are not ambiguous.
  let risk: RiskClass = str(input.connectionMethod) === 'legacy' ? 'medium' : derived.risk
  const evidence = [...derived.evidence]
  let needsOwnerConfirmation = false
  let uncertainty: string | null = null
  if (derived.ws === NAHABER_WORKSPACE_ID) {
    const label = `${str(input.displayName) ?? ''} ${str(input.username) ?? ''}`
    if (/nahaber/i.test(label)) evidence.push('hesap adında NaHaber markası')
    else {
      needsOwnerConfirmation = true
      risk = 'medium'
      uncertainty = 'Hesap adında NaHaber markası yok — kurumsal sahiplik proje sahibince teyit edilmeli'
    }
  }
  return {
    ...base,
    proposedWorkspaceId: derived.ws,
    state: derived.state,
    evidence,
    update: { workspaceId: derived.ws },
    uncertainty,
    risk,
    needsOwnerConfirmation,
  }
}

/**
 * Effective workspace of an account at read time. Uses the same evidence rules,
 * so un-migrated legacy accounts keep working (backward compatible) while an
 * ambiguous one resolves to null → no workspace can see it.
 */
export function effectiveWorkspaceId(input: LegacyAccountInput): string | null {
  const r = classifyLegacyAccount(input)
  return r.state === 'quarantine' ? null : r.proposedWorkspaceId
}

export interface DryRunSummary {
  total: number
  byState: Record<ClassificationState, number>
  byWorkspace: Record<string, number>
  byRisk: Record<RiskClass, number>
  updates: number
  needsOwnerConfirmation: string[]
  quarantined: Array<{ accountId: string; reason: string }>
}

export function summarize(results: ClassificationResult[]): DryRunSummary {
  const byState: Record<ClassificationState, number> = { already_assigned: 0, corporate_verified: 0, publisher: 0, personal: 0, quarantine: 0 }
  const byRisk: Record<RiskClass, number> = { low: 0, medium: 0, high: 0 }
  const byWorkspace: Record<string, number> = {}
  for (const r of results) {
    byState[r.state] += 1
    byRisk[r.risk] += 1
    const k = r.proposedWorkspaceId ?? '(karantina)'
    byWorkspace[k] = (byWorkspace[k] ?? 0) + 1
  }
  return {
    total: results.length,
    byState,
    byWorkspace,
    byRisk,
    updates: results.filter((r) => r.update).length,
    needsOwnerConfirmation: results.filter((r) => r.needsOwnerConfirmation).map((r) => r.accountId),
    quarantined: results.filter((r) => r.state === 'quarantine').map((r) => ({ accountId: r.accountId, reason: r.uncertainty ?? '' })),
  }
}
