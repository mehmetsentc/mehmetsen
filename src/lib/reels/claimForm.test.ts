import { describe, expect, it } from 'vitest'
import { brokenClaim, plainClaim } from './claimForm'
import { completeOpening } from './openingFix'
import { directorPrompt } from './director'
import { DEFAULT_PERSONAS } from './personas'
import { voiceQuality } from './voiceEditor/quality'

const src = "Milas'ta sahte polis dolandırıcılığı. Kendisini polis olarak tanıtan kişi, yaşlı vatandaşın altınlarını aldı. Olay Muğla'nın Milas ilçesinde yaşandı."

describe('iddia cümlesi (canlı Milas, 26 Ara 2026)', () => {
  it('yalın özneli iddia «İddiaya göre» ile kurulur', () => {
    expect(plainClaim('Sahte polis, yaşlı bir vatandaşın altınlarını aldığı iddia edildi!', src)).toBe('İddiaya göre sahte polis, yaşlı bir vatandaşın altınlarını aldı!')
    expect(plainClaim('Şüpheliler, kadının çantasını çaldıkları öne sürüldü.', src)).toBe('İddiaya göre şüpheliler, kadının çantasını çaldılar.')
    expect(plainClaim('Ahmet Yılmaz, komşusunu darbettiği iddia edildi.', 'Şüpheli Ahmet Yılmaz gözaltına alındı.')).toBe('İddiaya göre Ahmet Yılmaz, komşusunu darbetti.')
  })
  it('olayın yeri iddia değildir', () => {
    expect(plainClaim("Olay, Muğla'nın Milas ilçesine bağlı Çamlıca Mahallesi'nde yaşandığı iddia edildi.", src)).toBe("Olay, Muğla'nın Milas ilçesine bağlı Çamlıca Mahallesi'nde yaşandı.")
  })
  it('kendini tanıtan kişi yanlış ortaçla anlatılmaz', () => {
    expect(completeOpening(['Bir vatandaş dolandırıldı.', 'Polis diye tanıttığı kişi yaşlı vatandaşı dolandırdığı iddia edildi.'], src)[1]).toBe('Kendisini polis diye tanıtan kişinin yaşlı vatandaşı dolandırdığı iddia edildi.')
  })
  it('doğru cümleye dokunulmaz', () => {
    for (const ok of [
      'Şüphelinin, vatandaşın güvenini kazanarak yüklü miktarda para ve altınını aldığı öne sürüldü.',
      "Muğla'da polis olduğunu söyleyen kişinin yaşlı vatandaşın para ve altınlarını aldığı iddia edildi!",
      'Ardından vatandaşın yüklü miktarda para ve altınını aldığı iddia edildi.',
      'Sürücü yakalandı, alkol aldığı iddia edildi.',
      'Polis, şüphelinin kaçtığı iddia edildi.',
      'İddiaya göre şüpheli, altınları aldı.',
      'Şirket, iflas etmiş olduğu iddia edildi.',
      'Kavganın bahçede yaşandığı öne sürüldü.',
    ]) expect(plainClaim(ok, src)).toBe(ok)
  })
  it('yazım kuralı istekte, bozuk ve yinelenen iddia kalite denetiminde', () => {
    const p = directorPrompt({ title: 'Sahte polis altınları aldı', summary: src, body: src, categoryId: 'yerel-asayis', categoryLabel: 'Asayiş', place: 'Muğla' }, DEFAULT_PERSONAS[0]!, false)
    expect(p.system).toContain('İDDİA CÜMLESİ')
    const note = (t: string) => voiceQuality(t, { limit: 860 }).find((c) => c.id === 'dil')!
    expect(brokenClaim('Sahte polis, yaşlı bir vatandaşın altınlarını aldığı iddia edildi!')).toBe(true)
    expect(note('Sahte polis, yaşlı bir vatandaşın altınlarını aldığı iddia edildi!').note).toContain('İddiaya göre')
    expect(note('Şüphelinin parayı aldığı iddia edildi. Şüphelinin kaçtığı öne sürüldü. Şüphelinin saklandığı iddia edildi.').note).toContain('yineleniyor')
    expect(note('İddiaya göre sahte polis, yaşlı vatandaşın altınlarını aldı.').level).toBe('ok')
  })
})
