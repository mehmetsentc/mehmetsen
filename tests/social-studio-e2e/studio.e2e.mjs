/**
 * Rol bazlı tarayıcı testi: gerçek production derlemesi + gerçek Chrome + Firebase emülatörleri.
 * Çalıştırma: emülatörler açıkken `node --test studio.e2e.mjs` (önce env.sh ile `npm run build`).
 */
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { blocked, startGateway, TLS_PORT } from './gateway.mjs'
import { startApp } from './server.mjs'
import { A, B, db, emailOf, password, REV, seed, setMember, USERS } from './studio-seed.mjs'

const O = 'https://studio.nahaber.test'
const SHOTS = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../docs/social-studio/evidence/phase-03')
mkdirSync(SHOTS, { recursive: true })
let gw, app, browser
let logs = ''
const ctxs = {}
const T = { timeout: 120_000 }

before(async () => {
  await seed()
  gw = await startGateway()
  app = await startApp({ onLog: (s) => (logs += s) })
  browser = await chromium.launch({ channel: 'chrome', args: [`--host-resolver-rules=MAP * 127.0.0.1:${TLS_PORT}`, '--ignore-certificate-errors'] })
}, { timeout: 120_000 })
after(async () => {
  await browser?.close()
  app?.close()
  gw?.close()
  if (process.env.E2E_LOG) console.log(logs.slice(-6000))
})

/** Sitenin çerez penceresi: zorunlu olmayanlar reddedilir. */
async function rejectCookies(page) {
  const b = page.getByRole('button', { name: /^(Sadece Zorunlu|Reddet|Sadece Zorunlu Çerezler)/ }).first()
  await b.waitFor()
  await b.click()
}

/** Gerçek giriş formuyla oturum açar; rol başına tek bağlam. */
async function as(k, opt = {}) {
  if (ctxs[k] && !opt.fresh) return ctxs[k]
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, locale: 'tr-TR', viewport: { width: 1440, height: 900 }, ...opt.ctx })
  ctx.setDefaultTimeout(12_000)
  const page = await ctx.newPage()
  page.responses = []
  page.on('response', async (r) => { if (r.url().includes('/api/social-studio/')) page.responses.push({ url: r.url(), status: r.status(), text: await r.text().catch(() => '') }) })
  await page.goto(`${O}/social-studio`)
  await rejectCookies(page)
  await page.getByRole('link', { name: 'Giriş yap' }).first().click()
  await page.locator('input[type=email]').first().fill(emailOf(k))
  await page.locator('input[type=password]').first().fill(password)
  await page.locator('form button[type=submit]').first().click()
  await page.waitForURL(`${O}/social-studio`)
  page.k = k
  if (!opt.fresh) ctxs[k] = page
  return page
}
/** Tarayıcının kendi oturumuyla API isteği (adres çubuğundan oynama benzetimi). */
const api = (page, p, o = {}) =>
  page.evaluate(async ({ p, o }) => {
    const open = () => new Promise((res, rej) => { const r = indexedDB.open('firebaseLocalStorageDb'); r.onsuccess = () => res(r.result); r.onerror = rej })
    const idb = await open()
    const rows = await new Promise((res) => { const q = idb.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll(); q.onsuccess = () => res(q.result) })
    const token = rows.map((r) => r.value?.stsTokenManager?.accessToken).find(Boolean)
    const r = await fetch(`/api/social-studio/workspaces${p}`, { method: o.method ?? 'GET', headers: { authorization: `Bearer ${token}`, ...(o.body ? { 'content-type': 'application/json' } : {}) }, body: o.body ? JSON.stringify(o.body) : undefined })
    return { status: r.status, body: await r.json().catch(() => null) }
  }, { p, o })
const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, `${name}.png`) })
const h1 = (page, t) => page.getByRole('heading', { level: 1, name: t }).waitFor()
async function open(page, label) {
  await page.getByRole('navigation', { name: 'Social Studio' }).getByRole('link', { name: label }).click()
}

test('girişsiz kullanıcı yalnız giriş çağrısı görür', T, async () => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  await page.goto(`${O}/social-studio/accounts`)
  await page.getByRole('link', { name: 'Giriş yap' }).first().waitFor()
  assert.equal(await page.getByText('KURUM HESABI').count(), 0)
  await shot(page, '01-giris')
  await ctx.close()
})

