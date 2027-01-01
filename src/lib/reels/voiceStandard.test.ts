/** TTS & REELS METİN STANDARDI (kullanıcının PDF talimatı, 1 Oca 2027): seste rakam, plaka ve kısaltma kalmaz; ekranda rakam kalır. */
import { describe, expect, it, vi } from 'vitest'
import { dropPlates, spokenWording, toSpokenTurkish } from './ttsNormalize'
import { closeWithCall, overLimit, retryForLimit, sanitizeVoiceScript, toneSafe } from './voiceEditor/guard'
import { directReel, directorPrompt, sentencesOf, type DirectorInput } from './director'
import { DEFAULT_PERSONAS } from './personas'
import { routeVoiceProfile } from './voiceEditor/profileRouter'

const say = (s: string) => toSpokenTurkish(s)

describe('sıfır rakam: okunuş', () => {
  it.each([
    ['28 kişi', 'yirmi sekiz kişi.'],
    ['173,27 puan', 'yüz yetmiş üç virgül yirmi yedi puan.'],
    ['1.325 konut', 'bin üç yüz yirmi beş konut.'],
    ['2027 yılında', 'iki bin yirmi yedi yılında.'],
    ['17.00', 'akşam saat beş.'],
    ['01.10', 'gece saat bir on.'],
    ['23.30', 'gece on bir otuz.'],
    ['11.00', 'sabah saat on bir.'],
    ['75 TL', 'yetmiş beş lira.'],
    ['28 milyon €', 'yirmi sekiz milyon avro.'],
    ['%10', 'yüzde on.'],
    ['DNA', 'De Ne A.'],
    ['AVM', 'A Ve Me.'],
    ['TV', 'Ti Vi.'],
    ['AFAD', 'Afad.'],
    ['TOKİ', 'Toki.'],
    ['TEİAŞ', 'Teiaş.'],
    ['DEDAŞ', 'Dedaş.'],
    ['BEDAŞ', 'Bedaş.'],
    ['SGK', 'Sosyal Güvenlik Kurumu.'],
    ['Enerjisa A.Ş.', 'Enerjisa Anonim Şirketi.'],
    ['ALO 186', 'Alo Yüz Seksen Altı.'],
    ['Öz Orman-İş', 'Öz Orman İş.'],
    ['Diyarbakır-4', 'Diyarbakır Dört.'],
  ])('%s → %s', (a, b) => expect(say(a)).toBe(b))

  it('ekler okunuşa uyar', () => {
    expect(say("SGK'ya borcu var")).toBe('Sosyal Güvenlik Kurumuna borcu var.')
    expect(say("SGK'nın açıklaması")).toBe('Sosyal Güvenlik Kurumunun açıklaması.')
    expect(say("SGK'dan ve SGK'da")).toBe('Sosyal Güvenlik Kurumundan ve Sosyal Güvenlik Kurumunda.')
    expect(say("Enerjisa A.Ş.'ye ödendi")).toBe('Enerjisa Anonim Şirketine ödendi.')
    expect(say("AVM'de yangın")).toBe('A Ve Mede yangın.')
  })

  it('saat: günün bölümü metinde varsa yinelenmez, aralık ve süre saate çevrilmez', () => {
    expect(say("Maç saat 20.45'te başlıyor")).toBe('Maç akşam saat sekiz kırk beşte başlıyor.')
    expect(say("Saat 17.00'de başladı")).toBe('Akşam saat beşte başladı.')
    expect(say("Dün akşam saat 19.30'da")).toBe('Dün akşam saat yedi otuzda.')
    expect(say('Kesinti 09.00 ile 17.00 arasında')).toBe('Kesinti dokuz ile on yedi arasında.')
    expect(say('Yarışı 10.45 saniyede bitirdi')).not.toMatch(/saat|sabah/)
  })

  it('onaylanan metne (exact) sözcük eklenmez ama rakam da kalmaz', () => {
    const out = toSpokenTurkish("Yangın saat 17.00'de çıktı.", null, { exact: true })
    expect(out).toBe('Yangın saat on yedide çıktı.')
    // ekranda gösterilip onaylanan «akşam saat 17.00» on ikilik saatle okunur
    expect(toSpokenTurkish(spokenWording("Yangın saat 17.00'de çıktı."), null, { exact: true })).toBe('Yangın akşam saat beşte çıktı.')
  })

  it('hiçbir biçim rakam bırakmaz', () => {
    for (const s of ['TV8 ekranında', 'A101 ve B12 vitamini', '192.168.1.1 adresi', 'Boeing 737-800', 'KOVID-19', '0 (212) 555 12 34', 'Mp3 ve h264', '4x4 araç', '12/B numara', '3. Lig 2-1']) {
      expect(say(s), s).not.toMatch(/\d/)
    }
  })

  it('yönerge, Markdown ve sembol okunmaz', () => {
    expect(say('[Müzik] **Bursa** haberi (Vurgulu) sürüyor')).toBe('Bursa haberi sürüyor.')
  })
})

