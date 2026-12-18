import { describe, expect, it } from 'vitest'
import { designFor, plainDesign, CATEGORY_DESIGNS } from './categoryDesigns'
import { createCategoryDesign } from './categoryDesignDraw'
import { hardRule } from './aiDirectorRules'
import { kalipFacts } from './kalipFacts'
import { newsSourceLines } from './newsBodyPlain'
import { defaultTemplateFor } from './reelTemplates'
import { parseScore } from './scoreParse'
import { fixturesIn, markOf, proseGoals, resultsProse, obituaryOf, resultsIn, seriesName, signsIn, standingsIn, statementOf, topicContent, type TopicId } from './topicFacts'

const of = (id: TopicId, headline: string, source = '', summary = '') =>
  topicContent(id, { headline, summary, category: 'Futbol', source, dateLabel: '18 Aralık 2026', facts: kalipFacts({ headline, body: source || summary, place: null }) })

describe('KONU TASARIMLARI: bilgi yalnız haberden (18 Ara 2026)', () => {
  it('vefat: adı bilinen kişinin olaysız vefatı; kaza, şiddet, çocuk, salgın değil', () => {
    expect(obituaryOf('Köy Enstitülü eğitimci yazar Hasan Kıyafet 88 yaşında hayatını kaybetti')?.name).toBe('Hasan Kıyafet')
    expect(obituaryOf('Usta sanatçı Nermin Aydoğan hayata veda etti', 'Ses sanatçısı Nermin Aydoğan 40 yıl sahnedeydi.')).toEqual({ name: 'Nermin Aydoğan', artist: 'Ses sanatçısı' })
    expect(obituaryOf("Ünlü oyuncu Elif Kara'nın babası Ahmet Kara hayatını kaybetti")).toEqual({ name: 'Ahmet Kara', artist: null })
    for (const h of ['Kazada Ali Veli hayatını kaybetti', '3 kişi hayatını kaybetti', '12 yaşında Ali Veli hayatını kaybetti', 'İşçi Ali Veli iskeleden düşerek hayatını kaybetti', 'Ebola salgınında Ali Veli hayatını kaybetti']) expect(obituaryOf(h), h).toBeNull()
    // «kazandı» ve «Yüksel» olay sözcüğü sayılmaz
    expect(obituaryOf('Yüksel Aydın Demir hayatını kaybetti', 'Ödül kazanan ressam tedavi görüyordu.')?.name).toBe('Yüksel Aydın Demir')
  })
  it('vefat yılları yalnız metinde ya da yaşla doğrulanırsa', () => {
    const h = 'Emekli öğretmen Hasan Yılmazer hayatını kaybetti'
    expect(of('vefat', h, 'Hasan Yılmazer (1941 – 2026) tedavi görüyordu.')?.years).toBe('1941 – 2026')
    expect(of('vefat', h, '1 Kasım 1941 doğumlu Yılmazer 85 yaşındaydı. 85 yaşında vefat etti.')?.years).toBe('1941 – 2026')
    expect(of('vefat', h, 'Yılmazer 1950 doğumluydu. 85 yaşında vefat etti.')?.years).toBe('85 yaşında')
    expect(of('vefat', h)?.years).toBeUndefined()
  })
  it('söz: kişi ve görev metinden, söz değiştirilmez', () => {
    expect(statementOf('Riera: Ben sihirbaz değilim, ama hazırız', 'Kızılyıldız Teknik Direktörü Albert Riera konuştu.')).toEqual({ quote: 'Ben sihirbaz değilim, ama hazırız', name: 'Albert Riera', role: 'Kızılyıldız Teknik Direktörü', kind: 'coach' })
    expect(statementOf('Son dakika: Maç ertelendi, yeni tarih açıklandı', 'Karar duyuruldu.')).toBeNull()
    expect(of('teknik_direktor', 'Teknik direktör kadroyu açıkladı')).toBeNull()
    expect(markOf('Maçı çeviren 60. dakikadaki oyuncu değişikliği oldu')).toBe('oyuncu değişikliği')
  })
  it('fikstür, skorlar, puan durumu: yalnız tam satırlar', () => {
    expect(fixturesIn('Cuma\n20.00 Ege FK - Başkent SK\nCumartesi günü\nAnadolu SK - Liman SK: 17.00')).toEqual([{ a: 'Ege FK', b: 'Başkent SK', time: '20.00', day: 'Cuma' }, { a: 'Anadolu SK', b: 'Liman SK', time: '17.00', day: 'Cumartesi' }])
    expect(resultsIn('Ege FK 2-0 Başkent SK, Anadolu SK - Liman SK 1-1. Maçta 5-6 kişi sahaya indi.')).toHaveLength(2)
    expect(standingsIn('Takım O AV P\n1. A Spor 15 +21 37\n2. B Spor 15 +17 34\n3. C Spor 15 +12 31\n4. D Spor 15 -8 28')).toMatchObject({ heads: ['O', 'AV', 'P'], rows: [{ a: 'A Spor', cells: ['15', '+21', '37'] }, {}, {}, {}] })
    // puan artıyorsa ya da sıra 1'den başlamıyorsa tablo değildir
    expect(standingsIn('1. A Spor 10\n2. B Spor 20\n3. C Spor 30\n4. D Spor 40')).toBeNull()
    expect(standingsIn('3. A Spor 40\n4. B Spor 30\n5. C Spor 20\n6. D Spor 10')).toBeNull()
    expect(of('haftanin_maclari', 'Haftanın maçları', '20.00 Ege FK - Başkent SK')?.rows).toEqual([])
  })
  it('HTML tablo satırları satır kalır', () => {
    expect(newsSourceLines('<table><tr><th>Takım</th><th>P</th></tr><tr><td>1</td><td>A Spor</td><td>37</td></tr></table>')).toBe('Takım P\n1 A Spor 37')
  })
  it('skor: kaybeden özne olduğunda kazanan yer değiştirmez', () => {
    expect(parseScore("Gaziantep FK, Beşiktaş'a 3-1 yenildi")).toEqual({ home: 'Gaziantep FK', away: 'Beşiktaş', a: 1, b: 3 })
    expect(parseScore("Trabzonspor, Çorum FK'yi 3-0 mağlup etti")).toMatchObject({ a: 3, b: 0 })
    expect(parseScore("Trabzonspor Kızılyıldız'a 2-1 yenildi, Reis tribüne gönderildi")).toEqual({ home: 'Trabzonspor', away: 'Kızılyıldız', a: 1, b: 2 })
    expect(parseScore("Fenerbahçe Kasımpaşa'yı 3-0 yendi")).toEqual({ home: 'Fenerbahçe', away: 'Kasımpaşa', a: 3, b: 0 })
    // iki kelimeli ad virgülsüz ise sınır belirsiz: ad yazılmaz
    expect(parseScore("Gaziantep FK Beşiktaş'a 3-1 yenildi")).toMatchObject({ home: null, away: null })
    expect(parseScore("Dün akşam Kızılyıldız'a 2-1 yenildi")).toMatchObject({ home: null })
    expect(of('mac_sonucu', "Kupada 5-6 hafta ara")).toBeNull()
  })
  it('cümle içindeki toplu sonuçlar (Konferans Ligi haberi, 18 Ara 2026)', () => {
    const t = "Gecenin en farklı skorları Monaco ile Riga'dan geldi. Monaco, Lincoln Red Imps'i 6-0 yenerken Riga, Borac Banja Luka deplasmanında aynı skorla kazandı. Nordsjælland KuPS Kuopio'yu 5-1 geçti, Atalanta Mjällby'yi dört golle yendi, Braga ise Egnatia'yı 4-2 mağlup etti.\n\nAjax, taraftarı önünde Getafe'ye 2-1 kaybetti. Panathinaikos ile Brighton 1-1 berabere kaldı. Midtjylland–Hajduk Split ve Inter Escaldes–Aarhus maçları golsüz tamamlandı."
    expect(resultsProse(t)).toEqual([
      { a: 'Monaco', b: 'Lincoln Red Imps', sa: 6, sb: 0 },
      { a: 'Riga', b: 'Borac Banja Luka', sa: 6, sb: 0 },
      { a: 'Braga', b: 'Egnatia', sa: 4, sb: 2 },
      { a: 'Ajax', b: 'Getafe', sa: 1, sb: 2 },
      { a: 'Panathinaikos', b: 'Brighton', sa: 1, sb: 1 },
      { a: 'Midtjylland', b: 'Hajduk Split', sa: 0, sb: 0 },
      { a: 'Inter Escaldes', b: 'Aarhus', sa: 0, sb: 0 },
    ])
    expect(of('toplu_sonuclar', "Trabzonspor Konferans Ligi'nde yedinci sırada tur atladı", t)?.rows).toHaveLength(7)
  })
  it('seçilen liste tasarımı liste bulunamasa da kendi görünümüyle çizilir', () => {
    for (const id of ['toplu_sonuclar', 'haftanin_maclari', 'puan_durumu'] as const) {
      const c = of(id, 'Ligde haftanın özeti', 'Takımlar sahaya çıktı.')
      expect(c, id).toMatchObject({ rows: [], story: 'Ligde haftanın özeti' })
    }
  })
  it('cümle içindeki goller: yalnız skorla birebir tutarsa', () => {
    const t = "Trabzonspor, UEFA Konferans Ligi'nde Kızılyıldız'a 2-1 yenildi. Maçın 43. dakikasında Folcarelli, Trabzonspor'u öne geçirdi. Kızılyıldız 64. dakikada Bamba Dieng ile skoru eşitledi. Tomás Händel'in 85. dakikadaki golü maçın sonucunu belirledi. Maçın 90+1. dakikasında hakem Luís Godinho, teknik direktör Thomas Reis'e kırmızı kart gösterdi."
    expect(proseGoals(t, 'Trabzonspor', 'Kızılyıldız', 1, 2)).toEqual([['Folcarelli 43’'], ['Bamba Dieng 64’', 'Tomás Händel 85’']])
    // gol eksik anlatılmışsa hiç yazılmaz
    expect(proseGoals(t, 'Trabzonspor', 'Kızılyıldız', 2, 2)).toBeUndefined()
    // «X ağlarına» rakibin golüdür
    expect(proseGoals('Maçın 20. dakikasında Mert Yıldız, Fenerbahçe ağlarına topu gönderdi ve gol oldu.', 'Fenerbahçe', 'Kasımpaşa', 0, 1)).toEqual([[], ['Mert Yıldız 20’']])
    expect(proseGoals('Maçın 20. dakikasında Ali Kaya kendi kalesine gol attı.', 'Fenerbahçe', 'Kasımpaşa', 0, 1)).toBeUndefined()
    // takımı belli olmayan goller iki tarafa da eksikse dağıtılmaz
    expect(proseGoals('Ali Kaya 10. dakikada golü attı. Veli Can 30. dakikada gol attı.', 'A Spor', 'B Spor', 1, 1)).toBeUndefined()
    const c = of('mac_sonucu', "Trabzonspor Kızılyıldız'a 2-1 yenildi", t)
    expect(c?.goals).toEqual([['Folcarelli 43’'], ['Bamba Dieng 64’', 'Tomás Händel 85’']])
  })
  it('transfer: kulüpler yalnız tamamlanmış transferde', () => {
    expect(of('transfer', "Galatasaray, Zenit'ten Kerem Arslan'ı transfer etti", '24 yaşındaki futbolcu 4 yıllık sözleşme imzaladı.')).toMatchObject({ from: 'Zenit', to: 'Galatasaray', facts: [['4 yıl', 'sözleşme'], ['24', 'yaşında']] })
    const rumor = of('transfer', "Galatasaray, Zenit'ten Kerem Arslan'ı transfer listesine aldı", '4 yıllık sözleşme konuşuluyor.')!
    expect([rumor.from, rumor.to, rumor.facts]).toEqual([undefined, undefined, undefined])
  })
  it('dizi adı ve burç', () => {
    expect(seriesName('Eşref Tek dizisi bugün başlıyor', '')).toBe('Eşref Tek')
    expect(seriesName('Ünlü oyuncu diziden ayrıldı', 'Yeni dizisi için hazırlanıyor.')).toBeNull()
    expect(signsIn('Koç ve Balık burçları')).toEqual(['Koç', 'Balık'])
    expect(of('burc', 'Koç, Boğa ve Akrep burçlarını neler bekliyor?')?.sign).toBeUndefined()
  })
  it('haber → konu tasarımı', () => {
    const f = (categoryId: string, headline: string, summary = '', sensitive = false) => designFor({ categoryId, headline, summary, sensitive })
    expect(f('gundem', 'Emekli öğretmen Hasan Yılmazer hayatını kaybetti', '', true)).toBe('vefat')
    expect(f('magazin', 'Usta oyuncu Nermin Aydoğan hayata veda etti', '', true)).toBe('sanatci_vefat')
    expect(f('futbol', 'Süper Lig puan durumu')).toBe('puan_durumu')
    expect(f('futbol', 'Galatasaray 3-1 Trabzonspor')).toBe('mac_sonucu')
    expect(f('futbol', 'Galatasaray yeni transferini açıkladı')).toBe('transfer')
    expect(f('spor', 'Basketbolda transfer')).toBe('spor')
    expect(f('dizi', 'Eşref Tek dizisi bugün başlıyor')).toBe('dizi')
    expect(f('astroloji', 'Akrep burcu bugün')).toBe('burc')
    expect(f('teknoloji', 'Gökbilimciler yeni bir gezegen keşfetti')).toBe('bilim')
    expect(f('kultur', 'Bağbozumu şenliği başlıyor')).toBe('festival')
    expect(f('kultur', 'Festival iptal edildi')).toBe('kultur')
    expect(f('futbol', 'Galatasaray 3-1 Trabzonspor', '', true)).toBe('gundem')
  })
  it('vefatta varsayılan: anma tasarımı, müziksiz, yalnız fotoğraf; fotoğraf yoksa kart', () => {
    const n = { videos: 1, photos: 1, sensitive: true, categoryId: 'gundem', headline: 'Emekli öğretmen Hasan Yılmazer hayatını kaybetti' }
    expect(defaultTemplateFor(n)).toEqual({ template: 'd_vefat', music: 'off', neutralMedia: true })
    expect(defaultTemplateFor({ ...n, photos: 0 }).template).toBe('kart')
    expect(hardRule({ ...n, summary: '', category: 'Gündem', place: null, breaking: false })).toMatchObject({ template: 'd_vefat', music: 'off', source: 'kural' })
  })
  it('gereken bilgi yoksa her tasarım yine çizilir (daha sade tasarıma düşer)', () => {
    for (const d of CATEGORY_DESIGNS) {
      const r = createCategoryDesign(d.id, { headline: 'Haber', category: 'Gündem', facts: kalipFacts({ headline: 'Haber', body: '', place: null }) })
      expect(r.captionY, d.id).toBeLessThanOrEqual(1800)
    }
    expect(plainDesign('yorumcu')).toBe('futbol')
    expect(plainDesign('ekonomi')).toBe('ekonomi')
  })
})
