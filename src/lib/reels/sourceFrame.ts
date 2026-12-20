/**
 * KAYNAK VİDEONUN KENARLARI (20 Ara 2026): bazı videolar kaynakta başka orana yerleştirilmiş gelir; asıl görüntü
 * ortadadır, iki yanı (ya da altı / üstü) siyah veya aynı görüntünün bulanık hâliyle doldurulmuştur. Bu kenarlar
 * bulunur ve atılır; kalan asıl görüntü ekranı doldurur.
 *
 * Yöntem (ücretsiz, yerel): örnek karelerde kenar şeritleri ayrıntısızdır (siyah / bulanık), ortası ayrıntılıdır ve
 * aralarında her karede aynı yerde duran düz bir sınır çizgisi vardır. Üçü birden ve iki kenarda da yoksa dokunulmaz.
 */
export type FrameBox = { x: number; y: number; w: number; h: number } // kesir (0–1)

/** Video zaten 9:16 mı? Öyleyse kırpılmaz, kenarı da aranmaz (20 Ara, kullanıcı kararı). */
export const isReelShape = (w: number, h: number): boolean => w > 0 && h > 0 && Math.abs(w / h - 9 / 16) < 0.02

const MIN_BAR = 0.08
const MAX_BAR = 0.42

const quantile = (a: number[], q: number) => {
  const s = [...a].sort((m, n) => m - n)
  return s[Math.min(s.length - 1, Math.floor(s.length * q))] ?? 0
}

/** Bir eksende iki kenar şeridi: [baş, son] kesir; yoksa null. `at(k, along, f)` = eksendeki k. çizginin parlaklığı. */
function barsOnAxis(len: number, across: number, n: number, at: (k: number, a: number, f: number) => number): [number, number] | null {
  // her çizginin ayrıntısı (ikinci türev): bulanık ve düz alanda sıfıra yakın. Şeritteki logo / etiket birkaç
  // satırı bozar; bu yüzden satırların ortancası alınır.
  const detail: number[] = []
  const step: number[] = [0]
  for (let k = 0; k < len; k++) {
    const rows: number[] = []
    const edges: number[] = []
    for (let a = 1; a < across - 1; a++) {
      let d = 0
      let e = 0
      for (let f = 0; f < n; f++) {
        const v = at(k, a, f)
        d += Math.abs(at(k, a - 1, f) - 2 * v + at(k, a + 1, f))
        if (k > 0) e += Math.abs(v - at(k - 1, a, f))
      }
      rows.push(d / n)
      edges.push(e / n)
    }
    detail.push(quantile(rows, 0.5))
    if (k > 0) step.push(quantile(edges, 0.5))
  }
  const lo = Math.max(2, Math.floor(len * MIN_BAR))
  const hi = Math.floor(len * MAX_BAR)
  // ortadaki ayrıntı; kenardan içeri doğru ayrıntının başladığı ilk çizgi sınırdır
  const core = quantile(detail.slice(Math.floor(len * MAX_BAR), Math.ceil(len * (1 - MAX_BAR))), 0.5)
  if (core < 1.2) return null
  const busy = (k: number) => detail[k]! > core * 0.4 && detail[Math.min(len - 1, k + 1)]! > core * 0.4
  let a = 0
  while (a <= hi && !busy(a)) a++
  let b = len
  while (b >= len - hi && !(detail[b - 1]! > core * 0.4 && detail[b - 2]! > core * 0.4)) b--
  if (a < lo || a > hi || b > len - lo || b < len - hi) return null
  // sınır çizgisi: yakınındaki en belirgin basamak
  const snap = (k: number) => [-2, -1, 0, 1, 2].map((d) => k + d).reduce((m, i) => ((step[i] ?? 0) > (step[m] ?? 0) ? i : m), k)
  a = snap(a)
  b = snap(b)
  if (Math.abs(a - (len - b)) > Math.max(2, len * 0.04)) return null // kenarlar eşit değil
  const mean = (from: number, to: number) => detail.slice(from, to).reduce((s, v) => s + v, 0) / Math.max(1, to - from)
  const inner = mean(a + 1, b - 1)
  for (const [from, to, edge] of [[0, a - 1, a], [b + 1, len, b]] as const) {
    if (mean(from, to) > inner * 0.35) return null
    const calm = quantile(step.slice(Math.max(1, from), to), 0.5)
    if (step[edge]! < Math.max(5, calm * 3)) return null
  }
  // sınırdaki yarım çizgi görünmesin diye bir çizgi içeriden kesilir
  return [(a + 1) / len, (b - 1) / len]
}

/** RGB kareler (pw×ph×3) → asıl görüntünün kutusu; kenar yoksa null. */
export function findContentBox(frames: Uint8Array[], pw: number, ph: number): FrameBox | null {
  if (frames.length < 4) return null
  const gray = frames.map((f) => {
    const g = new Float32Array(pw * ph)
    for (let i = 0; i < g.length; i++) g[i] = 0.299 * f[i * 3]! + 0.587 * f[i * 3 + 1]! + 0.114 * f[i * 3 + 2]!
    return g
  })
  const cols = barsOnAxis(pw, ph, gray.length, (x, y, f) => gray[f]![y * pw + x]!)
  if (cols) return { x: cols[0], y: 0, w: cols[1] - cols[0], h: 1 }
  const rows = barsOnAxis(ph, pw, gray.length, (y, x, f) => gray[f]![y * pw + x]!)
  return rows ? { x: 0, y: rows[0], w: 1, h: rows[1] - rows[0] } : null
}

/** Kutuyu ffmpeg `crop` süzgecine çevirir (çift sayılar). */
export function contentCropFilter(box: FrameBox | null, srcW: number, srcH: number): string {
  if (!box) return ''
  const even = (v: number) => Math.round(v / 2) * 2
  const x = even(box.x * srcW)
  const y = even(box.y * srcH)
  const w = Math.min(srcW - x, even(box.w * srcW))
  const h = Math.min(srcH - y, even(box.h * srcH))
  return w >= 64 && h >= 64 ? `crop=${w}:${h}:${x}:${y}` : ''
}
