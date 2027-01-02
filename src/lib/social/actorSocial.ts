/**
 * Actor-scoped social operations used by /api/social/* (every NaHaber user:
 * central admin, il yöneticisi, publisher member, normal user).
 *
 * Every function re-checks ownership server-side; nothing from the client
 * (owner, platform, scope) is trusted. Manual shares always carry an explicit
 * target — never the legacy Onyeditivi credentials.
 */
import 'server-only'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { canAccessContentScope, contentScopeOf } from '@/lib/cms/rbacScope'
import { loadSocialAccount } from './accounts/accountStore'
import { canManageAccount, canPublishToAccount, canViewAccount, ruleScopeProblem, type SocialActor } from './accounts/access'
import { listAccountsForActor } from './accounts/connect/flows'
import { supportedFormats, scopeFormats, targetBlocker, TARGET_BLOCKER_TEXT, type PublishFormat } from './accounts/capabilities'
import { ownershipKind, toPublicSocialAccount, type SocialAccount } from './accounts/types'
import { writeSocialAudit } from './accounts/audit'
import { CLAIM_TEXT } from './accounts/publishLedger'
import { TIKTOK_FAIL_REASON_TEXT, tiktokText } from './tiktokPublish'
import { socialEligibility } from './eligibility'
import { evaluateRuleConditions, newsFactsFrom, summarizeRule } from './automation/match'
import { createRule, deleteRule, getRule, listRules, setRuleEnabled, updateRule } from './automation/ruleStore'
import { listRecentJobs } from './automation/jobs'
import { manualTargetCheck } from './accounts/manualTargets'
import { parsePublishScope, readPublishScope } from './accounts/publishScope'
import type { AutomationRuleInput } from './automation/types'
import type { SocialPublishResult } from './types'
import { decisionsFromPublish, recordShareDecisions } from '@/lib/social/agent/store'

type Err = { ok: false; status: number; code: string; message: string }
const err = (status: number, code: string, message: string): Err => ({ ok: false, status, code, message })

async function accountForActor(actor: SocialActor, accountId: string, need: 'view' | 'publish' | 'manage'): Promise<SocialAccount | Err> {
  const loaded = await loadSocialAccount(accountId)
  if (loaded.state !== 'ok') return err(404, 'not_found', 'Hesap bulunamadı')
  const a = loaded.account
  const allowed = need === 'manage' ? canManageAccount(actor, a.ownership) : need === 'publish' ? canPublishToAccount(actor, a.ownership) : canViewAccount(actor, a.ownership)
  // Same answer for "missing" and "not yours": an account id reveals nothing.
  if (!allowed) return err(404, 'not_found', 'Hesap bulunamadı')
  return a
}

// ── Accounts ────────────────────────────────────────────────────────────────

export async function accountsForActor(actor: SocialActor) {
  const accounts = await listAccountsForActor(actor)
  const now = Date.now()
  return accounts.map((a) => {
    const pub = toPublicSocialAccount(a)
    return {
      ...pub,
      canManage: canManageAccount(actor, a.ownership),
      canPublish: canPublishToAccount(actor, a.ownership),
      formats: supportedFormats(a),
      publishScope: readPublishScope(a, scopeFormats(a)),
      // Connection ≠ publish permission ≠ automation: separate states.
      health: {
        connected: a.connectionMethod !== 'legacy',
        publishBlocker: (['post', 'story'] as PublishFormat[])
          .filter((f) => supportedFormats(a).includes(f))
          .map((f) => targetBlocker(pub, f, now))
          .find((b) => b) ?? null,
        tokenExpiresAt: a.tokenExpiresAt,
        tokenWarning: a.tokenExpiresAt !== null && a.tokenExpiresAt - now < 7 * 86_400_000,
      },
    }
  })
}

/**
 * «Yayın kapsamı ve izinler» — NaHaber-side manual publish scope. Account
 * managers only; an il yöneticisi can only choose their own il / ilçe.
 * Platform API permissions are untouched (they come from the platform).
 */
