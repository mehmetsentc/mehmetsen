import { describe, expect, it } from 'vitest'
import { asayisFacts, courtFacts, scamFacts, shorten, statCards, streetOf, timelineSteps } from './asayisFacts'

describe('asayisFacts', () => {
  it('saatli adımlar', () => {
    const s = timelineSteps("Kuyumcuya saat 14.05'te ihbar yapıldı. Ekipler 14.20'de kamera kayıtlarını inceledi. İki şüpheli 15.35'te yakalandı.")
    expect(s.map((x) => x.time)).toEqual(['14:05', '14:20', '15:35'])
    expect(s[0]!.text).toMatch(/^Kuyumcuya ihbar yapıldı/)
    expect(s[2]!.text).toMatch(/İki şüpheli yakalandı/)
  })
  it('saat yoksa cümle sırası', () => {
    const s = timelineSteps('Olay gece yaşandı. Polis bölgeye geldi. Şüpheli yakalandı.')
    expect(s).toHaveLength(3)
    expect(s.every((x) => x.time === null)).toBe(true)
  })
  it('rakam kartları; yıl atlanır', () => {
    const c = statCards('2026 yılındaki operasyonda 12 adreste arama yapıldı, 8 şüpheli gözaltına alındı ve 3.400 paket kaçak sigara ele geçirildi.')
    expect(c.map((x) => x.value)).toEqual(['12', '8', '3.400'])
    expect(c[1]!.label).toMatch(/^şüpheli/)
    expect(c[2]!.label).toBe('paket kaçak sigara')
  })
  it('mahkeme bilgileri', () => {
    const f = courtFacts('İstanbul 12. Ağır Ceza Mahkemesi, “Sanığın tutukluluk hâlinin devamına karar verildi” dedi. Dava 14 Ocak tarihine ertelendi.')
    expect(f.court).toMatch(/Ağır Ceza Mahkemesi/)
    expect(f.status).toBe('Tutukluluk sürüyor')
    expect(f.nextHearing).toBe('14 Ocak')
    expect(f.quote).toMatch(/^Sanığın/)
  })
  it('hapis cezası rozeti', () => {
    expect(courtFacts('Sanığa 5 yıl 6 ay hapis cezası verildi.').status).toBe('5 yıl 6 ay hapis cezası')
  })
  it('dolandırıcılık türü ve örnek mesaj', () => {
    const s = scamFacts('Vatandaşlara "Kargonuz teslim edilemedi, ödeme için tıklayın" mesajı gönderiliyor.')
    expect(s.kind).toBe('KARGO DOLANDIRICILIĞI')
    expect(s.message).toMatch(/^Kargonuz/)
    expect(s.tips).toHaveLength(3)
  })
  it('sokak adı ve sabit harita tohumu', () => {
    expect(streetOf('Kaza Çarşı Caddesi üzerinde oldu.')).toBe('Çarşı Caddesi')
    const a = asayisFacts({ headline: 'X', body: 'Y', place: 'Gaziantep' })
    expect(a.mapSeed).toBe(asayisFacts({ headline: 'X', body: 'Z', place: 'Gaziantep' }).mapSeed)
  })
  it('başlıktaki tekrar ve tırnak metni gölgelemez; sokakta yer adı yok', () => {
    const a = asayisFacts({ headline: 'Operasyon: 8 gözaltı', body: '12 adreste arama yapıldı, 8 şüpheli gözaltına alındı.', place: null })
    expect(a.stats.map((x) => x.value)).toEqual(['12', '8'])
    const u = asayisFacts({ headline: '“Kargonuz bekliyor” mesajıyla dolandırıyorlar', body: 'SMS ile dolandırıcılık arttı.' })
    expect(u.scam.message).toBeNull()
    const m = asayisFacts({ headline: 'Kaza', body: 'Yeni Mahalle Çarşı Caddesi üzerinde kaza oldu.', place: 'Yeni Mahalle' })
    expect(m.street).toBe('Çarşı Caddesi')
  })
  it('kısaltma kelime sınırında', () => {
    expect(shorten('Bir iki üç dört beş altı yedi', 15)).toBe('Bir iki üç dört…')
  })
})
