/**
 * Manual share targets for ONE news item (server). Used by the Post / Hikâye
 * picker (listing) and re-checked by every manual publish route.
 *
 * An account is selectable only when ALL hold:
 *   1. the actor may use it manually (owner / manager / publisher editor, or
 *      «Manuel paylaşım: kapsamdaki editörler» + the editor's staff scope);
 *   2. the news item is inside the editor's own content scope (scoped staff);
 *   3. the connection can publish this format (status, token, permissions);
 *   4. the format is allowed in the account's NaHaber publish scope;
 *   5. the news location / category is inside the account's MANUAL scope for
 *      that format — posts use the post scope, stories the story scope (il /
 *      merkez accounts: all locations by default). Each news item is checked by
 *      its own stored location; missing location never counts as national or
 *      as an il. Automation rules are never consulted.
 *
 * Reason codes are distinct so the picker can say which one applies:
 *   reconnect_required · format_unsupported · format_not_allowed ·
 *   outside_location · outside_category · account_unavailable · …
 * There is no legacy / Onyeditivi fallback: no account → no manual share.
 */
import 'server-only'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { canAccessContentScope, contentScopeOf } from '@/lib/cms/rbacScope'
import { canManageAccount, canPublishToAccount, canUseForManual, type SocialActor } from './access'
import { listAccountsForActor } from './connect/flows'
import { scopeFormatFor, supportedFormats, scopeFormats, targetBlocker, TARGET_BLOCKER_TEXT, type AutomationFormat, type TargetBlocker } from './capabilities'

const FORMAT_WORD: Record<AutomationFormat, string> = { post: 'gönderi', story: 'hikâye', reel: 'reels', video_story: 'video hikâye' }
import { readPublishScope, newsScopeProblemFor, newsScopeMatchReasonFor, type AccountPublishScope } from './publishScope'
import { ownershipKind, parseSocialAccount, toPublicSocialAccount, type SocialAccount } from './types'
import { newsFactsFrom } from '../automation/match'
import { ledgerRecordId } from './publishLedger'

export type ManualTargetCheck =
  | { ok: true; scope: AccountPublishScope; /** UI-OS-1: olumlu uygunluk gerekçesi (yalnız gösterim) */ matchReason: string }
  | { ok: false; code: string; reason: string; reconnect: boolean; hidden: boolean }

const RECONNECT_BLOCKERS = new Set<TargetBlocker>(['status_needs_reauth', 'token_expired', 'publish_permission_missing', 'publish_permission_unverified'])

