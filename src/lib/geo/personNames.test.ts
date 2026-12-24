import { describe, expect, it } from 'vitest'
import { hintCategoryFromText } from '@/lib/ai/editorial/categoryHint'
import { resolveSourceContentGeo } from '@/lib/geo/sourceContentGeo'
import { geoEngine } from '@/services/newsroom/geoEngine'

const enrich = (title: string, body = '', categoryId = 'gundem', city: string | null = null, district: string | null = null) =>
  geoEngine.enrich({ title, description: body, summary: '', city, district, country: 'Türkiye', categoryId, tags: [] } as never, [], { categoryId, evidenceText: `${title}\n${body}` })
const all = (title: string, body = '') => {
  const g = enrich(title, body)
  const s = resolveSourceContentGeo({ title, body })
  const h = hintCategoryFromText(`${title}\n${body}`)
  return [g.citySlug, g.districtSlug, s.citySlug ?? '', s.districtSlug ?? '', h?.citySlug ?? '', h?.districtSlug ?? '']
}

describe('kişi adı konum sanılmaz (24 Ara 2026)', () => {
  it.each([
    ['İmamoğlu hakkında 7 yıla kadar hapis istendi', "Ekrem İmamoğlu hakkında iddianame hazırlandı. İmamoğlu'nun avukatı açıklama yaptı. İmamoğlu'na destek mesajı geldi."],
    ['İmamoğlu hakkında kişisel verileri yayma suçlamasıyla hapis istendi', ''],
    ["İmamoğlu'dan mahkeme çıkışı açıklama", ''],
    ['Mehmet Aydın yeni albümünü tanıttı', "Şarkıcı Aydın, dinleyiciyle buluştu. Aydın'ın albümü beğenildi. Aydın'a ödül verildi."],
    ["Sanatçı Aydın'ın yeni filmi vizyonda", ''],
    ['Aydın Doğan yeni kitabını anlattı', ''],
    ['Zöhre teyzenin oğlu konuştu', 'Teknik ekipten Nevra Karaman görüşünü paylaştı.'],
    ['Ünlü oyuncu Selçuk Yöntem sahneye dönüyor', ''],
    ['Bülent Yıldırım maçı yönetecek', 'Hakem Yıldırım düdük çalacak.'],
    ['Elif Bursa resim sergisi açtı', "Bursa'nın tabloları ilgi gördü."],
    ['EKREM İMAMOĞLU İÇİN KARAR', ''],
  ])('%s', (title, body) => {
    expect(all(title, body)).toEqual(['', '', '', '', '', ''])
  })

  // 70 gerçek haberin ölçümünde çıkan yanlış konumlar
  it.each([
    ['Gaziantep FK maçı kazandı', "Hansen'in vuruşu sağ köşeden filelere gitti.", 'kose'],
    ['Kamyon ile otomobil çarpıştı', 'Araç hurdaya döndü. İki araç yoldan çekildi.', 'arac'],
    ["Beşiktaş'ın gündemindeki transfer", "İstanbul'da görüşme yapıldı. Beşiktaş golcü arıyor.", 'besiktas'],
    ['Takımın hoca adayı belli oldu', "Eski Galatasaraylı Sasa Ilic göreve yakın.", 'ilic'],
    ['Bakan duyurdu: Osmangazi devreye giriyor', 'Yüzer platform üretime başlıyor.', 'osmangazi'],
    ["G.Saray'da günün kaybedeni", 'Teknik ekip konuştu.', 'saray'],
    ["Öğretmenin acı ölümü", "Olay, Muğla'nın Fethiye ilçesi Pazaryeri Mahallesi'nde oldu.", 'pazaryeri'],
  ])('günlük sözcük, kulüp ya da mahalle ilçe sanılmaz: %s', (title, body, wrong) => {
    expect(enrich(title, body).districtSlug).not.toBe(wrong)
    expect(resolveSourceContentGeo({ title, body }).districtSlug).not.toBe(wrong)
  })
  it('«karşın» Kars değildir', () => {
    expect(enrich('Merkez Bankası rezervleri geriledi', 'Döviz rezervindeki artışa karşın altın azaldı.').citySlug).toBe('')
  })

  it('yapay zekânın soyadından yazdığı il ve ilçe de kabul edilmez', () => {
    expect(enrich('Ekrem İmamoğlu ifade verdi', '', 'siyaset', 'Adana', 'İmamoğlu')).toMatchObject({ citySlug: '', districtSlug: '' })
    expect(enrich('Oyuncu Mehmet Aydın evlendi', "Aydın'ın eşi konuştu.", 'magazin', 'Aydın')).toMatchObject({ citySlug: '' })
  })

  it('kişinin bulunduğu gerçek yer korunur', () => {
    expect(enrich("Ekrem İmamoğlu Trabzon'da konuştu", 'İmamoğlu meydanda halka seslendi.')).toMatchObject({ citySlug: 'trabzon', districtSlug: '' })
    expect(enrich("Ekrem İmamoğlu Adana'da konuştu", 'İmamoğlu meydanda halka seslendi.')).toMatchObject({ citySlug: 'adana', districtSlug: '' })
    expect(enrich("Mehmet Aydın İzmir'de gözaltına alındı")).toMatchObject({ citySlug: 'izmir' })
  })

  it.each([
    ["Aydın'da orman yangını", '', 'aydin', ''],
    ['Aydın Büyükşehir Belediyesi yeni otobüs aldı', '', 'aydin', ''],
    ['Aydın Adnan Menderes Üniversitesi öğrenci alacak', '', 'aydin', ''],
    ['CHP Aydın Milletvekili soru önergesi verdi', '', 'aydin', ''],
    ["Aydın'ın Nazilli ilçesinde kaza", '', 'aydin', 'nazilli'],
    ['Aydın beyaza büründü', "Aydın'da kar etkili oldu.", 'aydin', ''],
    ["Adana'nın İmamoğlu ilçesinde sel", '', 'adana', 'imamoglu'],
    ['İmamoğlu Belediyesi asfalt çalışması yaptı', "Adana'nın İmamoğlu ilçesinde çalışma başladı.", 'adana', 'imamoglu'],
    ["Karaman'da deprem", '', 'karaman', ''],
    ["Kartal'da kentsel dönüşüm", "İstanbul'un Kartal ilçesinde bina yıkıldı.", 'istanbul', 'kartal'],
    ["Balıkesir'in Edremit ilçesinde cenaze", '', 'balikesir', 'edremit'],
    ["Erzurum Şenkaya'da Sarıkamış Şehitleri anıldı", '', 'erzurum', 'senkaya'],
    ["Fethiye'de kaza", "Muğla'nın Fethiye ilçesi Pazaryeri Mahallesi'nde oldu.", 'mugla', 'fethiye'],
    ["Vali Mehmet Aydın Bursa'da inceleme yaptı", '', 'bursa', ''],
  ])('gerçek yer: %s', (title, body, city, district) => {
    expect(enrich(title, body)).toMatchObject({ citySlug: city, districtSlug: district })
  })
})
