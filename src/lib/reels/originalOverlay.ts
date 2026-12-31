import 'server-only'

/**
 * ORİJİNAL VİDEO + FİLİGRAN (17 Ara 2026): haberin kendi videosu, kendi sesi ve kendi süresiyle.
 * 9:16 ise aynen kalır, değilse kırpılıp 9:16 tam ekran olur. Üstüne yalnız iki şey konur: video boyunca NaHaber filigranı ve girişte birkaç saniye
 * görünen açıklama yazısı. Seslendirme, müzik, kapanış kartı, ilerleme çubuğu, etiket yok.
 *
 * Kare kare çizim yapılmaz: filigran ve yazı birer saydam PNG'dir, ffmpeg tek geçişte bindirir. Uzun
 * videoda da hızlıdır. Girdi her zaman yerel dosyadır (sunucudaki ffmpeg 7.0.2 https okurken çöküyor,
 * scale2ref kullanınca kilitleniyor).
 */
import { spawn } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createCanvas } from '@napi-rs/canvas'
import { ensureFonts, FONT_MD, FONT_XB, NAVY, RED, resolveFfmpegPath, roundRectPath, WHITE, type VideoSignature } from './reelTheme'
import { introSeconds, originalFrame, splitIntroText, type IntroText } from './originalOverlayRules'
import { wrapLines } from './timeline'
import { logoFilterPrefix } from './watermark'
import { isPublicSiteClosed } from '@/lib/siteMode'

/** Platformların kabul ettiği dosya boyutunun altında kalsın (Instagram: 300 MB). */
const MAX_OUT_BYTES = 270 * 1024 * 1024
const MAX_VIDEO_KBPS = 8000

export type SourceInfo = { duration: number; hasAudio: boolean; width: number; height: number; fps: number }

/** `ffmpeg -i` çıktısı → ekranda görünen boyut (döndürme ve kare olmayan piksel hesaba katılır), süre, kare hızı. */
export function parseSourceInfo(log: string): SourceInfo | null {
  const d = log.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/)
  const line = log.split('\n').find((l) => /Stream #\d+:\d+.*Video:/.test(l) && !/attached pic/.test(l))
  const dim = line?.match(/\b(\d{2,5})x(\d{2,5})\b/)
  if (!d || !line || !dim) return null
  let width = Number(dim[1])
  let height = Number(dim[2])
  const sar = line.match(/SAR (\d+):(\d+)/)
  if (sar && Number(sar[1]) > 0 && Number(sar[2]) > 0) width = Math.round((width * Number(sar[1])) / Number(sar[2]))
  if (/rotate\s*:\s*-?(90|270)\b|displaymatrix: rotation of -?(90|270)\b/.test(log)) [width, height] = [height, width]
  return {
    duration: Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]),
    hasAudio: /Stream #\d+:\d+.*Audio:/.test(log),
    width,
    height,
    fps: Number(line.match(/([\d.]+) fps/)?.[1] ?? 0),
  }
}

function run(ffmpeg: string, args: string[], timeoutMs: number): Promise<{ code: number | null; err: string; timedOut: boolean }> {
  return new Promise((resolve) => {
    const p = spawn(ffmpeg, args, { stdio: ['ignore', 'ignore', 'pipe'] })
    let err = ''
    let timedOut = false
    const timer = setTimeout(() => { timedOut = true; p.kill('SIGKILL') }, timeoutMs)
    p.stderr!.on('data', (d) => { err = (err + String(d)).slice(-20_000) })
    p.on('close', (code) => { clearTimeout(timer); resolve({ code, err, timedOut }) })
    p.on('error', (e) => { clearTimeout(timer); resolve({ code: -1, err: e.message, timedOut }) })
  })
}

/** Yerel videonun boyutu ve süresi (okunamazsa null). */
export async function videoInfo(ffmpeg: string, input: string): Promise<SourceInfo | null> {
  return parseSourceInfo((await run(ffmpeg, ['-hide_banner', '-i', input], 20_000)).err)
}

type Layer = { png: Buffer; x: number; y: number }

