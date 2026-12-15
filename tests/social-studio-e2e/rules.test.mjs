/**
 * Firestore + Storage Security Rules — GERÇEK istemci SDK'sı, GERÇEK emülatör.
 * Admin SDK burada yalnız tohum verisi için kullanılır (kuralları atlar).
 * Proje kimliği `demo-nahaber`: emülatör dışındaki hiçbir servise bağlanamaz.
 */
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { addDoc, collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, limit, query, setDoc, updateDoc, where } from 'firebase/firestore'
import { deleteObject, getBytes, ref, uploadBytes } from 'firebase/storage'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (f) => readFileSync(path.join(root, f), 'utf8')

/** Koleksiyon adları kaynaktan okunur: yeni eklenen sosyal koleksiyon testten kaçamaz. */
const collectionsSrc = read('src/lib/firebase/collections.ts')
const SOCIAL = [...collectionsSrc.matchAll(/^\s*SOCIAL_[A-Z_]+:\s*'([A-Za-z]+)'/gm)].map((m) => m[1])
const SERVER_ONLY = [...new Set([...SOCIAL.filter((c) => c !== 'socialPosts'), 'mediaProjects', 'editProjects', 'adProjects', 'socialDecisionLog', 'socialAgentSettings', 'accountCenterAccounts', 'accountCenterState', 'accountCenterReplies'])]

let env
const A = 'ws_e2e_a'
const USERS = {
  anon: null,
  normal: { uid: 'u_normal', role: 'user' },
  cmsEditor: { uid: 'u_editor', role: 'editor' },
  cmsAdmin: { uid: 'u_admin', role: 'admin' },
  superAdmin: { uid: 'u_super', role: 'super_admin' },
  ownerA: { uid: 'u_owner_a', role: 'user' },
  viewerA: { uid: 'u_viewer_a', role: 'user' },
  adminB: { uid: 'u_admin_b', role: 'user' },
  reviewer: { uid: 'u_reviewer', role: 'user' },
}
const ctx = (k) => (USERS[k] ? env.authenticatedContext(USERS[k].uid, { email: `${k}@example.test`, email_verified: true }) : env.unauthenticatedContext())

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-nahaber',
    firestore: { host: '127.0.0.1', port: 8385, rules: read('firestore.rules') },
    storage: { host: '127.0.0.1', port: 9398, rules: read('storage.rules') },
  })
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore()
    for (const u of Object.values(USERS)) if (u) await setDoc(doc(db, 'users', u.uid), { role: u.role, username: u.uid })
    for (const name of SERVER_ONLY) await setDoc(doc(db, name, 'probe'), { workspaceId: A, ownership: { workspaceId: A }, uid: 'u_owner_a', ownerUid: 'u_owner_a', userId: 'u_owner_a', authorId: 'u_owner_a', participantIds: ['u_owner_a'], status: 'active' })
    await setDoc(doc(db, 'socialWorkspaceMembers', `${A}__u_owner_a`), { workspaceId: A, uid: 'u_owner_a', role: 'WORKSPACE_OWNER', status: 'active' })
    await setDoc(doc(db, 'news', 'n1'), { title: 't', status: 'published', authorId: 'u_editor', viewsCount: 1, likesCount: 0 })
    await setDoc(doc(db, 'newsDrafts', 'd1'), { title: 't' })
    await setDoc(doc(db, 'notifications', 'no1'), { userId: 'u_normal', read: false })
    await setDoc(doc(db, 'conversations', 'c1'), { participantIds: ['u_normal', 'u_owner_a'] })
    await setDoc(doc(db, 'conversations', 'c1', 'messages', 'm1'), { senderId: 'u_normal', text: 'x', isDeleted: false })
    await setDoc(doc(db, 'likes', 'l1'), { userId: 'u_normal', newsId: 'n1' })
    const st = c.storage()
    await uploadBytes(ref(st, `workspaces/${A}/media/assetaaaa1/a.jpg`), new Uint8Array([1, 2, 3]), { contentType: 'image/jpeg' })
    await uploadBytes(ref(st, 'news-images/u_editor/a.jpg'), new Uint8Array([1, 2, 3]), { contentType: 'image/jpeg' })
  })
})
after(async () => {
  await env?.cleanup()
})

test('kaynaktan okunan sosyal koleksiyon listesi dolu', () => {
  assert.ok(SOCIAL.length >= 24, `beklenenden az: ${SOCIAL.length}`)
  for (const c of ['socialWorkspaces', 'socialWorkspaceMembers', 'socialWorkspaceInvitations', 'socialWorkspaceBrands', 'socialWorkspaceAudit', 'socialSupportGrants', 'socialAccountSecrets', 'socialOAuthStates', 'socialConnectSessions']) assert.ok(SOCIAL.includes(c), c)
})

for (const who of Object.keys(USERS)) {
  test(`yalnız-sunucu koleksiyonları kapalı: ${who}`, async () => {
    const db = ctx(who).firestore()
    for (const c of SERVER_ONLY) {
      await assertFails(getDoc(doc(db, c, 'probe')))
      await assertFails(getDocs(query(collection(db, c), limit(1))))
      await assertFails(getDocs(query(collection(db, c), where('workspaceId', '==', A), limit(1))))
      await assertFails(setDoc(doc(db, c, 'w'), { workspaceId: A, uid: USERS[who]?.uid ?? 'x' }))
      await assertFails(updateDoc(doc(db, c, 'probe'), { status: 'x' }))
      await assertFails(deleteDoc(doc(db, c, 'probe')))
    }
  })
}

