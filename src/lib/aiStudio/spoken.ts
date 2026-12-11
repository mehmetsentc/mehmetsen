/**
 * AI Stüdyo GPU seslendirmesi (Trendyol-TTS): okunacak metin pod'a gitmeden önce sitedeki
 * Türkçe okunuş düzelticisinden (`toSpokenTurkish`) geçer — «19.30», «%15», «Dr.», «CHP»,
 * «Ali'nin» Reels sesinde nasıl düzgün okunuyorsa GPU sesinde de öyle okunur.
 *
 * Özgün metin (`text` / `narration`) değişmez: ekran altyazısı ve görsel tarifleri ondan
 * üretilir. Worker yalnızca sentezde `spoken` alanını (varsa) kullanır.
 */
import { toSpokenTurkish } from '@/lib/reels/ttsNormalize'
import type { AiJobInput, AiJobType } from './model'

const say = (s: string | undefined | null): string | undefined => {
  const t = (s ?? '').trim()
  if (!t) return undefined
  const out = toSpokenTurkish(t)
  return out || undefined
}

export type SpokenJobInput = AiJobInput & { spoken?: string }

export function withSpokenText(type: AiJobType, input: AiJobInput): SpokenJobInput {
  if (type === 'tts' || type === 'avatar') return { ...input, spoken: say(input.text) }
  if (type === 'film' && input.scenes?.length) {
    return { ...input, scenes: input.scenes.map((s) => ({ ...s, spoken: say(s.narration) })) }
  }
  if (type === 'sunum' && input.sunumPlan?.beats?.length) {
    return { ...input, sunumPlan: { ...input.sunumPlan, beats: input.sunumPlan.beats.map((b) => ({ ...b, spoken: say(b.text) })) } }
  }
  if (type === 'skec' && input.skecPlan?.lines?.length) {
    return { ...input, skecPlan: { ...input.skecPlan, lines: input.skecPlan.lines.map((l) => ({ ...l, spoken: say(l.text) })) } }
  }
  if (type === 'uzun' && input.longPlan?.chapters?.length) {
    return {
      ...input,
      longPlan: {
        ...input.longPlan,
        chapters: input.longPlan.chapters.map((c) => ({
          ...c,
          segments: c.segments.map((g) => ({ ...g, spoken: say(g.narration) })),
        })),
      },
    }
  }
  return input
}
