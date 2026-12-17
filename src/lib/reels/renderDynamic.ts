import 'server-only'

/**
 * REELS-7 — «Dinamik» reel (default), modelled on the editor's reference video:
 *  • the story's photo / video full screen, dark fade at the bottom, logo block top-left;
 *  • kicker (category │ HABER) + rule, big UPPERCASE headline — all left-aligned;
 *  • the headline gives way to the summary half-way through the voice-over;
 *  • when the story has its own video with REAL sound (a non-silent audio track), the video
 *    keeps playing with that sound after the voice-over (music fades out), up to 25 s;
 *    a silent or sound-less video ends with the voice-over — no sound is ever added;
 *  • black / red end card: logo block, «Haberin tamamı» box + red nahaber.com pill.
 * Text stays inside the Instagram safe zone (above the caption area).
 */
import { spawn } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createCanvas, loadImage, type Canvas, type Image, type SKRSContext2D } from '@napi-rs/canvas'
import { REEL_FPS, REEL_H, REEL_W, wrapLines, type ReelTimeline } from './timeline'
import { buildFxTrack, readWav, silentWav, templateAudioGraph, wavSeconds, writeWav } from './audio'
import { readingSeconds, type ReelAudioMode, type ReelTextStyle } from './reelTemplates'
import {
  FONT_MD, FONT_XB, RED, SAFE, STYLE_ACCENT, WHITE,
  audioDir, bedPath, brandBackground, clamp01, drawCover, ensureFonts, loadBrand, newCanvas,
  resolveFfmpegPath, resolveMusic, roundRectPath, span, videoFrames, brandWord, drawAiVoiceBadge, brandWordWidth, signatureBrand, miniEndCard, reelVideoPost, writeReelStickerPng,
  type Brand, type ReelOutro, type ReelStyle,
  voiceEnvelope,
} from './reelTheme'
import type { ReelInput, ReelResult } from './renderReel'
import { focusOf } from './renderCategory'
import { summaryOptions } from './headlineCard'
import { sentencesOf } from './director'
import { drawNewsStyle, isNewsStyle, slideTransitionOf, snapToClause, transitionSeconds, wordChunks, type CaptionWindow, type SlideTransition } from './newsStyles'
import { alignWordsToWav, CAPTION_LEAD } from './wordAlign'
import { CERCEVE_BOX, drawExtraStyle, extraChunking, extraHeadStays, extraPalette, isExtraStyle, TEKNO_CARD } from './newsStyles2'
import { DOSYA_BOX, KARTPOSTAL_BOX } from './newsStyles3'
import { ANALIZ_BOX, MAC_BOX } from './newsStyles4'
import { isAsayisStyle, OPERASYON_BOX } from './newsStyles5'
import { asayisFacts } from './asayisFacts'
import { isKulturStyle, KULTUR_BOX } from './newsStyles6'
import { kulturFacts } from './kulturFacts'
import { DUNYA_BOX, isDunyaStyle } from './newsStyles7'
import { dunyaFacts } from './dunyaFacts'
import { TURIZM_BOX, isTurizmStyle } from './newsStyles8'
import { turizmFacts } from './turizmFacts'
import { customChunking, drawCustomStyle } from './customStyle'
import { drawBrandWatermark } from './montageLayouts'
import { customPhotoBox } from './customTemplate'
import { KALIP_DEFS, kalipById, kalipsForNews } from './kalipCatalog'
import { kalipFacts } from './kalipFacts'
import { drawNetEnd } from './netLayout'
import { drawKalip, kalipArea, kalipBox, MEDIA_H, kalipChunking, kalipFitsBox, kalipResolve } from './newsStyles9'
import { WATERMARK as STORY_WATERMARK } from '@/lib/story/storyFfmpeg'

/** REELS-9: text is never cut — the size steps down until the whole headline fits. */
const HEAD_SIZES = [76, 68, 60, 54, 48, 44]
const HEAD_MAX_LINES = 5
const SUM_SIZES = [42, 38, 34]
const SUM_MAX_LINES = 6
const SLIDE_MIN_S = 2.4
const SLIDE_FADE_S = 0.5
const TEXT_X = SAFE.x
/** Left-aligned text, clear of the Instagram action column on the right. */
const TEXT_W = REEL_W - TEXT_X - SAFE.right
const TEXT_BOTTOM = SAFE.bottom - 10
/** REELS-11: the story video's own sound after the voice-over, capped (was 25 s → render timeouts). */
const VIDEO_AUDIO_MAX_S = 12
/** REELS-T1: longest original-sound opening before the presenter starts. */
const VIDEO_INTRO_MAX_S = 6
/** REELS-T1: typing speed of the typewriter text (characters per second). */
const TYPE_CPS = 26
const TICKER_H = 84
/** Aralık 2026 kullanıcı kararı: kayan bant gösterilmez. */
const SHOW_TICKER = false
/** REELS-16: «intro» text style — the headline is up only for these seconds, then the video is clean. */
export const INTRO_HEAD_S = 3
const TICKER_PX_S = 210
const END_S = 2.8
/** REELS-14: a render that would not finish in time (projected from the first frames). */
export class RenderBudgetError extends Error {
  constructor(readonly projectedMs: number) {
    super(`reels: render would take ~${Math.round(projectedMs / 1000)} s (over budget)`)
    this.name = 'RenderBudgetError'
  }
}
/** Frames measured before the projection is trusted. */
const BUDGET_PROBE_FRAMES = 90

/** Projected total render time after `done` of `total` frames took `elapsedMs`. */
export function projectRenderMs(elapsedMs: number, done: number, total: number): number {
  return done > 0 ? (elapsedMs / done) * total : 0
}

/** REELS-13: Facebook Reels accept ≤ 90 s; the whole reel stays below that. */
export const MAX_REEL_S = 88
/** Captions: at most this many lines per on-screen sentence. */
const CAP_MAX_LINES = 4

/**
 * REELS-13: the spoken script → caption chunks (whole sentences; a long sentence is
 * split at a comma near its middle). Pure — exported for tests.
 */
export function captionChunks(script: string, maxChars = 150): string[] {
  const sentences = sentencesOf(script)
  const out: string[] = []
  const split = (x: string) => {
    if (x.length <= maxChars) return void out.push(x)
    const mid = x.length / 2
    let best = -1
    for (let i = x.indexOf(', '); i !== -1; i = x.indexOf(', ', i + 1)) if (best === -1 || Math.abs(i - mid) < Math.abs(best - mid)) best = i
    if (best <= 0) {
      const sp = x.lastIndexOf(' ', Math.floor(mid) + 20)
      best = sp > 0 ? sp - 1 : Math.floor(mid)
    }
    split(x.slice(0, best + 1).trim())
    split(x.slice(best + 1).trim())
  }
  for (const x of sentences) split(x)
  return out
}

/** Caption windows proportional to each chunk's length over the voice-over. */
export function captionWindows(chunks: string[], voiceStart: number, voiceSec: number): Array<{ text: string; start: number; end: number }> {
  const total = chunks.reduce((n, c) => n + c.length, 0) || 1
  let acc = 0
  return chunks.map((text) => {
    const start = voiceStart + (voiceSec * acc) / total
    acc += text.length
    return { text, start, end: voiceStart + (voiceSec * acc) / total }
  })
}

/**
 * KARAOKE-1: seslendirmeden ölçülen kelime zamanlarıyla altyazı pencereleri. `words` tüm parçaların
 * kelimeleri sırayla, WAV başına göre saniye. Sayı tutmazsa null (çağıran orantılı pencereye düşer).
 */
export function measuredWindows(chunks: string[], words: Array<{ start: number; end: number }>, voiceStart: number, voiceEnd: number): CaptionWindow[] | null {
  const per = chunks.map((c) => c.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean).length)
  if (!chunks.length || per.reduce((a, b) => a + b, 0) !== words.length) return null
  const out: CaptionWindow[] = []
  let k = 0
  chunks.forEach((text, i) => {
    const ws = words.slice(k, k + per[i]!).map((w) => Math.max(voiceStart, voiceStart + w.start - CAPTION_LEAD))
    k += per[i]!
    out.push({ text, start: ws[0] ?? voiceStart, end: voiceEnd, wordStarts: ws })
  })
  // her pencere bir sonrakinin ilk kelimesine kadar kalır
  for (let i = 0; i + 1 < out.length; i++) out[i]!.end = Math.max(out[i]!.start + 0.3, out[i + 1]!.start)
  if (out.length) out[0]!.start = Math.min(out[0]!.start, voiceStart)
  return out
}

