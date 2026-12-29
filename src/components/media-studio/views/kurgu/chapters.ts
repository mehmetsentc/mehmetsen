/** Senaryo bölümleri: yan yana duran ve aynı bölüme ait klipler. Yeri olmayan klip (elle eklenen) önündeki bölümde sayılır. */
import type { VideoClip } from '@/lib/edit/editProject'

export interface Chapter { no: number; title: string; from: number; to: number; start: number; end: number; /** bölümdeki görüntü yerleri, sırayla */ keys: string[] }

export function chaptersOf(clips: Array<Pick<VideoClip, 'slot'>>, tl: { starts: number[]; ends: number[] }): Chapter[] {
  const out: Chapter[] = []
  clips.forEach((c, i) => {
    const last = out[out.length - 1]
    const title = c.slot?.part ?? last?.title
    if (title === undefined) return
    if (last && last.title === title) {
      last.to = i
      last.end = tl.ends[i]!
      if (c.slot && last.keys[last.keys.length - 1] !== c.slot.key) last.keys.push(c.slot.key)
    } else out.push({ no: out.length + 1, title, from: i, to: i, start: last ? last.end : tl.starts[i]!, end: tl.ends[i]!, keys: c.slot ? [c.slot.key] : [] })
  })
  return out
}
export const chapterAt = (list: Chapter[], t: number): Chapter | null => list.find((x) => t >= x.start && t < x.end) ?? (list.length && t >= list[list.length - 1]!.end ? list[list.length - 1]! : null)
