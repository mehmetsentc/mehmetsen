import { describe, expect, it, vi } from 'vitest'
import { cleanSourceTitle, leadThenBody, missesHeadlineNews, newsSentenceFirst, plainSourceTitle } from './headlineNews'
import { fixHeadlineFocus, headlineFocusProblem, HEADLINE_NEWS_REASON, sourceFocusBlock } from './headlineFocus'

// 25 Ara 2026: canlıdaki 144 haberden gerçek kopmalar
const ERVA = {
  src: "İngilizce Öğretmeni Erva Özdemir'in Cenazesi Adana'ya Gönderildi",
  body: "Olay, Fethiye ilçesi Pazaryeri Mahallesi Karapınar mevkisindeki 383. Sokak'ta meydana geldi. Edinilen bilgiye göre, Karaçulha Şehit Mustafa Göksel İlkokulu'nda İngilizce öğretmeni olarak görev yapan Erva Özdemir'den (34) haber alamayan yakınları, durumu 112 Acil Çağrı Merkezi'ne bildirdi. Eve giren ekipler, yalnız yaşadığı öğrenilen Özdemir'in cansız bedeniyle karşılaştı. Adli tıptaki işlemlerin tamamlanmasının ardından Özdemir'in cenazesi, yakınları tarafından teslim alındı. Genç öğretmenin cenazesi, son yolculuğuna uğurlanmak üzere Adana'ya götürüldü.",
  bad: 'Yakınlarının ihbarıyla gidilen evde İngilizce öğretmeni Erva Özdemir hayatını kaybetmiş olarak bulundu',
  good: "Fethiye'de evinde bulunan öğretmen Erva Özdemir'in cenazesi Adana'ya gönderildi",
}
const KAAN = {
  src: 'Cumhurbaşkanı Erdoğan: Türkiye Yüzyılı, KAAN’ın kanatlarında yükselecek',
  body: "Cumhurbaşkanı Recep Tayyip Erdoğan, KAAN'ın seri üretime esas ilk prototipinin uçuşuna ilişkin paylaşımda bulundu. Erdoğan, projenin safhalarında emeği olanları tebrik ederek, Türkiye Yüzyılı'nın KAAN’ın kanatlarında yükselişini sürdüreceğini söyledi. Prototip bugün ilk uçuşunu gerçekleştirdi.",
}
const EV = { src: "Sinop'ta tedbir amaçlı tahliye edilen ev sayısı 20'ye yükseldi - Güncel Haberler - Habertürk", body: `Sinop'un Hacı köyünde heyelan riski sürüyor. AFAD raporunun ardından 12 ev daha tahliye edildi. Tahliye edilen ev sayısı 20'ye yükseldi. Köylüler yakınlarının yanına yerleşti. ${'Ekipler çalışmayı sürdürüyor. '.repeat(3)}` }

describe('manşetin yeni bilgisi ölçülür, kimliği değil', () => {
  it('kişiyi anan ama yeni bilgiyi söylemeyen başlık şüphelidir', () => {
    expect(missesHeadlineNews(ERVA.bad, ERVA.src, ERVA.body)).toBe(true)
    expect(missesHeadlineNews(ERVA.good, ERVA.src, ERVA.body)).toBe(false)
    expect(headlineFocusProblem({ title: ERVA.bad, sourceTitle: ERVA.src, sourceBody: ERVA.body, developing: false })).not.toBeNull()
    expect(missesHeadlineNews("Erdoğan: KAAN'ın P1 prototipi ilk uçuşunu gerçekleştirdi", KAAN.src, KAAN.body)).toBe(true)
    expect(missesHeadlineNews('Hacı köyünde AFAD raporu sonrası 12 ev daha tahliye edildi', EV.src, EV.body)).toBe(true)
    expect(missesHeadlineNews("Sinop'ta tahliye edilen ev sayısı 20 oldu", EV.src, EV.body)).toBe(false)
  })
  it('aynı sonucu başka sözcükle söyleyen başlık şüpheli değildir', () => {
    expect(missesHeadlineNews("Murat Çakar'ın cansız bedenine ulaşıldı", "Dereye düşen Murat 12'nci günde ölü bulundu", ERVA.body)).toBe(false)
  })
})

