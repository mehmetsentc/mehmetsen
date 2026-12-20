/**
 * Seslendirme Stüdyosu › Kategori sesleri — gerçek production derlemesi + Chrome + Firebase emülatörü + yerel Postgres.
 * Sağlayıcı yanıtları TAKLİTTİR (preload.mjs). Önkoşullar: docs/api-center/TESTING.md
 * Derleme ayrıca NEXT_PUBLIC_MEDIA_STUDIO_V2_SHELL_ENABLED=true ister (canlıdaki Medya Stüdyosu görünümü).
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
const DB = `ac_ses_${randomUUID().slice(0, 8)}`
const KEY = `E2E-GOOD-KEY-${randomBytes(12).toString('hex')}`
const SHOTS = process.env.E2E_SHOTS || path.join(here, '.shots')
const EMA = 'api:onysoft|ema/ema-lightning|default'
const errors = []
let p

const call = (method, url, body) => p.evaluate(async ({ method, url, body }) => {
  const idb = await new Promise((res, rej) => { const r = indexedDB.open('firebaseLocalStorageDb'); r.onsuccess = () => res(r.result); r.onerror = rej })
  const rows = await new Promise((res) => { const q = idb.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll(); q.onsuccess = () => res(q.result) })
  const token = rows.map((r) => r.value?.stsTokenManager?.accessToken).find(Boolean)
  const r = await fetch(url, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  return { status: r.status, body: await r.json().catch(() => null) }
}, { method, url, body })
const ac = async (method, url, body) => {
  const r = await call(method, `/api/admin/api-center/${url}`, body)
  assert.ok(r.status < 300, `${method} ${url}: ${r.status} ${JSON.stringify(r.body)}`)
  return r.body
}
async function connect(provider, account) {
  const { account: a } = await ac('POST', 'accounts', { providerId: provider, environment: 'production', label: 'Ana', ...(provider === 'azure-speech' ? { config: { region: 'swedencentral' } } : {}) })
  const c = await ac('POST', 'credentials', { accountId: a.id, label: 'Anahtar', secret: KEY })
  await ac('POST', `credentials/${c.credentialId}/activate`, { versionId: c.versionId, acceptUnverified: true })
  for (const x of (await ac('GET', `providers/${provider}`)).quotas) await ac('PATCH', `quotas/${x.id}`, { confirmLimit: true })
  await ac('PATCH', `providers/${provider}`, { enabled: true })
  await ac('PATCH', `accounts/${a.id}`, { enabled: true, overage: 'HARD_STOP', ...account })
}

before(async () => {
  mkdirSync(SHOTS, { recursive: true })
  await runSql(PORT, 'postgres', [{ query: `create database ${DB}` }])
  await runScript(PORT, DB, readFileSync(path.join(here, '../../src/db/manual-migrations/0048_api_center.manual.sql'), 'utf8'))
  await startAll({
    NODE_OPTIONS: `--import ${path.join(here, '../social-studio-e2e/provider-preload.mjs')} --import ${path.join(here, 'preload.mjs')}`,
    DATABASE_URL: FAKE_DATABASE_URL, API_CENTER_TEST_PG: String(PORT), API_CENTER_TEST_DB: DB, API_CENTER_KEK: `e2e:${randomBytes(32).toString('hex')}`, API_CENTER_ENVIRONMENT: 'production',
    API_CENTER_ADMIN_ENABLED: 'true', API_GATEWAY_ENABLED: 'true', API_GATEWAY_TTS_ENABLED: 'true', API_USAGE_METERING_ENABLED: 'true',
  })
  p = await as('superAdmin')
  p.setDefaultTimeout(8_000)
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  p.on('pageerror', (e) => errors.push(`pageerror ${e.message}`))
  const all = { onysoft: { commercialUse: 'ALLOWED' }, inworld: { commercialUse: 'ALLOWED' }, 'azure-speech': { commercialUse: 'NOT_ALLOWED' }, elevenlabs: { commercialUse: 'NOT_ALLOWED' }, 'voice-rss': { commercialUse: 'UNKNOWN' } }
  await ac('POST', 'catalog/install', { ids: Object.keys(all) })
  await Promise.all(Object.entries(all).map(([id, a]) => connect(id, a)))
}, { timeout: 120_000 })
after(async () => {
  if (process.env.E2E_LOG_ERR) console.log(state.logs.slice(-3000))
  await stopAll()
  await runSql(PORT, 'postgres', [{ query: `drop database if exists ${DB} with (force)` }])
})

const browser = (id = 'liste') => p.locator(`[data-voice-browser="${id}"]`)
const row = (name, id) => browser(id).locator(`[data-voice="${name}"]`)
const shot = (name, o = {}) => p.screenshot({ path: path.join(SHOTS, `${name}.png`), ...o })

test('bütün sesler ve kalan kotalar görünür', T, async () => {
  await p.goto(`${O}/admin/media-studio/reels/ayarlar?bolum=sesler`)
  await p.locator('[data-quota="api"]').waitFor()
  const quota = await p.locator('[data-quota="api"]').innerText()
  for (const name of ['Onysoft', 'Azure', 'ElevenLabs', 'Inworld', 'Voice RSS']) assert.ok(quota.includes(name), name)
  assert.ok(!/NaN|undefined|null/.test(quota), quota)
  console.log(quota.replace(/\n+/g, ' | '))
  await shot('ses-01-ust')
  await shot('ses-02-tam', { fullPage: true })
})

test('süzgeçler: sağlayıcı, cinsiyet, durum, arama', T, async () => {
  const b = browser()
  const count = async () => Number((await b.getByRole('status').innerText()).replace(/\D/g, ''))
  const total = await count()
  await b.getByLabel('Sağlayıcı').selectOption('onysoft')
  await row(EMA).waitFor()
  assert.ok(await count() < total)
  await b.getByLabel('Sağlayıcı').selectOption('azure-speech')
  await b.getByText('Plan ticari kullanıma izin vermiyor').first().waitFor()
  const azure = await count()
  await b.getByRole('radio', { name: 'Erkek' }).click()
  assert.ok(await count() < azure)
  await b.getByLabel('Kullanım durumu').selectOption('ready')
  await b.getByText('Eşleşen ses yok').waitFor()
  await b.getByLabel('Sağlayıcı').selectOption('')
  await b.getByRole('radio', { name: 'Tümü' }).click()
  await b.getByLabel('Kullanım durumu').selectOption('all')
  assert.equal(await count(), total)
  await b.getByLabel('Ses ara').fill('ema onysoft')
  await row(EMA).waitFor()
  await shot('ses-03-arama')
})

test('dinle: kota düşer, ikinci dinleme sağlayıcıya gitmez', T, async () => {
  const hits = () => (state.logs.match(/\[e2e-provider\] POST api\.onysoft\.com/g) ?? []).length
  const start = hits()
  const left = () => row(EMA).innerText()
  const before = await left()
  const listen = row(EMA).getByRole('button', { name: /Ema/ }).first()
  await listen.click()
  await p.waitForFunction(({ s, b }) => document.querySelector(s)?.innerText !== b, { s: `[data-voice-browser="liste"] [data-voice="${EMA}"]`, b: before })
  assert.equal(hits(), start + 1)
  await p.waitForTimeout(1200)
  await listen.click()
  await p.waitForTimeout(1500)
  assert.equal(hits(), start + 1)
})

test('sesi kategorilere ver, satırdan seç, kaydet, yeniden aç', T, async () => {
  await row(EMA).getByRole('button', { name: /kategorilere ver/ }).click()
  const d = p.getByRole('dialog').last()
  await d.getByLabel('Kategori ara').fill('spor')
  await d.getByRole('checkbox', { name: /^Spor/ }).first().check()
  await shot('ses-04-kategoriye-ver')
  await d.getByRole('button', { name: /1 kategoriye ver/ }).click()
  await row(EMA).getByText('1 kategoride').waitFor()

  await p.getByRole('button', { name: 'Gündem sesi', exact: true }).click()
  const s = p.getByRole('dialog').last()
  await s.getByLabel('Sağlayıcı').selectOption('azure-speech')
  await s.getByText('Emel').first().waitFor()
  await shot('ses-05-ses-sec')
  await s.getByRole('button', { name: /^Emel.*seç$/ }).first().click()
  await p.getByText(/Yedek ses okur: plan ticari/).first().waitFor()
  await p.getByRole('button', { name: 'Gündem sesi', exact: true }).scrollIntoViewIfNeeded()
  await shot('ses-06-kategoriler')

  const saved = p.waitForResponse((r) => r.url().endsWith('/api/admin/social/reels/voices') && r.request().method() === 'POST')
  await p.getByRole('button', { name: 'Kaydet', exact: true }).click()
  const { settings } = await (await saved).json()
  const values = Object.values(settings.categoryVoices)
  assert.ok(values.includes(EMA) && values.some((v) => v.startsWith('api:azure-speech|')), JSON.stringify(settings.categoryVoices))
  const r = await call('GET', '/api/admin/social/reels/voices')
  assert.deepEqual(r.body.settings.categoryVoices, settings.categoryVoices)
})

test('telefon genişliğinde yatay taşma yok; sır ve konsol hatası yok', T, async () => {
  await p.setViewportSize({ width: 390, height: 844 })
  await p.waitForTimeout(400)
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
  await browser().scrollIntoViewIfNeeded()
  await shot('ses-07-telefon')
  assert.ok(!(await p.content()).includes(KEY))
  const r = await call('GET', '/api/admin/social/reels/api-voices')
  assert.ok(!JSON.stringify(r.body).includes(KEY))
  assert.equal(await p.evaluate(() => fetch('/api/admin/social/reels/api-voices').then((x) => x.status)).then((s) => s === 401 || s === 403), true)
  const mine = errors.filter((e) => !/401|403|404|503|Failed to load resource|ERR_|blocked by CORS/.test(e))
  assert.deepEqual(mine, [])
})
