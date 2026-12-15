/**
 * Müşteri yayın akışı, tarayıcıdan: giriş → hesap bağlama → medya → içerik → onay → yayın → sonuç.
 * Gerçek: production derlemesi, Chrome, yetki, kuyruk, defter, imzalı medya adresi, emülatör veritabanı.
 * TAKLİT: Facebook, Instagram ve Threads'in kendisi (provider-preload.mjs). Gerçek hiçbir hesaba gönderilmez.
 */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { api, as, connect, ctxs, h1, O, open, restart, shots, startAll, state, stopAll, T } from './harness.mjs'
import { A, B, db, gate, REV, setMember } from './studio-seed.mjs'

const shot = shots('phase-03.1')
const shot2 = shots('phase-04b.2')
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64')
const FB = 'facebook_5001', IG = 'instagram_6001', TH = 'threads_4440001'
const platformPosts = () => state.logs.split('\n').filter((l) => l.includes('[e2e-platform] POST')).map((l) => l.split('POST ')[1].trim())
const row = (p, text) => p.locator('main li, li').filter({ has: p.locator('p', { hasText: text }) }).first()
const content = async (id) => (await db.collection('socialWorkspaceContent').doc(id).get()).data()
const idByText = async (text) => (await db.collection('socialWorkspaceContent').where('text', '==', text).get()).docs[0].id
async function until(f, label, ms = 40_000) {
  for (const end = Date.now() + ms; Date.now() < end; ) { if (await f()) return; await new Promise((r) => setTimeout(r, 400)) }
  throw new Error(`beklenen durum oluşmadı: ${label}`)
}
async function draft(p, text, names, { media, link } = {}) {
  await open(p, 'İçerik Oluştur')
  await p.getByLabel('Metin', { exact: true }).fill(text)
  if (link) await p.getByLabel(/^Bağlantı/).fill(link)
  if (media) await p.getByLabel(media).check()
  for (const n of names) await p.getByRole('checkbox', { name: new RegExp(n) }).check()
}
async function save(p) {
  await p.getByRole('button', { name: 'Taslağı kaydet' }).click()
  await p.getByText('Taslak kaydedildi.').waitFor()
  await open(p, 'Yayın Kuyruğu')
}
async function publishNow(p, text) {
  await row(p, text).getByRole('button', { name: 'Yayınla', exact: true }).click()
  await row(p, text).getByRole('button', { name: 'Şimdi yayınla' }).click()
}

before(async () => {
  await startAll({ SOCIAL_WORKSPACE_PUBLISHING: 'true', SOCIAL_IG_APP_ID: '2222222', SOCIAL_IG_APP_SECRET: 'e2e-yalniz-yerel' })
  await setMember(A, 'editorA', 'CONTENT_EDITOR')
  await setMember(A, 'approverA', 'APPROVER')
}, { timeout: 120_000 })
after(stopAll)

test('yönetici üç platform hesabını bağlar ve görsel yükler', T, async () => {
  const p = await as('managerA')
  await h1(p, /Genel Bakış|Ajans A/)
  await connect(p, 'Threads')
  await p.waitForFunction(() => location.search === '')
  await connect(p, 'Facebook')
  await p.getByRole('dialog').getByRole('button', { name: 'Bağla', exact: true }).click()
  await p.getByText('E2E Sayfası bağlandı.').waitFor()
  await connect(p, 'Instagram')
  await p.waitForFunction(() => location.search === '')
  for (const id of [FB, IG, TH]) assert.equal((await db.collection('socialAccounts').doc(id).get()).data()?.ownership.workspaceId, A, id)
  await open(p, 'Kreatif Stüdyo')
  await p.locator('input[type=file]').setInputFiles({ name: 'kampanya.jpg', mimeType: 'image/jpeg', buffer: JPEG })
  await p.getByText('Dosya yüklendi.').waitFor()
  // Onay zorunlu: sahip ayarı açar.
  const o = await as('ownerA')
  assert.equal((await api(o, `/${A}/settings`, { method: 'PATCH', body: { requirePublishApproval: true } })).status, 200)
})