export async function setPublishScopeForActor(actor: SocialActor, accountId: string, raw: unknown) {
  const a = await accountForActor(actor, accountId, 'manage')
  if ('ok' in a) return a
  if (a.connectionMethod === 'legacy') return err(409, 'legacy', 'Eski bağlantının kapsamı düzenlenemez')
  const parsed = parsePublishScope(raw, scopeFormats(a))
  if (!parsed.ok) return err(400, 'invalid_scope', parsed.message)
  // Post scope: an il yöneticisi may only choose own il / ilçe. Story scope is
  // intentionally free (Görev 18: manual stories from all locations) — it does
  // not grant management of any other account.
  const problem = ruleScopeProblem(actor, a.ownership, { geo: parsed.value.geo, dailyLimit: 0 })
  if (problem) return err(403, 'scope_forbidden', problem)
  const rawStory = raw && typeof raw === 'object' ? (raw as Record<string, unknown>).storyGeo : undefined
  const current = readPublishScope(a, scopeFormats(a))
  if (rawStory === undefined) parsed.value.storyGeo = current.storyGeo
  const rawObj = raw as Record<string, unknown>
  if (rawObj.storyAllCategories === undefined && rawObj.storyCategoryIds === undefined) {
    parsed.value.storyAllCategories = current.storyAllCategories
    parsed.value.storyCategoryIds = current.storyCategoryIds
  }
  const before = readPublishScope(a, scopeFormats(a))
  const now = Date.now()
  const value = { ...parsed.value, updatedAt: now, updatedBy: actor.uid }
  await getAdminFirestore().collection(Collections.SOCIAL_ACCOUNTS).doc(a.id).update({ publishScope: value, updatedAt: now, updatedBy: actor.uid })
  await writeSocialAudit({
    actorId: actor.uid,
    action: 'social.account.scope',
    entityType: 'socialAccount',
    entityId: a.id,
    before: { geo: before.geo, storyGeo: before.storyGeo, allCategories: before.allCategories, categoryIds: before.categoryIds, storyAllCategories: before.storyAllCategories, storyCategoryIds: before.storyCategoryIds, formats: before.formats, manualAccess: before.manualAccess },
    after: { geo: value.geo, storyGeo: value.storyGeo, allCategories: value.allCategories, categoryIds: value.categoryIds, storyAllCategories: value.storyAllCategories, storyCategoryIds: value.storyCategoryIds, formats: value.formats, manualAccess: value.manualAccess },
  })
  return { ok: true as const, publishScope: value }
}

/**
 * «Bağlantıyı kaldır»: removes the platform access for this account.
 *   - the encrypted access token is deleted;
 *   - platform profile data (name, username, granted permissions, expiry) is
 *     cleared and the account becomes `disabled`;
 *   - its automation rules are switched off and queued jobs cancelled.
 * The account id, ownership and the publish ledger / audit history are kept
 * (they prevent duplicate posts and record what was published). Connecting
 * the same account again later goes through the platform login.
 */
export async function disconnectAccountForActor(actor: SocialActor, accountId: string) {
  const a = await accountForActor(actor, accountId, 'manage')
  if ('ok' in a) return a
  if (a.connectionMethod === 'legacy') return err(409, 'legacy', 'Eski bağlantı bu panelden kaldırılamaz')
  // TikTok: also withdraw the app's access at TikTok (best effort, before the token is deleted).
  const tiktokRevoke = a.platform === 'tiktok' ? await revokeTikTokForAccount(a.id) : null
  const db = getAdminFirestore()
  const now = Date.now()
  const accRef = db.collection(Collections.SOCIAL_ACCOUNTS).doc(a.id)
  const secRef = db.collection(Collections.SOCIAL_ACCOUNT_SECRETS).doc(a.id)
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(accRef)
    if (!snap.exists) return
    tx.delete(secRef)
    tx.update(accRef, {
      status: 'disabled',
      statusReason: 'Bağlantı kaldırıldı — yeniden kullanmak için platform girişiyle bağlayın',
      displayName: 'Bağlantısı kaldırılmış hesap',
      username: null,
      grantedPermissions: null,
      permissionsVerifiedAt: null,
      tokenExpiresAt: null,
      tokenExpiryVerified: false,
      tokenWarning: null,
      disconnectedAt: now,
      updatedAt: now,
      updatedBy: actor.uid,
    })
  })
  const rules = (await listRules()).filter((r) => r.accountId === a.id && r.enabled)
  for (const r of rules) await setRuleEnabled(r.id, false, actor.uid, now).catch(() => undefined)
  const { cancelQueuedForAccount } = await import('./automation/jobs')
  const cancelled = await cancelQueuedForAccount(a.id, 'account_disconnected', now).catch(() => 0)
  await writeSocialAudit({
    actorId: actor.uid,
    action: 'social.account.disconnect',
    entityType: 'socialAccount',
    entityId: a.id,
    meta: { rulesDisabled: rules.length, jobsCancelled: cancelled, ...(tiktokRevoke ? { tiktokRevoke } : {}) },
  })
  return { ok: true as const, rulesDisabled: rules.length, jobsCancelled: cancelled, ...(tiktokRevoke ? { tiktokRevoke } : {}) }
}

