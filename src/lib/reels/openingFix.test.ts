import { describe, expect, it, vi } from 'vitest'
import { claimOwner, completeOpening, inPlace, introducedPerson, missingObject, missingSelf, placeIntoLead } from './openingFix'
import { directReel } from './director'
import { DEFAULT_PERSONAS } from './personas'

const source = "Sürücü, aracıyla çarptığı iki kadından birini bıçakladı. Mardin'in Artuklu ilçesinin Yalım Mahallesi'nde aracıyla iki kadına çarptığı iddia edilen sürücü, araçtan inerek kadınlardan birine bıçakla saldırdı."
const place = "Olay Mardin'in Artuklu ilçesinde, Yalım Mahallesi'ndeki bir sitenin önünde yaşandı."

describe('giriş tamamlama (canlı Mardin, 26 Ara 2026)', () => {
  it('yer ve eylemin nesnesi ilk cümleye girer', () => {
    expect(completeOpening(['Aracıyla iki kadına çarpan sürücü, araçtan inip bıçakla saldırdı.', place], source)[0]).toBe("Mardin'de aracıyla iki kadına çarpan sürücü, araçtan inip birine bıçakla saldırdı.")
    expect(completeOpening(['İki kadına çarptığı iddia edilen sürücü, araçtan inip bıçakladı.', place], source)[0]).toBe("Mardin'de iki kadına çarptığı iddia edilen sürücü, araçtan inip birini bıçakladı.")
  })
  it('kaynak söylemiyorsa nesne eklenmez', () => {
    expect(completeOpening(['İki kadına çarpan sürücü, araçtan inip bıçakladı.', 'Olay gece yaşandı.'], 'Sürücü iki kadına çarptı.')[0]).toBe('İki kadına çarpan sürücü, araçtan inip bıçakladı.')
    expect(missingObject('İki kadına çarpan sürücü, araçtan inip birini bıçakladı.')).toBe(false)
  })
  it('yeri söyleyen, adla ya da sözle açılan giriş bozulmaz', () => {
    expect(placeIntoLead("Artuklu'da bir kadın bıçaklandı.", place, source)).toBe("Artuklu'da bir kadın bıçaklandı.")
    expect(placeIntoLead('«Kurtarın» diye bağırdı.', place, source)).toBe('«Kurtarın» diye bağırdı.')
    expect(placeIntoLead('Elif Yılmaz hayatını kaybetti.', place, 'Saldırıda ağır yaralanan Elif Yılmaz öldü.')).toBe("Mardin'de Elif Yılmaz hayatını kaybetti.")
    expect(placeIntoLead('Bir kadın hayatını kaybetti.', 'Şüpheli Mardin\'de yakalandı.', source)).toBe('Bir kadın hayatını kaybetti.')
    expect([inPlace('Sivas'), inPlace('Uşak'), inPlace('İzmir'), inPlace('Muş')]).toEqual(["Sivas'ta", "Uşak'ta", "İzmir'de", "Muş'ta"])
  })
  it('ilk sözcük özel ad değilse küçük harfle devam eder (canlı: Çivril, Milas)', () => {
    expect(placeIntoLead('Ceviz toplamaya giden 68 yaşındaki adam hayatını kaybetti.', "Olay Denizli'nin Çivril ilçesinde yaşandı.", "Yaşlı adam hayatını kaybetti\nCeviz toplamaya giden adam bulunamadı.")).toBe("Denizli'de ceviz toplamaya giden 68 yaşındaki adam hayatını kaybetti.")
    expect(placeIntoLead('Polis olduğunu söyleyen şüpheli altınları aldı!', "Olay Muğla'nın Milas ilçesinde yaşandı.", 'Milas Polis Merkezi arandı. Kendisini polis olarak tanıttı.')).toBe("Muğla'da polis olduğunu söyleyen şüpheli altınları aldı!")
  })
  it('öznesi kaybolan girişin yerine başlık okunur (canlı: Artuklu)', () => {
    const t = "Artuklu'da iki kadına çarpan sürücü, kadınlardan birini bıçakladı"
    expect(completeOpening(['Önce aracıyla iki kadına çarptığı iddia edildi, ardından birine bıçakla saldırdı.', place], source, t)[0]).toBe(`${t}.`)
    expect(completeOpening(["Mardin'de bir kişinin silahla vurulduğu iddia edildi, ardından şüpheli yakalandı.", place], source, t)[0]).toContain('yakalandı')
  })
  it('kendini tanıtan kişi girişte söylenir (canlı: Milas)', () => {
    const src = 'Kendisini polis olarak tanıtan şüpheli, yaşlı vatandaştan para ve altın aldı.'
    const bad = 'Polis diye tanıttı, yaşlı vatandaşın altınlarını aldığı iddia edildi!'
    expect(completeOpening([bad], src)[0]).toBe('Kendisini polis diye tanıtan kişinin yaşlı vatandaşın altınlarını aldığı iddia edildi!')
    expect(introducedPerson('Kendini polis olarak tanıttı, yaşlı vatandaşın altınlarını aldı.', src)).toBe('Kendisini polis olarak tanıtan kişi, yaşlı vatandaşın altınlarını aldı.')
    expect(introducedPerson('Polis diye tanıttı, sahte polis yakalandı.', src)).toBe('Kendisini polis diye tanıttı, sahte polis yakalandı.')
    expect(introducedPerson(bad, 'Kendilerini polis olarak tanıtan kişiler altınları aldı.')).toBe('Kendilerini polis diye tanıtan kişilerin yaşlı vatandaşın altınlarını aldığı iddia edildi!')
    expect([missingSelf(bad), missingSelf('Kendisini polis diye tanıttı, kaçtı.')]).toEqual([true, false])
    // kaynakta kendini tanıtma yoksa dokunulmaz
    expect(introducedPerson('Yeni modeli lider olarak tanıttı, ilgi topladı.', 'Firma yeni modelini tanıttı.')).toBe('Yeni modeli lider olarak tanıttı, ilgi topladı.')
  })
  it('iddia cümlesinin öznesi ilgi ekiyle söylenir (canlı: Milas, 26 Ara 2026)', () => {
    expect(completeOpening(['Kendini polis olarak tanıtan biri yaşlı bir vatandaşı dolandırdığı iddia edildi!'], source)[0]).toBe('Kendini polis olarak tanıtan birinin yaşlı bir vatandaşı dolandırdığı iddia edildi!')
    expect(claimOwner("Muğla'da polis olduğunu söyleyen bir kişi, yaşlı vatandaşın altınlarını aldığı iddia edildi!")).toBe("Muğla'da polis olduğunu söyleyen bir kişinin, yaşlı vatandaşın altınlarını aldığı iddia edildi!")
    expect(claimOwner('İki kadına çarpan sürücü, araçtan inip birini bıçakladığı öne sürüldü.')).toBe('İki kadına çarpan sürücünün, araçtan inip birini bıçakladığı öne sürüldü.')
    for (const ok of [
      "Muğla'da kendisini polis olarak tanıtan bir kişinin, yaşlı bir vatandaşın altınlarını aldığı iddia edildi!",
      'Kaza yapan sürücü yakalandı, alkol aldığı öğrenildi.',
      'Kaza yapan sürücü hastaneye kaldırıldı ve alkol aldığı öğrenildi.',
      'Kendini polis olarak tanıtan kişi, yaşlı kadının dolandırıldığı öne sürüldü.',
      'Kendini polis olarak tanıtan kişi vatandaşın altınlarını aldı.',
      'Neden kaçtığı öğrenildi.',
    ]) expect(claimOwner(ok)).toBe(ok)
  })
  it('sürücü çarptığı kişilerle birlikte yürüyor olmaz', () => {
    expect(completeOpening(["Şüpheli, birlikte yürüdüğü eşi 25 yaşındaki Esra ile 19 yaşındaki Eda'ya aracıyla çarptı."], source)[0]).toBe("Şüpheli, eşi 25 yaşındaki Esra ile 19 yaşındaki Eda'ya aracıyla çarptı.")
    expect(completeOpening(['Birlikte yürüdüğü arkadaşı durumu polise bildirdi.'], source)[0]).toContain('Birlikte yürüdüğü')
  })
  it('yapay zekânın metni bu düzeltmeden geçer', async () => {
    const script = `Aracıyla iki kadına çarpan sürücü, araçtan inip bıçakla saldırdı. ${place} Ağır yaralanan kadın, yapılan müdahaleye rağmen hayatını kaybetti. Diğer kadın ise yaralandı. Çevredekilerin ihbarı üzerine sağlık, itfaiye ve polis ekipleri olay yerine sevk edildi. Olayla ilgili soruşturma sürüyor.`
    const r = await directReel({ title: 'Sürücü, aracıyla çarptığı iki kadından birini bıçakladı', summary: source.split('. ')[1]!, body: `${source} Ağır yaralanan kadın hayatını kaybetti, diğer kadın yaralandı. Çevredekilerin ihbarı üzerine bölgeye sağlık, itfaiye ve polis ekipleri sevk edildi. Soruşturma sürüyor.`, categoryId: 'yerel-asayis', categoryLabel: 'Yerel Asayiş', place: 'Mardin' }, DEFAULT_PERSONAS[0]!, vi.fn(async () => JSON.stringify({ style: 'haber', script, hook: '' })))
    expect(r.voiceText).toMatch(/^Mardin/u)
    expect(r.voiceText).not.toContain('inip bıçakla saldırdı')
  })
})
