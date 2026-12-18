import { describe, expect, it } from 'vitest'
import { CATEGORY_DESIGNS, designFor } from './categoryDesigns'
import { KALIP_DEFS } from './kalipCatalog'
import { kalipFacts } from './kalipFacts'
import { REEL_TEMPLATES, defaultTemplateFor, isReelTemplateId, resolveTemplateId, templateEffect } from './reelTemplates'
import { parseScore } from './scoreParse'

/** 17 Ara 2026'da kaldırılan / sadeleşen eski şablon kimlikleri (kayıtlarda, kuyrukta ve bağlantılarda durabilir) */
const ESKI = 'sosyal_haber montaj_cizgili montaj_konusan montaj_halka montaj_gonderi montaj_hizli montaj_bolunmus montaj_kaynak standart konum altyazili altyazili_orijinal akis vurgu gazete kutulu ajans cerceve bant skor magazin manset teknoloji kesif kartpostal rota sektor_panosu doluluk yatirim kalkis_panosu binis_karti turistik_tabela polaroid gezi_rehberi retro_afis dosya olay_yeri olay_akisi olay_haritasi operasyon mahkeme uyari kure canli_baglanti zirve neler_biliyoruz turkiye_etkisi kriz_masasi paparazzi dizi_tv sanatci konser sinema tiyatro mac_sonucu futbol_analiz spor_flas akis_muzikli vurgu_muzikli gazete_muzikli klasik sahadan orijinal daktilo sondakika spor analiz temiz temiz_orijinal orijinal_filigran'.split(' ')

