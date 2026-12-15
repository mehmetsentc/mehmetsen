/**
 * Yerel TLS geçidi. Tarayıcının çözdüğü HER alan adı buraya gelir; internete istek çıkmaz.
 *   studio.nahaber.test        → next start (production derlemesi)
 *   identitytoolkit/securetoken, firestore, firebasestorage → Firebase emülatörleri
 *   platform izin sayfaları    → aşağıdaki taklit onay sayfası
 * Taklit OAuth yalnız bu dosyada ve provider-preload.mjs içindedir; uygulama kodunda
 * taklit yolu yoktur, production derlemesinde açılamaz.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import os from 'node:os'
import path from 'node:path'

export const APP_PORT = 3177
export const TLS_PORT = 3443
const UPSTREAM = {
  'studio.nahaber.test': [APP_PORT, ''],
  'identitytoolkit.googleapis.com': [9399, '/identitytoolkit.googleapis.com'],
  'securetoken.googleapis.com': [9399, '/securetoken.googleapis.com'],
  'firestore.googleapis.com': [8385, ''],
  'firebasestorage.googleapis.com': [9398, ''],
}
const CONSENT = new Set(['threads.com', 'www.threads.com', 'threads.net', 'www.facebook.com', 'accounts.google.com', 'www.instagram.com', 'www.tiktok.com'])
export const blocked = new Set()

export async function startGateway() {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'nh-e2e-'))
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=studio.nahaber.test', '-keyout', `${dir}/k`, '-out', `${dir}/c`], { stdio: 'ignore' })
  const server = https.createServer({ key: readFileSync(`${dir}/k`), cert: readFileSync(`${dir}/c`) }, (req, res) => {
    const host = (req.headers.host ?? '').split(':')[0]
    const up = UPSTREAM[host]
    if (!up) {
      const u = new URL(req.url, `https://${host}`)
      const back = u.searchParams.get('redirect_uri')
      if (CONSENT.has(host) && back?.startsWith('https://studio.nahaber.test/')) {
        const to = (extra) => { const r = new URL(back); r.searchParams.set('state', u.searchParams.get('state') ?? ''); for (const [k, v] of Object.entries(extra)) r.searchParams.set(k, v); return r.toString().replaceAll('&', '&amp;') }
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
        return res.end(`<!doctype html><title>TAKLİT izin sayfası</title><h1>TAKLİT platform izin sayfası (${host})</h1><p>Yalnız yerel deneme.</p><a id="ok" href="${to({ code: 'E2ECODE' })}">İzin ver</a> <a id="no" href="${to({ error: 'access_denied' })}">Vazgeç</a>`)
      }
      blocked.add(host)
      res.writeHead(404)
      return res.end()
    }
    const p = http.request({ host: '127.0.0.1', port: up[0], method: req.method, path: up[1] + req.url, headers: { ...req.headers, 'x-forwarded-proto': 'https', 'x-forwarded-host': host } }, (r) => {
      res.writeHead(r.statusCode, r.headers)
      r.pipe(res)
    })
    p.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end() })
    req.pipe(p)
  })
  await new Promise((r) => server.listen(TLS_PORT, '127.0.0.1', r))
  return { close: () => { server.closeAllConnections(); server.close(); rmSync(dir, { recursive: true, force: true }) } }
}
