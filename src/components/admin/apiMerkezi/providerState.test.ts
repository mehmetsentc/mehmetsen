import { describe, expect, it } from 'vitest'
import { isBroken, isKeyless } from './providerState'

const now = Date.parse('2026-12-23T12:00:00Z')
const p = (a: Partial<{ lastHealthStatus: string | null; circuitOpenUntil: string | null; keys: string[] }>[]) => ({
  accounts: a.map((x) => ({ lastHealthStatus: x.lastHealthStatus ?? null, circuitOpenUntil: x.circuitOpenUntil ?? null, credentials: (x.keys ?? []).map((status) => ({ status })) })),
})

describe('Genel Bakış sayısı ↔ Sağlayıcılar süzgeci', () => {
  it('anahtarsız: hiçbir hesapta etkin anahtar yok (geçersiz de sayılır)', () => {
    expect(isKeyless(p([]))).toBe(true)
    expect(isKeyless(p([{ keys: ['INVALID'] }]))).toBe(true)
    expect(isKeyless(p([{ keys: [] }, { keys: ['ACTIVE'] }]))).toBe(false)
  })
  it('sorunlu: sağlık hatası ya da açık devre; hiç denetlenmemiş sağlayıcı sorunlu sayılmaz', () => {
    expect(isBroken(p([{}]), now)).toBe(false)
    expect(isBroken(p([{ lastHealthStatus: 'OK' }]), now)).toBe(false)
    expect(isBroken(p([{ lastHealthStatus: 'AUTH_ERROR' }]), now)).toBe(true)
    expect(isBroken(p([{ circuitOpenUntil: '2026-12-23T12:05:00Z' }]), now)).toBe(true)
    expect(isBroken(p([{ circuitOpenUntil: '2026-12-23T11:55:00Z' }]), now)).toBe(false)
  })
})
