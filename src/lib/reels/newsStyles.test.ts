import { describe, expect, it } from 'vitest'
import { chunkAt, emphasisIndex, wordChunks } from './newsStyles'
import { recommendTemplate } from './reelTemplates'

describe('haber tarzları', () => {
  it('kelime grupları konuşma süresine yayılır', () => {
    const c = wordChunks([{ text: 'Ankara Cumhuriyet Başsavcılığı kaçak estetik soruşturması başlattı.', start: 1, end: 5 }], 2, 18)
    // ALTYAZI BÖLME (Aralık 2026): dengeli parçalar — cümle sonunda tek kelime kalmaz
    expect(c.map((x) => x.text).join(' ')).toBe('Ankara Cumhuriyet Başsavcılığı kaçak estetik soruşturması başlattı.')
    for (const x of c) expect(x.text.split(' ').length).toBeLessThanOrEqual(2)
    expect(c[c.length - 1]!.text).not.toBe('başlattı.')
    expect(c[0]!.start).toBe(1)
    expect(c[c.length - 1]!.end).toBeCloseTo(5, 5)
    expect(chunkAt(c, 1.1)?.text).toBe('Ankara Cumhuriyet')
    expect(chunkAt(c, 9)).toBeNull()
  })
  it('vurgu: rakam, yoksa en uzun kelime', () => {
    expect(emphasisIndex(['43', 'OLDU.'])).toBe(0)
    expect(emphasisIndex(['KAÇAK', 'ESTETİK'])).toBe(1)
  })
  it('otomatik şablon haberin türüne göre', () => {
    expect(recommendTemplate({ breaking: true, categoryId: 'futbol' })).toBe('sondakika')
    expect(recommendTemplate({ categoryId: 'futbol' })).toBe('vurgu')
    expect(recommendTemplate({ categoryId: 'magazin' })).toBe('vurgu')
    expect(recommendTemplate({ categoryId: 'siyaset' })).toBe('gazete')
    expect(recommendTemplate({ categoryId: 'yerel-asayis', sensitive: true })).toBe('gazete')
    expect(recommendTemplate({ categoryId: 'yerel-asayis' })).toBe('akis')
    expect(recommendTemplate({ categoryId: 'dunya' })).toBe('akis')
  })
})
