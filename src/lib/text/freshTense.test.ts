import { describe, expect, it } from 'vitest'
import { freshTense } from './freshTense'

const title = '33 göçmen yakalandı, 2 zanlı kaçakçılık iddiasıyla tutuklandı'
const src = "Aydın'ın Söke ve Didim ilçelerinde 33 düzensiz göçmen yakalandı. Ekipler 28 yabancı uyruklu kişiyi tespit etti. 2 zanlı tutuklandı."
const one = (x: string, t = title, s = src, h = false) => freshTense([x], t, s, h, new Date('2026-12-26T12:00:00Z').getTime())[0]

describe('haberin kendi olayı «-dı» ile anlatılır (canlı Aydın, 26 Ara 2026)', () => {
  it('tutuklama haberinin aynı günkü adımları', () => {
    expect(one("Aydın'ın Söke ve Didim ilçelerinde jandarma ekipleri 33 düzensiz göçmeni yakalamıştı.")).toBe("Aydın'ın Söke ve Didim ilçelerinde jandarma ekipleri 33 düzensiz göçmeni yakaladı.")
    expect(one('Ekipler göçmenlerin bulunduğunu tespit etmişti.')).toBe('Ekipler göçmenlerin bulunduğunu tespit etti.')
    expect(one('Zanlılar gözaltına alınmıştı, işlemleri sürüyor.')).toBe('Zanlılar gözaltına alındı, işlemleri sürüyor.')
    expect(one('Ekipler araçları durdurmuşlardı.')).toBe('Ekipler araçları durdurdular.')
    expect(one('Şüpheli aracı bırakmış ve kaçmıştı.')).toBe('Şüpheli aracı bıraktı ve kaçtı.')
  })
  it('gelişme duyurmayan haberde kaynağın dediği zaman', () => {
    const t = 'Sürücü iki kadına çarptı, birini bıçakladı'
    expect(one('Şüpheli, aracını bırakarak kaçmıştı.', t, 'Şüpheli aracını bırakarak kaçtı.')).toBe('Şüpheli, aracını bırakarak kaçtı.')
    expect(one('Kulüp sözleşme imzalamıştı.', 'Trabzonspor galip', 'Trabzonspor kazandı.')).toBe('Kulüp sözleşme imzalamıştı.')
  })
  it('gerçekten eski olay «-mıştı» kalır', () => {
    const old = 'Demir, eşini evde vurmuş ve kaçmıştı.'
    expect(one(old, 'Eşini öldüren Ali Demir’e müebbet hapis', 'Demir eşini vurdu ve kaçtı.')).toBe(old)
    const lost = 'Sevda Ayhan evinden ayrılmıştı.'
    expect(one(lost, '15 yıl önce kaybolan Sevda Ayhan soruşturmasında 4 şüpheli tutuklandı', '15 yıl önce kaybolan Ayhan evinden ayrıldı.')).toBe(lost)
    expect(one('Şüpheli daha önce de yakalanmıştı.')).toBe('Şüpheli daha önce de yakalanmıştı.')
    expect(one('Ekipler kişileri yakalamıştı.', title, src, true)).toBe('Ekipler kişileri yakalamıştı.')
    expect(one('Olay gece başlamıştı.', title, `${src} Olay gece başlamıştı.`)).toBe('Olay gece başlamıştı.')
  })
})
