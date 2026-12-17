import { describe, expect, it } from 'vitest'
import { photoMove, weatherFor } from './photoMotion'

describe('görsel hareketi', () => {
  it('hiç sıçramaz ve hiç durmaz; yakınlık 1’in altına inmez', () => {
    for (let s = 0; s < 6; s++) {
      let prev = photoMove(s, 0)
      for (let i = 1; i <= 1800; i++) {
        const m = photoMove(s, i / 30)
        expect(m.z).toBeGreaterThanOrEqual(1)
        expect(Math.abs(m.z - prev.z)).toBeLessThan(0.002)
        expect(Math.abs(m.x - prev.x)).toBeLessThan(0.02)
        prev = m
      }
      const a = photoMove(s, 2), b = photoMove(s, 4)
      expect(Math.abs(a.z - b.z) + Math.abs(a.x - b.x)).toBeGreaterThan(0.02)
    }
  })
  it('kar ve yağmur yalnız ilgili haberde', () => {
    const w = (headline: string, o: object = {}) => weatherFor({ headline, ...o })
    expect(w('Kar yağışı geliyor: sıcaklık -4 dereceye düşecek')).toBe('kar')
    expect(w('Erzurum’da kar kalınlığı 40 santimi geçti')).toBe('kar')
    expect(w('Sağanak yağış caddeleri göle çevirdi')).toBe('yagmur')
    expect(w('Marmara için kuvvetli yağmur uyarısı')).toBe('yagmur')
    for (const h of ['Derbide gol yağmuru', 'Şirket kâr açıkladı', 'Şirketin karı yüzde 8 arttı', 'Amazon yağmur ormanları küçülüyor', 'Emekli maaşı takvimi']) expect(w(h), h).toBeNull()
    expect(w('Sel felaketinde can kaybı', { sensitive: true })).toBeNull()
    expect(w('Hafta sonu hava nasıl olacak', { category: 'Hava Durumu', summary: 'Sağanak yağış bekleniyor.' })).toBe('yagmur')
    expect(w('Hafta sonu maçları', { category: 'Spor', summary: 'Sağanak yağış bekleniyor.' })).toBeNull()
  })
})