/** Filigran: NaHaber.com (özel imzada o ad, imzasızda yok). Dikey videoda sağ kenarda dikey, yatay videoda sağ üstte. */
export function watermarkLayer(W: number, H: number, sig?: VideoSignature | null): Layer | null {
  const label = sig?.mode === 'custom' ? sig.name?.trim() || (sig.handle?.trim() ? `@${sig.handle.trim().replace(/^@/, '')}` : '') : ''
  if (!label && (isPublicSiteClosed() || (sig && sig.mode !== 'nahaber'))) return null
  const parts: Array<[string, string]> = label ? [[label, WHITE]] : [['Na', WHITE], ['Haber', RED], ['.com', WHITE]]
  const u = Math.min(W, H) / 1080
  const size = 46 * u
  const pad = Math.ceil(14 * u)
  const m = createCanvas(8, 8).getContext('2d')
  m.font = `${size}px ${FONT_XB}`
  const len = Math.ceil(parts.reduce((a, [t]) => a + m.measureText(t).width, 0)) + pad * 2
  const thick = Math.ceil(size * 1.25) + pad * 2
  const vertical = H > W
  const c = createCanvas(vertical ? thick : len, vertical ? len : thick)
  const x = c.getContext('2d')
  if (vertical) {
    x.translate(thick, 0)
    x.rotate(Math.PI / 2)
  }
  x.globalAlpha = 0.92
  x.font = `${size}px ${FONT_XB}`
  x.textBaseline = 'middle'
  x.shadowColor = 'rgba(0,0,0,0.55)'
  x.shadowBlur = 8 * u
  let at = pad
  for (const [t, color] of parts) {
    x.fillStyle = color
    x.fillText(t, at, thick / 2)
    at += x.measureText(t).width
  }
  const right = Math.round((vertical ? 8 : 32) * u)
  return { png: c.toBuffer('image/png'), x: W - c.width - right, y: Math.round(vertical ? H * 0.12 : 32 * u) }
}

/** Girişteki açıklama yazısı: koyu kutuda başlık + kısa açıklama. Dikeyde alt orta bölge, yatayda sol alt. */
export function introLayer(W: number, H: number, text: IntroText): Layer | null {
  if (!text.title && !text.body) return null
  const u = Math.min(W, H) / 1080
  const vertical = H > W
  const left = Math.round((vertical ? 56 : 64) * u)
  const boxW = Math.round(vertical ? W - 2 * left : Math.min(W * 0.66, 1240 * u))
  const padX = 40 * u
  const padY = 34 * u
  const bar = 10 * u
  const inner = boxW - 2 * padX - bar
  const m = createCanvas(8, 8).getContext('2d')
  const block = (t: string, font: string, size: number, lh: number, max: number) => {
    m.font = `${size}px ${font}`
    return { font, size, lh, lines: t ? wrapLines((s) => m.measureText(s).width, t, inner, max) : [] }
  }
  const title = block(text.title, FONT_XB, 54 * u, 66 * u, 4)
  const body = block(text.body, FONT_MD, (text.title ? 36 : 42) * u, (text.title ? 49 : 56) * u, text.title ? 4 : 6)
  const gap = title.lines.length && body.lines.length ? 16 * u : 0
  const boxH = Math.ceil(2 * padY + title.lines.length * title.lh + gap + body.lines.length * body.lh)
  const c = createCanvas(boxW, boxH)
  const x = c.getContext('2d')
  roundRectPath(x, 0, 0, boxW, boxH, 22 * u)
  x.clip()
  x.globalAlpha = 0.86
  x.fillStyle = NAVY
  x.fillRect(0, 0, boxW, boxH)
  x.globalAlpha = 1
  x.fillStyle = RED
  x.fillRect(0, 0, bar, boxH)
  x.fillStyle = WHITE
  x.textBaseline = 'middle'
  let y = padY
  for (const b of [title, body]) {
    x.font = `${b.size}px ${b.font}`
    for (const l of b.lines) {
      x.fillText(l, bar + padX, y + b.lh / 2)
      y += b.lh
    }
    if (b === title) y += gap
  }
  // dikeyde alt ~%21 telefon arayüzünün (kullanıcı adı, açıklama) yeridir
  const bottom = vertical ? H * 0.79 : H - 64 * u
  return { png: c.toBuffer('image/png'), x: left, y: Math.max(0, Math.round(bottom - boxH)) }
}