test('editör hazırlar ve onaya gönderir; yayınlayamaz, kendi içeriğini onaylayamaz', T, async () => {
  const p = await as('editorA')
  await draft(p, 'Yeni sezon kahveleri raflarda.', ['E2E Threads', 'E2E Sayfası', 'E2E Instagram'], { media: 'kampanya.jpg' })
  await shot(p, '01-icerik-olustur')
  await save(p)
  await p.getByRole('button', { name: 'Onaya gönder' }).click()
  await p.getByText('Onaya gönderildi.').waitFor()
  assert.equal(await p.getByRole('button', { name: /^(Yayınla|Onayla)$/ }).count(), 0)
  const id = await idByText('Yeni sezon kahveleri raflarda.')
  for (const action of ['publish', 'approve']) assert.equal((await api(p, `/${A}/content/${id}`, { method: 'POST', body: { action } })).status, 403, action)
  await shot(p, '02-onay-bekliyor')
})

test('onaysız yayın yok; onaylayan onaylar; yönetici yayınlar; üç platformda sonuç görünür', T, async () => {
  const m = await as('managerA')
  const id = await idByText('Yeni sezon kahveleri raflarda.')
  assert.equal((await api(m, `/${A}/content/${id}`, { method: 'POST', body: { action: 'publish' } })).status, 409)
  const a = await as('approverA')
  await open(a, 'Yayın Kuyruğu')
  await a.getByRole('button', { name: 'Onayla', exact: true }).click()
  await a.getByText('Onaylandı.').waitFor()
  await shot(a, '03-onaylandi')
  await open(m, 'Yayın Kuyruğu')
  await row(m, 'Yeni sezon').getByRole('button', { name: 'Yayınla', exact: true }).click()
  // Yayın açıkken «hiçbir platforma gönderilmez» denmemeli.
  assert.equal(await m.getByText('hiçbir platforma içerik gönderilmez').count(), 0)
  await m.getByText('Yayın açık:').waitFor()
  await shot(m, '04-yayin-onayi')
  await row(m, 'Yeni sezon').getByRole('button', { name: 'Şimdi yayınla' }).click()
  await m.waitForFunction(() => document.querySelectorAll('ul[aria-label="Yayın sonuçları"] a[target=_blank]').length === 3, null, { timeout: 40_000 })
  assert.equal((await content(id)).status, 'published')
  assert.deepEqual(platformPosts().sort(), ['4440001/threads', '4440001/threads_publish', '5001/photos', '6001/media', '6001/media_publish'])
  await shot(m, '05-yayinlandi')
})

test('onaydan sonra düzenlenen içerik yeniden onay ister', T, async () => {
  const m = await as('managerA')
  const o = await as('ownerA')
  await draft(m, 'Onaylı metin', ['E2E Threads'])
  await save(m)
  const id = await idByText('Onaylı metin')
  for (const action of ['submit', 'approve']) assert.equal((await api(o, `/${A}/content/${id}`, { method: 'POST', body: { action } })).status, 200, action)
  await m.reload()
  await row(m, 'Onaylı metin').getByRole('link', { name: 'Düzenle' }).click()
  await h1(m, 'İçeriği Düzenle')
  await m.waitForFunction(() => document.querySelector('#content-text')?.value === 'Onaylı metin')
  await m.getByLabel('Metin', { exact: true }).fill('Onaydan sonra değişen metin')
  await m.getByRole('button', { name: 'Değişikliği kaydet' }).click()
  await m.getByText('Önceki onay artık geçerli değil.').waitFor()
  await open(m, 'Yayın Kuyruğu')
  await row(m, 'Onaydan sonra').waitFor()
  assert.equal(await row(m, 'Onaydan sonra').getByRole('button', { name: 'Yayınla', exact: true }).count(), 0)
  const n = platformPosts().length
  assert.equal((await api(m, `/${A}/content/${id}`, { method: 'POST', body: { action: 'publish' } })).status, 409)
  assert.equal(platformPosts().length, n)
  await shot(m, '06-onay-gecersiz')
  assert.equal((await api(o, `/${A}/settings`, { method: 'PATCH', body: { requirePublishApproval: false } })).status, 200)
})

test('platform reddi: güvenli neden görünür, ham platform metni görünmez', T, async () => {
  const p = await as('managerA')
  await p.reload()
  await draft(p, 'Deneme [reddet]', ['E2E Sayfası'])
  await save(p)
  await publishNow(p, '[reddet]')
  await row(p, '[reddet]').getByText('Yayınlanamadı').first().waitFor()
  assert.equal(await p.getByText('SAHTE_HAM').count(), 0)
  await row(p, '[reddet]').getByRole('button', { name: 'Kalanları yayınla' }).waitFor()
  await row(p, '[reddet]').scrollIntoViewIfNeeded()
  await shot(p, '07-reddedildi')
})

