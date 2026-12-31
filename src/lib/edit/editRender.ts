import 'server-only'

/**
 * KURGU — renders an edit project to a public MP4 + cover JPEG.
 * Sources are downloaded once per render to /tmp (videos ≤ 200 MB, HLS converted),
 * text overlays are drawn as full-canvas PNGs, the closing card is drawn at the canvas
 * shape, ffmpeg runs without a shell with a hard time limit.
 * Output: edit/{projectId}/{renderKey}.mp4 (+ .jpg) — an unchanged project is never rendered twice.
 */
import { spawn } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createCanvas, loadImage, Path2D } from '@napi-rs/canvas'
import { getAdminStorage } from '@/lib/firebase/admin'
import { FONT_MD, FONT_XB, bedPath, ensureFonts, resolveFfmpegPath, roundRectPath } from '@/lib/reels/reelTheme'
import { wrapLines } from '@/lib/reels/timeline'
import { composeOutroStill } from '@/lib/story/storyOverlay'
import { FRAMES } from '@/lib/story/storyProject'
import { drawPreset, textPreset } from './textPresets'
import { drawSticker, setStickerPath2D, sticker } from './stickers'
import { canvasSize, timeline, voiceHoldMs, type EditAsset, type EditProject, type TextItem, type VideoClip } from './editProject'
import { scoreBlocks, scoreSamples, wavHeader } from './score'
import { jobProgress, jobStep } from '@/lib/jobs/jobContext'
import { needsSections, sectionsOf, sectionTexts } from './editSections'
import { autoEditPreset, closingSegmentArgs, editFfmpegArgs, flatClip, hdrKindOf, joinSegmentsArgs, stillArgs, type BuildClip, type EditPreset, type HdrKind } from './editFfmpeg'
import { accountMarkMeta } from '@/lib/social/accountMarkRules'

const BUCKET = process.env.FIREBASE_STORAGE_BUCKET ?? `${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.firebasestorage.app`
/**
 * KURGU SÜRE SINIRI: iş Vercel'de en fazla 800 sn sürer (maxDuration). ffmpeg'e indirme ve
 * hazırlıktan kalan süre verilir; kapak + yükleme için 40 sn ayrılır. (Eskiden sabit 600 sn.)
 */
const EDIT_RENDER_BUDGET_MS = 770_000
const UPLOAD_RESERVE_MS = 40_000
const MIN_FFMPEG_MS = 120_000
/** Railway video işçisinde Vercel'in 800 sn sınırı yok (iş kalp atışıyla izlenir): uzun proje 40 dk'ya kadar sürebilir. */
const RAILWAY_FFMPEG_MS = 40 * 60 * 1000
/** 20 dakikalık video, işçi başka bir işle paylaşılırken de bitebilsin. */
const RAILWAY_LONG_MS = 80 * 60 * 1000
export const ffmpegBudgetMs = (elapsedMs: number, onRailway = !!process.env.RAILWAY_SERVICE_ID) =>
  onRailway ? RAILWAY_FFMPEG_MS : Math.max(MIN_FFMPEG_MS, EDIT_RENDER_BUDGET_MS - UPLOAD_RESERVE_MS - Math.max(0, elapsedMs))
const SCORE_RATE = 32_000
const MAX_BYTES = 200 * 1024 * 1024
const publicUrl = (name: string) => `https://storage.googleapis.com/${BUCKET}/${name}`

export const editOutputPath = (id: string, key: string, ext: 'mp4' | 'jpg') => `edit/${id.replace(/[^A-Za-z0-9_-]/g, '_')}/${key}.${ext}`