describe('kaynağın manşeti', () => {
  it('site adı atılır, her sözcüğü büyük manşet cümle düzenine döner', () => {
    expect(cleanSourceTitle(EV.src)).toBe("Sinop'ta tedbir amaçlı tahliye edilen ev sayısı 20'ye yükseldi")
    expect(plainSourceTitle(ERVA.src, ERVA.body)).toBe("İngilizce öğretmeni Erva Özdemir'in cenazesi Adana'ya gönderildi")
  })
  it.each(['Skandal detay ortaya çıktı: Bu ilanla satmaya çalışmışlar', 'Peki bu karar neyi değiştirecek, kimler yararlanacak?', 'The Top 40 Pop Songs Of 2026 And The Rest', 'Kısa'])('kullanılmaz: %s', (t) => {
    expect(plainSourceTitle(t, ERVA.body)).toBeNull()
  })
})

describe('düzeltme', () => {
  const content = `## Olay\n\nYakınlarının haber alamadığı öğretmen Erva Özdemir, Fethiye'deki evinde cansız halde bulundu. Olay yerinde inceleme yapıldı.\n\n## Cenaze\n\nErva Özdemir'in cenazesi, işlemlerin ardından toprağa verilmek üzere memleketi Adana'ya gönderildi.`
  const a = { title: ERVA.bad, spot: 'Eve giren ekipler öğretmenin cansız bedeniyle karşılaştı.', summary: 'Özet.', content, seoTitle: 'Eski başlık' }
  const opts = { sourceTitle: ERVA.src, sourceBody: ERVA.body, developing: false, facts: ERVA.body }
  it.each([
    ['çağrı başarısız', async () => { throw new Error('x') }],
    ['yeni başlık da haberi söylemiyor', async () => ({ title: 'Erva Özdemir evinde cansız halde bulundu' })],
  ])('%s: kaynağın manşeti kullanılır, haber metnin başına gelir', async (_n, ask) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const r = await fixHeadlineFocus(a, opts, ask as never)
    expect(r.issue).toBeNull()
    expect(r.fields.title).toBe("İngilizce öğretmeni Erva Özdemir'in cenazesi Adana'ya gönderildi")
    expect(r.fields.seoTitle).toBe(r.fields.title)
    expect(r.fields.content.startsWith("Erva Özdemir'in cenazesi, işlemlerin ardından")).toBe(true)
    expect(r.fields.content).not.toContain('## Cenaze')
    expect(r.fields.content.match(/cenazesi/g)).toHaveLength(1)
  })
  it('yapay zekâ aynı haber derse başlık değişmez', async () => {
    const title = "Erdoğan: KAAN'ın P1 prototipi ilk uçuşunu gerçekleştirdi"
    const k = { sourceTitle: KAAN.src, sourceBody: KAAN.body, developing: false, facts: KAAN.body }
    expect(headlineFocusProblem({ ...k, title })).toBe(HEADLINE_NEWS_REASON)
    const r = await fixHeadlineFocus({ title, spot: 'x', summary: 'x', content: 'x' }, k, async () => ({ same: true }))
    expect(r.fields.title).toBe(title)
    expect(r.issue).toBeNull()
  })
  it('yazara haberin yüklemi verilir', () => {
    expect(sourceFocusBlock(ERVA.src, ERVA.body)).toContain('(cenazesi, gönderildi)')
  })
})

describe('kaynağın giriş cümlesi', () => {
  const lead = "Fethiye'de evinde ölü bulunan öğretmenin cenazesi memleketi Adana'ya uğurlandı."
  it('gövdede yoksa başa konur, varsa yinelenmez, yarım cümle atılır', () => {
    expect(leadThenBody('Olay, dün akşam meydana geldi.', lead).startsWith(lead)).toBe(true)
    expect(leadThenBody(`${lead} Olay dün oldu.`, lead)).toBe(`${lead} Olay dün oldu.`)
    expect(leadThenBody('Olay, dün akşam meydana geldi.', `${lead} Genç öğretmenin son yolculuğuna…`)).toBe(`${lead}\nOlay, dün akşam meydana geldi.`)
    expect(leadThenBody('Gövde metni.', 'Genç öğretmenin cenazesi son yolculuğuna…')).toBe('Gövde metni.')
  })
  it('haber zaten baştaysa sıra değişmez', () => {
    const c = "Erva Özdemir'in cenazesi Adana'ya gönderildi.\n\nÖnceki gün evinde bulunmuştu."
    expect(newsSentenceFirst(c, ERVA.src, ERVA.body)).toBe(c)
  })
})