test('üye kendi üyelik kaydını okuyamaz, rolünü yükseltemez', async () => {
  const db = ctx('viewerA').firestore()
  await assertFails(setDoc(doc(db, 'socialWorkspaceMembers', `${A}__u_viewer_a`), { workspaceId: A, uid: 'u_viewer_a', role: 'WORKSPACE_OWNER', status: 'active' }))
  await assertFails(getDoc(doc(ctx('ownerA').firestore(), 'socialWorkspaceMembers', `${A}__u_owner_a`)))
})

test('alt koleksiyon ve koleksiyon grubu yan yolu yok', async () => {
  for (const who of ['superAdmin', 'ownerA']) {
    const db = ctx(who).firestore()
    await assertFails(getDoc(doc(db, 'socialWorkspaces', A, 'private', 'x')))
    await assertFails(setDoc(doc(db, 'socialAccounts', 'instagram_1', 'tokens', 'x'), { a: 1 }))
    await assertFails(getDocs(query(collectionGroup(db, 'socialAccounts'), limit(1))))
    await assertFails(getDocs(query(collectionGroup(db, 'socialWorkspaceMembers'), limit(1))))
  }
})

test('kuralı olmayan koleksiyon varsayılan olarak kapalı (üst üste binen genel izin yok)', async () => {
  for (const who of ['superAdmin', 'cmsAdmin', 'ownerA', 'anon']) {
    const db = ctx(who).firestore()
    await assertFails(getDoc(doc(db, 'hicTanimlanmamis', 'x')))
    await assertFails(setDoc(doc(db, 'hicTanimlanmamis', 'x'), { a: 1 }))
  }
})

test('CMS yetki alanları: editör ve kullanıcı kendi rolünü yükseltemez', async () => {
  await assertFails(updateDoc(doc(ctx('cmsEditor').firestore(), 'users', 'u_editor'), { role: 'super_admin' }))
  await assertFails(updateDoc(doc(ctx('viewerA').firestore(), 'users', 'u_viewer_a'), { role: 'editor' }))
  await assertFails(updateDoc(doc(ctx('viewerA').firestore(), 'users', 'u_viewer_a'), { permissions: ['system:settings'] }))
})

// ── Meşru erişimler bozulmadı ──────────────────────────────────────────────
test('meşru erişim: haber, profil ve yorum herkese açık okunur', async () => {
  const db = ctx('anon').firestore()
  await assertSucceeds(getDoc(doc(db, 'news', 'n1')))
  await assertSucceeds(getDoc(doc(db, 'users', 'u_normal')))
  await assertSucceeds(getDocs(query(collection(db, 'comments'), limit(1))))
  await assertSucceeds(updateDoc(doc(db, 'news', 'n1'), { viewsCount: 2 }))
  await assertFails(updateDoc(doc(db, 'news', 'n1'), { title: 'değişti' }))
})
test('meşru erişim: CMS editörü haber ve taslak yönetir; normal kullanıcı yönetemez', async () => {
  const e = ctx('cmsEditor').firestore()
  await assertSucceeds(updateDoc(doc(e, 'news', 'n1'), { title: 'yeni' }))
  await assertSucceeds(getDoc(doc(e, 'newsDrafts', 'd1')))
  await assertFails(getDoc(doc(ctx('ownerA').firestore(), 'newsDrafts', 'd1')))
  await assertFails(updateDoc(doc(ctx('ownerA').firestore(), 'news', 'n1'), { title: 'x' }))
})
test('meşru erişim: kullanıcı kendi profili, beğenisi, bildirimi ve mesajı', async () => {
  const db = ctx('normal').firestore()
  await assertSucceeds(updateDoc(doc(db, 'users', 'u_normal'), { bio: 'merhaba' }))
  await assertSucceeds(getDoc(doc(db, 'likes', 'l1')))
  await assertSucceeds(getDoc(doc(db, 'notifications', 'no1')))
  await assertSucceeds(getDoc(doc(db, 'conversations', 'c1', 'messages', 'm1')))
  await assertSucceeds(addDoc(collection(db, 'comments'), { authorId: 'u_normal', text: 'x' }))
  const b = ctx('adminB').firestore()
  await assertFails(getDoc(doc(b, 'likes', 'l1')))
  await assertFails(getDoc(doc(b, 'notifications', 'no1')))
  await assertFails(getDoc(doc(b, 'conversations', 'c1', 'messages', 'm1')))
})

// ── Storage ────────────────────────────────────────────────────────────────
test('Storage: çalışma alanı medyası istemciye tamamen kapalı (üye ve super admin dahil)', async () => {
  for (const who of ['anon', 'ownerA', 'adminB', 'reviewer', 'cmsEditor', 'superAdmin']) {
    const st = ctx(who).storage()
    const key = `workspaces/${A}/media/assetaaaa1/a.jpg`
    await assertFails(getBytes(ref(st, key)))
    await assertFails(uploadBytes(ref(st, `workspaces/${A}/media/assetbbbb1/b.jpg`), new Uint8Array([1]), { contentType: 'image/jpeg' }))
    await assertFails(deleteObject(ref(st, key)))
  }
})
test('Storage: mevcut haber görseli herkese açık kalır, başkası yazamaz', async () => {
  await assertSucceeds(getBytes(ref(ctx('anon').storage(), 'news-images/u_editor/a.jpg')))
  await assertFails(uploadBytes(ref(ctx('ownerA').storage(), 'news-images/u_editor/b.jpg'), new Uint8Array([1]), { contentType: 'image/jpeg' }))
})
