/** Sentetik 65 hesap (yalnız emülatör). Gerçek ad, kimlik ya da anahtar yok. */
import { createHash } from 'node:crypto'
import { initializeApp, deleteApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'

if (!/^127\.0\.0\.1:/.test(process.env.FIRESTORE_EMULATOR_HOST ?? '')) throw new Error('yalnız yerel emülatör')
const app = initializeApp({ projectId: 'demo-nahaber' })
const db = getFirestore(app)
const col = db.collection('socialAccounts')
const mode = process.argv[2]
const PLAT = [['instagram', 'instagram_login', 'instagram', 'igUserId', 60], ['facebook', 'facebook_login', 'facebook', 'pageId', 3], ['threads', 'threads_oauth', 'threads', 'threadsUserId', 1], ['youtube', 'google_oauth', 'youtube', 'channelId', 1]]
if (mode === 'reset') {
  for (const d of (await col.get()).docs) await d.ref.delete()
  let n = 0
  for (const [platform, connectionMethod, sub, key, count] of PLAT)
    for (let i = 0; i < count; i++, n++) {
      const externalId = platform === 'youtube' ? 'UCsentetikAAAAAAAAAAAAAA' : String(880000 + n)
      await col.doc(`${platform}_${externalId}`).set({ platform, externalId, connectionMethod, [sub]: { [key]: externalId }, displayName: `Sentetik ${n}`, status: 'active', connectedBy: 'sentetik', connectedAt: 1000 + n, ownership: n % 4 === 0 ? { citySlug: null, publisherId: null, central: true } : { citySlug: 'antalya', publisherId: null }, createdAt: 1, updatedAt: 1, note: 'SENTETIK_TOKEN' })
    }
  console.log('sentetik hesap:', n)
} else if (mode === 'ids') console.log((await col.select().get()).docs.map((d) => d.id).join(','))
else if (mode === 'digest') for (const d of (await col.get()).docs) console.log(d.id, createHash('sha256').update(JSON.stringify(Object.entries(d.data()).sort())).digest('hex').slice(0, 16))
else if (mode === 'later-change') await col.doc('instagram_880007').update({ workspaceId: 'ws_sonradan_musteri' })
await deleteApp(app)
