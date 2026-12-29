import { describe, expect, it } from 'vitest'
import { neutralNewsLine } from '@/lib/ai/editorial/headlineStyle'
import { completeOpening } from '@/lib/reels/openingFix'
import { flowFlaws, flowKind, isFire } from '@/lib/reels/storyFlow'
import { sentencesOf } from '@/lib/reels/director'
import { neutralizeSocialText } from '@/lib/social/sensitiveNews'
import { actorMissing, hollowEvent, listedNotTold, naturalOrder, readsList, safeOnce, shortForces } from './wordOrder'

/** Canlı Şemdinli haberi (29 Ara 2026) ve kullanıcının düzelttiği metin */
const SOURCE = "Hakkari'nin Şemdinli ilçesine bağlı Güzelkonak köyünde akşam saatlerinde Hamza Demir'e ait eve yıldırım düştü. Yıldırımın etkisiyle evlerin camları kırıldı ve iki katlı binadaki iki ev ile tek katlı bir evde yangın çıktı. Can kaybı yaşanmadı."
const OURS = "Hakkari'nin Şemdinli ilçesine bağlı Güzelkonak köyünde yıldırım üç eve düştü, evlerde yangın çıktı ve can kaybı yaşanmadı. Olay, akşam saatlerinde köyde meydana geldi. Yıldırım, Hamza Demir'e ait eve düştü. Etkisiyle evlerin camları kırıldı, iki katlı binadaki iki ev ile tek katlı bir evde yangın çıktı. Evlerde bulunan 15 kişi büyük korku ve paniğe kapılsa da can kaybı yaşanmadı. Köy sakinleri ailelerin yardımına koşarak yangına müdahale etti. Üç evde maddi hasar meydana geldi."
const RIGHT = "Hakkari'nin Şemdinli ilçesine bağlı Güzelkonak köyünde yıldırım isabet eden 3 evde yangın çıktı. Olay, akşam saatlerinde Hamza Demir'e ait eve yıldırım düşmesiyle meydana geldi. Şiddetli sarsıntıyla evlerin camları kırılırken; iki katlı binadaki iki ev ile yanındaki tek katlı evde yangın başladı. Evlerde bulunan 15 kişi büyük panik yaşasa da can kaybı yaşanmadı. Köy sakinlerinin müdahale ettiği yangın sonucu 3 evde maddi hasar meydana geldi."
const news = { title: "Şemdinli'de yıldırım 3 eve düştü: 15 kişi vefattan döndü", summary: "Şemdinli'nin Güzelkonak köyünde yıldırım düşmesi sonucu üç evde yangın çıktı.", body: SOURCE, categoryId: 'yerel-asayis', place: 'Hakkari' }

