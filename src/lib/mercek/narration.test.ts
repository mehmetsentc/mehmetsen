import { describe, expect, it } from 'vitest'
import { paragraphs, splitCues, timeStoryCues } from './speech'
import { timeScenes, type Scene } from './shots'

const BODY = 'Birinci bölüm kısa.\n\n## İkinci bölüm sorar mı? Evet, sorar ve uzun uzun anlatır.'
describe('ses ölçüsüne göre süre', () => {
  it('paragraflar korunur, başlık işareti okunmaz', () => {
    expect(paragraphs(BODY)).toEqual(['Birinci bölüm kısa.', 'İkinci bölüm sorar mı? Evet, sorar ve uzun uzun anlatır.'])
  })
  it('altyazı, paragrafın seste başladığı anda başlar; sıra bozulmaz', () => {
    const p = ['Birinci bölüm kısa.', 'İkinci bölüm sorar mı? Evet, sorar ve uzun uzun anlatır.']
    const cues = timeStoryCues(p, [0, 9000], 15_000, 74)
    expect(cues.find((c) => c.text.startsWith('İkinci'))!.startMs).toBe(9000)
    expect(cues.at(-1)!.endMs).toBeLessThanOrEqual(15_000)
    expect(cues.map((c) => c.text)).toEqual(p.flatMap((x) => splitCues(x, 74)))
    for (let i = 1; i < cues.length; i++) expect(cues[i]!.startMs).toBeGreaterThanOrEqual(cues[i - 1]!.endMs)
  })
  it('sahne, sesteki yerinde başlar; ölçü yoksa ya da sayı tutmuyorsa uzunluğa göre dağıtılır', () => {
    const s: Scene[] = [{ part: 'HOOK', text: 'a'.repeat(50) }, { part: 'CLOSING', text: 'b'.repeat(50) }]
    expect(timeScenes(s, 10_000, [0, 7000]).map((x) => [x.startMs, x.endMs])).toEqual([[0, 7000], [7000, 10_000]])
    expect(timeScenes(s, 10_000, [0])[1]!.startMs).toBe(5000)
  })
})
