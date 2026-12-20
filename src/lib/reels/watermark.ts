/**
 * BAŞKA KANAL LOGOSU (Aralık 2026): kaynak videolarda köşede duran ajans / site logosu
 * (Sondakika.com, İHA, DHA …) bulunur ve ffmpeg `delogo` ile silinir. Instagram başka kanal
 * filigranı taşıyan videoyu daha az kişiye gösterir.
 *
 * Yöntem (ücretsiz, yerel): videodan ~24 küçük gri kare alınır. Logo her karede aynı yerde
 * durur: zamanla değişmez (düşük sapma) ama ortalama görüntüde keskin kenar bırakır. Bu tür
 * pikseller köşelerde ya da alt şeritte yoğunlaşıyorsa o bölge kutu olarak döner.
 * Kamera sabitse (güvenlik kamerası) sahne de değişmediği için yalnız kırmızı / turuncu logo
 * rengi (ajans logoları) aranır.
 */
import { spawn } from 'node:child_process'
import { contentCropFilter, findContentBox, isReelShape } from './sourceFrame'

const PW = 192
const PH = 108
const SAMPLES = 24

export type LogoBox = { x: number; y: number; w: number; h: number } // kesir (0–1)

/** Kırmızı / turuncu, doygun piksel (ajans logoları: Sondakika.com, İHA, DHA, AA …). */
function brandRed(r: number, g: number, b: number): boolean {
  return r > 120 && g < r * 0.78 && b < r * 0.6 && r - Math.min(g, b) > 70
}

/** Saf analiz: RGB kareler (PW×PH×3) → logo kutuları. Test edilebilir. */
export function findStaticOverlays(frames: Uint8Array[], pw = PW, ph = PH): LogoBox[] {
  const n = frames.length
  if (n < 8) return []
  const N = pw * ph
  const mean = new Float32Array(N)
  const sq = new Float32Array(N)
  const red = new Uint16Array(N)
  for (const f of frames) {
    for (let i = 0; i < N; i++) {
      const r = f[i * 3], g = f[i * 3 + 1], b = f[i * 3 + 2]
      const v = 0.299 * r + 0.587 * g + 0.114 * b
      mean[i] += v
      sq[i] += v * v
      if (brandRed(r, g, b)) red[i]++
    }
  }
  const sd = new Float32Array(N)
  for (let i = 0; i < N; i++) { mean[i] /= n; sd[i] = Math.sqrt(Math.max(0, sq[i] / n - mean[i] * mean[i])) }
  // sahne hareketi: orta bölgenin sapma medyanı düşükse kamera sabit → yalnız renk ipucu kullanılır
  const center: number[] = []
  for (let y = Math.floor(ph * 0.3); y < ph * 0.7; y++) for (let x = Math.floor(pw * 0.3); x < pw * 0.7; x++) center.push(sd[y * pw + x])
  center.sort((a, b) => a - b)
  const moving = (center[center.length >> 1] ?? 0) >= 6
  const cand = new Uint8Array(N)
  for (let y = 1; y < ph - 1; y++) {
    for (let x = 1; x < pw - 1; x++) {
      const i = y * pw + x
      // logo rengi her karede aynı yerde: parlaklığı (yarı saydam logo) değişse de sayılır
      const alwaysRed = red[i] >= n * 0.85
      const g = Math.abs(mean[i + 1] - mean[i - 1]) + Math.abs(mean[i + pw] - mean[i - pw])
      if (alwaysRed || (moving && sd[i] < 7 && g > 36)) cand[i] = 1
    }
  }
  const zones = [
    { x0: 0, x1: 0.34, y0: 0, y1: 0.3 },
    { x0: 0.66, x1: 1, y0: 0, y1: 0.3 },
    { x0: 0, x1: 0.34, y0: 0.7, y1: 1 },
    { x0: 0.66, x1: 1, y0: 0.7, y1: 1 },
  ]
  const out: LogoBox[] = []
  for (const z of zones) {
    const X0 = Math.floor(z.x0 * pw), X1 = Math.ceil(z.x1 * pw), Y0 = Math.floor(z.y0 * ph), Y1 = Math.ceil(z.y1 * ph)
    // satır / sütun başına aday sayısı; tek tük gürültü sayılmaz
    const rows = new Array(Y1 - Y0).fill(0)
    const cols = new Array(X1 - X0).fill(0)
    let count = 0
    for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) if (cand[y * pw + x]) { rows[y - Y0]++; cols[x - X0]++; count++ }
    if (count < 24) continue
    const ry = rows.map((c, i) => (c >= 2 ? i : -1)).filter((i) => i >= 0)
    const cx = cols.map((c, i) => (c >= 2 ? i : -1)).filter((i) => i >= 0)
    if (ry.length < 3 || cx.length < 6) continue
    const bx0 = X0 + cx[0] - 3, bx1 = X0 + cx[cx.length - 1] + 4
    const by0 = Y0 + ry[0] - 3, by1 = Y0 + ry[ry.length - 1] + 4
    const w = (bx1 - bx0) / pw
    let h = (by1 - by0) / ph
    // site logosunun altında çoğu zaman ince, yarı saydam ajans satırı (İHA, DHA) olur; küçük
    // çözünürlükte görünmez. Tek satırlık üst logo kutusu bu satırı da kapsayacak kadar uzatılır.
    if (z.y0 === 0 && h < 0.17) h = Math.min(0.3 - by0 / ph, 0.2)
    // bölgenin neredeyse tamamı «sabit kenar» ise logo değil, sabit sahne parçası (bina, yazı tabelası)
    if (w > 0.36 || h > 0.3) continue
    const density = count / Math.max(1, (bx1 - bx0) * (by1 - by0))
    if (density < 0.08) continue
    out.push({ x: Math.max(0, bx0 / pw), y: Math.max(0, by0 / ph), w, h })
  }
  return out
}

