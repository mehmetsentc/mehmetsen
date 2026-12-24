import { describe, expect, it } from 'vitest'
import { writeWav } from './audio'
import { alignToShape, alignWordsToWav, speechShape, spokenWeight } from './wordAlign'
import { wordChunks } from './newsStyles'
import { measuredWindows } from './renderDynamic'
import { captionChunks } from '@/lib/story/storyProject'

const SR = 16000
/** Sentetik «konuşma»: [başlangıç, bitiş] aralıklarında ünlü benzeri ton, arası sessiz. */
function fakeVoice(parts: Array<[number, number]>, total: number, noise?: [number, number]) {
  const data = new Float32Array(Math.round(total * SR))
  for (const [a, b] of parts) for (let i = Math.round(a * SR); i < Math.round(b * SR); i++) data[i] = 0.3 * Math.sin((2 * Math.PI * 180 * i) / SR) * (0.7 + 0.3 * Math.sin((2 * Math.PI * 4 * i) / SR))
  if (noise) for (let i = Math.round(noise[0] * SR); i < Math.round(noise[1] * SR); i++) data[i] = 0.004 * Math.sin((2 * Math.PI * 900 * i) / SR)
  return { sampleRate: SR, data }
}

describe('KARAOKE-1 kelime hizalama', () => {
  it('baştaki/sondaki sessizliği ve cümle arası durağı bulur', () => {
    const sh = speechShape(fakeVoice([[0.6, 2.4], [2.9, 4.2]], 5))
    expect(sh.start).toBeGreaterThan(0.5)
    expect(sh.start).toBeLessThan(0.65)
    expect(sh.end).toBeGreaterThan(4.15)
    expect(sh.end).toBeLessThan(4.3)
    expect(sh.pauses).toHaveLength(1)
    expect(sh.pauses[0]!.start).toBeCloseTo(2.4, 1)
    expect(sh.pauses[0]!.end).toBeCloseTo(2.9, 1)
  })

  it('zayıf kuyruk sesi (nefes/tıslama) konuşma sayılmaz', () => {
    const sh = speechShape(fakeVoice([[0.3, 2]], 3.5, [2.3, 3.2]))
    expect(sh.end).toBeLessThan(2.1)
  })

  it('durak cümle sonundaki kelime sınırına oturur; ikinci cümle duraktan sonra başlar', () => {
    const words = 'Merkez Bankası faizi sabit tuttu. Piyasalar artırım bekliyor.'.split(' ')
    const out = alignToShape(words, { start: 0.5, end: 4.2, pauses: [{ start: 2.4, end: 2.9 }] })
    expect(out[0]!.start).toBeCloseTo(0.5, 5)
    expect(out[5]!.word).toBe('Piyasalar')
    expect(out[5]!.start).toBeCloseTo(2.9, 5)
    expect(out[4]!.end).toBeCloseTo(2.4, 5)
    for (let i = 1; i < out.length; i++) expect(out[i]!.start).toBeGreaterThan(out[i - 1]!.start)
  })

  it('rakamlar okunuşlarıyla ağırlık alır', () => {
    expect(spokenWeight('2024')).toBeGreaterThan(spokenWeight('yıl') * 3)
    expect(spokenWeight('%31,13')).toBeGreaterThan(spokenWeight('faiz'))
  })

  it('WAV okunamazsa null (eski tahmine düşülür)', () => {
    expect(alignWordsToWav(['a'], Buffer.from('not a wav'))).toBeNull()
    const w = alignWordsToWav(['Bir', 'iki.'], writeWav(fakeVoice([[0.4, 1.4]], 2)))
    expect(w?.[0]!.start).toBeGreaterThan(0.3)
  })

  it('Story: ölçülen zamanlar varsa kelimeler onlarla yanar, sayı tutmazsa tahmin', () => {
    const ch = captionChunks('Bir iki üç', [], 10, 3, 48, [0.5, 1, 2])
    expect(ch[0]!.words.map((w) => +w.start.toFixed(2))).toEqual([10.44, 10.94, 11.94])
    const est = captionChunks('Bir iki üç', [], 10, 3, 48, [0.5])
    expect(est[0]!.words[0]!.start).toBeCloseTo(10.05, 5)
  })

  it('Reels: pencere ve kelime grupları ölçülen zamanlarla', () => {
    const parts = ['Bir iki üç.', 'Dört beş.']
    const words = [0.1, 0.5, 0.9, 2.0, 2.4].map((s) => ({ start: s, end: s + 0.3 }))
    const win = measuredWindows(parts, words, 0.45, 3.5)!
    expect(win[0]!.start).toBeCloseTo(0.45, 5)
    expect(win[0]!.end).toBeCloseTo(2.39, 5)
    expect(win[1]!.start).toBeCloseTo(2.39, 5)
    const g = wordChunks(win, 2, 20)
    // Bölme kuralı 41f843b ile (9 Ara 2026) bilerek değişti: cümle sonunda tek kelime artık kalmaz, artan kelime
    // sona değil başa düşer. Zaman denetimi aynı sıkılıkta: her grup İLK kelimesinin ölçülen anında başlar.
    expect(g.map((x) => x.text)).toEqual(['Bir', 'iki üç.', 'Dört beş.'])
    expect(g[0]!.start).toBeCloseTo(0.45, 5)
    expect(g[0]!.end).toBeCloseTo(0.89, 5)
    expect(g[1]!.start).toBeCloseTo(0.89, 5)
    expect(g[1]!.end).toBeCloseTo(2.39, 5)
    expect(measuredWindows(parts, words.slice(1), 0.45, 3.5)).toBeNull()
  })
})
