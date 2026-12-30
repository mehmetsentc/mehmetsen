/**
 * API Merkezi › AI servisleri: anahtar, bütçe onayı, stüdyoda ücretli seçim, stok lisansı — gerçek production derlemesi + Chrome + Firebase emülatörü + yerel Postgres.
 * Sağlayıcı yanıtları TAKLİTTİR (preload.mjs). Önkoşullar: docs/api-center/TESTING.md
 */
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { api, as, O, startAll, state, stopAll, T } from '../social-studio-e2e/harness.mjs'
import { FAKE_DATABASE_URL, runScript, runSql } from './neonLocal.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.API_CENTER_TEST_PG)
const DB = `ac_as_${randomUUID().slice(0, 8)}`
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
    API_CENTER_ADMIN_ENABLED: 'true', API_GATEWAY_ENABLED: 'true', API_GATEWAY_MEDIA_ENABLED: 'true', API_USAGE_METERING_ENABLED: 'true', API_PAID_ROUTING_ENABLED: 'true',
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

const row = (id) => p.locator(`[data-service="${id}"]`)
const PANEL = `${O}/admin/api-merkezi/ai-servisleri`
async function link(id, fields = {}) {
  await row(id).click()
  await dlg().getByRole('button', { name: /^(Anahtar gir|Bağla)$/ }).click()
  const key = dlg().getByLabel('API anahtarı')
  if (await key.count()) await key.fill(GOOD)
  for (const [k, v] of Object.entries(fields)) await dlg().getByLabel(k).fill(v)
  assert.equal(await dlg().getByRole('button', { name: 'Kaydet ve sına' }).isDisabled(), true)
  await dlg().getByRole('checkbox').first().check()
  await dlg().getByRole('button', { name: 'Kaydet ve sına' }).click()
  await dlg().getByRole('button', { name: /Anahtarı değiştir|Bağlantı ayarları/ }).waitFor()
}
/** Panelden kaldırılan servis listede yoktur; anahtarı olunca yine görünür. Anahtarı panelin kendi uçlarıyla eklenir. */
async function linkRetired(id) {
  const call = async (method, path, body) => {
    const r = await api(p, `/../../admin/api-center/${path}`, { method, body })
    assert.equal(r.status, 200, `${method} ${path}`)
    return r.body
  }
  assert.equal(await row(id).count(), 0)
  await call('POST', 'catalog/install', { ids: [id] })
  const { account } = await call('POST', 'accounts', { providerId: id, environment: 'production', label: 'Ana', config: {} })
  const c = await call('POST', 'credentials', { accountId: account.id, label: 'K', secret: GOOD })
  const key = { credentialId: c.credentialId, versionId: c.versionId }
  assert.equal((await call('POST', 'tests/check', { kind: 'connection', accountId: account.id, ...key })).result.status, 'OK')
  await call('POST', `credentials/${key.credentialId}/activate`, { versionId: key.versionId, acceptUnverified: false })
  await call('PATCH', `accounts/${account.id}`, { enabled: true, overage: 'HARD_STOP', config: { media: 'acik' } })
  await call('PATCH', `providers/${id}`, { enabled: true })
  await p.goto(PANEL)
  await row(id).click()
}
const close = async () => { await p.keyboard.press('Escape'); await p.getByRole('dialog').waitFor({ state: 'hidden' }) }

test('liste, video tablosu ve kayıt rehberi; anahtarsız servis hazır görünmez', T, async () => {
  await p.goto(PANEL)
  await row('groq').waitFor()
  assert.ok((await p.locator('[data-service]').count()) > 15)
  assert.equal(await p.locator('[data-service][data-state^="READY"]').count(), 0)
  await shot('as-01-liste')
  await row('tavily').click()
  await dlg().getByText('Azami bütçe').waitFor()
  await shot('as-02-ayrinti')
  await close()
  await p.getByRole('tab', { name: 'Video modelleri' }).click()
  await p.getByText('Uzun video maliyeti').waitFor()
  await shot('as-03-video', { fullPage: true })
  await p.getByRole('tab', { name: 'Alınacak anahtarlar' }).click()
  await p.getByRole('heading', { name: 'Ücretsiz hakkı olanlar' }).waitFor()
  await shot('as-04-rehber', { fullPage: true })
})

