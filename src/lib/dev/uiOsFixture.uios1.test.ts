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
  const mk = (calls: string[]) => ({
    location: { origin: 'http://localhost:3456' },
    fetch: (async (i: RequestInfo | URL) => { calls.push(String(i)); return new Response('ok') }) as typeof fetch,
  })
  it('/api isteklerini sunucuya göndermez; eşleşme yoksa 503', async () => {
    const { installUiOsFixtureFetchGuard } = await import('./uiOsFixture')
    const calls: string[] = []
    const target = mk(calls)
    installUiOsFixtureFetchGuard(target)
    expect((await target.fetch('/api/admin/jobs/mine')).status).toBe(503)
    expect((await target.fetch('http://localhost:3456/api/x')).status).toBe(503)
    await target.fetch('/_next/static/a.js')
    expect(calls).toEqual(['/_next/static/a.js'])
  })
  it('fikstür tablosu yanıtlar; gövde ve yöntem çözümleyiciye gider', async () => {
    const { installUiOsFixtureFetchGuard } = await import('./uiOsFixture')
    const calls: string[] = []
    const target = mk(calls)
    const seen: string[] = []
    installUiOsFixtureFetchGuard(target, async (m, p, _s, b) => {
      seen.push(`${m} ${p} ${JSON.stringify(b)}`)
      return p === '/api/a' ? { status: 200, json: { ok: true } } : null
    })
    const r = await target.fetch('/api/a?x=1', { method: 'POST', body: JSON.stringify({ k: 1 }) })
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ ok: true })
    expect(seen).toEqual(['POST /api/a {"k":1}'])
    expect(calls).toEqual([])
  })
  it('dış adreslere fetch engellenir, yerel emülatör geçer', async () => {
    const { installUiOsFixtureFetchGuard } = await import('./uiOsFixture')
    const calls: string[] = []
    const target = mk(calls)
    installUiOsFixtureFetchGuard(target)
    expect((await target.fetch('https://firestore.googleapis.com/v1/x')).status).toBe(503)
    expect((await target.fetch('https://static.cloudflareinsights.com/beacon.min.js')).status).toBe(503)
    await target.fetch('http://127.0.0.1:8085/v1/projects/demo-uios')
    expect(calls).toEqual(['http://127.0.0.1:8085/v1/projects/demo-uios'])
  })
})
