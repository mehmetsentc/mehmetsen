import { describe, expect, it } from 'vitest'
import { cityDeskRules, localClubsFor, stripLeadingCity } from './cityDesk'

describe('il masası', () => {
  it('Antalya: kulüpler, sahiplenme ve başlık kuralı', () => {
    expect(localClubsFor('antalya')).toEqual(expect.arrayContaining(['Antalyaspor', 'Alanyaspor']))
    const r = cityDeskRules('antalya')
    expect(r).toContain('Antalyaspor')
    expect(r).toContain('TARAFTAR KALEM')
    expect(r).toContain('BAŞLIK VE SPOT İL ADIYLA BAŞLAMAZ')
  })
  it('İstanbul kulüpleri arasında tarafsız', () => {
    const r = cityDeskRules('istanbul')
    expect(r).toContain('TARAFSIZ')
    expect(r).not.toContain('TARAFTAR KALEM')
  })
  it('kulübü olmayan il de kuralı alır', () => {
    expect(cityDeskRules('artvin')).toContain('İL MASASI — ARTVİN')
    expect(cityDeskRules(null)).toBe('')
  })
  it('başlıktaki il adı anlam bozulmadan kalkar', () => {
    expect(stripLeadingCity("Antalya'da trafik kazası: 2 yaralı", 'Antalya')).toBe('Trafik kazası: 2 yaralı')
    expect(stripLeadingCity("Antalya'nın Muratpaşa ilçesinde yangın çıktı", 'Antalya')).toBe('Muratpaşa ilçesinde yangın çıktı')
    expect(stripLeadingCity('Antalya: Sahilde yeni düzenleme başladı', 'Antalya')).toBe('Sahilde yeni düzenleme başladı')
    expect(stripLeadingCity("İzmir'de metro seferleri uzatıldı", 'İzmir')).toBe('Metro seferleri uzatıldı')
    expect(stripLeadingCity("Antalyaspor'dan üç puan", 'Antalya')).toBe("Antalyaspor'dan üç puan")
    expect(stripLeadingCity("Antalya'nın en büyük parkı açıldı", 'Antalya')).toBe("Antalya'nın en büyük parkı açıldı")
    expect(stripLeadingCity('Antalya Büyükşehir yeni otobüs aldı', 'Antalya')).toBe('Antalya Büyükşehir yeni otobüs aldı')
    expect(stripLeadingCity("Antalya'da kaza", 'Antalya')).toBe("Antalya'da kaza")
  })
})
