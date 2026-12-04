import 'server-only'

/**
 * ALTYAZILI HABER (Aralık 2026) — seslendirmesiz, sahne sahne haber videosu (1080×1920, 30 fps).
 *
 * Haberin BÜTÜN videoları ve fotoğrafları (AI medya editörü sırası: video ile açılır, video ve
 * fotoğraf dönüşümlü) sahne olur; her sahnede bir haber cümlesi sol altta, kırmızı imleçle belirir.
 * Ses: «Orijinal Ses + Altyazı» → videoların kendi sesi (altında hafif müzik); duyulur ses yoksa ya da
 * «Altyazılı Haber» seçildiyse haber müziği. Sol üstte küçük logo, sonda NaHaber kapanışı.
 * Video yatay ise kırpılmaz (tam genişlik, flu zemin); fotoğraflar oranına göre yerleşir ve yavaşça yakınlaşır.
 */
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { createCanvas, loadImage, type Canvas, type Image, type SKRSContext2D } from '@napi-rs/canvas'
import { REEL_FPS, REEL_H, REEL_W, wrapLines } from './timeline'
import { audioFilterGraph, readWav, writeWav } from './audio'
import {
  FONT_XB, OUTRO_SECONDS, RED, SAFE, WHITE,
  bedPath, brandWord, endCard, ensureFonts, loadBrand, newCanvas, resolveFfmpegPath, resolveMusic, signatureBrand, span, spawnEncoder,
} from './reelTheme'
import { drawFitted, focusOf } from './renderCategory'
import { planScenes, sceneSentences, type SceneMediaInfo } from './scenePlan'
import type { ReelInput, ReelResult } from './renderReel'

export type SceneMedia =
  | { kind: 'video'; path: string; duration: number; hasAudio: boolean; width?: number; height?: number }
  | { kind: 'image'; data: Buffer }

const TEXT_X = 60
const TEXT_W = REEL_W - TEXT_X - 150
const BULLET = 22
const SR = 44100

/** Bir video bölümünün kareleri: yatay video kırpılmaz (tam genişlik, flu zemin), dikey video ekranı doldurur. */
async function* clipFrames(ffmpeg: string, file: string, offset: number, n: number, landscape: boolean): AsyncGenerator<Uint8Array> {
  const w = REEL_W
  const h = REEL_H
  const fill = `fps=${REEL_FPS},scale=${w}:${h}:force_original_aspect_ratio=increase:flags=fast_bilinear,crop=${w}:${h}`
  const contain = `fps=${REEL_FPS},split[a][b];[a]scale=${w / 8}:${h / 8}:force_original_aspect_ratio=increase:flags=fast_bilinear,crop=${w / 8}:${h / 8},boxblur=6:2,scale=${w}:${h}:flags=fast_bilinear,eq=brightness=-0.2[bg];[b]scale=${w}:-2:flags=fast_bilinear[fg];[bg][fg]overlay=0:'(H-h)/2-140'`
  const proc = spawn(ffmpeg, [
    '-v', 'error', '-ss', offset.toFixed(2), '-stream_loop', '-1', '-i', file, '-t', (n / REEL_FPS).toFixed(3),
    ...(landscape ? ['-filter_complex', contain] : ['-vf', fill]),
    '-an', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-',
  ], { stdio: ['ignore', 'pipe', 'ignore'] })
  const size = w * h * 4
  let buf: Buffer = Buffer.alloc(0)
  try {
    for await (const chunk of proc.stdout as AsyncIterable<Buffer>) {
      buf = buf.length ? Buffer.concat([buf, chunk]) : Buffer.from(chunk)
      while (buf.length >= size) {
        yield new Uint8Array(buf.subarray(0, size))
        buf = buf.subarray(size)
      }
    }
  } finally {
    proc.kill('SIGKILL')
  }
}

/** Bir video bölümünün sesi (mono 44,1 kHz); okunamazsa null. */
async function clipAudio(ffmpeg: string, file: string, offset: number, dur: number): Promise<Float32Array | null> {
  return new Promise((resolve) => {
    const p = spawn(ffmpeg, ['-v', 'error', '-ss', offset.toFixed(2), '-t', dur.toFixed(2), '-i', file, '-vn', '-ac', '1', '-ar', String(SR), '-f', 'wav', '-'], { stdio: ['ignore', 'pipe', 'ignore'] })
    const chunks: Buffer[] = []
    const timer = setTimeout(() => p.kill('SIGKILL'), 40_000)
    p.stdout.on('data', (c: Buffer) => chunks.push(c))
    p.on('close', () => {
      clearTimeout(timer)
      try {
        const pcm = readWav(Buffer.concat(chunks))
        resolve(pcm.data)
      } catch {
        resolve(null)
      }
    })
    p.on('error', () => {
      clearTimeout(timer)
      resolve(null)
    })
  })
}

function peak(a: Float32Array): number {
  let m = 0
  for (let i = 0; i < a.length; i += 7) m = Math.max(m, Math.abs(a[i]!))
  return m
}

