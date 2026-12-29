/** SES DÜZENLEME (saf): bölme, kırpma, hız ve önizleme düzeyi. Hız değişince görüntü, yazı ve efektler sesin üstünde kalır. */
import { audioLenMs, fadesOf, newItemId, timeline, type AudioItem, type EditAsset, type EditProject } from './editProject'
import { fitClips } from './slots'

export type Timed = Pick<EditProject, 'clips' | 'texts' | 'audio'>
export const MIN_AUDIO_MS = 300

const speedOf = (a: AudioItem) => a.speed ?? 1
/** Çizelgedeki anın ses dosyasındaki karşılığı. */
export const sourceMs = (a: AudioItem, t: number): number => (a.inMs ?? 0) + (t - a.startMs) * speedOf(a)
export const fileMs = (a: AudioItem, assets: Iterable<EditAsset>): number | null => {
  for (const x of assets) if (x.id === a.assetId) return x.durationMs
  return null
}

/** Metni, okunan paya en yakın sözcük arasından ayırır. */
function splitText(text: string | null, share: number): [string | null, string | null] {
  if (!text) return [text, text]
  const gaps = [...text.matchAll(/\s+/g)].map((m) => m.index!)
  if (!gaps.length) return [text, text]
  const at = gaps.reduce((a, b) => (Math.abs(b - text.length * share) < Math.abs(a - text.length * share) ? b : a))
  return [text.slice(0, at), text.slice(at).trim()]
}

/** Sesi `t` anında ikiye böler; iki parça birlikte eskisi gibi duyulur. Çizgi sesin içinde değilse null. */
export function splitAudio(a: AudioItem, t: number, file: number | null): [AudioItem, AudioItem] | null {
  const len = audioLenMs(a, file)
  const at = Math.round(t)
  if (a.kind === 'sfx' || at - a.startMs < MIN_AUDIO_MS || (len !== null && a.startMs + len - at < MIN_AUDIO_MS)) return null
  const [t1, t2] = splitText(a.text, len ? (at - a.startMs) / len : 0.5)
  return [
    { ...a, text: t1, endMs: at, fadeOutMs: 0 },
    { ...a, id: newItemId(), text: t2, startMs: at, inMs: Math.round(sourceMs(a, at)), fadeInMs: 0 },
  ]
}

/** Kenarı `to` anına çeker; kalan bölüm yerinden oynamaz. */
export function trimAudio(a: AudioItem, side: 'l' | 'r', to: number, file: number | null): AudioItem {
  if (a.kind === 'sfx') return a
  const len = audioLenMs(a, file)
  if (side === 'l') {
    const first = Math.max(0, a.startMs - (a.inMs ?? 0) / speedOf(a))
    const last = len === null ? Number.POSITIVE_INFINITY : a.startMs + len - MIN_AUDIO_MS
    const startMs = Math.round(Math.max(first, Math.min(last, to)))
    return { ...a, startMs, inMs: Math.max(0, Math.round(sourceMs(a, startMs))) }
  }
  const stop = file ? a.startMs + (file - (a.inMs ?? 0)) / speedOf(a) : Number.POSITIVE_INFINITY
  const endMs = Math.round(Math.max(a.startMs + MIN_AUDIO_MS, to))
  return { ...a, endMs: endMs >= stop - 1 ? null : endMs }
}

/**
 * Sesin hızını değiştirir. `follow`: sesin üstündeki görüntü ve yazılar aynı oranda sıkışır ya da uzar,
 * sonrakiler aradaki fark kadar kayar; böylece anlatım ile görüntü eşleşmesi bozulmaz.
 */
export function retime(d: Timed, id: string, speed: number, assets: EditAsset[], follow: boolean): Timed {
  const a = d.audio.find((x) => x.id === id)
  if (!a || a.kind === 'sfx' || speed === speedOf(a)) return d
  const { speed: _old, ...rest } = a
  const mine: AudioItem = speed === 1 ? rest : { ...rest, speed }
  const len = audioLenMs(a, fileMs(a, assets))
  // sonu videoya bağlı müzik: yalnız hız değişir
  if (len === null) return { ...d, audio: d.audio.map((x) => (x.id === id ? mine : x)) }
  const now = (len * speedOf(a)) / speed
  const from = a.startMs
  const f = (t: number) => Math.round(t <= from ? t : t >= from + len ? t + now - len : from + ((t - from) * now) / len)
  if (a.endMs !== null) mine.endMs = Math.round(from + now)
  if (!follow) return { ...d, audio: d.audio.map((x) => (x.id === id ? mine : x)) }
  const tl = timeline(d.clips)
  return {
    clips: fitClips(d.clips, [...tl.starts, tl.total].map(f), assets),
    texts: d.texts.map((x) => ({ ...x, startMs: f(x.startMs), endMs: Math.max(f(x.startMs) + 300, f(x.endMs)) })),
    audio: d.audio.map((x) => {
      if (x.id === id) return mine
      const startMs = f(x.startMs)
      // müzik aralığı esner; öteki seslendirmeler kendi süresini korur
      return { ...x, startMs, endMs: x.endMs === null ? null : x.kind === 'music' ? Math.max(startMs + MIN_AUDIO_MS, f(x.endMs)) : startMs + (x.endMs - x.startMs), ...(x.score ? { score: { ...x.score, marks: x.score.marks.map((m) => ({ ...m, ms: f(x.startMs + m.ms) - startMs })) } } : {}) }
    }),
  }
}

/** Önizlemede o anın ses düzeyi (0..1), yumuşak giriş ve çıkış dahil. */
export function gainAt(a: AudioItem, t: number, len: number | null): number {
  const at = t - a.startMs
  const [fi, fo] = fadesOf(a, len ?? Number.POSITIVE_INFINITY)
  const g = Math.min(fi ? at / fi : 1, fo && len !== null ? (len - at) / fo : 1)
  return Math.min(1, a.volume) * Math.max(0, Math.min(1, g))
}
