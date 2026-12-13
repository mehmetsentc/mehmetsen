import { describe, expect, it } from 'vitest'
import { astrologyOutputDescribesPage, astrologyReadingStats, astrologySourceIsEmptyList, isAstrologyInput } from './astrology'

const LIST_ONLY = `Daily Horoscope Monday December 14, 2026
Aries March 21 - April 19 Taurus April 20 - May 20 Gemini May 21 - June 20 Cancer June 21 - July 22
Leo July 23 - August 22 Virgo August 23 - September 22 Libra September 23 - October 22 Scorpio October 23 - November 21
Sagittarius November 22 - December 21 Capricorn December 22 - January 19 Aquarius January 20 - February 18 Pisces February 19 - March 20
Weekly Horoscopes Monthly Horoscopes Love Horoscopes. Get fresh weekly and monthly horoscopes in your inbox. Illustrations by Bodil Jane.`

const WITH_READINGS = `Koç: Bugün iş yerinde yeni bir sorumluluk alabilirsiniz, sabırlı olmak ve ekip arkadaşlarınızı dinlemek size beklemediğiniz kapılar açabilir.
Boğa: Maddi konularda temkinli olmanız gereken bir gün, büyük alışverişleri ertelemek ve bütçenizi gözden geçirmek iyi gelebilir bugün.
İkizler: İletişim gezegeni size destek veriyor, uzun süredir konuşmadığınız bir dostla yeniden bağ kurmak için uygun bir zaman olabilir.
Yengeç: Ailevi meselelerde duygusal bir gün geçirebilirsiniz, evde kalıp kendinize zaman ayırmak ruhunuza iyi gelecek gibi görünüyor.`

describe('astroloji kaynağı', () => {
  it('astrostyle gibi site / kategori / içerik astroloji sayılır', () => {
    expect(isAstrologyInput({ sourceUrl: 'https://astrostyle.com/horoscopes/daily/' })).toBe(true)
    expect(isAstrologyInput({ categoryId: 'astroloji' })).toBe(true)
    expect(isAstrologyInput({ title: 'Koç burcu haftalık yorumu' })).toBe(true)
    expect(isAstrologyInput({ title: 'Borsa boğa piyasasına döndü', sourceUrl: 'https://ekonomi.example.com/x' })).toBe(false)
  })
  it('yalnız burç adı + tarih listesi: yorum yok, yazılmaz', () => {
    expect(astrologyReadingStats(LIST_ONLY).signsMentioned).toBe(12)
    expect(astrologySourceIsEmptyList(LIST_ONLY)).toBe(true)
  })
  it('yorumlu kaynak yazılır', () => {
    expect(astrologyReadingStats(WITH_READINGS).signsWithReading).toBe(4)
    expect(astrologySourceIsEmptyList(WITH_READINGS)).toBe(false)
  })
  it('sayfayı anlatan çıktı yakalanır, burç yorumu yakalanmaz', () => {
    expect(astrologyOutputDescribesPage('Sayfanın üst bölümünde bağlantılar bulunuyor. Ziyaretçiden abone olması isteniyor. İllüstrasyonlar Bodil Jane\'e ait.')).toBe(true)
    expect(astrologyOutputDescribesPage(WITH_READINGS)).toBe(false)
  })
  it('14 Aralık örneği: AI editörün yazdığı sayfa haberi yakalanır', () => {
    const out = "Astrostyle.com'un günlük burç sayfası, 14 Aralık 2026 Pazartesi için 12 burcun tarih aralıklarını tek tek sıralıyor. Ancak sayfada bu burçlara ait günlük yorum metinleri görünmüyor. Günlük burç sayfasının üst bölümünde haftalık, aylık ve aşk burçlarına giden bağlantılar bulunuyor. Sayfanın altına doğru e-posta aboneliği çağrısı yer alıyor. Sayfada ayrıca illüstrasyonların Bodil Jane'e ait olduğu belirtiliyor. Selin Aras: Dizin var, yorum yok"
    expect(astrologyOutputDescribesPage(out)).toBe(true)
  })
})