describe('söz dizimi: yer önce, olay yükleme bitişik', () => {
  it('canlı Şemdinli metni düzelir, can kaybı bilgisi bir kez söylenir', () => {
    const out = completeOpening(sentencesOf(OURS), SOURCE, news.title)
    expect(out[0]).toBe("Hakkari'nin Şemdinli ilçesine bağlı Güzelkonak köyünde üç eve yıldırım düştü, evlerde yangın çıktı.")
    expect(out[2]).toBe("Hamza Demir'e ait eve yıldırım düştü.")
    expect(out.join(' ').match(/can kaybı/g)).toHaveLength(1)
  })
  it('kullanıcının metnine dokunulmaz', () => expect(completeOpening(sentencesOf(RIGHT), SOURCE, news.title).join(' ')).toBe(RIGHT))
  it.each([
    ["Şemdinli'de yıldırım 3 eve düştü", "Şemdinli'de 3 eve yıldırım düştü"],
    ["Konya'da yangın bir fabrikada çıktı", "Konya'da bir fabrikada yangın çıktı"],
    ["Van'da gece kar yüksek kesimlere yağdı", "Van'da gece yüksek kesimlere kar yağdı"],
  ])('%s', (bad, good) => expect(naturalOrder(bad, bad, true)).toBe(good))
  it.each([
    'Yıldırım, maçta yere düştü.',
    'Bursa Yıldırım ilçesinde bir ağaç eve düştü.',
    'Yangın, sanayi sitesindeki depoda çıktı.',
    "Antalya'da büyük yangın bir otelde çıktı.",
    '3 eve yıldırım düştü.',
    'Yıldırım düştü.',
    'Yıldırım sonucu yangın çıktı, vatandaşlar eve düştü.',
  ])('dokunulmaz: %s', (s) => expect(naturalOrder(s, `${s} Ömer Yıldırım sahada düştü.`, true)).toBe(s))
  it('soyadı Yıldırım, kaynakta hava olayı yoksa taşınmaz', () => expect(naturalOrder('Yıldırım sahada yere düştü.', 'Ömer Yıldırım maçta düştü.')).toBe('Yıldırım sahada yere düştü.'))
  it('boş «Olay …» cümlesi ayrılır', () => {
    expect(hollowEvent('Olay, akşam saatlerinde köyde meydana geldi.')).toBe(true)
    expect(hollowEvent("Olay, Artuklu ilçesinde meydana geldi.")).toBe(false)
  })
  it('sonradan söylenmiyorsa girişteki can kaybı bilgisi kalır', () => {
    const ss = ['Bir evde yangın çıktı ve can kaybı yaşanmadı.', 'Ev kullanılamaz hale geldi.']
    expect(safeOnce(ss)).toEqual(ss)
  })
})

describe('olay türü ve denetim', () => {
  it.each(["Şemdinli'de yıldırım 3 eve düştü", 'Çatı çöktü, 2 işçi göçük altında kaldı', 'Sobadan sızan gazdan 4 kişi zehirlendi'])('olay haberi sayılır: %s', (title) =>
    expect(flowKind({ title, summary: title, body: '', categoryId: 'yerel-asayis' })).toBe('incident'))
  it('bizim metin düzeltmeye gider, kullanıcının metni kusursuz', () => {
    expect(flowFlaws(OURS, news).some((f) => f.startsWith('flow_hollow'))).toBe(true)
    expect(flowFlaws(RIGHT, news)).toEqual([])
  })
})

describe('«ölümden döndü» deyimi', () => {
  it.each([
    ['15 kişi ölümden döndü', '15 kişi sağ kurtuldu'],
    ['Ölümden dönen sürücü', 'Sağ kurtulan sürücü'],
    ['ölüm tehlikesi atlattı', 'hayati tehlike atlattı'],
    ['ölümle burun buruna geldi', 'büyük tehlike atlattı'],
    ['ölümden son anda kurtuldu', 'sağ kurtuldu'],
  ])('%s', (a, b) => expect(neutralizeSocialText(a)).toBe(b))
  it('manşet', () => expect(neutralNewsLine("Şemdinli'de yıldırım 3 eve düştü: 15 kişi ölümden döndü")).toBe("Şemdinli'de 3 eve yıldırım düştü: 15 kişi sağ kurtuldu"))
})

