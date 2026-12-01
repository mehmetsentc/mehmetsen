import { describe, expect, it } from 'vitest'
import { buildCardContent, contentProblem, extractFacts, extractItems, extractScore, extractWeather } from './newsCardModel'

describe('haber kart içeriği', () => {
  it('maddeler: liste, ara başlık, cümle', () => {
    expect(extractItems('<ul><li>Uyku: 7–9 saat uyuyun.</li><li>Su: Günde 2 litre için.</li></ul>')).toEqual([
      { title: 'Uyku', text: '7–9 saat uyuyun.' },
      { title: 'Su', text: 'Günde 2 litre için.' },
    ])
    expect(extractItems('<h2>Ev</h2><p>Kombi bakımını yaptırın.</p><h2>Araç</h2><p>Kış lastiği takın.</p>')[1]).toEqual({ title: 'Araç', text: 'Kış lastiği takın.' })
    expect(extractItems('<p>Birinci cümle yeterince uzun bir cümle. İkinci cümle de yeterince uzun bir cümle.</p>')).toHaveLength(2)
  })
  it('skor, hava, rakam', () => {
    expect(extractScore("Trabzonspor Göztepe'yi 1-0 yendi")).toMatchObject({ home: 'Trabzonspor', away: 'Göztepe', hs: 1, as: 0 })
    expect(extractScore('Galatasaray 2-1 Fenerbahçe')).toMatchObject({ home: 'Galatasaray', away: 'Fenerbahçe', hs: 2, as: 1 })
    expect(extractWeather("Afyonkarahisar'da kar başladı, sıcaklık eksi 2'ye düştü. Sarı kod uyarısı verildi.", 'Afyonkarahisar')).toEqual({ place: 'Afyonkarahisar', temp: '-2°', cond: 'Kar yağışlı', alert: 'SARI KOD UYARI' })
    const f = extractFacts('Tüketici fiyatları kasımda yüzde 1,09 arttı. Yıllık enflasyon %31,2 oldu. Gıda zammı 2 milyar TL maliyet yarattı.')
    expect(f.map((x) => x.value)).toEqual(['%1,09', '%31,2', '2 milyar TL'])
  })
  it('eksik içerik uyarısı; doğru-yanlış kararı editörün', () => {
    const c = buildCardContent('dogru-yanlis', { title: 'Soğuk hava grip yapar' })
    expect(c.verdict).toBeNull()
    expect(contentProblem('dogru-yanlis', c)).toMatch(/Cevabı seçin/)
    expect(contentProblem('saglik-seti', buildCardContent('saglik-seti', { title: 'x', body: '' }))).toMatch(/madde/)
  })
})
