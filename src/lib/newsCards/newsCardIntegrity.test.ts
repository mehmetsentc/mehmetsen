/**
 * Kart metni bütünlüğü — regresyon testleri (denetim raporu Kanıt B · 02:40; 23 Ara 2026).
 * Kök nedenler: (1) n. karakterde körlemesine kesme, (2) «1.200» içindeki noktada cümle bölme,
 * (3) sıra sayısını numaralı liste sanma, (4) tarih / saati «rakam» sayma, (5) kart görselini istemcinin belirlemesi.
 */
import { describe, expect, it } from 'vitest'
import { applyCardEdits, buildCardContent, extractFacts, extractItems, fitText, sentencesOf, type NewsCardContent } from './newsCardModel'
import { cardTextWarnings } from './newsCardText'

describe('sentencesOf — rakam arası nokta cümleyi bölmez', () => {
  it('«1.200 konut» cümlesi «200 konut» diye başlamaz', () => {
    const s = sentencesOf('Depremde kentte 1.200 konut hasar gördü. Ekipler sabaha kadar bölgede çalıştı.')
    expect(s).toEqual(['Depremde kentte 1.200 konut hasar gördü.', 'Ekipler sabaha kadar bölgede çalıştı.'])
  })
  it('tarih ve ondalık sayı da bölünmez', () => {
    const s = sentencesOf('Karar 15.03.2026 tarihinde yürürlüğe girecek ve oran 3.5 puan artacak. Bakanlık ayrıntıları yarın açıklayacak.')
    expect(s).toHaveLength(2)
    expect(s[0]).toContain('15.03.2026')
    expect(s[0]).toContain('3.5 puan')
  })
  it('sıra sayısı ve kısaltma davranışı korunur', () => {
    expect(sentencesOf('Yargıtay 1. Ceza Dairesi kararı bozdu. Dosya yerel mahkemeye gönderildi.')[0]).toBe('Yargıtay 1. Ceza Dairesi kararı bozdu.')
  })
})

describe('fitText — cümle bütünlüğü', () => {
  const long = 'Uzmanlar kış aylarında günde en az iki litre su içilmesini öneriyor. Düzenli uyku bağışıklığı güçlendiriyor. Açık havada yarım saat yürümek hem kalbi hem ruh halini olumlu etkiliyor ve uzmanlara göre haftada en az beş gün tekrarlanmalı.'
  it('sığan metne dokunmaz', () => {
    expect(fitText('Kısa ve tam bir cümle.', 150)).toBe('Kısa ve tam bir cümle.')
  })
  it('sığan TAM cümleleri verir; «…» eklemez, yarım cümle bırakmaz', () => {
    const out = fitText(long, 150)
    expect(out).toBe('Uzmanlar kış aylarında günde en az iki litre su içilmesini öneriyor. Düzenli uyku bağışıklığı güçlendiriyor.')
    expect(out.length).toBeLessThanOrEqual(150)
    expect(cardTextWarnings({ sub: out })).toEqual([])
  })
  it('tek cümle sığmıyorsa yan cümle sınırında keser, sayının ortasından kesmez ve «…» ile işaretler', () => {
    const one = 'Belediye meclisinde kabul edilen yeni bütçeye göre ulaşım yatırımlarına 1.250.000 lira ayrıldı, bu tutarın büyük bölümü yeni otobüs hatlarının açılması ve durakların yenilenmesi için kullanılacak'
    const out = fitText(one, 120)
    expect(out.endsWith('…')).toBe(true)
    expect(out.length).toBeLessThanOrEqual(120)
    expect(out).toContain('1.250.000 lira ayrıldı')
    expect(out).not.toMatch(/\d[.,]…$/)
    // Kalan tek «yarım» durum editöre bildirilir.
    expect(cardTextWarnings({ sub: out })[0]).toContain('Alt metin kesilmiş')
  })
})

