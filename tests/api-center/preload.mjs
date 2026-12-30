/**
 * Tarayıcı testinde `next start` sürecine yüklenir: Neon adresi yerel Postgres'e gider, sağlayıcı çağrıları
 * TAKLİT edilir. Uygulama kodunda taklit yolu yoktur. Gerçek anahtar veya gerçek sağlayıcı kullanılmaz.
 */
import { EventEmitter } from 'node:events'
import https from 'node:https'
import { syncBuiltinESMExports } from 'node:module'
import { Readable } from 'node:stream'
import sharp from 'sharp'
import { installNeonLocal } from './neonLocal.mjs'

installNeonLocal(Number(process.env.API_CENTER_TEST_PG), process.env.API_CENTER_TEST_DB)

// 0,4 saniyelik sessiz WAV (tarayıcı gerçekten çalabilsin)
const pcm = 6400
const wav = Buffer.alloc(44 + pcm)
wav.write('RIFF', 0); wav.writeUInt32LE(36 + pcm, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22)
wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(pcm, 40)

// Bulanık renk geçişi: tek renk sayılmayacak kadar ayrıntılı, küçük bir görsel
const raw = Buffer.alloc(768 * 768 * 3)
for (let y = 0; y < 768; y++) for (let x = 0; x < 768; x++) raw.set([(x / 3) & 255, (y / 4 + 40 * Math.sin(x / 40)) & 255, 160 + 60 * Math.sin((x + y) / 60)], (y * 768 + x) * 3)
const photo = await sharp(raw, { raw: { width: 768, height: 768, channels: 3 } }).jpeg({ quality: 92 }).toBuffer()
const json = (b) => [200, 'application/json', Buffer.from(JSON.stringify(b))]

const reply = (u, auth) => {
  // Kampanya sayfaları ve stok görselleri anahtarsız indirilir.
  if (u.hostname === 'cdn.pixabay.com') return [200, 'image/jpeg', photo]
  if (u.hostname === 'runware.ai') return [200, 'text/html', Buffer.from(`$2 in free credits. Startup Program for free credits. ${'metin '.repeat(400)}`)]
  if (u.hostname === 'agnes-ai.com') return [200, 'text/html', Buffer.from('metin '.repeat(400))]
  if (u.hostname === 'pixabay.com') {
    if (!u.searchParams.get('key')?.includes('E2E-GOOD-KEY')) return [400, 'text/plain', Buffer.from('[ERROR 400] Invalid or missing API key')]
    const hit = (id) => ({ id, tags: 'deniz, fener', user: `taklit-${id}`, pageURL: 'https://pixabay.com/', webformatURL: `https://cdn.pixabay.com/${id}.jpg`, largeImageURL: `https://cdn.pixabay.com/${id}.jpg`, imageWidth: 768, imageHeight: 768 })
    return json({ hits: [1, 2, 3, 4, 5, 6].map(hit) })
  }
  if (u.hostname === 'upload.wikimedia.org') return [200, 'image/jpeg', photo]
  if (u.hostname === 'commons.wikimedia.org') return json({ query: { pages: [11, 12, 13].map((id) => ({ pageid: id, title: `File:Liman ${id}.jpg`, imageinfo: [{ url: `https://upload.wikimedia.org/${id}.jpg`, thumburl: `https://upload.wikimedia.org/${id}.jpg`, width: 1200, height: 1200, mime: 'image/jpeg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Liman.jpg', extmetadata: { LicenseShortName: { value: 'CC BY-SA 4.0' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' }, Artist: { value: 'Taklit Yazar' } } }] })) } })
  if (!auth.includes('E2E-GOOD-KEY')) return [401, 'application/json', Buffer.from('{"error":"invalid api key"}')]
  if (u.hostname === 'api.cloudflare.com') return json(u.pathname.includes('/ai/run/') ? { result: { image: photo.toString('base64') } } : { success: true, result: [] })
  if (u.hostname === 'api.openai.com') return json(u.pathname.includes('/images/') ? { data: [{ b64_json: photo.toString('base64') }] } : { data: [] })
  if (u.hostname === 'api.groq.com') return json(u.pathname.endsWith('/models') ? { data: [] } : { choices: [{ message: { content: 'Türkiye’nin başkenti Ankara’dır.' } }], usage: { prompt_tokens: 20, completion_tokens: 8 } })
  if (u.hostname === 'api.tavily.com') return json({ results: [{ title: 'AFAD duyurusu', url: 'https://www.afad.gov.tr/duyuru', content: 'Deprem açıklaması', published_date: '2026-12-01' }] })
  if (u.hostname === 'api.onysoft.com') return u.pathname.endsWith('/models') ? [200, 'application/json', Buffer.from('{"data":[]}')] : [200, 'audio/wav', wav]
  return [404, 'application/json', Buffer.from('{}')]
}
https.request = (url, opts, cb) => {
  const u = new URL(String(url))
  const auth = JSON.stringify(opts.headers ?? {})
  const r = new EventEmitter()
  r.destroy = () => {}
  r.end = () => {
    const [status, type, body] = reply(u, auth)
    console.error(`[e2e-provider] ${opts.method} ${u.hostname}${u.pathname} ${status}`)
    const res = Readable.from([body])
    Object.assign(res, { statusCode: status, headers: { 'content-type': type } })
    setImmediate(() => cb(res))
  }
  return r
}
syncBuiltinESMExports()