export type OverlayArgs = {
  input: string
  out: string
  W: number
  H: number
  seconds: number
  fps: number
  cutAt?: number | null
  watermark?: { path: string; x: number; y: number } | null
  intro?: { path: string; x: number; y: number; seconds: number } | null
  /** video kırpılıp sabit çerçeveyi doldurur (20 Ara); fotoğraf sığdırılır, çevresi düz koyu zemin */
  fill?: boolean
  /** videonun kendisine uygulanacak önek (logo silme, kaynaktaki boş kenarları atma) */
  prefix?: string
  /** en uzun süre (sn); `cutAt` ile birlikte küçüğü geçerli */
  maxSeconds?: number | null
  /** tek kare JPEG (fotoğraf kartı) */
  still?: boolean
}

/** ffmpeg argümanları (saf; test edilebilir). */
export function overlayArgs(a: OverlayArgs): string[] {
  const args = ['-hide_banner', '-nostats', '-loglevel', 'error', '-y', '-i', a.input]
  let next = 1
  // platformlar 23–60 kare/sn ister; aradaysa dokunulmaz
  const fps = a.fps >= 23 && a.fps <= 60.5 ? '' : ',fps=30'
  const f = a.fill && !a.still
    ? [`[0:v:0]${a.prefix ?? ''}scale=${a.W}:${a.H}:force_original_aspect_ratio=increase:flags=bicubic,crop=${a.W}:${a.H},setsar=1${fps}[v0]`]
    : a.fill
    ? [
        `[0:v:0]split[s0][s1]`,
        `[s0]scale=${a.W}:${a.H}:force_original_aspect_ratio=increase,crop=${a.W}:${a.H},drawbox=0:0:iw:ih:color=0x0b1a33:t=fill[bg]`, // 18 Ara: bulanık zemin yok
        `[s1]scale=${a.W}:${a.H}:force_original_aspect_ratio=decrease:flags=bicubic[fg]`,
        `[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1[v0]`,
      ]
    : [`[0:v:0]scale=${a.W}:${a.H}:flags=bicubic,setsar=1${fps}[v0]`]
  let cur = 'v0'
  if (a.watermark) {
    args.push('-i', a.watermark.path)
    f.push(`[${cur}][${next++}:v]overlay=${a.watermark.x}:${a.watermark.y}:eof_action=repeat[v1]`)
    cur = 'v1'
  }
  if (a.intro) {
    const T = a.intro.seconds
    args.push('-loop', '1', '-framerate', '30', '-t', T.toFixed(2), '-i', a.intro.path)
    f.push(a.still ? `[${next++}:v]format=rgba[tx]` : `[${next++}:v]format=rgba,fade=t=in:st=0:d=0.3:alpha=1,fade=t=out:st=${Math.max(0, T - 0.45).toFixed(2)}:d=0.4:alpha=1[tx]`)
    f.push(`[${cur}][tx]overlay=${a.intro.x}:${a.intro.y}:eof_action=pass[v2]`)
    cur = 'v2'
  }
  f.push(`[${cur}]format=yuv420p[v]`)
  if (a.still) return [...args, '-filter_complex', f.join(';'), '-map', '[v]', '-frames:v', '1', '-q:v', '3', a.out]
  const kbps = Math.max(700, Math.min(MAX_VIDEO_KBPS, Math.floor((MAX_OUT_BYTES * 8) / 1000 / Math.max(1, a.seconds)) - 200))
  args.push('-filter_complex', f.join(';'), '-map', '[v]', '-map', '0:a:0?')
  const cut = a.cutAt != null && a.maxSeconds != null ? Math.min(a.cutAt, a.maxSeconds) : a.cutAt ?? a.maxSeconds ?? null
  if (cut != null) args.push('-t', cut.toFixed(2))
  args.push(
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-maxrate', `${kbps}k`, '-bufsize', `${kbps * 2}k`, '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-sn', '-dn', '-map_metadata', '-1', '-movflags', '+faststart', a.out,
  )
  return args
}

export type OriginalOverlayInput = {
  /** yerel dosya */
  input: string
  text: string
  signature?: VideoSignature | null
  /** kaynak sitenin kapanış logosunun başladığı saniye; yoksa bütün video */
  cutAt?: number | null
  timeoutMs?: number
  root?: string
}

