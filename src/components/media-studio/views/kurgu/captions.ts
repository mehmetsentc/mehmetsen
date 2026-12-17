/** ALTYAZI — metni okunur satırlara böler ve süreye yayar. Motorda ayrı altyazı izi yoktur; satırlar «Altyazı» stilinde yazıdır. */
import { MAX_TEXTS, TEXT_MAX, newItemId, type TextItem } from '@/lib/edit/editProject'

export const CAPTION_CHARS = 42
export const isCaption = (x: Pick<TextItem, 'style' | 'sticker' | 'preset'>) => x.style === 'altyazi' && !x.sticker && !x.preset

/** Boş olmayan her satır ayrı altyazıdır; uzun satır cümle / kelime sınırından bölünür (kelime ortadan bölünmez). */
export function splitCaptions(text: string, max = CAPTION_CHARS): string[] {
  const out: string[] = []
  for (const sentence of text.replace(/([.!?…])\s+/g, '$1\n').split(/\n+/)) {
    // son satırda tek kelime kalmasın: satırlar yaklaşık eşit uzunlukta
    const len = sentence.trim().length
    const aim = len > max ? len / Math.ceil(len / max) : max
    let cur = ''
    for (const w of sentence.trim().split(/\s+/)) {
      if (!w) continue
      if (cur && (cur.length + 1 + w.length > max || (len > max && cur.length + w.length / 2 >= aim))) {
        out.push(cur)
        cur = w
      } else cur = cur ? `${cur} ${w}` : w
    }
    if (cur) out.push(cur)
  }
  return out.map((s) => s.slice(0, TEXT_MAX))
}

/** Satırları [from, to] aralığına harf sayısıyla orantılı dağıtır; aralık yoksa okuma hızıyla (≈15 harf/sn) uzar. */
export function buildCaptions(lines: string[], from: number, to: number | null, existing: number): { items: TextItem[]; dropped: number } {
  const use = lines.slice(0, Math.max(0, MAX_TEXTS - existing))
  const weight = use.map((l) => Math.max(8, l.length))
  const sum = weight.reduce((a, b) => a + b, 0)
  const span = to !== null && to - from >= use.length * 400 ? to - from : null
  let t = from
  const items = use.map((text, i): TextItem => {
    const len = span !== null ? (span * weight[i]!) / sum : Math.max(1200, Math.min(5000, (weight[i]! / 15) * 1000))
    const startMs = Math.round(t)
    t += len
    return { id: newItemId(), text, startMs, endMs: Math.max(startMs + 300, Math.round(t)), style: 'altyazi', x: 0.5, y: 0.8, size: 60, color: '#FFFFFF' }
  })
  return { items, dropped: lines.length - use.length }
}
