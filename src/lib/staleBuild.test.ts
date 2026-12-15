import { describe, expect, it } from 'vitest'
import { claimStaleBuildReload, isStaleBuildError, STALE_BUILD_BOOT_SCRIPT, STALE_RELOAD_COOLDOWN_MS } from './staleBuild'

const chunk = Object.assign(new Error('Loading chunk 70500 failed.\n(error: https://www.nahaber.com/_next/static/chunks/x.js)'), { name: 'ChunkLoadError' })
const store = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}
describe('eski sürüm yenilemesi', () => {
  it('yalnız eksik dosya hatasını tanır', () => {
    expect(isStaleBuildError(chunk)).toBe(true)
    expect(isStaleBuildError(new Error('Loading CSS chunk 12 failed.'))).toBe(true)
    for (const e of [new Error('x is not a function'), new Error('Haber: Loading chunk 1 failed'), null, undefined]) expect(isStaleBuildError(e)).toBe(false)
  })
  it('bir kez yeniler, süre dolmadan tekrarlamaz', () => {
    const s = store()
    const t = 1_800_000_000_000
    expect(claimStaleBuildReload(chunk, s, t)).toBe(true)
    expect(claimStaleBuildReload(chunk, s, t + STALE_RELOAD_COOLDOWN_MS - 1)).toBe(false)
    expect(claimStaleBuildReload(chunk, s, t + STALE_RELOAD_COOLDOWN_MS)).toBe(true)
  })
  it('başka hata hakkı harcamaz; depo kapalıysa yenilemez', () => {
    const s = store()
    expect(claimStaleBuildReload(new Error('x'), s)).toBe(false)
    expect(claimStaleBuildReload(chunk, s)).toBe(true)
    const broken = { getItem: () => { throw new Error('kapalı') }, setItem: () => {} }
    expect(claimStaleBuildReload(chunk, broken)).toBe(false)
  })
})

describe('ilk açılış denetimi', () => {
  function run(opts: { src: string; online?: boolean; stored?: number; afterLoad?: boolean }) {
    const on: Record<string, Array<(e: unknown) => void>> = {}
    const m = new Map<string, string>(opts.stored ? [['nh_stale_build_reload_at', String(opts.stored)]] : [])
    let reloads = 0
    const location = { origin: 'https://www.nahaber.com', reload: () => void reloads++ }
    const storage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
    new Function('location', 'navigator', 'sessionStorage', 'addEventListener', 'removeEventListener', STALE_BUILD_BOOT_SCRIPT)(
      location, { onLine: opts.online ?? true }, storage,
      (t: string, f: (e: unknown) => void) => (on[t] ??= []).push(f),
      (t: string, f: (e: unknown) => void) => (on[t] = (on[t] ?? []).filter((x) => x !== f)),
    )
    if (opts.afterLoad) on.load!.forEach((f) => f({}))
    for (let i = 0; i < 3; i++) on.error!.forEach((f) => f({ target: { tagName: 'SCRIPT', src: opts.src } }))
    return reloads
  }
  const own = 'https://www.nahaber.com/_next/static/chunks/a.js'
  it('kendi dosyamız eksikse bir kez yeniler', () => expect(run({ src: own })).toBe(1))
  it('yabancı betik, çevrimdışı, yakın yenileme ve yükleme sonrası yenilemez', () => {
    expect(run({ src: 'https://www.googletagmanager.com/gtag.js' })).toBe(0)
    expect(run({ src: own, online: false })).toBe(0)
    expect(run({ src: own, stored: Date.now() - 1000 })).toBe(0)
    expect(run({ src: own, afterLoad: true })).toBe(0)
  })
})