export function manualTargetCheck(
  actor: SocialActor,
  account: SocialAccount,
  news: { id: string; data: Record<string, unknown> },
  formats: AutomationFormat[],
  now: number,
): ManualTargetCheck {
  const scope = readPublishScope(account, scopeFormats(account))
  if (!canUseForManual(actor, account.ownership, scope.manualAccess)) {
    return { ok: false, code: 'not_permitted', reason: 'Bu hesapla paylaşım yetkiniz yok', reconnect: false, hidden: true }
  }
  const viaEditorScope = !canPublishToAccount(actor, account.ownership)
  if (viaEditorScope && actor.staffScope) {
    const inScope = canAccessContentScope(
      { kind: 'scoped', scope: { provinceSlugs: actor.staffScope.provinces, districtSlugs: actor.staffScope.districts, categoryIds: actor.staffScope.categories } },
      contentScopeOf(news.data),
    )
    if (!inScope) return { ok: false, code: 'outside_staff_scope', reason: 'Haber sizin editör kapsamınızın dışında', reconnect: false, hidden: false }
  }
  const pub = toPublicSocialAccount(account)
  for (const f of formats) {
    const b = targetBlocker(pub, f, now)
    if (b) {
      const reconnect = RECONNECT_BLOCKERS.has(b)
      return {
        ok: false,
        code: reconnect ? 'reconnect_required' : b === 'format_unsupported' ? 'format_unsupported' : 'account_unavailable',
        reason: reconnect
          ? `Yeniden bağlantı gerekli (${TARGET_BLOCKER_TEXT[b]})`
          : b === 'format_unsupported'
            ? `Biçim desteklenmiyor: hesap «${FORMAT_WORD[f]}» yayımlayamaz`
            : `Hesap kullanılamıyor: ${TARGET_BLOCKER_TEXT[b]}`,
        reconnect: reconnect && canManageAccount(actor, account.ownership),
        hidden: false,
      }
    }
    if (!scope.formats.includes(scopeFormatFor(f))) {
      return { ok: false, code: 'format_not_allowed', reason: `Biçim kapsamda kapalı: «${FORMAT_WORD[scopeFormatFor(f)]}» bu hesabın yayın kapsamında izinli değil`, reconnect: false, hidden: false }
    }
  }
  const facts = newsFactsFrom(news.id, news.data)
  for (const f of formats) {
    const p = newsScopeProblemFor(scope, facts, scopeFormatFor(f))
    if (p) {
      const what = FORMAT_WORD[f]
      return {
        ok: false,
        code: p.code,
        reason: p.code === 'outside_location' ? `Konum kapsamı dışında (${what}): ${p.reason}` : `Kategori kapsamı dışında (${what}): ${p.reason}`,
        reconnect: false,
        hidden: false,
      }
    }
  }
  // UI-OS-1: yukarıdaki kontrollerin olumlu gerekçesi — biçim başına, yalnız gösterim için
  const matchReason = [...new Set(formats.map((f) => `${FORMAT_WORD[f]}: ${newsScopeMatchReasonFor(scope, facts, scopeFormatFor(f))}`))].join(' | ')
  return { ok: true, scope, matchReason }
}

/** Accounts the actor may consider for manual sharing (managed + editor-open corporate accounts). */
export async function listManualTargetAccounts(actor: SocialActor): Promise<SocialAccount[]> {
  const own = await listAccountsForActor(actor)
  const seen = new Map(own.map((a) => [a.id, a]))
  if (actor.isStaff && actor.newsPublisher && !actor.central) {
    const col = getAdminFirestore().collection(Collections.SOCIAL_ACCOUNTS)
    const snap = actor.staffScope
      ? actor.staffScope.provinces.length > 0
        ? await col.where('ownership.citySlug', 'in', actor.staffScope.provinces.slice(0, 30)).limit(200).get()
        : null
      : await col.limit(500).get()
    for (const d of snap?.docs ?? []) {
      const a = parseSocialAccount(d.id, d.data())
      if (!a || seen.has(a.id)) continue
      const kind = ownershipKind(a.ownership)
      if (kind !== 'central' && kind !== 'province') continue
      if (canUseForManual(actor, a.ownership, readPublishScope(a, scopeFormats(a)).manualAccess)) seen.set(a.id, a)
    }
  }
  return [...seen.values()].filter((a) => a.connectionMethod !== 'legacy')
}

export interface TargetOption {
  accountId: string
  platform: SocialAccount['platform']
  displayName: string
  username: string | null
  ownerKind: string
  citySlug: string | null
  selectable: boolean
  code: string | null
  reason: string | null
  /** UI-OS-1: seçilebilir hesapta neden uygun olduğu (konum · kategori · biçim); seçilemezse null */
  matchReason?: string | null
  reconnect: boolean
  canManage: boolean
  /** Ledger state of THIS news on this account for the requested formats (shared lock). */
  ledger: Array<{ format: AutomationFormat; status: string; externalPostId: string | null }>
  /** YENİDEN GÖNDER: daha önce yayımlanmış ama editör yeniden göndermeyi seçtiği için seçilebilir. */
  republish?: boolean
}

type LedgerEntry = { format: AutomationFormat; status: string; externalPostId: string | null }