test('CMS editörü: CMS rolü çalışma alanı kazandırmaz', T, async () => {
  const p = await as('cmsEditor')
  await p.getByText('Henüz bir çalışma alanınız yok').waitFor()
  await shot(p, '02-cms-editor-alan-yok')
  for (const w of [A, B, REV, 'ws_nahaber']) assert.equal((await api(p, `/${w}/accounts`)).status, 404, w)
})

test('Platform Süper Yönetici: açık üyelik olmadan müşteri alanına giremez', T, async () => {
  const p = await as('superAdmin')
  await p.getByText('Henüz bir çalışma alanınız yok').waitFor()
  assert.equal((await api(p, `/${A}/accounts`)).status, 404)
})

test('A Sahibi (CMS rolü yok): alan seçimi, menü, 62 hesap sayfalama, süzgeçler', T, async () => {
  const p = await as('ownerA')
  await h1(p, 'Çalışma alanı seçin')
  assert.equal(await p.getByRole('button', { name: /Ajans/ }).count(), 2)
  assert.equal(await p.getByText('Ajans B').count(), 0)
  await shot(p, '03-alan-secimi')
  await p.getByRole('button', { name: /Ajans A .*Sahib|Ajans A(?! İkinci)/ }).first().click()
  await h1(p, /Genel Bakış|Ajans A/)
  await p.getByText('Yeniden bağlantı', { exact: false }).first().waitFor()
  await shot(p, '04-genel-bakis')
  const nav = await p.getByRole('navigation', { name: 'Social Studio' }).innerText()
  for (const l of ['Genel Bakış', 'Hesap Merkezi', 'İçerik Oluştur', 'Yayın Takvimi', 'Yayın Kuyruğu', 'Gelen Kutusu', 'Etkileşim Merkezi', 'Analiz ve Raporlar', 'Kreatif Stüdyo', 'Markalar', 'Ekip ve Yetkiler', 'Ayarlar']) assert.ok(nav.includes(l), l)
  assert.doesNotMatch(nav, /Haberler|İl Ajan|Secret|Kaynaklar/)
  await open(p, 'Hesap Merkezi')
  await h1(p, 'Hesap Merkezi')
  await p.getByText('62 hesap.').waitFor()
  const seen = new Set()
  for (let n = 1; n <= 3; n++) {
    await p.getByText(`Sayfa ${n}`).waitFor()
    await p.locator('tbody tr').first().waitFor()
    assert.equal(await p.locator('tbody tr').count(), n < 3 ? 24 : 14, `sayfa ${n}`)
    for (const t of await p.locator('tbody a').evaluateAll((e) => e.map((x) => x.getAttribute('href')))) seen.add(t)
    if (n === 1) await shot(p, '05-hesap-merkezi-tablo')
    if (n < 3) { await p.getByRole('button', { name: 'Sonraki' }).click(); await p.getByText(`Sayfa ${n + 1}`).waitFor() }
  }
  assert.equal(seen.size, 62)
  assert.ok(await p.getByRole('button', { name: 'Sonraki' }).isDisabled())
  await p.getByLabel('Platform', { exact: true }).selectOption('threads')
  await p.waitForFunction(() => document.querySelectorAll('tbody tr').length === 1)
  await p.getByLabel('Platform', { exact: true }).selectOption('')
  await p.getByLabel('Marka', { exact: true }).selectOption({ label: 'Marka Kahve' })
  await p.waitForFunction(() => document.querySelectorAll('tbody tr').length === 2)
  await p.getByRole('button', { name: 'Kart görünümü' }).click()
  await p.getByText('A Threads').waitFor()
  await shot(p, '06-hesap-merkezi-kart-marka')
  await p.getByLabel('Marka', { exact: true }).selectOption('')
  await p.getByPlaceholder('Ad ya da kullanıcı adı').fill('A Facebook')
  await p.getByText('Yeniden bağlantı gerekli').last().waitFor()
})

