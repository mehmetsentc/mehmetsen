/** Yayın geçişi: sayfanın JS dosyası sunucuda yoksa sekme bir kez kendiliğinden yenilenir. Emülatör gerekmez. */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { APP_PORT } from './gateway.mjs'
import { startApp } from './server.mjs'

const ROOT = `http://127.0.0.1:${APP_PORT}`
const T = { timeout: 60000 }
let app, browser
before(async () => {
  app = await startApp()
  browser = await chromium.launch({ channel: 'chrome', args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] })
})
after(async () => { await browser?.close(); app?.close() })

const PAGE = /\/_next\/static\/chunks\/app\/.*page-[0-9a-f]+\.js/
/** `broken(yükleme no, adres)` doğruysa sayfanın kendi JS dosyası 404 döner. */
async function open(path, broken) {
  const ctx = await browser.newContext({ serviceWorkers: 'block' })
  const p = await ctx.newPage()
  const s = { p, loads: [], missed: 0, log: [] }
  p.on('console', (m) => s.log.push(m.text()))
  p.on('request', (r) => { if (r.isNavigationRequest() && r.frame() === p.mainFrame()) s.loads.push(new URL(r.url()).pathname) })
  await p.route(PAGE, (r) => {
    if (!broken(s.loads.length, r.request().url())) return r.continue()
    s.missed++
    return r.fulfill({ status: 404, body: '' })
  })
  await p.goto(ROOT + path)
  return s
}
const failed = (p) => p.getByText('Bir şeyler ters gitti')
const form = (p) => p.locator('input[type=password]').first().waitFor({ state: 'attached', timeout: 20000 })

test('ilk açılışta eksik dosya: bir kez yenilenir, sayfa açılır', T, async () => {
  const s = await open('/giris', (n) => n === 1)
  await form(s.p)
  await s.p.waitForTimeout(3000)
  assert.ok(s.missed > 0)
  assert.deepEqual(s.loads, ['/giris', '/giris'])
})
test('sayfa içi geçişte eksik dosya: hata ekranında kalmaz', T, async () => {
  const s = await open('/admin/social', (n, u) => n === 1 && u.includes('/login/'))
  await form(s.p)
  await s.p.waitForTimeout(3000)
  assert.ok(s.log.some((l) => l.includes('ChunkLoadError')))
  assert.deepEqual(s.loads, ['/admin/social', '/giris'])
  assert.equal(await failed(s.p).count(), 0)
})
test('dosya kalıcı olarak yoksa yenileme döngüsü olmaz', T, async () => {
  const s = await open('/giris', () => true)
  await s.p.waitForTimeout(10000)
  assert.equal(s.loads.length, 2)
})
test('hak kullanılmışsa hata ekranı durur; düğme sayfayı yeniden yükler', T, async () => {
  let fixed = false
  const s = await open('/kayit', () => false)
  await s.p.getByRole('button', { name: /^Sadece Zorunlu/ }).first().click()
  await s.p.evaluate(() => sessionStorage.setItem('nh_stale_build_reload_at', String(Date.now())))
  await s.p.unroute(PAGE)
  await s.p.route(PAGE, (r) => (!fixed && r.request().url().includes('/login/') ? r.fulfill({ status: 404, body: '' }) : r.continue()))
  await s.p.goto(ROOT + '/admin/social')
  await failed(s.p).waitFor({ timeout: 20000 })
  const n = s.loads.length
  fixed = true
  await s.p.getByRole('button', { name: 'Tekrar dene' }).click()
  await form(s.p)
  assert.equal(s.loads.length, n + 1)
})
test('sağlam sayfa yenilenmez; açıldıktan sonra düşen dosya sayfayı yenilemez', T, async () => {
  const s = await open('/giris', () => false)
  await form(s.p)
  await s.p.evaluate(() => { const e = document.createElement('script'); e.src = '/_next/static/chunks/yok.js'; document.head.append(e) })
  await s.p.waitForTimeout(3000)
  assert.equal(s.loads.length, 1)
})
