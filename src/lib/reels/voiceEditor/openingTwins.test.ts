/** 26 Ara 2026 gerçek haber denemesi: girişte yinelenen bilgi ve manşeti söylemeyen siyaset girişi */
import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
import { directReel, dropTwinOpening, leadProblem, sentencesOf, speakerNewsFirst } from '../director'

const REST = "Yangın, Diyarbakır'ın Bağlar ilçesinde akşam saatlerinde çıktı. İhbar üzerine bölgeye itfaiye ekipleri sevk edildi. Yangının çıkış nedeni araştırılıyor."
const LEAD = "Bağlar'da 7 katlı binanın 5. katındaki dairede çıkan yangında 40 kişi tahliye edildi, dumandan etkilenen 7 kişi hastaneye kaldırıldı."

describe('girişte yinelenen bilgi', () => {
  it('girişin sayısını ve yüklemini yineleyen kısa kanca çıkar', () => {
    const out = dropTwinOpening(`${LEAD} Dumanların sardığı apartmanda mahsur kalan 40 kişi tahliye edildi! ${REST}`)
    expect(out).toBe(`${LEAD} ${REST}`)
  })
  it.each([
    ['yüklem yeni', '40 kişi yakındaki okula yerleştirildi.'],
    ['sayı yeni', 'Komşu binadan da 12 kişi tahliye edildi.'],
    ['sayı yok', 'Komşu bina da tahliye edildi.'],
    ['aynı sayı başka şeyi sayıyor', '7 araç da tahliye edildi.'],
  ])('%s: cümle kalır', (_, s) => {
    expect(sentencesOf(dropTwinOpening(`${LEAD} ${s} ${REST}`))[1]).toBe(s)
  })
})

describe('«Konuşan: haber» başlığında giriş', () => {
  const title = "Gürlek: 13. Yargı Paketi Meclis'e sunulacak, yargılamalar hızlandırılacak"
  const late = "Adalet Bakanı Gürlek'e göre uzayan davalar mağduriyete yol açıyor. Adalet Bakanı Akın Gürlek, Denizli'de iş insanlarıyla bir araya geldi. Bakan, 13. Yargı Paketi'ni Meclis'e sunduklarını da açıkladı."
  it('manşetteki gelişme üçüncü cümleye kaldıysa düzelttirilir', () => expect(leadProblem(late, title)).toBe("lead_off_topic:13. Yargı Paketi Meclis'e sunulacak, yargılamalar hızlandırılacak"))
  it('giriş manşeti söylüyorsa sorun yok', () => {
    expect(leadProblem("13. Yargı Paketi Meclis'e sunuluyor. Adalet Bakanı Akın Gürlek, Denizli'de konuştu. Paket yargılamaları hızlandıracak.", title)).toBeNull()
  })
  it('iki noktasız başlıkta ölçü değişmez', () => expect(leadProblem(late, title.replace('Gürlek: ', ''))).toBeNull())

  const summary = "Adalet Bakanı Akın Gürlek, 13. Yargı Paketi'ni Meclis'e sunduklarını açıkladı. Gürlek, Denizli'de iş insanlarıyla görüştü."
  const NEWS = "Adalet Bakanı Akın Gürlek, 13. Yargı Paketi'ni Meclis'e sunduklarını açıkladı."
  it('model yine uymazsa haberin özet cümlesi başa geçer, aynı bilgi ikinci kez söylenmez', () => {
    const out = sentencesOf(speakerNewsFirst(late, { title, summary }))
    expect(out[0]).toBe(NEWS)
    expect(out.join(' ')).not.toContain('sunduklarını da açıkladı')
    expect(out).toHaveLength(3)
  })
  it('özet haberi söylemiyorsa ya da giriş doğruysa metne dokunulmaz', () => {
    expect(speakerNewsFirst(late, { title, summary: 'Bakan Denizli’de konuştu.' })).toBe(late)
    const good = `${NEWS} Gürlek, Denizli'de iş insanlarıyla bir araya geldi. Uzayan davaların mağduriyete yol açtığını söyledi.`
    expect(speakerNewsFirst(good, { title, summary })).toBe(good)
  })
  it('düzeltme isteği manşetteki haberi adıyla söyler, sonuç haberle açılır', async () => {
    const asks: string[] = []
    const llm = async (_: string, user: string) => (asks.push(user), JSON.stringify({ style: 'haber', script: late }))
    const r = await directReel({ title, summary, body: '', categoryId: 'siyaset', categoryLabel: 'Siyaset', place: 'Denizli' } as never, { name: 'Ece', title: 'Sunucu', writingStyle: 'sade' } as never, llm)
    expect(asks[1]).toContain("haber şu: \"13. Yargı Paketi Meclis'e sunulacak")
    expect(sentencesOf(r.voiceText)[0]).toBe(NEWS)
  })
})
