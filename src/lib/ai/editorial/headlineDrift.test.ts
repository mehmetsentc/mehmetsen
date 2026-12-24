import { describe, expect, it, vi } from 'vitest'
import { fixHeadlineFocus, headlineAnswer, headlineFocusProblem, sourceFocusBlock, tellsSourceStory, HEADLINE_DRIFT_REASON } from './headlineFocus'
import { buildStage1WriterPrompt } from '@/services/newsroom/editors/stage1_contentWriter'
import { directReel, directorPrompt, ensureNewsLead, opensWithHook, scriptFlaws, slowLead, voiceFocus } from '@/lib/reels/director'

// 24 Ara 2026: kaynağın haberi yazarın değerlendirmesiydi, bizimki maç sonucu oldu (metin kısaltılmış uyarlamadır)
const SRC = 'Muşspor galibiyetinin ardından "G.Saray\'da günün en büyük kaybedini" diyerek açıkladı'
const BODY = `Galatasaray, Ziraat Türkiye Kupası'nda son 16 turuna yükseldi. Galatasaray, 2. Lig ekibi Muşspor'u konuk etti. Sarı-kırmızılı ekip, Berat Luş ve İlkay Gündoğan'ın golleriyle Muşspor'u 7-0 mağlup etti. Spor yazarlarının Galatasaray-Muşspor maçıyla ilgili değerlendirmeleri şöyle: Levent Tüzemen, Deniz'in pozisyonlarda rahat olamadığını yazdı. Koray Durkal, Nhaga'nın dikine paslarını övdü. Tunç Kayacı, maçın Muş'ta oynanmasını istedi. Serkan Korkmaz, İlkay ile Sane'nin oynamasına şaşırdığını yazdı. Berat Luş'un gelecekte Süper Lig'de olacağını belirtti. Günün en büyük kaybedeni bence Deniz Gül'dü. Zayıf rakip karşısında daha skorer olmalıydı. Günün yükselen değerlerinden biri de Nhaga idi. Galatasaray'da Sane'nin pası da beğenildi.`
const BAD = "Galatasaray, Ziraat Türkiye Kupası'nda Muşspor'u 7-0 mağlup etti"
const GOOD = "Serkan Korkmaz, Deniz Gül'ü günün en büyük kaybedeni olarak gösterdi"
const base = { sourceTitle: SRC, sourceBody: BODY, developing: false }

const CASES: [string, string, string, string, string][] = [
  ['ekonomi', 'Merkez Bankası kararının ardından ünlü ekonomistten "en büyük hata" çıkışı', "Merkez Bankası politika faizini yüzde 40'ta sabit bıraktı. Karar piyasalarda beklentiye paralel karşılandı. Merkez Bankası karar metninde enflasyona dikkat çekti. Dolar kuru karardan sonra yatay seyretti. Ekonomist Selim Kara, en büyük hatanın kredi sınırlarının kaldırılması olduğunu söyledi. Kara, bankaların riskinin arttığını savundu.", "Merkez Bankası politika faizini yüzde 40'ta sabit bıraktı", 'Ekonomist Selim Kara kredi sınırlarının kaldırılmasını eleştirdi'],
  ['magazin', 'Ünlü oyuncunun düğününde "davetiye" krizi: Annesini çağırmadı', "Oyuncu Elif Tan ile Mert Can İstanbul'da evlendi. Düğüne çok sayıda ünlü katıldı. Çiftin düğünü Boğaz'da yapıldı. Elif Tan, düğününe annesini çağırmadığını, davetiye göndermediğini söyledi. Tan, uzun süredir görüşmediklerini belirtti. Çift balayı için yurt dışına gidecek.", "Elif Tan ile Mert Can İstanbul'da evlendi", 'Elif Tan annesine davetiye göndermediğini söyledi'],
  ['yerel', 'Açılışı yapılan köprüde vatandaş isyan etti: "Asansör çalışmıyor"', "Çanakkale'de yeni üst geçit köprüsü törenle açıldı. Törene belediye başkanı ve kurum müdürleri katıldı. Köprünün yapımı 8 ay sürdü. Mahalle sakini Ayşe Demir, asansörün çalışmadığını ve yaşlıların merdiven çıktığını söyledi. Belediye, arızanın giderileceğini bildirdi. Üst geçit iki mahalleyi birbirine bağlıyor.", "Çanakkale'de yeni üst geçit törenle açıldı", "Çanakkale'de açılan üst geçidin asansörü çalışmıyor"],
]

