/** NAHABER VOICE EDITOR kabul testleri (22 Ara 2026 talimatı, bölüm 5-11) */
import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
import { directorPrompt, directReel, sentencesOf, shortenToLimit, type DirectorInput } from '../director'
import { approvalDraft } from '../approvalDraft'
import { toSpokenTurkish, spokenWording } from '../ttsNormalize'
import { voiceTextProblem } from '../voiceTextRules'
import { newsVoiceRules } from '@/services/newsroom/video/videoScriptGenerator'
import { classifySensitivity } from '@/lib/social/sensitiveNews'
import { toneForNews } from '../voiceTones'
import { cleanForVoice, graphicWord, softenVoiceLanguage } from './language'
import { VOICE_CATEGORIES, VOICE_OPTIONS_DEFAULT, VOICE_STYLE_IDS, VOICE_STYLES, detectVoiceCategory, parseVoiceAction, parseVoiceOptions, voiceLimit } from './options'
import { voiceEditorBase } from './prompt'
import { voiceQuality } from './quality'
import { SCENARIOS, type Scenario } from './scenarios.fixture'

const persona = { name: 'Ece', title: 'Sunucu', writingStyle: 'sade' } as never
const input = (s: Scenario, o: Partial<DirectorInput> = {}): DirectorInput => ({ title: s.title, summary: s.summary, body: s.body, categoryId: s.categoryId, categoryLabel: s.categoryId, breaking: s.breaking, place: s.place, ...o })
const llmOf = (...texts: string[]) => {
  let n = 0
  const asks: Array<{ system: string; user: string }> = []
  return { asks, llm: async (system: string, user: string) => (asks.push({ system, user }), JSON.stringify({ style: 'haber', script: texts[Math.min(n++, texts.length - 1)] })) }
}
const run = async (s: Scenario, limit: number) => {
  const m = llmOf(s.draft)
  const d = await directReel(input(s, { voice: { ...VOICE_OPTIONS_DEFAULT, limit } }), persona, m.llm)
  return { ...d, text: approvalDraft(d.voiceText, limit, s.title), asks: m.asks }
}