/** Canlı Sancaktepe haberi (29 Ara 2026): bizim metnimiz haberin cümlelerini sıralamış, yakalanma anını atlamış */
const LISTED = "İstanbul'un Sancaktepe ilçesinde, polisin dur ihtarına uymayan plakasız motosikletli sürücü dron takibiyle yakalandı. Olay, 21 Aralık'ta Abdurrahmangazi Mahallesi'nde meydana geldi. İstanbul Emniyet Müdürlüğü Sancaktepe İlçe Emniyet Müdürlüğü ekipleri, plakasız motosikletin sürücüsüne dur ihtarında bulundu. Sancaktepe'den Sultanbeyli'ye kadar süren takipte motosikletini Hasanpaşa Mahallesi'ndeki evine sakladığı belirlendi. Kaçış sırasında art arda şerit değiştirdiği, ters yönde ilerlediği ve kırmızı ışık ihlali yaptığı tespit edildi. Sürücüye 8 ayrı ihlalden toplam 477 bin lira idari para cezası uygulandı. Aday sürücü belgesi kalıcı olarak iptal edildi, motosiklet yediemin otoparkına çekildi. Bu kişi hakkında Trafik Güvenliğini Tehlikeye Sokma suçundan adli işlem başlatıldı."
const TOLD = "İstanbul'un Sancaktepe ilçesinde polisin dur ihtarına uymayarak plakasız motosikletiyle kaçan sürücü, dron takibiyle yakalandı. Olay, Abdurrahmangazi Mahallesi'nde meydana geldi. Ekiplerin ihtarına uymayıp kaçan şüpheli, havadan dron ile Sancaktepe'den Sultanbeyli'ye kadar takip edildi. Motosikletini Hasanpaşa Mahallesi'ndeki evine saklayan sürücü, izini kaybettirmek için kıyafetlerini değiştirmeye çalışırken polis ekiplerince yakalandı. Kaçış sırasında ters yöne girdiği, kırmızı ışık ihlali yaptığı ve yayaların arasına daldığı belirlenen sürücüye 8 ayrı ihlalden toplam 477 bin lira ceza kesildi. Aday sürücü belgesi kalıcı olarak iptal edilen ve motosikleti trafikten men edilen şüpheli hakkında adli işlem başlatıldı."
/** Canlı Siverek haberi (29 Ara 2026) */
const ROSTER = "Şanlıurfa'nın Siverek ilçesinde, komşu aileler arasındaki taşlı ve sopalı kavgaya müdahale eden polis memuru dahil 5 kişi yaralandı. Olay, Haliliye Mahallesi'nde meydana geldi. Daha önce aralarında husumet bulunan aileler arasındaki tartışma, kısa sürede kavgaya dönüştü. Yaralılar arasında polis memuru İbrahim Halil Akşin, 47 yaşındaki Gazal Kuran, 24 yaşındaki Ümit Kuran, 34 yaşındaki Mehmet Turan ve 30 yaşındaki Ayten Turan bulunuyor. Tümü ambulanslarla Siverek Devlet Hastanesi'ne kaldırıldı. Polis, kavgaya karıştığı belirlenen 2 kişiyi gözaltına aldı."
const ROSTER_TOLD = "Şanlıurfa'nın Siverek ilçesinde komşu aileler arasında çıkan taşlı sopalı kavgada, olaya müdahale eden 1 polis memuru dahil 5 kişi yaralandı. Olay, Haliliye Mahallesi'nde meydana geldi. Aralarında daha önceden husumet bulunan iki komşu aile arasındaki tartışma kısa sürede taşlı ve sopalı kavgaya dönüştü. Çıkan arbedede polis memuru İbrahim Halil Akşin ile Gazal Kuran (47), Ümit Kuran (24), Mehmet Turan (34) ve Ayten Turan (30) yaralandı. Ambulanslarla Siverek Devlet Hastanesi'ne kaldırılan yaralılar tedavi altına alınırken, polis kavgaya karışan 2 kişiyi gözaltına aldı."
const fight = { title: "Siverek'teki taşlı sopalı kavgada müdahale eden polis dahil 5 kişi yaralandı", summary: "Siverek'te komşu aileler arasındaki kavgada 5 kişi yaralandı.", body: '', categoryId: 'yerel-asayis', place: 'Şanlıurfa' }
const chase = { title: "Sancaktepe'de dur ihtarına uymayan motosikletli dron takibiyle yakalandı", summary: "Sancaktepe'de polisin dur ihtarına uymayan plakasız motosikletli sürücü dron takibiyle yakalandı.", body: '', categoryId: 'yerel-asayis', place: 'İstanbul' }