/** Decrypt the stored TikTok refresh token and revoke access at TikTok. Never throws. */
async function revokeTikTokForAccount(accountId: string): Promise<'revoked' | 'already_invalid' | 'failed' | 'no_token' | 'not_configured'> {
  try {
    const [{ readSecretRecord, decryptAccessToken }, { tiktokClientCredentials }, { revokeTikTokAccess }] = await Promise.all([
      import('./accounts/secretStore'),
      import('./accounts/connect/oauthConfig'),
      import('./accounts/connect/tiktokOAuth'),
    ])
    const creds = tiktokClientCredentials()
    if (!creds) return 'not_configured'
    const rec = await readSecretRecord(accountId)
    const token = rec?.kind === 'encrypted' && rec.tokenType === 'tiktok_refresh' ? await decryptAccessToken(rec) : null
    if (!token) return 'no_token'
    return await revokeTikTokAccess(creds, token)
  } catch {
    return 'failed'
  }
}

/**
 * «Hesabı listeden sil» — removes the record of an account whose connection was
 * ALREADY removed (status `disabled`: token deleted, rules closed, queued jobs
 * cancelled by disconnect). Two explicit steps on purpose: an active account is
 * refused, so a single click can never cut a working connection AND erase it.
 *  - account document deleted (secret document deleted again, idempotent)
 *  - its (already closed) automation rules deleted
 *  - publish ledger / history and audit records are KEPT
 * Reconnecting the same external account later creates a fresh record.
 */
export async function deleteDisconnectedAccountForActor(actor: SocialActor, accountId: string) {
  const a = await accountForActor(actor, accountId, 'manage')
  if ('ok' in a) return a
  if (a.connectionMethod === 'legacy') return err(409, 'legacy', 'Eski bağlantı bu panelden silinemez')
  if (a.status !== 'disabled') return err(409, 'disconnect_first', 'Önce bağlantıyı kaldırın; yalnız bağlantısı kaldırılmış hesap listeden silinebilir')
  const db = getAdminFirestore()
  const accRef = db.collection(Collections.SOCIAL_ACCOUNTS).doc(a.id)
  const secRef = db.collection(Collections.SOCIAL_ACCOUNT_SECRETS).doc(a.id)
  const deleted = await db.runTransaction(async (tx) => {
    const snap = await tx.get(accRef)
    if (!snap.exists) return false
    // Re-check inside the transaction: a reconnect in between makes it active again.
    if ((snap.data() as { status?: string }).status !== 'disabled') return null
    tx.delete(secRef)
    tx.delete(accRef)
    return true
  })
  if (deleted === null) return err(409, 'disconnect_first', 'Hesap bu arada yeniden bağlanmış; silinmedi')
  if (!deleted) return err(404, 'not_found', 'Hesap bulunamadı')
  const now = Date.now()
  const rules = (await listRules()).filter((r) => r.accountId === a.id)
  let rulesDeleted = 0
  for (const r of rules) {
    if (r.enabled) await setRuleEnabled(r.id, false, actor.uid, now).catch(() => undefined)
    const d = await deleteRule(r.id, actor.uid).catch(() => null)
    if (d?.ok) rulesDeleted++
  }
  const { cancelQueuedForAccount } = await import('./automation/jobs')
  const cancelled = await cancelQueuedForAccount(a.id, 'account_deleted', now).catch(() => 0)
  await writeSocialAudit({
    actorId: actor.uid,
    action: 'social.account.delete',
    entityType: 'socialAccount',
    entityId: a.id,
    meta: { platform: a.platform, rulesDeleted, jobsCancelled: cancelled },
  })
  return { ok: true as const, rulesDeleted, jobsCancelled: cancelled }
}

