import { describe, expect, it } from 'vitest'
import { buildPlatformStatuses, tiktokEnvironment } from './platformStatus'

describe('platform status (Faz 01 §5)', () => {
  it('TikTok sandbox key → SANDBOX, production approval REQUIRED, public onboarding NOT_AVAILABLE, publish NOT_TESTED', () => {
    const s = buildPlatformStatuses({ oauthReady: { tiktok: true }, webhookVerifyConfigured: true }, { SOCIAL_TIKTOK_CLIENT_KEY: 'sbawXXXX' } as unknown as NodeJS.ProcessEnv)
    const t = s.find((x) => x.platform === 'tiktok')!
    expect(t.environment).toBe('SANDBOX')
    expect(t.productionApproval).toBe('REQUIRED')
    expect(t.publicOnboarding).toBe('NOT_AVAILABLE')
    expect(t.publishingVerification).toBe('NOT_TESTED')
    expect(JSON.stringify(s)).not.toContain('sbawXXXX')
  })
  it('missing key → UNKNOWN (never optimistic)', () => {
    expect(tiktokEnvironment(undefined)).toBe('UNKNOWN')
  })
  it('Meta: Live ≠ Advanced Access; webhook PASS does not imply messaging/public access', () => {
    const s = buildPlatformStatuses({ oauthReady: { instagram: true }, webhookVerifyConfigured: true }, {} as unknown as NodeJS.ProcessEnv)
    const ig = s.find((x) => x.platform === 'instagram')!
    expect(ig.environment).toBe('PRODUCTION')
    expect(ig.advancedAccess).toBe('STANDARD_ONLY')
    expect(ig.appReview).toBe('NOT_SUBMITTED')
    expect(ig.webhookVerification).toBe('PASS')
    expect(ig.publicOnboarding).toBe('NOT_AVAILABLE')
  })
  it('public onboarding only when SOCIAL_PUBLIC_ACCESS lists the platform', () => {
    const s = buildPlatformStatuses({ oauthReady: {}, webhookVerifyConfigured: false }, { SOCIAL_PUBLIC_ACCESS: 'facebook' } as unknown as NodeJS.ProcessEnv)
    expect(s.find((x) => x.platform === 'facebook')!.publicOnboarding).toBe('AVAILABLE')
    expect(s.find((x) => x.platform === 'instagram')!.publicOnboarding).toBe('NOT_AVAILABLE')
    expect(s.find((x) => x.platform === 'instagram')!.webhookVerification).toBe('NOT_CONFIGURED')
  })
})
