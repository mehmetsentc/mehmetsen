/**
 * Meta inceleyicisinin yolu, canlıdaki bayraklarla: genel Social Studio KAPALI, yalnız
 * inceleyici kapısı açık. Gerçek: derleme, Chrome, yetki, kuyruk, emülatör veritabanı.
 * TAKLİT: platformlar (provider-preload.mjs). Gerçek hiçbir hesaba gönderilmez.
 */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { api, as, connect, h1, O, open, restart, shots, startAll, state, stopAll, T } from './harness.mjs'
import { A, db, emailOf, REV, USERS } from './studio-seed.mjs'

const shot = shots('phase-04b')
const ID = 'threads_4440001'
const posts = () => state.logs.split('\n').filter((l) => l.includes('[e2e-platform] POST'))
let ws
before(async () => {
  await startAll({ SOCIAL_WORKSPACES_ENABLED: '', SOCIAL_IG_APP_ID: '2222222', SOCIAL_IG_APP_SECRET: 'e2e-yalniz-yerel' })
  // Yönetici erişimi sıfırdan ekrandan kurar.
  await db.collection('socialReviewerAccess').doc(REV).delete()
  await db.collection('socialWorkspaceMembers').doc(`${REV}__${USERS.reviewer.uid}`).delete()
}, { timeout: 120_000 })
after(stopAll)

const adminPanel = async () => {
  const p = await as('superAdmin')
  await p.goto(`${O}/admin/social/workspace`)
  const s = p.getByRole('region', { name: 'Meta inceleyici erişimi' })
  await s.waitFor({ timeout: 60_000 })
  return { p, s }
}

test('süper yönetici erişimi oluşturur; kapalı başlar; inceleyici içeri giremez', T, async () => {
  const { p, s } = await adminPanel()
  await s.getByText('Yeni inceleme erişimi').click()
  await s.getByLabel('Kullanıcının e-postası').fill(emailOf('reviewer'))
  await s.getByRole('button', { name: 'Oluştur' }).click()
  await s.getByText('Oluşturuldu. Kapalı başlar.').waitFor()
  const g = (await db.collection('socialReviewerAccess').get()).docs[0]
  ws = g.id
  assert.deepEqual([g.data().enabled, g.data().publishing, g.data().accountIds], [false, false, []])
  await shot(p, '01-yonetici-kapali')
  const r = await as('reviewer')
  await r.getByText('Henüz bir çalışma alanınız yok').waitFor()
  assert.equal((await api(r, `/${ws}/accounts`)).status, 404)
})

test('listede olmayan hesap bağlanamaz; yönetici listeye ekleyince bağlanır', T, async () => {
  const { s } = await adminPanel()
  await s.getByRole('button', { name: 'Erişimi aç' }).click()
  await s.getByText('Erişim açıldı.').waitFor()
  const r = await as('reviewer')
  await r.goto(`${O}/social-studio`)
  await h1(r, /Genel Bakış|Meta App Review/)
  await connect(r, 'Threads')
  await r.getByText('izinli test hesapları arasında değil').first().waitFor()
  assert.equal((await db.collection('socialAccounts').doc(ID).get()).exists, false)
  await shot(r, '02-listede-degil')
  const a = await adminPanel()
  await a.s.getByText(`reddedilen: ${ID}`).waitFor()
  await a.s.getByLabel(/İzinli test hesapları/).fill(ID)
  await a.s.getByRole('button', { name: 'Listeyi kaydet' }).click()
  await a.s.getByText('Liste kaydedildi.').waitFor()
  await connect(r, 'Threads')
  await r.waitForFunction(() => location.search === '')
  assert.equal((await db.collection('socialAccounts').doc(ID).get()).data().ownership.workspaceId, ws)
  await shot(r, '03-hesap-baglandi')
})

test('yayın izni ayrı; açılınca tek gönderi gider ve sonucu görünür', T, async () => {
  const r = await as('reviewer')
  const make = async (text) => (await api(r, `/${ws}/content`, { method: 'POST', body: { text, accountIds: [ID] } })).body.content.id
  const id = await make('App Review test post')
  assert.equal((await api(r, `/${ws}/content/${id}`, { method: 'POST', body: { action: 'publish' } })).body.code, 'publishing_closed')
  assert.equal(posts().length, 0)
  const { p, s } = await adminPanel()
  await s.getByRole('button', { name: 'Yayını aç' }).click()
  await s.getByText('Yayın açıldı.').waitFor()
  await shot(p, '04-yonetici-acik')
  await r.goto(`${O}/social-studio/queue`)
  await r.getByRole('button', { name: 'Yayınla', exact: true }).first().click()
  await r.getByRole('button', { name: 'Şimdi yayınla' }).click()
  await r.getByRole('link', { name: /görüntüle|aç/i }).first().waitFor({ timeout: 40_000 })
  assert.equal(posts().filter((l) => l.includes('threads_publish')).length, 1)
  await shot(r, '05-yayinlandi')
})

test('inceleyici başka alanı, kurum hesabını ve yönetimi göremez; diğer müşteriler kapalı', T, async () => {
  const r = await as('reviewer')
  for (const x of [`/${A}/accounts`, '/ws_nahaber/accounts', `/${ws}/accounts/instagram_9900`]) assert.equal((await api(r, x)).status, 404, x)
  assert.equal((await api(r, `/${ws}/accounts/connect`, { method: 'POST', body: { provider: 'youtube' } })).status, 409)
  await r.goto(`${O}/admin`)
  await r.waitForTimeout(4000)
  assert.doesNotMatch(await r.locator('body').innerText(), /KURUM HESABI|Haber Yönetimi|Kullanıcılar/)
  const o = await as('ownerA')
  await o.getByText('Henüz bir çalışma alanınız yok').waitFor()
  assert.equal((await api(o, `/${A}/accounts`)).status, 404)
  for (const x of r.responses) assert.doesNotMatch(x.text, /SAHTE_|KURUM HESABI|connectedBy/, x.url)
})

test('acil kapatma hemen etkili; ortam bayrağı kapanınca sayfa da yok', T, async () => {
  const { s } = await adminPanel()
  await s.getByRole('button', { name: 'Erişimi kapat' }).click()
  await s.getByText('Erişim ve yayın kapatıldı.').waitFor()
  const r = await as('reviewer')
  assert.equal((await api(r, `/${ws}/accounts`)).status, 404)
  await restart({ SOCIAL_REVIEWER_ACCESS: '' })
  assert.equal((await r.goto(`${O}/social-studio`)).status(), 404)
  const a = await adminPanel()
  await a.s.getByText('Sunucuda kapalı. Yeni erişim açılamaz.').waitFor()
})