// ── Rules ───────────────────────────────────────────────────────────────────

export async function rulesForActor(actor: SocialActor) {
  const [rules, accounts] = await Promise.all([listRules(), listAccountsForActor(actor)])
  const byId = new Map(accounts.map((a) => [a.id, a]))
  return rules
    .filter((r) => byId.has(r.accountId))
    .map((r) => ({ ...r, summary: summarizeRule(r), canManage: canManageAccount(actor, byId.get(r.accountId)!.ownership) }))
}

export async function createRuleForActor(actor: SocialActor, input: AutomationRuleInput) {
  const a = await accountForActor(actor, input.accountId, 'manage')
  if ('ok' in a) return a
  const scope = ruleScopeProblem(actor, a.ownership, input)
  if (scope) return err(403, 'rule_scope', scope)
  const r = await createRule(input, actor.uid, Date.now())
  if (!r.ok) return err(r.status, r.code, r.message)
  return { ok: true as const, rule: { ...r.rule, summary: summarizeRule(r.rule) } }
}

async function ruleForActor(actor: SocialActor, ruleId: string) {
  const rule = await getRule(ruleId)
  if (!rule) return err(404, 'not_found', 'Kural bulunamadı')
  const a = await accountForActor(actor, rule.accountId, 'manage')
  if ('ok' in a) return err(404, 'not_found', 'Kural bulunamadı')
  return { rule, account: a }
}

export async function updateRuleForActor(actor: SocialActor, ruleId: string, input: AutomationRuleInput) {
  const r = await ruleForActor(actor, ruleId)
  if ('ok' in r) return r
  const scope = ruleScopeProblem(actor, r.account.ownership, input)
  if (scope) return err(403, 'rule_scope', scope)
  const u = await updateRule(ruleId, input, actor.uid, Date.now())
  if (!u.ok) return err(u.status, u.code, u.message)
  return { ok: true as const, rule: { ...u.rule, summary: summarizeRule(u.rule) } }
}

export async function setRuleEnabledForActor(actor: SocialActor, ruleId: string, enabled: boolean) {
  const r = await ruleForActor(actor, ruleId)
  if ('ok' in r) return r
  // Scope may have shrunk since the rule was written (role / scope change).
  if (enabled) {
    const scope = ruleScopeProblem(actor, r.account.ownership, r.rule)
    if (scope) return err(403, 'rule_scope', scope)
  }
  const s = await setRuleEnabled(ruleId, enabled, actor.uid, Date.now())
  if (!s.ok) return err(s.status, s.code, s.message)
  return { ok: true as const, rule: { ...s.rule, summary: summarizeRule(s.rule) }, cancelledJobs: s.cancelledJobs }
}

export async function deleteRuleForActor(actor: SocialActor, ruleId: string) {
  const r = await ruleForActor(actor, ruleId)
  if ('ok' in r) return r
  const d = await deleteRule(ruleId, actor.uid)
  if (!d.ok) return err(d.status, d.code, d.message)
  return { ok: true as const }
}

type EligHelpers = Parameters<typeof socialEligibility>[1]

