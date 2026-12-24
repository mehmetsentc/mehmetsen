/** İki metnin satır farkı (en uzun ortak alt dizi). Yalnız gösterim içindir; hiçbir şey yazmaz. */
export type DiffLine = { kind: 'same' | 'add' | 'del'; text: string }

/** Tablo n × m büyür; sınırı aşan metinde null döner ve ekran farkı göstermez. */
export const DIFF_MAX_LINES = 1500

export function lineDiff(before: string, after: string): DiffLine[] | null {
  const a = before.split('\n')
  const b = after.split('\n')
  if (a.length > DIFF_MAX_LINES || b.length > DIFF_MAX_LINES) return null
  const w = b.length + 1
  const t = new Uint16Array((a.length + 1) * w)
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      t[i * w + j] = a[i] === b[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1])
    }
  }
  const out: DiffLine[] = []
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      out.push({ kind: 'same', text: a[i] })
      i++
      j++
    } else if (i < a.length && (j >= b.length || t[(i + 1) * w + j] >= t[i * w + j + 1])) out.push({ kind: 'del', text: a[i++] })
    else out.push({ kind: 'add', text: b[j++] })
  }
  return out
}