test('yanıtı kaybolan yayın: belirsiz görünür, yeniden gönderilemez, platformdan okunarak çözülür', T, async () => {
  const p = await as('managerA')
  await draft(p, 'Deneme [belirsiz]', ['E2E Sayfası'], { link: 'https://example.com/kahve' })
  await save(p)
  await publishNow(p, '[belirsiz]')
  await row(p, '[belirsiz]').getByText('Sonuç belirsiz', { exact: true }).waitFor()
  assert.equal(await row(p, '[belirsiz]').getByRole('button', { name: /yayınla/i }).count(), 0)
  await shot(p, '08-belirsiz')
  const id = await idByText('Deneme [belirsiz]')
  const n = platformPosts().length
  assert.equal((await api(p, `/${A}/content/${id}`, { method: 'POST', body: { action: 'publish' } })).status, 409)
  await row(p, '[belirsiz]').getByRole('button', { name: 'Platformda denetle' }).click()
  await p.getByText('Gönderi platformda bulundu.').waitFor()
  await row(p, '[belirsiz]').getByRole('link', { name: 'Gönderiyi aç' }).waitFor()
  assert.equal(platformPosts().length, n)
  await shot(p, '09-belirsiz-cozuldu')
})

test('sekme yayın başlar başlamaz kapansa da tek gönderi oluşur', T, async () => {
  const p = await as('managerA')
  await draft(p, 'Sekme kapanıyor', ['E2E Threads'])
  await save(p)
  const id = await idByText('Sekme kapanıyor')
  const n = platformPosts().filter((x) => x.endsWith('threads_publish')).length
  const tab = await p.context().newPage()
  await tab.goto(`${O}/social-studio/queue`)
  await row(tab, 'Sekme kapanıyor').getByRole('button', { name: 'Yayınla', exact: true }).click()
  await row(tab, 'Sekme kapanıyor').getByRole('button', { name: 'Şimdi yayınla' }).dblclick()
  await until(async () => (await content(id)).status !== 'draft', 'yayın başladı')
  await tab.close()
  await until(async () => (await content(id)).status === 'published', 'yayınlandı')
  assert.equal(platformPosts().filter((x) => x.endsWith('threads_publish')).length, n + 1)
})

test('zamanlanır ve iptal edilir; platforma istek gitmez', T, async () => {
  const p = await as('managerA')
  await draft(p, 'Yarının gönderisi', ['E2E Threads'])
  await save(p)
  const n = platformPosts().length
  await row(p, 'Yarının').getByRole('button', { name: 'Yayınla', exact: true }).click()
  const t = new Date(Date.now() + 864e5 - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16)
  await row(p, 'Yarının').getByLabel(/^Yayın saati/).fill(t)
  await row(p, 'Yarının').getByRole('button', { name: 'Zamanla' }).click()
  await row(p, 'Yarının').getByText('Zamanlandı').waitFor()
  await shot(p, '10-zamanlandi')
  await row(p, 'Yarının').getByRole('button', { name: 'Yayını iptal et' }).click()
  await p.getByText('Yayın iptal edildi.').waitFor()
  assert.equal((await content(await idByText('Yarının gönderisi'))).status, 'cancelled')
  assert.equal(platformPosts().length, n)
})

test('platforma özel metin yazılır; her platform kendi metnini alır', T, async () => {
  const p = await as('managerA')
  await draft(p, 'Uzun ortak duyuru', ['E2E Threads', 'E2E Sayfası'])
  await p.getByLabel('Threads için ayrı metin yaz').check()
  await p.getByLabel('Threads metni').fill('Kısa Threads duyurusu')
  await shot2(p, '15-platforma-ozel-metin')
  await save(p)
  await publishNow(p, 'Uzun ortak')
  const id = await idByText('Uzun ortak duyuru')
  await until(async () => (await content(id)).status === 'published', 'iki platformda yayınlandı')
  assert.deepEqual((await content(id)).texts, { threads: 'Kısa Threads duyurusu' })
})