/** Dry run over recent published news (≤ 80 reads). Never publishes. */
export async function previewRuleForActor(actor: SocialActor, input: AutomationRuleInput, helpers: EligHelpers) {
  const a = await accountForActor(actor, input.accountId, 'manage')
  if ('ok' in a) return a
  const scope = ruleScopeProblem(actor, a.ownership, input)
  if (scope) return err(403, 'rule_scope', scope)
  const publisherId = ownershipKind(a.ownership) === 'publisher' ? a.ownership.publisherId : null
  const col = getAdminFirestore().collection(Collections.NEWS)
  const snap = publisherId
    ? await col.where('publisherId', '==', publisherId).limit(80).get()
    : await col.where('status', '==', 'published').orderBy('publishedAt', 'desc').limit(80).get()
  const items = snap.docs
    .map((d) => {
      const data = d.data() as Record<string, unknown>
      const facts = newsFactsFrom(d.id, data)
      const ev = evaluateRuleConditions(input, facts)
      const elig = socialEligibility(data, helpers)
      return {
        newsId: d.id,
        title: typeof data.title === 'string' ? data.title.slice(0, 160) : '',
        publishedAt: facts.publishedAt,
        citySlug: facts.citySlug || null,
        categoryId: facts.categoryId || null,
        status: facts.status,
        match: facts.status === 'published' && ev.match && elig.ok,
        conditionsMatch: ev.match,
        reasons: elig.ok ? ev.reasons : [...ev.reasons, elig.text],
        action: elig.ok ? null : elig.action,
        eligibilityCode: elig.ok ? null : elig.code,
      }
    })
    .filter((i) => i.status === 'published')
    .sort((x, y) => (y.publishedAt ?? 0) - (x.publishedAt ?? 0))
  return {
    ok: true as const,
    summary: summarizeRule(input),
    scanned: items.length,
    matched: items.filter((i) => i.match).length,
    items,
  }
}

// ── Manual share ────────────────────────────────────────────────────────────

export interface ShareInput {
  newsId: string
  accountId: string
  format: PublishFormat
}

export type ShareOutcome =
  | { ok: true; result: { status: 'published' | 'already_published'; platformId: string | null; account: string; platform: string; format: PublishFormat } }
  | { ok: false; status: number; code: string; message: string; action?: string; ledgerStatus?: string }

const NEWS_ID_RE = /^[A-Za-z0-9_-]{1,128}$/