describe('manşet kaynağın haberini söyler (bütün kategoriler)', () => {
  it('kaynağın üstü kapalı manşetinin karşılığı gövdede bulunur', () => {
    expect(headlineAnswer(SRC, BODY).sentence).toBe("Günün en büyük kaybedeni bence Deniz Gül'dü.")
  })
  it('maç sonucuna dönen manşet yakalanır, doğru manşet geçer', () => {
    expect(headlineFocusProblem({ ...base, title: BAD })).toBe(HEADLINE_DRIFT_REASON)
    expect(headlineFocusProblem({ ...base, title: GOOD })).toBeNull()
  })
  it.each(CASES)('%s haberinde de çalışır', (_k, src, body, bad, good) => {
    expect(headlineFocusProblem({ title: bad, sourceTitle: src, sourceBody: body, developing: false })).toBe(HEADLINE_DRIFT_REASON)
    expect(headlineFocusProblem({ title: good, sourceTitle: src, sourceBody: body, developing: false })).toBeNull()
  })
  // İkinci örnek (24 Ara 2026): Konya'da çöken apartman, kaynağın haberi enkazdan 112'yi arayan çocuk
  const KONYA = {
    sourceTitle: "Enkazdaki çocuğun kahramanlığı ortaya çıktı | Konya'daki apartmandan çarpıcı detaylar: Kurtulan vatandaş konuştu",
    sourceBody: "Konya'nın Karatay ilçesindeki Talha Sitesi'nde kısmi çökme oldu. Ekipler ilk anda 6 kişiyi sağ kurtardı. Hastanede tedavi gören bir kişi de öldü, can kaybı 3'e çıktı. Süleyman Muslukçu, gece deprem oluyor sandıklarını anlattı. Rahmi Ortabakır, denetim yapılmadığını söyledi. Kurtulan 7 yaşındaki Mehmet Nur'un, enkaz altındayken cep telefonuyla 112 Acil Çağrı Merkezi'ni aradığı ortaya çıktı. 6 Şubat 2023 Kahramanmaraş merkezli depremlerin ardından aile Konya'ya taşınmıştı. Binanın kalan kısmında yıkım çalışması başladı.",
    developing: false,
  }
  it('bilinen can kaybına dönen manşet yakalanır, dayanak doğru cümledir', () => {
    expect(headlineAnswer(KONYA.sourceTitle, KONYA.sourceBody).sentence).toContain('112 Acil Çağrı')
    for (const title of ["Karatay'da çöken apartmanda 3 kişi hayatını kaybetti, 6 kişi kurtarıldı", "Konya'da enkaz altındaki 3 kişi hayatını kaybetti"]) expect(headlineFocusProblem({ ...KONYA, title }), title).not.toBeNull()
    expect(headlineFocusProblem({ ...KONYA, title: "7 yaşındaki Mehmet, enkaz altından 112'yi arayıp yardım istedi" })).toBeNull()
  })
  // Canlı deneme (24 Ara 2026, b82eafa): CMS'e bizim metnimiz gitti; konu sözcükleri sık geçtiği için dayanak bulunmadı
  it("CMS'teki metinle de dayanak bulunur; «kurtarıldı» diyen doğru manşet reddedilmez", async () => {
    const i = {
      sourceTitle: KONYA.sourceTitle,
      developing: true,
      previousTitles: ["Çöken binada can kaybı 3'e yükseldi"],
      sourceBody: "Karatay'da çöken apartmanda 3 kişi hayatını kaybetti, 6 kişi kurtarıldı\n\nKaratay'daki Talha Sitesi'nin çökmesinin ardından enkazdan 6 kişi sağ çıkarıldı. Enkazda kalan 7 yaşındaki çocuk 112'yi arayarak ihbarda bulundu. Olayda 3 kişi hayatını kaybetti.\n\nKonya'nın Karatay ilçesindeki Talha Sitesi'nde pazartesi günü kısmi çökme yaşandı. Güçlendirme ruhsatı alınan binanın enkazında 836 personel çalıştı. Serpil Şener'in cansız bedenine de ulaşıldı.\n\n7 yaşındaki çocuğun 112 ihbarı\n\nEnkaz altındayken elindeki cep telefonuyla 112 Acil Çağrı Merkezi'ni arayan 7 yaşındaki Mehmet Nur sağ kurtarıldı. AFAD ekipleri, kurtarma sırasında çocuğu sakinleştirmeye çalıştı. Mehmet Nur yaklaşık 5,5 saat sonra enkazdan çıkarıldı.",
    }
    expect(headlineAnswer(i.sourceTitle, i.sourceBody).sentence).toMatch(/112/)
    const bad = "Karatay'da çöken binada 3 kişi hayatını kaybetti, 6 kişi kurtarıldı"
    for (const developing of [true, false]) expect(headlineFocusProblem({ ...i, developing, title: bad })).not.toBeNull()
    const good = "7 yaşındaki çocuk enkaz altından 112'yi aradı, sağ kurtarıldı"
    expect(headlineFocusProblem({ ...i, title: good })).toBeNull()
    const r = await fixHeadlineFocus({ title: bad, spot: '', summary: '', content: 'x' }, { ...i, facts: i.sourceBody }, async () => ({ title: bad, titles: [good] }))
    expect(r.fields.title).toBe(good)
  })
  it('kaynak üstü kapalı bir kaza manşetiyse can kaybı yazmak kusur değildir', () => {
    const b = "Sivas'ta iki otomobil kavşakta çarpıştı. Kazada 2 kişi hayatını kaybetti, 3 kişi yaralandı. Yaralılar hastaneye kaldırıldı. Yol bir süre trafiğe kapandı. Jandarma kazayla ilgili soruşturma başlattı. Araçlar çekiciyle kaldırıldı."
    expect(headlineFocusProblem({ title: "Sivas'ta iki otomobil çarpıştı: 2 kişi hayatını kaybetti", sourceTitle: "Sivas'ta feci kaza: Otomobiller kavşakta çarpıştı", sourceBody: b, developing: false })).toBeNull()
  })
  it('gerçek maç sonucu haberinde ve kaynak metni yokken karışmaz', () => {
    expect(tellsSourceStory(BAD, "Galatasaray Muşspor'u 7-0 yendi, son 16'ya kaldı", BODY)).toBe(true)
    expect(headlineFocusProblem({ title: BAD, sourceTitle: SRC, developing: false })).toBeNull()
  })
  it('yazara son söz olarak konu ve dayanağı verilir', () => {
    const p = buildStage1WriterPrompt({ sourceLabel: 'Ajansspor', originalTitle: SRC, originalSummary: '', originalContent: BODY, sourceUrl: '', userPromptOverride: 'x', sourceAlreadyIncluded: true })
    expect(p.userContent).toContain("Günün en büyük kaybedeni bence Deniz Gül'dü.")
    expect(p.userContent).toContain(sourceFocusBlock(SRC, BODY))
  })
})