test('platform durumu alanları ayrı gösterir; bağlan penceresi', T, async () => {
  const p = await as('ownerA')
  await open(p, 'Hesap Merkezi')
  await p.getByPlaceholder('Ad ya da kullanıcı adı').fill('')
  await p.getByRole('button', { name: /^TikTok/ }).click()
  const d = p.getByRole('dialog')
  await d.getByText(/sandbox/i).first().waitFor()
  await shot(p, '07-platform-durumu')
  await d.getByRole('button', { name: 'Kapat' }).click()
  await p.getByRole('button', { name: 'Hesap bağla' }).click()
  await p.getByRole('button', { name: 'Threads ile bağlan' }).waitFor()
  await shot(p, '08-hesap-bagla')
  await p.getByRole('dialog').getByRole('button', { name: 'Kapat' }).click()
})

async function connect(p, provider, choice = '#ok', hook) {
  await p.goto(`${O}/social-studio/accounts`)
  await p.getByRole('button', { name: 'Hesap bağla' }).click()
  await p.getByRole('button', { name: `${provider} ile bağlan` }).click()
  await p.getByText('TAKLİT platform izin sayfası').waitFor()
  await hook?.()
  await p.locator(choice).click()
  await p.waitForURL(/\/social-studio\/accounts/)
}

test('OAuth: Threads bağlanır, adres temizlenir, sahiplik başlatılan alandır', T, async () => {
  const p = await as('managerA')
  await h1(p, /Genel Bakış|Ajans A/)
  await connect(p, 'Threads')
  await p.getByRole('status').or(p.getByText(/bağlandı/i)).first().waitFor()
  await p.waitForFunction(() => location.search === '')
  const d = (await db.collection('socialAccounts').doc('threads_4440001').get()).data()
  assert.equal(d.ownership.workspaceId, A)
  await shot(p, '09-threads-baglandi')
  await connect(p, 'Threads', '#no')
  await p.getByText(/iptal|vazgeç|tamamlanmadı/i).first().waitFor()
})

test('OAuth: Facebook sayfa seçimi', T, async () => {
  const p = await as('managerA')
  await connect(p, 'Facebook')
  await p.getByRole('dialog', { name: 'Bağlanacak sayfayı seçin' }).getByText('E2E Sayfası').waitFor()
  await shot(p, '10-facebook-sayfa-secimi')
  await p.getByRole('dialog').getByRole('button', { name: 'Bağla', exact: true }).click()
  await p.getByText('E2E Sayfası bağlandı.').waitFor()
})

test('OAuth: B alanı, A’ya bağlı hesabı alamaz (owned_elsewhere)', T, async () => {
  const p = await as('adminB')
  await h1(p, /Genel Bakış|Ajans B/)
  await connect(p, 'Threads')
  await p.getByText('Bu hesap başka bir sahibe bağlı').waitFor()
  assert.equal((await db.collection('socialAccounts').doc('threads_4440001').get()).data().ownership.workspaceId, A)
  await shot(p, '11-baska-sahibe-bagli')
})

test('OAuth dönüşünde: rol düşürme ve üyelik kaldırma bağlantıyı tamamlatmaz', T, async () => {
  const p = await as('managerA')
  await db.collection('socialAccounts').doc('threads_4440001').delete()
  for (const [role, status] of [['VIEWER', 'active'], ['SOCIAL_MEDIA_MANAGER', 'removed']]) {
    await setMember(A, 'managerA', 'SOCIAL_MEDIA_MANAGER')
    await connect(p, 'Threads', '#ok', () => setMember(A, 'managerA', role, status))
    await p.getByTestId('workspace-name').first().or(p.getByText('Henüz bir çalışma alanınız yok')).first().waitFor()
    assert.equal((await db.collection('socialAccounts').doc('threads_4440001').get()).exists, false, `${role}/${status}`)
  }
  await p.getByText('Henüz bir çalışma alanınız yok').waitFor()
  await setMember(A, 'managerA', 'SOCIAL_MEDIA_MANAGER')
})

