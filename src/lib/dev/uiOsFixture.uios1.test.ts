import { describe, expect, it } from 'vitest'
import { isUiOsFixtureEnabled } from './uiOsFixture'

describe('UI-OS-1 görsel test fikstürü', () => {
  const ok = { NODE_ENV: 'development', NEXT_PUBLIC_UI_OS_FIXTURE: '1', NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'demo-uios' }
  it('yalnız geliştirme + bayrak + demo projesinde açılır', () => {
    expect(isUiOsFixtureEnabled(ok)).toBe(true)
  })
  it('production derlemesinde asla açılmaz', () => {
    expect(isUiOsFixtureEnabled({ ...ok, NODE_ENV: 'production' })).toBe(false)
    expect(isUiOsFixtureEnabled({ ...ok, NODE_ENV: 'test' })).toBe(false)
  })
  it('gerçek (demo- olmayan) Firebase projesinde açılmaz', () => {
    expect(isUiOsFixtureEnabled({ ...ok, NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'nahaber-prod' })).toBe(false)
    expect(isUiOsFixtureEnabled({ ...ok, NEXT_PUBLIC_FIREBASE_PROJECT_ID: undefined })).toBe(false)
  })
  it('bayrak yoksa açılmaz', () => {
    expect(isUiOsFixtureEnabled({ ...ok, NEXT_PUBLIC_UI_OS_FIXTURE: undefined })).toBe(false)
  })
})

describe('UI-OS-1 fikstür fetch koruması', () => {
  it('/api isteklerini sunucuya göndermez, diğerlerini geçirir', async () => {
    const { installUiOsFixtureFetchGuard } = await import('./uiOsFixture')
    const calls: string[] = []
    const target = {
      location: { origin: 'http://localhost:3456' },
      fetch: (async (i: RequestInfo | URL) => { calls.push(String(i)); return new Response('ok') }) as typeof fetch,
    }
    installUiOsFixtureFetchGuard(target)
    const r = await target.fetch('/api/admin/jobs/mine')
    expect(r.status).toBe(503)
    expect((await target.fetch('http://localhost:3456/api/x')).status).toBe(503)
    await target.fetch('/_next/static/a.js')
    expect(calls).toEqual(['/_next/static/a.js'])
  })
})