describe('KATEGORİ TASARIMLARI (17 Ara 2026)', () => {
  it('74 şablon: 58 tasarım, aynı görünümden iki tane yok', () => {
    expect(REEL_TEMPLATES).toHaveLength(74)
    expect(CATEGORY_DESIGNS).toHaveLength(58)
    const used = REEL_TEMPLATES.flatMap((t) => (t.design ? [t.design] : []))
    expect(new Set(used).size).toBe(58)
    for (const d of CATEGORY_DESIGNS) expect(isReelTemplateId(`d_${d.id}`)).toBe(true)
    expect(new Set(REEL_TEMPLATES.map((t) => t.label)).size).toBe(74)
    for (const t of REEL_TEMPLATES) expect(templateEffect(t.id)).not.toBe('polis-isigi')
  })
  it('kaldırılan her şablon yerine geçene yönlenir; bilinmeyen kimlik yönlenmez', () => {
    for (const id of [...ESKI, ...KALIP_DEFS.map((d) => d.id)]) expect([id, isReelTemplateId(resolveTemplateId(id))]).toEqual([id, true])
    expect(resolveTemplateId('d_spor')).toBe('d_spor')
    for (const v of ['auto', 'kart', 'yok', '', null, undefined, 3, '__proto__', 'constructor']) expect(resolveTemplateId(v)).toBeNull()
  })
  it('haber → tasarım', () => {
    const f = (categoryId: string, headline = 'Haber', x: object = {}) => designFor({ categoryId, headline, ...x })
    expect(f('spor')).toBe('spor')
    expect(f('futbol')).toBe('futbol')
    expect(f('spor', 'Galatasaray, Konyaspor’u 3-1 yendi', { breaking: true })).toBe('son_dakika')
    expect(f('gundem', "Malatya'da 5,8 büyüklüğünde deprem")).toBe('deprem')
    expect(f('yerel-asayis')).toBe('asayis')
    expect(f('Sağlık')).toBe('saglik')
    expect(f('olmayan-kategori')).toBe('gundem')
    expect(designFor({})).toBe('gundem')
    expect(f('magazin', 'Haber', { sensitive: true })).toBe('gundem')
  })
  it('futbol haberi Spor kategorisindeyse de Futbol tasarımı', () => {
    expect(designFor({ categoryId: 'spor', headline: 'Süper Lig’de 16. haftanın programı' })).toBe('haftanin_maclari')
    expect(designFor({ categoryId: 'spor', headline: 'Teknik direktör kadroyu açıkladı', summary: 'Futbol takımı sahaya çıkıyor.' })).toBe('futbol')
    expect(designFor({ categoryId: 'spor', headline: 'Basketbolda milli takım 3-1 öne geçti' })).toBe('spor')
    expect(designFor({ categoryId: 'ekonomi', headline: 'Futbol kulüplerinin borcu açıklandı' })).toBe('ekonomi')
  })
  it('trafik kazası her kategoride kendi tasarımıyla, müziksiz; benzeyen sözcükler kaza sayılmaz', () => {
    const k = (headline: string, categoryId = 'yerel-asayis') => designFor({ headline, categoryId })
    for (const h of ["Bursa'da zincirleme trafik kazası: 5 yaralı", 'Otomobil ile kamyon çarpıştı', 'TIR devrildi, yol trafiğe kapandı', 'Motosiklet sarampole yuvarlandı', 'Kazada 3 kişi yaralandı']) expect(k(h), h).toBe('kaza')
    expect(k('Virajda kaza: 2 yaralı', 'yerel-haber')).toBe('kaza')
    for (const h of ['Kazakistan heyeti kente geldi', 'Esnaf davayı kazandı', 'İş kazasında işçi yaralandı', 'Çarpıcı rapor açıklandı', 'Otomobilden hırsızlık yapan kişi yakalandı']) expect(k(h), h).toBe('asayis')
    expect(k('Yıldız futbolcu kaza geçirdi', 'spor')).not.toBe('kaza')
    expect(defaultTemplateFor({ videos: 0, photos: 2, categoryId: 'asayis', headline: 'Otomobil ile kamyon çarpıştı' })).toMatchObject({ template: 'd_kaza', music: 'off' })
    expect(defaultTemplateFor({ videos: 0, photos: 2, sensitive: true, categoryId: 'asayis', headline: 'Kazada 1 kişi öldü' }).template).toBe('kart')
  })
  it('yangın, sel ve hayvancılık kendi tasarımıyla (18 Ara 2026); mecaz ve benzeyen sözcükler sayılmaz', () => {
    const d = (headline: string, categoryId = 'yerel-asayis') => designFor({ headline, categoryId })
    for (const h of ["Kadıköy'de 5 katlı binada yangın", 'Ormanda çıkan yangın kontrol altına alındı', 'İş yeri alev alev yandı', 'Ahşap ev küle döndü']) expect(d(h), h).toBe('yangin')
    for (const h of ['Bodrum’da sel: araçlar suya gömüldü', 'Derenin taşması sonucu evleri su bastı, su baskını yaşandı', 'Sağanak sonrası seller yolları kapattı']) expect(d(h, 'yerel-gundem'), h).toBe('sel')
    for (const h of ['Besiciler kurbanlık fiyatlarını açıkladı', 'Ahırda çıkan şap hastalığı nedeniyle karantina', 'Koyun sürüsü yayla yolunda', 'Büyükbaş hayvan desteği arttı']) expect(d(h, 'yerel-tarim'), h).toBe('hayvancilik')
    expect(d('Çiğ süt fiyatı belli oldu', 'gundem')).toBe('hayvancilik')
    expect(d('Hayvancılık destek ödemeleri yattı', 'hayvancilik')).toBe('hayvancilik')
    // mecaz ve benzeyen sözcükler
    expect(d('Fiyat yangını sürüyor', 'ekonomi')).toBe('ekonomi')
    expect(d('Transfer yangını: üç yıldız yolda', 'futbol')).not.toBe('yangin')
    expect(d('Yangın tatbikatı yapıldı', 'yerel-egitim')).not.toBe('yangin')
    expect(d('Yangın mağduru üreticilere 15 bin zeytin fidanı dağıtıldı', 'yerel-tarim')).toBe('tarim')
    expect(d('Esnaf Taşkın Yılmaz ödül aldı', 'yerel-gundem')).not.toBe('sel')
    for (const h of ['Sürücü kursunda yeni dönem', 'Mandalina hasadı başladı', 'Merakla beklenen sonuç açıklandı', 'Ahiret inancı üzerine söyleşi']) expect(d(h, 'tarim'), h).not.toBe('hayvancilik')
    expect(d('Sokak köpekleri için barınak açıldı', 'cevre')).toBe('cevre')
    // yangın müziksiz; hassas yangın haberi kart tasarımıyla
    expect(defaultTemplateFor({ videos: 0, photos: 2, categoryId: 'asayis', headline: 'Fabrikada yangın çıktı' })).toMatchObject({ template: 'd_yangin', music: 'off' })
    expect(defaultTemplateFor({ videos: 0, photos: 2, sensitive: true, categoryId: 'asayis', headline: 'Yangında 2 kişi öldü' }).template).toBe('kart')
  })
  it('yaşam haberi konusuna göre ayrılır', () => {
    const y = (headline: string, categoryId = 'yasam') => designFor({ headline, categoryId })
    expect(y('Erkek berberinde çalışan kadın usta, ön yargıları tıraşla kırıyor')).toBe('yasam_hikaye')
    expect(y('Kışın evde nem dengesini korumanın yolları')).toBe('yasam_ev')
    expect(y('Kışın öne çıkan kıyafet renkleri')).toBe('yasam_moda')
    expect(y('İkiz bebekler ilk yaşlarını kutladı', 'yerel-yasam')).toBe('yasam_aile')
    expect(y('Parkta hafta sonu kalabalığı')).toBe('yasam')
    expect(y('Haber', 'moda')).toBe('yasam_moda')
    expect(y('Haber', 'anne-cocuk')).toBe('yasam_aile')
    expect(y('Haber', 'dekorasyon')).toBe('yasam_ev')
    expect(designFor({ headline: 'İkiz bebekler', categoryId: 'yasam', sensitive: true })).toBe('gundem')
  })
  it('turizm ve gezi haberi konusuna göre ayrılır', () => {
    const t = (headline: string, categoryId = 'turizm') => designFor({ headline, categoryId })
    expect(t('Haber')).toBe('turizm_sektor')
    expect(t('Haber', 'gezi')).toBe('turizm')
    expect(t('Otellerde doluluk yüzde 85’e ulaştı')).toBe('turizm_sektor')
    expect(t('Antalya 17 milyon turisti ağırladı', 'yerel-turizm')).toBe('turizm_sektor')
    expect(t('Mavi bayraklı plaj sayısı arttı')).toBe('turizm_deniz')
    expect(t('İki kente doğrudan uçuş başlıyor')).toBe('turizm_ucus')
    expect(t('Yunan adalarına kapıda vize uygulaması uzatıldı')).toBe('turizm_ucus')
    expect(t('Kapadokya’da balon turlarına yoğun ilgi')).toBe('turizm')
    expect(designFor({ headline: 'Otelde can kaybı', categoryId: 'turizm', sensitive: true })).toBe('gundem')
  })
  it('dolgu renkleri: açık renk ve kahverengi yok', async () => {
    const { DESIGN_FILLS } = await import('./categoryDesignDraw')
    expect(DESIGN_FILLS.length).toBeGreaterThanOrEqual(58)
    for (const [id, c] of DESIGN_FILLS) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number]
      expect(0.3 * r + 0.59 * g + 0.11 * b, `${id} ${c} açık`).toBeLessThan(100)
      expect(r > 50 && g > b * 1.15 && g > r * 0.3, `${id} ${c} kahverengi`).toBe(false)
    }
  })
  it('bilgi haberden doğru okunur: ondalık büyüklük ve skor', () => {
    expect(JSON.stringify(kalipFacts({ headline: 'Ege Denizi’nde 4.8 büyüklüğünde deprem', body: '', place: null }))).toContain('4.8')
    const temp = (headline: string) => kalipFacts({ headline, body: '', place: null }).temp
    expect(temp("Türkiye'nin en soğuk ili Bolu: eksi 18,5 derece ölçüldü")).toBe('-18,5°')
    expect(temp('Sıfırın altında 12 derece görüldü')).toBe('-12°')
    expect(temp('Sıcaklık -4 dereceye düşecek')).toBe('-4°')
    expect(temp('Sıcaklık 8 derece olacak')).toBe('8°')
    expect(temp('Sıcaklıklar 5 derece birden düşecek')).toBeNull()
    expect(parseScore("PSG, FIFA Kıtalararası Kupa'yı 2-0 kazanarak üst üste ikinci kez şampiyon oldu")).toEqual({ home: null, away: null, a: 2, b: 0 })
    expect(parseScore('Galatasaray 3-1 Trabzonspor')).toMatchObject({ home: 'Galatasaray', away: 'Trabzonspor', a: 3, b: 1 })
  })
})

describe('açıklama başlığı tekrar etmez', () => {
  it('yeni bilgi vermeyen cümle atlanır, bilgi ekleyen kalır', async () => {
    const { repeatsHeadline } = await import('./categoryDesignDraw')
    expect(repeatsHeadline("Galatasaray'ın genç kalecisi Jankat Yılmaz'ın sözleşmesi sezon sonunda bitiyor", "Jankat Yılmaz'ın sözleşmesi sezon sonunda bitiyor")).toBe(true)
    expect(repeatsHeadline("Galatasaray'ın genç kalecisi Jankat Yılmaz'ın sözleşmesi sezon sonunda sona erecek", "Jankat Yılmaz'ın sözleşmesi sezon sonunda bitiyor")).toBe(true)
    expect(repeatsHeadline("Meteoroloji verilerine göre bu gece Bolu, sıfırın altında 18,5 dereceyle Türkiye'nin en soğuk ili oldu", "Türkiye'nin en soğuk ili Bolu: eksi 18,5 derece ölçüldü")).toBe(false)
    expect(repeatsHeadline('Dizi ocak ayında başlıyor', 'Ünlü oyuncu yeni projesi için saçlarını kestirdi')).toBe(false)
  })
})