/** Duration + audio presence of a local file or URL (ffmpeg -i banner). */
export async function probeMedia(ffmpeg: string, src: string): Promise<{ duration: number; hasAudio: boolean; width?: number; height?: number }> {
  return new Promise((resolve) => {
    const p = spawn(ffmpeg, ['-hide_banner', '-i', src], { stdio: ['ignore', 'ignore', 'pipe'] })
    let err = ''
    const timer = setTimeout(() => p.kill('SIGKILL'), 20_000)
    p.stderr!.on('data', (d) => { err += String(d) })
    p.on('close', () => {
      clearTimeout(timer)
      const m = err.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/)
      const duration = m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : 0
      const v = err.match(/Stream #\d+:\d+[^\n]*Video:[^\n]*?\b(\d{2,5})x(\d{2,5})\b/)
      const rot = /rotate\s*:\s*-?(90|270)|displaymatrix: rotation of -?90/.test(err)
      const dims = v ? (rot ? { width: Number(v[2]), height: Number(v[1]) } : { width: Number(v[1]), height: Number(v[2]) }) : {}
      resolve({ duration, hasAudio: /Stream #\d+:\d+.*Audio:/.test(err), ...dims })
    })
    p.on('error', () => { clearTimeout(timer); resolve({ duration: 0, hasAudio: false }) })
  })
}

/**
 * Peak level (dBFS) of the media's own audio in [start, start+dur]; -Infinity when
 * there is no audio / it cannot be read. Used so a silent track is never presented as
 * «the video's sound» (no sound is ever invented).
 */
export async function audioPeakDb(ffmpeg: string, src: string, start: number, dur: number): Promise<number> {
  return new Promise((resolve) => {
    const p = spawn(ffmpeg, ['-hide_banner', '-ss', start.toFixed(2), '-t', dur.toFixed(2), '-i', src, '-vn', '-af', 'volumedetect', '-f', 'null', '-'], { stdio: ['ignore', 'ignore', 'pipe'] })
    let err = ''
    const timer = setTimeout(() => p.kill('SIGKILL'), 30_000)
    p.stderr!.on('data', (d) => { err += String(d) })
    p.on('close', () => {
      clearTimeout(timer)
      const m = err.match(/max_volume:\s*(-?[\d.]+|-inf) dB/)
      resolve(m && m[1] !== '-inf' ? Number(m[1]) : -Infinity)
    })
    p.on('error', () => { clearTimeout(timer); resolve(-Infinity) })
  })
}

/**
 * NaHaber logo on the picture: the transparent mark (white N + red bubble) and the
 * «Na»(white)«Haber»(red) wordmark — no box or fill behind it, only a soft shadow.
 */
function logoBlock(ctx: SKRSContext2D, brand: Brand, x: number, y: number, scale = 1): void {
  const size = Math.round(92 * scale)
  const ws = Math.round(54 * scale)
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.55)'
  ctx.shadowBlur = 14 * scale
  ctx.shadowOffsetY = 2 * scale
  if (!brand.sig || brand.sig.name) ctx.drawImage(brand.mark, x, y, size, size)
  brandWord(ctx, brand, x + size + 10 * scale, y + (size - ws) / 2 - 2 * scale, ws, 1, 640 * scale)
  ctx.restore()
}

/** Üstte yalnız «N» işareti (küçük, köşede; ekranı aşağı itmez). */
const MARK_SIZE = 84
const MARK_Y = 44
function markOnly(ctx: SKRSContext2D, brand: Brand, x: number, y: number): void {
  if (brand.sig && !brand.sig.name) return
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.55)'
  ctx.shadowBlur = 12
  ctx.shadowOffsetY = 2
  ctx.drawImage(brand.mark, x, y, MARK_SIZE, MARK_SIZE)
  ctx.restore()
}

/** Width of logoBlock at a scale (for centring). */
function logoWidth(ctx: SKRSContext2D, brand: Brand, scale = 1): number {
  return Math.round(92 * scale) + 10 * scale + Math.min(640 * scale, brandWordWidth(ctx, brand, Math.round(54 * scale)))
}

/** «CATEGORY │ HABER» kicker at the left margin with a thin rule after it. */
function kicker(ctx: SKRSContext2D, left: string, right: string, rightColor: string, cy: number, k: number): void {
  ctx.font = `34px ${FONT_XB}`
  const pad = 20
  const lw = ctx.measureText(left).width + pad * 2
  const rw = ctx.measureText(right).width + pad * 2
  const h = 58
  const x = TEXT_X
  const y = cy - h / 2
  // rule after the kicker
  const rule = Math.max(0, REEL_W - SAFE.right - (x + lw + rw + 16)) * k
  ctx.fillStyle = 'rgba(255,255,255,0.9)'
  ctx.fillRect(x + lw + rw + 16, cy - 1.5, rule, 3)
  ctx.save()
  ctx.globalAlpha *= k
  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  ctx.fillRect(x, y, lw, h)
  ctx.strokeStyle = WHITE
  ctx.lineWidth = 3
  ctx.strokeRect(x + 1.5, y + 1.5, lw - 3, h - 3)
  ctx.fillStyle = rightColor
  ctx.fillRect(x + lw, y, rw, h)
  ctx.fillStyle = WHITE
  ctx.textBaseline = 'middle'
  ctx.fillText(left, x + pad, cy + 2)
  ctx.fillText(right, x + lw + pad, cy + 2)
  ctx.restore()
}

/**
 * REELS-9 photo: an upright photo fills the frame; a landscape photo is shown whole
 * (full width, gentle zoom) over a blurred, darkened copy of itself — never cropped to a strip.
 */
type Slide = { img: Image; blur: Canvas | null; focus: { x: number; y: number } }
/**
 * GÖRSEL KUTUSU (Aralık 2026, kullanıcı geri bildirimi «resim küçük kalıyor, yazılar resmi kapatıyor»):
 * yatay fotoğraf / video üstteki N logosunun altından başlar ve yazı bloğunun hemen üstünde biter;
 * ekranın büyük kısmını kaplar, odak noktası (yüz / konu) korunarak yalnız kenarlardan hafif kırpılır.
 */
export const PHOTO_TOP = 150
const PHOTO_MIN_H = 760
const PHOTO_MAX_H = 1080
let photoBox = { top: PHOTO_TOP, h: 900 }
/** KENDİ ŞABLONUN: fotoğraf bu kutuya oturur (null = normal yerleşim) */
let customBox: { x: number; y: number; w: number; h: number } | null = null
/** KALIP görüntü alanı: görsel bu alana kırpılmadan sığar, yazı/dolgu üstüne binmez (faceTop: dikey fotoğrafta kadraj üstte, yüz kesilmesin) */
let kArea: { top: number; h: number; faceTop?: boolean } | null = null
/** Yazı bloğunun en üst noktasına göre fotoğraf kutusu (yazı fotoğrafın üstüne binmez). */
export function photoBoxFor(textTop: number): { top: number; h: number } {
  return { top: PHOTO_TOP, h: Math.max(PHOTO_MIN_H, Math.min(PHOTO_MAX_H, textTop - 36 - PHOTO_TOP)) }
}
/** Odak noktası (0–1, görsel içinde) → drawCover kaydırması (0–1, artan pay içinde). */
function panFor(f: number, imgLen: number, viewLen: number): number {
  const spare = imgLen - viewLen
  return spare <= 0 ? 0.5 : Math.max(0, Math.min(1, (f * imgLen - viewLen / 2) / spare))
}
function makeSlide(img: Image, alwaysBlur = false): Slide {
  const focus = focusOf(img)
  if (!alwaysBlur && img.height >= img.width * 1.25) return { img, blur: null, focus }
  const small = createCanvas(54, 96)
  drawCover(small.getContext('2d'), img, 0, 0, 54, 96, 1.15, 0.5, 0.5)
  const big = createCanvas(REEL_W, REEL_H)
  const b = big.getContext('2d')
  b.imageSmoothingQuality = 'high'
  b.drawImage(small, 0, 0, REEL_W, REEL_H)
  b.fillStyle = 'rgba(0,0,0,0.45)'
  b.fillRect(0, 0, REEL_W, REEL_H)
  return { img, blur: big, focus }
}
/** KENDİ ŞABLONUN: görsel öğenin kutusunu doldurur (odak noktasına göre kadraj). */
function drawBoxed(ctx: SKRSContext2D, s: Slide, k: number, b: { x: number; y: number; w: number; h: number }): void {
  const z = 1.02 + 0.06 * k
  const sc = Math.max(b.w / s.img.width, b.h / s.img.height) * z
  drawCover(ctx, s.img, b.x, b.y, b.w, b.h, z, panFor(s.focus.x, s.img.width, b.w / sc), panFor(s.focus.y, s.img.height, b.h / sc))
}
function drawSlide(ctx: SKRSContext2D, s: Slide, k: number): void {
  if (kArea) {
    // görsel kendi oranında, tam genişlikte: yatayda kırpılmaz; dikeyde en çok kArea.h (odak noktasına göre)
    // 12 Ara: bulanık zemin yok; kırpılan geniş görsel slayt boyunca yavaşça yana kayar (tamamı görülsün)
    const z = 1 + 0.02 * k
    const sc = Math.max(REEL_W / s.img.width, kArea.h / s.img.height) * z
    const wide = s.img.width - REEL_W / sc > s.img.width * 0.15
    const px = panFor(s.focus.x, s.img.width, REEL_W / sc)
    const pan = wide ? Math.max(0, Math.min(1, px + (k - 0.5) * 0.5)) : px
    const fy = kArea.faceTop && s.img.height > s.img.width ? Math.min(s.focus.y, 0.28) : s.focus.y
    drawCover(ctx, s.img, 0, kArea.top, REEL_W, kArea.h, z, pan, panFor(fy, s.img.height, kArea.h / sc))
    return
  }
  if (!s.blur && customBox) {
    drawCover(ctx, s.img, 0, 0, REEL_W, REEL_H, 1.04, 0.5, 0.45)
    return drawBoxed(ctx, s, k, customBox)
  }
  if (!s.blur) {
    drawCover(ctx, s.img, 0, 0, REEL_W, REEL_H, 1.04 + 0.08 * k, 0.5, 0.45)
    return
  }
  ctx.drawImage(s.blur, 0, 0)
  if (customBox) return drawBoxed(ctx, s, k, customBox)
  const { top, h } = photoBox
  const z = 1.02 + 0.06 * k
  const sc = Math.max(REEL_W / s.img.width, h / s.img.height) * z
  const sw = REEL_W / sc
  const sh = h / sc
  drawCover(ctx, s.img, 0, top, REEL_W, h, z, panFor(s.focus.x, s.img.width, sw), panFor(s.focus.y, s.img.height, sh))
}