test('OAuth sırasında alan değiştirilirse hesap yine başlatılan alana yazılır', T, async () => {
  const p = await as('ownerA')
  await p.goto(`${O}/social-studio/accounts`)
  await connect(p, 'Threads', '#ok', async () => {
    const other = await p.context().newPage()
    await other.goto(`${O}/social-studio`)
    await other.getByRole('button', { name: /Ajans A İkinci/ }).click()
    await other.getByTestId('workspace-name').first().waitFor()
    await other.close()
  })
  await p.getByTestId('workspace-name').first().waitFor()
  assert.equal(await p.getByTestId('workspace-name').first().innerText(), 'Ajans A')
  const d = (await db.collection('socialAccounts').doc('threads_4440001').get()).data()
  assert.equal(d.ownership.workspaceId, A)
})

test('alan değişimi önbelleği temizler', T, async () => {
  const p = await as('ownerA')
  await open(p, 'Hesap Merkezi')
  await p.locator('tbody tr').first().waitFor()
  await p.getByRole('button', { name: 'Çalışma alanını değiştir' }).click()
  await p.getByRole('button', { name: /Ajans A İkinci/ }).click()
  await p.getByText('Henüz bağlı hesap yok').or(p.getByRole('heading', { level: 1 })).first().waitFor()
  await open(p, 'Hesap Merkezi')
  await p.getByText('Henüz bağlı hesap yok').waitFor()
  assert.equal(await p.getByText('A Instagram').count(), 0)
  await p.getByRole('button', { name: 'Çalışma alanını değiştir' }).click()
  await p.getByRole('button', { name: /Ajans A(?! İkinci)/ }).first().click()
})

test('A İzleyici: okur, yazamaz; rol yükseltemez', T, async () => {
  const p = await as('viewerA')
  await h1(p, /Genel Bakış|Ajans A/)
  const nav = await p.getByRole('navigation', { name: 'Social Studio' }).innerText()
  assert.doesNotMatch(nav, /İçerik Oluştur|Ayarlar/)
  await open(p, 'Hesap Merkezi')
  await p.locator('tbody tr').first().waitFor()
  assert.equal(await p.getByRole('button', { name: 'Hesap bağla' }).count(), 0)
  await shot(p, '12-izleyici')
  assert.equal((await api(p, `/${A}/accounts/connect`, { method: 'POST', body: { provider: 'threads' } })).status, 403)
  assert.equal((await api(p, `/${A}/members`, { method: 'PATCH', body: { uid: USERS.viewerA.uid, role: 'WORKSPACE_OWNER' } })).status, 403)
  assert.equal((await api(p, `/${A}/accounts/threads_7201`, { method: 'DELETE' })).status, 403)
  assert.equal((await db.collection('socialWorkspaceMembers').doc(`${A}__${USERS.viewerA.uid}`).get()).data().role, 'VIEWER')
  await p.goto(`${O}/social-studio/settings`)
  await p.getByText('Bu bölüm rolünüze açık değil').waitFor()
})

let mediaId, contentId
test('medya: yükle, aç, 5 dk imzalı bağlantı; B alanı erişemez', T, async () => {
  const p = await as('ownerA')
  await open(p, 'Kreatif Stüdyo')
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
  await p.locator('input[type=file]').setInputFiles({ name: 'kahve.png', mimeType: 'image/png', buffer: png })
  await p.getByText('Dosya yüklendi.').waitFor()
  await p.getByText('kahve.png').waitFor()
  await shot(p, '13-medya')
  const doc = (await db.collection('socialWorkspaceMedia').where('workspaceId', '==', A).get()).docs[0]
  mediaId = doc.id
  const signed = await api(p, `/${A}/media/${mediaId}`)
  assert.equal(signed.status, 200)
  assert.equal(new URL(signed.body.url).searchParams.get('X-Goog-Expires') !== null, true)
  assert.ok(Number(new URL(signed.body.url).searchParams.get('X-Goog-Expires')) <= 300)
  await p.locator('input[type=file]').setInputFiles({ name: 'sahte.png', mimeType: 'image/png', buffer: Buffer.from('<script>alert(1)</script>') })
  await p.getByText('Dosya yüklendi.').waitFor({ state: 'detached' })
  assert.equal((await db.collection('socialWorkspaceMedia').where('workspaceId', '==', A).get()).size, 1)
})

