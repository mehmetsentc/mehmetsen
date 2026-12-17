import { describe, expect, it } from 'vitest'
import { ACCOUNT_TABS, ADMIN_NAV, MAIN_NAV, accountHref, parseRoute } from './nav'
import { TURKEY_REGIONS, regionOf } from '@/constants/turkeyRegions'
import { TURKISH_PROVINCES } from '@/constants/cities'

describe('Sosyal Stüdyo adres haritası', () => {
  it('ana ve yönetim menüsü direktifteki sırada', () => {
    expect(MAIN_NAV.map((n) => n.label)).toEqual(['Genel Bakış', 'Hesaplarım', 'Gelen Kutusu', 'Yorumlar', 'Paylaşımlar', 'İçerik Oluştur', 'Yayın Takvimi', 'Analizler'])
    expect(ADMIN_NAV.map((n) => n.label)).toEqual(['Otomasyonlar', 'İl ve Marka Ağı', 'Ekip ve Yetkiler', 'Platform İzinleri', 'Sistem Sağlığı', 'Ayarlar'])
    expect(ACCOUNT_TABS.map((t) => t.label)).toEqual(['Genel Bakış', 'Mesajlar', 'Yorumlar', 'Paylaşımlar', 'Yayın Takvimi', 'Analizler', 'Otomasyon', 'Hesap Ayarları'])
  })

  it('özel mesaj, yorum ve analiz merkez yönetici iznine bağlı', () => {
    const need = Object.fromEntries([...MAIN_NAV, ...ADMIN_NAV].map((n) => [n.id, n.need]))
    expect(need.inbox).toBe('system:settings')
    expect(need.comments).toBe('system:settings')
    expect(need.analytics).toBe('system:settings')
    expect(ACCOUNT_TABS.find((t) => t.id === 'mesajlar')?.need).toBe('system:settings')
  })

  it('adresleri çözer; bilinmeyen ve bozuk hesap kimliği bulunamadı olur', () => {
    expect(parseRoute(undefined)).toEqual({ screen: 'overview' })
    expect(parseRoute(['gelen-kutusu'])).toEqual({ screen: 'inbox' })
    expect(parseRoute(['hesap', 'instagram_123'])).toEqual({ screen: 'account', accountId: 'instagram_123', tab: 'genel' })
    expect(parseRoute(['hesap', 'instagram_123', 'mesajlar'])).toEqual({ screen: 'account', accountId: 'instagram_123', tab: 'mesajlar' })
    expect(parseRoute(['hesap', 'instagram_123', 'yok'])).toEqual({ screen: 'account', accountId: 'instagram_123', tab: 'genel' })
    expect(parseRoute(['hesap', '../etc'])).toEqual({ screen: 'not_found' })
    expect(parseRoute(['hesap'])).toEqual({ screen: 'not_found' })
    expect(parseRoute(['bilinmeyen'])).toEqual({ screen: 'not_found' })
  })

  it('hesap bağlantısı gidiş-dönüş aynı ekranı verir', () => {
    for (const t of ACCOUNT_TABS) {
      const href = accountHref('facebook_987', t.id)
      const segs = href.replace('/admin/sosyal/', '').split('/')
      expect(parseRoute(segs)).toEqual({ screen: 'account', accountId: 'facebook_987', tab: t.id })
    }
  })
})

describe('Türkiye bölgeleri', () => {
  it('81 ilin her biri tam olarak bir bölgede', () => {
    const all = TURKEY_REGIONS.flatMap((r) => r.slugs)
    expect(new Set(all).size).toBe(all.length)
    for (const p of TURKISH_PROVINCES) expect(regionOf(p.slug), p.slug).not.toBeNull()
    expect(TURKEY_REGIONS).toHaveLength(7)
  })
  it('bilinmeyen il null', () => {
    expect(regionOf('yok-boyle-il')).toBeNull()
    expect(regionOf(null)).toBeNull()
  })
})
