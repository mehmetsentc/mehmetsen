/** ŞABLON ETİKETİ: hiçbir şablon tek kategoriye kilitli değil; etiket haberin kategorisi. */
import { describe, expect, it } from 'vitest'
import { designLabel } from './designLabel'
import { topicContent, TOPIC_IDS } from './topicFacts'
import { kalipFacts } from './kalipFacts'

describe('şablon etiketi haberin kategorisidir', () => {
  it('son dakika işaretli haberde «Son Dakika», değilse kategori', () => {
    expect(designLabel({ category: 'Asayiş' })).toBe('Asayiş')
    expect(designLabel({ category: 'Asayiş', breaking: true })).toBe('Son Dakika')
    expect(designLabel({ category: '  ' })).toBe('Haber')
  })
  it('konu tasarımları (vefat, transfer, maç sonucu…) kendi sabit etiketini değil haberin kategorisini yazar', () => {
    const headline = 'Galatasaray 3-1 Trabzonspor'
    for (const id of TOPIC_IDS) {
      const c = topicContent(id, { headline, summary: 'Usta oyuncu Ali Veli hayatını kaybetti.', category: 'Gündem', facts: kalipFacts({ headline, body: '', place: null }) })
      if (c) expect(c.label, id).toBe('Gündem')
    }
  })
})
