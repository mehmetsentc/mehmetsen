import { describe, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
import { buildNewsScript, directorNoteText, directorPrompt, directReel, dropRepeatedSentences, scriptFlaws, scriptProblem, scriptTarget, sentencesOf, sourceNumbers } from './director'
import { newsBodyText } from './reelService'
import { pruneSpokenScript, SPOKEN_SCRIPT_RULES } from './spokenScriptRules'
import { stripSourceNotes } from '@/lib/ai/editorial/newsPresentation'
import { BRIEF_SOURCE_WORDS, sourceLengthRule } from '@/lib/ai/editorial/sourceFidelity'

// 17 Ara 2026, Trakya hesabında paylaşılan video: ara başlıklar cümle gibi okundu, aynı bilgi iki kez söylendi.
const title = "Kapıkule'de 2 araçta 2 ton kum midyesi ele geçirildi"
const summary = "Kapıkule Sınır Kapısı'nda 2 araçta yaklaşık 2 ton kum midyesi ele geçirildi, şüphelilere 2 milyon lira ceza verildi."
const content =
  "Edirne Tarım ve Orman Müdürlüğü su ürünleri kontrol görevlileri, Kapıkule Sınır Kapısı'ndan çıkış yapacak 2 aracı denetledi. Aramada yaklaşık 2 ton kum midyesi ele geçirildi.\n\n" +
  'Araçlara el konuldu\n\nYasa dışı yollarla yurt dışına çıkarılmaya çalışılan kum midyelerine el konuldu. Kaçakçılık şüphelilerine toplam 2 milyon lira idari para cezası uygulandı.\n\n' +
  'Midyeler imha edilecek\n\nEle geçirilen kum midyeleri imha edilmek üzere muhafaza altına alındı.'
const history = "Daha önce paylaştığımız haberler:\n- 9 Aralık 2026: Kapıkule'de 766 kilo kaçak kum midyesine el konuldu"
const body = newsBodyText({ content })
const input = { title, summary, body, history, categoryId: 'yerel-asayis', categoryLabel: 'Asayiş' }
const persona = { name: 'Ece', title: 'Sunucu', writingStyle: 'sade' } as never
const reply = (...scripts: string[]) => {
  const asks: string[] = []
  return { asks, llm: async (_s: string, u: string) => (asks.push(u), JSON.stringify({ style: 'haber', script: scripts[Math.min(asks.length, scripts.length) - 1] })) }
}
const GOOD =
  "Edirne'deki Kapıkule Sınır Kapısı'nda 2 araçta yaklaşık 2 ton kum midyesi ele geçirildi. Tarım ve Orman Müdürlüğü görevlileri, yurt dışına çıkmak isteyen araçları denetledi. " +
  'Kaçak midyelere el konuldu, şüphelilere toplam 2 milyon lira para cezası kesildi. Midyeler imha edilecek.'

describe('ara başlık hiçbir biçimde okunmaz', () => {
  it('düz metin gövde: başlık satırları blok bilgisi olmadan da ayıklanır', () => {
    expect(body).not.toMatch(/Araçlara el konuldu|Midyeler imha edilecek/)
    expect(body).toContain('ele geçirildi. Yasa dışı yollarla')
  })
  it('soru başlığı atılır, liste ve noktasız cümle kalır', () => {
    const t = newsBodyText({ content: 'Giriş cümlesi burada.\n\nBaşvuru nasıl yapılır?\n\nBaşvuru internetten yapılır. Vali şunları söyledi:\n\n- Kimlik belgesi\n- İki fotoğraf' })
    expect(t).toBe('Giriş cümlesi burada. Başvuru internetten yapılır. Vali şunları söyledi. Kimlik belgesi. İki fotoğraf.')
  })
  it('bloklardaki noktalı başlık da atılır; tek satırlık gövde korunur', () => {
    expect(newsBodyText({ content: 'Bir cümle.\n\nKaza anı!\n\nİki cümle.', bodyBlocks: [{ type: 'heading', text: 'Kaza anı!' }] })).toBe('Bir cümle. İki cümle.')
    expect(newsBodyText({ content: 'Yol trafiğe kapatıldı' })).toBe('Yol trafiğe kapatıldı.')
  })
})

describe('yedek metin anlaşılır ve tekrarsız', () => {
  it('midye haberi', () => {
    const s = buildNewsScript(title, summary, body)
    // yedek metin kaynağın cümlelerinden derlenir; «özne geç geliyor» (front) yalnız AI metnine sorulan üslup denetimidir
    expect(scriptFlaws(s).filter((f) => !f.startsWith('front:'))).toEqual([])
    expect(s.match(/el konuldu/g)).toHaveLength(1)
    expect(s.match(/imha/g)).toHaveLength(1)
    expect(s).toMatch(/ele geçirildi.*2 milyon lira.*denetledi.*el konuldu.*imha/)
  })
  it('baş harfli kişi cümleyi koparmaz', () => {
    expect(sentencesOf('Kazada tırı kullanan A.O. (61) yaralandı. Ekipler geldi.')).toHaveLength(2)
    expect(pruneSpokenScript('Kazada tırı kullanan A.O. (61) yaralandı.')).toBe('Kazada tırı kullanan 61 yaşındaki kişi yaralandı.')
    expect(pruneSpokenScript('Polis, Seyithan Ç. (34) ve çoban A.K. ile konuştu.')).toMatch(/^Polis, Seyithan /)
    expect(pruneSpokenScript('İş yerinde çalışan A.T. yaralandı. A.T. tedavinin ardından taburcu edildi.')).toBe('İş yerinde çalışan kişi yaralandı. Bu kişi tedavinin ardından taburcu edildi.')
  })
})

describe('AI metni: denetle, düzelttir, kurtar', () => {
  it('takip haberinde eski olayın tarihi ve sayısı uydurma sayılmaz', async () => {
    const s = `${GOOD} Aynı kapıda 9 Aralık'ta da 766 kilo kaçak midyeye el konulmuştu.`
    const r = reply(s)
    const d = await directReel(input, persona, r.llm)
    expect(d).toMatchObject({ source: 'ai' })
    expect(d.note).toBeUndefined()
    expect(d.voiceText).toContain("9 Aralık'ta")
    expect(r.asks).toHaveLength(1)
  })
  it('eski sayı bugünkü bilgi gibi ya da iki cümlede geçemez', () => {
    const src = `${title} ${summary} ${body}`
    expect(scriptProblem(`${GOOD} Araçlarda 766 kilo midye bulundu.`, src, 860, history)).toBe('old_number_as_new:766')
    expect(scriptProblem(`${GOOD} 9 Aralık'ta da yakalanmıştı. O gün 766 kilo bulunmuştu.`, src, 860, history)).toBe('too_much_history')
    expect(scriptProblem(`${GOOD} Araçlarda 766 kilo midye bulundu.`, src, 860)).toBe('number_not_in_source:766')
  })
  it('sorunlu metin yedeğe düşmeden, neyin yanlış olduğu söylenerek düzelttirilir', async () => {
    const r = reply(GOOD.replace('2 ton', '5 ton'), GOOD)
    const d = await directReel(input, persona, r.llm)
    expect(r.asks).toHaveLength(2)
    expect(r.asks[1]).toContain('"5" sayısı haberde yok')
    expect(d).toMatchObject({ source: 'ai', voiceText: GOOD })
  })
  it('tekrar ve yapışık cümle yakalanır; tekrar eden cümle yapay zekâya sorulmadan çıkar', async () => {
    const rep = `${GOOD} Kaçak midyelere el konuldu.`
    expect(scriptFlaws(rep)[0]).toMatch(/^repeat:/)
    expect(scriptFlaws('Araçlara el konuldu Yasa dışı yollarla çıkarılan midyeler bulundu.')[0]).toMatch(/^glued:/)
    const r = reply(rep)
    const d = await directReel(input, persona, r.llm)
    expect(r.asks).toHaveLength(1) // tekrar yerelde çıkar, ek AI çağrısı yapılmaz (22 Ara 2026)
    expect(d.voiceText).toBe(GOOD)
    expect(dropRepeatedSentences(GOOD)).toBe(GOOD)
  })
  it('giriş cümlesi uydurma sayı taşıyorsa metin kullanılmaz ve kullanıcıya açık not döner', async () => {
    const r = reply(GOOD.replace('2 ton', '5 ton'))
    const d = await directReel(input, persona, r.llm)
    expect(r.asks).toHaveLength(2) // en çok bir ek AI çağrısı
    expect(d).toMatchObject({ source: 'rules', note: 'number_not_in_source:5' })
    expect(directorNoteText(d.note!)).toContain('paylaşmadan önce metni okuyun')
  })
  it('aynı sayının başka yazılışı kabul edilir', () => {
    const n = sourceNumbers("Saat 14.00'te iki araç, 2.000 kişi, 3 bin 250 lira, yirmi beş ekip, 06.12.2026")
    for (const x of ['14', '2', '2000', '3250', '25', '6', '2026']) expect(n.has(x), x).toBe(true)
    expect(n.has('7')).toBe(false)
  })
})

describe('yazım kuralları', () => {
  it('kısa haberde hedef uzunluk küçülür, AI uzatmaya zorlanmaz', () => {
    expect(scriptTarget({ summary, body }).hi).toBeLessThan(480)
    expect(directorPrompt(input, persona, false).system).not.toContain('520-780')
    expect(scriptTarget({ summary, body: 'x'.repeat(2000) })).toMatchObject({ lo: 640, hi: 820 })
    expect(SPOKEN_SCRIPT_RULES).toContain('OLAY ZİNCİRİ')
  })
  it('çok kısa kaynakta ara başlık istenmez', () => {
    expect(sourceLengthRule('kelime '.repeat(BRIEF_SOURCE_WORDS - 1))).toContain('ara başlık YAZMA')
    expect(sourceLengthRule('kelime '.repeat(BRIEF_SOURCE_WORDS + 5))).toContain('1-2 ara başlık')
  })
  it('«kaynakta bilgi yok» notu ve boş kalan başlığı yayına çıkmaz', () => {
    expect(stripSourceNotes('Olayın Ayrıntıları\n\nKaynak metinde yangının çıkış saati hakkında bilgi bulunmuyor. Kaynak yalnızca olayın yaşandığını bildiriyor.\n\nKaynak Hakkında\n\nHaber kaynağında olayın yalnızca başlığı yer alıyor.')).toBe('')
    expect(stripSourceNotes("Tır devrildi.\n\nSürücü hastanede\n\nSürücü hastaneye kaldırıldı. Kazaya ilişkin ayrıntılar ve sürücünün son durumu kaynakta belirtilmedi.")).toBe('Tır devrildi.\n\nSürücü hastanede\n\nSürücü hastaneye kaldırıldı.')
    const temiz = 'Belediye, su kaynağında kirlilik bulunmadığını açıkladı.\n\nNumune alındı\n\nKaynakta arsenik bulunmadı. Hastane kaynakları bilgi verdi.'
    expect(stripSourceNotes(temiz)).toBe(temiz)
  })
})
