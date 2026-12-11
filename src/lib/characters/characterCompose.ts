import 'server-only'
/**
 * SIFIR MALİYET karakter tutarlılığı: karakterin onaylı görselinden düz zemin ayıklanır (kenardan
 * taşma dolgusu), sahne arka planı (ücretsiz çizim) üstüne karakterler yerleştirilir.
 * Konuşan karakter önde ve büyük; diğerleri yanlarda. Sunucu rolü bel hizasından ortada.
 */
import { createCanvas, loadImage, type Image } from '@napi-rs/canvas'

type Frame = { w: number; h: number }

/** Düz açık zemini saydam yapar (kenarlardan dolgu), kırpar → PNG. */
export async function cutoutCharacter(bytes: Buffer): Promise<Buffer> {
  const img = await loadImage(bytes)
  const W = img.width
  const H = img.height
  const c = createCanvas(W, H)
  const ctx = c.getContext('2d')
  ctx.drawImage(img, 0, 0)
  const data = ctx.getImageData(0, 0, W, H)
  const px = data.data
  // zemin rengi: dört köşe + kenar ortalarının ortalaması
  const samples = [[2, 2], [W - 3, 2], [2, H - 3], [W - 3, H - 3], [W >> 1, 2], [2, H >> 1], [W - 3, H >> 1]]
  let br = 0, bg = 0, bb = 0
  for (const [x, y] of samples) {
    const i = (y! * W + x!) * 4
    br += px[i]!
    bg += px[i + 1]!
    bb += px[i + 2]!
  }
  br /= samples.length
  bg /= samples.length
  bb /= samples.length
  const tol = 42 * 42
  const seen = new Uint8Array(W * H)
  const stack: number[] = []
  const near = (i: number) => {
    const dr = px[i * 4]! - br, dg = px[i * 4 + 1]! - bg, db = px[i * 4 + 2]! - bb
    return dr * dr + dg * dg + db * db <= tol
  }
  for (let x = 0; x < W; x++) stack.push(x, (H - 1) * W + x)
  for (let y = 0; y < H; y++) stack.push(y * W, y * W + W - 1)
  while (stack.length) {
    const i = stack.pop()!
    if (seen[i] || !near(i)) continue
    seen[i] = 1
    px[i * 4 + 3] = 0
    const x = i % W
    const y = (i / W) | 0
    if (x > 0) stack.push(i - 1)
    if (x < W - 1) stack.push(i + 1)
    if (y > 0) stack.push(i - W)
    if (y < H - 1) stack.push(i + W)
  }
  // yumuşak kenar: zemine komşu pikseller yarı saydam
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x
      if (seen[i]) continue
      if (seen[i - 1] || seen[i + 1] || seen[i - W] || seen[i + W]) px[i * 4 + 3] = Math.min(px[i * 4 + 3]!, 150)
    }
  }
  // kırp
  let x0 = W, y0 = H, x1 = 0, y1 = 0
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3]! > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  ctx.putImageData(data, 0, 0)
  if (x1 <= x0 || y1 <= y0) return c.encode('png')
  const out = createCanvas(x1 - x0 + 1, y1 - y0 + 1)
  out.getContext('2d').drawImage(c, x0, y0, x1 - x0 + 1, y1 - y0 + 1, 0, 0, x1 - x0 + 1, y1 - y0 + 1)
  return out.encode('png')
}

export type SceneActor = { id: string; cutout: Buffer; role: 'hikaye' | 'sunucu' | 'vlog' | 'genclik' | 'maskot' }

/** Arka plan (kare ya da herhangi oran) çerçeveye «cover» kırpılır, karakterler yerleştirilir → JPEG. */
export async function composeCharacterScene(background: Buffer, actors: SceneActor[], speakerId: string | null | undefined, frame: Frame): Promise<Buffer> {
  const { w: W, h: H } = frame
  const c = createCanvas(W, H)
  const ctx = c.getContext('2d')
  const bgImg = await loadImage(background)
  const s = Math.max(W / bgImg.width, H / bgImg.height)
  ctx.drawImage(bgImg, (W - bgImg.width * s) / 2, (H - bgImg.height * s) / 2, bgImg.width * s, bgImg.height * s)
  if (!actors.length) return c.encode('jpeg', 90)
  const imgs: Array<{ a: SceneActor; img: Image }> = []
  for (const a of actors) imgs.push({ a, img: await loadImage(a.cutout) })
  // konuşan ortada / önde; diğerleri iki yana
  const ordered = [...imgs].sort((p, q) => (p.a.id === speakerId ? -1 : q.a.id === speakerId ? 1 : 0))
  const vertical = H > W
  const ground = H * (vertical ? 0.9 : 0.96)
  const slots = ordered.length === 1 ? [0.5] : ordered.length === 2 ? [0.36, 0.68] : [0.5, 0.2, 0.8]
  const drawOrder = ordered.map((o, k) => ({ ...o, k })).sort((p, q) => (p.k === 0 ? 1 : q.k === 0 ? -1 : 0))
  for (const { a, img, k } of drawOrder) {
    const speaking = a.id === speakerId || (k === 0 && !speakerId)
    const presenter = a.role === 'sunucu' || a.role === 'vlog' || a.role === 'genclik'
    const maxH = H * (presenter ? (vertical ? 0.5 : 0.62) : vertical ? (speaking ? 0.58 : 0.46) : speaking ? 0.78 : 0.64)
    const maxW = W * (ordered.length === 1 ? 0.8 : 0.5)
    const sc = Math.min(maxH / img.height, maxW / img.width)
    const dw = img.width * sc
    const dh = img.height * sc
    const cx = W * (slots[k] ?? 0.5)
    const y = (presenter ? H * (vertical ? 0.92 : 1.0) : ground) - dh
    // yer gölgesi
    if (!presenter) {
      ctx.save()
      ctx.fillStyle = 'rgba(0,0,0,0.28)'
      ctx.beginPath()
      ctx.ellipse(cx, ground - 4, dw * 0.38, dh * 0.035, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    ctx.save()
    if (!speaking && ordered.length > 1) ctx.filter = 'brightness(0.88)'
    ctx.drawImage(img, cx - dw / 2, y, dw, dh)
    ctx.restore()
  }
  return c.encode('jpeg', 90)
}
