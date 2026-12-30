/**
 * API Merkezi › Görsel ve video ve AI Stüdyo'nun ücretsiz motoru — gerçek production derlemesi + Chrome + Firebase emülatörü + yerel Postgres.
 * Sağlayıcı yanıtları TAKLİTTİR (preload.mjs). Önkoşullar: docs/api-center/TESTING.md
 */
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { as, O, startAll, state, stopAll, T } from '../social-studio-e2e/harness.mjs'
import { FAKE_DATABASE_URL, runScript, runSql } from './neonLocal.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.API_CENTER_TEST_PG)
const DB = `ac_gv_${randomUUID().slice(0, 8)}`
const GOOD = `E2E-GOOD-KEY-${randomBytes(12).toString('hex')}`
const SHOTS = process.env.E2E_SHOTS || path.join(here, '.shots')
const errors = []
let p
let seen = ''

before(async () => {
  mkdirSync(SHOTS, { recursive: true })
  await runSql(PORT, 'postgres', [{ query: `create database ${DB}` }])
  await runScript(PORT, DB, readFileSync(path.join(here, '../../src/db/manual-migrations/0048_api_center.manual.sql'), 'utf8'))
  await startAll({
    NODE_OPTIONS: `--import ${path.join(here, '../social-studio-e2e/provider-preload.mjs')} --import ${path.join(here, 'preload.mjs')}`,
    DATABASE_URL: FAKE_DATABASE_URL, API_CENTER_TEST_PG: String(PORT), API_CENTER_TEST_DB: DB, API_CENTER_KEK: `e2e:${randomBytes(32).toString('hex')}`, API_CENTER_ENVIRONMENT: 'production',
    API_CENTER_ADMIN_ENABLED: 'true', API_GATEWAY_ENABLED: 'true', API_GATEWAY_MEDIA_ENABLED: 'true', API_USAGE_METERING_ENABLED: 'true',
  })
  p = await as('superAdmin')
  p.setDefaultTimeout(20_000)
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  p.on('pageerror', (e) => errors.push(`pageerror ${e.message}`))
  p.on('response', async (r) => { if (r.url().includes('/api/admin/')) seen += await r.text().catch(() => '') })
}, { timeout: 180_000 })
after(async () => {
  await stopAll()
  await runSql(PORT, 'postgres', [{ query: `drop database if exists ${DB} with (force)` }])
})
const shot = (name, o = {}) => p.screenshot({ path: path.join(SHOTS, `${name}.png`), ...o })
const dlg = () => p.getByRole('dialog').last()

test('anahtar girilir: yanlış anahtar açılmaz, doğrusu sınanıp başlar', T, async () => {
  await p.goto(`${O}/admin/api-merkezi/gorsel-video`)
  await p.getByRole('heading', { name: /Cloudflare/ }).first().waitFor()
  await shot('gv-01-bos', { fullPage: true })
  const card = p.locator('section', { has: p.getByRole('heading', { name: /Cloudflare/ }) }).last()
  await card.getByRole('button', { name: 'Anahtar gir' }).click()
  await dlg().getByLabel('API anahtarı').fill('E2E-BAD-KEY-000000')
  await dlg().getByLabel('Hesap kimliği').fill('a'.repeat(32))
  assert.equal(await dlg().getByRole('button', { name: 'Kaydet ve sına' }).isDisabled(), true)
  await dlg().getByRole('checkbox').check()
  await shot('gv-02-form')
  await dlg().getByRole('button', { name: 'Kaydet ve sına' }).click()
  await dlg().getByRole('alert').getByText(/Bağlantı sınaması geçmedi/).waitFor()
  await shot('gv-02b-yanlis-anahtar')
  await dlg().getByLabel('API anahtarı').fill(GOOD)
  await dlg().getByRole('button', { name: 'Kaydet ve sına' }).click()
  await p.getByText('Cloudflare Workers AI bağlandı').first().waitFor()
  await card.getByText('Bağlı', { exact: true }).waitFor()
  const stock = p.locator('section', { has: p.getByRole('heading', { name: /Pixabay/ }) }).last()
  await stock.getByRole('button', { name: 'Anahtar gir' }).click()
  await dlg().getByLabel('API anahtarı').fill(GOOD)
  await dlg().getByRole('checkbox').check()
  await dlg().getByRole('button', { name: 'Kaydet ve sına' }).click()
  await stock.getByText('Bağlı', { exact: true }).waitFor()
  await p.getByRole('button', { name: 'Şimdi kontrol et' }).click()
  await p.getByText('Sayfadan kalkmış').first().waitFor()
  await shot('gv-03-bagli', { fullPage: true })
  assert.ok(!seen.includes(GOOD) && !(await p.content()).includes(GOOD))
})

