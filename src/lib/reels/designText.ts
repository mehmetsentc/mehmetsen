/** TASARIM ORTAK PARÇALARI: içerik / kare türleri, başlığı tekrar etmeyen açıklama, anlatım altyazısı. */
import type { SKRSContext2D } from '@napi-rs/canvas'
import type { KalipFacts } from './kalipFacts'
import { FONT_XB as XB } from './reelTheme'
export { designLabel } from './designLabel'

export type DesignContent = { headline: string; summary?: string | null; category: string; /** haber «son dakika» işaretli mi (etikette «Son Dakika») */ breaking?: boolean | null; place?: string | null; facts: KalipFacts; /** haber metni, satırları korunmuş (fikstür, puan durumu, skor listesi buradan okunur) */ source?: string | null; dateLabel?: string | null }

export type DesignFrame = { t: number; /** altyazı parçası ve görünürlüğü */ chunk?: string | null; chunkK?: number; /** karede görsel / video çizildi mi */ hasMedia: boolean; /** 1 = görünür, 0 = söndü */ out?: number }
export type DesignRenderer = { draw(ctx: SKRSContext2D, f: DesignFrame): void; /** altyazının taban çizgisi */ captionY: number; /** görselin yüksekliği (üstten) */ mediaH: number; /** dikey fotoğrafta yüzler üstte kalsın */ faceTop: boolean; /** tasarımın zemin rengi (fotoğrafın çevresi) */ bg?: string; bg2?: string; /** kendi kapanışı (yoksa ortak kapanış kartı) */ end?: (ctx: SKRSContext2D, et: number) => void }

const stems = (s: string) => new Set(s.toLocaleLowerCase('tr-TR').replace(/['’]\p{L}+/gu, '').split(/[^\p{L}\d]+/u).filter((w) => w.length > 2).map((w) => w.slice(0, 5)))
/** Cümle başlığı tekrar mı ediyor? Başlığın çoğu içinde ve eklediği yeni kelime azsa evet. */
export function repeatsHeadline(sentence: string, headline: string): boolean {
  const h = stems(headline), s = stems(sentence)
  if (!h.size || !s.size) return false
  const shared = [...h].filter((w) => s.has(w)).length
  const ratio = shared / h.size, added = s.size - shared
  return (ratio >= 0.6 && added < 4) || (ratio >= 0.8 && added < 6)
}

/** Kısa açıklama: özetin ilk cümlesi (tek satır, sığmazsa iki satır), yoksa metinden sığan ilk tam cümle; sığan yoksa yazılmaz. */
export function dekOf(c: DesignContent, lines: (s: string) => string[], maxLines: number): string[] | null {
  const clean = (s: string) => s.replace(/\s+/g, ' ').trim().replace(/[.…]+$/u, '')
  const list = [clean(c.summary ?? '').split(/(?<=[.!?])(?<!\d\.)\s+(?=[\p{Lu}\d"“«])/u)[0] ?? '', ...c.facts.sentences].map(clean).filter((s) => s.length > 8 && !repeatsHeadline(s, c.headline))
  for (const s of list) {
    const l = lines(s)
    if (l.length <= maxLines) return l
  }
  return null
}

/** Anlatım altyazısı: ilk yarı yazı renginde, devamı tasarımın vurgu renginde; tek satır, hafif kutu. */
export function captionBox(ctx: SKRSContext2D, chunk: string, o: { x: number; y: number; width: number; ink: string; acc: string; box: string; center?: boolean }) {
  const words = chunk.split(/\s+/).filter(Boolean)
  if (!words.length) return
  let z = 42
  for (const s of [42, 38, 34, 30]) { z = s; ctx.font = `${s}px ${XB}`; if (ctx.measureText(words.join(' ')).width <= o.width) break }
  const cut = words.length > 1 ? Math.max(1, Math.floor(words.length / 2)) : 0
  const a = cut ? `${words.slice(0, cut).join(' ')} ` : ''
  const b = words.slice(cut).join(' ')
  const wa = ctx.measureText(a).width, w = wa + ctx.measureText(b).width
  const x0 = o.center ? o.x - w / 2 : o.x
  ctx.beginPath(); ctx.roundRect(x0 - 16, o.y - 46, w + 32, 66, 12); ctx.fillStyle = o.box; ctx.fill()
  ctx.font = `${z}px ${XB}`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = o.ink; ctx.fillText(a, x0, o.y)
  ctx.fillStyle = o.acc; ctx.fillText(b, x0 + wa, o.y)
}