export async function shareForActor(
  actor: SocialActor,
  input: ShareInput,
  deps: { publish: typeof import('./publishOneSocial').publishOneSocial; helpers: EligHelpers; now?: () => number },
): Promise<ShareOutcome> {
  const now = deps.now ?? Date.now
  if (!NEWS_ID_RE.test(input.newsId)) return err(400, 'invalid_news', 'Geçersiz haber')
  if (input.format !== 'post' && input.format !== 'story') return err(400, 'invalid_format', 'Geçersiz biçim')
  const loaded = await loadSocialAccount(input.accountId)
  // Same answer for "missing" and "not yours": an account id reveals nothing.
  if (loaded.state !== 'ok' || loaded.account.connectionMethod === 'legacy') return err(404, 'not_found', 'Hesap bulunamadı')
  const a = loaded.account
  const pub = toPublicSocialAccount(a)

  const snap = await getAdminFirestore().collection(Collections.NEWS).doc(input.newsId).get()
  if (!snap.exists) return err(404, 'news_not_found', 'Haber bulunamadı')
  const data = snap.data() as Record<string, unknown>
  // Yetki, bağlantı/izin, biçim ve hesabın yayın kapsamı (haberin kendi konumu) — sunucuda.
  const check = manualTargetCheck(actor, a, { id: input.newsId, data }, [input.format], now())
  if (!check.ok) return check.hidden ? err(404, 'not_found', 'Hesap bulunamadı') : err(409, check.code, check.reason)
  const facts = newsFactsFrom(input.newsId, data)
  if (facts.status !== 'published' || (facts.publishedAt !== null && facts.publishedAt > now()) || data.visibility === 'private') {
    return err(409, 'news_not_public', 'Haber yayında / herkese açık değil')
  }
  const elig = socialEligibility(data, deps.helpers)
  if (!elig.ok) {
    // Newsroom staff with rights on this content keep their existing manual judgement.
    const staffOverride = actor.isStaff && (actor.central || canStaffAccess(actor, data)) && (elig.code === 'needs_social_review')
    if (!staffOverride) return { ok: false, status: 409, code: elig.code, message: elig.text, action: `${elig.action} — ya da «Bağlantıyı paylaş» ile yalnızca haber linkini paylaşın` }
  }

  const platform = a.platform
  const r = await deps.publish(input.newsId, {
    mode: input.format,
    manual: true,
    actorUid: actor.uid,
    noAi: true,
    trigger: 'share',
    targets: { [platform]: a.id },
    overrides: {
      platforms: { facebook: platform === 'facebook', instagram: platform === 'instagram', threads: platform === 'threads', youtube: platform === 'youtube', twitter: false },
      ...(input.format === 'post' ? { imageMode: 'single' as const } : {}),
    },
  })
  const set = input.format === 'post' ? r.post : r.story
  const res = (set as unknown as Record<string, SocialPublishResult | undefined> | undefined)?.[platform]
  const label = pub.username ? `@${pub.username}` : pub.displayName
  await writeSocialAudit({
    actorId: actor.uid,
    action: 'social.publish.share',
    entityType: 'socialAccount',
    entityId: a.id,
    meta: { newsId: input.newsId, format: input.format, result: res?.ledgerStatus ?? (r.skipped ? 'skipped' : 'unknown'), code: res?.code ?? null },
  })
  // GÖREV 43 B1: başarılı elle paylaşım → vekil editörün öğrenme kaydı
  if (res?.success && (input.format === 'post' || input.format === 'story')) {
    await recordShareDecisions(
      decisionsFromPublish({
        newsId: input.newsId,
        news: data,
        result: { [input.format]: { [platform]: { success: true, accountId: a.id } } },
        actorUid: actor.uid,
        at: now(),
        source: 'composer',
      })
    )
  }
  if (r.skipped) return err(409, 'skipped', r.reason ?? 'Paylaşım yapılmadı')
  if (!res) return { ok: false, status: 202, code: 'no_result', message: 'Platform sonucu alınamadı — platformda kontrol edin; otomatik tekrar yapılmadı', ledgerStatus: 'uncertain' }
  if (res.success && res.platformId) {
    return { ok: true, result: { status: 'published', platformId: res.platformId, account: label, platform, format: input.format } }
  }
  if (res.code === 'already_published') {
    return { ok: true, result: { status: 'already_published', platformId: res.platformId ?? null, account: label, platform, format: input.format } }
  }
  const message = res.code && CLAIM_TEXT[res.code] ? CLAIM_TEXT[res.code] : res.error ?? 'Paylaşım başarısız'
  return { ok: false, status: res.ledgerStatus === 'uncertain' ? 202 : 409, code: res.code ?? 'failed', message, ledgerStatus: res.ledgerStatus }
}

function canStaffAccess(actor: SocialActor, data: Record<string, unknown>): boolean {
  // Province managers: content of their own province(s).
  if (actor.provinces.length === 0) return false
  const scope = contentScopeOf(data)
  return canAccessContentScope({ kind: 'scoped', scope: { provinceSlugs: actor.provinces, districtSlugs: [], categoryIds: [] } }, scope)
}

// ── History ─────────────────────────────────────────────────────────────────

/** Short Turkish reason for a failed / uncertain record (TikTok codes mapped; others: null). */
function ledgerErrorText(d: Record<string, unknown>): string | null {
  const code = typeof d.errorCode === 'string' ? d.errorCode : ''
  if (!code || d.platform !== 'tiktok') return null
  const reason = code.startsWith('tiktok_') ? code.slice('tiktok_'.length) : code
  return TIKTOK_FAIL_REASON_TEXT[reason] || tiktokText(reason, '') || null
}

/** TikTok webhook status written on the record (tiktokWebhook.ts) → public subset. */
function tiktokStatusOf(v: unknown): { event: string; reason: string | null; at: number } | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  if (typeof o.event !== 'string') return null
  return { event: o.event.slice(0, 80), reason: typeof o.reason === 'string' ? o.reason.slice(0, 80) : null, at: typeof o.at === 'number' ? o.at : 0 }
}

