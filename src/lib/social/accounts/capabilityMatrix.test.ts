import { describe, expect, it } from 'vitest'
import { accountCapabilities } from './capabilityMatrix'

const base = { grantedPermissions: [] as string[] | null, publishPermission: 'verified' as const, requiredPermissions: ['instagram_business_content_publish'] }
const byKey = (rows: ReturnType<typeof accountCapabilities>) => Object.fromEntries(rows.map((r) => [r.key, r.state]))

describe('accountCapabilities (Faz 01.3)', () => {
  it('Instagram login: post/story granted by publish permission; comments/messages missing until granted', () => {
    const r = byKey(accountCapabilities({ ...base, platform: 'instagram', connectionMethod: 'instagram_login', grantedPermissions: ['instagram_business_basic', 'instagram_business_content_publish'] }))
    expect(r.post).toBe('granted')
    expect(r.story).toBe('granted')
    expect(r.video).toBe('unsupported')
    expect(r.comments_reply).toBe('missing')
    expect(r.messages).toBe('missing')
  })
  it('unverified permission list → unknown, never granted', () => {
    const r = byKey(accountCapabilities({ ...base, platform: 'facebook', connectionMethod: 'facebook_login', grantedPermissions: null, publishPermission: 'unverified' }))
    expect(r.post).toBe('unknown')
    expect(r.messages).toBe('unknown')
  })
  it('TikTok: video only; no inbox through NaHaber', () => {
    const r = byKey(accountCapabilities({ ...base, platform: 'tiktok', connectionMethod: 'tiktok_oauth', grantedPermissions: ['video.publish'] }))
    expect(r.post).toBe('unsupported')
    expect(r.video).toBe('granted')
    expect(r.comments_reply).toBe('unsupported')
    expect(r.messages).toBe('unsupported')
  })
  it('missing publish permission lists the missing scopes', () => {
    const rows = accountCapabilities({ ...base, platform: 'instagram', connectionMethod: 'instagram_login', grantedPermissions: ['instagram_business_basic'], publishPermission: 'missing' })
    expect(rows.find((x) => x.key === 'post')!.missing).toEqual(['instagram_business_content_publish'])
  })
})
