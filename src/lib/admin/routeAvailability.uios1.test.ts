import { describe, expect, it } from 'vitest'
import { isAdminRouteAvailable } from './routeAvailability'

describe('UI-OS-1 bayrağa bağlı menü bağlantıları', () => {
  it('Medya Stüdyosu kapalıyken media-studio bağlantıları gizlenir', () => {
    const off = () => false
    expect(isAdminRouteAvailable('/admin/media-studio/reels', off)).toBe(false)
    expect(isAdminRouteAvailable('/admin/media-studio/reels/ayarlar?x=1', off)).toBe(false)
    expect(isAdminRouteAvailable('/admin/media-studio', off)).toBe(false)
    expect(isAdminRouteAvailable('/admin/media-studios', off)).toBe(true)
    expect(isAdminRouteAvailable('/admin/video', off)).toBe(true)
  })
  it('açıkken bağlantılar görünür', () => {
    expect(isAdminRouteAvailable('/admin/media-studio/reels', () => true)).toBe(true)
  })
})
