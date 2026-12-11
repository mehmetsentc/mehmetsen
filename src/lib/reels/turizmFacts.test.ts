import { describe, expect, it } from 'vitest'
import { changeOf, countOf, guideOf, hoursOf, moneyOf, notesOf, occupancyOf, placeIn, previousOf, routeOf, siteOf, statusOf, taglineOf, turizmFacts } from './turizmFacts'

describe('turizmFacts (turizm şablonları)', () => {
  it('rakamlar: tutar, sayı, değişim, geçen yıl', () => {
    expect(moneyOf('Turizm geliri 58,2 milyar dolara ulaştı')).toEqual({ value: '58,2', unit: 'milyar $' })
    expect(moneyOf("Bodrum'a 4,2 milyar liralık yatırım")).toEqual({ value: '4,2', unit: 'milyar ₺' })
    expect(countOf('Kente 1,2 milyon turist geldi')).toEqual({ value: '1,2', unit: 'milyon turist' })
    expect(countOf('Tura 40 kişi katıldı')).toBeNull()
    expect(changeOf('gelir yüzde 8,4 arttı')).toEqual({ pct: '8,4', up: true })
    expect(changeOf('ziyaretçi sayısı %3 geriledi')).toEqual({ pct: '3', up: false })
    expect(previousOf('Geçen yıl aynı dönemde gelir 53,7 milyar dolardı.')).toBe('53,7')
  })
  it('doluluk ve yer', () => {
    expect(occupancyOf("Antalya'da otel doluluğu yüzde 92'ye çıktı")).toBe(92)
    expect(occupancyOf('yüzde 85 doluluk bekleniyor')).toBe(85)
    expect(occupancyOf('fiyatlar yüzde 20 arttı')).toBeNull()
    expect(placeIn("Antalya'da otel doluluğu")).toBe('Antalya')
    expect(placeIn('Kaşar peyniri')).toBeNull()
    expect(placeIn("Kaş'ta dalış")).toBe('Kaş')
  })
  it('güncel: durum, rota, saat, gezilecek yer', () => {
    expect(statusOf("Kapadokya'da balon turları yeniden başladı")).toBe('YENİDEN BAŞLADI')
    expect(statusOf('Kayak sezonu açıldı')).toBe('SEZON AÇILDI')
    expect(routeOf("Tren İstanbul'dan Kars'a gidecek")).toEqual(['İstanbul', 'Kars'])
    expect(hoursOf('Alan 8.00-19.00 saatleri arasında açık')).toBe('08.00–19.00')
    expect(siteOf('Efes Antik Kenti ziyarete açıldı')).toEqual({ name: 'Efes Antik Kenti', kind: 'antik' })
    expect(siteOf('Ayder Yaylası yeşile büründü')?.kind).toBe('doga')
  })
  it('gezi: notlar, rehber maddeleri, slogan', () => {
    expect(notesOf('Mardin taş sokaklar ve gün batımıyla ünlü', 'Mardin')).toEqual(['taş sokaklar', 'Mardin', 'gün batımı'])
    const g = guideOf('Ayder Yaylası mutlaka görülmeli. Muhlama ve hamsi tadılmalı. Ahşap yayla evlerinde konaklama yapılabilir. Fırtına Deresi’nde rafting yapılıyor.')
    expect(g.map((x) => x.tag)).toEqual(['GÖR', 'YE', 'KAL'])
    expect(taglineOf("Akdeniz'in mavi köşesi. Kaş kışın da sakin.", 'Kaş, kışın da gözde')).toBe("Akdeniz'in mavi köşesi")
  })
  it('bütün: metinde olmayan bilgi boş kalır', () => {
    const f = turizmFacts({ headline: 'Yeni sezon hazırlıkları sürüyor', body: 'Otelciler hazırlıklarını tamamladı.' })
    expect(f.money).toBeNull()
    expect(f.occupancy).toBeNull()
    expect(f.route).toBeNull()
    expect(f.site).toBeNull()
  })
})
