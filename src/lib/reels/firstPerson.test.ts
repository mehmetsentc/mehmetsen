import { describe, expect, it, vi } from 'vitest'
import { directReel, scriptFlaws } from './director'
import { firstPersonLeak, reportedToThirdPerson } from './firstPerson'
import { SPOKEN_SCRIPT_RULES } from './spokenScriptRules'
import { voiceQuality } from './voiceEditor/quality'

describe('sözün sahibi (Oktar haberi, 22 Ara 2026)', () => {
  it('dolaylı aktarımda zamir üçüncü kişiye döner', () => {
    expect(reportedToThirdPerson('Benimle uğraşanların sırayla hayatını kaybettiğini söyledi.')).toBe('Kendisiyle uğraşanların sırayla hayatını kaybettiğini söyledi.')
    expect(reportedToThirdPerson('Sanatçı, bana haksızlık yapıldığını öne sürdü. Dava sürüyor.')).toBe('Sanatçı, kendisine haksızlık yapıldığını öne sürdü. Dava sürüyor.')
    expect(reportedToThirdPerson('Köylüler bize yardım edilmesini istedi.')).toBe('Köylüler kendilerine yardım edilmesini istedi.')
  })
  it('doğrudan ve tırnaklı söze dokunulmaz', () => {
    expect(reportedToThirdPerson('Oktar, Bana vız geldi, tırıs gitti dedi.')).toBe('Oktar, bana vız geldi, tırıs gitti dedi.')
    for (const s of ['Bakan, “Bana sorulduğunu söyledi” dedi.', 'Beni yanlış anladığınızı düşünüyorum diye konuştu.', "Yargıtay 1. Ceza Dairesi cezayı onadı. Saat 19.30'da açıklama yapıldı.", 'Bodrum’da benzin fiyatının arttığını söyledi.']) expect(reportedToThirdPerson(s)).toBe(s)
  })
  it('çevrilemeyen birinci kişi cümlesi yakalanır, ad ve benzer sözcük yakalanmaz', () => {
    expect(firstPersonLeak('Benim evimin yandığını söyledi.')).toBe('benim')
    expect(firstPersonLeak('Ben bu davayı kazanacağım.')).toBe('ben')
    for (const s of ['Oktar, bana vız geldi dedi.', 'Dizi Bizim Hikâye adıyla yayımlandı.', 'Beniz rengi solmuştu.', 'Kendisine ceza verildi.']) expect(firstPersonLeak(s)).toBeNull()
    expect(scriptFlaws('Van’da duruşma görüldü. Benim evimin yandığını söyledi.').some((f) => f.startsWith('person:'))).toBe(true)
  })
  it('kural yazara, uyarı editöre gider', () => {
    expect(SPOKEN_SCRIPT_RULES).toContain('SÖZÜN SAHİBİ')
    const q = voiceQuality('Benim evimin yandığını söyledi.', { limit: 860 })
    expect(q.find((c) => c.id === 'dil')).toMatchObject({ level: 'warn', note: expect.stringContaining('benim') })
  })
  it('yazar düzeltmezse cümle çıkar, gerisi kalır; bir ek çağrıdan fazlası yapılmaz', async () => {
    const body = "Van'da görülen duruşmada Ali Kaya savunma yaptı. Mahkeme heyeti savcının görüşünü dinledi. Avukatlar tahliye istedi. Duruşma 5 Ocak gününe ertelendi."
    const script = "Van'da görülen duruşmada Ali Kaya savunma yaptı. Benim evimin yandığını söyledi. Mahkeme heyeti savcının görüşünü dinledi. Avukatlar tahliye istedi. Duruşma 5 Ocak gününe ertelendi."
    const llm = vi.fn(async () => JSON.stringify({ style: 'haber', script }))
    const r = await directReel({ title: "Van'da Ali Kaya savunma yaptı", summary: "Van'da görülen duruşmada Ali Kaya savunma yaptı.", body, categoryLabel: 'Asayiş', place: 'Van' } as never, { name: 'A', title: 'B', writingStyle: 'C' } as never, llm)
    expect(llm).toHaveBeenCalledTimes(2)
    expect(r.voiceText).not.toContain('Benim')
    expect(r.voiceText).toContain('5 Ocak gününe ertelendi.')
    expect((llm.mock.calls[1] as unknown as string[])[1]).toContain('sunucunun kendi sözü')
  })
})
