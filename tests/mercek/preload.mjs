/**
 * Tarayıcı testinde `next start` sürecine yüklenir. Claude, Google TTS ve web sayfaları TAKLİTTİR; uygulama kodunda taklit yolu yoktur.
 * provider-preload.mjs'den sonra yüklenir; tanınmayan her dış adres onun tarafından reddedilir.
 */
import dns from 'node:dns/promises'
import { EventEmitter } from 'node:events'
import https from 'node:https'
import { syncBuiltinESMExports } from 'node:module'
import { Readable } from 'node:stream'
import { installNeonLocal } from '../api-center/neonLocal.mjs'
import { apiError, claudeFetch, pageFetch } from './claudeMock.mjs'

globalThis.__sourceShift = 1 // testteki dosyanın ilk kaynağı yüklenen belgedir
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const real = globalThis.fetch
const fetchLocal = (url, init) => real(url, init)
globalThis.fetch = async (input, init) => {
  const u = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url)
  if (u.host === 'api.anthropic.com') {
    const key = new Headers(init?.headers).get('authorization') ?? ''
    console.error(`[e2e-claude] ${u.pathname} ${key.includes('E2E-GOOD') ? 'dogru-anahtar' : 'yanlis-anahtar'}`)
    if (!key.includes('E2E-GOOD')) return apiError(401, 'invalid x-api-key')
    await wait(u.pathname.includes('models') ? 50 : 900)
    return claudeFetch(String(u), init)
  }
  if (u.host === 'texttospeech.googleapis.com' && u.pathname.endsWith('text:synthesize')) {
    const chars = JSON.stringify(JSON.parse(init.body).input).length
    const n = Math.round((chars / 14) * 24000)
    const wav = Buffer.alloc(44 + n * 2)
    wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22)
    wav.writeUInt32LE(24000, 24); wav.writeUInt32LE(48000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 2, 40)
    for (let i = 0; i < n; i++) wav.writeInt16LE(Math.round(3000 * Math.sin(i / 20)), 44 + i * 2)
    console.error('[e2e-tts] seslendirme')
    return Response.json({ audioContent: wav.toString('base64') })
  }
  // Yüklenen dosyanın denetimi: aynı adres yerel depo emülatöründen okunur.
  if (u.host === 'firebasestorage.googleapis.com') return fetchLocal(`http://127.0.0.1:9398${u.pathname}${u.search}`, init)
  return real(input, init)
}
installNeonLocal(Number(process.env.API_CENTER_TEST_PG), process.env.API_CENTER_TEST_DB)

dns.lookup = async () => [{ address: '93.184.216.34', family: 4 }]
https.request = (url, opts, cb) => {
  const r = new EventEmitter()
  r.destroy = () => {}
  r.end = () => void pageFetch(String(url)).then(async (x) => {
    const res = Readable.from([Buffer.from(await x.arrayBuffer())])
    Object.assign(res, { statusCode: x.status, headers: Object.fromEntries(x.headers) })
    cb(res)
  })
  return r
}
syncBuiltinESMExports()
