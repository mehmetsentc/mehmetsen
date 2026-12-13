import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { normalizePrivateKey } from './admin'

const PEM = '-----BEGIN PRIVATE KEY-----\nABC\nDEF\n-----END PRIVATE KEY-----'

describe('FinOps 13 Dec: FIREBASE_ADMIN_PRIVATE_KEY normalisation', () => {
  it('keeps a real multi-line key (Vercel)', () => {
    expect(normalizePrivateKey(PEM)).toBe(PEM)
  })
  it('unwraps quotes and escaped newlines (dotenv copy)', () => {
    expect(normalizePrivateKey(`"${PEM.replace(/\n/g, '\\n')}"`)).toBe(PEM)
    expect(normalizePrivateKey(`'${PEM.replace(/\n/g, '\\n')}'`)).toBe(PEM)
  })
  it('handles doubly escaped newlines', () => {
    expect(normalizePrivateKey(PEM.replace(/\n/g, '\\\\n'))).toBe(PEM)
  })
  it('empty stays undefined', () => {
    expect(normalizePrivateKey(undefined)).toBeUndefined()
    expect(normalizePrivateKey('  ')).toBeUndefined()
  })
})
