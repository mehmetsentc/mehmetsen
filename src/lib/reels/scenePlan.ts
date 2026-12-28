/**
 * ALTYAZILI HABER — sahne planı (Aralık 2026). Saf modül (I/O yok).
 *
 * Haber metni cümlelere bölünür; her cümle bir sahne olur ve okunacak kadar ekranda kalır.
 * AI medya editörü kuralı: haberdeki BÜTÜN videolar ve fotoğraflar kullanılır; video ile açılır,
 * video ve fotoğraf sırayla gelir. Malzeme sahneden azsa videoların sonraki bölümleri kullanılır
 * (aynı kare tekrar edilmez); video yoksa fotoğraflar döner.
 */
import { maskInnerDots, unmaskDots } from '@/lib/text/sentenceDots'

export type SceneMediaInfo = { kind: 'video'; duration: number } | { kind: 'image' }
export type ScenePlanItem = { text: string; start: number; dur: number; media: number; offset: number }

const MAX_SCENES = 7
const MIN_CHARS = 35
const MAX_CHARS = 170

/** Metni sahne cümlelerine böler: çok kısa cümle sonrakiyle birleşir, çok uzun cümle virgülden bölünür. */
export function sceneSentences(text: string, fallback = ''): string[] {
  const clean = (s: string) => s.replace(/\s+/g, ' ').trim()
  const raw = maskInnerDots(clean(text || fallback))
    .split(/(?<=[.!?…])\s+(?=[A-ZÇĞİÖŞÜ0-9"“'‘(])/u)
    .map((s) => clean(unmaskDots(s)))
    .filter(Boolean)
  const out: string[] = []
  for (const s0 of raw) {
    let s = s0
    while (s.length > MAX_CHARS) {
      const cut = s.lastIndexOf(', ', MAX_CHARS)
      if (cut < MIN_CHARS) break
      out.push(s.slice(0, cut + 1))
      s = s.slice(cut + 2)
    }
    const prev = out[out.length - 1]
    if (prev && (prev.length < MIN_CHARS || s.length < MIN_CHARS) && prev.length + s.length + 1 <= MAX_CHARS) out[out.length - 1] = `${prev} ${s}`
    else out.push(s)
  }
  // 7'den fazla cümle: fazlası atılmaz (seslendirme hepsini okur) — en kısa komşu çift birleştirilir
  while (out.length > MAX_SCENES) {
    let best = 0
    for (let i = 1; i < out.length - 1; i++) if (out[i]!.length + out[i + 1]!.length < out[best]!.length + out[best + 1]!.length) best = i
    out.splice(best, 2, `${out[best]} ${out[best + 1]}`)
  }
  return out.length ? out : [clean(fallback)].filter(Boolean)
}

/** Okuma süresi: ~14 harf/sn + nefes; 3,2–7,5 sn. */
export function sceneSeconds(text: string): number {
  return Math.round(Math.max(3.2, Math.min(7.5, text.length / 14 + 1.2)) * 10) / 10
}

/** Malzeme sırası: video ile açılır, video ve fotoğraf dönüşümlü. */
export function mediaOrder(media: SceneMediaInfo[], photoFirst = false): number[] {
  const v = media.map((m, i) => (m.kind === 'video' ? i : -1)).filter((i) => i >= 0)
  const p = media.map((m, i) => (m.kind === 'image' ? i : -1)).filter((i) => i >= 0)
  // ÇOKLU VİDEO (27 Ara 2026): video ile başlayan karışık liste bilerek sıralanmıştır (sceneMix) — olduğu gibi kalır
  if (!photoFirst && v.length && p.length && media[0]!.kind === 'video') return media.map((_, i) => i)
  const out: number[] = []
  for (let k = 0; k < Math.max(v.length, p.length); k++) {
    if (v[k] != null) out.push(v[k]!)
    if (p[k] != null) out.push(p[k]!)
  }
  // Dikkat Halkası: editörün işaretlediği fotoğrafla açılır
  if (photoFirst && p.length) return [p[0]!, ...out.filter((i) => i !== p[0])]
  return out
}

/**
 * ALTYAZI-SES HİZASI (Aralık 2026): seslendirme cümleleri sırayla okur, okuma süresi harf sayısıyla
 * orantılıdır. Her sahne kendi cümlesinin seslendirmedeki payı kadar sürer; ilk sahne baştaki orijinal
 * sesi (`voiceStart`, ör. 5 sn) de kapsar, son sahneye `tail` eklenir. Böylece yazı, okunan cümleyle
 * aynı anda ekrandadır ve video sesten önce bitmez. Hiçbir sahne `min` saniyeden kısa değildir.
 */
export function alignScenesToVoice(sentences: string[], voiceStart: number, voiceSec: number, tail = 0.5, min = 2.5): number[] {
  if (!sentences.length) return []
  if (!(voiceSec > 0)) return sentences.map(sceneSeconds)
  const chars = sentences.map((s) => Math.max(8, s.length))
  const sum = chars.reduce((a, b) => a + b, 0)
  return chars.map((c, i) => {
    let d = (c / sum) * voiceSec
    if (i === 0) d += voiceStart
    if (i === chars.length - 1) d += tail
    return Math.ceil(Math.max(min, d) * 10) / 10
  })
}

export function planScenes(sentences: string[], media: SceneMediaInfo[], durations?: number[], photoFirst = false): ScenePlanItem[] {
  const order = mediaOrder(media, photoFirst)
  // ÇOKLU VİDEO: cümle (sahne) sayısı malzemeden azsa önce sondaki fotoğraflar düşer; her video görünür
  while (order.length > sentences.length) {
    let j = -1
    for (let k = order.length - 1; k >= 0; k--) if (media[order[k]!]!.kind === 'image') { j = k; break }
    if (j < 0) break
    order.splice(j, 1)
  }
  const used = new Map<number, number>() // video → kullanılan saniye
  const videos = order.filter((i) => media[i]!.kind === 'video')
  let t = 0
  let cursor = 0
  return sentences.map((text, si) => {
    const dur = durations?.[si] ?? sceneSeconds(text)
    let idx: number
    if (cursor < order.length) idx = order[cursor++]!
    else if (videos.length) {
      // malzeme bitti: kalan süresi en çok olan videonun sıradaki bölümü
      idx = [...videos].sort((a, b) => remaining(b) - remaining(a))[0]!
    } else idx = order.length ? order[cursor++ % order.length]! : -1
    let offset = 0
    const m = media[idx]
    if (m?.kind === 'video') {
      offset = used.get(idx) ?? 0
      if (m.duration > 0 && offset + dur > m.duration) offset = Math.max(0, m.duration > dur ? (offset % Math.max(1, m.duration - dur)) : 0)
      used.set(idx, offset + dur)
    }
    const item = { text, start: Math.round(t * 100) / 100, dur, media: idx, offset: Math.round(offset * 100) / 100 }
    t += dur
    return item
  })
  function remaining(i: number): number {
    const m = media[i]
    return m?.kind === 'video' ? m.duration - (used.get(i) ?? 0) : -1
  }
}

/**
 * Seslendirmeden sonraki orijinal ses bölümünün yeri: son video sahnesinin KALDIĞI YERDEN sürer
 * (videonun sonuna atlamaz). Kalan görüntü yetmezse videonun sonundan alınır.
 */
export function tailOffset(scenes: Pick<ScenePlanItem, 'media' | 'offset' | 'dur'>[], media: number, duration: number, dur: number): number {
  const last = scenes.filter((s) => s.media === media).at(-1)
  const next = last ? last.offset + last.dur : 0
  const limit = duration - dur - 0.3
  return Math.round(Math.max(0, next <= limit ? next : limit) * 100) / 100
}