/** Kutuları kaynak çözünürlüğünde `delogo` süzgecine çevirir (çerçeve içinde kalmalı). */
export function delogoFilter(boxes: LogoBox[], srcW: number, srcH: number): string {
  return boxes
    .map((b) => {
      const x = Math.max(1, Math.round(b.x * srcW))
      const y = Math.max(1, Math.round(b.y * srcH))
      const w = Math.min(srcW - x - 1, Math.round(b.w * srcW))
      const h = Math.min(srcH - y - 1, Math.round(b.h * srcH))
      return w > 4 && h > 4 ? `delogo=x=${x}:y=${y}:w=${w}:h=${h}` : ''
    })
    .filter(Boolean)
    .join(',')
}

const cache = new Map<string, Promise<string>>()

/**
 * Dosya için `delogo=…,crop=…,` öneki: logo silinir, kaynakta eklenmiş siyah / bulanık kenarlar atılır (ikisi de yoksa boş). Dosya başına bir kez hesaplanır; hata ya da
 * zaman aşımında boş döner (video yine üretilir). REELS_DELOGO=off kapatır.
 */
export function logoFilterPrefix(ffmpeg: string, file: string): Promise<string> {
  if (process.env.REELS_DELOGO === 'off') return Promise.resolve('')
  let p = cache.get(file)
  if (!p) {
    p = analyse(ffmpeg, file).catch(() => '')
    cache.set(file, p)
    if (cache.size > 64) cache.delete(cache.keys().next().value as string)
  }
  return p
}

function analyse(ffmpeg: string, file: string): Promise<string> {
  return new Promise((resolve) => {
    const proc = spawn(ffmpeg, [
      '-hide_banner', '-i', file,
      '-vf', `select='not(mod(n\\,12))',scale=${PW}:${PH},format=rgb24`, '-vsync', '0',
      '-frames:v', String(SAMPLES), '-an', '-f', 'rawvideo', '-',
    ], { stdio: ['ignore', 'pipe', 'pipe'] })
    const chunks: Buffer[] = []
    let err = ''
    const timer = setTimeout(() => proc.kill('SIGKILL'), 20_000)
    proc.stdout.on('data', (c: Buffer) => chunks.push(c))
    proc.stderr.on('data', (c: Buffer) => { if (err.length < 20_000) err += c.toString() })
    proc.on('error', () => { clearTimeout(timer); resolve('') })
    proc.on('close', () => {
      clearTimeout(timer)
      const dim = err.match(/Video:[^\n]*?(\d{2,5})x(\d{2,5})/)
      if (!dim) return resolve('')
      let srcW = Number(dim[1]), srcH = Number(dim[2])
      if (/rotation of -?90|displaymatrix: rotation of -?90/.test(err)) [srcW, srcH] = [srcH, srcW]
      const all = Buffer.concat(chunks)
      const size = PW * PH * 3
      const frames: Uint8Array[] = []
      for (let o = 0; o + size <= all.length; o += size) frames.push(all.subarray(o, o + size))
      const f = [delogoFilter(findStaticOverlays(frames), srcW, srcH), isReelShape(srcW, srcH) ? '' : contentCropFilter(findContentBox(frames, PW, PH), srcW, srcH)].filter(Boolean)
      resolve(f.length ? `${f.join(',')},` : '')
    })
  })
}