test('Gönderi Merkezi: süzgeç, ayrıntı, Facebook’ta düzenleme ve silme', T, async () => {
  const p = await as('managerA')
  await open(p, 'Gönderi Merkezi')
  const list = p.getByRole('list', { name: 'Gönderiler' })
  await p.getByLabel('Platform').selectOption('threads')
  await list.getByText('Kısa Threads duyurusu').waitFor()
  assert.equal(await list.getByText('Uzun ortak duyuru').count(), 0)
  await list.getByRole('button', { name: /Kısa Threads duyurusu/ }).click()
  const dlg = p.getByRole('dialog')
  await dlg.getByText(/Threads API’sinde düzenleme yok/).waitFor()
  assert.equal(await dlg.getByRole('button', { name: 'Platformdan sil' }).count(), 0)
  await dlg.getByRole('button', { name: 'Kapat' }).click()
  await p.getByLabel('Platform').selectOption('facebook')
  await list.getByText('Uzun ortak duyuru').waitFor()
  await shot2(p, '16-gonderi-merkezi')
  await list.getByRole('button', { name: /Uzun ortak duyuru/ }).click()
  await dlg.getByText('Platform gönderi kimliği').waitFor()
  await dlg.getByText(/Yayın geçmişi/).waitFor()
  await shot2(p, '17-gonderi-ayrintisi')
  await dlg.getByRole('button', { name: 'Metni düzenle' }).click()
  await dlg.getByLabel('Yeni metin').fill('Düzeltilmiş duyuru')
  await dlg.getByRole('button', { name: 'Platformda güncelle' }).click()
  await p.getByText('Gönderi platformda güncellendi.').waitFor()
  await list.getByRole('button', { name: /Düzeltilmiş duyuru/ }).click()
  await dlg.getByRole('button', { name: 'Platformdan sil' }).click()
  await dlg.getByRole('button', { name: 'Evet, platformdan sil' }).click()
  await p.getByText('Gönderi platformdan silindi.').waitFor()
  const id = await idByText('Uzun ortak duyuru')
  assert.deepEqual(Object.values((await content(id)).targets).map((t) => t.status).sort(), ['PUBLISHED', 'REMOVED'])
  assert.equal((await api(p, `/${A}/content/${id}`, { method: 'POST', body: { action: 'publish' } })).status, 409)
  await p.getByLabel('Durum').selectOption('removed')
  await list.getByText('Düzeltilmiş duyuru').waitFor()
  await shot2(p, '18-silindi')
  // İzleyici listeyi görür, değiştiremez; başka alan hiç göremez.
  const v = await as('viewerA')
  assert.equal((await api(v, `/${A}/posts`)).status, 200)
  for (const action of ['edit_post', 'remove_post']) assert.equal((await api(v, `/${A}/content/${id}`, { method: 'POST', body: { action, accountId: FB, text: 'x' } })).status, 403, action)
  assert.equal((await api(await as('adminB'), `/${A}/posts`)).status, 404)
})

test('Gönderi Merkezi: tablet, mobil ve koyu tema (Chrome öykünmesi) taşmaz', T, async () => {
  for (const [name, width, height, colorScheme] of [['tablet', 820, 1180, 'light'], ['mobil', 375, 812, 'light'], ['masaustu-koyu', 1360, 900, 'dark'], ['mobil-koyu', 375, 812, 'dark']]) {
    const p = await as('managerA', { fresh: true, ctx: { viewport: { width, height }, colorScheme } })
    // Uygulamanın kendi tema tercihi (src/lib/theme.ts).
    await p.evaluate((t) => localStorage.setItem('nahaber-theme', t), colorScheme)
    await p.goto(`${O}/social-studio/posts`)
    await p.getByRole('list', { name: 'Gönderiler' }).waitFor()
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name)
    assert.equal(await p.evaluate(() => document.documentElement.classList.contains('dark')), colorScheme === 'dark', `${name} tema`)
    await shot2(p, `19-${name}-liste`)
    await p.getByRole('button', { name: /^Ayrıntı/ }).first().click()
    await p.getByRole('dialog').getByText('Oluşturan').waitFor()
    await shot2(p, `19-${name}`)
    await p.context().close()
  }
})

test('izleyici sonuçları görür, yayınlayamaz', T, async () => {
  const p = await as('viewerA')
  await open(p, 'Yayın Kuyruğu')
  await row(p, 'Yeni sezon').waitFor()
  assert.equal(await p.getByRole('button', { name: /Yayınla|Platformda denetle|iptal/i }).count(), 0)
  const id = await idByText('Deneme [reddet]')
  for (const action of ['publish', 'cancel', 'check']) assert.equal((await api(p, `/${A}/content/${id}`, { method: 'POST', body: { action, accountId: FB } })).status, 403, action)
  await shot(p, '11-izleyici')
})

