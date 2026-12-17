import { describe, expect, it } from 'vitest'
import { CATEGORY_DESIGNS, designFor } from './categoryDesigns'
import { KALIP_DEFS } from './kalipCatalog'
import { kalipFacts } from './kalipFacts'
import { REEL_TEMPLATES, isReelTemplateId, resolveTemplateId, templateEffect } from './reelTemplates'
import { parseScore } from './scoreParse'

/** 17 Ara 2026'da kaldırılan / sadeleşen eski şablon kimlikleri (kayıtlarda, kuyrukta ve bağlantılarda durabilir) */
const ESKI = 'sosyal_haber montaj_cizgili montaj_konusan montaj_halka montaj_gonderi montaj_hizli montaj_bolunmus montaj_kaynak standart konum altyazili altyazili_orijinal akis vurgu gazete kutulu ajans cerceve bant skor magazin manset teknoloji kesif kartpostal rota sektor_panosu doluluk yatirim kalkis_panosu binis_karti turistik_tabela polaroid gezi_rehberi retro_afis dosya olay_yeri olay_akisi olay_haritasi operasyon mahkeme uyari kure canli_baglanti zirve neler_biliyoruz turkiye_etkisi kriz_masasi paparazzi dizi_tv sanatci konser sinema tiyatro mac_sonucu futbol_analiz spor_flas akis_muzikli vurgu_muzikli gazete_muzikli klasik sahadan orijinal daktilo sondakika spor analiz temiz temiz_orijinal orijinal_filigran'.split(' ')

describe('KATEGORİ TASARIMLARI (17 Ara 2026)', () => {
  it('45 şablon: her kategoriye bir tasarım, aynı görünümden iki tane yok', () => {
    expect(REEL_TEMPLATES).toHaveLength(45)
    expect(CATEGORY_DESIGNS).toHaveLength(30)
    const used = REEL_TEMPLATES.flatMap((t) => (t.design ? [t.design] : []))
    expect(new Set(used).size).toBe(30)
    for (const d of CATEGORY_DESIGNS) expect(isReelTemplateId(`d_${d.id}`)).toBe(true)
    expect(new Set(REEL_TEMPLATES.map((t) => t.label)).size).toBe(45)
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
    expect(designFor({ categoryId: 'spor', headline: 'Süper Lig’de 16. haftanın programı' })).toBe('futbol')
    expect(designFor({ categoryId: 'spor', headline: 'Teknik direktör kadroyu açıkladı', summary: 'Futbol takımı sahaya çıkıyor.' })).toBe('futbol')
    expect(designFor({ categoryId: 'spor', headline: 'Basketbolda milli takım 3-1 öne geçti' })).toBe('spor')
    expect(designFor({ categoryId: 'ekonomi', headline: 'Futbol kulüplerinin borcu açıklandı' })).toBe('ekonomi')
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
