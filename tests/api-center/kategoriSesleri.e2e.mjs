/**
 * Seslendirme Stüdyosu › Seslendirme ayarları (tek sayfa) — gerçek production derlemesi + Chrome + Firebase emülatörü + yerel Postgres.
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
const TRACK = 'mu00000000000000aa'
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
  // Müzik deposunda bir müzik (yalnız emülatör)
  const fv = (v) => typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(fv) } } : { integerValue: String(v) }
  const track = { id: TRACK, name: 'Deneme Haber Müziği', url: `${O}/x.m4a`, storagePath: '', durationMs: 9000, startMs: 0, volume: 1, categories: ['tum'], active: true, createdBy: 'e2e', createdAt: 1, updatedAt: 1 }
  const put = await fetch(`http://127.0.0.1:8385/v1/projects/demo-nahaber/databases/(default)/documents/reelMusicLibrary/${TRACK}`, { method: 'PATCH', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(track).map(([k, v]) => [k, fv(v)])) }) })
  assert.ok(put.ok, await put.text())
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
const cat = (id) => p.locator(`[data-category="${id}"]`)
const shot = (name, o = {}) => p.screenshot({ path: path.join(SHOTS, `${name}.png`), ...o })

test('bütün sesler ve kalan kotalar görünür', T, async () => {
  await p.goto(`${O}/admin/media-studio/reels/ayarlar?bolum=sesler`)
  // eski bölüm adresi tek sayfayı açar
  await p.getByRole('heading', { name: 'Seslendirme ayarları', level: 2 }).first().waitFor()
  await shot('ses-00-tek-sayfa')
  await p.getByRole('button', { name: /^Bütün sesler ve kalan kullanım/ }).click()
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

  // tek çekmece: ses + müzik + paylaşım
  await cat('gundem').getByRole('button', { name: /Gündem/ }).first().click()
  const s = p.getByRole('dialog').last()
  await s.getByRole('button', { name: 'Gündem sesini seç' }).click()
  await s.getByLabel('Sağlayıcı').selectOption('azure-speech')
  await s.getByText('Emel').first().waitFor()
  await shot('ses-05-ses-sec')
  await s.getByRole('button', { name: /^Emel.*seç$/ }).first().click()
  await s.getByText(/yedek Google sesi okur/).waitFor()
  await s.getByLabel('Müzik', { exact: true }).selectOption(TRACK)
  await s.getByLabel('Sosyal medya paylaşımı').selectOption('both')
  await shot('ses-06-kategori')
  await s.getByRole('button', { name: 'Tamam' }).click()
  const txt = await cat('gundem').innerText()
  assert.match(txt, /Yedek ses okur: plan ticari/)
  assert.match(txt, /Deneme Haber Müziği/)

  // tarz müziği depodan
  await p.locator('[data-tone="vefat"]').click()
  const t = p.getByRole('dialog').last()
  await t.getByText(/müziksiz hazırlanır/).waitFor()
  await t.getByLabel('Müzik', { exact: true }).selectOption(TRACK)
  await shot('ses-07-tarz')
  await t.getByRole('button', { name: 'Tamam' }).click()
  assert.match(await p.locator('[data-tone="vefat"]').innerText(), /Deneme Haber Müziği/)

  // toplu: iki kategoriye müziksiz
  for (const id of ['ekonomi', 'teknoloji']) {
    await p.getByLabel('Kategori ara').first().fill(id === 'ekonomi' ? 'Ekonomi' : 'Teknoloji')
    await cat(id).getByRole('checkbox').check()
  }
  await p.getByRole('button', { name: 'Ses ya da müzik ver' }).click()
  const b = p.getByRole('dialog').last()
  await b.getByLabel('Toplu verilecek müzik').selectOption('off')
  await b.getByRole('button', { name: '2 kategoriye uygula' }).click()
  assert.match(await cat('teknoloji').innerText(), /Müziksiz/)
  await p.getByLabel('Kategori ara').first().fill('')

  // başka bölüme geçip dönünce taslak durur
  await p.getByRole('button', { name: /Müzik deposu/ }).first().click()
  await p.getByRole('button', { name: /^Seslendirme ayarları/ }).first().click()
  assert.match(await cat('gundem').innerText(), /Deneme Haber Müziği/)
  await shot('ses-08-kaydetmeden')

  const saved = p.waitForResponse((r) => r.url().endsWith('/api/admin/social/reels/voices') && r.request().method() === 'POST')
  const shared = p.waitForResponse((r) => r.url().includes('/category-rules') && r.request().method() === 'PUT')
  await p.getByRole('button', { name: 'Kaydet', exact: true }).click()
  const { settings } = await (await saved).json()
  assert.ok((await shared).ok())
  await p.getByText(/^Kaydedildi/).waitFor()
  const values = Object.values(settings.categoryVoices)
  assert.ok(values.includes(EMA) && values.some((v) => v.startsWith('api:azure-speech|')), JSON.stringify(settings.categoryVoices))
  assert.equal(settings.categoryRecipes.gundem.music, TRACK)
  assert.equal(settings.categoryRecipes.teknoloji.music, 'off')
  assert.equal(settings.voiceTones.vefat.musicTrackId, TRACK)
  const r = await call('GET', '/api/admin/social/reels/voices')
  for (const k of ['categoryVoices', 'categoryRecipes', 'voiceTones']) assert.deepEqual(r.body.settings[k], settings[k])
  assert.equal((await call('GET', '/api/admin/social/category-rules')).body.categories.gundem.defaultMode, 'both')

  // genel hız: yalnız değişen alan gider
  const only = p.waitForRequest((x) => x.url().endsWith('/api/admin/social/reels/voices') && x.method() === 'POST')
  await p.getByLabel('Hız ince ayarı').fill('1.2')
  await p.getByRole('button', { name: 'Kaydet', exact: true }).click()
  assert.deepEqual(Object.keys((await only).postDataJSON()), ['rate'])
  await p.reload()
  await cat('gundem').waitFor()
  assert.match(await cat('gundem').innerText(), /Deneme Haber Müziği/)
})

test('telefon genişliğinde yatay taşma yok; sır ve konsol hatası yok', T, async () => {
  await p.setViewportSize({ width: 390, height: 844 })
  await p.waitForTimeout(400)
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
  await shot('ses-09-telefon')
  await cat('gundem').scrollIntoViewIfNeeded()
  await shot('ses-10-telefon-liste')
  await cat('gundem').getByRole('button', { name: /Gündem/ }).first().click()
  await p.getByRole('dialog').getByLabel('Müzik', { exact: true }).waitFor()
  assert.ok(await p.evaluate(() => { const d = document.querySelector('[role=dialog]'); return d.scrollWidth <= d.clientWidth + 1 }))
  await shot('ses-11-telefon-kategori')
  await p.keyboard.press('Escape')
  assert.ok(!(await p.content()).includes(KEY))
  const r = await call('GET', '/api/admin/social/reels/api-voices')
  assert.ok(!JSON.stringify(r.body).includes(KEY))
  assert.equal(await p.evaluate(() => fetch('/api/admin/social/reels/api-voices').then((x) => x.status)).then((s) => s === 401 || s === 403), true)
  const mine = errors.filter((e) => !/401|403|404|503|Failed to load resource|ERR_|blocked by CORS/.test(e))
  assert.deepEqual(mine, [])
})
