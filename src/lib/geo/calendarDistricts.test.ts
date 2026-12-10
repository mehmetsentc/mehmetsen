import { describe, expect, it } from 'vitest'
import { extractDistrictSlugFromText } from '@/constants/cities'
import { locateSondakikaArticle } from '@/services/crawler/sondakika/locate'
import { geoEngine } from '@/services/newsroom/geoEngine'

const enrich = (title: string, body: string) =>
  geoEngine.enrich(
    { title, description: body, summary: '', city: null, district: null, country: 'Türkiye', categoryId: '', tags: [] } as never,
    [],
    { categoryId: '', evidenceText: `${title}\n${body}` },
  )

describe('takvim kelimesi ilçe sayılmaz', () => {
  it('Galatasaray borcu — «9 Aralık» Iğdır/Aralık değil', () => {
    const t = "Galatasaray'ın borcu 737 milyon euro açıklandı"
    const b = 'Galatasaray Başkanı Dursun Özbek, 9 Aralık tarihli genel kurulda kulübün güncel yükümlülüğünü açıkladı. Aralık ayı sonunda yeni bütçe sunulacak.'
    expect(extractDistrictSlugFromText(`${t} ${b}`)).toBeNull()
    const g = enrich(t, b)
    expect(g.districtSlug).toBe('')
    expect(g.citySlug).not.toBe('igdir')
    expect(locateSondakikaArticle({ title: t, body: b }).provinceSlug).not.toBe('igdir')
  })
  it('Iğdır haberi — il kalır, «10-16 Aralık» ilçe olmaz', () => {
    const t = "Iğdır'da dört gün yağmur, sıcaklık 3 dereceye düşecek"
    const b = "Meteoroloji Dairesi'nin 10-16 Aralık raporuna göre Iğdır'da yarın sabah don bekleniyor."
    const g = enrich(t, b)
    expect(g.citySlug).toBe('igdir')
    expect(g.districtSlug).toBe('')
    const l = locateSondakikaArticle({ title: t, body: b })
    expect(l.provinceSlug).toBe('igdir')
    expect(l.districtName).toBeNull()
  })
  it('gerçek Aralık ilçesi hâlâ bulunur', () => {
    const t = "Iğdır'ın Aralık ilçesinde trafik kazası"
    const b = 'Aralık ilçesine bağlı köy yolunda iki araç çarpıştı.'
    const g = enrich(t, b)
    expect(g.citySlug).toBe('igdir')
    expect(g.districtSlug).toBe('aralik')
    expect(locateSondakikaArticle({ title: t, body: b }).districtName).toBe('Aralık')
  })
  it('Çarşamba / Perşembe / Pazar günleri', () => {
    expect(extractDistrictSlugFromText('Toplantı çarşamba günü, maç pazar akşamı, ödeme perşembe yapılacak')).toBeNull()
    expect(extractDistrictSlugFromText("Samsun'un Çarşamba ilçesinde sel")).toBe('carsamba')
  })
})
