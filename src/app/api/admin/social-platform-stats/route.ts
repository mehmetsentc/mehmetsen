/**
 * Social platform stats — super admin only.
 * GET  → all social accounts with their pending comment + open DM counts.
 */
import { NextResponse } from 'next/server'
import { verifyCmsToken } from '@/lib/cmsAuthServer'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import type { ConversationDoc } from '@/lib/social/inbox/store'
import type { SocialCommentDoc } from '@/lib/social/engagement/store'
import { allEngagementScopes } from '@/lib/social/engagement/model'
import { allInboxScopes } from '@/lib/social/inbox/model'
import { Collections as Cols } from '@/lib/firebase/collections'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' }

function db() {
  return getAdminFirestore()
}

export interface SocialAccountStat {
  id: string
  platform: string
  username: string | null
  displayName: string
  citySlug: string | null
  central: boolean
  status: string
  pendingComments: number
  openDMs: number
  unreadDMs: number
  /** izin eksik mi: yorum/beğeni ve mesaj kapsamları (Meta'da verilmemiş) */
  engagementMissing: number
  inboxMissing: number
  /** Meta mesaj aboneliği (subscribed_apps) bu hesap için açıldı mı */
  messagesSubscribed: boolean
}

export async function GET(request: Request) {
  const ctx = await verifyCmsToken(request)
  if (!ctx || ctx.role !== 'super_admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE })
  }

  const [accountsSnap, commentsSnap, convsSnap] = await Promise.all([
    db().collection(Collections.SOCIAL_ACCOUNTS).limit(300).get(),
    db().collection(Collections.SOCIAL_COMMENTS).where('status', '==', 'pending').limit(2000).get(),
    db().collection(Collections.SOCIAL_CONVERSATIONS).where('status', '==', 'open').limit(2000).get(),
  ])
  const settingsSnaps = accountsSnap.docs.length
    ? await db().getAll(...accountsSnap.docs.map((d) => db().collection(Cols.SOCIAL_INBOX_SETTINGS).doc(d.id)))
    : []
  const subscribed = new Set(settingsSnaps.filter((s) => s.exists && (s.data() as { messagesSubscribedAt?: unknown }).messagesSubscribedAt).map((s) => s.id))

  const commentCounts = new Map<string, number>()
  for (const doc of commentsSnap.docs) {
    const d = doc.data() as Pick<SocialCommentDoc, 'accountId'>
    if (d.accountId) commentCounts.set(d.accountId, (commentCounts.get(d.accountId) ?? 0) + 1)
  }

  const dmCounts = new Map<string, { open: number; unread: number }>()
  for (const doc of convsSnap.docs) {
    const d = doc.data() as Pick<ConversationDoc, 'accountId' | 'unread'>
    if (!d.accountId) continue
    const cur = dmCounts.get(d.accountId) ?? { open: 0, unread: 0 }
    dmCounts.set(d.accountId, { open: cur.open + 1, unread: cur.unread + (d.unread ?? 0) })
  }

  const accounts: SocialAccountStat[] = []
  for (const doc of accountsSnap.docs) {
    const d = doc.data() as Record<string, unknown>
    const ownership = (d.ownership ?? {}) as Record<string, unknown>
    const username = typeof d.username === 'string' ? d.username : null
    const displayName = typeof d.displayName === 'string' ? d.displayName : username ?? doc.id
    const platform = typeof d.platform === 'string' ? d.platform : 'instagram'
    const status = typeof d.status === 'string' ? d.status : 'active'
    const citySlug = typeof ownership.citySlug === 'string' ? ownership.citySlug : null
    const central = ownership.central === true
    if (status === 'disabled') continue
    // Faz 02 §9: customer-workspace accounts are not part of the central platform panel.
    if (typeof ownership.workspaceId === 'string' && ownership.workspaceId) continue
    const granted = new Set(Array.isArray(d.grantedPermissions) ? (d.grantedPermissions as string[]) : [])
    const method = (typeof d.connectionMethod === 'string' ? d.connectionMethod : 'page') as Parameters<typeof allEngagementScopes>[1]
    const platformKey = platform as Parameters<typeof allEngagementScopes>[0]
    accounts.push({
      engagementMissing: allEngagementScopes(platformKey, method).filter((p) => !granted.has(p)).length,
      inboxMissing: allInboxScopes(platformKey, method).filter((p) => !granted.has(p)).length,
      messagesSubscribed: subscribed.has(doc.id),
      id: doc.id,
      platform,
      username,
      displayName,
      citySlug,
      central,
      status,
      pendingComments: commentCounts.get(doc.id) ?? 0,
      openDMs: dmCounts.get(doc.id)?.open ?? 0,
      unreadDMs: dmCounts.get(doc.id)?.unread ?? 0,
    })
  }

  accounts.sort((a, b) => {
    const score = (x: SocialAccountStat) => (x.pendingComments + x.openDMs) * -1
    const s = score(a) - score(b)
    if (s !== 0) return s
    return (a.citySlug ?? '').localeCompare(b.citySlug ?? '') || a.platform.localeCompare(b.platform)
  })

  const webhookConfigured = (process.env.SOCIAL_META_WEBHOOK_VERIFY_TOKEN?.trim().length ?? 0) >= 16

  return NextResponse.json({ accounts, webhookConfigured }, { headers: NO_STORE })
}
