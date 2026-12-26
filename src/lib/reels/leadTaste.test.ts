import { describe, expect, it } from 'vitest'
import { arrestIsFact, carryActor, measuredLead } from './leadTaste'
import { completeOpening } from './openingFix'
import { voiceQuality } from './voiceEditor/quality'

const title = "Artuklu'da iki kadına çarpan sürücü, kadınlardan birini bıçakladı"
const src = "Mardin'in Artuklu ilçesinde aracıyla iki kadına çarptığı iddia edilen sürücü, kadınlardan birine bıçakla saldırdı. Boğazı kesilen kadın hayatını kaybetti."
const bad = "Aracıyla çarptığı kadının boğazını kesen sürücü, Artuklu'da bu kez bıçak çekti."

describe('girişin ölçüsü (canlı Mardin, 26 Ara 2026)', () => {
  it('sert ve bölünmüş girişin yerine başlık okunur, ikinci cümlede yapan söylenir', () => {
    const out = completeOpening([bad, "Mardin'de yürüyen iki kadına aracıyla çarptığı iddia edildi.", "Olay, Artuklu ilçesinin Yalım Mahallesi'nde yaşandı."], src, title)
    expect(out[0]).toBe(`${title}.`)
    expect(out[1]).toBe("İddiaya göre sürücü, Mardin'de yürüyen iki kadına aracıyla çarptı.")
  })
  it('başlık uygun değilse yalnız söz ölçülenir', () => {
    expect(measuredLead(bad, 'Mardin: kanlı saldırı', src)).toBe("Aracıyla çarptığı kadını ağır yaralayan sürücü, Artuklu'da bıçak çekti.")
    expect(measuredLead('Zanlı annenin boğazını kesti.', '', src)).toBe('Zanlı anneyi ağır yaraladı.')
    expect(measuredLead('Şüpheli eşini 12 yerinden bıçakladı.'.replace('12', 'on'), '', src)).toBe('Şüpheli eşini bıçakladı.')
  })
  it('ölçülü giriş ve gerçekten ikinci olay aynen kalır', () => {
    const ok = "Mardin'de bir sürücü, aracıyla çarptığı kadınlardan birine saldırdı."
    expect(measuredLead(ok, title, src)).toBe(ok)
    const again = "Trabzonspor bu kez evinde kazandı."
    expect(measuredLead(again, title, 'Trabzonspor geçen hafta yenilmişti, bu kez kazandı.')).toBe(again)
  })
  it('gerçekleşmiş tutuklama iddia değildir, suç iddiadır', () => {
    expect(arrestIsFact("Aydın'da 33 göçmen yakalandı, iddiaya göre 2 kaçakçı tutuklandı!")).toBe("Aydın'da 33 göçmen yakalandı, 2 kaçakçılık şüphelisi tutuklandı!")
    expect(arrestIsFact('İddiaya göre iki göçmen kaçakçısı gözaltına alındı.')).toBe('İki göçmen kaçakçılığı şüphelisi gözaltına alındı.')
    const claim = 'İddiaya göre şüpheli, altınları aldı.'
    expect(arrestIsFact(claim)).toBe(claim)
  })
  it('yapan belliyse ya da birden çoksa dokunulmaz', () => {
    for (const x of ["Sürücünün iki kadına çarptığı iddia edildi.", "Ardından bir kadına saldırdığı iddia edildi.", "Demir'in eşini darbettiği iddia edildi."]) expect(carryActor(x, 'Sürücü yakalandı.')).toBe(x)
    expect(carryActor('İki kadına çarptığı iddia edildi.', 'Sürücü ve şüpheli yakalandı.')).toBe('İki kadına çarptığı iddia edildi.')
  })
  it('kalite denetimi sert girişi söyler', () => {
    expect(voiceQuality(bad, { limit: 860 }).find((c) => c.id === 'grafik')!.level).toBe('warn')
  })
})
