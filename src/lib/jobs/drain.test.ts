import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'

const KEY = Symbol.for('nahaber.drain')
const reset = () => void delete (globalThis as unknown as Record<symbol, unknown>)[KEY]
const { activeWork, beginWork, drain, installDrain, isDraining } = await import('./drain')
const quiet = { pollMs: 5, settleMs: 0, log: () => undefined }

beforeEach(reset)
afterEach(() => {
  reset()
  vi.unstubAllEnvs()
})

describe('yumuşak kapanış', () => {
  it('açık iş yoksa beklemeden çıkar', async () => {
    const exit = vi.fn()
    await drain({ ...quiet, exit, settleMs: 10_000 })
    expect(exit).toHaveBeenCalledOnce()
  })

  it('açık işler bitmeden çıkmaz; kapanırken başlayan iş de beklenir', async () => {
    const exit = vi.fn()
    const a = beginWork('a')
    const p = drain({ ...quiet, exit })
    expect(isDraining()).toBe(true)
    const b = beginWork('b')
    a()
    await new Promise((r) => setTimeout(r, 30))
    expect(exit).not.toHaveBeenCalled()
    b()
    await p
    expect(exit).toHaveBeenCalledOnce()
  })

  it('hiç bitmeyen iş süre sınırında bırakılır; süresi dolan kayıt sayılmaz', async () => {
    const exit = vi.fn()
    beginWork('takılı')
    await drain({ ...quiet, exit, maxMs: 30 })
    expect(exit).toHaveBeenCalledOnce()
    reset()
    beginWork('eski', 10)
    expect(activeWork(Date.now() + 11)).toEqual([])
  })

  it('ikinci sinyal çıkışı yinelemez', async () => {
    const exit = vi.fn()
    const end = beginWork('a')
    const p = drain({ ...quiet, exit })
    await drain({ ...quiet, exit })
    expect(exit).not.toHaveBeenCalled()
    end()
    await p
    expect(exit).toHaveBeenCalledOnce()
  })

  it('yalnız npm start ile açılan sunucuda kurulur', () => {
    const before = process.listenerCount('SIGTERM')
    vi.stubEnv('NEXT_MANUAL_SIG_HANDLE', '')
    installDrain()
    expect(process.listenerCount('SIGTERM')).toBe(before)
    // exec olmadan sinyal sh'te kalır ve sunucu anında öldürülür (17 Ara 2026)
    expect(JSON.parse(readFileSync('package.json', 'utf8')).scripts.start).toBe('NEXT_MANUAL_SIG_HANDLE=true exec next start')
  })
})
