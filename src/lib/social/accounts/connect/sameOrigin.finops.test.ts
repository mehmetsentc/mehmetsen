import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { isSameOriginRequest } from './routeHelpers'

function req(url: string, headers: Record<string, string>) {
  return new Request(url, { method: 'POST', headers })
}

describe('FinOps 13 Dec: same-origin check behind a reverse proxy', () => {
  it('accepts the public origin from x-forwarded-host/proto (Coolify/Traefik)', () => {
    const r = req('http://0.0.0.0:3000/api/x', {
      origin: 'https://test.nahaber.com',
      'sec-fetch-site': 'same-origin',
      'x-forwarded-host': 'test.nahaber.com',
      'x-forwarded-proto': 'https',
    })
    expect(isSameOriginRequest(r)).toBe(true)
  })

  it('still rejects a foreign origin', () => {
    const r = req('http://0.0.0.0:3000/api/x', {
      origin: 'https://evil.example',
      'x-forwarded-host': 'test.nahaber.com',
      'x-forwarded-proto': 'https',
    })
    expect(isSameOriginRequest(r)).toBe(false)
  })

  it('rejects cross-site fetch metadata', () => {
    const r = req('https://www.nahaber.com/api/x', {
      origin: 'https://www.nahaber.com',
      'sec-fetch-site': 'cross-site',
    })
    expect(isSameOriginRequest(r)).toBe(false)
  })

  it('keeps working on Vercel (request.url is public)', () => {
    const r = req('https://www.nahaber.com/api/x', { origin: 'https://www.nahaber.com', 'sec-fetch-site': 'same-origin' })
    expect(isSameOriginRequest(r)).toBe(true)
  })
})
