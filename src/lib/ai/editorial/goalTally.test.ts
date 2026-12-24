import { describe, expect, it } from 'vitest'
import { goalTally, guardGoals } from './goalTally'

const source = `Sarı-kırmızılı ekip, RAMS Esenler Erokspor Stadı'ndaki karşılaşmada Berat Luş (2), Lesley Ugochukwu, Renato Nhaga (2), İlkay Gündoğan ve Ada Yüzgeç'in attığı gollerle rakibini 7-0 mağlup etti.\nİlk golün hazırlığında etkili olan Nhaga, Ugochukwu’nun golünde de asistini yaptı.`
const fix = (t: string) => guardGoals(t, source).text

describe('golcü sayısı (24 Ara 2026, canlı Muşspor denemeleri)', () => {
  it('kaynaktaki liste toplamı skorla tutuyorsa okunur', () => {
    expect([...goalTally(source)!.values()]).toEqual([2, 1, 2, 1, 1])
    expect(goalTally(source.replace('7-0', '6-0'))).toBeNull()
    expect(goalTally('Takım 2-0 kazandı, goller Ali Kaya ve Veli Can geldi.')).toBeNull()
  })
  it('canlıda görülen iki yanlış düzelir', () => {
    expect(fix("Lesley Ugochukwu ile Renato Nhaga'nın ikişer golü, İlkay Gündoğan ve Ada Yüzgeç'in golleri skoru tamamladı.")).toBe("Lesley Ugochukwu'nun bir, Renato Nhaga'nın iki golü, İlkay Gündoğan ve Ada Yüzgeç'in golleri skoru tamamladı.")
    expect(fix("Karşılaşmayı Berat Luş'un iki golü, Lesley Ugochukwu ve Renato Nhaga'nın ikişer golü, İlkay Gündoğan ile Ada Yüzgeç'in golleriyle 7-0 kazandı.")).toContain("Berat Luş'un iki golü, Lesley Ugochukwu'nun bir, Renato Nhaga'nın iki golü, İlkay")
  })
  it('yüklemli ve tek kişilik anlatım da düzelir', () => {
    expect(fix('Ugochukwu ile Nhaga ikişer gol attı.')).toBe('Ugochukwu bir, Nhaga iki gol attı.')
    expect(fix('Lesley Ugochukwu, İlkay Gündoğan ve Ada Yüzgeç ikişer gol attı.')).toBe('Lesley Ugochukwu, İlkay Gündoğan ve Ada Yüzgeç birer gol attı.')
    expect(fix('Lesley Ugochukwu 2 gol attı.')).toBe('Lesley Ugochukwu 1 gol attı.')
  })
  it('doğru, belirsiz ya da başka döneme ait anlatıma dokunulmaz', () => {
    for (const t of [
      'Berat Luş ile Renato Nhaga ikişer gol attı. Lesley Ugochukwu, İlkay Gündoğan ve Ada Yüzgeç de birer golle katkı yaptı.',
      "Berat Luş iki golle açılışı yaptı, Lesley Ugochukwu, Renato Nhaga, İlkay Gündoğan ve Ada Yüzgeç de gol sevinci yaşadı.",
      'Ugochukwu bu sezon 4 gol attı.',
      'Renato Nhaga bir gol daha attı.',
      'Lesley Ugochukwu iki gol kaçırdı.',
      'Renato Nhaga bir golün asistini yaptı.',
      'Renato Nhaga bir gol attı, ilk yarıda skor 4-0 oldu.',
      'Mauro Icardi ile Renato Nhaga üçer gol attı.',
      "Nhaga'nın Ugochukwu'nun golünde asisti var.\n\nGalatasaray  7-0 kazandı.",
    ]) expect(fix(t)).toBe(t)
    const wrong = 'Ugochukwu iki gol attı.'
    expect(guardGoals(wrong, 'Galatasaray 7-0 kazandı.')).toEqual({ text: wrong, fixes: [] })
  })
})
