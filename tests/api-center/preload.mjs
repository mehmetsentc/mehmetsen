/**
 * Tarayıcı testinde `next start` sürecine yüklenir: Neon adresi yerel Postgres'e gider, sağlayıcı çağrıları
 * TAKLİT edilir. Uygulama kodunda taklit yolu yoktur. Gerçek anahtar veya gerçek sağlayıcı kullanılmaz.
 */
import { EventEmitter } from 'node:events'
import https from 'node:https'
import { syncBuiltinESMExports } from 'node:module'
import { Readable } from 'node:stream'
import { installNeonLocal } from './neonLocal.mjs'

installNeonLocal(Number(process.env.API_CENTER_TEST_PG), process.env.API_CENTER_TEST_DB)

// 0,4 saniyelik sessiz WAV (tarayıcı gerçekten çalabilsin)
const pcm = 6400
const wav = Buffer.alloc(44 + pcm)
wav.write('RIFF', 0); wav.writeUInt32LE(36 + pcm, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22)
wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(pcm, 40)

const reply = (u, auth) => {
  if (!auth.includes('E2E-GOOD-KEY')) return [401, 'application/json', Buffer.from('{"error":"invalid api key"}')]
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