/** Videoyu hazırlar; dönen `path` çağıranın sileceği geçici dosyadır. */
export async function renderOriginalOverlay(o: OriginalOverlayInput): Promise<{ path: string; seconds: number; hasAudio: boolean; width: number; height: number }> {
  ensureFonts(o.root ?? process.cwd())
  const ffmpeg = await resolveFfmpegPath()
  const info = parseSourceInfo((await run(ffmpeg, ['-hide_banner', '-i', o.input], 20_000)).err)
  if (!info || info.duration <= 0) throw new Error('Haber videosu okunamadı; dosya bozuk olabilir.')
  const cutAt = o.cutAt != null && o.cutAt > 0 && o.cutAt < info.duration ? o.cutAt : null
  const seconds = cutAt ?? info.duration
  const { W, H, crop } = originalFrame(info.width, info.height)
  // yalnız kaynaktaki boş kenarlar atılır; logoya dokunulmaz
  const prefix = crop ? (await logoFilterPrefix(ffmpeg, o.input)).match(/crop=[^,]+,/)?.[0] ?? '' : ''
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'reel-orig-'))
  const out = path.join(os.tmpdir(), `${path.basename(dir)}.mp4`)
  try {
    const save = async (name: string, l: Layer | null) => {
      if (!l) return null
      const p = path.join(dir, name)
      await fs.writeFile(p, l.png)
      return { path: p, x: l.x, y: l.y }
    }
    const watermark = await save('wm.png', watermarkLayer(W, H, o.signature))
    const intro = await save('intro.png', introLayer(W, H, splitIntroText(o.text)))
    const r = await run(ffmpeg, overlayArgs({
      input: o.input, out, W, H, seconds, fps: info.fps, cutAt, watermark, fill: crop, prefix,
      intro: intro ? { ...intro, seconds: Math.min(seconds, introSeconds(o.text)) } : null,
    }), o.timeoutMs ?? 600_000)
    const size = await fs.stat(out).then((s) => s.size, () => 0)
    if (r.code !== 0 || size < 1000) {
      if (r.timedOut) throw new Error('Video çok uzun; süresi içinde hazırlanamadı. «Videoyu kısalt» ile bir bölüm seçip yeniden deneyin.')
      console.error('[reels] original overlay failed:', r.err.slice(-600))
      throw new Error('Orijinal video hazırlanamadı.')
    }
    return { path: out, seconds, hasAudio: info.hasAudio, width: W, height: H }
  } catch (err) {
    await fs.rm(out, { force: true }).catch(() => undefined)
    throw err
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }
}

/** Filigransız «Orijinal Video»nun 9:16'ya kırpma argümanları (saf; test edilebilir): üstte yazı ve filigran yok, ses olduğu gibi. */
export function reelFitArgs(input: string, out: string, info: SourceInfo, prefix: string, cutAt: number | null): string[] {
  return overlayArgs({ input, out, W: 1080, H: 1920, seconds: cutAt ?? info.duration, fps: info.fps, cutAt, fill: true, prefix })
}

/**
 * FİLİGRANSIZ ORİJİNAL VİDEO (26 Ara 2026): kullanıcı kuralı (20 Ara) burada da geçerli — 9:16 olmayan video tam ekran
 * 1080×1920 olacak şekilde kırpılır; kaynaktaki siyah / bulanık kenarlar önce atılır. Video zaten 9:16 ise hiçbir işlem
 * yapılmaz ve `null` döner (dosya olduğu gibi gider). Dönen `path` çağıranın sileceği geçici dosyadır.
 */
export async function fitVideoToReel(input: string, o: { cutAt?: number | null; timeoutMs?: number } = {}): Promise<{ path: string; seconds: number; width: number; height: number } | null> {
  const ffmpeg = await resolveFfmpegPath()
  const info = parseSourceInfo((await run(ffmpeg, ['-hide_banner', '-i', input], 20_000)).err)
  if (!info || info.duration <= 0) throw new Error('Haber videosu okunamadı; dosya bozuk olabilir.')
  const { W, H, crop } = originalFrame(info.width, info.height)
  if (!crop) return null
  const cutAt = o.cutAt != null && o.cutAt > 0 && o.cutAt < info.duration ? o.cutAt : null
  const prefix = (await logoFilterPrefix(ffmpeg, input)).match(/crop=[^,]+,/)?.[0] ?? ''
  const out = path.join(os.tmpdir(), `reel-fit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.mp4`)
  const r = await run(ffmpeg, reelFitArgs(input, out, info, prefix, cutAt), o.timeoutMs ?? 600_000)
  const size = await fs.stat(out).then((s) => s.size, () => 0)
  if (r.code !== 0 || size < 1000) {
    await fs.rm(out, { force: true }).catch(() => undefined)
    if (r.timedOut) throw new Error('Video çok uzun; süresi içinde hazırlanamadı. «Videoyu kısalt» ile bir bölüm seçip yeniden deneyin.')
    console.error('[reels] reel fit failed:', r.err.slice(-600))
    throw new Error('Video 9:16 tam ekrana kırpılamadı.')
  }
  return { path: out, seconds: cutAt ?? info.duration, width: W, height: H }
}

