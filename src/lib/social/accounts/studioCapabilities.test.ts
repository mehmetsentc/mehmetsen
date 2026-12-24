import { describe, expect, it } from 'vitest'
import { accountCapabilities } from './capabilityMatrix'
import { supportsReel } from './capabilities'
import { supportedFormats } from './capabilities'
import { studioCapabilities, studioFormatsLabel, studioPublishBlocker, studioVideoFormats } from './studioCapabilities'

const base = { grantedPermissions: [] as string[] | null, publishPermission: 'verified' as const, requiredPermissions: ['instagram_business_content_publish'], platformAccountType: 'BUSINESS' as string | null }
const video = (rows: ReturnType<typeof studioCapabilities>) => rows.find((r) => r.key === 'video')!

describe('studioCapabilities: video satırı tek kaynaktan (supportsReel)', () => {
  it('Instagram: Reels yayınlanabiliyorsa «video» desteklenmiyor görünmez; durum yayın izninden gelir', () => {
    const a = { ...base, platform: 'instagram' as const, connectionMethod: 'instagram_login' as const }
    expect(supportsReel(a)).toBe(true)
    expect(video(accountCapabilities(a)).state).toBe('unsupported') // ortak tablo değişmedi
    expect(video(studioCapabilities(a)).state).toBe('granted')
    expect(studioVideoFormats(a)).toEqual(['reel', 'video_story'])
  })

  it('yayın izni eksikse video da eksik görünür ve eksik izin listelenir (izin uydurulmaz)', () => {
    const a = { ...base, platform: 'instagram' as const, connectionMethod: 'instagram_login' as const, grantedPermissions: ['instagram_business_basic'], publishPermission: 'missing' as const }
    expect(video(studioCapabilities(a))).toMatchObject({ state: 'missing', missing: ['instagram_business_content_publish'] })
  })

  it('doğrulanmamış bağlantıda video «doğrulanmadı» kalır', () => {
    const a = { ...base, platform: 'facebook' as const, connectionMethod: 'facebook_login' as const, grantedPermissions: null, publishPermission: 'unverified' as const }
    expect(video(studioCapabilities(a)).state).toBe('unknown')
  })

  it('her platformda video satırı ile gerçek yayın kuralı çelişmez', () => {
    const cases = [
      { platform: 'instagram' as const, connectionMethod: 'instagram_login' as const },
      { platform: 'facebook' as const, connectionMethod: 'facebook_login' as const },
      { platform: 'threads' as const, connectionMethod: 'threads_oauth' as const },
      { platform: 'youtube' as const, connectionMethod: 'google_oauth' as const },
    ]
    for (const c of cases) {
      const a = { ...base, ...c }
      // Reels yayınlanabiliyorsa tablo «desteklenmiyor» diyemez.
      if (supportsReel(a)) expect(video(studioCapabilities(a)).state, c.platform).not.toBe('unsupported')
      expect(studioVideoFormats(a).includes('reel'), c.platform).toBe(supportsReel(a))
    }
  })

  it('TikTok: genel Reels hedefi değildir (kendi penceresinden yayımlanır); ortak tablo satırı aynen kalır', () => {
    const a = { ...base, platform: 'tiktok' as const, connectionMethod: 'tiktok_oauth' as const, grantedPermissions: ['video.publish'] }
    expect(supportsReel(a)).toBe(false)
    expect(studioCapabilities(a)).toEqual(accountCapabilities(a))
    expect(studioVideoFormats(a)).toEqual([])
  })
})

describe('studioCapabilities: gönderi / hikâye satırları da yayın kuralından', () => {
  const row = (rows: ReturnType<typeof studioCapabilities>, k: string) => rows.find((r) => r.key === k)!
  it('Instagram Login + profesyonel olmayan hesap: hikâye «desteklenmiyor» (yayın akışı da reddeder)', () => {
    const a = { ...base, platform: 'instagram' as const, connectionMethod: 'instagram_login' as const, platformAccountType: 'PERSONAL' }
    expect(supportedFormats(a)).toEqual(['post'])
    expect(row(accountCapabilities(a), 'story').state).toBe('granted') // ortak tablo: çelişkinin kaynağı, dokunulmadı
    expect(row(studioCapabilities(a), 'story').state).toBe('unsupported')
    expect(row(studioCapabilities(a), 'post').state).toBe('granted')
    expect(row(studioCapabilities(a), 'video').state).toBe('unsupported')
  })
  it('YouTube: görselli gönderi ve hikâye yok, video var', () => {
    const a = { ...base, platform: 'youtube' as const, connectionMethod: 'google_oauth' as const }
    const rows = studioCapabilities(a)
    expect([row(rows, 'post').state, row(rows, 'story').state, row(rows, 'video').state]).toEqual(['unsupported', 'unsupported', 'granted'])
  })
  it('yayın satırı dışındaki satırlar ortak tabloyla birebir aynıdır', () => {
    const a = { ...base, platform: 'facebook' as const, connectionMethod: 'facebook_login' as const, grantedPermissions: ['pages_read_engagement'] }
    const keep = (rows: ReturnType<typeof studioCapabilities>) => rows.filter((r) => !['post', 'story', 'video'].includes(r.key))
    expect(keep(studioCapabilities(a))).toEqual(keep(accountCapabilities(a)))
  })
})

describe('studioPublishBlocker: hesabın alabildiği her biçim sınanır', () => {
  const live = { status: 'active' as const, tokenExpiresAt: null as number | null, publishPermission: 'verified' as const, platformAccountType: null as string | null }
  it('YouTube: süresi dolmuş bağlantı artık «hazır» görünmez', () => {
    const a = { ...live, platform: 'youtube' as const, connectionMethod: 'google_oauth' as const, tokenExpiresAt: 1000 }
    expect(studioPublishBlocker(a, 2000)).toBe('token_expired')
    expect(studioPublishBlocker({ ...a, tokenExpiresAt: null }, 2000)).toBeNull()
  })
  it('TikTok: yeniden bağlanması gereken hesap engellidir; sağlam hesap engelsizdir', () => {
    const a = { ...live, platform: 'tiktok' as const, connectionMethod: 'tiktok_oauth' as const }
    expect(studioPublishBlocker({ ...a, status: 'needs_reauth' as const }, 1)).toBe('status_needs_reauth')
    expect(studioPublishBlocker(a, 1)).toBeNull()
  })
  it('Instagram: doğrulanmamış yayın izni engeldir (yayın akışı da durdurur)', () => {
    const a = { ...live, platform: 'instagram' as const, connectionMethod: 'instagram_login' as const, platformAccountType: 'BUSINESS', publishPermission: 'unverified' as const }
    expect(studioPublishBlocker(a, 1)).toBe('publish_permission_unverified')
  })
})

describe('studioFormatsLabel', () => {
  it('TikTok için boş liste yerine neden yazılır; diğerlerinde biçimler sayılır', () => {
    expect(studioFormatsLabel('tiktok', [], [])).toContain('TikTok paylaşım penceresinden')
    expect(studioFormatsLabel('instagram', ['post', 'story'], ['reel'])).toBe('Görselli gönderi, Hikâye, Reels / video')
    expect(studioFormatsLabel('youtube', [], undefined)).toBe('—')
  })
})
