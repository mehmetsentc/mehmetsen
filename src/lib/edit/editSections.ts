/**
 * KURGU — uzun video (saf): zaman çizelgesi ~20 sn'lik bölümlere ayrılır, bölümler ayrı üretilip kopyalanarak
 * birleştirilir. Tek komutta yüzlerce girdi açılmaz; bellek ve süre videonun uzunluğuyla katlanmaz.
 *
 * Kesim yeri bir geçişin BİTTİĞİ andır: geçiş önceki bölümde tamamlanır, sonraki bölüm aynı klibin kalanıyla
 * açılır. Klip baştan işlenip fazlası atıldığından efekt ve animasyon kaldığı yerden sürer.
 * Sınırlar bütün videonun kare sayısıyla tutulur; yuvarlama bölümden bölüme birikmez, ses kaymaz.
 */
import { MAX_SHORT_MS, timeline, voiceHoldMs, type EditProject, type TextItem, type VideoClip } from './editProject'

export const FPS = 30
export const SECTION_MS = 20_000
const frameAt = (ms: number) => Math.round((ms * FPS) / 1000)

/** Ekranda geçen süre: 45 sn, 12 dk 5 sn */
export const elapsedText = (ms: number): string => { const s = Math.round(ms / 1000); return s < 60 ? `${s} sn` : `${Math.floor(s / 60)} dk ${s % 60} sn` }

export interface Section {
  /** bölümün klipleri (dizin, ikisi de dahil); sonuncusu yalnız geçişi için gelen sonraki klip olabilir */
  first: number
  last: number
  /** ilk klibin videodaki başlangıcı */
  baseMs: number
  /** bölümün başından atılan süre (önceki bölümde gösterildi) */
  skipMs: number
  frames: number
  final: boolean
}

/** Eskiden tek seferde üretilebilen her proje yine tek seferde üretilir. */
export const needsSections = (p: Pick<EditProject, 'clips' | 'texts' | 'audio' | 'assets' | 'aspect'>): boolean => {
  const { total } = timeline(p.clips)
  return total + voiceHoldMs(total, p.audio, p.assets, p.aspect) > MAX_SHORT_MS || p.clips.length > 60 || p.texts.length > 40
}

export function sectionsOf(clips: VideoClip[], holdMs = 0, targetMs = SECTION_MS): Section[] {
  const tl = timeline(clips)
  const out: Section[] = []
  let first = 0
  let from = 0
  for (let i = 0; i < clips.length; i++) {
    const final = i === clips.length - 1
    const to = final ? tl.total + holdMs : tl.ends[i]!
    if (!final && to - from < targetMs) continue
    const a = frameAt(from)
    const frames = frameAt(to) - a
    out.push({ first, last: final ? i : i + 1, baseMs: tl.starts[first]!, skipMs: Math.max(0, (a * 1000) / FPS - tl.starts[first]!), frames, final })
    first = i + 1
    from = to
  }
  return out
}

/** Bölümde görünen yazılar, bölümün kendi saatine göre. */
export function sectionTexts<T extends { item: TextItem }>(texts: T[], s: Section): T[] {
  const from = s.baseMs + s.skipMs
  const to = from + (s.frames * 1000) / FPS
  return texts
    .filter(({ item }) => item.startMs < to && item.endMs > from)
    .map((t) => ({ ...t, item: { ...t.item, startMs: Math.max(0, t.item.startMs - s.baseMs), endMs: t.item.endMs - s.baseMs } }))
}