test('başka alan ve inceleme hesabı: A’nın hesabı, medyası ve içeriğiyle yayın yapılamaz', T, async () => {
  await gate({ publishing: true }) // red nedeni kapalı yayın değil, izolasyon olmalı
  const n = platformPosts().length
  const id = await idByText('Deneme [reddet]')
  const mediaId = (await db.collection('socialWorkspaceMedia').where('workspaceId', '==', A).get()).docs[0].id
  for (const [who, ws] of [['adminB', B], ['reviewer', REV]]) {
    const p = await as(who)
    assert.equal((await api(p, `/${ws}/content`, { method: 'POST', body: { text: 'x', accountIds: [FB] } })).status, 404, `${who} hesap`)
    assert.equal((await api(p, `/${ws}/content`, { method: 'POST', body: { text: 'x', accountIds: ['instagram_9900'] } })).status, 404, `${who} kurum hesabı`)
    assert.equal((await api(p, `/${ws}/content`, { method: 'POST', body: { text: 'x', mediaIds: [mediaId] } })).status, 404, `${who} medya`)
    for (const w of [ws, A]) assert.equal((await api(p, `/${w}/content/${id}`, { method: 'POST', body: { action: 'publish' } })).status, 404, `${who} yayın ${w}`)
  }
  assert.equal(platformPosts().length, n)
  const r = ctxs.reviewer
  await open(r, 'İçerik Oluştur')
  await r.getByText('İnceleme Sayfası').waitFor()
  assert.equal(await r.getByText(/KURUM HESABI|E2E Sayfası|A Instagram/).count(), 0)
  await shot(r, '12-inceleme-alani')
})

test('mobil genişlik (Chrome öykünmesi — Safari değil): yayın sonuçları taşmaz', T, async () => {
  const p = await as('managerA', { fresh: true, ctx: { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true } })
  await p.goto(`${O}/social-studio/queue`)
  await row(p, 'Yeni sezon').waitFor()
  await row(p, 'Yeni sezon').scrollIntoViewIfNeeded()
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await shot(p, '13-mobil-sonuclar')
  await p.context().close()
})

test('sızıntı: anahtar, imzalı adres ve ham platform metni hiçbir yerde yok', T, async () => {
  const LEAK = /SAHTE_|X-Goog-Signature|KURUM HESABI/
  for (const r of Object.values(ctxs).flatMap((p) => p.responses)) assert.doesNotMatch(r.text, LEAK, r.url)
  assert.doesNotMatch(state.logs, LEAK)
  for (const c of ['socialWorkspaceAudit', 'smmQueue', 'socialPublishRecords', 'socialWorkspaceContent']) for (const d of (await db.collection(c).get()).docs) assert.doesNotMatch(JSON.stringify(d.data()), LEAK, `${c}/${d.id}`)
  const recs = (await db.collection('socialPublishRecords').get()).docs.map((d) => d.data())
  assert.ok(recs.length >= 6 && recs.every((r) => r.workspaceId === A))
  assert.ok(recs.filter((r) => r.platform !== 'facebook').every((r) => r.containerId))
  // Sunucunun taklit dışında bir platform adresine çıkma denemesi olmamalı.
  assert.doesNotMatch(state.logs, /\[e2e\] engellendi: .*(facebook|instagram|threads)/)
})

test('yayın bayrağı kapalı (canlıdaki durum): yayın düğmesi yok, istek reddedilir', T, async () => {
  const p = await as('managerA')
  await draft(p, 'Bayrak kapalı', ['E2E Threads'])
  await save(p)
  const id = await idByText('Bayrak kapalı')
  const n = platformPosts().length
  await restart({ SOCIAL_WORKSPACE_PUBLISHING: '' })
  await p.goto(`${O}/social-studio/queue`)
  await row(p, 'Bayrak kapalı').waitFor()
  await p.getByText('hiçbir platforma içerik gönderilmez').waitFor()
  assert.equal(await row(p, 'Bayrak kapalı').getByRole('button', { name: 'Yayınla', exact: true }).count(), 0)
  assert.equal((await api(p, `/${A}/content/${id}`, { method: 'POST', body: { action: 'publish' } })).status, 409)
  assert.equal(platformPosts().length, n)
  await shot(p, '14-yayin-kapali')
})
