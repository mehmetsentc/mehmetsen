import { describe, expect, it } from 'vitest'
import { inferYerelSubcategoryFromText } from './yerelKeywordSubcategory'
import { detectNationalFootballClub, hasFootballContext } from './nationalFootballRouting'

describe('yerel alt kategori (anahtar kelime)', () => {
  it('editör düzeltmelerindeki tipik örnekler', () => {
    expect(inferYerelSubcategoryFromText("Maltepe'de boşanma aşamasındaki eşini bıçaklayan A.T. gözaltına alındı")).toBe('yerel-asayis')
    expect(inferYerelSubcategoryFromText("Ankara'da kar gündüz başlayacak, akşam ve gece etkisini artıracak", 'Meteoroloji uyardı; sağanak ve kar yağışı bekleniyor.')).toBe('yerel-meteoroloji')
    expect(inferYerelSubcategoryFromText('Yarın 6 mahallede su kesintisi yaşanacak')).toBe('yerel-duyuru')
    expect(inferYerelSubcategoryFromText('Belediye meclisi toplantısında CHP ve AK Parti arasında tartışma')).toBe('yerel-siyaset')
    expect(inferYerelSubcategoryFromText('Fındık üreticisi çiftçiler hasat sonunu kutladı')).toBe('yerel-tarim')
  })
  it('güçlü işaret yoksa karar vermez; kısa kelimeler yanlış yakalanmaz', () => {
    expect(inferYerelSubcategoryFromText('Bünyan’da cam teraslara Gökmen Çiçek’in adı verildi')).toBeNull()
    expect(inferYerelSubcategoryFromText('Yeni otobüs sistemi tanıtıldı', 'Macera parkı ve aşırı yoğunluk')).toBeNull()
  })
})

describe('futbol yanlış pozitifi', () => {
  it('saat, aralık, ölçü «sayı-sayı» skor sayılmaz', () => {
    expect(detectNationalFootballClub("Bursa'da yarın saat 10:00'da su kesintisi yaşanacak.")).toBeNull()
    expect(detectNationalFootballClub("Konya'da 2-3 gün sürecek festival başladı.")).toBeNull()
    expect(detectNationalFootballClub("Kayseri'de köprü 09.00-18.00 arası trafiğe kapalı")).toBeNull()
    expect(detectNationalFootballClub("Ankara'da kar 5-10 santimetreye ulaşacak, Bursa'da da etkili")).toBeNull()
    expect(hasFootballContext('Hatay 2-1 kazandı')).toBe(true)
    expect(detectNationalFootballClub('Bursaspor deplasmanda 2-0 kazandı')?.clubName).toBe('Bursaspor')
  })
})
