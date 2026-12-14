import { describe, expect, it } from 'vitest'
import { directReel, leadProblem } from './director'

const title = "Kadıköy'de penaltı tartışması: eski hakemler iki pozisyonda ayrıştı"
const bad = "Fenerbahçe, Kadıköy'de Trabzonspor'u 3-1 yenerek 3 puanı aldı. Maçın ardından eski hakemler tartışmalı pozisyonları değerlendirdi. Yorumcular devam kararında birleşti."
const good = "Eski hakemler, Kadıköy'de oynanan maçtaki iki penaltı pozisyonunda ayrıştı. Yorumcular 14. dakikadaki devam kararında büyük ölçüde birleşti. 27. dakikadaki penaltı ise görüş ayrılığına yol açtı."

describe('GİRİŞ ODAĞI (14 Ara 2026)', () => {
  it('ana olayla açan takip metni yakalanır, doğru giriş geçer', () => {
    expect(leadProblem(bad, title)).toBe('lead_recaps_score')
    expect(leadProblem(good, title)).toBeNull()
    expect(leadProblem('Fenerbahçe, Trabzonspor\'u 3-1 yendi. Gollerle maç bitti.', 'Fenerbahçe 3-1 kazandı')).toBeNull()
  })
  it('editör bir kez düzeltme ister ve düzeltilmiş metni kullanır', async () => {
    const calls: string[] = []
    const llm = async (_s: string, u: string) => {
      calls.push(u)
      return JSON.stringify({ style: 'spor', script: calls.length === 1 ? bad : good })
    }
    const body = "Fenerbahçe 3-1 kazandı. 14. ve 27. dakika."
    const r = await directReel({ title, summary: 'Eski hakemler iki pozisyonda ayrıştı.', body, categoryLabel: 'Futbol', categoryId: 'futbol' } as never, { name: 'A', title: 'B', writingStyle: '' } as never, llm)
    expect(calls).toHaveLength(2)
    expect(calls[1]).toContain('DÜZELT')
    expect(r.source).toBe('ai')
    expect(r.voiceText.startsWith('Eski hakemler')).toBe(true)
  })
})