describe('sıralanmış cümleler ve öznesiz eylem', () => {
  it('bizim metin düzeltmeye gider', () => {
    expect(listedNotTold(sentencesOf(LISTED))).toBe(true)
    expect(sentencesOf(LISTED).filter(actorMissing)).toHaveLength(2)
    expect(flowFlaws(LISTED, chase)).toContain('flow_listed')
    expect(isFire(chase)).toBe('chase')
  })
  it('kullanıcının metni kusursuz', () => expect(flowFlaws(TOLD, chase)).toEqual([]))
  it('yaralı listesi okunuyorsa düzeltmeye gider', () => {
    expect(sentencesOf(ROSTER).filter(readsList)).toHaveLength(1)
    expect(flowFlaws(ROSTER, fight).some((f) => f.startsWith('flow_roster'))).toBe(true)
    expect(flowFlaws(ROSTER_TOLD, fight)).toEqual([])
  })
  it('uzun kurum adı kısalır, uzman birim kalır', () => {
    expect(shortForces(sentencesOf(LISTED)[2]!)).toBe('Polis ekipleri, plakasız motosikletin sürücüsüne dur ihtarında bulundu.')
    expect(shortForces("Kazada Bodrum İlçe Jandarma Komutanlığı ekipleri çalıştı.")).toBe('Kazada jandarma ekipleri çalıştı.')
    const unit = 'Van Emniyet Müdürlüğü Narkotik Suçlarla Mücadele Şube Müdürlüğü ekipleri baskın yaptı.'
    expect(shortForces(unit)).toBe(unit)
  })
  it('öznesi söylenen eylem kusur sayılmaz', () => expect(actorMissing('Sürücünün motosikletini evine sakladığı belirlendi.')).toBe(false))
})

/** Canlı Başkale haberi (29 Ara 2026) */
const NOTICE = "Van'ın Başkale ilçesinde yoğun kar yağışı nedeniyle 29 Aralık Salı günü taşımalı eğitim kapsamındaki öğrenciler için eğitime 1 gün ara verildi. Başkale Kaymakamlığı'nın duyurusuna göre karar, olumsuz hava koşulları ve ulaşımda yaşanabilecek aksaklıklar nedeniyle alındı. Karar yalnızca taşımalı eğitim kapsamındaki öğrencileri kapsıyor. Muradiye ve Erciş'te de bu ayın son günlerinde eğitime ara verildi."
const NOTICE_TOLD = "Van'ın Başkale ilçesinde yoğun kar yağışı nedeniyle taşımalı eğitime 29 Aralık Salı günü 1 gün ara verildi. Başkale Kaymakamlığından yapılan açıklamaya göre, olumsuz hava koşulları ve ulaşımda yaşanabilecek aksaklıklar göz önüne alınarak ilçedeki taşımalı eğitim kapsamındaki okullarda eğitime ara verilmesi kararlaştırıldı. Kararın yalnızca taşımalı eğitim gören öğrencileri kapsadığı belirtilirken, il genelindeki olumsuz hava şartları nedeniyle Muradiye ve Erciş ilçelerinde de eğitime ara verildiği hatırlatıldı."
const snow = { title: "Başkale'de taşımalı eğitime kar engeli: 1 gün ara verildi", summary: "Van'ın Başkale ilçesinde yoğun kar yağışı nedeniyle taşımalı eğitime 1 gün ara verildi.", body: '', categoryId: 'egitim', place: 'Van' }

describe('karar ve duyuru haberi', () => {
  it('yinelenen öbek ve belirsiz zaman düzeltmeye gider', () => {
    expect(flowKind(snow)).toBe('general')
    const flaws = flowFlaws(NOTICE, snow)
    expect(flaws.some((f) => f.startsWith('flow_echo'))).toBe(true)
    expect(flaws).toContain('flow_when:bu ayın son günlerinde')
  })
  it('kullanıcının metni kusursuz', () => expect(flowFlaws(NOTICE_TOLD, snow)).toEqual([]))
  it('kavga haberine kavga örneği verilir', () => expect(isFire(fight)).toBe('fight'))
})
