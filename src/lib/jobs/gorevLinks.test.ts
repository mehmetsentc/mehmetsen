import { describe, expect, it } from 'vitest'
import { GOREV_QUIET_MS, gorevAccountHref, gorevNewsHref, gorevQuietSince } from './gorevLinks'

describe('gorevNewsHref', () => {
  it('gerçek haber kimliğine düzenleme bağlantısı verir', () => {
    expect(gorevNewsHref('Ab3dE5gH7jK9mN1pQ3sT')).toBe('/admin/news/Ab3dE5gH7jK9mN1pQ3sT/edit')
    expect(gorevNewsHref('fikstur-haber-005')).toBe('/admin/news/fikstur-haber-005/edit')
  })

  it('haber olmayan iş anahtarlarına bağlantı vermez', () => {
    for (const id of [
      'card_Ab3dE5gH7jK9mN1pQ3sT_a1b2c3d4e5f6',
      'list_Ab3dE5gH7jK9',
      'digest_2026-12-23',
      'story_Ab3dE5gH7jK9',
      'listc_Ab3dE5gH7jK9_a1b2c3',
      'media_Ab3dE5gH7jK9_clip1',
      'edit_Ab3dE5gH7jK9',
      'ad_Ab3dE5gH7jK9',
    ]) {
      expect(gorevNewsHref(id), id).toBeNull()
    }
  })

  it('toplu işlerin sabit sözcüklerine bağlantı vermez', () => {
    expect(gorevNewsHref('approve')).toBeNull()
    expect(gorevNewsHref('aiwrite')).toBeNull()
  })

  it('boş, kısa, uzun ya da adres bozan değeri reddeder', () => {
    expect(gorevNewsHref(null)).toBeNull()
    expect(gorevNewsHref(undefined)).toBeNull()
    expect(gorevNewsHref(12345678)).toBeNull()
    expect(gorevNewsHref('')).toBeNull()
    expect(gorevNewsHref('abc12')).toBeNull()
    expect(gorevNewsHref('a'.repeat(129))).toBeNull()
    expect(gorevNewsHref('abc123/../x')).toBeNull()
    expect(gorevNewsHref('abc123?x=1')).toBeNull()
    expect(gorevNewsHref('abc 12345')).toBeNull()
  })
})

describe('gorevAccountHref', () => {
  it('platform_kimlik biçimindeki hesaba bağlantı verir', () => {
    expect(gorevAccountHref('instagram_17841400000000000')).toBe('/admin/sosyal/hesap/instagram_17841400000000000')
    expect(gorevAccountHref('youtube_UCab-cd_EF12')).toBe('/admin/sosyal/hesap/youtube_UCab-cd_EF12')
  })

  it('biçim tutmayan değeri reddeder', () => {
    expect(gorevAccountHref(null)).toBeNull()
    expect(gorevAccountHref('')).toBeNull()
    expect(gorevAccountHref('instagram')).toBeNull()
    expect(gorevAccountHref('instagram_')).toBeNull()
    expect(gorevAccountHref('Instagram_123')).toBeNull()
    expect(gorevAccountHref('instagram-123')).toBeNull()
    expect(gorevAccountHref('instagram_12/3')).toBeNull()
    expect(gorevAccountHref(`instagram_${'1'.repeat(65)}`)).toBeNull()
  })
})

describe('gorevQuietSince', () => {
  const now = 10 * GOREV_QUIET_MS
  it('uzun süredir ilerlemeyen süren işin son ilerleme anını verir', () => {
    const last = now - GOREV_QUIET_MS - 1
    expect(gorevQuietSince({ status: 'running', startedAt: 0, steps: { updatedAt: last } }, now)).toBe(last)
  })
  it('yeni ilerleyen, yeni başlayan ya da biten işte uyarı yok', () => {
    expect(gorevQuietSince({ status: 'running', startedAt: 0, steps: { updatedAt: now - 1000 } }, now)).toBeNull()
    expect(gorevQuietSince({ status: 'running', startedAt: now - 1000, steps: { updatedAt: 0 } }, now)).toBeNull()
    expect(gorevQuietSince({ status: 'failed', startedAt: 0, steps: { updatedAt: 0 } }, now)).toBeNull()
  })
})
