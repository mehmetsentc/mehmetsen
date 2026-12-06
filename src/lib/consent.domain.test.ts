import { describe, expect, it } from 'vitest'
import { consentCookieDomainAttr, pickNewerRecord, type ConsentRecord } from './consent'

const rec = (timestamp: number): ConsentRecord => ({
  version: 1,
  timestamp,
  categories: { necessary: true, analytics: false, marketing: false, sale: false },
})

describe('consent cookie domain', () => {
  it('shares the decision across nahaber.com and its city hosts', () => {
    expect(consentCookieDomainAttr('www.nahaber.com')).toBe('; domain=.nahaber.com')
    expect(consentCookieDomainAttr('nahaber.com')).toBe('; domain=.nahaber.com')
    expect(consentCookieDomainAttr('canakkale.nahaber.com')).toBe('; domain=.nahaber.com')
    expect(consentCookieDomainAttr('Antalya.NaHaber.com')).toBe('; domain=.nahaber.com')
  })

  it('stays host-only elsewhere', () => {
    expect(consentCookieDomainAttr('localhost')).toBe('')
    expect(consentCookieDomainAttr('nahaber-git-x.vercel.app')).toBe('')
    expect(consentCookieDomainAttr('notnahaber.com')).toBe('')
  })
})

describe('pickNewerRecord', () => {
  it('returns whichever record exists', () => {
    expect(pickNewerRecord(null, null)).toBeNull()
    expect(pickNewerRecord(rec(1), null)?.timestamp).toBe(1)
    expect(pickNewerRecord(null, rec(2))?.timestamp).toBe(2)
  })

  it('prefers the more recent decision', () => {
    expect(pickNewerRecord(rec(1), rec(2))?.timestamp).toBe(2)
    expect(pickNewerRecord(rec(3), rec(2))?.timestamp).toBe(3)
  })
})