describe('plaka', () => {
  it.each([
    ['34 GAR 334 plakalı otomobil devrildi.', 'Otomobil devrildi.'],
    ['Sürücü, 16 S 6505 plakalı midibüsle kaçtı.', 'Sürücü, midibüsle kaçtı.'],
    ['Polis, otomobili (34 GAR 334) durdurdu.', 'Polis, otomobili durdurdu.'],
    ["Ekipler 34 GAR 334'ü durdurdu.", 'Ekipler aracı durdurdu.'],
    ['Plakası 34 GAR 334 olan araç bulundu.', 'Araç bulundu.'],
  ])('%s → %s', (a, b) => expect(dropPlates(a)).toBe(b))
  it('plaka olmayan sayı ve kısaltma kalır', () => {
    for (const s of ['Mecliste 12 CHP 45 MHP milletvekili var.', 'Operasyonda 25 TIR 300 ton yük taşıdı.', 'Borç 20 TL 500 kuruş değil.', 'Uçak 34 kişi taşıdı.']) expect(dropPlates(s)).toBe(s)
  })
})

describe('koruma katmanı', () => {
  it('başlık etiketi, sayaç, emoji, etiket, yönerge ve Markdown temizlenir', () => {
    expect(sanitizeVoiceScript('## Seslendirme metni: **Bursa\'da** yangın çıktı! 🔥 [Müzik] Ekipler (vurgulu) müdahale etti. #sondakika (742 karakter)')).toBe("Bursa'da yangın çıktı! Ekipler müdahale etti.")
  })
  it('haberin kendi parantezi ve rakamı kalır', () => {
    const s = 'Ahmet Kaya (28) 75 TL ödedi.'
    expect(sanitizeVoiceScript(s)).toBe(s)
  })
  it('ölüm haberinde ünlem noktaya döner, etkileşim çağrısı çıkar', () => {
    expect(toneSafe('Kazada 2 kişi hayatını kaybetti! Ekipler yetişti!! Yorumlarda buluşalım!', true)).toBe('Kazada 2 kişi hayatını kaybetti. Ekipler yetişti.')
    expect(toneSafe('Galatasaray kazandı! Ne dersiniz?', false)).toBe('Galatasaray kazandı! Ne dersiniz?')
  })
  it('sınır, sesin okuyacağı uzunluğa göre ölçülür', () => {
    const digits = 'Fiyat 1.325.750 lira oldu. '.repeat(20).trim()
    expect(digits.length).toBeLessThan(860)
    expect(overLimit(digits, 860)).toBe(true)
    expect(overLimit('Kısa metin.', 860)).toBe(false)
  })
  it('yeniden yazdırma isteği talimattaki sözle gider', () => {
    expect(retryForLimit(860)).toBe('Metin 860 karakteri aştı, hiçbir kuralı bozmadan ve anlamı koruyarak 800 karakterin altına indir')
  })
  it('çağrı yalnız soruyla biten metne eklenir', () => {
    expect(closeWithCall('Maç bitti. Sizce kim kazanır?', 860)).toBe('Maç bitti. Sizce kim kazanır? Yorumlarda buluşalım!')
    expect(closeWithCall('Maç bitti.', 860)).toBe('Maç bitti.')
    expect(closeWithCall('Maç bitti. Sizce kim kazanır?', 30)).toBe('Maç bitti. Sizce kim kazanır?')
  })
  it('üç noktadan sonra küçük harfle süren cümle bölünmez', () => {
    expect(sentencesOf('Ekipler kapıyı açtı... ve çocuğu buldu. Sevinç yaşandı.')).toEqual(['Ekipler kapıyı açtı... ve çocuğu buldu.', 'Sevinç yaşandı.'])
  })
})