export async function renderScenes(
  input: ReelInput & { sceneMedia: SceneMedia[]; originalSound: boolean },
  opts: { root?: string } = {},
): Promise<ReelResult & { usedOriginalSound: boolean }> {
  const root = opts.root ?? process.cwd()
  ensureFonts(root)
  const ffmpeg = await resolveFfmpegPath()
  const outro = input.outro ?? 'mini'
  const work = await fs.mkdtemp(path.join(os.tmpdir(), 'reels-'))
  try {
    // ---- sahneler
    const sentences = sceneSentences(input.captions || '', `${input.headline}. ${input.summary}`)
    const infos: SceneMediaInfo[] = input.sceneMedia.map((m) => (m.kind === 'video' ? { kind: 'video', duration: m.duration } : { kind: 'image' }))
    const scenes = planScenes(sentences, infos)
    const endStart = scenes.reduce((s, x) => s + x.dur, 0)
    const total = endStart + OUTRO_SECONDS[outro]
    const frames = Math.ceil(total * REEL_FPS)

    // ---- ses: orijinal (videoların sesi) ya da yalnız müzik
    const n = Math.ceil(total * SR)
    const track = new Float32Array(n)
    let audible = false
    if (input.originalSound) {
      for (const sc of scenes) {
        const m = input.sceneMedia[sc.media]
        if (m?.kind !== 'video' || !m.hasAudio) continue
        const a = await clipAudio(ffmpeg, m.path, sc.offset, sc.dur)
        if (!a) continue
        if (peak(a) > 0.02) audible = true
        const at = Math.floor(sc.start * SR)
        // sahne sınırlarında 40 ms yumuşak geçiş (çıt sesi olmasın)
        const fade = Math.floor(0.04 * SR)
        for (let i = 0; i < a.length && at + i < n; i++) {
          const g = Math.min(1, i / fade, (a.length - i) / fade)
          track[at + i] = a[i]! * g
        }
      }
    }
    const useOriginal = input.originalSound && audible
    const voicePath = path.join(work, 'voice.wav')
    const fxPath = path.join(work, 'fx.wav')
    const outPath = path.join(work, 'reel.mp4')
    await fs.writeFile(voicePath, writeWav({ sampleRate: SR, data: useOriginal ? track : new Float32Array(n) }))
    await fs.writeFile(fxPath, writeWav({ sampleRate: SR, data: new Float32Array(Math.ceil(0.5 * SR)) }))
    const music = input.musicFile ? null : resolveMusic(input.music === 'none' && !useOriginal ? 'auto' : input.music, input.style ?? 'haber', input.breaking)
    const bed = input.musicFile ?? bedPath(root, music)
    // orijinal seste müzik altta hafif (ses varken kısılır); müzikli tarzda müzik tam
    const bedVol = bed ? (useOriginal ? 0.3 : (input.musicVolume ?? 0.9)) : 0
    const enc = spawnEncoder(ffmpeg, { voice: voicePath, bed, fx: fxPath, bedStart: input.musicStartSec ?? 0, filter: audioFilterGraph(0, bedVol), total, out: outPath })

    // ---- görsel malzeme
    const brand = await signatureBrand(await loadBrand(root), input.signature)
    const images = new Map<number, { img: Image | Canvas; focus: { x: number; y: number }; blur: Canvas }>()
    for (const [i, m] of input.sceneMedia.entries()) {
      if (m.kind !== 'image') continue
      const img = await loadImage(m.data).catch(() => null)
      if (img && img.width > 0) {
        const blur = createCanvas(27, 48)
        const bx = blur.getContext('2d')
        const sc = Math.max(27 / img.width, 48 / img.height)
        bx.drawImage(img, (27 - img.width * sc) / 2, (48 - img.height * sc) / 2, img.width * sc, img.height * sc)
        images.set(i, { img, focus: focusOf(img), blur })
      }
    }

    // ---- yazı ölçüleri (her sahne için bir kez)
    const mc = createCanvas(10, 10).getContext('2d')
    const layouts = scenes.map((sc) => {
      let size = 52
      let lines: string[] = []
      for (const s of [52, 46, 42]) {
        size = s
        mc.font = `${s}px ${FONT_XB}`
        lines = wrapLines((x) => mc.measureText(x).width, sc.text, TEXT_W - 40, 7)
        if (lines.length <= 6 && !lines[lines.length - 1]!.endsWith('…')) break
      }
      const lh = Math.round(size * 1.24)
      return { size, lines, lh, top: SAFE.bottom - lines.length * lh }
    })
    const cat = (input.breaking ? 'SON DAKİKA' : input.category).toLocaleUpperCase('tr-TR')

    const { canvas, ctx } = newCanvas()
    const vidCanvas = createCanvas(REEL_W, REEL_H)
    const vctx = vidCanvas.getContext('2d')
    const vidData = vctx.createImageData(REEL_W, REEL_H)
    let cur = -1
    let frameGen: AsyncGenerator<Uint8Array> | null = null
    let haveVid = false

    for (let i = 0; i < frames; i++) {
      const t = i / REEL_FPS
      const si = Math.min(scenes.length - 1, scenes.findIndex((s) => t < s.start + s.dur) === -1 ? scenes.length - 1 : scenes.findIndex((s) => t < s.start + s.dur))
      const sc = scenes[si]!
      const local = Math.max(0, Math.min(1, (t - sc.start) / sc.dur))
      if (si !== cur) {
        cur = si
        await frameGen?.return(undefined)
        frameGen = null
        haveVid = false
        const m = input.sceneMedia[sc.media]
        if (m?.kind === 'video') {
          const landscape = !!m.width && !!m.height && m.width > m.height * 1.05
          frameGen = clipFrames(ffmpeg, m.path, sc.offset, Math.ceil((sc.dur + 0.2) * REEL_FPS), landscape)
        }
      }
      ctx.fillStyle = '#05070b'
      ctx.fillRect(0, 0, REEL_W, REEL_H)
      if (t < endStart) {
        if (frameGen) {
          const nx = await frameGen.next()
          if (!nx.done) {
            vidData.data.set(nx.value)
            vctx.putImageData(vidData, 0, 0)
            haveVid = true
          }
          if (haveVid) ctx.drawImage(vidCanvas, 0, 0)
        } else {
          const im = images.get(sc.media)
          // dikey (9:16'ya yakın) fotoğraf tam ekran; diğerleri kırpılmadan, yazının üstünde kalacak şekilde yukarıda
          if (im) {
            const tall = im.img.height / im.img.width >= 1.6
            if (!tall) {
              // ekranın tamamı aynı görselin flu, koyulaştırılmış kopyası (alt şerit boş kalmasın)
              ctx.save()
              ctx.imageSmoothingEnabled = true
              ctx.drawImage(im.blur, 0, 0, REEL_W, REEL_H)
              ctx.fillStyle = 'rgba(0,0,0,0.45)'
              ctx.fillRect(0, 0, REEL_W, REEL_H)
              ctx.restore()
            }
            drawFitted(ctx as SKRSContext2D, im.img, im.focus, 0, 0, REEL_W, tall ? REEL_H : REEL_H - 300, 1.0 + 0.08 * local)
          }
        }
        // okunurluk: üstte logo için, altta yazı için koyu geçiş
        const gt = ctx.createLinearGradient(0, 0, 0, 380)
        gt.addColorStop(0, 'rgba(0,0,0,0.5)')
        gt.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = gt
        ctx.fillRect(0, 0, REEL_W, 380)
        const ly = layouts[si]!
        const gTop = ly.top - 260
        const gb = ctx.createLinearGradient(0, gTop, 0, REEL_H)
        gb.addColorStop(0, 'rgba(0,0,0,0)')
        gb.addColorStop(0.4, 'rgba(0,0,0,0.62)')
        gb.addColorStop(1, 'rgba(0,0,0,0.88)')
        ctx.fillStyle = gb
        ctx.fillRect(0, gTop, REEL_W, REEL_H - gTop)

        // logo (sol üst, küçük)
        ctx.drawImage(brand.tile, SAFE.x, SAFE.top - 20, 54, 54)
        brandWord(ctx, brand, SAFE.x + 66, SAFE.top - 9, 30, 0.95, 240)

        // sahne cümlesi: belirir, yukarı kayar; sahne sonunda söner
        const tin = span(t, sc.start + 0.1, sc.start + 0.45)
        const tout = si < scenes.length - 1 ? 1 - span(t, sc.start + sc.dur - 0.22, sc.start + sc.dur) : 1
        const a = Math.min(tin, tout)
        if (a > 0) {
          ctx.save()
          ctx.globalAlpha = a
          const dy = Math.round(22 * (1 - tin))
          if (si === 0) {
            ctx.font = `26px ${FONT_XB}`
            const cw = ctx.measureText(cat).width + 32
            ctx.fillStyle = input.breaking ? RED : 'rgba(255,255,255,0.16)'
            ctx.fillRect(TEXT_X, ly.top - 78 + dy, cw, 46)
            ctx.fillStyle = WHITE
            ctx.textBaseline = 'middle'
            ctx.fillText(cat, TEXT_X + 16, ly.top - 55 + dy)
          }
          ctx.fillStyle = RED
          ctx.fillRect(TEXT_X, ly.top + Math.round(ly.size * 0.28) + dy, BULLET, BULLET)
          ctx.font = `${ly.size}px ${FONT_XB}`
          ctx.fillStyle = WHITE
          ctx.textBaseline = 'top'
          ctx.shadowColor = 'rgba(0,0,0,0.45)'
          ctx.shadowBlur = 10
          ly.lines.forEach((line, k) => ctx.fillText(line, TEXT_X + BULLET + 18, ly.top + k * ly.lh + dy))
          ctx.shadowBlur = 0
          ctx.restore()
        }
      }
      endCard(ctx, brand, 'minimal', t - endStart, t, 'Haberin tamamı', outro)
      await enc.frame(canvas)
    }
    await frameGen?.return(undefined)
    await enc.finish()
    return { mp4: await fs.readFile(outPath), seconds: total, usedOriginalSound: useOriginal } as ReelResult & { usedOriginalSound: boolean }
  } finally {
    await fs.rm(work, { recursive: true, force: true }).catch(() => {})
  }
}
