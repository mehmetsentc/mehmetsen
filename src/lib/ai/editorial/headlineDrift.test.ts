import { describe, expect, it, vi } from 'vitest'
import { fixHeadlineFocus, headlineAnswer, headlineFocusProblem, sourceFocusBlock, tellsSourceStory, HEADLINE_DRIFT_REASON, opensOffStory, HEADLINE_VEILED_REASON, HEADLINE_BACKGROUND_FIRST_REASON, HEADLINE_CHOSEN_REASON, settledTense } from './headlineFocus'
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
  // Canlı deneme (24 Ara 2026, 6ea0425)
  it('girdi kaynağın manşetiyle başlasa da dayanak gövdeden bulunur', () => {
    const src = `Muşspor galibiyetinin ardından "G.Saray'da günün en büyük kaybedini" diyerek açıkladı`
    const body = `${src}\n\nGalatasaray, Muşspor'u 7-0 yenerek son 16 turuna yükseldi. Levent Tüzemen maçı yazdı. Bitshiabu için çok umut vermediğini söyleyebilirim. Günün en büyük kaybedeni bence Deniz Gül'dü. Çok beğendiğim bir oyuncu.`
    expect(headlineAnswer(src, body).sentence).toMatch(/Deniz Gül/)
    expect(opensOffStory("Galatasaray, Ziraat Türkiye Kupası 5. eleme turunda Muşspor'u RAMS Esenler Erokspor Stadı'nda 7-0 yenerek son 16 turuna yükseldi.", src, body)).toBe(true)
  })
  it('sokak adı («Kahraman Caddesi») manşetteki «kahramanlığı» ile eşleşmez', () => {
    const scene = "Konya'nın Karatay ilçesi Kalenderhane Mahallesi Kahraman Caddesi'ndeki Talha Sitesi'nde pazartesi günü saat 23.30 sıralarında kısmi çökme yaşandı."
    const body = `Enkazdan 6 kişi sağ çıkarıldı. Enkazda kalan 7 yaşındaki çocuk 112'yi arayarak ihbarda bulundu. Olayda 3 kişi hayatını kaybetti.\n${scene} Binanın sağ tarafı çöktü. Binanın enkazında 836 personel çalıştı. AFAD ekipleri çocuğu sakinleştirmeye çalıştı.`
    expect(headlineAnswer(KONYA.sourceTitle, body).sentence).toMatch(/112/)
    expect(opensOffStory(scene, KONYA.sourceTitle, body)).toBe(true)
    expect(tellsSourceStory('Çöken binada 3 kişi hayatını kaybetti, 6 kişi kurtarıldı.', KONYA.sourceTitle, body)).toBe(false)
  })
  // Canlı deneme (24 Ara 2026, fdba9ab): CMS girdisi bizim eski haberimizdi, «günün kaybedeni» sözü içinde yoktu
  describe('girdi bizim eski haberimiz: kaynağın sözü gövdede yok', () => {
    const src = `Muşspor galibiyetinin ardından "G.Saray'da günün en büyük kaybedini" diyerek açıkladı`
    const scene = "Galatasaray, Ziraat Türkiye Kupası 5. eleme turunda Nesine 2. Lig ekibi Muşspor'u RAMS Esenler Erokspor Stadı'nda 7-0 yenerek son 16 turuna yükseldi."
    const body = `${src}\n\n${scene}\n\nGalatasaray, Muşspor'u 7-0 mağlup ederek son 16 turuna yükseldi. Spor yazarları maçı genç oyuncular üzerinden değerlendirdi. Sarı-kırmızılı ekip, Muşspor'u konuk etti.\n\nSpor yazarlarından Levent Tüzemen, Deniz Gül'ün pozisyonlarda kararsız kaldığını yazdı. Koray Durkal, Nhaga'nın asist yaptığını belirtti. Serkan Korkmaz ise Deniz Gül'ün zayıf rakip karşısında daha etkili olması gerektiğini yazdı.`
    const title = "Serkan Korkmaz, Muşspor maçında Deniz Gül'ü günün en büyük kaybedeni olarak gösterdi"
    const lead = "Yorumcu Serkan Korkmaz, Galatasaray'ın Muşspor galibiyetinin ardından Deniz Gül'ü günün en büyük kaybedeni olarak gösterdi."
    it('giriş bizim manşete göre ölçülür', () => {
      expect(opensOffStory(scene, src, body, title)).toBe(true)
      expect(opensOffStory(lead, src, body, title)).toBe(false)
    })
    it('giriş ve spot birlikte düzelir, başlık değişmez', async () => {
      const a = { title, spot: scene, summary: 'x', content: `Maçın sonucu\n\n${scene}` }
      const r = await fixHeadlineFocus(a, { sourceTitle: src, sourceBody: body, developing: false, facts: body }, async () => ({ lead, spot: `${lead} Maç 7-0 bitti.` }))
      expect(r.fields.title).toBe(title)
      expect(r.fields.content.startsWith(lead)).toBe(true)
      expect(r.fields.spot.startsWith('Yorumcu')).toBe(true)
    })
    it('kaynağın üstü kapalı manşetini yinelemek yetmez', () => {
      const told = `${body} Serkan Korkmaz: "Günün en büyük kaybedeni bence Deniz Gül'dü."`
      const p = (t: string, b: string) => headlineFocusProblem({ title: t, sourceTitle: src, sourceBody: b, developing: false })
      for (const t of ["Muşspor galibiyetinin ardından Galatasaray'da günün en büyük kaybedeni açıklandı", "Spor yazarı, Galatasaray'ın Muşspor maçındaki en büyük kaybedeni açıkladı", "Yazar, Galatasaray'da günün en büyük kaybedenini Muşspor galibiyetinin ardından açıkladı"]) {
        expect(p(t, told)).toBe(HEADLINE_VEILED_REASON)
        // Metinde ad yoksa ad istenmez: uydurmaya zorlamaz
        expect(p(t, body)).toBeNull()
      }
      expect(p(title, told)).toBeNull()
    })
    it('başlık ve giriş doğru, spot skorla açılıyorsa yalnız spot düzelir', async () => {
      const told = `${body} Serkan Korkmaz: "Günün en büyük kaybedeni bence Deniz Gül'dü."`
      const a = { title, spot: `${scene} Yorumcu bir oyuncuyu eleştirdi.`, summary: 'x', content: `${lead}\n\n${scene}` }
      const r = await fixHeadlineFocus(a, { sourceTitle: src, sourceBody: told, developing: false, facts: told }, async () => ({ lead, spot: `${lead} Maç 7-0 bitti.` }))
      expect(r.changed).toBe(true)
      expect(r.fields.spot.startsWith('Yorumcu')).toBe(true)
      expect(r.fields.content).toBe(a.content)
    })
  })
  // Canlı deneme (24 Ara 2026, e63c317)
  describe('arka planla başlayan başlık ve spot', () => {
    const src = `Muşspor galibiyetinin ardından "G.Saray'da günün en büyük kaybedini" diyerek açıkladı`
    const body = `Galatasaray, Ziraat Türkiye Kupası 5. eleme turunda Muşspor'u 7-0 yendi. Levent Tüzemen maçı yazdı. Koray Durkal genç oyuncuları övdü. Serkan Korkmaz: "Günün en büyük kaybedeni bence Deniz Gül'dü. Zayıf rakip karşısında daha skorer olmalıydı."`
    const p = (title: string, extra = '') => headlineFocusProblem({ title, sourceTitle: src, sourceBody: body + extra, developing: false })
    it('skorla başlayan başlık reddedilir', () => {
      expect(p("Galatasaray Muşspor'u 7-0 yendi; Deniz Gül 'günün kaybedeni' seçildi")).toBe(HEADLINE_BACKGROUND_FIRST_REASON)
      expect(p("Galatasaray Muşspor'u 7-0 yendi, Deniz Gül günün kaybedeni seçildi")).toBe(HEADLINE_BACKGROUND_FIRST_REASON)
      expect(p("Serkan Korkmaz, 7-0'lık maçta Deniz Gül'ü günün kaybedeni olarak gösterdi")).toBeNull()
    })
    it('tek kişinin görüşüne «seçildi» denmez; kaynakta seçim varsa denir', () => {
      expect(p("Deniz Gül, Muşspor maçında günün kaybedeni seçildi")).toBe(HEADLINE_CHOSEN_REASON)
      expect(p("Deniz Gül, Muşspor maçında günün kaybedeni seçildi", ' Taraftar oylamasında Deniz Gül seçildi.')).toBeNull()
    })
    it('can kaybıyla açılan spot, çocuğun haberiyle değişir', async () => {
      const konya = `Karatay'daki Talha Sitesi'nin çökmesinin ardından enkazdan 6 kişi sağ çıkarıldı. Enkazda kalan 7 yaşındaki çocuk 112'yi arayarak ihbarda bulundu. Olayda 3 kişi hayatını kaybetti. Mahallelinin ihbarının ardından ekipler sevk edildi. Enkaz altındayken cep telefonuyla 112'yi arayan 7 yaşındaki Mehmet Nur sağ kurtarıldı. AFAD ekipleri çocuğu sakinleştirmeye çalıştı.`
      const a = { title: "Enkazdaki 7 yaşındaki çocuk 112'yi arayıp ihbarda bulundu", spot: "Karatay ilçesindeki Talha Sitesi'nde kısmi çökme yaşandı ve 3 kişi hayatını kaybetti. Enkaz altındaki Mehmet Nur 112'yi aradı.", summary: 'x', content: "Enkazda kalan 7 yaşındaki çocuk, cep telefonuyla 112'yi arayarak ihbarda bulundu ve ekiplere yerini bildirdi." }
      const good = "Enkazda kalan 7 yaşındaki çocuk 112'yi arayarak ihbarda bulundu. Çökmede 3 kişi hayatını kaybetti."
      const i = { sourceTitle: KONYA.sourceTitle, sourceBody: konya, developing: false, facts: konya }
      const r = await fixHeadlineFocus({ ...a, spot: "Karatay ilçesindeki Talha Sitesi'nde kısmi çökme yaşandı ve 3 kişi hayatını kaybetti." }, i, async () => ({ spot: good }))
      expect(r.fields.spot).toBe(good)
      expect(r.fields.title).toBe(a.title)
      // Asıl haber ikinci cümledeyse yapay zekâ çağrılmadan başa alınır
      const live = "Karatay ilçesindeki Talha Sitesi'nde kısmi çökme yaşandı ve 3 kişi hayatını kaybetti. Enkaz altında kalan 7 yaşındaki Mehmet Nur, elindeki cep telefonuyla 112 Acil Çağrı Merkezi'ni arayarak ihbarda bulundu."
      const m = await fixHeadlineFocus({ ...a, spot: live }, i, async () => { throw new Error('çağrılmamalı') })
      expect(m).toMatchObject({ changed: true, issue: null })
      expect(m.fields.spot).toMatch(/^Enkaz altında kalan .* bulundu\. Karatay ilçesindeki .* kaybetti\.$/)
      // Başlık düzeltmesiyle gelen spot da aynı denetimden geçer
      const f = await fixHeadlineFocus({ ...a, title: "Karatay'da çöken binada 3 kişi hayatını kaybetti" }, i, async () => ({ title: a.title, spot: live }))
      expect(f.fields.title).toBe(a.title)
      expect(f.fields.spot).toMatch(/^Enkaz altında kalan/)
    })
  })
  // Canlı deneme (24 Ara 2026, bc2923c): «112 Acil Sağlık», «112 Acil Çağrı Merkezi» ile eşleşti, giriş doğru sanıldı
  describe('Karatay: metin çökmeyle açılıyor', () => {
    const body = `Karatay'daki Talha Sitesi'nin çökmesinin ardından enkazdan 6 kişi sağ çıkarıldı. Olayda 3 kişi hayatını kaybetti.\nKonya'nın Karatay ilçesi Kalenderhane Mahallesi Kahraman Caddesi'ndeki Talha Sitesi'nde pazartesi günü saat 23.30 sıralarında kısmi çökme yaşandı. Binanın sağ tarafı yukarıdan aşağıya doğru çöktü. Mahallelinin ihbarı üzerine AFAD, UMKE, 112 Acil Sağlık, itfaiye ve polis ekipleri bölgeye sevk edildi. Ekipler ilk anda 6 kişiyi sağ kurtardı. Serpil Şener'in cansız bedenine de ulaşıldı.\nEnkaz altındayken elindeki cep telefonuyla 112 Acil Çağrı Merkezi'ni arayan 7 yaşındaki Mehmet Nur, ihbarda bulundu. Çocuk yaklaşık 5,5 saat sonra enkazdan çıkarıldı.`
    const scene = "Konya'nın Karatay ilçesi Kalenderhane Mahallesi Kahraman Caddesi'ndeki Talha Sitesi'nde pazartesi günü saat 23.30 sıralarında kısmi çökme yaşandı. Binanın sağ tarafı yukarıdan aşağıya doğru çöktü. Mahallelinin ihbarı üzerine AFAD, UMKE, 112 Acil Sağlık, itfaiye ve polis ekipleri bölgeye sevk edildi."
    const lead = "Enkaz altında kalan 7 yaşındaki Mehmet Nur, cep telefonuyla 112'yi arayarak ihbarda bulundu. Çocuk, yaklaşık 5,5 saat sonra enkazdan çıkarıldı."
    const i = { sourceTitle: KONYA.sourceTitle, sourceBody: body, developing: false, facts: body }
    it.each(["Enkazdaki 7 yaşındaki Mehmet Nur, 112'yi arayarak ihbarda bulunmuş", "Enkazdaki 7 yaşındaki çocuk 112'yi arayıp ihbarda bulunmuş"])('giriş düzelir, «bulunmuş» «bulundu» olur: %s', async (title) => {
      expect(opensOffStory(scene, i.sourceTitle, body, title)).toBe(true)
      expect(opensOffStory(lead, i.sourceTitle, body, title)).toBe(false)
      const r = await fixHeadlineFocus({ title, spot: lead, summary: 'x', content: `Kalenderhane'de kısmi çökme\n\n${scene}` }, i, async () => ({ lead }))
      expect(r.fields.content.startsWith(lead)).toBe(true)
      expect(r.fields.content).toContain(scene)
      expect(r.fields.title).toBe(title.replace('bulunmuş', 'bulundu'))
    })
    it('kaynak da «-miş» diyorsa ya da eylemi kesin söylemiyorsa kip değişmez', () => {
      expect(settledTense('Çöken binadaki daire satışa çıkarılmış', 'Daire satışa çıkarılmış. Bina çöktü.')).toBe('Çöken binadaki daire satışa çıkarılmış')
      expect(settledTense('Çöken binadaki daire satışa çıkarılmış', 'Çocuk enkazdan çıkarıldı.')).toBe('Çöken binadaki daire satışa çıkarılmış')
      expect(settledTense('Bakan karara itiraz etmiş', 'Bakan karara itiraz etti.')).toBe('Bakan karara itiraz etti')
    })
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
  const a = { title: BAD, spot: 'Eski spot cümlesi burada.', summary: 'Eski özet.', content: "Galatasaray, Muşspor karşısında 7-0 kazandı ve Ziraat Türkiye Kupası'nda adını son 16 turuna yazdırdı.\n\nİkinci paragraf.", seoTitle: 'Galatasaray 7-0 kazandı, son 16 turunda' }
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
  it('manşet doğru ama gövde maç sonucuyla açılıyorsa yalnız giriş eklenir (canlı deneme, 24 Ara 2026)', async () => {
    const content = "Galatasaray, Ziraat Türkiye Kupası 5. eleme turunda Muşspor'u RAMS Esenler Erokspor Stadı'nda 7-0 yenerek son 16 turuna yükseldi.\n\nİkinci paragraf."
    const lead = "Spor yazarı Serkan Korkmaz, Deniz Gül'ü günün en büyük kaybedeni olarak gösterdi. Korkmaz, oyuncunun daha skorer olması gerektiğini yazdı."
    const r = await fixHeadlineFocus({ ...a, title: GOOD, content }, opts, async () => ({ title: 'Bambaşka bir manşet geldi buraya', lead }))
    expect(r.fields).toEqual({ ...a, title: GOOD, content: `${lead}\n\n${content}` })
  })
  it('doğru manşette yapay zekâ çağrılmaz', async () => {
    const ask = vi.fn()
    await fixHeadlineFocus({ ...a, title: GOOD, content: `Spor yazarı Serkan Korkmaz, Deniz Gül'ün günün kaybedeni olduğunu yazdı ve daha skorer olması gerektiğini söyledi.` }, opts, ask)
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
  const REST = "Galatasaray bu maçı 7-0 kazandı. Levent Tüzemen, oyuncunun pozisyonlarda rahat olamadığını yazdı. Koray Durkal, Nhaga'nın dikine paslarını övdü. Tunç Kayacı ise maçın Muş'ta oynanmasını istedi. Serkan Korkmaz, zayıf rakip karşısında daha skorer bir oyuncu görmek istediğini belirtti. Aynı yazar, İlkay ile Sane'nin sahada olmasına şaşırdığını da anlattı. Berat Luş'un gelecekte Süper Lig'de forma giyeceğini düşünen yazar, genç oyuncuya güvendiğini söyledi."
  const HOOK3 = "Günün en büyük kaybedeni Deniz Gül oldu!"
  it('skorla açılan metnin başına yalnız kanca yazdırılır, metin korunur', async () => {
    const llm = vi.fn().mockResolvedValueOnce(JSON.stringify({ style: 'spor', script: REST })).mockResolvedValueOnce(JSON.stringify({ hooks: ['Galatasaray 9-0 kazandı!', HOOK3] }))
    const r = await directReel(i, persona, llm)
    expect(llm).toHaveBeenCalledTimes(2)
    expect(llm.mock.calls[1]![1]).toContain('HABERİN ODAĞI')
    expect(r.voiceText.startsWith(HOOK3)).toBe(true)
    expect(r.voiceText).toContain('Levent Tüzemen')
  })
  it('model kancayı ayrı alana yazdıysa ek çağrı yapılmadan metnin başına konur', async () => {
    const llm = vi.fn().mockResolvedValue(JSON.stringify({ style: 'spor', hook: HOOK3, script: REST }))
    const r = await directReel(i, persona, llm)
    expect(r.voiceText.startsWith(HOOK3)).toBe(true)
  })
  it('canlıda çıkan ağır giriş (Konya) kancayla açılır', async () => {
    const script = "Konya'nın Karatay ilçesinde pazartesi günü saat 23.30 sıralarında bir apartmanın sağ tarafı yukarıdan aşağıya doğru çöktü. Mahallelinin ihbarı üzerine AFAD, itfaiye ve polis ekipleri bölgeye sevk edildi. Ekipler, 836 personel ve yaklaşık 260 iş makinesiyle arama kurtarma çalışması yürüttü. İlk anda 6 kişi sağ olarak kurtarıldı. 7 yaşındaki Mehmet Nur, enkaz altındayken elindeki cep telefonuyla 112'yi aradı. Yaralılardan emekli Mehmet Ortabakır hastanede hayatını kaybetti. Mimarlar Odası Konya Şube Başkanı Arif Demir, binanın 1995 yılında ruhsatlandırıldığını söyledi."
    const hook = "7 yaşındaki çocuk enkazın altından 112'yi kendisi aradı."
    const llm = vi.fn().mockResolvedValueOnce(JSON.stringify({ style: 'haber', script })).mockResolvedValueOnce(JSON.stringify({ hooks: [hook] }))
    const r = await directReel({ title: "Karatay'da çöken apartmanda 3 kişi hayatını kaybetti, 6 kişi kurtarıldı", sourceTitle: "Enkazdaki çocuğun kahramanlığı ortaya çıktı | Konya'daki apartmandan çarpıcı detaylar: Kurtulan vatandaş konuştu", summary: "Enkazda kalan 7 yaşındaki çocuk 112'yi arayarak ihbarda bulundu. Olayda 3 kişi hayatını kaybetti.", body: script, place: 'Konya', categoryId: 'asayis', categoryLabel: 'Asayiş' }, persona, llm)
    expect(r.voiceText.startsWith(`${hook} Konya'nın Karatay ilçesinde`)).toBe(true)
  })
})

describe('ilk 3 saniye kuralı (bütün kategoriler)', () => {
  const HOOK = "Enkazın altından 112'yi kendisi aradı! Konya'da çöken apartmandan kurtulan Mehmet henüz 7 yaşında. Ekipler çocuğa saatler sonra ulaştı."
  const persona = { name: 'A', title: 'B', writingStyle: 'C' } as never
  it('giriş kuralı her kategoride yazara verilir', () => {
    // Ekonomi, sağlık, teknoloji, turizm …: kullanıcının 26 Ara 2026 örneğiyle akan anlatıma geçti (storyFlow.test.ts)
    for (const categoryId of ['gundem', 'spor', 'magazin', 'asayis'])
      expect(directorPrompt({ title: 'Başlık', summary: 'Özet', categoryId, categoryLabel: categoryId }, persona, false).system).toMatch(/1\) GİRİŞ/u)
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