function leftLines(ctx: SKRSContext2D, lines: string[], y0: number, lh: number, a: number[], rise = 26): void {
  lines.forEach((l, i) => {
    const k = a[i] ?? 1
    if (k <= 0) return
    ctx.save()
    ctx.globalAlpha *= k
    ctx.fillText(l, TEXT_X, y0 + i * lh + rise * (1 - k))
    ctx.restore()
  })
}

/**
 * REELS-T1 typewriter: the first `n` characters of the lines, a blinking cursor after them.
 * Font / colour are set by the caller.
 */
function typeLines(ctx: SKRSContext2D, lines: string[], y0: number, lh: number, n: number, t: number): void {
  if (n <= 0) return
  let left = n
  let lastX = TEXT_X
  let lastY = y0
  for (let i = 0; i < lines.length && left > 0; i++) {
    const l = lines[i]!
    const part = l.slice(0, left)
    ctx.fillText(part, TEXT_X, y0 + i * lh)
    lastX = TEXT_X + ctx.measureText(part).width
    lastY = y0 + i * lh
    left -= l.length + 1
  }
  const total = lines.reduce((k, l) => k + l.length + 1, 0)
  // the cursor blinks while typing and for a moment after
  if (n < total + 12 && Math.floor(t * 2.2) % 2 === 0) {
    const h = lh * 0.78
    ctx.save()
    ctx.shadowBlur = 0
    ctx.fillStyle = RED
    ctx.fillRect(lastX + 6, lastY + lh * 0.08, Math.max(6, lh * 0.09), h)
    ctx.restore()
  }
}

/** REELS-T1: typewriter key clicks (about every second letter, capped). */
function typeClicks(
  headChars: number,
  headStart: number,
  caps: Array<{ text: string; start: number; end: number }>,
  cps: (c: { text: string; start: number; end: number }) => number,
): number[] {
  const out: number[] = []
  for (let k = 0; k < headChars; k += 2) out.push(headStart + k / TYPE_CPS)
  for (const c of caps) {
    const speed = cps(c)
    for (let k = 0; k < c.text.length && out.length < 420; k += 3) out.push(c.start + k / speed)
  }
  return out.slice(0, 420)
}

/** REELS-T1: the scrolling news band (label box left, text moving right → left). */
function tickerBand(ctx: SKRSContext2D, label: string, text: string, t: number, k: number, accent: string): void {
  if (k <= 0) return
  const y = SAFE.bottom - TICKER_H - 6
  const x0 = 0
  ctx.save()
  ctx.globalAlpha *= k
  ctx.fillStyle = 'rgba(7,21,48,0.92)'
  ctx.fillRect(x0, y, REEL_W, TICKER_H)
  ctx.fillStyle = accent
  ctx.fillRect(x0, y - 5, REEL_W, 5)
  ctx.font = `34px ${FONT_XB}`
  const lw = ctx.measureText(label).width + 48
  // text
  ctx.save()
  ctx.beginPath()
  ctx.rect(lw, y, REEL_W - lw, TICKER_H)
  ctx.clip()
  ctx.font = `38px ${FONT_MD}`
  ctx.fillStyle = WHITE
  ctx.textBaseline = 'middle'
  const item = `${text}   •   `
  const iw = Math.max(1, ctx.measureText(item).width)
  // the text enters from the right edge, then repeats seamlessly
  let x = REEL_W - Math.max(0, t - 0.4) * TICKER_PX_S
  while (x + iw < lw) x += iw
  for (; x < REEL_W; x += iw) ctx.fillText(item, x, y + TICKER_H / 2 + 2)
  ctx.restore()
  // label box on top
  ctx.fillStyle = RED
  ctx.fillRect(x0, y, lw, TICKER_H)
  ctx.fillStyle = WHITE
  ctx.textBaseline = 'middle'
  ctx.font = `34px ${FONT_XB}`
  ctx.fillText(label, x0 + 24, y + TICKER_H / 2 + 2)
  ctx.restore()
}

/** REELS-T1: small red pill with a speaker glyph («ORİJİNAL SES»). */
function soundPill(ctx: SKRSContext2D, label: string, k: number, y: number): void {
  if (k <= 0) return
  ctx.save()
  ctx.globalAlpha *= k
  ctx.font = `30px ${FONT_XB}`
  const w = ctx.measureText(label).width + 76
  ctx.fillStyle = RED
  roundRectPath(ctx, SAFE.x, y, w, 60, 8)
  ctx.fill()
  ctx.fillStyle = WHITE
  ctx.beginPath()
  ctx.moveTo(SAFE.x + 18, y + 22)
  ctx.lineTo(SAFE.x + 28, y + 22)
  ctx.lineTo(SAFE.x + 40, y + 12)
  ctx.lineTo(SAFE.x + 40, y + 48)
  ctx.lineTo(SAFE.x + 28, y + 38)
  ctx.lineTo(SAFE.x + 18, y + 38)
  ctx.closePath()
  ctx.fill()
  ctx.textBaseline = 'middle'
  ctx.fillText(label, SAFE.x + 56, y + 31)
  ctx.restore()
}

/**
 * End card over the still-playing picture: a see-through NaHaber navy veil fades in, the
 * logo + «Haberin tamamı» / nahaber.com appear, and the whole frame fades out into the
 * theme navy at the very end. No coloured stripes.
 */
