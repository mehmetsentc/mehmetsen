import { describe, expect, it } from 'vitest'
import { newsProblems } from './newsProblems'
import { aiWriteItemOf } from '@/lib/reels/jobTracker'

describe('newsProblems', () => {
  it('yerel haber + il yok', () => {
    expect(newsProblems({ categoryId: 'yerel-asayis', citySlug: '' })).toContain('il_yok')
  })
  it('ilçe başka ile ait', () => {
    expect(newsProblems({ categoryId: 'yerel-asayis', citySlug: 'ankara', districtSlug: 'alanya' })).toContain('ilce_uyumsuz')
    expect(newsProblems({ categoryId: 'yerel-asayis', citySlug: 'antalya', districtSlug: 'alanya' })).toEqual([])
  })
  it('genel yerel: alt kategori eksik', () => {
    expect(newsProblems({ categoryId: 'yerel-haber', citySlug: 'antalya' })).toEqual(['yerel_kategori_eksik'])
  })
  it('ulusal haber sorunsuz', () => {
    expect(newsProblems({ categoryId: 'siyaset' })).toEqual([])
  })
  it('bilgisi az haberi işaretler, dolu haberi ve gövdesi yüklenmemiş kaydı işaretlemez', () => {
    const title = 'Şehir Hastanesi acilinde tek birimin çalışması yoğunluğa yol açtı'
    const summary = 'Kayseri Şehir Hastanesi acilinde tek birimin çalışması nedeniyle yoğunluk yaşandığı vatandaşlar tarafından dile getirildi.'
    const thin = { categoryId: 'saglik', title, summary, content: '<p>Yetkililerden konuyla ilgili çözüm bekleniyor.</p>' }
    expect(newsProblems(thin)).toEqual(['bilgi_az'])
    expect(newsProblems({ ...thin, content: '' })).toEqual([])
    const full = "Hasta yakını Ali Kaya, dün akşam saat 21.00'de acilde 3 saat beklediğini söyledi. Hastane yönetimi, ikinci birimin tadilat nedeniyle kapalı olduğunu açıkladı ve 5 gün içinde yeniden hizmete gireceğini duyurdu. İl Sağlık Müdürlüğü ek doktor ve hemşire görevlendirildiğini bildirdi. Melikgazi ilçesinden gelen hastalar başka hastanelere yönlendirildi."
    expect(newsProblems({ ...thin, content: full })).toEqual([])
    expect(aiWriteItemOf({ rawArticleId: 'a', outcome: 'published', warning: 'bilgi az (19/100), araştırıp ekleyin' }, title)).toMatchObject({ ok: true, note: 'yayında (inceleme) · bilgi az (19/100), araştırıp ekleyin' })
  })
})
