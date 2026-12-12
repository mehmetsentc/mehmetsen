import { describe, expect, it, vi } from 'vitest'

vi.mock('@/hooks/useCmsAuth', () => ({ useCmsAuth: () => ({ can: () => true }) }))

import { ADMIN_SECTIONS, activeTabHref, sectionForPath } from './AdminSectionTabs'

const media = ADMIN_SECTIONS.find((s) => s.id === 'media')!

describe('MEDYA-MERKEZI tek sekme satırı', () => {
  it('bütün medya sayfaları aynı bölüme düşer', () => {
    for (const p of ['/admin/video', '/admin/videos', '/admin/media-studio', '/admin/media-studio/jobs', '/admin/media-studio/reels', '/admin/media-studio/reels/ayarlar', '/admin/liste-studyosu', '/admin/karakter-studyosu', '/admin/kart-studyosu']) {
      expect(sectionForPath(p)?.id).toBe('media')
    }
  })
  it('en özel eşleşme etkin sekme olur', () => {
    const at = (p: string) => activeTabHref(p, media.tabs)
    expect(at('/admin/video')).toBe('/admin/video')
    expect(at('/admin/teknoloji-studyosu')).toBe('/admin/video')
    expect(at('/admin/videos')).toBe('/admin/videos')
    expect(at('/admin/media-studio')).toBe('/admin/media-studio')
    expect(at('/admin/media-studio/library')).toBe('/admin/media-studio')
    expect(at('/admin/media-studio/reels')).toBe('/admin/media-studio/reels')
    expect(at('/admin/media-studio/reels/ayarlar')).toBe('/admin/media-studio/reels/ayarlar')
    expect(at('/admin/kart-studyosu')).toBe('/admin/kart-studyosu')
  })
})