describe('manşet düzeltmesi', () => {
  const a = { title: BAD, spot: 'Eski spot cümlesi burada.', summary: 'Eski özet.', content: 'Galatasaray, Muşspor karşısında 7-0 kazandı.\n\nİkinci paragraf.', seoTitle: 'Galatasaray 7-0 kazandı, son 16 turunda' }
  const opts = { ...base, facts: `${SRC}\n${BODY}` }
  it('başlık, SEO ve eksik giriş birlikte düzelir; gövde korunur', async () => {
    const r = await fixHeadlineFocus(a, opts, async () => ({ title: GOOD, spot: "Yazar Serkan Korkmaz, Deniz Gül'ü eleştirdi.", lead: "Spor yazarı Serkan Korkmaz, Deniz Gül'ün zayıf rakip karşısında daha skorer olması gerektiğini yazdı." }))
    expect(r.changed).toBe(true)
    expect(r.fields.title).toBe(GOOD)
    expect(r.fields.seoTitle).toBe(GOOD)
    expect(r.fields.content).toMatch(/^Spor yazarı Serkan Korkmaz[\s\S]*Galatasaray, Muşspor[\s\S]*İkinci paragraf\.$/)
  })
  it('uydurma sayı, yine kayan manşet ya da hata haberi bozmaz', async () => {
    for (const ask of [async () => ({ title: "Serkan Korkmaz, Deniz Gül'e 3 puan verip günün kaybedeni gösterdi" }), async () => ({ title: "Galatasaray, Muşspor'u farklı mağlup etti" }), async () => { throw new Error('x') }]) {
      const r = await fixHeadlineFocus(a, opts, ask)
      expect(r).toMatchObject({ fields: a, issue: HEADLINE_DRIFT_REASON, changed: false })
    }
  })
  it('doğru manşette yapay zekâ çağrılmaz', async () => {
    const ask = vi.fn()
    await fixHeadlineFocus({ ...a, title: GOOD }, opts, ask)
    expect(ask).not.toHaveBeenCalled()
  })
})