function endCard(ctx: SKRSContext2D, brand: Brand, et: number, outro: ReelOutro): void {
  if (outro === 'mini') return miniEndCard(ctx, brand, et)
  if (et < 0) return
  const k = span(et, 0, 0.5)
  ctx.save()
  ctx.fillStyle = `rgba(7,21,48,${0.72 * k})`
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  ctx.globalAlpha *= k
  const cy = 820
  const lk = span(et, 0.15, 0.6)
  ctx.globalAlpha *= lk
  logoBlock(ctx, brand, (REEL_W - logoWidth(ctx, brand, 1.2)) / 2, cy - 240, 1.2)
  // «Haberin tamamı» box + red pill
  ctx.font = `46px ${FONT_XB}`
  const cta = brand.sig ? 'Takipte kalın' : 'Haberin tamamı'
  const bw = 640
  ctx.fillStyle = 'rgba(7,21,48,0.55)'
  ctx.fillRect((REEL_W - bw) / 2, cy - 40, bw, 170)
  ctx.strokeStyle = WHITE
  ctx.lineWidth = 3
  ctx.strokeRect((REEL_W - bw) / 2, cy - 40, bw, 170)
  ctx.fillStyle = RED
  ctx.fillRect((REEL_W - bw) / 2, cy - 40, 230, 5)
  ctx.fillStyle = WHITE
  ctx.textBaseline = 'top'
  ctx.fillText(cta, (REEL_W - ctx.measureText(cta).width) / 2, cy - 10)
  ctx.font = `40px ${FONT_XB}`
  const url = brand.sig ? (brand.sig.handle ? `@${brand.sig.handle}` : '') : 'nahaber.com'
  const uw = ctx.measureText(url).width + 70
  if (url) {
    ctx.fillStyle = RED
    ctx.fillRect((REEL_W - uw) / 2, cy + 64, uw, 76)
    ctx.strokeStyle = WHITE
    ctx.lineWidth = 2
    ctx.strokeRect((REEL_W - uw) / 2 + 1, cy + 65, uw - 2, 74)
    ctx.fillStyle = WHITE
    ctx.fillText(url, (REEL_W - ctx.measureText(url).width) / 2, cy + 80)
  }
  if (outro !== 'short' && !brand.sig) {
    ctx.font = `34px ${FONT_MD}`
    const rows = outro === 'follow' ? ['Takip et  @nahaber_com', 'www.nahaber.com'] : ['@nahaber_com', 'www.nahaber.com']
    rows.forEach((r, i) => {
      const y = cy + 220 + i * 62
      ctx.fillStyle = RED
      ctx.beginPath()
      ctx.arc(REEL_W / 2 - 230, y + 18, 18, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = WHITE
      ctx.fillText(r, REEL_W / 2 - 196, y)
    })
    ctx.fillStyle = WHITE
    ctx.fillRect(REEL_W / 2 - 250, cy + 360, 340, 4)
    ctx.fillStyle = RED
    ctx.fillRect(REEL_W / 2 + 90, cy + 360, 160, 4)
  }
  ctx.restore()
  // fade out into the theme navy over the last 0.6 s
  const fo = span(et, END_S - 0.6, END_S)
  if (fo > 0) {
    ctx.fillStyle = `rgba(7,21,48,${fo})`
    ctx.fillRect(0, 0, REEL_W, REEL_H)
  }
}

/**
 * REELS-T2: the same faint NaHaber watermark as «Konu → Video» (STORY: WATERMARK) — small,
 * drifting slowly over the whole frame on a Lissajous path so it never parks or jumps.
 */
async function loadWatermark(root: string): Promise<Image | null> {
  try {
    return await loadImage(await fs.readFile(path.join(root, 'src/lib/reels/assets/brand/watermark.png')))
  } catch {
    console.warn('[reels] watermark.png bulunamadı; filigransız üretiliyor')
    return null
  }
}

/** Haber videosu filigranı: NaHaber logosu, marka renkleri, üst bölgede (üst %12–%22 arası) hafifçe süzülür. */
export const REEL_WATERMARK = { width: 170, opacity: 0.9, topFrac: 0.12, driftPx: 14, periodX: 37, periodY: 53 } as const

export function watermarkPos(t: number, w: number, h: number): { x: number; y: number } {
  const W = REEL_WATERMARK
  return {
    x: REEL_W - w - 40 + W.driftPx * Math.sin((2 * Math.PI * t) / W.periodX),
    y: REEL_H * W.topFrac + W.driftPx * Math.sin((2 * Math.PI * t) / W.periodY + 1),
  }
}

function drawWatermark(ctx: SKRSContext2D, img: Image, t: number): void {
  const w = REEL_WATERMARK.width
  const h = Math.round((img.height / img.width) * w)
  const { x, y } = watermarkPos(t, w, h)
  ctx.save()
  ctx.globalAlpha = REEL_WATERMARK.opacity
  ctx.drawImage(img, x, y, w, h)
  ctx.restore()
}

function spawnDynamicEncoder(ffmpeg: string, a: { voice: string; bed: string | null; fx: string; media: string | null; filter: string; total: number; out: string; effect?: string | null; sticker?: string | null; stickerSlot?: 'ust' | 'orta'; stickerUntil?: number | null }) {
  const post = reelVideoPost(a.effect, writeReelStickerPng(a.sticker, path.dirname(a.out), a.stickerSlot), a.stickerUntil)
  const enc = spawn(ffmpeg, [
    '-v', 'error', '-y',
    '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${REEL_W}x${REEL_H}`, '-r', String(REEL_FPS), '-i', '-',
    '-i', a.voice,
    ...(a.bed ? ['-stream_loop', '-1', '-i', a.bed] : ['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono']),
    '-i', a.fx,
    ...(a.media ? ['-vn', '-i', a.media] : []),
    '-filter_complex', post.graph ? `${a.filter};${post.graph}` : a.filter,
    '-map', post.map, '-map', '[a]', '-t', a.total.toFixed(3),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', a.out,
  ], { stdio: ['pipe', 'ignore', 'pipe'] })
  enc.stdin!.on('error', () => {})
  let err = ''
  enc.stderr!.on('data', (x) => { err += String(x) })
  const done = new Promise<number>((resolve) => enc.on('close', (code) => resolve(code ?? 1)))
  return {
    frame(data: Uint8ClampedArray | Buffer): Promise<void> {
      return new Promise((resolve, reject) => {
        if (enc.stdin!.write(data)) return resolve()
        const onDrain = () => { enc.stdin!.off('error', onErr); resolve() }
        const onErr = (e: Error) => { enc.stdin!.off('drain', onDrain); done.then((c) => reject(new Error(`reels: ffmpeg stopped (${c}): ${err.slice(-400) || e.message}`))) }
        enc.stdin!.once('drain', onDrain)
        enc.stdin!.once('error', onErr)
      })
    },
    async finish() {
      enc.stdin!.end()
      const code = await done
      if (code !== 0) throw new Error(`reels: ffmpeg failed (${code}): ${err.slice(-400)}`)
    },
    abort() {
      if (enc.exitCode === null) enc.kill('SIGKILL')
    },
  }
}

export async function renderDynamic(input: ReelInput, opts: { root?: string; budgetMs?: number } = {}): Promise<ReelResult> {
  const root = opts.root ?? process.cwd()
  ensureFonts(root)
  const ffmpeg = await resolveFfmpegPath()
  const style: ReelStyle = input.style ?? 'haber'
  const outro: ReelOutro = input.outro ?? 'mini'
  let music = resolveMusic(input.music, style, input.breaking)
  const accent = input.breaking ? RED : input.accent ?? STYLE_ACCENT[style]
  const work = await fs.mkdtemp(path.join(os.tmpdir(), 'reeld-'))
  try {
    // REELS-T1: the template decides how the sound runs; unusable choices fall back safely
    let mode: ReelAudioMode = input.audioMode ?? 'voice_then_video'
    const textStyle: ReelTextStyle = input.textStyle ?? 'captions'
    // REELS-T2: «clean» — no text, no bands; only the drifting NaHaber watermark.
    // OUTRO-ALL: every reel (clean included) closes with the nahaber.com end card.
    const clean = textStyle === 'clean'
    // Haber tarzları (Akış / Vurgu / Gazete): kendi yazı düzeni, tarza göre foto geçişi ve video yerleşimi
    const ns = isNewsStyle(textStyle) ? textStyle : null
    // YENİ HABER TARZLARI (Aralık 2026): Kutulu, Ajans, Çerçeve, Bant, Skor, Magazin, Manşet, Teknoloji
    const xs = isExtraStyle(textStyle) ? textStyle : null
    // KENDİ ŞABLONUN (sürükle-bırak)
    const cs = textStyle === 'ozel' && input.custom ? input.custom : null
    const csBox = cs ? customPhotoBox(cs) : null
    customBox = csBox && !csBox.full ? csBox : null
    // KALIP ŞABLONLARI (10 Ara 2026): şablon tanımı + haberden bilgiler; bilgi yoksa daha sade düzen
    const kDef0 = textStyle === 'kalip' ? kalipById(input.kalip) : null
    // TÜM ŞABLONLAR (10 Ara): görsel/video olan haberde eski tarzlar da aynı düzeni kullanır —
    // görsel kendi şeklinde üstte (yataysa ortada), yazılar altta hafif lacivert geçiş üstünde.
    // Hariç: Temiz (yazısız), Giriş (başlıktan sonra temiz video), Kendi şablonun (kullanıcının tasarımı).
    const uniDef = !kDef0 && !clean && !cs && textStyle !== 'intro' && (input.media.kind === 'image' || input.media.kind === 'video')
      ? (kalipsForNews({ categoryId: input.category, headline: input.headline, summary: input.summary ?? '' }).find((x) => x.def.layout !== 'net')?.def ?? KALIP_DEFS.find((d) => d.cat === 'yerel') ?? KALIP_DEFS[0]!)
      : null
    const kDef = kDef0 ?? uniDef
    const kalF = kDef ? kalipFacts({ headline: input.headline, body: input.captions?.trim() || input.summary || '', place: input.place }) : null
    const kPhotos = input.media.kind === 'image' ? 1 + (input.media.more?.length ?? 0) : 0
    const kLayout0 = kDef && kalF ? kalipResolve(kDef, kalF, kPhotos) : null
    // eski tarzda kendi görsel düzeni olan kalıplar (kolaj, kartpostal…) yerine sade alt bölüm
    const kLayout = uniDef && kLayout0 && !kalipArea(kLayout0) ? ('bant' as const) : kLayout0
    const xPal = xs ? extraPalette(input.category, !!input.breaking, !!input.sensitive) : null
    const endS = END_S
    const hasVoiceWav = !!input.voiceWav && input.voiceWav.length > 44
    // SES-SÜRE: «Standart Haber» (5 sn orijinal ses → seslendirme) bu yoldan gelirse seslendirme ölçülsün diye
    // en yakın kipe çevrilir; yoksa ses süresi 0 sayılıp anlatım kesiliyordu.
    if (mode === 'video5_then_voice' || mode === 'video10_voice_video') mode = 'video_then_voice'
    if (!hasVoiceWav && (mode === 'voice_then_video' || mode === 'video_then_voice')) mode = 'music_only'
    const pm = input.media.kind === 'video' ? await probeMedia(ffmpeg, input.media.path) : null
    const audible = async (from: number, dur: number) =>
      !!pm && pm.hasAudio && dur >= 2 && input.media.kind === 'video' && (await audioPeakDb(ffmpeg, input.media.path, from, dur)) > -40
    if (mode === 'video_only' && !(await audible(0, Math.min(20, (pm?.duration ?? 0) - 0.2)))) {
      mode = 'music_only'
      // «Orijinal Ses» sessiz videoda tamamen sessiz çıkıyordu: müzik kipine düşünce müzik yeniden seçilir
      if (!music && !input.musicOff) music = resolveMusic(input.music === 'none' ? 'auto' : input.music, style, input.breaking)
    }
    let introLen = 0
    if (mode === 'video_then_voice') {
      introLen = Math.min(VIDEO_INTRO_MAX_S, Math.max(0, (pm?.duration ?? 0) - 1))
      if (!(await audible(0, introLen))) {
        mode = 'voice_then_video'
        introLen = 0
      }
    }
    const voiceSec = mode === 'voice_then_video' || mode === 'video_then_voice' ? wavSeconds(input.voiceWav!) : 0
    if (mode === 'video_then_voice') introLen = Math.max(2, Math.min(introLen, MAX_REEL_S - endS - 0.9 - voiceSec))
    const voiceStart = mode === 'video_then_voice' ? introLen + 0.2 : 0.45
    const voiceEnd = voiceStart + voiceSec
    // the story's own video sound
    let videoAudio = mode === 'video_then_voice' || mode === 'video_only'
    let videoTail = 0
    if (mode === 'voice_then_video' && pm) {
      // only real sound: an audio stream that is not silent after the voice-over
      if (pm.hasAudio && pm.duration - voiceEnd >= 2) {
        // REELS-T2: a clean reel plays the rest of the whole video after the voice-over
        const tail = clean ? pm.duration - voiceEnd - 0.5 : Math.min(VIDEO_AUDIO_MAX_S, pm.duration - voiceEnd - 0.15)
        if (await audible(voiceEnd, tail)) {
          videoAudio = true
          videoTail = tail
        }
      }
      // REELS-13: keep the whole reel under the Facebook Reels limit (the story video's tail gives way first)
      videoTail = Math.max(0, Math.min(videoTail, MAX_REEL_S - endS - 0.45 - voiceEnd))
      if (videoTail < 2) {
        videoAudio = false
        videoTail = 0
      }
    }
    const readText = `${input.headline}. ${input.captions?.trim() || input.summary || ''}`
    // REELS-16: an «intro» reel without usable sound still runs for the story video's length
    const videoLen = Math.max(6, Math.min(pm?.duration ?? 6, MAX_REEL_S - endS) - 0.2)
    const endStart =
      mode === 'video_only' || (mode === 'music_only' && (textStyle === 'intro' || clean) && pm)
        ? videoLen
        : mode === 'music_only'
          ? readingSeconds(readText)
          : voiceEnd + 0.45 + videoTail
    const total = endStart + endS
    const frames = Math.ceil(total * REEL_FPS)
    // REELS-13: captions follow the voice; the headline stays for the opening sentence (3–7 s).
    // REELS-T1: without a voice-over the captions are paced for reading after the headline.
    const spoken = mode === 'voice_then_video' || mode === 'video_then_voice'
    // YAPAY ZEKÂ SESİ ETİKETİ: seslendirme duyuluyorsa
    const aiVoice = spoken && hasVoiceWav && input.aiVoiceLabel !== false
    const headRead = Math.max(2.6, Math.min(5, input.headline.length / 14)) + 0.45
    const capStart = spoken ? voiceStart : headRead
    const capSec = spoken ? voiceSec : Math.max(2, endStart - capStart - 0.4)
    const capText = input.captions?.trim() || (spoken ? '' : input.summary?.trim() || '')
    const capParts = capText && textStyle !== 'ticker' && textStyle !== 'intro' ? captionChunks(capText) : []
    const aligned = spoken && capParts.length && input.voiceWav ? alignWordsToWav(capParts.flatMap((c) => c.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)), input.voiceWav) : null
    const capWin: CaptionWindow[] = capParts.length
      ? (aligned && measuredWindows(capParts, aligned, voiceStart, voiceEnd)) || captionWindows(capParts, capStart, capSec)
      : []
    const nsChunks = ns
      ? wordChunks(capWin, ns === 'vurgu' ? 2 : ns === 'akis' ? 3 : 9, ns === 'vurgu' ? 14 : ns === 'akis' ? 22 : 64)
      : xs
        ? wordChunks(capWin, ...extraChunking(xs))
        : cs
          ? wordChunks(capWin, ...customChunking(cs))
          : kLayout
            ? wordChunks(capWin, ...kalipChunking(kLayout))
            : []
    const sumAt = !spoken
      ? capStart
      : capWin.length > 1
        ? Math.min(voiceStart + 7, Math.max(voiceStart + 3, capWin[0]!.end))
        : voiceStart + Math.max(2.8, voiceSec * 0.45)
    // REELS-16: «intro» — no text (and no dark fade) after the opening headline
    const textOut = textStyle === 'intro' ? INTRO_HEAD_S : mode === 'voice_then_video' && videoAudio ? voiceEnd + 0.35 : endStart
    // Aralık 2026: kayan kırmızı bant kaldırıldı (ekranı daraltıyordu) — «SON DAKİKA» etiketi başlıkta kalır
    const textBottom = TEXT_BOTTOM
    // ALTYAZI: başlık kalkınca ilk altyazı cümle başından başlar (yarım cümle görünmez)
    const headOutAt = Math.min(endStart, snapToClause(nsChunks, Math.min(endStart, Math.max(voiceStart + 3.5, Math.min(sumAt, voiceStart + 4.5)))))
    const tl: ReelTimeline = { total, frames, voiceStart, typeStart: 0.3, typeEnd: 0.9, summaryStart: sumAt, endStart }

    // layout
    const m = createCanvas(10, 10).getContext('2d')
    const upper = input.headline.toLocaleUpperCase('tr-TR')
    let HEAD = HEAD_SIZES[0]!
    let head: string[] = []
    for (const size of HEAD_SIZES) {
      HEAD = size
      m.font = `${size}px ${FONT_XB}`
      head = wrapLines((s) => m.measureText(s).width, upper, TEXT_W)
      if (head.length <= HEAD_MAX_LINES) break
    }
    // REELS-9: never «…» — at the smallest size every line of the headline is kept.
    const HEAD_LH = Math.round(HEAD * 1.13)
    // summary: as many whole sentences as fit, largest size first (never cut mid-sentence)
    let SUM = SUM_SIZES[0]!
    let sum: string[] = []
    pick: for (const opt of summaryOptions(input.summary || input.headline)) {
      for (const size of SUM_SIZES) {
        m.font = `${size}px ${FONT_MD}`
        const lines = wrapLines((s) => m.measureText(s).width, opt, TEXT_W)
        if (lines.length <= SUM_MAX_LINES) {
          SUM = size
          sum = lines
          break pick
        }
      }
    }
    const SUM_LH = Math.round(SUM * 1.38)
    // REELS-13: one layout per caption chunk (largest size that fits in CAP_MAX_LINES)
    const caps = capWin.map((c) => {
      let size = SUM_SIZES[SUM_SIZES.length - 1]!
      let lines: string[] = []
      for (const sz of SUM_SIZES) {
        m.font = `${sz}px ${FONT_MD}`
        lines = wrapLines((x) => m.measureText(x).width, c.text, TEXT_W)
        size = sz
        if (lines.length <= CAP_MAX_LINES) break
      }
      const lh = Math.round(size * 1.38)
      const y = textBottom - lines.length * lh
      return { ...c, size, lines, lh, y }
    })
    const headY = textBottom - head.length * HEAD_LH
    const kickY = headY - 62
    const sumY = textBottom - sum.length * SUM_LH
    const ruleY = sumY - 34
    // yazı bloğunun en üstü: başlık etiketi, özet çizgisi ve en uzun altyazının çizgisi
    const textTop = Math.min(kickY - 32, ruleY - 12, ...caps.map((c) => c.y - 46))
    photoBox = photoBoxFor(textTop)
    // Çerçeveli Kart / Teknoloji: yatay fotoğraf da kartın içini tam doldurur
    if (xs === 'cerceve') photoBox = { top: CERCEVE_BOX.top, h: CERCEVE_BOX.h }
    else if (xs === 'teknoloji') photoBox = { top: TEKNO_CARD.top + TEKNO_CARD.head, h: TEKNO_CARD.h - TEKNO_CARD.head }
    else if (xs === 'kartpostal') photoBox = { top: KARTPOSTAL_BOX.top, h: KARTPOSTAL_BOX.h }
    else if (xs === 'dosya') photoBox = { top: DOSYA_BOX.top, h: DOSYA_BOX.h }
    else if (xs === 'mac_sonucu') photoBox = { top: MAC_BOX.top, h: MAC_BOX.h }
    else if (xs === 'futbol_analiz') photoBox = { top: ANALIZ_BOX.top, h: ANALIZ_BOX.h }
    else if (xs === 'operasyon') photoBox = { top: OPERASYON_BOX.top, h: OPERASYON_BOX.h }
    else if (xs && isKulturStyle(xs)) photoBox = { ...KULTUR_BOX[xs] }
    else if (xs && isDunyaStyle(xs)) photoBox = { ...DUNYA_BOX[xs] }
    else if (xs && isTurizmStyle(xs)) photoBox = { ...TURIZM_BOX[xs] }
    // Keşif / Rota: manzara fotoğrafı ekranı tam kaplar (bulanık şerit yok)
    else if (xs === 'kesif' || xs === 'rota' || xs === 'spor_flas' || xs === 'olay_yeri') photoBox = { top: 0, h: REEL_H }
    if (csBox) photoBox = { top: csBox.y, h: csBox.h }
    kArea = kLayout ? kalipArea(kLayout) : null
    if (kLayout) photoBox = { ...kalipBox(kLayout) }
    const cat = input.category.toLocaleUpperCase('tr-TR')
    const right = input.breaking ? 'SON DAKİKA' : 'HABER'
    const tickerText = (input.captions?.trim() || input.summary || input.headline).replace(/\s+/g, ' ')
    const capCps = (c: { text: string; start: number; end: number }) => Math.max(TYPE_CPS, c.text.length / Math.max(0.6, (c.end - c.start) * 0.7))

    // audio
    const adir = audioDir(root)
    const load = async (f: string) => readWav(await fs.readFile(path.join(adir, f)))
    // no intro sting / whoosh at the start (editor's call) — the voice opens the reel
    const outroClip = await load(outro === 'follow' ? 'outro-follow.wav' : outro === 'short' ? 'outro-short.wav' : 'outro-soft.wav')
    const silent = { sampleRate: outroClip.sampleRate, data: new Float32Array(0) }
    // REELS-T2: a clean reel has no text, so no whoosh / click — only the closing sting
    const fx = buildFxTrack(
      clean
        ? { intro: silent, outro: outroClip, click: silent, whooshUp: silent, whooshDown: silent }
        : {
            intro: silent,
            outro: await load(outro === 'follow' ? 'outro-follow.wav' : outro === 'short' ? 'outro-short.wav' : 'outro-soft.wav'),
            click: await load('click.wav'),
            whooshUp: await load('whoosh-up.wav'),
            whooshDown: await load('whoosh-down.wav'),
          },
      { total, summaryStart: sumAt, endStart },
      textStyle === 'typewriter' ? typeClicks(head.join(' ').length, 0.45, caps, capCps) : [],
      [],
    )
    const voicePath = path.join(work, 'voice.wav')
    const fxPath = path.join(work, 'fx.wav')
    const outPath = path.join(work, 'reel.mp4')
    await fs.writeFile(voicePath, spoken && input.voiceWav ? input.voiceWav : silentWav())
    await fs.writeFile(fxPath, writeWav(fx))
    const enc = spawnDynamicEncoder(ffmpeg, {
      voice: voicePath,
      bed: input.musicFile ?? bedPath(root, music),
      fx: fxPath,
      media: videoAudio && input.media.kind === 'video' ? input.media.path : null,
      effect: input.effect ?? null,
      sticker: input.sticker ?? null,
      stickerSlot: input.stickerSlot,
      stickerUntil: endStart,
      filter: templateAudioGraph({ mode, voiceStart, voiceEnd, endStart, bedVolume: music || input.musicFile ? (mode === 'video_then_voice' || mode === 'video_only' ? 0.5 : input.musicFile ? input.musicVolume ?? 0.9 : 0.9) : 0, videoAudio }),
      total,
      out: outPath,
    })

    const brand = await signatureBrand(await loadBrand(root), input.signature)
    // Aralık 2026: hiçbir videoda gezen filigran yok
    const watermark: Image | null = null
    void loadWatermark
    // REELS-9: every photo of the story, shown in turn with a soft cross-fade
    const slides: Slide[] = []
    if (input.media.kind === 'image') {
      for (const buf of [input.media.data, ...(input.media.more ?? [])]) {
        const img = await loadImage(buf).catch(() => null)
        if (img && img.width > 0 && img.height > 0) slides.push(makeSlide(img, !!kLayout && !!kalipArea(kLayout)))
      }
    }
    const nSlides = Math.max(1, Math.min(slides.length, Math.floor(endStart / SLIDE_MIN_S) || 1))
    const slideLen = endStart / nSlides
    // yatay video Akış / Gazete'de kırpılmaz (tam genişlik, bulanık zemin); Vurgu yakın kadraj (doldurur)
    const landscape = !!pm?.width && !!pm?.height && pm.width > pm.height * 1.05
    // BULANIK ZEMİN: yatay video kırpılmaz; yeni tarzlarda ortada (Çerçeve / Teknoloji'de kartın içinde)
    // GÖRSEL ŞEKLİ (10 Ara): görsel/video tam genişlikte kendi yüksekliğinde (en çok MEDIA_H); yazı bölümü altından başlar
    const kDims = input.media.kind === 'video' ? (pm?.width && pm?.height ? { w: pm.width, h: pm.height } : null) : slides[0] ? { w: slides[0].img.width, h: slides[0].img.height } : null
    const kNatH = Math.min(MEDIA_H, kDims ? (REEL_W * kDims.h) / kDims.w : MEDIA_H)
    // yatay görsel/video büyütülür (en az LAND_H yükseklik; kenarlardan odak korunarak hafif kırpılır),
    // ekranın üst-ortasında durur; dolgu yalnız yazıların arkasında kalır
    // 12 Ara (kullanıcı kararı): görsel/video her zaman üstteki 2/3'ü doldurur — gerekirse kırpılır, bulanık alan yok
    void kNatH
    const kMediaH = (kLayout && kalipArea(kLayout)?.h) || MEDIA_H
    const kMediaTop = 0
    if (kArea) kArea = { top: kMediaTop, h: kMediaH, faceTop: kLayout === 'net' }
    const kAreaV = kLayout && kalipArea(kLayout) ? { top: kMediaTop, h: kMediaH } : null
    const fit = kAreaV
      ? { area: kAreaV }
      : xs && landscape
      ? xs === 'cerceve'
        ? { box: { top: CERCEVE_BOX.top, h: CERCEVE_BOX.h } }
        : xs === 'teknoloji'
          ? { box: { top: TEKNO_CARD.top + TEKNO_CARD.head, h: TEKNO_CARD.h - TEKNO_CARD.head } }
          : xs === 'kartpostal'
            ? { box: { top: KARTPOSTAL_BOX.top, h: KARTPOSTAL_BOX.h } }
            : xs === 'dosya'
              ? { box: { top: DOSYA_BOX.top, h: DOSYA_BOX.h } }
              : xs === 'mac_sonucu'
                ? { box: { top: MAC_BOX.top, h: MAC_BOX.h } }
                : xs === 'futbol_analiz'
                  ? { box: { top: ANALIZ_BOX.top, h: ANALIZ_BOX.h } }
                  : xs === 'operasyon'
                    ? { box: { top: OPERASYON_BOX.top, h: OPERASYON_BOX.h } }
                    : isKulturStyle(xs) && xs !== 'paparazzi'
                      ? { box: { ...KULTUR_BOX[xs] } }
                      : isDunyaStyle(xs) && xs !== 'canli_baglanti'
                        ? { box: { ...DUNYA_BOX[xs] } }
                      : isTurizmStyle(xs) && xs !== 'polaroid'
                        ? { box: { ...TURIZM_BOX[xs] } }
                      : { centerY: xs === 'bant' || xs === 'manset' ? 0.4 : 0.45 }
      : kLayout && landscape ? (kalipFitsBox(kLayout) ? { box: { ...kalipBox(kLayout) } } : { centerY: 0.4 })
      : cs && csBox && !csBox.full ? { box: { top: csBox.y, h: csBox.h } } : ns && ns !== 'vurgu' && landscape ? { centerY: 0.3 } : !ns && !xs && landscape ? { box: photoBox } : undefined
    const vid = input.media.kind === 'video' ? videoFrames(ffmpeg, input.media.path, frames, REEL_W, REEL_H, fit) : null
    const slideTr: SlideTransition = xs ? (xs === 'skor' ? 'punch' : xs === 'kutulu' || xs === 'bant' || xs === 'rota' ? 'push' : xs === 'spor_flas' ? 'punch' : 'fade') : slideTransitionOf(ns)
    const styled = !!(ns || xs || cs || kLayout)
    const trS = styled ? transitionSeconds(slideTr) : SLIDE_FADE_S
    // ASAYİŞ TASARIMLARI: haber metninden bilgiler + spiker kartı (konuşurken halka / ses çubukları)
    const kulturX = !!xs && isKulturStyle(xs)
    const dunyaX = !!xs && isDunyaStyle(xs)
    const turizmX = !!xs && isTurizmStyle(xs)
    const asayis = (xs && isAsayisStyle(xs)) || kulturX || dunyaX || turizmX
    const tFacts = turizmX ? turizmFacts({ headline: input.headline, body: input.captions?.trim() || input.summary || '', place: input.place }) : null
    const dFacts = dunyaX ? dunyaFacts({ headline: input.headline, body: input.captions?.trim() || input.summary || '' }) : null
    const kFacts = kulturX ? kulturFacts({ headline: input.headline, body: input.captions?.trim() || input.summary || '' }) : null
    const facts = asayis && !kulturX && !dunyaX && !turizmX ? asayisFacts({ headline: input.headline, body: input.captions?.trim() || input.summary || '', place: input.place }) : null
    const kSlideImgs = slides.length ? slides.map((s) => s.img) : null
    const kPresPhoto = kLayout && input.presenter?.photo ? await loadImage(input.presenter.photo).catch(() => null) : null
    const kPresLevel = kLayout && input.presenter && spoken && input.voiceWav ? voiceEnvelope(readWav(input.voiceWav), voiceStart, frames, REEL_FPS) : null
    const presPhoto = asayis && input.presenter?.photo ? await loadImage(input.presenter.photo).catch(() => null) : null
    const presLevel = asayis && input.presenter && spoken && input.voiceWav ? voiceEnvelope(readWav(input.voiceWav), voiceStart, frames, REEL_FPS) : null
    const vidCanvas = createCanvas(REEL_W, REEL_H)
    const vctx = vidCanvas.getContext('2d')
    const vidData = vctx.createImageData(REEL_W, REEL_H)
    let haveVid = false
    const { canvas, ctx } = newCanvas()
    const renderStart = Date.now()

    for (let i = 0; i < frames; i++) {
      // REELS-14: give up early (not after 13 min) when the render cannot finish in time
      if (opts.budgetMs && i === BUDGET_PROBE_FRAMES) {
        const projected = projectRenderMs(Date.now() - renderStart, i, frames)
        if (projected > opts.budgetMs) {
          enc.abort()
          await vid?.return(undefined)
          throw new RenderBudgetError(projected)
        }
      }
      const t = i / REEL_FPS
      const p = clamp01(t / Math.max(1, endStart))
      if (vid) {
        const nx = await vid.next()
        if (!nx.done) {
          vidData.data.set(nx.value)
          vctx.putImageData(vidData, 0, 0)
          haveVid = true
        }
      }
      if (haveVid) ctx.drawImage(vidCanvas, 0, 0)
      else if (slides.length) {
        const idx = Math.min(nSlides - 1, Math.floor(Math.min(t, endStart - 0.001) / slideLen))
        const local = clamp01((t - idx * slideLen) / slideLen)
        const fadeIn = idx + 1 < nSlides ? span(t, (idx + 1) * slideLen - trS, (idx + 1) * slideLen) : 0
        if (styled && slideTr === 'push' && fadeIn > 0) {
          // itme: eski foto sola kayar, yenisi sağdan girer
          const e = fadeIn * fadeIn * (3 - 2 * fadeIn)
          ctx.save()
          ctx.translate(-REEL_W * e, 0)
          drawSlide(ctx, slides[idx]!, local)
          ctx.restore()
          ctx.save()
          ctx.translate(REEL_W * (1 - e), 0)
          drawSlide(ctx, slides[idx + 1]!, 0)
          ctx.restore()
        } else if (styled && slideTr === 'punch' && fadeIn > 0) {
          // yakınlaşarak geçiş + beyaz flaş
          if (fadeIn < 0.5) drawSlide(ctx, slides[idx]!, local + fadeIn)
          else {
            const z = 1.18 - 0.18 * (fadeIn - 0.5) * 2
            ctx.save()
            ctx.translate(REEL_W / 2, REEL_H / 2)
            ctx.scale(z, z)
            ctx.translate(-REEL_W / 2, -REEL_H / 2)
            drawSlide(ctx, slides[idx + 1]!, 0)
            ctx.restore()
          }
          // beyaz flaş kaldırıldı (10 Ara): yanıp sönme rahatsız ediyordu; geçiş yalnız yakınlaşma
        } else {
          drawSlide(ctx, slides[idx]!, local)
          // cross-fade into the next photo
          if (fadeIn > 0) {
            ctx.save()
            ctx.globalAlpha *= fadeIn
            drawSlide(ctx, slides[idx + 1]!, 0)
            ctx.restore()
          }
        }
      }
      else brandBackground(ctx, brand, t, p, accent, input.category)

      if (cs) {
        drawCustomStyle(ctx, {
          t,
          style: 'ozel',
          headline: input.headline,
          category: input.category,
          place: input.place ?? null,
          dateLabel: input.dateLabel ?? null,
          breaking: !!input.breaking,
          sensitive: !!input.sensitive,
          headOut: textOut,
          textOut,
          chunks: nsChunks,
          mark: brand.sig && !brand.sig.name ? null : brand.mark,
          landscape,
          hasMedia: haveVid || slides.length > 0,
          pal: extraPalette(input.category, !!input.breaking, !!input.sensitive),
        }, cs)
        ctx.fillStyle = 'rgba(255,255,255,0.18)'
        ctx.fillRect(0, 0, REEL_W, 5)
        ctx.fillStyle = input.breaking ? RED : accent
        ctx.fillRect(0, 0, REEL_W * clamp01(t / endStart), 5)
        if (aiVoice) drawAiVoiceBadge(ctx, 1 - span(t, endStart - 0.3, endStart))
        drawBrandWatermark(ctx, t, endStart, brand)
        endCard(ctx, brand, t - endStart, outro)
        await enc.frame(canvas.data())
        continue
      }
      if (kDef && kalF && kLayout && (!uniDef || haveVid || slides.length > 0)) {
        drawKalip(ctx, {
          t,
          style: 'kalip',
          headline: input.headline,
          category: input.category,
          place: input.place ?? null,
          dateLabel: input.dateLabel ?? null,
          breaking: !!input.breaking,
          sensitive: !!input.sensitive,
          headOut: textOut,
          textOut,
          chunks: nsChunks,
          mark: brand.sig && !brand.sig.name ? null : brand.mark,
          landscape,
          hasMedia: haveVid || slides.length > 0,
          pal: extraPalette(input.category, !!input.breaking, !!input.sensitive),
          def: kDef,
          layout: kLayout,
          kf: kalF,
          photos: kSlideImgs,
          mediaH: kMediaH,
          mediaTop: kMediaTop,
          sign: brand.sig ? brand.sig.name : 'NaHaber',
          presenter: input.presenter ? { name: input.presenter.name, title: input.presenter.title ?? null, photo: kPresPhoto, level: kPresLevel?.[i] ?? 0 } : null,
        })
        ctx.fillStyle = 'rgba(255,255,255,0.18)'
        ctx.fillRect(0, 0, REEL_W, 5)
        ctx.fillStyle = input.breaking ? RED : accent
        ctx.fillRect(0, 0, REEL_W * clamp01(t / endStart), 5)
        if (aiVoice) drawAiVoiceBadge(ctx, 1 - span(t, endStart - 0.3, endStart))
        drawBrandWatermark(ctx, t, endStart, brand)
        if (kLayout === 'net') {
          drawNetEnd(ctx, t - endStart, { sign: brand.sig ? brand.sig.name : 'NaHaber', category: input.category, url: brand.sig ? (brand.sig.handle ? `@${brand.sig.handle}` : null) : 'nahaber.com' })
        } else endCard(ctx, brand, t - endStart, outro)
        await enc.frame(canvas.data())
        continue
      }
      if (xs) {
        drawExtraStyle(ctx, {
          t,
          style: xs,
          headline: input.headline,
          category: input.category,
          place: input.place ?? null,
          dateLabel: input.dateLabel ?? null,
          breaking: !!input.breaking,
          sensitive: !!input.sensitive,
          accent: input.breaking ? RED : accent,
          headOut: extraHeadStays(xs) ? textOut : headOutAt,
          textOut,
          chunks: nsChunks,
          mark: brand.sig && !brand.sig.name ? null : brand.mark,
          landscape,
          hasMedia: haveVid || slides.length > 0,
          pal: xPal!,
          ...(asayis
            ? { facts, kultur: kFacts, dunya: dFacts, turizm: tFacts, photos: xs === 'polaroid' && slides.length > 1 ? slides.map((s) => s.img) : null, presenter: input.presenter ? { name: input.presenter.name, title: input.presenter.title ?? null, photo: presPhoto, level: presLevel?.[i] ?? 0 } : null }
            : {}),
        })
        ctx.fillStyle = 'rgba(255,255,255,0.18)'
        ctx.fillRect(0, 0, REEL_W, 5)
        ctx.fillStyle = input.breaking ? RED : accent
        ctx.fillRect(0, 0, REEL_W * clamp01(t / endStart), 5)
        if (aiVoice) drawAiVoiceBadge(ctx, 1 - span(t, endStart - 0.3, endStart))
        drawBrandWatermark(ctx, t, endStart, brand)
        endCard(ctx, brand, t - endStart, outro)
        await enc.frame(canvas.data())
        continue
      }
      if (ns) {
        drawNewsStyle(ctx, {
          t,
          style: ns,
          headline: input.headline,
          category: input.category,
          place: input.place ?? null,
          dateLabel: input.dateLabel ?? null,
          breaking: !!input.breaking,
          sensitive: !!input.sensitive,
          accent: input.breaking ? RED : accent,
          // Akış / Vurgu: başlık en çok ~3,5 sn (konuşma başladıktan sonra); Gazete: başlık kutusu kalır
          headOut: ns === 'gazete' ? textOut : headOutAt,
          textOut,
          chunks: nsChunks,
          mark: brand.sig && !brand.sig.name ? null : brand.mark,
        })
        ctx.fillStyle = 'rgba(255,255,255,0.18)'
        ctx.fillRect(0, 0, REEL_W, 5)
        ctx.fillStyle = input.breaking ? RED : accent
        ctx.fillRect(0, 0, REEL_W * clamp01(t / endStart), 5)
        if (aiVoice) drawAiVoiceBadge(ctx, 1 - span(t, endStart - 0.3, endStart))
        drawBrandWatermark(ctx, t, endStart, brand)
        endCard(ctx, brand, t - endStart, outro)
        await enc.frame(canvas.data())
        continue
      }
      if (clean) {
        if (watermark && t < endStart) drawWatermark(ctx, watermark, t)
        if (aiVoice) drawAiVoiceBadge(ctx, 1 - span(t, endStart - 0.3, endStart))
        drawBrandWatermark(ctx, t, endStart, brand)
        endCard(ctx, brand, t - endStart, outro)
        await enc.frame(canvas.data())
        continue
      }
      // bottom fade (lighter while the story's own video plays with sound)
      const textK = 1 - span(t, textOut, textOut + 0.5)
      // REELS-16: «intro» clears the fade completely with the headline (clean original video)
      const fadeBase = textStyle === 'intro' ? textK : 1
      const g = ctx.createLinearGradient(0, REEL_H * 0.42, 0, REEL_H)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(0.45, `rgba(0,0,0,${(0.35 + 0.35 * textK) * fadeBase})`)
      g.addColorStop(1, `rgba(0,0,0,${(0.55 + 0.35 * textK) * fadeBase})`)
      ctx.fillStyle = g
      ctx.fillRect(0, REEL_H * 0.42, REEL_W, REEL_H * 0.58)
      const gt = ctx.createLinearGradient(0, 0, 0, PHOTO_TOP + 60)
      gt.addColorStop(0, 'rgba(0,0,0,0.4)')
      gt.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = gt
      ctx.fillRect(0, 0, REEL_W, PHOTO_TOP + 60)

      // logo block top-left
      const lk = span(t, 0.05, 0.45) * (1 - span(t, endStart, endStart + 0.4))
      ctx.save()
      ctx.globalAlpha *= lk
      ctx.translate(-40 * (1 - lk), 0)
      markOnly(ctx, brand, SAFE.x - 30, MARK_Y)
      ctx.restore()

      if (textK > 0) {
        ctx.save()
        ctx.globalAlpha *= textK
        // phase 1: kicker + headline
        // ticker: the headline stays up the whole reel (the band carries the rest)
        const hOut = textStyle === 'ticker' || textStyle === 'intro' ? 1 : 1 - span(t, sumAt - 0.25, sumAt + 0.15)
        if (hOut > 0) {
          ctx.save()
          ctx.globalAlpha *= hOut
          kicker(ctx, cat, right, accent, kickY, span(t, 0.25, 0.75))
          ctx.font = `${HEAD}px ${FONT_XB}`
          ctx.fillStyle = WHITE
          ctx.textBaseline = 'top'
          ctx.shadowColor = 'rgba(0,0,0,0.5)'
          ctx.shadowBlur = 16
          if (textStyle === 'typewriter') typeLines(ctx, head, headY, HEAD_LH, Math.floor((t - 0.45) * TYPE_CPS), t)
          else leftLines(ctx, head, headY, HEAD_LH, head.map((_, k) => span(t, 0.45 + k * 0.14, 0.85 + k * 0.14)))
          ctx.restore()
        }
        // phase 2 (REELS-13): the sentence being spoken, as a caption
        const capNow = caps.length > 1 && t >= sumAt ? caps.reduce((cur, c) => (t >= c.start - 0.05 ? c : cur), caps[0]!) : null
        if (capNow) {
          const ck = span(t, Math.max(sumAt, capNow.start - 0.05), Math.max(sumAt, capNow.start - 0.05) + 0.3)
          const ruleY2 = capNow.y - 34
          ctx.save()
          ctx.globalAlpha *= Math.max(0.0001, ck)
          ctx.fillStyle = RED
          ctx.fillRect(TEXT_X, ruleY2, 160, 5)
          ctx.fillStyle = 'rgba(255,255,255,0.9)'
          ctx.fillRect(TEXT_X + 160, ruleY2 + 1, 360, 3)
          ctx.font = `${capNow.size}px ${FONT_MD}`
          ctx.fillStyle = WHITE
          ctx.textBaseline = 'top'
          ctx.shadowColor = 'rgba(0,0,0,0.6)'
          ctx.shadowBlur = 14
          if (textStyle === 'typewriter') typeLines(ctx, capNow.lines, capNow.y, capNow.lh, Math.floor((t - capNow.start) * capCps(capNow)), t)
          else leftLines(ctx, capNow.lines, capNow.y, capNow.lh, capNow.lines.map(() => 1), 18)
          ctx.restore()
        }
        const sk = capNow || textStyle === 'ticker' || textStyle === 'intro' ? 0 : span(t, sumAt, sumAt + 0.5)
        if (sk > 0) {
          const rw = 520 * sk
          ctx.fillStyle = RED
          ctx.fillRect(TEXT_X, ruleY, Math.min(rw, 160), 5)
          ctx.fillStyle = 'rgba(255,255,255,0.9)'
          ctx.fillRect(TEXT_X + 160, ruleY + 1, Math.max(0, rw - 160), 3)
          ctx.font = `${SUM}px ${FONT_MD}`
          ctx.fillStyle = WHITE
          ctx.textBaseline = 'top'
          ctx.shadowColor = 'rgba(0,0,0,0.5)'
          ctx.shadowBlur = 12
          leftLines(ctx, sum, sumY, SUM_LH, sum.map((_, k) => span(t, sumAt + 0.1 + k * 0.08, sumAt + 0.5 + k * 0.08)), 18)
        }
        ctx.restore()
      }
      // REELS-T1: scrolling news band
      if (SHOW_TICKER && textStyle === 'ticker' && t < endStart + 0.2) {
        tickerBand(ctx, input.breaking ? 'SON DAKİKA' : 'NAHABER', tickerText, t, span(t, 0.3, 0.8) * (1 - span(t, endStart - 0.2, endStart + 0.2)), accent)
      }
      // REELS-T1: the original sound opening (Sahadan / Spor) and no-voice original-sound reels
      if ((mode === 'video_then_voice' && t < voiceStart + 0.4) || (mode === 'video_only' && t < 4)) {
        const k = span(t, 0.2, 0.6) * (1 - span(t, mode === 'video_only' ? 3.4 : voiceStart - 0.2, mode === 'video_only' ? 4 : voiceStart + 0.4))
        soundPill(ctx, 'ORİJİNAL SES', k, SAFE.top + 124)
      }
      // the story's own sound: small label
      if (mode === 'voice_then_video' && videoAudio && t >= textOut && t < endStart) {
        const k = span(t, textOut + 0.2, textOut + 0.6) * (1 - span(t, endStart - 0.3, endStart))
        ctx.save()
        ctx.globalAlpha *= k
        ctx.font = `30px ${FONT_XB}`
        const lbl = 'HABERİN VİDEOSU'
        const w = ctx.measureText(lbl).width + 76
        ctx.fillStyle = RED
        roundRectPath(ctx, SAFE.x, SAFE.bottom - 70, w, 60, 8)
        ctx.fill()
        ctx.fillStyle = WHITE
        // speaker glyph
        ctx.beginPath()
        ctx.moveTo(SAFE.x + 18, SAFE.bottom - 48)
        ctx.lineTo(SAFE.x + 28, SAFE.bottom - 48)
        ctx.lineTo(SAFE.x + 40, SAFE.bottom - 58)
        ctx.lineTo(SAFE.x + 40, SAFE.bottom - 22)
        ctx.lineTo(SAFE.x + 28, SAFE.bottom - 32)
        ctx.lineTo(SAFE.x + 18, SAFE.bottom - 32)
        ctx.closePath()
        ctx.fill()
        ctx.textBaseline = 'middle'
        ctx.fillText(lbl, SAFE.x + 56, SAFE.bottom - 39)
        ctx.restore()
      }
      // progress (thin, top)
      ctx.fillStyle = 'rgba(255,255,255,0.2)'
      ctx.fillRect(0, 0, REEL_W, 6)
      ctx.fillStyle = RED
      ctx.fillRect(0, 0, REEL_W * clamp01(t / endStart), 6)
      if (aiVoice) drawAiVoiceBadge(ctx, 1 - span(t, endStart - 0.3, endStart))
      drawBrandWatermark(ctx, t, endStart, brand)
      endCard(ctx, brand, t - endStart, outro)
      await enc.frame(canvas.data())
    }
    await enc.finish()
    return { mp4: await fs.readFile(outPath), seconds: total, timeline: tl }
  } finally {
    customBox = null
    kArea = null
    await fs.rm(work, { recursive: true, force: true }).catch(() => {})
  }
}

