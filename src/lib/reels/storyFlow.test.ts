import { describe, expect, it, vi } from 'vitest'
import { directReel, directorPrompt, sentencesOf } from './director'
import { DEFAULT_PERSONAS } from './personas'
import { VOICE_CATEGORIES, VOICE_OPTIONS_DEFAULT } from './voiceEditor/options'
import { voiceQuality } from './voiceEditor/quality'
import { BASKALE, BASKALE_BAD, BASKALE_GOLD, SANCAKTEPE, SANCAKTEPE_BAD, SANCAKTEPE_GOLD, SEMDINLI, SEMDINLI_BAD, SEMDINLI_GOLD, SIVEREK, SIVEREK_BAD, SIVEREK_GOLD, BAD, FON, FON_BAD, FON_GOLD, GALERI, GALERI_BAD, GALERI_GOLD, GOLD, GAZIPASA, GAZIPASA_BAD, GAZIPASA_GOLD, HASINA, HASINA_BAD, HASINA_GOLD, ICKI, ICKI_BAD, ICKI_GOLD, YAKUT, YAKUT_BAD, YAKUT_GOLD, ERBAKAN, ERBAKAN_BAD, ERBAKAN_GOLD, TORINO, TORINO_BAD, TORINO_GOLD, ADANA, ADANA_BAD, ADANA_GOLD, BODRUM, BODRUM_BAD, BODRUM_GOLD, CIDE, CIDE_BAD, CIDE_GOLD, KIRSEHIR, KIRSEHIR_BAD, KIRSEHIR_GOLD, KULUPLER, KULUPLER_BAD, KULUPLER_GOLD, ISPARTA, ISPARTA_BAD, ISPARTA_GOLD, IZMIR, IZMIR_BAD, IZMIR_GOLD, JOLLY, JOLLY_BAD, JOLLY_GOLD, KILIS, KILIS_BAD, KILIS_GOLD, KUSADASI, KUSADASI_BAD, KUSADASI_GOLD, MURADIYE, MURADIYE_BAD, MURADIYE_GOLD, MARDIN, OSB, OSB_BAD, OSB_FULL, OSB_GOLD, ZAM, ZAM_BAD, ZAM_GOLD } from './mardin.fixture'
import { guardRoles } from '@/lib/ai/editorial/roleGuard'
import { flowKind, isStoryFlow } from './storyFlow'
import { freshTense } from '@/lib/text/freshTense'
import { followUpHistoryBlock } from '@/lib/news/storyLinks'

const persona = DEFAULT_PERSONAS[0]!
const wide = { ...VOICE_OPTIONS_DEFAULT, limit: 1100 }
/** 1 Oca 2027 talimatı: spor, magazin ve tartışmaya açık konuda soruyla biten metin çağrıyla kapanır */
const called = (t: string) => `${t} Yorumlarda buluşalım!`
const DAY = 86_400_000
const before = (days: number) => followUpHistoryBlock([{ id: 'a', title: "Artuklu'da iki kadına çarpan sürücü, birini bıçakladı", slug: 'a', publishedAt: Date.now() - days * DAY }] as never)
const say = (script: string) => vi.fn(async (_s: string, _u: string) => JSON.stringify({ style: 'haber', script, hook: 'Eşini öldüren zanlı tutuklandı.' }))