describe('seslendirme aynı odağı taşır', () => {
  const i = { title: BAD, sourceTitle: SRC, summary: 'Galatasaray son 16 turunda.', body: BODY, categoryId: 'futbol', categoryLabel: 'Futbol' }
  const persona = { name: 'A', title: 'B', writingStyle: 'C' } as never
  it('kaynağın bilgisi haberimizde varsa sunucuya verilir, yoksa verilmez', () => {
    expect(directorPrompt(i, persona, false).user).toContain("HABERİN ODAĞI")
    expect(voiceFocus({ ...i, body: 'Galatasaray, Muşspor karşısında 7-0 kazandı. Goller ilk yarıda geldi.' })).toBeNull()
  })
  it('skorla açılan metin bir kez düzelttirilir', async () => {
    const rest = " Galatasaray bu maçı 7-0 kazandı. Levent Tüzemen de oyuncunun pozisyonlarda rahat olamadığını yazdı. Koray Durkal, Nhaga'nın dikine paslarını övdü. Tunç Kayacı ise maçın Muş'ta oynanmasını istedi. Serkan Korkmaz, zayıf rakip karşısında daha skorer bir oyuncu görmek istediğini belirtti. Aynı yazar, İlkay ile Sane'nin sahada olmasına şaşırdığını da anlattı. Berat Luş'un gelecekte Süper Lig'de forma giyeceğini düşünen yazar, genç oyuncuya güvendiğini söyledi."
    const llm = vi.fn()
      .mockResolvedValueOnce(JSON.stringify({ style: 'spor', script: `Galatasaray, kupada rakibini 7-0 mağlup etti. Sarı-kırmızılılar son 16 turuna yükseldi.${rest.replace(' Galatasaray bu maçı 7-0 kazandı.', '')}` }))
      .mockResolvedValueOnce(JSON.stringify({ style: 'spor', script: `Spor yazarı Serkan Korkmaz, Deniz Gül'ü günün en büyük kaybedeni olarak gösterdi.${rest}` }))
    const r = await directReel(i, persona, llm)
    expect(llm).toHaveBeenCalledTimes(2)
    expect(llm.mock.calls[1]![1]).toContain('HABERİN ODAĞI satırındaki')
    expect(r.note).toBeUndefined()
    expect(r.voiceText).toMatch(/^Spor yazarı Serkan Korkmaz/)
  })
})

describe('ilk 3 saniye kuralı (bütün kategoriler)', () => {
  const HOOK = "Enkazın altından 112'yi kendisi aradı! Konya'da çöken apartmandan kurtulan Mehmet henüz 7 yaşında. Ekipler çocuğa saatler sonra ulaştı."
  const persona = { name: 'A', title: 'B', writingStyle: 'C' } as never
  it('kural her kategoride yazara verilir', () => {
    for (const categoryId of ['gundem', 'spor', 'ekonomi', 'magazin', 'saglik', 'asayis', 'teknoloji'])
      expect(directorPrompt({ title: 'Başlık', summary: 'Özet', categoryId, categoryLabel: categoryId }, persona, false).system).toContain('İLK 3 SANİYE KURALI')
  })
  it('kısa kanca yeri ikinci cümlede söyleyebilir, başlıkla değiştirilmez', () => {
    expect(scriptFlaws(HOOK, ['konya']).filter((f) => f.startsWith('noplace'))).toEqual([])
    expect(ensureNewsLead(HOOK, { title: "Konya'da apartman çöktü", summary: '', place: 'konya' }).script).toBe(HOOK)
    expect(opensWithHook(['Çok ilginç bir olay yaşandı.', "Konya'da apartman çöktü."], ['konya'])).toBe(false)
  })
  it('uzun ve resmî giriş yakalamaz sayılır', () => {
    expect(slowLead("Konya'nın Karatay ilçesinde meydana gelen olayda 3 kişi öldü.")).toBe(true)
    expect(slowLead("Enkazın altından 112'yi kendisi aradı!")).toBe(false)
  })
})
