/**
 * API Merkezi — gerçek production derlemesi + gerçek Chrome + Firebase emülatörü + yerel Postgres.
 * Sağlayıcı yanıtları TAKLİTTİR (preload.mjs). Önkoşullar: docs/api-center/TESTING.md
 */
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { as, O, restart, startAll, state, stopAll, T } from '../social-studio-e2e/harness.mjs'
import { FAKE_DATABASE_URL, runScript, runSql } from './neonLocal.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.API_CENTER_TEST_PG)
const DB = `ac_e2e_${randomUUID().slice(0, 8)}`
const GOOD = `E2E-GOOD-KEY-${randomBytes(12).toString('hex')}`
const SHOTS = process.env.E2E_SHOTS || path.join(here, '.shots')
const root = `${O}/admin/api-merkezi`
const errors = []
let p

before(async () => {
  mkdirSync(SHOTS, { recursive: true })
  await runSql(PORT, 'postgres', [{ query: `create database ${DB}` }])
  await runScript(PORT, DB, readFileSync(path.join(here, '../../src/db/manual-migrations/0048_api_center.manual.sql'), 'utf8'))
  await startAll({
    NODE_OPTIONS: `--import ${path.join(here, '../social-studio-e2e/provider-preload.mjs')} --import ${path.join(here, 'preload.mjs')}`,
    DATABASE_URL: FAKE_DATABASE_URL, API_CENTER_TEST_PG: String(PORT), API_CENTER_TEST_DB: DB, API_CENTER_KEK: `e2e:${randomBytes(32).toString('hex')}`, API_CENTER_ENVIRONMENT: 'production',
    API_CENTER_ADMIN_ENABLED: 'true', API_GATEWAY_ENABLED: 'true', API_GATEWAY_TTS_ENABLED: 'true', API_USAGE_METERING_ENABLED: 'true', API_AUTO_ROUTING_ENABLED: 'true',
  })
  p = await as('superAdmin')
  p.setDefaultTimeout(15_000)
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  p.on('pageerror', (e) => errors.push(`pageerror ${e.message}`))
  p.seen = ''
  p.on('response', async (r) => { if (r.url().includes('/api/admin/api-center/')) p.seen += await r.text().catch(() => '') })
}, { timeout: 180_000 })
after(async () => {
  await stopAll()
  await runSql(PORT, 'postgres', [{ query: `drop database if exists ${DB} with (force)` }])
})

const go = async (id, page = p) => { await page.goto(`${root}/${id}`); await page.getByText('API Merkezi', { exact: true }).locator('visible=true').first().waitFor(); await page.waitForFunction(() => !document.querySelector('[aria-busy=true][aria-label="Yükleniyor"]')) }
const shot = (name, page = p) => page.screenshot({ path: path.join(SHOTS, `${name}.png`) })
const dlg = () => p.getByRole('dialog').last()
const toast = (t) => p.getByText(t).first().waitFor()

test('menüden girilir; boş durumda uydurma değer yok', T, async () => {
  await p.goto(`${O}/admin`)
  const link = p.getByRole('link', { name: 'API Merkezi' })
  if (!(await link.isVisible().catch(() => false))) await p.getByText('Sistem', { exact: true }).locator('visible=true').first().click()
  await link.click()
  await p.waitForURL(/\/admin\/api-merkezi$/)
  await p.getByText('Başarı oranı (ay)').waitFor()
  assert.ok((await p.getByText('Ölçülmedi').count()) >= 6)
  assert.equal(await p.getByText('%100').count(), 0)
  await shot('01-genel-bos')
})

test('katalogdan ekle → hesap → kota doğrula → aç', T, async () => {
  await go('saglayicilar')
  await p.getByRole('button', { name: 'Katalogdan ekle' }).click()
  await dlg().getByRole('button', { name: 'Tümünü seç' }).click()
  await shot('02-katalog')
  await dlg().getByRole('button', { name: /^\d+ sağlayıcı ekle/ }).click()
  await p.getByRole('button', { name: /Onysoft/ }).click()
  await dlg().getByRole('tab', { name: 'Hesaplar' }).click()
  await dlg().getByRole('button', { name: 'Hesap ekle' }).click()
  await toast('Hesap eklendi')
  await dlg().getByText('Ana hesap · Üretim').waitFor()
  await dlg().getByLabel('Hesap açık').check()
  await dlg().getByRole('button', { name: 'Kaydet' }).click()
  await toast('Hesap kaydedildi')
  await dlg().getByRole('tab', { name: 'Kotalar' }).click()
  for (let n; (n = await dlg().getByRole('button', { name: /doğrula$/ }).count()); ) {
    await dlg().getByRole('button', { name: /doğrula$/ }).first().click()
    await p.waitForFunction((x) => [...document.querySelectorAll('[role=dialog] button')].filter((b) => /doğrula$/.test(b.textContent)).length < x, n)
  }
  await dlg().getByRole('tab', { name: 'Genel' }).click()
  await dlg().getByRole('button', { name: 'Sağlayıcıyı aç' }).click()
  await toast('Sağlayıcı açıldı')
  await shot('03-saglayici-detay')
})

