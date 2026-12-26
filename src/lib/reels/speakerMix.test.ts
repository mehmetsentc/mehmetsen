import { describe, expect, it, vi } from 'vitest'
import * as F from './mardin.fixture'
import { directReel, sentencesOf } from './director'
import { DEFAULT_PERSONAS } from './personas'
import { wrongSpeaker } from './speakerMix'

const body = "Kayseri'de oynanan maçı ev sahibi takım 2-1 kazandı. Teknik direktör Murat Aksoy, ikinci yarıda oyunun kontrolünü kaybettiklerini ve savunmada büyük hatalar yaptıklarını söyledi. Takım kaptanı Emre Tunalı, taraftarın desteğiyle son dakikaya kadar mücadele ettiklerini belirtti. Ev sahibi takım bu sonuçla üçüncü sıraya yükseldi. Takımlar haftaya deplasmana gidecek."
const wrong = 'Emre Tunalı, ikinci yarıda oyunun kontrolünü kaybettiklerini ve savunmada büyük hatalar yaptıklarını söyledi.'
const right = 'Murat Aksoy, ikinci yarıda oyunun kontrolünü kaybettiklerini ve savunmada büyük hatalar yaptıklarını söyledi.'

describe('sözün sahibi', () => {
  it('teknik direktörün sözü oyuncuya yazılırsa yakalanır', () => expect(wrongSpeaker(wrong, body)).toBe('aksoy'))
  it.each([
    ['doğru kişi', right],
    ['yalnız soyadı', right.replace('Murat ', '')],
    ['kişinin kendi sözü', 'Kaptan Emre Tunalı, taraftarın desteğiyle son dakikaya kadar mücadele ettiklerini belirtti.'],
    ['iki kişi birden', wrong.replace('Emre Tunalı', 'Murat Aksoy ve Emre Tunalı')],
    ['söz fiili yok', 'Emre Tunalı ikinci yarıda oyunun kontrolünü kaybetti.'],
    ['kaynakta olmayan söz', 'Emre Tunalı, gelecek sezon da burada kalmak istediğini söyledi.'],
  ])('dokunulmaz: %s', (_, s) => expect(wrongSpeaker(s, body)).toBeNull())

  it('kullanıcının örnek metinlerinde hiç alarm vermez', () => {
    const all = F as unknown as Record<string, unknown>
    let n = 0
    for (const [k, gold] of Object.entries(all)) {
      if (!/GOLD$/.test(k) || typeof gold !== 'string') continue
      const src = (all[k === 'GOLD' ? 'MARDIN' : k.replace(/_GOLD$/, '')]) as { title: string; summary: string; body?: string }
      for (const s of sentencesOf(gold)) expect([k, s, wrongSpeaker(s, `${src.title}. ${src.summary} ${src.body ?? ''}`)]).toEqual([k, s, null])
      n++
    }
    expect(n).toBeGreaterThanOrEqual(20)
  })

  it('metindeki yanlış cümle okunmaz, doğru cümleler kalır', async () => {
    const script = `Kayseri'de oynanan maçı ev sahibi takım iki bir kazandı ve üçüncü sıraya yükseldi. ${wrong} Ev sahibi takım bu sonuçla üçüncü sıraya yükselirken taraftarlar maçın ardından takımı alkışladı. Takımlar haftaya deplasmana gidecek.`
    const llm = vi.fn(async () => JSON.stringify({ style: 'spor', script }))
    const input = { title: "Kayseri'de ev sahibi takım maçı 2-1 kazandı", summary: 'Ev sahibi takım üçüncü sıraya yükseldi.', body, category: 'spor' } as unknown as Parameters<typeof directReel>[0]
    const r = await directReel(input, DEFAULT_PERSONAS[0]!, llm)
    expect(r.voiceText).not.toContain('Tunalı, ikinci yarıda')
    expect(r.voiceText).toContain('deplasmana gidecek')
    expect(r.source).toBe('ai')
  })
})
