import { describe, expect, it } from 'vitest'
import { balancedGroups, snapToClause, wordChunks } from './newsStyles'

const w = (s: string) => s.split(' ')

describe('ALTYAZI BÖLME (Aralık 2026)', () => {
  it('cümle sonunda tek kelime kalmaz', () => {
    const g = balancedGroups(w('Türkiye kış turizminde 6 milyon ziyaretçi hedefliyor.'), 5, 30)
    expect(g).toHaveLength(2)
    for (const x of g) expect(x.split(' ').length).toBeGreaterThanOrEqual(3)
    expect(g.join(' ')).toBe('Türkiye kış turizminde 6 milyon ziyaretçi hedefliyor.')
  })
  it('parçalar noktalamada biter, kısa yan cümle sonrakine eklenir', () => {
    const g = balancedGroups(w('Öte yandan, ekipler bölgede çalışmalarını sürdürüyor. Yaralı hastaneye kaldırıldı.'), 8, 60)
    expect(g[0]!.startsWith('Öte yandan, ekipler')).toBe(true)
    expect(g.some((x) => x === 'Yaralı hastaneye kaldırıldı.')).toBe(true)
  })
  it('sınırlar aşılmaz (kelime / karakter)', () => {
    const text = 'Hatay İskenderun Mustafa Kemal Mahallesinde haber alınamayan bir kişi için acil durum ekipleri harekete geçti ve komşuların yaptığı ihbar üzerine adrese itfaiye gönderildi.'
    for (const x of balancedGroups(w(text), 6, 44)) {
      expect(x.split(' ').length).toBeLessThanOrEqual(6)
      expect(x.length).toBeLessThanOrEqual(52)
    }
  })
  it('başlıktan sonraki ilk altyazı yan cümle başına kayar', () => {
    const ch = wordChunks([{ text: 'Türkiye kış turizminde 6 milyon ziyaretçi hedefliyor. Bakanlık sezon hedefini açıkladı.', start: 0, end: 8 }], 5, 30)
    const mid = (ch[1]!.start + ch[1]!.end) / 2
    const s = snapToClause(ch, mid)
    expect(s).toBe(ch[2]!.start)
    expect(snapToClause(ch, ch[2]!.start + 0.01)).toBeCloseTo(ch[2]!.start + 0.01)
  })
})

describe('ALTYAZI BÖLME — sayı öbekleri', () => {
  it('«yüzde 2,5» ve «5 bin dolar» bölünmez', () => {
    const g1 = balancedGroups(w('Bakanlık bu sezon kış turizminin toplam gelir içindeki payını yüzde 2,5 seviyesine çıkarmayı amaçlıyor.'), 7, 40)
    expect(g1.some((x) => x.includes('yüzde 2,5'))).toBe(true)
    const g2 = balancedGroups(w('Kış turizminde kişi başı toplam harcama ortalama 5 bin dolar olarak hesaplanıyor.'), 7, 40)
    expect(g2.some((x) => x.includes('5 bin'))).toBe(true)
  })
})