test('kasa: yanlış anahtar reddedilir, doğrusu test edilip etkinleşir, değer hiçbir yerde kalmaz', T, async () => {
  await go('kasa')
  await p.getByRole('button', { name: 'Anahtar ekle' }).click()
  await dlg().getByLabel('Etiket').fill('E2E anahtarı')
  const field = dlg().getByLabel('API anahtarı')
  assert.equal(await field.getAttribute('type'), 'password')
  await field.fill('E2E-BAD-KEY-000000')
  await dlg().getByRole('button', { name: 'Kasaya kaydet' }).click()
  await p.getByRole('button', { name: 'Test et' }).click()
  await toast('Test sonucu: Anahtar geçersiz')
  await p.getByRole('button', { name: 'Yeni sürüm' }).click()
  await dlg().getByLabel('API anahtarı').fill(GOOD)
  await dlg().getByRole('checkbox').check()
  await dlg().getByRole('button', { name: 'Hazırla' }).click()
  await p.getByRole('cell', { name: 'v2' }).waitFor()
  await p.getByRole('row', { name: /v2/ }).getByRole('button', { name: 'Test et' }).click()
  await toast('Anahtar çalışıyor')
  await p.getByRole('row', { name: /v2/ }).getByRole('button', { name: 'Etkinleştir' }).click()
  await toast('Sürüm etkin')
  await shot('04-kasa')
  assert.ok(!(await p.content()).includes(GOOD))
  assert.ok(!p.seen.includes(GOOD) && !p.seen.includes('nhv1.'))
  const stored = await p.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }))
  assert.ok(!stored.includes('E2E-GOOD-KEY'))
})

test('seslendirme testi tüketim onayı ister ve ses çalınabilir', T, async () => {
  await go('saglayicilar')
  await p.getByRole('button', { name: /Onysoft/ }).click()
  await dlg().getByRole('tab', { name: 'Testler' }).click()
  const run = dlg().getByRole('button', { name: 'Seslendir', exact: true })
  assert.equal(await run.isDisabled(), true)
  await dlg().getByLabel(/kotamdan düşeceğini/).check()
  await run.click()
  const audio = dlg().getByLabel('Test sesi')
  await audio.waitFor()
  assert.ok((await audio.evaluate((a) => new Promise((r) => (a.readyState ? r(a.duration) : (a.onloadedmetadata = () => r(a.duration)), (a.onerror = () => r(0)))))) > 0.3)
  await shot('05-test')
})

test('servis ekle: imza anahtarı bir kez görünür; gerçek imzalı istek çalışır', T, async () => {
  await go('servisler')
  await p.getByRole('button', { name: 'Servis ekle' }).click()
  await dlg().getByLabel('Ad', { exact: true }).fill('E2E Medya')
  await dlg().getByLabel('Onysoft').check()
  await dlg().getByRole('button', { name: 'Kaydet' }).click()
  const id = await dlg().getByLabel('Servis kimliği').inputValue()
  const secret = await dlg().getByLabel('İmza anahtarı').inputValue()
  await dlg().getByRole('button', { name: 'Kaydettim, kapat' }).click()
  await p.reload()
  await p.getByText('E2E Medya').waitFor()
  assert.ok(!(await p.content()).includes(secret))
  const { callGateway } = await import('../../src/lib/apiCenter/client.ts')
  const send = (body, key = secret) => callGateway({ baseUrl: 'http://127.0.0.1:3177', serviceId: id, secret: key }, '/api/gateway/v1/tts/synthesize', body)
  const ok = await send({ idempotencyKey: 'e2e-istek-1', text: 'Merhaba dünya', provider: 'onysoft' })
  assert.equal(ok.status, 200, JSON.stringify(ok.body).slice(0, 300))
  assert.ok(ok.body.audioBase64)
  assert.equal((await send({ idempotencyKey: 'e2e-istek-2', text: 'x', provider: 'onysoft' }, 'yanlis')).status, 401)
  await shot('06-servisler')
})

test('genel bakış, rapor ve defter gerçek çağrıyı gösterir; CSV iner', T, async () => {
  await go('genel-bakis')
  await p.getByText('%100').first().waitFor()
  await shot('07-genel-dolu')
  await go('kotalar')
  await shot('08-kotalar')
  await p.getByRole('tab', { name: 'Rapor' }).click()
  await p.getByRole('cell', { name: 'onysoft', exact: true }).waitFor()
  const [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'CSV' }).click()])
  const csv = readFileSync(await d.path(), 'utf8')
  assert.match(csv, /onysoft/)
  assert.ok(!csv.includes(GOOD))
  await p.getByRole('tab', { name: 'Kullanım defteri' }).click()
  await p.getByRole('cell', { name: /Başarılı/ }).first().waitFor()
})