test('içerik: taslak → onay → deneme yayını; platforma gitmez', T, async () => {
  const p = await as('ownerA')
  await open(p, 'İçerik Oluştur')
  await p.getByLabel('Metin').fill('E2E deneme içeriği')
  await p.getByLabel('kahve.png').check()
  await p.getByRole('checkbox', { name: /A Instagram 1$|A Instagram 1 / }).first().check()
  await shot(p, '14-icerik-olustur')
  await p.getByRole('button', { name: 'Taslağı kaydet' }).click()
  await p.getByText('Taslak kaydedildi.').waitFor()
  await open(p, 'Yayın Kuyruğu')
  await p.getByRole('button', { name: 'Onaya gönder' }).click()
  await p.getByRole('button', { name: 'Onayla' }).click()
  await p.getByText('Onaylandı.').waitFor()
  await p.getByRole('button', { name: /Deneme yayın/ }).click()
  await p.getByText('Deneme — platforma gönderilmedi.').waitFor()
  await shot(p, '15-deneme-yayini')
  contentId = (await db.collection('socialWorkspaceContent').where('workspaceId', '==', A).get()).docs[0].id
})

test('B Yönetici: A’nın hesap, medya, içerik ve üye kimlikleriyle hiçbir şey yapamaz', T, async () => {
  const p = await as('adminB')
  for (const [path_, o] of [
    [`/${A}`], [`/${A}/accounts`], [`/${A}/accounts/threads_7201`], [`/${A}/media/${mediaId}`], [`/${A}/content/${contentId}`, { method: 'POST', body: { action: 'test_publish' } }], [`/${A}/members`], [`/${A}/audit`], [`/${A}/settings`, { method: 'PATCH', body: { allowSupportAccess: true } }], [`/${A}/invitations`], [`/${A}/brands`],
    [`/${B}/accounts/threads_7201`], [`/${B}/accounts/threads_7201`, { method: 'DELETE' }], [`/${B}/media/${mediaId}`], [`/${B}/media/${mediaId}`, { method: 'DELETE' }], [`/${B}/content/${contentId}`, { method: 'POST', body: { action: 'test_publish' } }], [`/${B}/accounts?brand=brand_a`],
    ['/ws_nahaber/accounts'], [`/${B}/accounts/instagram_9900`],
  ]) assert.equal((await api(p, path_, o)).status, 404, `${o?.method ?? 'GET'} ${path_}`)
  const mix = await api(p, `/${B}/content`, { method: 'POST', body: { text: 'x', accountIds: ['threads_7201'], mediaIds: [mediaId] } })
  assert.ok(mix.status >= 400, String(mix.status))
  await p.goto(`${O}/social-studio/accounts/threads_7201`)
  await p.getByText(/bulunamadı/i).first().waitFor()
  assert.equal(await p.getByText('A Threads').count(), 0)
  assert.equal((await db.collection('socialAccounts').doc('threads_7201').get()).data().status, 'active')
})