function run(bin: string, args: string[], timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { shell: false, stdio: ['ignore', 'ignore', 'pipe'] })
    let err = ''
    child.stderr.on('data', (d: Buffer) => {
      if (err.length < 20_000) err += d.toString()
    })
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      reject(new Error(`Video işleme zaman aşımına uğradı (${Math.round(timeoutMs / 60000)} dk). Proje çok uzun ya da kaynak videolar çok büyük; videoyu kısaltın ya da parçalara bölün.`))
    }, timeoutMs)
    child.on('error', (e) => {
      clearTimeout(timer)
      reject(e)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code === 0) resolve(err)
      else {
        // ilk satırlar asıl nedeni, son satırlar sonucu söyler
        const log = err.replace(/\/[^\s'"]+/g, '<path>')
        console.warn('[edit-render] ffmpeg failed', code, log.length > 1200 ? `${log.slice(0, 600)} … ${log.slice(-600)}` : log)
        reject(new Error(`Video işlenemedi (ffmpeg ${code})`))
      }
    })
  })
}

/** Size + audio presence from the ffmpeg banner. */
async function probe(bin: string, file: string): Promise<{ w: number; h: number; hasAudio: boolean; hdr: HdrKind }> {
  const err = await new Promise<string>((resolve) => {
    const p = spawn(bin, ['-hide_banner', '-i', file], { shell: false, stdio: ['ignore', 'ignore', 'pipe'] })
    let e = ''
    p.stderr.on('data', (d: Buffer) => {
      if (e.length < 20_000) e += d.toString()
    })
    const t = setTimeout(() => p.kill('SIGKILL'), 20_000)
    p.on('close', () => (clearTimeout(t), resolve(e)))
    p.on('error', () => (clearTimeout(t), resolve('')))
  })
  const m = err.match(/Video:.*?(\d{2,5})x(\d{2,5})/)
  const rot = /rotate\s*:\s*-?(90|270)|rotation of -?(90|270)/.test(err)
  const w = m ? Number(m[1]) : 0
  const h = m ? Number(m[2]) : 0
  return { w: rot ? h : w, h: rot ? w : h, hasAudio: /Stream #\d+:\d+.*Audio:/.test(err), hdr: hdrKindOf(err) }
}

/** ffmpeg ikilisinde zscale (zimg) var mı — HDR → SDR dönüşümü için; yoksa dönüşüm atlanır, render bozulmaz. */
let zscaleCache: Promise<boolean> | null = null
function hasZscale(bin: string): Promise<boolean> {
  zscaleCache ??= new Promise<boolean>((resolve) => {
    const p = spawn(bin, ['-hide_banner', '-filters'], { shell: false, stdio: ['ignore', 'pipe', 'ignore'] })
    let o = ''
    p.stdout.on('data', (d: Buffer) => (o += d.toString()))
    const t = setTimeout(() => p.kill('SIGKILL'), 15_000)
    p.on('close', () => (clearTimeout(t), resolve(/\bzscale\b/.test(o))))
    p.on('error', () => (clearTimeout(t), resolve(false)))
  })
  return zscaleCache
}

async function fetchTo(url: string, out: string): Promise<void> {
  const res = await fetch(url, { signal: AbortSignal.timeout(120_000) })
  if (!res.ok) throw new Error(`Medya indirilemedi (HTTP ${res.status})`)
  const buf = Buffer.from(await res.arrayBuffer())
  if (!buf.byteLength || buf.byteLength > MAX_BYTES) throw new Error('Medya dosyası boş ya da 200 MB sınırını aşıyor')
  await fs.writeFile(out, buf)
}

async function fetchAsset(a: EditAsset, dir: string): Promise<string> {
  const out = path.join(dir, `asset_${a.id}`)
  if (a.kind === 'video') {
    const { prepareSourceVideo } = await import('@/lib/reels/sourceVideo')
    const v = await prepareSourceVideo({
      url: a.url,
      origin: /firebasestorage|storage\.googleapis\.com|nahaber\.com|r2\.dev|r2\.cloudflarestorage/i.test(a.url) ? 'nahaber' : 'external',
      hls: /\.m3u8(\?|$)/i.test(a.url),
      tag: `edit_${a.id}`,
    })
    if (!v.ok) throw new Error(`«${a.name}» indirilemedi`)
    await fs.copyFile(v.path, out)
    await fs.rm(v.path, { force: true }).catch(() => undefined)
    return out
  }
  await fetchTo(a.url, out)
  return a.kind === 'image' ? normalizeImage(out) : out
}

/**
 * Görsel girdiler ffmpeg'e `-loop 1` ile (image2) verilir. AVIF / HEIC / WebP gibi biçimler
 * başka bir okuyucuyla açıldığından «Option loop not found» hatası verir (Biletix AVIF kullanır).
 * JPEG / PNG dışındaki görseller bir kez PNG'ye çevrilir.
 */
async function normalizeImage(file: string): Promise<string> {
  const fh = await fs.open(file, 'r')
  const head = Buffer.alloc(4)
  try {
    await fh.read(head, 0, 4, 0)
  } finally {
    await fh.close()
  }
  const jpeg = head[0] === 0xff && head[1] === 0xd8
  const png = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47
  if (jpeg || png) return file
  const ffmpeg = await resolveFfmpegPath()
  const out = `${file}.png`
  try {
    await run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-i', file, '-map', '0:v:0', '-frames:v', '1', '-update', '1', out], 60_000)
  } catch {
    throw new Error('Görsel okunamadı (desteklenmeyen biçim)')
  }
  return out
}

/** One text overlay as a transparent full-canvas PNG. */
export async function drawTextPng(t: TextItem, W: number, H: number, file: string, root = process.cwd()): Promise<void> {
  ensureFonts(root)
  const canvas = createCanvas(W, H)
  const ctx = canvas.getContext('2d')
  const k = Math.min(W, H) / 1080
  const size = Math.round(t.size * k)
  if (t.sticker && sticker(t.sticker)) {
    // ÇIKARTMA: editör galerisiyle aynı çizim kodu
    setStickerPath2D(Path2D)
    drawSticker(ctx as unknown as CanvasRenderingContext2D, t.sticker, { cx: t.x * W, cy: t.y * H, size })
    await fs.writeFile(file, await canvas.encode('png'))
    return
  }
  const preset = textPreset(t.preset)
  if (preset) {
    // YAZI ŞABLONU: editör önizlemesiyle aynı çizim kodu
    drawPreset(ctx as unknown as CanvasRenderingContext2D, preset.spec, t.text, { cx: t.x * W, cy: t.y * H, size, maxW: W * 0.84, color: t.color })
    await fs.writeFile(file, await canvas.encode('png'))
    return
  }
  const bold = t.style !== 'altyazi' && t.style !== 'sade'
  ctx.font = `${size}px ${bold ? FONT_XB : FONT_MD}`
  const maxW = W * (t.style === 'altbant' ? 0.86 : 0.84)
  const lines = wrapLines((x) => ctx.measureText(x).width, t.text, maxW, 6)
  const lh = Math.round(size * 1.2)
  const blockH = lines.length * lh
  const widths = lines.map((l) => ctx.measureText(l).width)
  const bw = Math.max(...widths)
  const cx = t.x * W
  const cy = t.y * H
  const top = cy - blockH / 2
  const pad = Math.round(size * 0.35)
  ctx.textBaseline = 'top'
  if (t.style === 'altbant') {
    const x0 = Math.max(0, cx - bw / 2 - pad)
    ctx.fillStyle = 'rgba(227,27,35,0.95)'
    ctx.fillRect(x0, top - pad, bw + pad * 2, blockH + pad * 2)
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(x0, top + blockH + pad, bw + pad * 2, Math.max(3, Math.round(6 * k)))
    ctx.fillStyle = t.color
    lines.forEach((l, i) => ctx.fillText(l, x0 + pad, top + i * lh))
  } else if (t.style === 'etiket') {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate((-3 * Math.PI) / 180)
    ctx.fillStyle = '#FACC15'
    roundRectPath(ctx, -bw / 2 - pad, -blockH / 2 - pad * 0.6, bw + pad * 2, blockH + pad * 1.2, Math.round(10 * k))
    ctx.fill()
    ctx.fillStyle = '#111111'
    lines.forEach((l, i) => ctx.fillText(l, -widths[i]! / 2, -blockH / 2 + i * lh))
    ctx.restore()
  } else if (t.style === 'altyazi') {
    lines.forEach((l, i) => {
      const w = widths[i]!
      ctx.fillStyle = 'rgba(0,0,0,0.62)'
      roundRectPath(ctx, cx - w / 2 - pad, top + i * lh - pad * 0.35, w + pad * 2, lh + pad * 0.5, Math.round(10 * k))
      ctx.fill()
      ctx.fillStyle = t.color
      ctx.fillText(l, cx - w / 2, top + i * lh)
    })
  } else {
    // baslik / sade: text with a soft shadow
    ctx.shadowColor = 'rgba(0,0,0,0.75)'
    ctx.shadowBlur = Math.round(14 * k)
    ctx.shadowOffsetY = Math.round(3 * k)
    ctx.fillStyle = t.color
    lines.forEach((l, i) => ctx.fillText(l, cx - widths[i]! / 2, top + i * lh))
  }
  await fs.writeFile(file, await canvas.encode('png'))
}

/** Görselin tuvaldeki yerini ve rengini belirleyen alanlar (süre, efekt ve geçiş hariç). */
const flatOf = ({ crop, rotate, flipH, scale, posX, posY, fit, brightness, contrast, saturation, filter }: VideoClip) => [crop, rotate, flipH, scale, posX, posY, fit, brightness, contrast, saturation, filter]
/** İki iş yan yana: süzgeçler çok çekirdeği dolduramaz, üçüncüsü belleği zorlar. İlk hata ötekini bekleyip döner. */
async function inPairs<T>(items: T[], run: (x: T) => Promise<void>): Promise<void> {
  let next = 0
  let failed: unknown = null
  const lane = async () => { while (next < items.length && !failed) await run(items[next++]!).catch((e) => { failed ??= e }) }
  await Promise.all([lane(), lane()])
  if (failed) throw failed
}

export interface EditRenderOutput {
  outputUrl: string
  coverUrl: string | null
  seconds: number
  reused: boolean
}

export interface EditRenderOptions {
  /** REKLAM STÜDYOSU: katmanları kendi stilleriyle çizer (yoksa KURGU yazı stilleri) */
  drawText?: (t: TextItem, W: number, H: number, file: string, root: string) => Promise<void>
  /**
   * Kaynak videolar 1080'den küçükse tuval kaynağa göre küçültülür (en az 720):
   * büyütmek kalite katmaz, yalnız süreyi uzatır (576×1024 kaynak → 720×1280, ~2,2 kat az piksel).
   */
  fitSource?: boolean
  /** klibin kendi sesi seslendirme konuşurken kısılır */
  duckUnderVoice?: boolean
  /** H.264 CRF; reklamlar 17 ile daha yüksek kalitede kodlanır */
  crf?: number
  preset?: EditPreset
}

/** kısa kenarı `short` olacak şekilde tuvali küçültür (çift sayılar) */
export function shrinkCanvas([W, H]: [number, number], sources: Array<{ w: number; h: number }>): [number, number] {
  const srcShort = Math.max(0, ...sources.map((x) => Math.min(x.w, x.h)))
  if (!srcShort) return [W, H]
  const short = Math.max(720, Math.min(Math.min(W, H), srcShort))
  const k = short / Math.min(W, H)
  if (k >= 1) return [W, H]
  const even = (n: number) => Math.round((n * k) / 2) * 2
  return [even(W), even(H)]
}

/**
 * Tam kare saydam PNG'yi dolu bölgelerine kırpar (yatay şeritler): bindirme yalnız o alanda yapılır.
 * Sinema bantları gibi üst+alt öğeler iki ayrı küçük parça olur. Boş PNG → [].
 */
export async function cropOverlay(file: string): Promise<Array<{ png: string; x: number; y: number }>> {
  const img = await loadImage(await fs.readFile(file))
  const W = img.width
  const H = img.height
  const c = createCanvas(W, H)
  const ctx = c.getContext('2d')
  ctx.drawImage(img, 0, 0)
  const data = ctx.getImageData(0, 0, W, H).data
  const rowMin: number[] = new Array(H).fill(-1)
  const rowMax: number[] = new Array(H).fill(-1)
  for (let y = 0; y < H; y++) {
    const o = y * W * 4
    let mn = -1
    let mx = -1
    for (let x = 0; x < W; x++) if (data[o + x * 4 + 3]! > 2) {
      if (mn < 0) mn = x
      mx = x
    }
    rowMin[y] = mn
    rowMax[y] = mx
  }
  // dolu satırları şeritlere ayır (aradaki 24+ boş satır yeni şerit)
  const bands: Array<{ y0: number; y1: number; x0: number; x1: number }> = []
  let cur: { y0: number; y1: number; x0: number; x1: number } | null = null
  let gap = 0
  for (let y = 0; y < H; y++) {
    if (rowMin[y]! >= 0) {
      if (cur && gap < 24) {
        cur.y1 = y
        cur.x0 = Math.min(cur.x0, rowMin[y]!)
        cur.x1 = Math.max(cur.x1, rowMax[y]!)
      } else {
        cur = { y0: y, y1: y, x0: rowMin[y]!, x1: rowMax[y]! }
        bands.push(cur)
      }
      gap = 0
    } else gap++
  }
  const out: Array<{ png: string; x: number; y: number }> = []
  for (const [i, b] of bands.entries()) {
    // çift sayılı konum/boyut (yuv420 bindirmesinde kayma olmasın)
    const x = Math.max(0, b.x0 - (b.x0 % 2))
    const y = Math.max(0, b.y0 - (b.y0 % 2))
    const w = Math.min(W - x, b.x1 - x + 2)
    const h = Math.min(H - y, b.y1 - y + 2)
    const cc = createCanvas(w, h)
    cc.getContext('2d').drawImage(img, x, y, w, h, 0, 0, w, h)
    const png = file.replace(/\.png$/, `_${i}.png`)
    await fs.writeFile(png, await cc.encode('png'))
    out.push({ png, x, y })
  }
  return out
}

export async function renderEditProject(p: EditProject, key: string, onStep?: (s: string) => void, opts: EditRenderOptions = {}): Promise<EditRenderOutput> {
  const startedAt = Date.now()
  const bucket = getAdminStorage().bucket(BUCKET)
  const mp4Name = editOutputPath(p.id, key, 'mp4')
  const jpgName = editOutputPath(p.id, key, 'jpg')
  const tl = timeline(p.clips)
  const holdMs = voiceHoldMs(tl.total, p.audio, p.assets, p.aspect)
  const seconds = (tl.total + holdMs) / 1000 + (p.closing ? 2.6 : 0)
  const [exists] = await bucket.file(mp4Name).exists().catch(() => [false] as [boolean])
  if (exists) {
    const [jpg] = await bucket.file(jpgName).exists().catch(() => [false] as [boolean])
    return { outputUrl: publicUrl(mp4Name), coverUrl: jpg ? publicUrl(jpgName) : null, seconds, reused: true }
  }
  const root = process.cwd()
  const ffmpeg = await resolveFfmpegPath()
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'edit-'))
  try {
    // 1. media (each asset once)
    const files = new Map<string, string>()
    const info = new Map<string, { w: number; h: number; hasAudio: boolean; hdr: HdrKind }>()
    const used = new Set([...p.clips.map((c) => c.assetId), ...p.audio.map((a) => a.assetId).filter((x): x is string => !!x)])
    let i = 0
    for (const a of p.assets) {
      if (!used.has(a.id)) continue
      onStep?.(`medya indiriliyor ${++i}/${used.size}`)
      const f = await fetchAsset(a, dir)
      files.set(a.id, f)
      if (a.kind !== 'audio') info.set(a.id, await probe(ffmpeg, f))
    }
    const firstVideo = p.clips.map((c) => info.get(c.assetId)).find((x) => x && x.w && x.h) ?? null
    const full = canvasSize(p.aspect, firstVideo)
    const [W, H] = opts.fitSource ? shrinkCanvas(full, [...info.values()].filter((x) => x.w && x.h)) : full

    // 2. text overlays (dolu bölgelerine kırpılmış — tam kare bindirme yavaş)
    const texts: Array<{ item: TextItem; png: string; x?: number; y?: number }> = []
    for (const t of p.texts) {
      if (t.startMs >= tl.total) continue
      const png = path.join(dir, `text_${t.id}.png`)
      await (opts.drawText ?? drawTextPng)(t, W, H, png, root)
      const parts = await cropOverlay(png).catch(() => null)
      if (!parts) texts.push({ item: t, png })
      else for (const part of parts) texts.push({ item: t, ...part })
    }

    // 3. audio items
    const audio: Array<{ item: (typeof p.audio)[number]; path: string; loop: boolean }> = []
    for (const x of p.audio) {
      if (x.startMs >= tl.total + holdMs) continue
      if (x.assetId) {
        const f = files.get(x.assetId)
        if (f) audio.push({ item: x, path: f, loop: false })
        continue
      }
      if (x.kind === 'sfx') {
        const fx = x.sfx ? path.join(root, 'src/lib/reels/assets/audio/broadcast', `${x.sfx}.wav`) : null
        if (fx && (await fs.stat(fx).then(() => true).catch(() => false))) audio.push({ item: x, path: fx, loop: false })
        else console.warn('[edit-render] ses efekti dosyası yok', x.sfx)
        continue
      }
      if (x.score) {
        // MÜZİK MOTORU: tarif burada sese dönüşür; bloklar arasında işçi kalp atışına yer bırakılır
        onStep?.('müzik besteleniyor')
        const ms = (x.inMs ?? 0) + ((x.endMs ?? tl.total + holdMs) - x.startMs) * (x.speed ?? 1) + 100
        const wav = path.join(dir, `score_${x.id}.wav`)
        const fh = await fs.open(wav, 'w')
        try {
          await fh.write(wavHeader(scoreSamples(ms, SCORE_RATE), SCORE_RATE))
          for (const b of scoreBlocks(x.score, ms, SCORE_RATE)) {
            await fh.write(new Uint8Array(b.buffer))
            await new Promise((r) => setImmediate(r))
          }
        } finally {
          await fh.close()
        }
        audio.push({ item: x, path: wav, loop: false })
        continue
      }
      const bed = bedPath(root, x.music)
      if (bed && (await fs.stat(bed).then(() => true).catch(() => false))) audio.push({ item: x, path: bed, loop: true })
      else console.warn('[edit-render] müzik dosyası yok', x.music)
    }

    // 4. closing card at the canvas shape
    let outro: { image: string; sting: string | null } | null = null
    if (p.closing) {
      try {
        const base = H > W ? FRAMES.vertical : FRAMES.horizontal
        const img = path.join(dir, 'outro.jpg')
        await composeOutroStill({ style: 'haber', outFile: img, frame: { ...base, w: W, h: H, stillW: W, stillH: H } })
        const sting = path.join(root, 'src/lib/reels/assets/audio/broadcast/outro-soft.wav')
        outro = { image: img, sting: (await fs.stat(sting).then(() => true).catch(() => false)) ? sting : null }
      } catch (err) {
        console.warn('[edit-render] kapanış kartı hazırlanamadı', err instanceof Error ? err.message : err)
      }
    }

    // 5. render
    const canTonemap = [...info.values()].some((x) => x.hdr) ? await hasZscale(ffmpeg) : false
    if (!canTonemap && [...info.values()].some((x) => x.hdr)) console.warn('[edit-render] HDR kaynak var ama ffmpeg zscale içermiyor; renk dönüşümü atlandı')
    const clips: BuildClip[] = p.clips.map((c) => {
      const a = p.assets.find((x) => x.id === c.assetId)!
      return { clip: c, kind: a.kind === 'image' ? 'image' : 'video', path: files.get(a.id)!, hasAudio: !!info.get(a.id)?.hasAudio, hdr: a.kind === 'image' || !canTonemap ? null : (info.get(a.id)?.hdr ?? null) }
    })
    const out = path.join(dir, 'out.mp4')
    const jpg = path.join(dir, 'cover.jpg')
    // ağır projede daha hızlı kodlama (editör / reklam kendi hızını verirse o geçerli)
    const long = needsSections(p)
    // bölümlü üretimde süre sınırı geniştir: dosya boyutu ve kalite için «superfast» yeter
    const preset = opts.preset ?? (long ? 'superfast' : autoEditPreset({
      seconds,
      srcPixels: Math.max(0, ...[...info.values()].map((x) => x.w * x.h)),
      hdrClips: clips.filter((c) => c.hdr).length,
      zoomClips: p.clips.filter((c) => c.animIn === 'zoom' || c.animOut === 'zoom').length,
    }))
    if (preset !== 'veryfast') console.info('[edit-render] ağır proje, hızlı kodlama', preset, Math.round(seconds), 'sn')
    onStep?.('video birleştiriliyor')
    if (long) {
      // UZUN VİDEO: bölüm bölüm üretilir, sonra kopyalanarak birleşir (editSections)
      const deadline = Date.now() + (process.env.RAILWAY_SERVICE_ID ? RAILWAY_LONG_MS : ffmpegBudgetMs(Date.now() - startedAt))
      const step = (args: string[]) => run(ffmpeg, args, Math.max(1_000, deadline - Date.now()))
      const parts = sectionsOf(p.clips, holdMs)
      const names = parts.map((_, k) => `part_${k}.mov`)
      jobStep('bolum', 'Video üretiliyor')
      const stills = new Map<string, string>()
      for (const c of clips) {
        if (c.kind !== 'image') continue
        const id = JSON.stringify([c.path, flatOf(c.clip)])
        if (!stills.has(id)) {
          stills.set(id, path.join(dir, `still_${stills.size}.png`))
          await step(stillArgs(c, W, H, stills.get(id)!))
        }
        c.path = stills.get(id)!
        c.clip = flatClip(c.clip)
      }
      let done = 0
      await inPairs([...parts.entries()], async ([k, s]) => {
        await step(editFfmpegArgs({ W, H, clips: clips.slice(s.first, s.last + 1), texts: sectionTexts(texts, s), audio: [], outro: null, output: path.join(dir, names[k]!), holdMs: s.final ? holdMs : 0, crf: opts.crf, preset, segment: s }))
        done++
        jobProgress(done / parts.length, `Bölüm ${done} / ${parts.length}`)
      })
      if (outro) {
        names.push('closing.mov')
        await step(closingSegmentArgs({ W, H, outro, output: path.join(dir, 'closing.mov'), crf: opts.crf, preset }))
      }
      jobStep('ses', 'Ses karıştırılıyor')
      const list = path.join(dir, 'parts.txt')
      await fs.writeFile(list, names.map((x) => `file '${x}'\n`).join(''))
      await step(joinSegmentsArgs({ list, audio, totalMs: tl.total + holdMs, closing: !!outro, duckUnderVoice: opts.duckUnderVoice, output: out }))
      await Promise.all(names.map((x) => fs.rm(path.join(dir, x), { force: true })))
      jobStep('yukle', 'Yükleniyor')
    } else await run(ffmpeg, editFfmpegArgs({ W, H, clips, texts, audio, outro, output: out, holdMs, duckUnderVoice: opts.duckUnderVoice, crf: opts.crf, preset }), ffmpegBudgetMs(Date.now() - startedAt))
    await run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-ss', Math.min(1, tl.total / 2000).toFixed(2), '-i', out, '-frames:v', '1', '-q:v', '3', jpg], 60_000).catch(() => '')

    onStep?.('yükleniyor')
    await bucket.upload(out, { destination: mp4Name, resumable: (await fs.stat(out)).size > 8 * 1024 * 1024, metadata: { contentType: 'video/mp4', cacheControl: 'public, max-age=86400', ...(p.closing ? { metadata: accountMarkMeta('dikey', tl.total / 1000) } : {}) } })
    await bucket.file(mp4Name).makePublic()
    let coverUrl: string | null = null
    try {
      await bucket.upload(jpg, { destination: jpgName, metadata: { contentType: 'image/jpeg', cacheControl: 'public, max-age=86400' } })
      await bucket.file(jpgName).makePublic()
      coverUrl = publicUrl(jpgName)
    } catch {
      coverUrl = null
    }
    return { outputUrl: publicUrl(mp4Name), coverUrl, seconds, reused: false }
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }
}