const persona = DEFAULT_PERSONAS[0]!
const FATAL: DirectorInput = {
  title: "Bursa'da otomobil TIR'a çarptı: 2 ölü, 1 yaralı",
  summary: "Bursa'nın İnegöl ilçesinde 34 GAR 334 plakalı otomobilin TIR'a çarptığı kazada 2 kişi hayatını kaybetti, 1 kişi yaralandı.",
  body: "Kaza, saat 17.00 sıralarında Bursa-Ankara kara yolunda meydana geldi. M.İ. (28) idaresindeki 34 GAR 334 plakalı otomobil, park halindeki TIR'a arkadan çarptı. Sürücü M.İ. ile yanındaki Ayşe Kaya (31) olay yerinde hayatını kaybetti. Yaralanan Z.E. (24), İnegöl Devlet Hastanesi'ne kaldırıldı.",
  categoryId: 'asayis', categoryLabel: 'Asayiş', place: 'Bursa',
}
const SPORT: DirectorInput = {
  title: "Galatasaray, Trabzonspor'u 3-1 yendi",
  summary: "Galatasaray, sahasında Trabzonspor'u 3-1 yenerek puanını 42'ye çıkardı.",
  body: "Maç saat 20.45'te başladı. Galatasaray 12. dakikada Osimhen ile öne geçti. Trabzonspor 40. dakikada beraberliği yakaladı. İkinci yarıda Icardi iki gol attı ve karşılaşma 3-1 bitti. Galatasaray puanını 42'ye yükseltti. Karşılaşmayı 50 bin taraftar izledi.",
  categoryId: 'spor', categoryLabel: 'Spor', place: 'İstanbul',
}
const reply = (script: string) => JSON.stringify({ style: 'haber', script })
const CLEAN = (t: string) => {
  const voice = say(t)
  expect(t.length).toBeLessThanOrEqual(860)
  expect(voice.length).toBeLessThanOrEqual(860)
  expect(voice).not.toMatch(/\d/)
  expect(voice).not.toMatch(/GAR|M\.İ|Z\.E|(?<!\p{L})[A-ZÇĞİÖŞÜ]{2,}(?!\p{L})/u)
}