/** Otomasyon işi kaydı haber başlığını zaten taşır: aynı yanıttan, ek okuma yapmadan alınır. */
export function historyTitlesFromJobs(jobs: ReadonlyArray<{ newsId: string; newsTitle?: string | null }>): Map<string, string> {
  const out = new Map<string, string>()
  for (const j of jobs) if (j.newsId && typeof j.newsTitle === 'string' && j.newsTitle.trim() && !out.has(j.newsId)) out.set(j.newsId, j.newsTitle.trim().slice(0, 300))
  return out
}

export async function historyForActor(actor: SocialActor, accountId: string | null, opts: { titles?: boolean } = {}) {
  const accounts = (await listAccountsForActor(actor)).filter((a) => canPublishToAccount(actor, a.ownership))
  const ids = accountId ? accounts.filter((a) => a.id === accountId).map((a) => a.id) : accounts.map((a) => a.id)
  if (ids.length === 0) return { records: [], jobs: [], completeSince: 0 }
  const col = getAdminFirestore().collection(Collections.SOCIAL_PUBLISH_RECORDS)
  // Çok hesapta hesap hesap okumak ilk 20 dışını hiç göstermiyordu: en yeni kayıtlar tek sorguyla okunur (en çok 300; eskiden 600)
  const many = ids.length > 20
  const allowed = new Set(ids)
  const snaps = many ? [await col.orderBy('updatedAt', 'desc').limit(300).get()] : await Promise.all(ids.map((id) => col.where('accountId', '==', id).limit(30).get()))
  const read = snaps
    .flatMap((s) => s.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as Record<string, unknown>))
  const oldestRead = many && read.length >= 300 ? Number(read[read.length - 1]!.updatedAt ?? 0) : 0
  // Sıralamasız hesap sorgusu sınıra dayandıysa hangi kayıtların eksik olduğu bilinmez
  const unknownGap = !many && snaps.some((s) => s.docs.length >= 30)
  const all = read
    .filter((d) => allowed.has(String(d.accountId ?? '')))
    .map((d) => ({
      newsId: String(d.newsId ?? ''),
      accountId: String(d.accountId ?? ''),
      platform: String(d.platform ?? ''),
      format: String(d.format ?? ''),
      status: String(d.status ?? ''),
      externalPostId: typeof d.externalPostId === 'string' ? d.externalPostId : null,
      trigger: typeof d.lastTrigger === 'string' ? d.lastTrigger : null,
      updatedAt: typeof d.updatedAt === 'number' ? d.updatedAt : 0,
      errorCode: typeof d.errorCode === 'string' ? d.errorCode.slice(0, 80) : null,
      errorText: ledgerErrorText(d),
      tiktokStatus: tiktokStatusOf(d.tiktokStatus),
    }))
    .sort((x, y) => y.updatedAt - x.updatedAt)
  const records = all.slice(0, 100)
  /** Bu andan sonrası eksiksizdir; null = bilinmiyor. Ekran eksik sayıyı kesin göstermesin diye. */
  const completeSince = unknownGap ? null : Math.max(oldestRead, all.length > 100 ? records[99]!.updatedAt : 0)
  const jobs = await listRecentJobs({ since: Date.now() - 7 * 86_400_000, limit: 200, accountIds: new Set(ids) })
  // Başlık yalnız isteyen ekrana (`titles`) eklenir; başlık göstermeyen çağıranlar ek okuma ödemez.
  // Sıra: (1) aynı yanıttaki otomasyon işlerinin başlığı — 0 okuma, (2) süreç belleği — 0 okuma,
  // (3) kalanlar için yalnız `title` alanıyla tek toplu okuma. Okunamazsa null; kimlik başlık sayılmaz.
  if (!opts.titles) return { records, jobs, completeSince }
  const known = historyTitlesFromJobs(jobs)
  const rest = records.map((r) => r.newsId).filter((id) => id && !known.has(id))
  const titles = rest.length
    ? await import('./studio/library').then((m) => m.newsTitles(rest)).then((r) => r.titles).catch(() => new Map<string, string | null>())
    : new Map<string, string | null>()
  return { records: records.map((r) => ({ ...r, newsTitle: known.get(r.newsId) ?? titles.get(r.newsId) ?? null })), jobs, completeSince }
}