describe('extractItems — madde çıkarma', () => {
  it('numaralı maddede «1.200» maddeyi kesmez', () => {
    const items = extractItems('1) Kentte 1.200 konut hasar gördü. 2) Okullar iki gün tatil edildi. 3) Su kesintisi akşama kadar sürecek.')
    expect(items).toHaveLength(3)
    expect(items[0]!.title + items[0]!.text).toContain('Kentte 1.200 konut hasar gördü')
  })
  it('sıra sayıları numaralı liste sayılmaz (1, 2, 3 diye gitmiyorsa)', () => {
    const items = extractItems('Yargıtay 1. Ceza Dairesi kararı oy çokluğuyla bozdu. Dosya 12. Ağır Ceza Mahkemesine gönderildi. Duruşma 3. kez ertelendi ve yeni tarih henüz belli değil.')
    expect(items.every((x) => x.text.length > 30)).toBe(true)
    expect(items[0]!.text).toBe('Yargıtay 1. Ceza Dairesi kararı oy çokluğuyla bozdu.')
  })
  it('cümle maddeleri: alana tam sığan cümleler seçilir, hiçbiri «…» ile bitmez', () => {
    const body = 'Uzmanlar günde en az iki litre su içilmesini öneriyor. '
      + 'Bağışıklık sistemini güçlendirmek için haftanın en az beş günü yarım saatlik tempolu yürüyüş yapılması, öğünlerde mevsim sebzelerine ağırlık verilmesi ve işlenmiş gıdalardan olabildiğince uzak durulması gerektiği belirtiliyor. '
      + 'Düzenli uyku da hastalıklara karşı korur. Kapalı ortamlar sık sık havalandırılmalı.'
    const items = extractItems(body, 5)
    expect(items.length).toBeGreaterThanOrEqual(3)
    for (const it of items) {
      expect(it.text.endsWith('…')).toBe(false)
      expect(/[.!?]$/.test(it.text)).toBe(true)
    }
    expect(cardTextWarnings({ items })).toEqual([])
  })
  it('«Başlık: açıklama» yalnız ilk ayırıcıdan bölünür; açıklamadaki tire kaybolmaz', () => {
    const items = extractItems('<ul><li>Su: Günde 2 litre – yazın daha fazla içilmeli.</li><li>Uyku: En az 7 saat uyuyun.</li></ul>')
    expect(items[0]).toEqual({ title: 'Su', text: 'Günde 2 litre – yazın daha fazla içilmeli.' })
    expect(items[1]).toEqual({ title: 'Uyku', text: 'En az 7 saat uyuyun.' })
  })
  it('başlıksız uzun madde, başlığa kesilerek kopyalanmaz', () => {
    const items = extractItems('<ul><li>Kış aylarında bağışıklığı güçlü tutmak için düzenli uyku şart.</li><li>Bol su için.</li></ul>')
    expect(items[0]).toEqual({ title: '', text: 'Kış aylarında bağışıklığı güçlü tutmak için düzenli uyku şart.' })
    expect(items[1]).toEqual({ title: 'Bol su için.', text: '' })
  })
})

describe('extractFacts — yanlış sayı bölünmesi', () => {
  it('«1.200 kişi» tek rakamdır; etiket cümlenin tamamıdır', () => {
    const f = extractFacts('Festivale bu yıl 1.200 kişi katıldı. Etkinlik üç gün sürdü.')
    expect(f[0]!.value).toBe('1.200 kişi')
    expect(f[0]!.label).toBe('Festivale bu yıl 1.200 kişi katıldı.')
  })
  it('tarih ve saat rakam sayılmaz', () => {
    const f = extractFacts('Toplantı 15.03.2026 tarihinde saat 14.30 sularında başladı ve bütçe 45 milyon TL olarak açıklandı.')
    expect(f.map((x) => x.value)).toEqual(['45 milyon TL'])
  })
  it('uzun cümlede etiket, rakamı taşıyan yan cümledir; «…» ile bitmez', () => {
    const f = extractFacts('Belediye başkanının basın toplantısında yaptığı uzun açıklamaya göre yeni ulaşım planı gelecek yıl devreye girecek, bu kapsamda 350 otobüs alınacak, ayrıca durakların tamamı yenilenecek ve hatlar yeniden düzenlenecek.')
    expect(f[0]!.value).toBe('350')
    expect(f[0]!.label).toBe('Bu kapsamda 350 otobüs alınacak')
  })
})

describe('buildCardContent — alt metin', () => {
  it('uzun özetten sığan tam cümleler alınır', () => {
    const c = buildCardContent('manset', {
      title: 'Kordon yürüyüş yolu yeniden açıldı',
      summary: 'Yenilenen yürüyüş yolu sabah saatlerinde ziyaretçilere açıldı. Çalışmalar üç ay sürdü ve yol boyunca yeni aydınlatma direkleri, oturma alanları ve bisiklet park yerleri yapıldı; belediye ikinci etabın bahar aylarında başlayacağını duyurdu.',
      body: '',
    })
    expect(c.sub).toBe('Yenilenen yürüyüş yolu sabah saatlerinde ziyaretçilere açıldı.')
  })
})

describe('applyCardEdits — kart görseli yalnız haberin kendi görsellerinden seçilir', () => {
  const base = { kicker: 'HABER', headline: 'Başlık', sub: '', items: [], facts: [], score: null, weather: null, verdict: null, source: '', imageUrl: 'https://cdn.example/a.jpg', note: '' } satisfies NewsCardContent
  it('izin listesi yoksa görsel değişmez', () => {
    expect(applyCardEdits(base, { imageUrl: 'http://169.254.169.254/latest/meta-data' }).imageUrl).toBe(base.imageUrl)
  })
  it('listede olmayan adres yok sayılır; listedeki uygulanır', () => {
    const allowedImages = ['https://cdn.example/a.jpg', 'https://cdn.example/b.jpg']
    expect(applyCardEdits(base, { imageUrl: 'https://evil.example/x.jpg' }, { allowedImages }).imageUrl).toBe(base.imageUrl)
    expect(applyCardEdits(base, { imageUrl: 'https://cdn.example/b.jpg' }, { allowedImages }).imageUrl).toBe('https://cdn.example/b.jpg')
  })
})