describe('uçtan uca', () => {
  it('ölümlü kaza: ünlem, plaka, baş harf ve çağrı kalmaz', async () => {
    const llm = vi.fn(async () => reply("Bursa'nın İnegöl ilçesinde otomobilin park halindeki TIR'a çarptığı kazada 2 kişi hayatını kaybetti! Kaza, saat 17.00 sıralarında Bursa-Ankara kara yolunda meydana geldi! 28 yaşındaki sürücü M.İ. yönetimindeki 34 GAR 334 plakalı otomobil, park halindeki TIR'a arkadan çarptı. Sürücü ile yanındaki 31 yaşındaki Ayşe Kaya, olay yerinde yaşamını yitirdi. 24 yaşındaki yaralı ise hastaneye kaldırıldı. Yorumlarda buluşalım!"))
    const r = await directReel(FATAL, persona, llm)
    expect(r.voiceText).not.toMatch(/!|Yorumlarda|34 GAR|M\.İ/)
    expect(r.voiceText).toContain('2 kişi hayatını kaybetti')
    CLEAN(r.voiceText)
  })
  it('spor: soru ve çağrıyla biter, ünlem kalır', async () => {
    const llm = vi.fn(async () => reply("Galatasaray, sahasında Trabzonspor'u 3-1 yenerek puanını 42'ye çıkardı! Sarı-kırmızılılar 12. dakikada Osimhen ile öne geçti, Trabzonspor 40. dakikada beraberliği yakaladı. İkinci yarıda sahneye çıkan Icardi, attığı iki golle maçı kopardı! Karşılaşmayı 50 bin taraftar izledi. Peki sizce Galatasaray bu sezon şampiyon olur mu?"))
    const r = await directReel(SPORT, persona, llm)
    expect(r.voiceText).toMatch(/\? Yorumlarda buluşalım!$/)
    expect(r.voiceText).toContain('çıkardı!')
    CLEAN(r.voiceText)
  })
  it('toplu videoda çağrı eklenmez', async () => {
    const llm = vi.fn(async () => reply("Galatasaray, sahasında Trabzonspor'u 3-1 yenerek puanını 42'ye çıkardı! Osimhen 12. dakikada takımını öne geçirdi, Trabzonspor 40. dakikada beraberliği yakaladı. İkinci yarıda Icardi iki gol attı. Karşılaşmayı 50 bin taraftar izledi. Peki sizce Galatasaray şampiyon olur mu?"))
    expect((await directReel({ ...SPORT, call: false }, persona, llm)).voiceText).not.toContain('Yorumlarda')
  })
  it('sınırı aşan metin bir kez yeniden yazdırılır; yine aşarsa kod kısaltır', async () => {
    const long = `${FATAL.summary.replace('34 GAR 334 plakalı ', '')} ${Array.from({ length: 12 }, (_, k) => `Kazanın ${['ilk', 'ikinci', 'üçüncü', 'dördüncü', 'beşinci', 'altıncı', 'yedinci', 'sekizinci', 'dokuzuncu', 'onuncu', 'son', 'ek'][k]} ayrıntısını ${['polis', 'jandarma', 'itfaiye', 'doktor', 'savcı', 'vali', 'kaymakam', 'muhtar', 'tanık', 'sürücü', 'yolcu', 'esnaf'][k]} ekipleri bölgede uzun süre tek tek inceledi.`).join(' ')}`
    const llm = vi.fn(async (_s: string, _u: string) => reply(long))
    const r = await directReel(FATAL, persona, llm)
    expect(llm.mock.calls.length).toBeGreaterThanOrEqual(2)
    expect(llm.mock.calls[1]![1]).toContain(retryForLimit(860))
    CLEAN(r.voiceText)
  })
  it('istem standardı bütün anlatım yollarında taşır', () => {
    for (const i of [FATAL, SPORT, { ...SPORT, title: 'Mecliste yeni düzenleme', summary: 'Düzenleme görüşüldü.', categoryId: 'siyaset', categoryLabel: 'Siyaset' }]) {
      const { system } = directorPrompt(i, persona, false)
      for (const x of ['550-780', 'PLAKA', 'NEFES VE GERİLİM', 'TEMİZ ÇIKTI']) expect(system).toContain(x)
    }
    expect(directorPrompt(FATAL, persona, false).system).toContain('KESİNLİKLE ünlem')
    expect(directorPrompt(SPORT, persona, false).system).toContain('Yorumlarda buluşalım!')
  })
})

describe('yaralanmalı kaza ile ölümlü kaza ayrılır', () => {
  const route = (title: string) => routeVoiceProfile({ categoryId: 'yerel', title, summary: title, body: title })
  it('can kaybı yoksa ünlem kullanılabilir, varsa kullanılamaz', () => {
    expect(route('Bolu’da zincirleme trafik kazasında 9 kişi yaralandı')).toMatchObject({ profile: 'TRAFFIC_SEVERE', grave: false })
    expect(route('Bolu’da zincirleme trafik kazasında 2 kişi hayatını kaybetti, 9 kişi yaralandı')).toMatchObject({ profile: 'TRAFFIC_SEVERE', grave: true })
  })
})
