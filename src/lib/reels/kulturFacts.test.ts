import { describe, expect, it } from 'vitest'
import { artistOf, directorOf, durationOf, kulturFacts, venueOf } from './kulturFacts'

describe('kulturFacts', () => {
  it('dizi: bölüm, yayın saati, final', () => {
    const f = kulturFacts({ headline: 'Sevilen dizinin finalinde büyük sürpriz', body: 'Dizinin 42. bölümü bu akşam saat 20.00’de ekrana gelecek.' })
    expect(f.episode).toBe('42. Bölüm')
    expect(f.airTime).toBe('Bu akşam 20.00')
    expect(f.showTag).toBe('FİNAL')
  })
  it('sanatçı adı başlıktan; sıfat ve iyelik eki atılır', () => {
    expect(artistOf('Deniz Yalın yeni albümünü yayımladı')).toBe('Deniz Yalın')
    expect(artistOf("Ünlü şarkıcı Deniz Yalın'dan yeni albüm")).toBe('Deniz Yalın')
    expect(artistOf('Ünlü şarkıcıdan sürpriz açıklama')).toBeNull()
  })
  it('konser: tarih, saat, mekân, bilet', () => {
    const f = kulturFacts({ headline: 'Yılbaşı konseri açık havada', body: 'Konser 28 Aralık saat 21.00’de İzmir Açıkhava Sahnesi’nde yapılacak. Biletler yarın satışa çıkıyor.' })
    expect([f.day, f.month, f.time]).toEqual(['28', 'Aralık', '21.00'])
    expect(f.venue).toBe('İzmir Açıkhava Sahnesi')
    expect(f.ticketSale).toBe(true)
  })
  it('sinema: film adı, tür, süre', () => {
    const f = kulturFacts({ headline: '“Sessiz Liman” beyaz perdede', body: '112 dakikalık dram filmi 20 Aralık’ta vizyona giriyor.' })
    expect(f.title).toBe('Sessiz Liman')
    expect(f.genre).toBe('Dram')
    expect(f.duration).toBe('1 sa 52 dk')
    expect(durationOf('90 dakika')).toBe('1 sa 30 dk')
  })
  it('tiyatro: tarih aralığı, yöneten, prömiyer', () => {
    const f = kulturFacts({ headline: 'Klasik eser yeniden sahnede', body: 'Leyla Ersoy’un yönetmenliğini yaptığı oyun prömiyerini 18-22 Aralık tarihlerinde Büyük Sahne’de yapacak.' })
    expect(f.dateRange).toBe('18–22 Aralık')
    expect(f.director).toBe('Leyla Ersoy')
    expect(f.premiere).toBe(true)
    expect(venueOf('Oyun Büyük Sahne’de.')).toBe('Büyük Sahne')
  })
  it('metinde olmayan bilgi boş kalır', () => {
    const f = kulturFacts({ headline: 'Oyuncu çiftten açıklama', body: 'Çift sosyal medyadan paylaşım yaptı.' })
    expect([f.episode, f.airTime, f.venue, f.title, f.director, f.day]).toEqual([null, null, null, null, null, null])
    expect(directorOf('Yönetmen: Ali Veli Kaya')).toBe('Ali Veli Kaya')
  })
})