/** KAYDIRMALI VİDEO GÖNDERİ: Instagram kaydırmalı gönderide kareler ilk karenin oranına kırpılır; hepsi 4:5. */
export const CAROUSEL_W = 1080
export const CAROUSEL_H = 1350
/** Bir video karesinin en uzun süresi (sn); Instagram en az 3 sn ister. */
export const CAROUSEL_VIDEO_MAX_S = 60
export const CAROUSEL_VIDEO_MIN_S = 3

/**
 * Kaydırmalı gönderinin bir karesi: video kendi sesiyle (en çok 60 sn) ya da fotoğraf (JPEG), 4:5 çerçevede,
 * NaHaber filigranıyla. Giriş yazısı yalnız `text` verilirse (ilk kare). Dönen `path` çağıranın sileceği geçici dosyadır.
 */
export async function renderCarouselSlide(o: { input: string; kind: 'video' | 'image'; text?: string | null; signature?: VideoSignature | null; cutAt?: number | null; root?: string; timeoutMs?: number }): Promise<{ path: string; seconds: number; hasAudio: boolean }> {
  ensureFonts(o.root ?? process.cwd())
  const ffmpeg = await resolveFfmpegPath()
  const W = CAROUSEL_W
  const H = CAROUSEL_H
  let seconds = 0
  let hasAudio = false
  let fps = 30
  if (o.kind === 'video') {
    const info = parseSourceInfo((await run(ffmpeg, ['-hide_banner', '-i', o.input], 20_000)).err)
    if (!info || info.duration <= 0) throw new Error('Haber videosu okunamadı; dosya bozuk olabilir.')
    const end = o.cutAt != null && o.cutAt > 0 && o.cutAt < info.duration ? o.cutAt : info.duration
    seconds = Math.min(end, CAROUSEL_VIDEO_MAX_S)
    if (seconds < CAROUSEL_VIDEO_MIN_S) throw new Error('Video 3 saniyeden kısa; kaydırmalı gönderiye eklenemez.')
    hasAudio = info.hasAudio
    fps = info.fps
  }
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'reel-car-'))
  const out = path.join(os.tmpdir(), `${path.basename(dir)}.${o.kind === 'video' ? 'mp4' : 'jpg'}`)
  try {
    const save = async (name: string, l: Layer | null) => {
      if (!l) return null
      const p = path.join(dir, name)
      await fs.writeFile(p, l.png)
      return { path: p, x: l.x, y: l.y }
    }
    const watermark = await save('wm.png', watermarkLayer(W, H, o.signature))
    const text = o.text?.trim() ? splitIntroText(o.text) : null
    const introPng = text ? await save('intro.png', introLayer(W, H, text)) : null
    // fotoğrafta yazı sürekli durur; videoda okuma süresi kadar
    const intro = introPng ? { ...introPng, seconds: o.kind === 'video' ? Math.min(seconds, introSeconds(o.text!)) : 1 } : null
    const prefix = o.kind === 'video' ? await logoFilterPrefix(ffmpeg, o.input) : ''
    const args = overlayArgs({ input: o.input, out, W, H, seconds: Math.max(1, seconds), fps, fill: true, prefix, still: o.kind === 'image', maxSeconds: o.kind === 'video' ? seconds : null, watermark, intro })
    const r = await run(ffmpeg, args, o.timeoutMs ?? 600_000)
    const size = await fs.stat(out).then((s) => s.size, () => 0)
    if (r.code !== 0 || size < 1000) {
      console.error('[reels] carousel slide failed:', r.err.slice(-600))
      throw new Error(o.kind === 'video' ? 'Video karesi hazırlanamadı.' : 'Fotoğraf karesi hazırlanamadı.')
    }
    return { path: out, seconds, hasAudio }
  } catch (err) {
    await fs.rm(out, { force: true }).catch(() => undefined)
    throw err
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }
}
