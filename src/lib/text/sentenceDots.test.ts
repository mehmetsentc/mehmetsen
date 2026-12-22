import { describe, expect, it } from 'vitest'
import { sentencesOf, shortenToLimit, trimToSentences } from '@/lib/reels/director'
import { pruneSpokenScript } from '@/lib/reels/spokenScriptRules'
import { voiceQuality } from '@/lib/reels/voiceEditor/quality'
import { splitSentences as cleanup } from '@/lib/newsContentCleanup'
import { splitSentences as story } from '@/lib/story/storyProject'
import { sentencesOf as facts } from '@/lib/reels/asayisFacts'
import { sentencesOf as cards } from '@/lib/newsCards/newsCardModel'
import { sceneSentences } from '@/lib/reels/scenePlan'
import { endsAtOrdinal, previewLead, maskInnerDots, unmaskDots } from './sentenceDots'

const S = [
  "Adnan Oktar, 14 Aralık 2026'da İstanbul Anadolu 71. Asliye Ceza Mahkemesi'nde görülen duruşmada Van'a nakledilmesini sürgün olarak nitelendirdi.",
  'Prof. Dr. Ali Kaya duruşmayı izledi.',
  "Bu ceza, 10 Temmuz 2024'te Yargıtay 1. Ceza Dairesi tarafından onandı.",
]
const T = S.join(' ')

describe('cümle sonu olmayan noktalar', () => {
  it.each([['seslendirme', sentencesOf], ['haber temizliği', cleanup], ['hikâye', story], ['asayiş', facts], ['kart', cards]] as const)('%s: mahkeme ve unvan bölünmez', (_n, f) => {
    expect(f(T)).toEqual(S)
  })
  it('sınıra sığmayan metin yarım cümleyle bitmez', () => {
    for (let max = 160; max <= T.length; max++) {
      for (const out of [trimToSentences(T, max), shortenToLimit(T, max)]) {
        expect(out.length).toBeLessThanOrEqual(max)
        expect(endsAtOrdinal(out), out).toBe(false)
        expect(sentencesOf(out).every((x) => S.includes(x)), out).toBe(true)
      }
    }
  })
  it('sayıyla biten gerçek cümle bölünür', () => {
    expect(sentencesOf('Enflasyon beklentisi yüzde 45. Bakan açıklama yaptı.')).toHaveLength(2)
    expect(sentencesOf('Kurtarılanlar 11. Olay yerine ekipler geldi.')).toHaveLength(2)
    expect(sentencesOf('Maç 3-1. Galatasaray lider oldu.')).toHaveLength(2)
    expect(sentencesOf("Dava 2024. Karar bekleniyor.")).toHaveLength(2)
  })
  it('bilgi yok cümlesi silinirken önündeki yarım kalmaz', () => {
    const out = pruneSpokenScript("Açıklama yapılmadı. Yargıtay 1. Ceza Dairesi henüz bir açıklama yapılmadı dedi. Dosya sürüyor.")
    expect(out).not.toMatch(/Yargıtay 1\.(?! Ceza)/)
  })
  it('kalite denetimi yarım kalan metni söyler', () => {
    const dil = (t: string) => voiceQuality(t, { limit: 860 }).find((c) => c.id === 'dil')!
    expect(dil("Bu ceza, 10 Temmuz 2024'te Yargıtay 1.").level).not.toBe('ok')
    expect(dil(S[2]!).level).toBe('ok')
  })
  it('sahneler ve giriş dinletmesi de mahkeme adını bölmez', () => {
    expect(sceneSentences(T).some((x) => endsAtOrdinal(x))).toBe(false)
    expect(previewLead(T, 120)).not.toMatch(/71\.$/)
  })
  it('maske uzunluğu ve metni korur', () => {
    expect(maskInnerDots(T)).toHaveLength(T.length)
    expect(unmaskDots(maskInnerDots(T))).toBe(T)
  })
})
