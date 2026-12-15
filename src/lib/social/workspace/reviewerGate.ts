/**
 * İnceleyici kapısı (Faz 04B §7). Genel bayraklar KAPALIYKEN yalnız izin listesindeki
 * kullanıcı + alan + test hesabı için Social Studio'yu açar. İki anahtar birlikte gerekir:
 *
 *   SOCIAL_REVIEWER_ACCESS            ortam bayrağı (dağıtım onayı); varsayılan KAPALI
 *   socialReviewerAccess/{workspaceId} süper yöneticinin yönettiği kayıt; `enabled:false`
 *                                      bir sonraki istekte ve sıradaki yayında etkilidir
 *
 * Kapı hak VERMEZ, yalnız daraltır: üyelik, rol, kayıt sahipliği, onay ve medya
 * denetimleri aynen çalışır. `reviewer` türündeki alan, genel bayraklar açık olsa da
 * bu kapıdan geçmeden kullanılamaz.
 */
import { Collections } from '@/lib/firebase/collections'
import type { Workspace } from './types'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any

export const REVIEWER_PLATFORMS = ['facebook', 'instagram', 'threads'] as const
export const REVIEWER_MAX_DAYS = 30
export const REVIEWER_MAX_USERS = 5
export const REVIEWER_MAX_ACCOUNTS = 6
export const REVIEWER_MAX_DAILY = 20
export const REVIEWER_ACCOUNT_ID = /^(facebook|instagram|threads)_[0-9]{1,40}$/

export function isReviewerAccessEnabled(): boolean {
  return ['1', 'true', 'yes', 'on'].includes((process.env.SOCIAL_REVIEWER_ACCESS ?? '').trim().toLowerCase())
}

export interface ReviewerGate {
  workspaceId: string
  enabled: boolean
  /** Ayrı yayın izni: erişim açıkken yayın kapalı tutulabilir. */
  publishing: boolean
  userIds: string[]
  accountIds: string[]
  /** Hesap başına günlük yayın tavanı. */
  dailyPerAccount: number
  /** Zorunlu bitiş (ms). */
  until: number
  updatedAt: number
  updatedBy: string | null
}

const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x) : [])

/** Eksik ya da bozuk alan kapıyı kapatır; varsayılan izin yoktur. */
export function parseReviewerGate(id: string, raw: unknown): ReviewerGate | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (r.workspaceId !== id || typeof r.until !== 'number' || !Number.isFinite(r.until)) return null
  return {
    workspaceId: id,
    enabled: r.enabled === true,
    publishing: r.publishing === true,
    userIds: strings(r.userIds),
    accountIds: strings(r.accountIds).filter((a) => REVIEWER_ACCOUNT_ID.test(a)),
    dailyPerAccount: typeof r.dailyPerAccount === 'number' && r.dailyPerAccount > 0 ? Math.min(Math.floor(r.dailyPerAccount), REVIEWER_MAX_DAILY) : 1,
    until: r.until,
    updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : 0,
    updatedBy: typeof r.updatedBy === 'string' ? r.updatedBy : null,
  }
}

export const reviewerGateRef = (db: Db, workspaceId: string) => db.collection(Collections.SOCIAL_REVIEWER_ACCESS).doc(workspaceId)

/** Kayıt bu kullanıcı ve alan için şu anda geçerli mi? (saf) */
export function reviewerGateOpen(g: ReviewerGate | null, ws: Pick<Workspace, 'id' | 'kind' | 'isTest'>, uid: string, now: number): g is ReviewerGate {
  return isReviewerAccessEnabled() && !!g && g.enabled && g.until > now && g.workspaceId === ws.id && ws.kind === 'reviewer' && ws.isTest && g.userIds.includes(uid)
}

/** Önbelleksiz okur: kapatma hemen etkilidir. Bayrak kapalıyken okuma yapmaz. */
export async function loadReviewerGate(db: Db, ws: Workspace, uid: string, now = Date.now()): Promise<ReviewerGate | null> {
  if (!isReviewerAccessEnabled() || ws.kind !== 'reviewer') return null
  const snap = await reviewerGateRef(db, ws.id).get()
  const g = snap.exists ? parseReviewerGate(snap.id, snap.data()) : null
  return reviewerGateOpen(g, ws, uid, now) ? g : null
}

/** Platforma giden her çağrıdan önce: inceleme alanında yalnız listedeki test hesabı. */
export function reviewerAccountAllowed(ws: Pick<Workspace, 'kind'>, gate: ReviewerGate | null, accountId: string): boolean {
  return ws.kind !== 'reviewer' || (!!gate && gate.accountIds.includes(accountId))
}
