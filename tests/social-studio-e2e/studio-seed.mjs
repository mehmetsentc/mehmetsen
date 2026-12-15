/** Sentetik kullanıcılar, iki yalıtılmış alan ve inceleme alanı. Yalnız 127.0.0.1 emülatörü. */
import { randomBytes } from 'node:crypto'
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8385'
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9399'
const { initializeApp } = await import('firebase-admin/app')
const { getFirestore } = await import('firebase-admin/firestore')
const { getAuth } = await import('firebase-admin/auth')
const app = initializeApp({ projectId: 'demo-nahaber' }, 'seed')
export const db = getFirestore(app)
const auth = getAuth(app)
export const password = randomBytes(12).toString('hex')
export const A = 'ws_test_e2e_a', B = 'ws_test_e2e_b', C = 'ws_test_e2e_c', REV = 'ws_test_reviewer'
export const USERS = {
  cmsEditor: { uid: 'e2e_editor', cms: 'editor' },
  ownerA: { uid: 'e2e_owner_a' },
  viewerA: { uid: 'e2e_viewer_a' },
  managerA: { uid: 'e2e_manager_a' },
  adminB: { uid: 'e2e_admin_b' },
  reviewer: { uid: 'e2e_reviewer' },
  superAdmin: { uid: 'e2e_super', cms: 'super_admin' },
  editorA: { uid: 'e2e_content_a' },
  approverA: { uid: 'e2e_approver_a' },
  invited: { uid: 'e2e_invited' },
}
export const emailOf = (k) => `${USERS[k].uid.replaceAll('_', '.')}@example.test`
const settings = { aiMessageProcessing: false, aiAllowedProviders: [], aiPolicyUpdatedBy: null, aiPolicyUpdatedAt: null, aiDpaAccepted: false, allowSupportAccess: false, inviteDomain: null, requirePublishApproval: false }
const now = Date.now()
export const setMember = (ws, k, role, status = 'active', expiresAt = null) =>
  db.collection('socialWorkspaceMembers').doc(`${ws}__${USERS[k].uid}`).set({ workspaceId: ws, uid: USERS[k].uid, role, status, invitedBy: 'seed', acceptedAt: now, createdAt: now, updatedAt: now, expiresAt })
const SUB = { facebook: ['pageId', 'facebook_login'], instagram: ['igUserId', 'instagram_login'], threads: ['threadsUserId', 'threads_oauth'] }
export async function account(id, ws, name, extra = {}) {
  const [platform, externalId] = id.split('_')
  const [key, connectionMethod] = SUB[platform]
  await db.collection('socialAccounts').doc(id).set({
    platform, externalId, [platform]: { [key]: externalId }, displayName: name, username: `e2e.${externalId}`, status: 'active', connectionMethod,
    ownership: ws ? { citySlug: null, publisherId: null, workspaceId: ws } : { citySlug: null, publisherId: null, central: true },
    tokenExpiresAt: null, tokenExpiryVerified: true, grantedPermissions: ['pages_manage_posts', 'pages_show_list', 'pages_read_engagement', 'threads_basic', 'threads_content_publish', 'instagram_business_basic', 'instagram_business_content_publish'],
    permissionsVerifiedAt: now, connectedBy: 'seed', connectedAt: now, createdAt: now, updatedAt: now, ...extra,
  })
}
/** İnceleyici kapısı (üretimde süper yönetici ekranından yönetilir). */
export const gate = (patch = {}) =>
  db.collection('socialReviewerAccess').doc(REV).set({ workspaceId: REV, enabled: true, publishing: false, userIds: [USERS.reviewer.uid], accountIds: ['facebook_9300'], dailyPerAccount: 5, until: now + 7 * 864e5, updatedAt: now, updatedBy: 'seed', ...patch })
export async function seed() {
  for (const c of ['socialWorkspaces', 'socialWorkspaceMembers', 'socialWorkspaceInvitations', 'socialWorkspaceBrands', 'socialWorkspaceAudit', 'socialWorkspaceContent', 'socialWorkspaceMedia', 'socialAccounts', 'socialOAuthStates', 'socialAccountSecrets', 'smmQueue', 'socialPublishRecords', 'socialAutomationCounters', 'socialReviewerAccess'])
    for (const d of (await db.collection(c).get()).docs) await d.ref.delete()
  for (const [k, u] of Object.entries(USERS)) {
    await auth.deleteUser(u.uid).catch(() => {})
    await auth.createUser({ uid: u.uid, email: emailOf(k), password, emailVerified: true, displayName: k })
    await db.collection('users').doc(u.uid).set({ uid: u.uid, email: emailOf(k), username: u.uid, displayName: k, role: u.cms ?? 'user', termsAcceptedAt: new Date().toISOString(), createdAt: new Date().toISOString(), isVerified: false, followersCount: 0, followingCount: 0, postsCount: 0 })
  }
  for (const [id, name, kind, owner] of [[A, 'Ajans A', 'agency', 'ownerA'], [B, 'Ajans B', 'agency', 'adminB'], [C, 'Ajans A İkinci', 'agency', 'ownerA'], [REV, 'Meta İnceleme', 'reviewer', null]])
    await db.collection('socialWorkspaces').doc(id).set({ name, slug: id.replaceAll('_', '-'), kind, status: 'active', ownerUid: owner ? USERS[owner].uid : 'platform', logoUrl: null, createdAt: now, updatedAt: now, createdBy: 'seed', isTest: true, expiresAt: kind === 'reviewer' ? now + 7 * 864e5 : null, settings })
  await setMember(A, 'ownerA', 'WORKSPACE_OWNER')
  await setMember(C, 'ownerA', 'WORKSPACE_OWNER')
  await setMember(A, 'viewerA', 'VIEWER')
  await setMember(A, 'managerA', 'SOCIAL_MEDIA_MANAGER')
  await setMember(B, 'adminB', 'WORKSPACE_ADMIN')
  await setMember(REV, 'reviewer', 'SOCIAL_MEDIA_MANAGER', 'active', now + 7 * 864e5)
  for (let i = 0; i < 60; i++) await account(`instagram_${7100 + i}`, A, `A Instagram ${i + 1}`)
  await account('facebook_7200', A, 'A Facebook', { status: 'needs_reauth' })
  await account('threads_7201', A, 'A Threads')
  await account('facebook_8200', B, 'B GİZLİ Facebook')
  await account('facebook_9300', REV, 'İnceleme Sayfası')
  await gate()
  // NaHaber kurum hesapları: hiçbir müşteri görmemeli.
  for (let i = 0; i < 5; i++) await account(`instagram_${9900 + i}`, null, `KURUM HESABI ${i}`)
  await db.collection('socialWorkspaceBrands').doc('brand_a').set({ workspaceId: A, name: 'Marka Kahve', logoUrl: null, colors: { primary: null, secondary: null }, accountIds: ['threads_7201', 'instagram_7100'], templateIds: [], language: 'tr', voice: { provider: null, voiceId: null }, defaultHashtags: [], automation: { autoShare: false, approvalRequired: true }, managedBy: 'workspace', createdAt: now, updatedAt: now })
}