test('davet: bağlantı, kabul, üyelik kaldırma', T, async () => {
  const o = await as('ownerA')
  await open(o, 'Ekip ve Yetkiler')
  await o.getByLabel('Davet edilecek e-posta').fill(emailOf('invited'))
  await o.getByLabel('Davet rolü').selectOption('CONTENT_EDITOR')
  await o.getByLabel('Davet rolü').locator('xpath=ancestor::form').getByRole('button').click()
  const link = await o.getByLabel('Davet bağlantısı').inputValue()
  assert.match(link, /\/social-studio\/invite#/)
  await shot(await hideLink(o), '16-ekip-davet')
  const wrong = await as('viewerA')
  await wrong.goto(link)
  await wrong.getByRole('button', { name: 'Daveti kabul et' }).click()
  await wrong.getByText(/e-posta/i).first().waitFor()
  const p = await as('invited')
  await p.getByText('Henüz bir çalışma alanınız yok').waitFor()
  await p.goto(link)
  await p.getByRole('button', { name: 'Daveti kabul et' }).click()
  await p.getByTestId('workspace-name').first().waitFor()
  assert.equal(new URL(p.url()).hash, '')
  await o.reload()
  const row = o.getByRole('button', { name: /invited üyeliğini kaldır|e2e\.invited.* üyeliğini kaldır/ })
  await row.click()
  await o.getByRole('button', { name: /Evet, kaldır|Evet/ }).first().click()
  for (let i = 0; i < 50 && (await db.collection('socialWorkspaceMembers').doc(`${A}__${USERS.invited.uid}`).get()).data()?.status === 'active'; i++) await o.waitForTimeout(200)
  await open(p, 'Hesap Merkezi')
  await p.getByText('Henüz bir çalışma alanınız yok').waitFor()
  await shot(p, '17-uyelik-kaldirildi')
})
const hideLink = async (p) => { await p.getByLabel('Davet bağlantısı').evaluate((e) => { e.style.filter = 'blur(6px)' }); return p }

test('İnceleyici: yalnız kendi alanı, süreli üyelik, deneme yayını; süre bitince kapanır', T, async () => {
  const p = await as('reviewer')
  await h1(p, /Genel Bakış|Meta İnceleme/)
  await p.getByText('Bu alandan hiçbir platforma içerik gönderilmez.').waitFor()
  await open(p, 'Hesap Merkezi')
  await p.getByText('İnceleme Sayfası').waitFor()
  assert.equal(await p.locator('tbody tr').count(), 1)
  await shot(p, '18-inceleyici')
  for (const x of [`/${A}/accounts`, `/${B}/accounts`, '/ws_nahaber/accounts', `/${REV}/accounts/instagram_9900`]) assert.equal((await api(p, x)).status, 404, x)
  await p.goto(`${O}/admin`)
  await p.waitForTimeout(4000)
  assert.doesNotMatch(await p.locator('body').innerText(), /KURUM HESABI|Haber Yönetimi|Kullanıcılar/)
  await setMember(REV, 'reviewer', 'SOCIAL_MEDIA_MANAGER', 'active', Date.now() - 1000)
  assert.equal((await api(p, `/${REV}/accounts`)).status, 404)
})

test('mobil genişlik (Chrome öykünmesi — Safari değil): menü ve hesap listesi taşmaz', T, async () => {
  const p = await as('viewerA', { fresh: true, ctx: { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true } })
  await p.getByRole('button', { name: 'Menüyü aç' }).click()
  await p.getByRole('dialog', { name: 'Menü' }).getByRole('link', { name: 'Hesap Merkezi' }).click()
  await h1(p, 'Hesap Merkezi')
  await p.getByRole('button', { name: 'Kart görünümü' }).click()
  await p.getByText('A Instagram 1', { exact: true }).waitFor()
  await shot(p, '19-mobil')
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await p.context().close()
})

test('sızıntı: hiçbir yanıtta, depoda, günlükte anahtar ya da başka alan verisi yok', T, async () => {
  const all = Object.values(ctxs).flatMap((p) => p.responses)
  assert.ok(all.length > 50, String(all.length))
  for (const r of all) assert.doesNotMatch(r.text, /SAHTE_|KURUM HESABI|connectedBy|accessToken"/, r.url)
  for (const r of ctxs.viewerA.responses) assert.doesNotMatch(r.text, /B GİZLİ/)
  const ls = await ctxs.ownerA.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))
  assert.doesNotMatch(ls, /SAHTE_|accessToken/)
  assert.doesNotMatch(logs, /SAHTE_|E2ECODE/)
  for (const d of (await db.collection('socialWorkspaceAudit').get()).docs) assert.doesNotMatch(JSON.stringify(d.data()), /SAHTE_|E2ECODE/)
})

test('bayrak kapalı (canlıdaki durum): panel ve API 404', T, async () => {
  app.close()
  await new Promise((r) => setTimeout(r, 1500))
  app = await startApp({ onLog: (s) => (logs += s), env: { SOCIAL_WORKSPACES_ENABLED: '' } })
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true })
  const p = await ctx.newPage()
  for (const u of ['/social-studio', '/social-studio/accounts']) assert.equal((await p.goto(O + u)).status(), 404, u)
  await ctx.close()
  for (const path_ of ['', `/${A}/accounts`]) assert.equal((await api(ctxs.ownerA, path_)).status, 404, path_)
})
