import { describe, expect, it } from 'vitest'
import { MAX_TEXTS } from '@/lib/edit/editProject'
import { buildCaptions, splitCaptions } from './captions'

describe('kurgu altyazı', () => {
  it('kelimeyi ortadan bölmez ve metni kaybetmez', () => {
    const src = 'Antalya’da sabah saatlerinde başlayan yağış, kent merkezinde trafiği olumsuz etkiledi. Ekipler çalışıyor!\nİkinci satır 3.5 derece'
    const lines = splitCaptions(src)
    expect(lines.join(' ').replace(/\s+/g, ' ')).toBe(src.replace(/\s+/g, ' '))
    expect(lines.every((l) => l.length <= 42)).toBe(true)
  })
  it('uzun cümlenin sonunda tek kelime bırakmaz', () => {
    expect(splitCaptions('Antalya’da sabah başlayan yağış etkisini artırdı.').every((l) => l.split(' ').length > 1)).toBe(true)
  })
  it('aralığa sırayla, boşluksuz yayar', () => {
    const { items } = buildCaptions(['bir iki üç dört', 'beş altı'], 1000, 5000, 0)
    expect(items[0]!.startMs).toBe(1000)
    expect(items[1]!.startMs).toBe(items[0]!.endMs)
    expect(items[1]!.endMs).toBe(5000)
  })
  it('yazı sınırını aşmaz', () => {
    const r = buildCaptions(Array.from({ length: 50 }, (_, i) => `satır ${i}`), 0, null, 5)
    expect(r.items).toHaveLength(MAX_TEXTS - 5)
    expect(r.dropped).toBe(50 - (MAX_TEXTS - 5))
    expect(r.items.every((x) => x.endMs - x.startMs >= 300)).toBe(true)
  })
})
