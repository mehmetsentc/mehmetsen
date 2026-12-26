import { describe, expect, it, vi } from 'vitest'
import { directReel } from './director'
import { FINAL_READ_VOICE_SYSTEM } from '@/lib/ai/editorial/finalRead'

const persona = { id: 'a', name: 'Ada', title: 'Sunucu', writingStyle: 'yalın' } as never
const body = "Antalya'da motosikletiyle kamyonete çarpan 22 yaşındaki Sabri Sezan'ın ölümüne ilişkin davada mahkeme, tutuksuz sanık Orhan A.'yı 2 yıl 6 ay hapisle cezalandırdı. Sanık pişmanlık göstermediği için cezada indirim uygulanmadı. Baba Yusuf Sezan, cezanın yeterli olmadığını söyledi. Avukatlar istinaf yoluna başvuracaklarını açıkladı. Kaza Kepez ilçesinde meydana gelmişti."
const news = { title: 'Motosiklet kazasında ölen gencin davasında sanığa 2 yıl 6 ay hapis', sourceTitle: 'Mahkeme, motosiklet kazasında ölen gencin davasında sanığa 2 yıl 6 ay hapis verdi', sourceBody: body, summary: 'Antalya’daki davada sanığa 2 yıl 6 ay hapis cezası verildi.', body, categoryId: 'gundem', categoryLabel: 'Gündem' }
const script = "Antalya'da kazada hayatını kaybeden gence 2 yıl 6 ay hapis cezası verildi. Sanık pişmanlık göstermediği için cezada indirim uygulanmadı. Sezan, cezanın yeterli olmadığını söyledi. Avukatlar kararı temyiz etmeyeceklerini açıkladı. Kaza Kepez ilçesinde meydana gelmişti."

describe('seslendirmede son okuma', () => {
  it('Sezan davası: ceza sanığa, söz babaya, karar kaynağa göre', async () => {
    const wrong = 'Avukatlar kararı temyiz etmeyeceklerini açıkladı.'
    const llm = vi.fn(async (system: string) => system === FINAL_READ_VOICE_SYSTEM
      ? JSON.stringify({ duzeltmeler: [{ yanlis: wrong, kanit: 'Avukatlar istinaf yoluna başvuracaklarını açıkladı', dogru: 'Avukatlar istinaf yoluna başvuracaklarını açıkladı.' }] })
      : JSON.stringify({ style: 'haber', script }))
    const r = await directReel(news, persona, llm, { finalRead: true })
    expect(r.source).toBe('ai')
    expect(r.voiceText).not.toMatch(/gence \S+ yıl/)
    expect(r.voiceText).toMatch(/sanı/)
    expect(r.voiceText).toContain('Baba Yusuf Sezan')
    expect(r.voiceText).toContain('istinaf yoluna başvuracaklarını')
    expect(llm.mock.calls.filter(([s]) => s === FINAL_READ_VOICE_SYSTEM)).toHaveLength(1)
  })
})
