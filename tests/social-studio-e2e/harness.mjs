/** Tarayıcı testlerinin ortak parçası: geçit, production derlemesi, Chrome, giriş ve oturumlu API isteği. */
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { startGateway, TLS_PORT } from './gateway.mjs'
import { startApp } from './server.mjs'
import { emailOf, password, seed } from './studio-seed.mjs'

export const O = 'https://studio.nahaber.test'
export const T = { timeout: 120_000 }
export const ctxs = {}
export const state = { logs: '', app: null, browser: null, gw: null, env: {} }

export async function startAll(env = {}) {
  state.env = env
  await seed()
  state.gw = await startGateway()
  state.app = await startApp({ onLog: (s) => (state.logs += s), env })
  state.browser = await chromium.launch({ channel: 'chrome', args: [`--host-resolver-rules=MAP * 127.0.0.1:${TLS_PORT}`, '--ignore-certificate-errors'] })
}
export async function stopAll() {
  await state.browser?.close()
  state.app?.close()
  state.gw?.close()
  if (process.env.E2E_LOG) console.log(state.logs.slice(-6000))
}
export async function restart(env) {
  state.app.close()
  await new Promise((r) => setTimeout(r, 1500))
  state.app = await startApp({ onLog: (s) => (state.logs += s), env: { ...state.env, ...env } })
}

/** Sitenin çerez penceresi: zorunlu olmayanlar reddedilir. */
export async function rejectCookies(page) {
  const b = page.getByRole('button', { name: /^(Sadece Zorunlu|Reddet|Sadece Zorunlu Çerezler)/ }).first()
  await b.waitFor()
  await b.click()
}

/** Gerçek giriş formuyla oturum açar; rol başına tek bağlam. */
export async function as(k, opt = {}) {
  if (ctxs[k] && !opt.fresh) return ctxs[k]
  const ctx = await state.browser.newContext({ ignoreHTTPSErrors: true, locale: 'tr-TR', viewport: { width: 1440, height: 900 }, ...opt.ctx })
  ctx.setDefaultTimeout(12_000)
  const page = await ctx.newPage()
  page.responses = []
  page.on('response', async (r) => { if (r.url().includes('/api/social-studio/')) page.responses.push({ url: r.url(), status: r.status(), text: await r.text().catch(() => '') }) })
  await page.goto(`${O}/social-studio`)
  await rejectCookies(page)
  await page.getByRole('link', { name: 'Giriş yap' }).first().click()
  await page.locator('input[type=email]').first().fill(emailOf(k))
  await page.locator('input[type=password]').first().fill(password)
  await page.locator('form button[type=submit]').first().click()
  await page.waitForURL(`${O}/social-studio`)
  page.k = k
  if (!opt.fresh) ctxs[k] = page
  return page
}
/** Tarayıcının kendi oturumuyla API isteği (adres çubuğundan oynama benzetimi). */
export const api = (page, p, o = {}) =>
  page.evaluate(async ({ p, o }) => {
    const open = () => new Promise((res, rej) => { const r = indexedDB.open('firebaseLocalStorageDb'); r.onsuccess = () => res(r.result); r.onerror = rej })
    const idb = await open()
    const rows = await new Promise((res) => { const q = idb.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll(); q.onsuccess = () => res(q.result) })
    const token = rows.map((r) => r.value?.stsTokenManager?.accessToken).find(Boolean)
    const r = await fetch(`/api/social-studio/workspaces${p}`, { method: o.method ?? 'GET', headers: { authorization: `Bearer ${token}`, ...(o.body ? { 'content-type': 'application/json' } : {}) }, body: o.body ? JSON.stringify(o.body) : undefined })
    return { status: r.status, body: await r.json().catch(() => null) }
  }, { p, o })
export function shots(phase) {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../docs/social-studio/evidence', phase)
  mkdirSync(dir, { recursive: true })
  return (page, name, o = {}) => page.screenshot({ path: path.join(dir, `${name}.png`), ...o })
}
export const h1 = (page, t) => page.getByRole('heading', { level: 1, name: t }).waitFor()
export async function open(page, label) {
  await page.getByRole('navigation', { name: 'Social Studio' }).getByRole('link', { name: label }).click()
}

export async function connect(p, provider, choice = '#ok', hook) {
  await p.goto(`${O}/social-studio/accounts`)
  await p.getByRole('button', { name: 'Hesap bağla' }).click()
  await p.getByRole('button', { name: `${provider} ile bağlan` }).click()
  await p.getByText('TAKLİT platform izin sayfası').waitFor()
  await hook?.()
  await p.locator(choice).click()
  await p.waitForURL(/\/social-studio\/accounts/)
}