test('ücretsiz servis bağlanır, denenir; ücretli servis bütçe onayı ister', T, async () => {
  await p.goto(PANEL)
  await row('groq').waitFor()
  await link('groq')
  await dlg().getByRole('button', { name: 'Ücretsiz dene' }).click()
  await dlg().getByText(/Ankara/).waitFor()
  await shot('as-05-groq')
  await close()
  await link('wikimedia-commons')
  await close()
  await linkRetired('openai')
  await dlg().getByText('Ücretli onay gerekiyor').waitFor()
  await dlg().getByRole('button', { name: 'Ücretli kullanımı onayla' }).click()
  await dlg().getByLabel('Günlük en çok ($)').fill('2')
  await dlg().getByLabel('Aylık en çok ($)').fill('1')
  await dlg().getByRole('checkbox').first().check()
  assert.equal(await dlg().getByRole('button', { name: 'Bütçeyi onayla' }).isDisabled(), true)
  await dlg().getByLabel('Aylık en çok ($)').fill('5')
  await shot('as-06-butce')
  await dlg().getByRole('button', { name: 'Bütçeyi onayla' }).click()
  await dlg().getByText('Krediyle hazır').waitFor()
  await close()
  await shot('as-07-bagli')
  assert.ok(!seen.includes(GOOD) && !(await p.content()).includes(GOOD))
})

test('stüdyo: ücretli servis elle seçilir, tutar önce görünür, sonra üretilir', T, async () => {
  await p.goto(`${O}/admin/ai-studyo?tur=image`)
  const pick = p.locator('[data-paid-choice]')
  await pick.waitFor()
  assert.equal(await pick.inputValue(), '')
  await p.locator('textarea').first().fill('a lighthouse at sunset')
  await pick.selectOption({ index: 1 })
  await p.getByText(/Toplam en çok 0,0/).first().waitFor()
  await p.getByRole('button', { name: 'Planı onayla' }).click()
  await shot('as-08-ucretli-onay', { fullPage: true })
  assert.equal(await p.getByText('ücretsiz', { exact: true }).locator('visible=true').count(), 0)
  await p.getByRole('button', { name: /^Görsel üret.*ücretli/ }).click()
  await p.getByText(/Sıraya alındı, en çok/).first().waitFor()
  await p.goto(`${O}/admin/ai-studyo?tur=kitaplik`)
  await p.getByText('Hazır', { exact: true }).locator('visible=true').first().waitFor({ timeout: 60_000 })
  await p.goto(PANEL)
  await row('openai').getByText(/Bu ay 0,/).waitFor()
})

test('müzik türleri, uzun video maliyeti, stok lisansı', T, async () => {
  await p.goto(`${O}/admin/ai-studyo?tur=muzik`)
  await p.getByRole('button', { name: 'Ses efekti' }).or(p.getByRole('radio', { name: 'Ses efekti' })).first().click()
  await p.getByText('Sesin tarifi').waitFor()
  assert.equal(await p.getByText('Söz dili').count(), 0)
  await shot('as-09-efekt', { fullPage: true })
  await p.goto(`${O}/admin/ai-studyo?tur=uzun`)
  await p.getByText('Önce ücretsiz stok arşivinde fotoğraf ara').waitFor()
  await p.getByText('Toplam maliyet').waitFor()
  await shot('as-10-uzun', { fullPage: true })
  await p.goto(`${O}/admin/ai-studyo?tur=image`)
  await p.getByRole('button', { name: 'Stok arşivi' }).click()
  await dlg().getByLabel('Arşivde ara').fill('liman')
  await dlg().getByRole('button', { name: 'Ara', exact: true }).click()
  await dlg().getByText('CC BY-SA 4.0').first().waitFor()
  await p.waitForTimeout(500)
  await shot('as-11-stok')
  await dlg().getByRole('button', { name: 'Projeye ekle' }).first().click()
  await p.waitForURL(/\/admin\/video\?e=/)
})

test('telefon ve koyu tema; taşma ve konsol hatası yok', T, async () => {
  await p.setViewportSize({ width: 390, height: 844 })
  await p.goto(PANEL)
  await row('openai').waitFor()
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  await shot('as-12-telefon')
  await row('openai').click()
  await dlg().getByText('Azami bütçe').waitFor()
  await shot('as-13-telefon-ayrinti')
  assert.ok(!seen.includes(GOOD) && !state.logs.includes(GOOD))
  assert.deepEqual(errors.filter((e) => !/net::|Failed to load resource|Content Security|CORS policy/.test(e)), [])
})