describe('akan olay anlatımı (canlı Mardin, 26 Ara 2026)', () => {
  it.each([['önceki gelişme yok', ''], ['dünkü haberin devamı', before(1)]])('kullanıcının yazdığı metin değişmeden okunur: %s', async (_, history) => {
    const llm = say(GOLD)
    const r = await directReel({ ...MARDIN, history, voice: wide }, persona, llm)
    expect(r.voiceText).toBe(GOLD)
    expect(llm).toHaveBeenCalledTimes(1)
  })
  it.each([['önceki gelişme yok', ''], ['dünkü haberin devamı', before(1)]])('bozuk metin düzelttirilir, yine bozuksa kodla toparlanır: %s', async (_, history) => {
    const llm = say(BAD)
    const r = await directReel({ ...MARDIN, history }, persona, llm)
    expect(llm).toHaveBeenCalledTimes(2)
    expect(llm.mock.calls[1]![1]).toMatch(/DÜZELT:[\s\S]*-mıştı/u)
    expect(r.voiceText).not.toMatch(/m[ıiuü]ş(?:l[ae]r)?t[ıiuü]/u)
    expect(r.voiceText.match(/tutuklandı/gu)).toHaveLength(1)
    expect(sentencesOf(r.voiceText)[0]).toMatch(/^Mardin'de .*tutuklandı\.$/u)
  })
  it('ikinci örnek (Diyarbakır): doğru metin değişmez, bozuk metin düzelttirilir', async () => {
    const good = say(OSB_GOLD)
    expect((await directReel(OSB_FULL, persona, good)).voiceText).toBe(OSB_GOLD)
    expect(good).toHaveBeenCalledTimes(1)
    const bad = say(OSB_BAD)
    const r = await directReel(OSB, persona, bad)
    expect(bad).toHaveBeenCalledTimes(2)
    expect(bad.mock.calls[1]![1]).toMatch(/DÜZELT:[\s\S]*ölüm var/u)
    expect(sentencesOf(r.voiceText)[0]).toContain('Diyarbakır')
    expect(r.voiceText).not.toContain('İddiaya göre eski çalışan, fabrika sahiplerine silahla saldırdı.')
    const giris = (x: string) => voiceQuality(x, { limit: 860, source: { ...OSB_FULL, category: 'asayis' } }).filter((c) => c.level !== 'ok').map((c) => c.id)
    expect(giris(OSB_GOLD)).toEqual([])
    expect(giris(OSB_BAD)).toEqual(expect.arrayContaining(['giris', 'tekrar']))
  })
  it('üçüncü örnek (Fon Soruşturması): doğru metin değişmez, dağınık metin düzelttirilir', async () => {
    const plain = (x: string) => x.replace(/["“”]/g, '').replace(/’/g, "'")
    for (const history of ['', before(30)]) {
      const good = say(FON_GOLD)
      expect(plain((await directReel({ ...FON, history }, persona, good)).voiceText)).toBe(plain(FON_GOLD))
      expect(good).toHaveBeenCalledTimes(1)
    }
    const bad = say(FON_BAD)
    await directReel(FON, persona, bad)
    expect(bad).toHaveBeenCalledTimes(2)
    expect(bad.mock.calls[1]![1]).toMatch(/DÜZELT:[\s\S]*dosyayı tanıtmıyor[\s\S]*tarih[\s\S]*doğrulanmamış/u)
    const warn = (x: string) => voiceQuality(x, { limit: 860, source: { ...FON, place: null, category: 'gundem' } }).filter((c) => c.level !== 'ok').map((c) => c.id)
    expect(warn(FON_GOLD)).toEqual([])
    expect(warn(FON_BAD)).toEqual(expect.arrayContaining(['giris', 'uydurma']))
  })
  it('dördüncü örnek (oto galeri yangını): doğru metin değişmez, dağınık metin düzelttirilir', async () => {
    const good = say(GALERI_GOLD)
    expect((await directReel(GALERI, persona, good)).voiceText).toBe(GALERI_GOLD)
    expect(good).toHaveBeenCalledTimes(1)
    const bad = say(GALERI_BAD)
    await directReel(GALERI, persona, bad)
    expect(bad).toHaveBeenCalledTimes(2)
    expect(bad.mock.calls[1]![1]).toMatch(/DÜZELT:[\s\S]*kundaklama/u)
    const warn = (x: string) => voiceQuality(x, { limit: 860, source: { ...GALERI, category: 'yangin' } }).filter((c) => c.level !== 'ok').map((c) => c.id)
    expect(warn(GALERI_GOLD)).toEqual([])
    expect(warn(GALERI_BAD)).toContain('giris')
  })
  it('beşinci örnek (firari hükümlü): doğru metin değişmez, kısa ve yersiz giriş düzelttirilir', async () => {
    const good = say(KILIS_GOLD)
    expect((await directReel(KILIS, persona, good)).voiceText).toBe(KILIS_GOLD)
    expect(good).toHaveBeenCalledTimes(1)
    const bad = say(KILIS_BAD)
    expect(sentencesOf((await directReel(KILIS, persona, bad)).voiceText)[0]).toMatch(/Kilis.*yakalandı\.$/u)
    expect(bad).toHaveBeenCalledTimes(2)
    const warn = (x: string) => voiceQuality(x, { limit: 860, source: { ...KILIS, category: 'asayis' } }).filter((c) => c.level !== 'ok').map((c) => c.id)
    expect(warn(KILIS_GOLD)).toEqual([])
    expect(warn(KILIS_BAD)).toContain('giris')
  })
  it('altıncı örnek (cezaevi firarisi): yalnız baş harfli ad okunmaz, gerisi değişmez', async () => {
    const good = say(KUSADASI_GOLD)
    expect((await directReel(KUSADASI, persona, good)).voiceText).toBe(KUSADASI_GOLD.replace('firari E.E.’nin', 'firarinin'))
    expect(good).toHaveBeenCalledTimes(1)
    const bad = say(KUSADASI_BAD)
    await directReel(KUSADASI, persona, bad)
    expect(bad).toHaveBeenCalledTimes(2)
    expect(bad.mock.calls[1]![1]).toMatch(/DÜZELT:[\s\S]*giriş haberi sunmuyor/u)
  })
  it('yedinci örnek (turizm ödülü): doğru metin değişmez, kopuk metin düzelttirilir', async () => {
    const good = say(JOLLY_GOLD)
    expect((await directReel(JOLLY, persona, good)).voiceText).toBe(JOLLY_GOLD)
    expect(good).toHaveBeenCalledTimes(1)
    const bad = say(JOLLY_BAD)
    await directReel(JOLLY, persona, bad)
    expect(bad).toHaveBeenCalledTimes(2)
    expect(bad.mock.calls[1]![1]).toMatch(/DÜZELT:[\s\S]*giriş haberi tam söylemiyor/u)
    const warn = (x: string) => voiceQuality(x, { limit: 860, source: { ...JOLLY, place: null, category: 'turizm' } }).filter((c) => c.level !== 'ok').map((c) => c.id)
    expect(warn(JOLLY_GOLD)).toEqual([])
    expect(warn(JOLLY_BAD)).toContain('giris')
  })
  it('sekizinci örnek (zam haberi): izleyiciyle konuşan metin değişmez, düz metin düzelttirilir', async () => {
    const good = say(ZAM_GOLD)
    expect((await directReel(ZAM, persona, good)).voiceText).toBe(called(ZAM_GOLD))
    expect(good).toHaveBeenCalledTimes(1)
    const bad = say(ZAM_BAD)
    await directReel(ZAM, persona, bad)
    expect(bad).toHaveBeenCalledTimes(2)
    expect(bad.mock.calls[1]![1]).toMatch(/DÜZELT:[\s\S]*izleyiciyle konuşmuyor/u)
    const warn = (x: string) => voiceQuality(x, { limit: 860, source: { ...ZAM, place: null, category: 'ekonomi' } }).filter((c) => c.level !== 'ok').map((c) => c.id)
    expect(warn(ZAM_GOLD)).toEqual([])
    expect(warn(ZAM_BAD)).toContain('giris')
    const k = (title: string) => flowKind({ title, summary: title, body: title, categoryId: 'ekonomi' })
    expect(k('Şirket yeni fabrika için zaman planını açıkladı')).toBe('general')
    expect(k('Emekli maaşlarına zam oranı belli oldu')).toBe('pocket')
  })
  it('dokuzuncu örnek (deprem bilançosu): doğru metin değişmez; can kaybı varsa bu anlatım kullanılmaz', async () => {
    const good = say(MURADIYE_GOLD)
    // rakamlar okununca 860'ı aşar (1 Oca 2027 standardı sesteki uzunluğa bakar); geniş sınırda metin değişmez, noktalı virgül yok
    expect((await directReel({ ...MURADIYE, voice: wide }, persona, good)).voiceText).toBe(MURADIYE_GOLD.replace('ekip;', 'ekip,'))
    expect(good).toHaveBeenCalledTimes(1)
    const bad = say(MURADIYE_BAD)
    await directReel(MURADIYE, persona, bad)
    expect(bad).toHaveBeenCalledTimes(2)
    expect(bad.mock.calls[1]![1]).toMatch(/DÜZELT:[\s\S]*giriş afeti ve bilançosunu söylemiyor/u)
    const warn = (x: string) => voiceQuality(x, { limit: 900, source: { ...MURADIYE, category: 'gundem' } }).filter((c) => c.level !== 'ok').map((c) => c.id)
    expect(warn(MURADIYE_GOLD)).not.toContain('giris')
    expect(warn(MURADIYE_BAD)).toContain('giris')
    expect(flowKind({ ...MURADIYE, body: `${MURADIYE.body} Depremlerde can kaybı ya da yaralanma yaşanmadı.` })).toBe('disaster')
    expect(flowKind({ ...MURADIYE, body: `${MURADIYE.body} Depremde 3 kişi hayatını kaybetti.` })).not.toBe('disaster')
  })
  it('onuncu örnek (siyasi konuşma): doğru metin değişmez, «söyledi, belirtti» dizisi düzelttirilir', async () => {
    const good = say(IZMIR_GOLD)
    expect((await directReel(IZMIR, persona, good)).voiceText).toBe(called(IZMIR_GOLD))
    expect(good).toHaveBeenCalledTimes(1)
    const bad = say(IZMIR_BAD)
    await directReel(IZMIR, persona, bad)
    expect(bad).toHaveBeenCalledTimes(2)
    expect(bad.mock.calls[1]![1]).toMatch(/DÜZELT:[\s\S]*söyledi, belirtti, açıkladı/u)
    const warn = (x: string) => voiceQuality(x, { limit: 860, source: { ...IZMIR, category: 'siyaset' } }).filter((c) => c.level !== 'ok').map((c) => c.id)
    expect(warn(IZMIR_GOLD)).toEqual([])
    expect(warn(IZMIR_BAD)).toContain('giris')
  })
  it('on birinci örnek (duran yatırım): doğru metin değişmez, evrak dili düzelttirilir', async () => {
    const good = say(GAZIPASA_GOLD)
    expect((await directReel(GAZIPASA, persona, good)).voiceText).toBe(GAZIPASA_GOLD)
    expect(good).toHaveBeenCalledTimes(1)
    const bad = say(GAZIPASA_BAD)
    await directReel(GAZIPASA, persona, bad)
    expect(bad).toHaveBeenCalledTimes(2)
    expect(bad.mock.calls[1]![1]).toMatch(/DÜZELT:[\s\S]*ada, parsel, KAP/u)
    const warn = (x: string) => voiceQuality(x, { limit: 860, source: { ...GAZIPASA, category: 'turizm' } }).filter((c) => c.level !== 'ok').map((c) => c.id)
    expect(warn(GAZIPASA_GOLD)).toEqual([])
    expect(warn(GAZIPASA_BAD)).toContain('giris')
  })
  it('on ikinci, on üçüncü ve on dördüncü örnek (operasyon, dünya): doğru metin değişmez, bozuk metin düzelttirilir', async () => {
    for (const [story, kind, gold, broken] of [[ICKI, 'sweep', ICKI_GOLD, ICKI_BAD], [ISPARTA, 'sweep', ISPARTA_GOLD, ISPARTA_BAD], [HASINA, 'world', HASINA_GOLD, HASINA_BAD]] as const) {
      expect(flowKind(story)).toBe(kind)
      const good = say(gold)
      expect((await directReel(story, persona, good)).voiceText).toBe(gold.replace(';', ','))
      expect(good).toHaveBeenCalledTimes(1)
      const bad = say(broken)
      await directReel(story, persona, bad)
      expect(bad).toHaveBeenCalledTimes(2)
    }
  })
  it('on beşinci örnek (spor, kulüp paylaşımı): doğru metin tek çağrıda kabul edilir', async () => {
    expect(flowKind(KULUPLER)).toBe('sport')
    expect(directorPrompt(KULUPLER, persona, false).system).toContain('Semtte bir ışık var')
    const good = say(KULUPLER_GOLD)
    const out = (await directReel(KULUPLER, persona, good)).voiceText
    expect(good).toHaveBeenCalledTimes(1)
    expect(out.replace(/["“”]/g, '')).toBe(called(KULUPLER_GOLD).replace(/["“”]/g, ''))
    const bad = say(KULUPLER_BAD)
    await directReel(KULUPLER, persona, bad)
    expect(bad).toHaveBeenCalledTimes(2)
  })
  it('on altıncı örnek (siyasi konuşma): doğru metin değişmez, bozuk metin düzelttirilir', async () => {
    expect(flowKind(KIRSEHIR)).toBe('speech')
    // başlık konuşanın adıyla değil sözüyle kurulsa da konuşma haberidir
    expect(flowKind({ ...KIRSEHIR, title: "Özel'e göre Yeni Parti keyiften değil, zorunluluktan kuruldu" })).toBe('speech')
    const good = say(KIRSEHIR_GOLD)
    expect((await directReel(KIRSEHIR, persona, good)).voiceText).toBe(called(KIRSEHIR_GOLD))
    expect(good).toHaveBeenCalledTimes(1)
    const bad = say(KIRSEHIR_BAD)
    await directReel(KIRSEHIR, persona, bad)
    expect(bad).toHaveBeenCalledTimes(2)
  })
  it('on yedinci örnek (kaza sonucu ölüm): hangi kategoride olursa olsun doğru metin geçer, bozuk metin düzelttirilir', async () => {
    for (const categoryId of ['yerel-asayis', 'asayis', 'yerel', 'gundem', 'son-dakika', 'vefat', 'yasam']) {
      const story = { ...CIDE, categoryId }
      const good = say(CIDE_GOLD)
      expect((await directReel(story, persona, good)).voiceText, categoryId).toBe(CIDE_GOLD)
      expect(good).toHaveBeenCalledTimes(1)
      const bad = say(CIDE_BAD)
      await directReel(story, persona, bad)
      expect(bad, categoryId).toHaveBeenCalledTimes(2)
    }
  })
  it('on sekizinci örnek (turizm listesi): doğru metin geçer; «Muğla’nın bu ilçesi» ve girişi yineleyen kapanış düzelttirilir', async () => {
    for (const categoryId of ['turizm', 'yerel', 'ekonomi']) {
      const story = { ...BODRUM, categoryId }
      expect(flowKind(story), categoryId).toBe('travel')
      const good = say(BODRUM_GOLD)
      expect((await directReel(story, persona, good)).voiceText).toBe(categoryId === 'ekonomi' ? called(BODRUM_GOLD) : BODRUM_GOLD)
      expect(good).toHaveBeenCalledTimes(1)
      const bad = say(BODRUM_BAD)
      await directReel(story, persona, bad)
      expect(bad).toHaveBeenCalledTimes(2)
      const ask = String((bad.mock.calls as unknown[][])[1]?.[1])
      expect(ask).toContain("Muğla'nın bu ilçesi")
      expect(ask).not.toContain('2027 listesinde yer alıyor')
    }
  })
  it('on dokuzuncu örnek (siyasi suçlama): karar haberi değil konuşma haberi sayılır; öznesiz giriş düzelttirilir', async () => {
    for (const categoryId of ['siyaset', 'gundem', 'yerel']) {
      const story = { ...ADANA, categoryId }
      expect(flowKind(story), categoryId).toBe('speech')
      const good = say(ADANA_GOLD)
      expect((await directReel(story, persona, good)).voiceText).toBe(ADANA_GOLD)
      expect(good).toHaveBeenCalledTimes(1)
      const bad = say(ADANA_BAD)
      await directReel(story, persona, bad)
      expect(bad).toHaveBeenCalledTimes(2)
    }
    expect(flowKind({ ...ADANA, title: 'Eski başkana 5 yıl hapis cezası verildi' })).not.toBe('speech')
  })
  it('yirminci örnek (başarılı ameliyat): doğru metin geçer, anlaşılmaz terim ve resmî kapanış düzelttirilir', async () => {
    for (const categoryId of ['saglik', 'dunya', 'teknoloji']) {
      const story = { ...TORINO, categoryId }
      expect(flowKind(story), categoryId).toBe('medical')
      const good = say(TORINO_GOLD)
      expect((await directReel(story, persona, good)).voiceText).toBe(categoryId === 'teknoloji' ? called(TORINO_GOLD) : TORINO_GOLD)
      expect(good).toHaveBeenCalledTimes(1)
      const bad = say(TORINO_BAD)
      await directReel(story, persona, bad)
      expect(bad).toHaveBeenCalledTimes(2)
      expect(String((bad.mock.calls as unknown[][])[1]?.[1])).toContain('"malformasyonu" sözcüğünü')
    }
    expect(flowKind({ ...TORINO, title: 'Hatalı ameliyat iddiasına soruşturma' })).not.toBe('medical')
  })
  it('yirmi birinci örnek (siyasi tepki): tahliye haberi değil tepki haberi olarak anlatılır', async () => {
    for (const categoryId of ['siyaset', 'gundem']) {
      const story = { ...ERBAKAN, categoryId }
      expect(flowKind(story), categoryId).toBe('speech')
      const good = say(ERBAKAN_GOLD)
      expect((await directReel(story, persona, good)).voiceText).toBe(called(ERBAKAN_GOLD.replace(';', ',')))
      expect(good).toHaveBeenCalledTimes(1)
      const bad = say(ERBAKAN_BAD)
      await directReel(story, persona, bad)
      expect(String((bad.mock.calls as unknown[][])[1]?.[1])).toContain('asıl haber yan cümlede')
    }
  })
  it('yirmi ikinci örnek (insan hikâyesi): doğru metin geçer; «Bölgede» diye açılan metin düzelttirilir', async () => {
    for (const categoryId of ['saglik', 'yerel', 'gundem', 'yasam', 'egitim']) {
      const story = { ...YAKUT, categoryId }
      expect(flowKind(story), categoryId).toBe('human')
      const good = say(YAKUT_GOLD)
      // noktalı virgül ses için virgül olur
      expect((await directReel(story, persona, good)).voiceText, categoryId).toBe(YAKUT_GOLD.replace(';', ','))
      expect(good).toHaveBeenCalledTimes(1)
      const bad = say(YAKUT_BAD)
      await directReel(story, persona, bad)
      expect(String((bad.mock.calls as unknown[][])[1]?.[1])).toContain('neresi olduğunu söylemiyor')
    }
    expect(flowKind({ ...YAKUT, title: 'Hemşire hastanede saldırıya uğradı' })).not.toBe('human')
    expect(flowKind({ ...YAKUT, title: 'Öğretmenler ocakta zam bekliyor', categoryId: 'ekonomi' })).not.toBe('human')
  })
  it('her kategori akan anlatımla yazılır; doğruluk denetimleri örneksiz türlerde sürer', () => {
    const k = (title: string, categoryId: string) => ({ title, summary: title, body: title, categoryId, categoryLabel: categoryId })
    for (const c of Object.keys(VOICE_CATEGORIES).filter((c) => c !== 'astroloji')) expect(flowKind({ ...k('Kentte yeni bir gelişme yaşandı', 'gundem'), voiceCategory: c as never }), c).not.toBeNull()
    expect(flowKind(k('Galatasaray, Rizespor deplasmanından 3 puanla döndü', 'spor'))).toBe('sport')
    expect(flowKind(k('Ünlü oyuncu sette evlilik teklifi aldı', 'magazin'))).toBe('show')
    // burç yorumu haber değildir, kendi talimatıyla yazılır
    expect(flowKind({ ...k('Koç burcu bugün', 'astroloji') })).toBeNull()
    const court = k('Eşini öldüren sanığa müebbet hapis cezası verildi', 'asayis')
    expect(flowKind(court)).toBe('followup')
    expect(isStoryFlow(court)).toBe(false)
  })
  it('soruşturma anlatımı yalnız kişilerin tahliye / tutuklama haberinde', () => {
    const k = (title: string, body = 'Soruşturmada tutuklanan kişi.') => flowKind({ title, summary: body, body, categoryId: 'gundem' })
    expect(k('Eski başkan ev hapsiyle tahliye edildi')).toBe('dossier')
    expect(k('Bina yangını: 40 kişi tahliye edildi')).toBe('incident')
    expect(k('Bakan yeni bütçeyi açıkladı')).toBe('general')
    expect(k('Eski başkana 5 yıl hapis cezası')).not.toBe('dossier')
  })
  it('talimat akıcı anlatımı ister; çelişen kısa kanca kuralları verilmez', () => {
    const p = directorPrompt({ ...MARDIN, history: before(1) }, persona, false)
    const all = `${p.system}\n${p.user}`
    expect(all).toContain('AKAN OLAY ANLATIMI')
    for (const old of ['İLK 3 SANİYE KURALI', 'CÜMLEDE TEK BİLGİ', 'ÖNCE KANCA', 'Cümleler 8-18 sözcük', 'Eski olayı yeniden anlatma', 'ayrıntısı (skor, sayı, saat, olay anı) yeniden anlatılmaz']) expect(all).not.toContain(old)
  })
  it('dava haberi, eski olay ve spor örnekli anlatıma girmez, kendi anlatımıyla yazılır', () => {
    for (const x of [
      { ...MARDIN, title: 'Eşini öldüren sanığa müebbet hapis cezası verildi', sourceTitle: null },
      { ...MARDIN, title: '15 yıl önce kaybolan kadının soruşturmasında zanlı tutuklandı', sourceTitle: null },
      { ...MARDIN, title: 'Takım kupayı kazandı', sourceTitle: null, summary: 'Takım kupayı kazandı.', body: 'Takım kupayı kazandı.', categoryId: 'spor', categoryLabel: 'Spor' },
      { ...MARDIN, history: before(90) },
    ]) {
      expect(isStoryFlow(x)).toBe(false)
      expect(directorPrompt(x, persona, false).system).toMatch(/DAVA VE GELİŞME HABERİ|SPOR HABERİ/u)
      expect(directorPrompt(x, persona, false).system).not.toMatch(/Her cümlede bir ana bilgi|GEÇMİŞİN ZAMAN EKİ/u)
    }
  })
  it('düz haberde kategorinin kendi sınırları talimatta kalır', () => {
    const p = directorPrompt({ ...JOLLY, categoryId: 'saglik', structure: 'SAĞLIK ANLATIMI: korku dili yok' }, persona, false).system
    expect(p).toContain('AKICI HABER ANLATIMI')
    expect(p).toContain('SAĞLIK ANLATIMI: korku dili yok')
  })
  it('ekrandaki denetim: doğru metne uyarı yok, bozuk metin uyarılır', () => {
    const warn = (t: string) => voiceQuality(t, { limit: 1100, source: { ...MARDIN, category: 'asayis' } }).filter((c) => c.level !== 'ok').map((c) => c.id)
    expect(warn(GOLD)).toEqual([])
    expect(warn(BAD)).toEqual(expect.arrayContaining(['dil', 'tekrar']))
  })
})

describe('«-mıştı» yalnız gerçekten eski olayda kalır', () => {
  const t = 'Eşini öldüren zanlı tutuklandı'
  it('kaynakta geçen ilgisiz bir yıl düzeltmeyi kapatmaz', () => {
    const src = "Zanlı eşine çarptı. Çiftin 2021'de boşandığı öğrenildi."
    expect(freshTense(['Esra Özkan olay yerinde hayatını kaybetmişti.'], t, src)).toEqual(['Esra Özkan olay yerinde hayatını kaybetti.'])
    expect(freshTense(["Çiftin 2021'de boşandığı öğrenilmişti."], t, src)).toEqual(["Çiftin 2021'de boşandığı öğrenildi."])
  })
  it('olayın kendisi eskiyse kalır', () => {
    const s = ['Şüpheli kadını bıçaklamıştı.']
    expect(freshTense(s, t, "Kadın 2011'de öldürüldü. Zanlı bugün tutuklandı.")).toEqual(s)
  })
  it('«önce … sonra …» sıralaması geçmiş sayılmaz; «bir süre önce» sayılır', () => {
    expect(freshTense(["Esra Özkan'a önce aracıyla çarpmış, ardından bıçakla saldırmıştı."], t, 'Zanlı saldırdı.')).toEqual(["Esra Özkan'a önce aracıyla çarptı, ardından bıçakla saldırdı."])
    const s = ['Genç kadın bir süre önce ailesinin yanına dönmüştü.']
    expect(freshTense(s, t, 'Zanlı saldırdı.')).toEqual(s)
  })
})

describe('unvan koruması', () => {
  it('kurum adındaki «ve»den sonra ikinci kez «eski» eklemez; eksikse ekler', () => {
    const src = 'Eski Tarım ve Orman Bakan Yardımcısı Mustafa Aksu tahliye edildi.'
    const t = 'Dosyada eski Tarım ve Orman Bakan Yardımcısı Mustafa Aksu tahliye edildi.'
    expect(guardRoles(t, src).text).toBe(t)
    expect(guardRoles('Dün Orman Bakan Yardımcısı Mustafa Aksu tahliye edildi.', src).text).toContain('eski Orman Bakan Yardımcısı')
  })
})

describe('29 Ara 2026 örnekleri tam zincirden geçer', () => {
  it.each([
    ['yıldırım', SEMDINLI, SEMDINLI_GOLD, SEMDINLI_BAD],
    ['kaçış', SANCAKTEPE, SANCAKTEPE_GOLD, SANCAKTEPE_BAD],
    ['kavga', SIVEREK, SIVEREK_GOLD, SIVEREK_BAD],
    ['karar ve duyuru', BASKALE, BASKALE_GOLD, BASKALE_BAD],
  ])('%s: doğru metin değişmez, bozuk metin düzelttirilir', async (_, news, gold, bad) => {
    const good = say(gold)
    expect((await directReel({ ...news, voice: wide }, persona, good)).voiceText).toBe(gold)
    expect(good).toHaveBeenCalledTimes(1)
    const wrong = say(bad)
    await directReel({ ...news, voice: wide }, persona, wrong)
    expect(wrong).toHaveBeenCalledTimes(2)
  })
})
