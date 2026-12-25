/**
 * NaHaber MERCEK: gerçek production derlemesi + gerçek Chrome + Firebase emülatörü + yerel Postgres.
 * Claude, ses ve web sayfaları TAKLİTTİR (preload.mjs). Önkoşullar: docs/mercek/README.md
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import ffmpeg from 'ffmpeg-static'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { as, O, startAll, state, stopAll, T } from '../social-studio-e2e/harness.mjs'
import { db } from '../social-studio-e2e/studio-seed.mjs'
import { FAKE_DATABASE_URL, runScript, runSql } from '../api-center/neonLocal.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.API_CENTER_TEST_PG)
const DB = `mk_e2e_${randomUUID().slice(0, 8)}`
const GOOD = `sk-ant-E2E-GOOD-${randomBytes(16).toString('hex')}`
const SHOTS = process.env.E2E_SHOTS || path.join(here, '.shots')
const root = `${O}/admin/mercek`
const errors = []
let p
const q = async (query) => { const [r] = await runSql(PORT, DB, [{ query, params: [] }]); return r.rows }

before(async () => {
  mkdirSync(SHOTS, { recursive: true })
  await runSql(PORT, 'postgres', [{ query: `create database ${DB}` }])
  await runScript(PORT, DB, readFileSync(path.join(here, '../../src/db/manual-migrations/0049_mercek.manual.sql'), 'utf8'))
  await runScript(PORT, DB, 'create table news_read_mirror (id text primary key, slug text, status text, published_at timestamptz, city_slug text, doc jsonb)')
  await startAll({
    NODE_OPTIONS: `--import ${path.join(here, '../social-studio-e2e/provider-preload.mjs')} --import ${path.join(here, 'preload.mjs')}`,
    DATABASE_URL: FAKE_DATABASE_URL, API_CENTER_TEST_PG: String(PORT), API_CENTER_TEST_DB: DB, API_CENTER_KEK: `e2e:${randomBytes(32).toString('hex')}`, API_CENTER_ENVIRONMENT: 'production', GOOGLE_TTS_API_KEY: 'e2e',
    MERCEK_ENABLED: 'true', MERCEK_AI_ENABLED: 'true', MERCEK_TTS_ENABLED: 'true', MERCEK_PUBLISH_ENABLED: 'true',
  })
  p = await as('superAdmin')
  p.setDefaultTimeout(15_000)
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  p.on('pageerror', (e) => errors.push(`pageerror ${e.message}`))
  p.seen = ''
  p.on('response', async (r) => { if (r.url().includes('/api/admin/mercek/') && (r.headers()['content-type'] ?? '').includes('json')) p.seen += await r.text().catch(() => '') })
}, { timeout: 180_000 })
after(async () => {
  await stopAll()
  await runSql(PORT, 'postgres', [{ query: `drop database if exists ${DB} with (force)` }])
})

const ready = (page = p) => page.waitForFunction(() => !document.querySelector('[aria-busy=true][aria-label="Yükleniyor"]'))
const go = async (id = '', page = p) => { await page.goto(`${root}${id}`); await page.getByRole('heading', { level: 1, name: 'NaHaber MERCEK' }).or(page.getByText('NaHaber MERCEK').locator('visible=true').first()).first().waitFor(); await ready(page) }
const shot = async (name, page = p, full = false) => { await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: full }) }
// Sarmalayan etiketin metni seçenekleri de içerir; alan, etiketin başından bulunur.
const field = (name) => p.locator('label').filter({ hasText: new RegExp(`^${name}`) }).locator('select').first()
const dlg = () => p.getByRole('dialog').last()
const toast = (t) => p.getByText(t).first().waitFor()
const noOverflow = async (page, name) => { const x = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); assert.ok(x <= 1, `${name}: yatay taşma ${x}px`) }
const media = (name, args) => { const f = path.join(os.tmpdir(), `mercek-${process.pid}-${name}`); execFileSync(ffmpeg, ['-v', 'error', '-y', '-f', 'lavfi', '-i', ...args, f]); const b = readFileSync(f); rmSync(f); return b }
const MP4 = media('v.mp4', ['testsrc=s=640x360:r=25:d=3', '-pix_fmt', 'yuv420p'])
const PNG = media('g.png', ['color=c=steelblue:s=900x1600', '-frames:v', '1'])
let research

test('boş giriş: karolar, seçili derinlik ve dürüst durum', T, async () => {
  await go()
  for (const t of ['Araştırma arşivi', 'Belge inceleme', 'İlişki haritası', 'Yorum stüdyosu', 'Reels stüdyosu', 'Doğrulama', 'AI ve bütçe']) await p.getByRole('navigation', { name: 'MERCEK bölümleri' }).getByRole('link', { name: t }).waitFor()
  assert.equal(await p.getByRole('radio', { name: 'Derin araştırma' }).getAttribute('aria-checked'), 'true')
  await p.getByText('Claude anahtarı eklenmedi').waitFor()
  await p.getByRole('button', { name: 'Dosyayı aç' }).waitFor()
  await shot('01-merkez-bos')
})

test('anahtar: yanlış reddedilir, doğru etkinleşir; değer hiçbir yerde kalmaz; bütçe ve etkinleştirme', T, async () => {
  await go('/butce')
  const add = async (label, key) => {
    await p.getByRole('button', { name: 'Anahtar ekle' }).click()
    await dlg().getByLabel('Ad').fill(label)
    const f = dlg().getByLabel('API anahtarı')
    assert.equal(await f.getAttribute('type'), 'password')
    await f.fill(key)
    await dlg().getByRole('button', { name: 'Kaydet' }).click()
    await p.getByRole('listitem').filter({ hasText: label }).first().waitFor()
  }
  await add('Yanlış', `sk-ant-E2E-BAD-${'0'.repeat(24)}`)
  await p.getByRole('listitem').filter({ hasText: 'Yanlış' }).getByRole('button', { name: 'Bağlantıyı test et' }).click()
  await toast(/Bağlantı kurulamadı/)
  await add('Ana hesap', GOOD)
  const row = p.getByRole('listitem').filter({ hasText: 'Ana hesap' }).first()
  await row.getByRole('button', { name: 'Bağlantıyı test et' }).click()
  await toast('Bağlantı çalışıyor')
  await row.getByRole('button', { name: 'Bunu kullan' }).click()
  await toast('Anahtar kullanımda')
  await p.getByLabel('Günlük ($)').fill('20')
  await p.getByLabel('Aylık ($)').fill('100')
  await p.getByLabel('Araştırma başına ($)').fill('15')
  await p.getByRole('button', { name: 'Sınırları kaydet' }).click()
  await toast('Sınırlar kaydedildi')
  await p.getByRole('button', { name: 'AI’yı etkinleştir' }).click()
  await p.getByText('AI çalışıyor').waitFor()
  await shot('02-butce')
  assert.ok(!(await p.content()).includes(GOOD) && !p.seen.includes(GOOD) && !p.seen.includes('nhv1.'))
  const stored = await p.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }))
  assert.ok(!stored.includes('E2E-GOOD'))
})

test('belgeyle yeni araştırma → plan → tutar onayı → tamamlanır', T, async () => {
  await go()
  await p.getByLabel('Araştırılacak konu').fill('Köprü ihalesinin bedeli neden arttı?')
  await p.locator('form input[type=file]').setInputFiles({ name: 'meclis-tutanagi.txt', mimeType: 'text/plain', buffer: Buffer.from('Meclis tutanağı, Mart 2024.\nMadde 4: ek ödeme teklifi oy çokluğuyla kabul edildi.\nToplantı sona erdi.') })
  await p.getByText('meclis-tutanagi.txt').waitFor()
  await shot('03-yeni-arastirma')
  await p.getByRole('button', { name: 'Plan hazırla' }).click()
  await p.waitForURL(/\/arastirma\/mr_/)
  research = p.url().split('/').pop().split('?')[0]
  await p.getByRole('heading', { name: 'Köprü ihalesinin maliyeti' }).waitFor()
  await p.getByText('Onay bekliyor.').waitFor()
  assert.equal((await q(`select count(*) from mercek_usage where operation='SEARCH'`))[0][0], '0')
  await shot('04-plan')
  await p.getByRole('button', { name: 'Araştırmayı başlat' }).click()
  await dlg().getByText('Tahmini üst tutar').waitFor()
  await shot('05-tutar-onayi')
  await dlg().getByRole('button', { name: 'Planı ve tutarı onayla' }).click()
  await p.getByText(/Sayfayı kapatabilirsiniz/).waitFor()
  await shot('06-suruyor')
  await p.getByText('Araştırma tamam', { exact: true }).waitFor({ timeout: 40_000 })
  await p.getByText('Köprünün sözleşme bedeli 480 milyon liradır.').waitFor()
  await p.getByText('Şüpheli metin').waitFor()
  await shot('07-dosya', p, true)
})

test('kaynak ayrıntısı, ilişki haritası, kronoloji ve soru-cevap', T, async () => {
  await p.getByRole('button', { name: /Köprü haberi|Köprü ihalesi/ }).first().click()
  await dlg().getByText('Erişim tarihi').waitFor()
  await shot('08-kaynak')
  await dlg().getByRole('button', { name: 'Kapat' }).click()
  await p.getByRole('tab', { name: 'İlişkiler' }).click()
  await p.getByText('aynı fotoğrafta (doğrulanmadı)').waitFor().catch(() => {})
  await p.getByRole('group', { name: /İlişki haritası/ }).waitFor()
  assert.ok((await p.locator('svg line[stroke-dasharray]').count()) >= 1, 'doğrulanmamış bağ kesikli')
  await shot('09-iliski-haritasi')
  await p.getByRole('tab', { name: 'Kronoloji' }).click()
  await p.getByRole('button', { name: 'Olay ekle' }).click()
  await dlg().getByLabel('Tarih yazısı').fill('Ocak 2026')
  await dlg().getByLabel('Sıralama tarihi').fill('2026-01-05')
  await dlg().getByLabel('Olay').fill('Köprü trafiğe açılmadı')
  await dlg().getByRole('button', { name: 'Kaydet' }).click()
  await p.getByText('Köprü trafiğe açılmadı').waitFor()
  await shot('10-kronoloji')
  await p.getByRole('tab', { name: 'Soru-cevap' }).click()
  await p.getByLabel('Soru', { exact: true }).fill('Bedel ne kadar?')
  await p.getByRole('button', { name: 'Sor' }).click()
  await p.getByText(/Bedel 480 milyon lira/).last().waitFor()
  await shot('11-soru-cevap')
})

const openContent = async (type) => {
  await p.goto(`${root}/arastirma/${research}`)
  await ready()
  await p.getByLabel(/^Tür/).first().selectOption({ label: type })
}
const review = async (own = false) => {
  await p.getByRole('button', { name: 'Doğrulamaya gönder' }).click()
  await p.getByRole('button', { name: 'Editör incelemesine gönder' }).click()
  const approve = p.getByRole('button', { name: 'Onayla', exact: true })
  await approve.waitFor()
  assert.equal(await approve.isDisabled(), true)
  for (const t of [/Başlık, metnin/, /İddia, olgu/, /Masumiyet/, ...(own ? [/Metindeki ad, tarih/] : [])]) { await p.getByRole('checkbox', { name: t }).click(); await p.waitForFunction((r) => [...document.querySelectorAll('label')].find((l) => new RegExp(r).test(l.textContent))?.querySelector('input')?.checked, t.source) }
  await p.getByLabel('Cevap hakkı').selectOption('NOT_NEEDED')
  await p.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent === 'Onayla' && !b.disabled))
  await approve.click()
  await dlg().getByRole('button', { name: 'Onayla' }).click()
  await p.getByText('Onaylandı', { exact: true }).first().waitFor()
}

test('yazı: üret → doğrula → onayla → Haber Masası’na yalnız “onay bekleyen” olarak gider', T, async () => {
  await openContent('Araştırma haberi')
  await p.getByRole('button', { name: 'Üret', exact: true }).click()
  await toast('İçerik hazır')
  // Doğrulanmamış ana iddia önce editör kararı ister
  await p.getByRole('button', { name: /İş artışı yasal sınırı/ }).click()
  await dlg().getByLabel('Karar').selectOption('VERIFIED')
  await dlg().getByRole('button', { name: 'Kaydet' }).click()
  await toast('Kaydedildi')
  await p.getByRole('tab', { name: /İçerikler/ }).click()
  await p.getByRole('button', { name: /Köprünün bedeli neden/ }).click()
  await p.getByLabel('Metin', { exact: false }).first().waitFor()
  await shot('12-yazi', p, true)
  await review()
  await p.getByRole('button', { name: 'Haber Masası’na gönder' }).click()
  await dlg().getByRole('button', { name: 'Gönder' }).click()
  await p.getByRole('link', { name: 'Haber Masası’nda aç' }).waitFor()
  const id = (await q(`select news_id from mercek_contents where news_id is not null`))[0][0]
  const news = (await db.collection('news').doc(id).get()).data()
  assert.equal(news.status, 'pending')
  assert.match(JSON.stringify(news.bodyBlocks ?? news.content), /NaHaber MERCEK \| Araştırma/)
  await shot('13-aktarildi')
})

test('Reels: üret → tahmini gör → seslendir → onayla → Media Studio projesi', T, async () => {
  await openContent('Reels anlatımı')
  await p.getByRole('button', { name: 'Üret', exact: true }).click()
  await toast('İçerik hazır')
  await p.getByRole('tab', { name: /İçerikler/ }).click()
  await p.getByRole('button', { name: /480 milyonluk köprü/ }).click()
  await p.getByRole('button', { name: 'Seslendir', exact: true }).click()
  await dlg().getByText('Ücretsiz kota içinde', { exact: false }).waitFor()
  assert.ok(!state.logs.includes('[e2e-tts]'), 'onaydan önce ses çağrısı yok')
  await shot('14-ses-onayi')
  await dlg().getByRole('button', { name: 'Seslendir', exact: true }).click()
  await p.getByRole('button', { name: 'Dinle' }).waitFor({ timeout: 30_000 })
  await p.getByRole('button', { name: 'Dinle' }).click()
  await p.waitForFunction(() => document.querySelector('audio')?.readyState >= 1)
  await review()
  await shot('15-reels', p, true)
  await p.getByRole('button', { name: 'Media Studio’ya aktar' }).click()
  const link = p.getByRole('link', { name: 'Video projesini aç' })
  await link.waitFor({ timeout: 60_000 })
  const e = new URL(await link.getAttribute('href'), O).searchParams.get('e')
  const cols = await db.listCollections()
  let project = null
  for (const c of cols) { const d = await c.doc(e).get(); if (d.exists) project = d.data() }
  assert.ok(project, 'proje kaydedildi')
  assert.ok(project.clips.length >= 4 && project.texts.length >= 3 && project.audio.filter((a) => a.kind === 'voice').length === 1 && project.audio.some((a) => a.kind === 'music'), JSON.stringify({ c: project.clips.length, t: project.texts.length, a: project.audio?.length }))
  await link.click()
  await p.waitForURL(/\/admin\/video\?e=/)
  await p.waitForTimeout(5000)
  await shot('16-media-studio')
  if (process.env.E2E_DEBUG) console.log('EDITOR', JSON.stringify(project).slice(0, 1800), (await p.locator('main').innerText()).slice(0, 600), errors.slice(-5))
  const title = await p.evaluate(() => [...document.querySelectorAll('input')].map((x) => x.value).join('|') + document.body.innerText)
  assert.match(title, /MERCEK · 480/)
})

test('kendi araştırmam: metin ve belge → tutar → yazdır → seslendir; Claude arama yapmaz', T, async () => {
  const count = async (w) => Number((await q(`select count(*) from mercek_usage where ${w}`))[0][0])
  const before = { all: await count('true'), content: await count(`operation='CONTENT'`) }
  await go()
  await p.getByRole('radio', { name: /Kendi araştırmam/ }).click()
  await p.getByLabel('Konu başlığı').fill('Köprünün hesabı')
  await p.getByLabel('Araştırma metniniz').fill('Belediye meclisi tutanağına göre köprünün sözleşme bedeli 480 milyon lira. Teslim tarihi iki kez ertelendi.')
  await p.locator('form input[type=file]').setInputFiles({ name: 'tutanak.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n(tutanak)') })
  await p.getByText('tutanak.pdf').waitFor()
  await noOverflow(p, 'kendi')
  await shot('30-kendi-arastirmam', p, true)
  await p.getByRole('button', { name: 'Devam et' }).click()
  await p.waitForURL(/\/arastirma\/mr_/)
  await p.getByText(/Tahmini üst tutar.*Claude Sonnet 5\.6 yazar/).waitFor()
  assert.equal(await count('true'), before.all, 'dosya açmak ücretsiz')
  assert.equal(await p.getByRole('tab', { name: 'Dosya' }).count(), 0)
  await shot('31-kendi-yazdir', p, true)
  // Tür değişince süre seçenekleri o türün sınırına göre gelir.
  await field('Süre').waitFor()
  const times = () => field('Süre').locator('option').allTextContents()
  assert.ok((await times()).includes('180 sn') && !(await times()).includes('20 dk'), 'Reels en çok 3 dakika')
  await field('Tür').selectOption('YOUTUBE')
  await field('Süre').selectOption('1200')
  assert.equal(await p.getByText('Media Studio’ya aktarım şimdilik').count(), 0)
  assert.equal(await field('Biçim').inputValue(), '16:9')
  const limit = (await q(`select value->>'perResearchLimitUsd' from mercek_settings where key = 'general'`))[0][0]
  await q(`update mercek_settings set value = jsonb_set(value, '{perResearchLimitUsd}', '0.2') where key = 'general'`)
  await p.reload()
  await field('Tür').selectOption('YOUTUBE')
  await field('Süre').selectOption('1200')
  await p.getByRole('alert').getByText(/ayrılması gerekiyor, dosyanın kalan bütçesi 0,20/).waitFor()
  assert.ok(await p.getByRole('button', { name: 'Yazdır', exact: true }).isDisabled(), 'metin tek başına sığmıyor')
  await shot('31c-sigmaz', p, true)
  await field('Tür').selectOption('REELS')
  await field('Süre').selectOption('60')
  await p.getByText(/Belgeleriniz kısaysa sığabilir/).waitFor()
  assert.ok(await p.getByRole('button', { name: 'Yazdır', exact: true }).isEnabled(), 'belgeli tahmin varsayımdır, kilitlemez')
  await field('Tür').selectOption('YOUTUBE')
  await field('Süre').selectOption('1200')
  await shot('31b-youtube', p, true)
  await field('Tür').selectOption('REELS')
  assert.equal(await field('Süre').inputValue(), '180')
  await field('Süre').selectOption('60')
  await q(`update mercek_settings set value = jsonb_set(value, '{perResearchLimitUsd}', '${limit}') where key = 'general'`)
  await p.getByRole('button', { name: 'Yazdır', exact: true }).click()
  await toast('İçerik hazır')
  await p.getByLabel('Seslendirme metni', { exact: false }).waitFor()
  await p.getByText('Kontrol etmeniz gerekenler').waitFor()
  const list = p.getByRole('region', { name: 'Senaryo ve çekim listesi' })
  await list.getByText('Köprü şantiyesinin genel görüntüsünü ekle').waitFor()
  await list.getByText(/Kurgu: .*Yavaş yakınlaşma.*Sakin/).first().waitFor()
  const [file] = await Promise.all([p.waitForEvent('download'), list.getByRole('button', { name: 'Listeyi indir' }).click()])
  assert.match(readFileSync(await file.path(), 'utf8'), /\[ \] 0:00 Video: Köprü şantiyesinin/)
  assert.deepEqual([await count('true'), await count(`operation='CONTENT'`)], [before.all + 1, before.content + 1], 'yalnız tek yazma çağrısı')
  await shot('32-kendi-metin', p, true)
  await p.getByRole('button', { name: 'Seslendir', exact: true }).click()
  await dlg().getByRole('button', { name: 'Seslendir', exact: true }).click()
  await p.getByRole('button', { name: 'Dinle' }).waitFor({ timeout: 30_000 })
  await shot('33-kendi-ses', p, true)
  // Çekim listesine gerçek dosya: video + iki görsel → aktarımda yerlerinde
  const flow = p.getByRole('region', { name: 'Video iş akışı' })
  await flow.getByText(/görüntü eksik/).waitFor()
  await flow.getByText('Ses hazır.', { exact: false }).waitFor()
  const row = (t) => list.getByRole('listitem').filter({ hasText: t }).last()
  const send = async (button, files) => { const [ch] = await Promise.all([p.waitForEvent('filechooser'), button.click()]); await ch.setFiles(files) }
  await send(row('Köprü şantiyesinin').getByRole('button', { name: 'Ekle', exact: true }), { name: 'santiye.mp4', mimeType: 'video/mp4', buffer: MP4 })
  await row('santiye.mp4').getByRole('button', { name: 'Çıkar' }).waitFor({ timeout: 30_000 })
  await flow.getByRole('button', { name: /Görüntüler 1\/5/ }).waitFor()
  await row('Boş bir köprü ayağı').getByRole('button', { name: 'Ekle', exact: true }).click()
  await send(dlg().getByRole('button', { name: 'Bilgisayardan yükle' }), [{ name: 'ayak.png', mimeType: 'image/png', buffer: PNG }, { name: 'ek.png', mimeType: 'image/png', buffer: PNG }])
  await list.getByText('Sizin eklediğiniz').waitFor({ timeout: 30_000 })
  // Kurgu seçimi değişir ve projede gerçekten uygulanır
  await list.getByRole('button', { name: '1. bölümün kurgusunu değiştir' }).click()
  await dlg().getByLabel('Ses efekti').selectOption('whoosh-up')
  await dlg().getByLabel('Görüntü efekti').selectOption('film-greni')
  await shot('33b-kurgu-secimi')
  await dlg().getByRole('button', { name: 'Kaydet' }).click()
  await list.getByText(/Kurgu: .*Film greni.*Yükselen geçiş sesi/).waitFor()
  await noOverflow(p, 'video masası')
  await shot('34-video-masasi', p, true)
  await flow.getByRole('button', { name: 'Eksik görüntüye git' }).click()
  await flow.getByRole('button', { name: 'Onaya geç' }).click()
  await review(true)
  await flow.getByRole('button', { name: 'Media Studio’ya aktar' }).click()
  const link = flow.getByRole('link', { name: 'Video projesini aç' })
  await link.waitFor({ timeout: 60_000 })
  await shot('35-aktarildi', p, true)
  const pid = new URL(await link.getAttribute('href'), O).searchParams.get('e')
  let project = null
  for (const c of await db.listCollections()) { const x = await c.doc(pid).get(); if (x.exists) project = x.data() }
  const name = (c) => project.assets.find((a) => a.id === c.assetId)?.name
  assert.equal(name(project.clips[0]), 'santiye.mp4')
  assert.ok(project.clips[0].mute && project.clips[0].outMs <= 3100)
  assert.deepEqual(project.clips.slice(-2).map(name), ['ayak.png', 'ek.png'])
  assert.deepEqual(project.audio.map((a) => a.kind), ['voice', 'music', 'sfx', 'sfx'])
  assert.equal(project.clips[0].effect, 'film-greni')
  await link.click()
  await p.waitForURL(/\/admin\/video\?e=/)
  await p.waitForTimeout(6000)
  await shot('36-kurgu')
  await p.getByTitle(/Yükselen geçiş sesi/).first().click()
  await p.getByRole('combobox', { name: 'Ses efekti' }).waitFor()
  await shot('36b-ses-efekti')
  // 20 dakikalık proje: aynı kayıttan çoğaltılır; açılır, düzenlenir, kaydedilir, dikeye geçmez
  const longId = 'ep00000000000020aa'
  const photo = project.clips.at(-1)
  let ref = null
  for (const c of await db.listCollections()) if ((await c.doc(pid).get()).exists) ref = c.doc(longId)
  await ref.set({ ...project, id: longId, title: 'Uzun video', aspect: '16:9', texts: Array.from({ length: 240 }, (_, i) => ({ ...project.texts[0], id: `yazi${i}`, text: `Altyazı ${i + 1}`, startMs: i * 4900, endMs: i * 4900 + 4500 })), clips: Array.from({ length: 240 }, (_, i) => ({ ...photo, id: `klip${i}`, inMs: 0, outMs: 5000, transition: i % 2 ? 'fade' : 'none' })) })
  const t0 = Date.now()
  await p.goto(`${O}/admin/video?e=${longId}`)
  await p.getByText('Altyazı 1', { exact: true }).first().waitFor({ timeout: 30_000 })
  console.log('# uzun proje açılış ms', Date.now() - t0)
  await p.waitForTimeout(3000)
  await shot('37-uzun-kurgu')
  await p.getByRole('button', { name: /oran/i }).first().click()
  await p.getByRole('listbox').getByText('9:16 Reels / Shorts').click()
  await p.getByText('Bu oranda video en fazla 3 dakika olabilir', { exact: false }).first().waitFor()
  assert.equal((await ref.get()).data().aspect, '16:9')
  const t1 = Date.now()
  await p.getByText('Altyazı 1', { exact: true }).first().click()
  await p.keyboard.press('Delete')
  await p.getByText('Altyazı 1', { exact: true }).first().waitFor({ state: 'detached' })
  console.log('# uzun projede silme ms', Date.now() - t1)
  for (let i = 0; i < 20 && (await ref.get()).data().texts.length !== 239; i++) await p.waitForTimeout(500)
  assert.equal((await ref.get()).data().texts.length, 239, 'uzun proje kaydedildi')
  const m = await as('superAdmin', { fresh: true, ctx: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } })
  const cid = (await q(`select id from mercek_contents where project_id = '${pid}'`))[0][0]
  const rid = (await q(`select research_id from mercek_contents where id = '${cid}'`))[0][0]
  await go(`/arastirma/${rid}?icerik=${cid}`, m)
  await m.getByRole('region', { name: 'Video iş akışı' }).waitFor()
  await noOverflow(m, 'mobil video masası')
  await shot('m-video-masasi', m, true)
  await go('', m)
  await m.getByRole('radio', { name: /Kendi araştırmam/ }).click()
  await noOverflow(m, 'mobil kendi')
  await shot('m-kendi', m, true)
})

test('takip, ayarlar, listeler ve bütçe ekranları açılır', T, async () => {
  await go('/takip')
  await p.getByRole('button', { name: 'Sayfa ekle' }).click()
  await dlg().getByLabel('Ad', { exact: true }).fill('Takip sitesi')
  await dlg().getByRole('textbox', { name: 'Adres' }).fill('https://www.takip.com/liste')
  await dlg().getByRole('button', { name: 'Kaydet' }).click()
  await p.getByRole('button', { name: 'Şimdi denetle' }).click()
  await toast('Sayfa denetlendi')
  await p.getByText('Yeni haber yok.').waitFor()
  await shot('17-takip')
  for (const [id, n] of [['arsiv', '18'], ['belgeler', '19'], ['iliskiler', '20'], ['yorum', '21'], ['reels', '22'], ['dogrulama', '23'], ['ayarlar', '24'], ['butce', '25']]) { await go(`/${id}`); assert.equal(await p.getByText('Veri alınamadı').count(), 0, id); await noOverflow(p, id); await shot(`${n}-${id}`, p, true) }
})

test('mobil: bütün ekranlar taşmadan açılır', T, async () => {
  const m = await as('superAdmin', { fresh: true, ctx: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } })
  for (const id of ['', '/arsiv', '/belgeler', '/iliskiler', '/yorum', '/reels', '/dogrulama', '/butce', '/takip', '/ayarlar', `/arastirma/${research}`]) { await go(id, m); await noOverflow(m, id || 'merkez'); await shot(`m-${id.split('/')[1] || 'merkez'}`, m) }
  for (const t of ['Kaynaklar', 'Üretim']) { await m.getByRole('tab', { name: t, exact: true }).click(); await noOverflow(m, t); await shot(`m-arastirma-${t}`, m) }
})

test('editör rolü MERCEK’i açamaz; acil durdurma çağrıları keser', T, async () => {
  const e = await as('cmsEditor', { fresh: true })
  await e.goto(`${root}`)
  await e.getByText('Yetkiniz yok').waitFor()
  await go('/butce')
  await p.getByRole('button', { name: 'Acil durdur' }).click()
  await p.getByText('Acil durdurma açık.').first().waitFor()
  const before = state.logs.split('[e2e-claude]').length
  await go(`/arastirma/${research}`)
  assert.equal(await p.getByRole('button', { name: 'Yeniden araştır' }).isDisabled(), true)
  assert.equal(state.logs.split('[e2e-claude]').length, before)
  assert.ok(!state.logs.includes(GOOD))
})

test('sayfalarda beklenmeyen hata yok', T, async () => {
  const real = errors.filter((x) => !/favicon|ERR_|Failed to load resource|net::|firestore|Firestore|Content Security Policy|preload|googlesyndication/i.test(x))
  assert.deepEqual(real, [])
})