/**
 * YENİDEN GÖNDER (28 Ara 2026): yayın defterine göre hesabın engeli. Sonucu belirsiz / süren deneme her zaman
 * engeller; yayımlanmış kayıt yalnız `republish` kapalıyken engeller (hatalı video düzeltildikten sonra aynı
 * hesaplara ikinci kez gönderilebilsin diye).
 */
export function ledgerBlocker(ledger: LedgerEntry[], republish: boolean): Extract<ManualTargetCheck, { ok: false }> | null {
  const unsure = ledger.find((l) => l.status === 'uncertain' || l.status === 'publishing')
  if (unsure) return { ok: false, code: 'uncertain_previous_attempt', reason: `Önceki deneme ${unsure.status === 'publishing' ? 'sürüyor' : 'belirsiz'} (${FORMAT_WORD[unsure.format]}) — Paylaşımlar → «Sonucu belirsiz paylaşımlar»dan kontrol edin`, reconnect: false, hidden: false }
  const done = ledger.find((l) => l.status === 'succeeded')
  if (done && !republish) return { ok: false, code: 'already_published', reason: `Bu haber bu hesapta zaten yayımlandı (${FORMAT_WORD[done.format]}); tekrar gönderilmez`, reconnect: false, hidden: false }
  return null
}

export async function manualTargetsForNews(actor: SocialActor, newsId: string, formats: AutomationFormat[], now: number, opts: { republish?: boolean } = {}): Promise<{ ok: true; options: TargetOption[] } | { ok: false; status: number; code: string }> {
  const snap = await getAdminFirestore().collection(Collections.NEWS).doc(newsId).get()
  if (!snap.exists) return { ok: false, status: 404, code: 'news_not_found' }
  const data = snap.data() as Record<string, unknown>
  const accounts = await listManualTargetAccounts(actor)
  // Ledger (ortak kilit): bu haber bu hesapta zaten yayımlandı / sonucu belirsiz mi?
  const db = getAdminFirestore()
  const refs = accounts.flatMap((a) => formats.map((f) => ({ a: a.id, f, ref: db.collection(Collections.SOCIAL_PUBLISH_RECORDS).doc(ledgerRecordId(newsId, a.id, f)) })))
  const snaps = refs.length ? await db.getAll(...refs.map((r) => r.ref)) : []
  const ledgerBy = new Map<string, TargetOption['ledger']>()
  snaps.forEach((sn, i) => {
    if (!sn.exists) return
    const d = sn.data() as { status?: string; externalPostId?: string | null }
    const list = ledgerBy.get(refs[i].a) ?? []
    list.push({ format: refs[i].f, status: String(d.status ?? ''), externalPostId: d.externalPostId ?? null })
    ledgerBy.set(refs[i].a, list)
  })
  const options: TargetOption[] = []
  for (const a of accounts) {
    const fmts = formats.filter((f) => f !== 'story' || a.platform !== 'threads')
    let c: ManualTargetCheck = manualTargetCheck(actor, a, { id: newsId, data }, fmts, now)
    if (!c.ok && c.hidden) continue
    const ledger = (ledgerBy.get(a.id) ?? []).filter((l) => fmts.includes(l.format))
    const republished = c.ok && !!opts.republish && ledger.some((l) => l.status === 'succeeded')
    if (c.ok) c = ledgerBlocker(ledger, !!opts.republish) ?? c
    options.push({
      ...(republished && c.ok ? { republish: true } : {}),
      accountId: a.id,
      platform: a.platform,
      displayName: a.displayName,
      username: a.username,
      ownerKind: ownershipKind(a.ownership) ?? 'province',
      citySlug: a.ownership.citySlug,
      selectable: c.ok,
      code: c.ok ? null : c.code,
      reason: c.ok ? null : c.reason,
      matchReason: c.ok ? c.matchReason : null,
      reconnect: c.ok ? false : c.reconnect,
      canManage: canManageAccount(actor, a.ownership),
      ledger,
    })
  }
  options.sort((x, y) => Number(y.selectable) - Number(x.selectable) || x.displayName.localeCompare(y.displayName, 'tr'))
  return { ok: true, options }
}