test('AI Stüdyo: ücretsiz servisle görsel üretir', T, async () => {
  await p.goto(`${O}/admin/ai-studyo?tur=image`)
  await p.locator('[data-ai-state]').first().waitFor()
  await shot('gv-04-studyo')
  const text = p.locator('textarea').first()
  await text.fill('a lighthouse at sunset')
  await shot('gv-05-form', { fullPage: true })
  assert.equal(await p.getByText(/ücretli/i).count(), 0)
  // Ücretsiz işte tek düğme vardır; onay adımı yalnız ücretli işte çıkar.
  assert.equal(await p.getByRole('button', { name: 'Planı onayla' }).count(), 0)
  await p.getByRole('button', { name: /^Görsel üret/ }).last().click()
  await p.getByText(/Sıraya alındı/).first().waitFor()
  await p.goto(`${O}/admin/ai-studyo?tur=kitaplik`)
  await p.getByText('Hazır', { exact: true }).locator('visible=true').first().waitFor({ timeout: 60_000 })
  await p.waitForTimeout(1000)
  await shot('gv-06-sonuc', { fullPage: true })
})

test('araç durumu: eksik servis adıyla söylenir, ücretli sunucuya gönderilmez', T, async () => {
  await p.goto(`${O}/admin/api-merkezi/gorsel-video`)
  const tools = p.locator('section', { has: p.getByRole('heading', { name: 'Stüdyo araçları' }) }).last()
  await tools.getByText('Ücretsiz servisi yok').waitFor()
  await tools.getByText(/^Eksik: .*avatar/).first().waitFor()
  assert.equal(await p.getByRole('heading', { name: /deAPI|Groq/ }).count(), 2)
  for (const [tur, name] of [['avatar', 'avatar'], ['sunum', 'sunum'], ['skec', 'skec'], ['film', 'film'], ['ceviri', 'ceviri'], ['muzik', 'muzik'], ['kalite', 'kalite'], ['v2v', 'v2v'], ['uzun', 'uzun']]) {
    await p.goto(`${O}/admin/ai-studyo?tur=${tur}`)
    await p.locator('[data-ai-state]').first().waitFor()
    await p.waitForTimeout(300)
    await shot(`gv-09-${name}`, { fullPage: true })
    assert.equal(await p.getByText(/ücretli GPU|, ücretli/i).locator('visible=true').count(), 0, tur)
  }
})

test('stok arşivi: arar ve projeye ekler', T, async () => {
  await p.goto(`${O}/admin/ai-studyo?tur=image`)
  await p.getByRole('button', { name: 'Stok arşivi' }).click()
  await dlg().getByLabel('Arşivde ara').fill('deniz feneri')
  await dlg().getByRole('button', { name: 'Ara', exact: true }).click()
  await dlg().getByRole('button', { name: 'Projeye ekle' }).first().waitFor()
  await p.waitForTimeout(500)
  await shot('gv-07-stok')
  await dlg().getByRole('button', { name: 'Projeye ekle' }).first().click()
  await p.waitForURL(/\/admin\/video\?e=/)
  assert.ok(!seen.includes(GOOD) && !state.logs.includes(GOOD))
})
test('telefon genişliğinde yatay taşma yok; konsolda hata yok', T, async () => {
  await p.setViewportSize({ width: 390, height: 844 })
  await p.goto(`${O}/admin/api-merkezi/gorsel-video`)
  await p.getByRole('heading', { name: /Cloudflare/ }).first().waitFor()
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  await shot('gv-08-telefon')
  assert.deepEqual(errors.filter((e) => !/net::|Failed to load resource|Content Security|CORS policy/.test(e)), [])
})
