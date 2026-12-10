import { describe, expect, it } from 'vitest'
import { formerTitlesIn, guardFormerTitles, restoreFormerTitles } from './titleGuard'

describe('unvan zamanı: ölen / eski kişi görevdeymiş gibi yazılmaz', () => {
  const src = "Hayatını kaybeden eski Manisa Büyükşehir Belediye Başkanı Ferdi Zeyrek için anma töreni düzenlendi. Tören CHP Manisa İl Başkanlığı önünde yapıldı."
  it('kaynaktaki nitelikli unvanı bulur', () => {
    expect(formerTitlesIn(src)).toEqual([{ title: 'Manisa Büyükşehir Belediye Başkanı', name: 'Ferdi Zeyrek' }])
  })
  it('metinde düşen «eski»yi geri koyar', () => {
    const f = formerTitlesIn(src)
    expect(restoreFormerTitles('Manisa Büyükşehir Belediye Başkanı Ferdi Zeyrek anıldı.', f)).toBe('Eski Manisa Büyükşehir Belediye Başkanı Ferdi Zeyrek anıldı.')
    expect(restoreFormerTitles('Törende Manisa Büyükşehir Belediye Başkanı Ferdi Zeyrek anıldı.', f)).toBe('Törende eski Manisa Büyükşehir Belediye Başkanı Ferdi Zeyrek anıldı.')
  })
  it('zaten nitelikliyse dokunmaz', () => {
    const f = formerTitlesIn(src)
    const ok = 'Hayatını kaybeden Manisa Büyükşehir Belediye Başkanı Ferdi Zeyrek ile eski Manisa Büyükşehir Belediye Başkanı Ferdi Zeyrek.'
    expect(restoreFormerTitles(ok, f)).toBe(ok)
  })
  it('kaynakta nitelik yoksa hiçbir şey değişmez', () => {
    const w = { title: 'Başkan X açıkladı', spot: 'a', summary: 'b', content: 'c' }
    expect(guardFormerTitles(w, 'Manisa Valisi Enver Ünlü açıkladı')).toBe(w)
  })
})