describe(`${SCENARIOS.length} haber senaryosu`, () => {
  it('en az 30 senaryo ve talimattaki 20 kategorinin hepsi var', () => {
    expect(SCENARIOS.length).toBeGreaterThanOrEqual(30)
    const cats = new Set(SCENARIOS.map((s) => s.cat))
    for (const c of ['asayis', 'trafik', 'yangin', 'magazin', 'spor', 'futbol', 'siyaset', 'ekonomi', 'gundem', 'turizm', 'gezi', 'yerel', 'insan', 'saglik', 'teknoloji', 'kultur', 'tarih', 'sondakika', 'afet', 'hava'] as const) expect(cats.has(c), c).toBe(true)
  })
  it.each(SCENARIOS.map((s) => [s.id, s] as const))('%s', async (_id, s) => {
    expect(detectVoiceCategory({ ...s, tone: toneForNews({ ...s, sensitivity: classifySensitivity(s) }) })).toBe(s.cat)
    for (const limit of [200, 500, 860, 1500, 3000]) {
      const r = await run(s, limit)
      expect(r.text.length, `sınır ${limit}`).toBeLessThanOrEqual(limit)
      expect(r.asks.length).toBeLessThanOrEqual(2)
      expect(r.text).toMatch(/[.!?…]$/)
    }
    const r = await run(s, 860)
    expect(r.source).toBe('ai')
    expect(r.text).not.toMatch(/(?<!\p{L})(?:öldü|ölü|ceset|cesed|vahşet|kanlar içinde|kanlı|dehşet|katliam)/iu)
    expect(voiceTextProblem(r.text)).toBeNull()
    const checks = voiceQuality(r.text, { limit: 860, source: { ...s, category: s.cat } })
    expect(checks).toHaveLength(11)
    expect(checks.filter((c) => c.level !== 'ok' && ['sinir', 'dil', 'sadakat', 'grafik', 'kategori', 'tts', 'tekrar', 'tarih'].includes(c.id))).toEqual([])
    // sese giden metin: rakam, simge, biçim işareti kalmaz
    expect(toSpokenTurkish(r.text, null, { exact: true })).not.toMatch(/[\d%*_#<>()[\]]|https?:/u)
  })
})

describe('karakter sınırı', () => {
  const long = SCENARIOS.find((s) => s.draft.length > 860)!
  it('uzun metin sondan kesilmez: giriş ve son durum kalır, dolgu cümle çıkar', () => {
    const t = shortenToLimit(long.draft, 860, long.title)
    const a = sentencesOf(long.draft)
    const b = sentencesOf(t)
    expect(t.length).toBeLessThanOrEqual(860)
    expect(b[0]).toBe(a[0])
    expect(b.at(-1)).toBe(a.at(-1))
    expect(b.every((x) => a.includes(x))).toBe(true)
    expect(t).toContain('47 kişi')
    expect(t).toContain("31'i tutuklandı")
    expect(t).not.toContain('büyük yankı')
  })
  it('sınırın altındaki metne dokunmaz; tek uzun cümle de sınırı aşmaz', () => {
    expect(shortenToLimit('Kısa metin.', 860)).toBe('Kısa metin.')
    const one = `${'çok uzun bir cümle '.repeat(30)}bitti.`
    expect(shortenToLimit(one, 200).length).toBeLessThanOrEqual(200)
  })
  it('sözcük açılımı metni sınırın üstüne taşırsa yeniden kısalır', () => {
    const t = `CHP heyeti görüştü. ${'Görüşmede öneriler tek tek ele alındı. '.repeat(4)}Karar bekleniyor.`
    expect(spokenWording(t).length).toBeGreaterThan(t.length)
    expect(approvalDraft(t, t.length).length).toBeLessThanOrEqual(t.length)
  })
  it('seçenekler güvenli okunur', () => {
    expect([undefined, 'x', 10, 99999, '1500', 733].map(voiceLimit)).toEqual([860, 860, 200, 3000, 1500, 733])
    expect(parseVoiceOptions({ category: '__proto__', style: 'constructor', limit: -1 })).toEqual({ ...VOICE_OPTIONS_DEFAULT, limit: 200 })
    expect(parseVoiceAction('yeniden')).toBeNull()
    expect(parseVoiceAction('kisa')).toBe('kisa')
  })
})

describe('merkezî prompt', () => {
  const s = SCENARIOS[0]!
  it('bütün editörler aynı temel promptla yazar', () => {
    // Güncel asayiş ve kaza haberi kendi talimatıyla yazılır (storyFlow.test.ts)
    const s = SCENARIOS.find((x) => x.categoryId === 'magazin')!
    const base = voiceEditorBase(860)
    // Haber anlatımı storyFlow.ts'te; editörün seçtiği özel tarz (ör. magazin sunucusu) temel promptla yazılır
    expect(directorPrompt(input(s), persona, false).system).toContain('MAGAZİN ANLATIMI (öncelik sırasıyla)')
    expect(directorPrompt(input(s, { voice: { ...VOICE_OPTIONS_DEFAULT, style: 'magazin' } }), persona, false).system.startsWith(base)).toBe(true)
    expect(directorPrompt(input(s), persona, true).system).toContain('üst sınırı 120 karakterdir')
    expect(newsVoiceRules({ title: s.title, summary: s.summary, categoryId: s.categoryId })).toContain(base)
  })
  it('sınır, kategori, tarz ve seçenekler prompta girer', () => {
    const p = directorPrompt(input(s, { body: s.body.repeat(12), voice: { ...VOICE_OPTIONS_DEFAULT, limit: 1500, category: 'tarih', style: 'belgesel', eventDate: false, socialSafe: false, strongLead: false } }), persona, false).system
    expect(p).toContain('üst sınırı 1500 karakterdir')
    expect(p).toContain(VOICE_CATEGORIES.tarih.style)
    expect(p).toContain(VOICE_STYLES.belgesel.rule)
    expect(p).toContain('olay tarihini ayrıca belirtme')
    expect(p).not.toContain('YAYIN DİLİ: "ceset"')
    expect(new Set(VOICE_STYLE_IDS.map((style) => directorPrompt(input(s, { voice: { ...VOICE_OPTIONS_DEFAULT, style } }), persona, false).system)).size).toBe(7)
  })
})

describe('metin işlemleri', () => {
  const s = SCENARIOS.find((x) => x.cat === 'yangin')!
  it('daha kısa: mevcut metin gönderilir, hedef dörtte üçüne iner', async () => {
    const m = llmOf(sentencesOf(s.draft).slice(0, 4).join(' '))
    const d = await directReel(input(s, { action: { id: 'kisa', text: s.draft } }), persona, m.llm)
    expect(m.asks[0]!.user).toContain(`MEVCUT SESLENDİRME METNİ: ${s.draft}`)
    expect(d.source).toBe('ai')
    expect(d.voiceText.length).toBeLessThan(s.draft.length)
  })
  it('alternatif giriş: yalnız ilk cümle değişir', async () => {
    const m = llmOf("Bursa'nın İnegöl ilçesinde gece mesaisi yangınla bölündü! AI kalan cümleleri de değiştirdi.")
    const d = await directReel(input(s, { action: { id: 'giris', text: s.draft } }), persona, m.llm)
    expect(sentencesOf(d.voiceText)[0]).toBe("Bursa'nın İnegöl ilçesinde gece mesaisi yangınla bölündü!")
    expect(sentencesOf(d.voiceText).slice(1)).toEqual(sentencesOf(s.draft).slice(1))
  })
  it('AI yoksa ya da yanıt vermezse sonuç «ai» sayılmaz (servis metni değiştirmeden durur)', async () => {
    const d = await directReel(input(s, { action: { id: 'dogal', text: s.draft } }), persona, async () => { throw new Error('kota') })
    expect(d.source).toBe('rules')
  })
})

describe('yayın dili', () => {
  it.each([
    ['Yaşlı adam evinde ölü bulundu.', 'Yaşlı adam evinde hareketsiz halde bulundu, hayatını kaybettiği belirlendi.'],
    ['Ölü sayısı 5 oldu.', 'Hayatını kaybedenlerin sayısı 5 oldu.'],
    ['Ceset morga kaldırıldı.', 'Cenaze morga kaldırıldı.'],
    ['Kanlı kavga polisi alarma geçirdi.', 'Yaralanmayla sonuçlanan kavga polisi alarma geçirdi.'],
    ['Mahallede vahşet yaşandı.', 'Mahallede üzücü olay yaşandı.'],
    ['Katliam gibi kaza yaşandı.', 'Ağır sonuçları olan kaza yaşandı.'],
    ['Kanlar içinde bulundu.', 'Yaralı halde bulundu.'],
    ['Köpekler sahilde dehşet saçtı.', 'Köpekler sahilde paniğe neden oldu.'],
    ['Sürücü olay yerinde öldü.', 'Sürücü olay yerinde hayatını kaybetti.'],
  ])('%s', (a, b) => expect(spokenWording(softenVoiceLanguage(a))).toBe(b))
  it('ölümle biten kavga «yaralanmayla sonuçlanan» olmaz; suç adı değişmez', () => {
    expect(softenVoiceLanguage('Kanlı kavgada bir kişi hayatını kaybetti.')).toBe('Kavgada bir kişi hayatını kaybetti.')
    expect(softenVoiceLanguage('Şüpheli kasten öldürme suçundan tutuklandı.')).toContain('kasten öldürme')
  })
  it('biçim işaretleri temizlenir', () => {
    expect(cleanForVoice('**Bursa** haberi 🔥 [ayrıntı](https://x.com) <b>sürüyor</b> [2]; bitti .')).toBe('Bursa haberi ayrıntı sürüyor, bitti.')
    expect(graphicWord('Ortalık kan gölüne döndü')).toBe('kan gölüne')
  })
})

describe('sesli okunuş (talimat bölüm 7)', () => {
  it.each([
    ['2.000.000 TL', /iki milyon (?:lira|türk lirası)/i],
    ['%35', /yüzde otuz beş/i],
    ['1,5 yıl', /bir buçuk yıl/i],
    ['03.00', /gece saat üç/i],
    ['Olay saat 03.00\'te oldu.', /gece saat üçte/i],
    ['Dün gece saat 03.00\'te oldu.', /^Dün gece saat üçte/],
    ['Kesinti saat 02.00-06.00 arasında.', /^Kesinti saat/],
    ['21.12.2026', /yirmi bir aralık iki bin yirmi altı/i],
    ['112', /yüz on iki/i],
    ['3-2', /üç iki/i],
  ])('%s', (a, re) => expect(toSpokenTurkish(a).trim()).toMatch(re))
  it('onaylanan metne «gece» eklenmez; taslakta önceden görünür', () => {
    expect(toSpokenTurkish('Yangın saat 03.00\'te çıktı.', null, { exact: true })).not.toMatch(/gece/i)
    expect(approvalDraft('Yangın saat 03.00\'te çıktı.')).toBe('Yangın gece saat 03.00\'te çıktı.')
  })
})

describe('kalite denetimi', () => {
  const s = SCENARIOS[0]!
  const level = (t: string, id: string, limit = 860) => voiceQuality(t, { limit, source: { ...s, category: s.cat } }).find((c) => c.id === id)!.level
  it('kusurları yakalar', () => {
    expect(level('a'.repeat(20) + '.', 'sinir', 10)).toBe('fail')
    expect(level("Afyonkarahisar'da meydana gelen olayda bir kişi hayatını kaybetti.", 'giris')).toBe('warn')
    expect(level("Afyonkarahisar'da 99 kişi yaralandı. Soruşturma sürüyor.", 'sadakat')).toBe('warn')
    expect(level("Afyonkarahisar'da tartışma çıktı. Olayı Vali Kudret Yıldız açıkladı.", 'uydurma')).toBe('warn')
    expect(level("Afyonkarahisar'da tartışma çıktı! Soruşturma sürüyor.", 'kategori')).toBe('warn')
    expect(level("Afyonkarahisar'da tartışma çıktı. Soruşturma sürüyor.", 'tarih')).toBe('warn')
    expect(level("Afyonkarahisar'da ceset bulundu.", 'grafik')).toBe('warn')
  })
})
