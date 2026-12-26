import { describe, expect, it, vi } from 'vitest'
import { directReel, directorPrompt } from './director'
import { FINAL_READ_SYSTEM, FINAL_READ_VOICE_SYSTEM, finalRead } from '@/lib/ai/editorial/finalRead'
import { DEFAULT_PERSONAS } from './personas'

const persona = DEFAULT_PERSONAS[0]!
const body = "Konya'da eşini öldüren Ali Demir'in yargılandığı davada mahkeme, sanığa müebbet hapis cezası verdi. Sanık duruşmada pişman olduğunu söyledi. Ailenin avukatı kararı olumlu bulduğunu açıkladı. Olayda Demir, tartıştığı eşine evde ateş etti ve kaçtı. Polis, şüpheliyi iki saat sonra Karatay ilçesinde yakaladı."
const news = { title: "Konya'da eşini öldüren Ali Demir'e müebbet hapis cezası verildi", sourceTitle: "Eşini öldüren Ali Demir'e müebbet hapis", sourceBody: body, summary: "Konya'daki davada sanığa müebbet hapis cezası verildi.", body, categoryId: 'gundem', categoryLabel: 'Gündem' }
const script = "Konya'da eşini öldüren Ali Demir'e müebbet hapis cezası verildi. Sanık duruşmada pişman olduğunu söyledi. Demir, tartıştığı eşine evde ateş etti ve kaçtı. Polis, şüpheliyi iki saat sonra Karatay ilçesinde yakaladı. Ailenin avukatı kararı olumlu bulduğunu açıkladı."
const reader = (gecmis: unknown) => vi.fn(async (system: string) => (system === FINAL_READ_VOICE_SYSTEM ? JSON.stringify({ duzeltmeler: [], gecmis }) : JSON.stringify({ style: 'haber', script })))

describe('seslendirmede olayın geçmişi «-mişti» ile okunur', () => {
  it('karar bugünün diliyle kalır, cinayet geçmişte kalır; ek çağrı yapılmaz', async () => {
    const llm = reader([
      { cumle: 'Demir, tartıştığı eşine evde ateş etti ve kaçtı.', dogru: 'Demir, tartıştığı eşine evde ateş etmiş ve kaçmıştı.' },
      // Öneri başka sözcük de değiştirmiş: öneri alınmaz, yalnız yüklem kuralla çevrilir
      { cumle: 'Polis, şüpheliyi iki saat sonra Karatay ilçesinde yakaladı.', dogru: 'Polis, katili Karatay ilçesinde yakalamıştı.' },
    ])
    const r = await directReel(news, persona, llm, { finalRead: true })
    expect(r.voiceText).toContain('ateş etmiş ve kaçmıştı.')
    expect(r.voiceText).toContain('Polis, şüpheliyi iki saat sonra Karatay ilçesinde yakalamıştı.')
    expect(r.voiceText).toContain('cezası verildi.')
    expect(r.voiceText).toContain('olduğunu söyledi.')
    expect(llm.mock.calls.filter(([s]) => s === FINAL_READ_VOICE_SYSTEM)).toHaveLength(1)
  })
  it('giriş cümlesi ve metnin çoğu geçmiş sayılmaz', async () => {
    const all = script.split(/(?<=\.) /).map((cumle) => ({ cumle, dogru: '' }))
    expect((await directReel(news, persona, reader(all), { finalRead: true })).voiceText).not.toMatch(/m[ıiuü]şt[ıiuü]/)
    expect((await directReel(news, persona, reader(all.slice(0, 1)), { finalRead: true })).voiceText).toContain('cezası verildi.')
  })
  it('yazılı haberin son okuması değişmez', async () => {
    const ask = vi.fn(async () => ({ duzeltmeler: [], gecmis: [{ cumle: 'Demir, tartıştığı eşine evde ateş etti ve kaçtı.', dogru: '' }] }))
    const r = await finalRead({ content: script }, body, ask)
    expect(r.fields.content).toBe(script)
    expect((ask.mock.calls[0] as unknown[])[0]).toBe(FINAL_READ_SYSTEM)
  })
  it('yazara kural örnekleriyle verilir', () => {
    const p = directorPrompt(news, persona, false).system
    // «-mıştı» yalnız eski olayın hatırlatıldığı bir iki cümlede (kullanıcı, 26 Ara 2026)
    expect(p).toContain('yalnız bu bölümde "-mıştı" kullan')
    expect(p).not.toContain('geçmiş zamanla hatırlat')
  })
})
