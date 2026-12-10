import { describe, expect, it } from 'vitest'
import { clockIn, countriesIn, dunyaFacts, formatKm, keyPoints, placeOf, regionOf, tensionOf, turkeyImpactOf } from './dunyaFacts'

describe('dunyaFacts (dünya şablonları)', () => {
  it('ülke yalnız özel ad gibi geçerse tanınır', () => {
    expect(countriesIn("Çin'de deprem").map((c) => c.name)).toEqual(['Çin'])
    expect(countriesIn('Çinko fiyatları arttı')).toEqual([])
    expect(countriesIn("Japonya ile Güney Kore arasında anlaşma; İran'dan tepki").map((c) => c.name)).toEqual(['Japonya', 'Güney Kore', 'İran'])
  })
  it('yer: metindeki şehir önce, yoksa Türkiye dışındaki ilk ülke', () => {
    expect(placeOf("Almanya'da hükümet krizi. Berlin'de meclis toplanacak.")).toMatchObject({ country: 'Almanya', city: 'Berlin', short: 'ALMANYA' })
    expect(placeOf("Türkiye ve İran arasında görüşme")).toMatchObject({ country: 'İran', city: null })
    expect(placeOf("Tebriz'de deprem")).toMatchObject({ country: 'İran', city: 'Tebriz' })
    expect(placeOf('Yerel seçim sonuçları açıklandı')).toBeNull()
  })
  it("İstanbul'a uzaklık ve saatler", () => {
    const f = dunyaFacts({ headline: "İran'da 5,8 büyüklüğünde deprem", body: 'Can kaybı bildirilmedi.', now: new Date('2026-12-10T12:00:00Z') })
    expect(f.distance?.to).toBe('Tahran')
    expect(f.distance!.km).toBeGreaterThan(1900)
    expect(f.distance!.km).toBeLessThan(2200)
    expect(f.trTime).toBe('15.00')
    expect(f.localTime).toBe('15.30')
    expect(clockIn('Europe/Berlin', new Date('2026-07-01T12:00:00Z'))).toBe('14.00')
    expect(formatKm(2046)).toBe('2.050')
  })
  it('zirve tarafları ve türü', () => {
    const f = dunyaFacts({ headline: 'İki ülke arasında ticaret anlaşması imzalandı', body: "Japonya ve Güney Kore, 10 Aralık'ta Tokyo'da bir araya geldi." })
    expect(f.sides).toEqual(['JAPONYA', 'G. KORE'])
    expect(f.meetKind).toBe('ANLAŞMA')
    expect(f.meetPlace).toBe('Tokyo')
    expect(f.dateLabel).toBe('10 Aralık')
  })
  it('üç madde: başlık tekrar edilmez, uzun cümle kısalır', () => {
    const p = keyPoints('Avrupa’da fırtına uçuşları durdurdu. 400’den fazla uçuş iptal edildi. Üç ülkede okullar tatil edildi. Meteoroloji yetkilileri fırtınanın yarın öğleden sonra kuzeye doğru ilerleyerek zayıflayacağını açıkladı. Dördüncü cümle.', 'Avrupa’da fırtına uçuşları durdurdu')
    expect(p).toHaveLength(3)
    expect(p[0]).toBe('400’den fazla uçuş iptal edildi')
    expect(p[2]!.endsWith('…')).toBe(true)
    expect(p[2]!.length).toBeLessThanOrEqual(65)
  })
  it("Türkiye'ye etkisi yalnız metinde varsa", () => {
    expect(turkeyImpactOf('Karar ocakta uygulanacak. Türkiye’de akaryakıt fiyatlarında artış bekleniyor.', 'x')).toBe('Türkiye’de akaryakıt fiyatlarında artış bekleniyor.')
    expect(turkeyImpactOf('Karar ocakta uygulanacak.', 'x')).toBeNull()
  })
  it('kriz bölgesi ve gerilim', () => {
    expect(regionOf("Kızıldeniz'de ticaret gemisine saldırı")).toBe('Kızıldeniz')
    expect(tensionOf('ticaret gemisine saldırı')).toBe(4)
    expect(tensionOf('füze saldırısı sonrası ateşkes ilan edildi')).toBe(4)
    expect(tensionOf('iki ülke müzakere masasında')).toBe(2)
  })
})
