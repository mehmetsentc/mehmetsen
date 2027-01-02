/** Yarım kalan post / hikâye düzenlemesi: bu telefonda, haber ve biçim başına saklanır. */
import { isCardAspect, isNewsCardTemplate, type CardAspectId } from '@/lib/newsCards/newsCardModel'
import type { CardContent } from '@/components/admin/news/CardContentFields'

export type StillDraft = { v: 1; at: number; tpl: string; aspect: CardAspectId; content: CardContent | null; story: { headline: string; summary: string } | null; caption: string | null }
const MAX_AGE = 14 * 24 * 3600_000
export const stillKey = (newsId: string, kind: 'post' | 'story') => `nh:mobile-still:v1:${kind}:${newsId}`

export function parseStill(raw: string | null, now: number): StillDraft | null {
  try {
    const d = raw ? (JSON.parse(raw) as StillDraft) : null
    if (!d || d.v !== 1 || !(now - d.at < MAX_AGE) || !isCardAspect(d.aspect) || (d.tpl !== 'tema' && !isNewsCardTemplate(d.tpl))) return null
    return d.tpl === 'tema' ? (typeof d.story?.headline === 'string' ? d : null) : typeof d.content?.headline === 'string' && Array.isArray(d.content.items) ? d : null
  } catch {
    return null
  }
}
export function readStill(newsId: string, kind: 'post' | 'story'): StillDraft | null {
  try {
    return parseStill(window.localStorage.getItem(stillKey(newsId, kind)), Date.now())
  } catch {
    return null
  }
}
export function writeStill(newsId: string, kind: 'post' | 'story', d: Omit<StillDraft, 'v' | 'at'> | null): boolean {
  try {
    if (d) window.localStorage.setItem(stillKey(newsId, kind), JSON.stringify({ v: 1, at: Date.now(), ...d }))
    else window.localStorage.removeItem(stillKey(newsId, kind))
    return true
  } catch {
    return false
  }
}

/** Geri al / ileri al. Arka arkaya yazılan harfler tek adım sayılır. */
export type History<T> = { past: T[]; now: T; future: T[]; at: number }
export const startHistory = <T,>(now: T): History<T> => ({ past: [], now, future: [], at: 0 })
export function push<T>(h: History<T>, next: T, time: number): History<T> {
  const merge = h.past.length > 0 && time - h.at < 700
  return { past: merge ? h.past : [...h.past, h.now].slice(-40), now: next, future: [], at: time }
}
export const undo = <T,>(h: History<T>): History<T> => (h.past.length ? { past: h.past.slice(0, -1), now: h.past.at(-1)!, future: [h.now, ...h.future], at: 0 } : h)
export const redo = <T,>(h: History<T>): History<T> => (h.future.length ? { past: [...h.past, h.now], now: h.future[0]!, future: h.future.slice(1), at: 0 } : h)

/** Parmakla sürükleme: görsel parmağı izler; taşan pay yoksa o yönde kaymaz. */
export function dragFocus(f: { x: number; y: number; zoom: number }, dx: number, dy: number, box: { w: number; h: number }, photo: { w: number; h: number }): { x: number; y: number; zoom: number } {
  const s = Math.max(box.w / photo.w, box.h / photo.h) * f.zoom
  const go = (v: number, d: number, over: number) => (over > 1 ? Math.min(1, Math.max(0, v - d / over)) : v)
  return { ...f, x: go(f.x, dx, photo.w * s - box.w), y: go(f.y, dy, photo.h * s - box.h) }
}

export type SafeBox = { x: number; y: number; w: number; h: number; text: string }
/** 1080 × 1920 hikâyede uygulama düğmelerinin altında kalan yazılar. */
export function outsideStorySafe<T extends SafeBox>(boxes: T[]): T[] {
  return boxes.filter((b) => b.text.trim() && (b.y < 250 || b.y + b.h > 1920 - 340 || b.x < 40 || b.x + b.w > 1040))
}