test('yönlendirme: kuru çalıştırma nedenleri gösterir, politika kaydedilir', T, async () => {
  await go('yonlendirme')
  await p.getByRole('button', { name: 'Göster' }).click()
  await p.getByText('Otomatik kullanım kapalı').first().waitFor()
  await p.getByLabel('Politika etkin').check()
  await p.getByRole('button', { name: 'Kaydet' }).click()
  await toast('Politika kaydedildi')
  await shot('09-yonlendirme')
})

test('kalan bölümler hatasız açılır; ayar kaydı ve işlem geçmişi', T, async () => {
  for (const [id, text] of [['modeller', 'Ses kütüphanesi'], ['maliyet', 'Fiyat sürümleri'], ['uyarilar', 'Şimdi denetle'], ['guvenlik', 'Eski ortam değişkenleri'], ['ayarlar', 'Eşikler ve saklama']]) {
    await go(id)
    await p.getByText(text).first().waitFor()
    await shot(`10-${id}`)
  }
  await p.getByLabel('Süre dolmadan uyar (gün)').fill('21')
  await p.getByRole('button', { name: 'Kaydet' }).click()
  await toast('Ayarlar kaydedildi')
  await go('islem-gecmisi')
  for (const a of ['settings.update', 'credential.activate', 'service.create']) await p.getByRole('cell', { name: a, exact: true }).first().waitFor()
  await shot('11-islem-gecmisi')
})

test('eski oturumda kritik işlem yeniden giriş penceresi açar ve şifreyle tamamlanır', T, async () => {
  // Sunucunun istediği anı benzetir: ilk istek 403 döner, sonrası gerçek sunucuya gider.
  let hit = 0
  await p.route('**/api/admin/api-center/settings', async (r) => (r.request().method() === 'PUT' && hit++ === 0 ? r.fulfill({ status: 403, contentType: 'application/json', body: '{"error":"Yeniden giriş","code":"REAUTH_REQUIRED"}' }) : r.continue()))
  await go('ayarlar')
  await p.getByLabel('Süre dolmadan uyar (gün)').fill('15')
  await p.getByRole('button', { name: 'Kaydet' }).click()
  await p.getByRole('heading', { name: 'Kimliğinizi doğrulayın' }).waitFor()
  await shot('12-yeniden-giris')
  const { password } = await import('../social-studio-e2e/studio-seed.mjs')
  await dlg().getByLabel('Şifre').fill('yanlis-sifre')
  await dlg().getByRole('button', { name: 'Doğrula' }).click()
  await toast('Şifre doğrulanamadı')
  await dlg().getByLabel('Şifre').fill(password)
  await dlg().getByRole('button', { name: 'Doğrula' }).click()
  await toast('Ayarlar kaydedildi')
  assert.equal(hit, 2)
  await p.unroute('**/api/admin/api-center/settings')
})

test('telefon genişliği: yatay taşma yok, bölüm seçici çalışır', T, async () => {
  await p.setViewportSize({ width: 390, height: 844 })
  for (const id of ['genel-bakis', 'saglayicilar', 'kasa', 'modeller', 'kotalar', 'maliyet', 'yonlendirme', 'servisler', 'islem-gecmisi', 'uyarilar', 'guvenlik', 'ayarlar']) {
    await go(id)
    const [sw, w] = await p.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
    assert.ok(sw <= w + 1, `${id}: taşma ${sw} > ${w}`)
    await shot(`m-${id}`)
  }
  await p.getByLabel('Bölüm', { exact: true }).selectOption('kasa')
  await p.waitForURL(/\/kasa$/)
  await p.setViewportSize({ width: 1440, height: 900 })
})

test('editör ne menüyü ne veriyi görür', T, async () => {
  const e = await as('cmsEditor')
  await e.goto(`${root}/kasa`)
  await e.getByText('Bu bölümü yalnız süper yönetici açabilir.').waitFor()
  assert.equal(await e.getByRole('link', { name: 'API Merkezi' }).count(), 0)
  await shot('13-editor', e)
})

test('tarayıcı konsolunda hata, sunucu günlüğünde anahtar yok', T, async () => {
  const own = errors.filter((x) => !/Failed to load resource|net::ERR|Firebase|firestore|WebSocket|googlesyndication/i.test(x))
  assert.deepEqual(own, [])
  assert.ok(!state.logs.includes(GOOD) && !state.logs.includes('Merhaba dünya'))
  assert.match(state.logs, /\[e2e-provider\] (POST|GET) api\.onysoft\.com/)
})

test('bayraklar kapalıyken sayfa ve uçlar yok', T, async () => {
  await restart({ API_CENTER_ADMIN_ENABLED: '', API_GATEWAY_ENABLED: '' })
  const base = 'http://127.0.0.1:3177'
  assert.equal((await fetch(`${base}/api/admin/api-center/overview`)).status, 404)
  const g = await fetch(`${base}/api/gateway/v1/status`)
  assert.ok([401, 404, 503].includes(g.status), String(g.status))
  await p.goto(`${root}/kasa`)
  await p.waitForTimeout(4000)
  await shot('14-kapali')
  assert.equal(await p.getByText('Kasa nasıl çalışır').count(), 0)
})
