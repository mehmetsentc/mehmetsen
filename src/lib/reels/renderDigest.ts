import 'server-only'
import { fullStoryCta, isPublicSiteClosed } from '@/lib/siteMode'

/**
 * REELS — «Günün Öne Çıkanları»: several stories (2–7) in one NaHaber reel.
 *   title card (list of today's headlines) → one segment per story (number badge,
 *   category tag, headline, own voice line) with soft cross-fades → end card.
 * Story-style segmented progress bar on top; one theme music bed under all.
 */
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createCanvas, loadImage, type Image, type SKRSContext2D } from '@napi-rs/canvas'
import { DEVELOPMENT_MAX } from './developmentStory'
import { captionPages } from './digestNarration'
import { STORY_LEAD, STORY_TAIL, chimeClip, storyTransitionFx } from './digestTransition'
import { REEL_FPS, REEL_W, wrapLines } from './timeline'
import { audioFilterGraph, readWav, writeWav, type Pcm } from './audio'
import { drawBrandWatermark } from './montageLayouts'
import {
  FONT_MD, FONT_XB, MUTED, NAVY, NAVY2, RED, SAFE, STYLE_ACCENT, TICKER_Y, WHITE,
  INTRO_SECONDS, OUTRO_SECONDS, audioDir, bands, bedPath, brandBackground, categoryTag, clamp01, drawCover, endCard,
  ensureFonts, header, introOverlay, legibility, loadBrand, newCanvas, presenterCard, progressBar, resolveFfmpegPath,
  roundRectPath, slantPath, span, spawnEncoder, ticker, voiceEnvelope, brandWord, brandWordWidth, signatureBrand,
  type Brand, type VideoSignature, type ReelIntro, type ReelMedia, type ReelMusic, type ReelOutro, type ReelPresenter, type ReelStyle,
} from './reelTheme'

export type DigestTransition = 'fade' | 'slide' | 'number'
export const DIGEST_TRANSITIONS: DigestTransition[] = ['fade', 'slide', 'number']

export type DigestItem = {
  headline: string
  category: string
  style?: ReelStyle
  place?: string | null
  media: ReelMedia
  /** PCM16 WAV voice line for this story. */
  voiceWav: Buffer
  /** Okunan metin: başlıktan sonra ekranda sayfa sayfa akar. */
  text?: string
  /** GELİŞME HABERİ: sıra numarasının yerine yazılan saat («14.20», «1 Ocak 23.40») */
  time?: string
}

export type DigestInput = {
  title?: string // default «GÜNÜN ÖNE ÇIKANLARI»
  dateLabel: string
  /** Üst şeritte sayının yanındaki sözcük (varsayılan «HABER») */
  unit?: string
  items: DigestItem[]
  /** Voice for the title card («NaHaber'de günün öne çıkanları.») */
  introVoiceWav: Buffer
  /** Voice for the end card («Haberlerin tamamı nahaber.com'da.») */
  outroVoiceWav: Buffer
  music?: ReelMusic
  /** Müzik deposundan seçilen parça (yerel dosya); hazır müziğin yerine çalar. */
  musicFile?: string | null
  musicVolume?: number
  /** 'list' = title card with the numbered list (default); others add that intro before it. */
  intro?: ReelIntro | 'list'
  transition?: DigestTransition
  outro?: ReelOutro
  presenter?: ReelPresenter | null
  /** İmza: NaHaber (varsayılan) · imzasız · özel ad */
  signature?: VideoSignature | null
}

export type DigestResult = { mp4: Buffer; seconds: number }

const XFADE = 0.35
const HEAD_SIZE = 74
const HEAD_LH = 88
/** Başlık bu kadar kalır, sonra yerini okunan metin alır. */
const HEAD_HOLD = 4
const CAP_SIZE = 58
const CAP_LH = 76
const CAP_LINES = 4
const PHOTOS_MAX = 4
/** Bir fotoğraf en az bu kadar kalır (saniye). */
const PHOTO_MIN = 6

type Scene = { kind: 'title' | 'item' | 'end'; start: number; dur: number; voiceAt: number; index: number }

function mixVoice(dst: Float32Array, sr: number, clip: Pcm, at: number): void {
  // simple linear resample to sr
  const ratio = clip.sampleRate / sr
  const start = Math.round(at * sr)
  const n = Math.floor(clip.data.length / ratio)
  for (let i = 0; i < n; i++) {
    const j = start + i
    if (j >= dst.length) break
    const x = i * ratio
    const a = Math.floor(x)
    const f = x - a
    dst[j]! += (clip.data[a] ?? 0) * (1 - f) + (clip.data[a + 1] ?? 0) * f
  }
}

export async function renderDigest(input: DigestInput, opts: { root?: string } = {}): Promise<DigestResult> {
  const root = opts.root ?? process.cwd()
  if (input.items.length < 2 || input.items.length > DEVELOPMENT_MAX) throw new Error(`reels: digest needs 2–${DEVELOPMENT_MAX} stories`)
  ensureFonts(root)
  const ffmpeg = await resolveFfmpegPath()
  const brand = await signatureBrand(await loadBrand(root), input.signature)
  const title = (input.title ?? 'GÜNÜN ÖNE ÇIKANLARI').toLocaleUpperCase('tr-TR')
  const work = await fs.mkdtemp(path.join(os.tmpdir(), 'digest-'))
  try {
    // ---- timeline
    const v0 = readWav(input.introVoiceWav)
    const vEnd = readWav(input.outroVoiceWav)
    const vItems = input.items.map((it) => readWav(it.voiceWav))
    const sec = (p: Pcm) => p.data.length / p.sampleRate
    const scenes: Scene[] = []
    let cur = 0
    const introKind: ReelIntro | 'list' = input.intro ?? 'list'
    const introS = introKind === 'list' ? 0 : INTRO_SECONDS[introKind]
    const transition: DigestTransition = input.transition ?? 'fade'
    const outroKind: ReelOutro = input.outro ?? 'mini'
    const titleDur = introS + Math.max(3.4, 0.45 + sec(v0) + 1.4)
    scenes.push({ kind: 'title', start: 0, dur: titleDur, voiceAt: introS + 0.45, index: -1 })
    cur = titleDur
    vItems.forEach((v, i) => {
      const dur = STORY_LEAD + sec(v) + STORY_TAIL
      scenes.push({ kind: 'item', start: cur - XFADE, dur: dur + XFADE, voiceAt: cur + STORY_LEAD, index: i })
      cur += dur
    })
    const endDur = Math.max(OUTRO_SECONDS[outroKind] + 0.7, 0.35 + sec(vEnd) + 1.0)
    scenes.push({ kind: 'end', start: cur - XFADE, dur: endDur + XFADE, voiceAt: cur + 0.2, index: -1 })
    const total = cur + endDur
    const frames = Math.ceil(total * REEL_FPS)

    // ---- audio: one voice track with every line at its slot
    const SR = 24000
    const voice = new Float32Array(Math.ceil(total * SR))
    mixVoice(voice, SR, v0, scenes[0]!.voiceAt)
    scenes.filter((s) => s.kind === 'item').forEach((s) => mixVoice(voice, SR, vItems[s.index]!, s.voiceAt))
    mixVoice(voice, SR, vEnd, scenes[scenes.length - 1]!.voiceAt)
    const adir = audioDir(root)
    const load = async (f: string) => readWav(await fs.readFile(path.join(adir, f)))
    const intro = await load(`intro-${introKind === 'list' ? 'soft' : introKind}.wav`)
    const outro = await load(outroKind === 'follow' ? 'outro-follow.wav' : outroKind === 'short' ? 'outro-short.wav' : 'outro-soft.wav')
    const whoosh = await load('whoosh-up.wav')
    const fall = await load('whoosh-down.wav')
    const fxSr = intro.sampleRate
    const fx = new Float32Array(Math.ceil(total * fxSr))
    const put = (clip: Pcm, at: number, g: number) => {
      const s0 = Math.round(at * fxSr)
      for (let i = 0; i < clip.data.length && s0 + i < fx.length; i++) if (s0 + i >= 0) fx[s0 + i]! += clip.data[i]! * g
    }
    put(intro, 0, 0.8)
    scenes.filter((s) => s.kind === 'item').forEach((s) => {
      for (const c of storyTransitionFx(transition, s.start + XFADE)) put(c.clip === 'rise' ? whoosh : c.clip === 'fall' ? fall : chimeClip(fxSr, s.index), c.at, c.gain)
    })
    put(outro, scenes[scenes.length - 1]!.start + XFADE * 0.5, 0.8)
    const voicePath = path.join(work, 'voice.wav')
    const fxPath = path.join(work, 'fx.wav')
    const outPath = path.join(work, 'digest.mp4')
    await fs.writeFile(voicePath, writeWav({ sampleRate: SR, data: voice }))
    await fs.writeFile(fxPath, writeWav({ sampleRate: fxSr, data: fx }))

    const music = input.music === 'none' ? null : !input.music || input.music === 'auto' ? 'modern' : input.music
    const presenterPhoto = input.presenter?.photo ? await loadImage(input.presenter.photo).catch(() => null) : null
    const level = input.presenter ? voiceEnvelope({ sampleRate: SR, data: voice }, 0, frames, REEL_FPS) : null

    // ---- media
    const images: Image[][] = []
    for (const it of input.items) {
      const set: Image[] = []
      if (it.media.kind === 'image') {
        set.push(await loadImage(it.media.data))
        // uzun anlatımda haberin öbür fotoğrafları da gösterilir; okunamayan fotoğraf atlanır
        const room = Math.min(PHOTOS_MAX, Math.floor(sec(vItems[images.length]!) / PHOTO_MIN))
        for (const b of (it.media.more ?? []).slice(0, Math.max(0, room - 1))) {
          const extra = await loadImage(b).catch(() => null)
          if (extra) set.push(extra)
        }
      }
      images.push(set)
    }

    // ---- layout per item (measured once)
    const m = createCanvas(10, 10).getContext('2d')
    m.font = `${HEAD_SIZE}px ${FONT_XB}`
    const itemLines = input.items.map((it) => wrapLines((s) => m.measureText(s).width, it.headline, REEL_W - (SAFE.x + 20) - SAFE.right, 4))
    m.font = `${CAP_SIZE}px ${FONT_XB}`
    const itemPages = input.items.map((it, i) => (it.text ? captionPages(it.text, (s) => wrapLines((x) => m.measureText(x).width, s, REEL_W - (SAFE.x + 20) - SAFE.right), sec(vItems[i]!), CAP_LINES) : []))
    m.font = `36px ${FONT_MD}`
    // GELİŞME HABERİ: listede sıra numarası yerine saat; kutu en uzun saate göre genişler
    const timed = input.items.some((it) => it.time)
    const listStep = Math.min(150, Math.floor((SAFE.bottom - 790) / Math.max(1, input.items.length)))
    const listBox = Math.min(84, listStep - 12)
    const listFont = Math.round((timed ? 34 : 48) * (listBox / 84) ** 0.5)
    m.font = `${listFont}px ${FONT_XB}`
    const listBoxW = timed ? Math.max(84, ...input.items.map((it) => Math.ceil(m.measureText(it.time ?? '').width) + 28)) : 84
    m.font = `36px ${FONT_MD}`
    // başlık iki satıra kadar açılır; sıkışık listede yazı, iki satır adıma sığacak kadar küçülür
    const listRoomy = listStep >= 130 // kategori + iki satır başlık sığar
    let listTextSize = listRoomy ? 36 : Math.min(36, Math.floor((listStep - 2) / 2.2))
    const listWrap = (size: number, max?: number) => {
      m.font = `${size}px ${FONT_MD}`
      return input.items.map((it) => wrapLines((s) => m.measureText(s).width, it.headline, REEL_W - 126 - listBoxW - SAFE.x, max))
    }
    // iki satıra sığmayan başlık varsa önce yazı küçülür, yine sığmazsa «…» ile kesilir
    while (listTextSize > 28 && listWrap(listTextSize).some((x) => x.length > 2)) listTextSize--
    const listTextLH = Math.round(listTextSize * (listRoomy ? 1.15 : 1.08))
    const listLines = listWrap(listTextSize, 2)

    const enc = spawnEncoder(ffmpeg, {
      voice: voicePath, bed: input.musicFile ?? bedPath(root, music), fx: fxPath,
      filter: audioFilterGraph(0, input.musicFile ? input.musicVolume ?? 0.9 : music ? 0.9 : 0, { total }), total, out: outPath,
    })
    const { canvas, ctx } = newCanvas()
    const n = input.items.length
    const tickerText = brand.sig ? `${title}  •  ${input.dateLabel}  •  ${brand.sig.name ? `${brand.sig.name}  •  ` : ''}` : `${title}  •  ${input.dateLabel}  •  ${isPublicSiteClosed() ? '' : 'Haberlerin tamamı nahaber.com’da  •  '}`

    const drawTitle = (c: SKRSContext2D, lt: number) => {
      const g = c.createLinearGradient(0, 0, 0, 1920)
      g.addColorStop(0, NAVY2)
      g.addColorStop(1, NAVY)
      c.fillStyle = g
      c.fillRect(0, 0, REEL_W, 1920)
      bands(c, lt, 0.7)
      const k = span(lt, 0.0, 0.5)
      c.save()
      c.globalAlpha *= k
      c.drawImage(brand.tile, (REEL_W - 140) / 2, SAFE.top + 10, 140, 140)
      c.restore()
      const ww = brandWordWidth(c, brand, 64)
      brandWord(c, brand, (REEL_W - ww) / 2, SAFE.top + 170, 64, span(lt, 0.15, 0.55))
      // title tag
      const tk = span(lt, 0.3, 0.75)
      c.font = `54px ${FONT_XB}`
      // uzun başlık (en çok 40 karakter) kenarlara taşmaz
      c.font = `${Math.min(54, Math.floor((54 * (REEL_W - 200)) / c.measureText(title).width))}px ${FONT_XB}`
      const tw = c.measureText(title).width
      c.save()
      c.globalAlpha *= tk
      c.fillStyle = RED
      slantPath(c, (REEL_W - tw) / 2 - 40, 560, tw + 60, 92, 20)
      c.fill()
      c.fillStyle = WHITE
      c.textBaseline = 'middle'
      c.fillText(title, (REEL_W - tw) / 2, 608)
      c.font = `36px ${FONT_MD}`
      c.fillStyle = MUTED
      const dl = input.dateLabel
      c.fillText(dl, (REEL_W - c.measureText(dl).width) / 2, 700)
      c.restore()
      // numbered list
      listLines.forEach((lines, i) => {
        const a = span(lt, 0.7 + i * 0.18, 1.0 + i * 0.18)
        // list stays above the Instagram caption area (SAFE.bottom)
        const y = 790 + i * listStep
        c.save()
        c.globalAlpha *= a
        c.translate(60 * (1 - a), 0)
        const acc = STYLE_ACCENT[input.items[i]!.style ?? 'haber']
        c.fillStyle = acc
        roundRectPath(c, SAFE.x, y, listBoxW, listBox, 18 * (listBox / 84))
        c.fill()
        c.font = `${listFont}px ${FONT_XB}`
        c.fillStyle = WHITE
        c.textBaseline = 'middle'
        const ns = timed ? input.items[i]!.time || '•' : String(i + 1)
        c.fillText(ns, SAFE.x + listBoxW / 2 - c.measureText(ns).width / 2, y + listBox / 2 + 2)
        const tx = SAFE.x + listBoxW + 26
        // sıkışık listede kategori satırı sığmaz; başlık kutuyla ortalanır
        if (listRoomy) {
          c.font = `26px ${FONT_XB}`
          c.fillStyle = MUTED
          c.textBaseline = 'top'
          c.fillText(input.items[i]!.category.toLocaleUpperCase('tr-TR'), tx, y + 2)
        }
        c.font = `${listTextSize}px ${FONT_MD}`
        c.fillStyle = WHITE
        lines.forEach((line, k) => c.fillText(line, tx, listRoomy ? y + 38 + k * listTextLH : y + listBox / 2 + 2 + (k - (lines.length - 1) / 2) * listTextLH))
        c.restore()
      })
    }

    const drawItem = (c: SKRSContext2D, idx: number, lt: number, dur: number, t: number) => {
      const it = input.items[idx]!
      const style = it.style ?? 'haber'
      const accent = STYLE_ACCENT[style]
      const p = clamp01(lt / dur)
      const photos = images[idx]!
      if (photos.length) {
        const slot = dur / photos.length
        const k = Math.min(photos.length - 1, Math.floor(lt / slot))
        const zoom = (j: number) => 1.06 + 0.08 * clamp01((lt - j * slot) / slot)
        const fade = k > 0 ? clamp01((lt - k * slot) / 0.5) : 1
        if (fade < 1) drawCover(c, photos[k - 1]!, 0, 0, REEL_W, 1920, zoom(k - 1), 0.5, 0.45)
        c.save()
        c.globalAlpha *= fade
        drawCover(c, photos[k]!, 0, 0, REEL_W, 1920, zoom(k), 0.5, 0.45)
        c.restore()
      }
      else brandBackground(c, brand, t, p, accent, it.category)
      const lines = itemLines[idx]!
      const pages = itemPages[idx]!
      const headY = Math.min(1260, TICKER_Y - 70 - Math.max(lines.length * HEAD_LH, pages.length ? CAP_LINES * CAP_LH : 0))
      const voiceT = lt - XFADE - STORY_LEAD
      // başlık, HEAD_HOLD'dan sonraki ilk sayfada yerini okunan metne bırakır
      const firstPage = pages.find((x) => x.from >= HEAD_HOLD)
      const page = firstPage && voiceT >= firstPage.from ? pages.find((x) => voiceT < x.to) ?? pages[pages.length - 1]! : null
      const tagY = headY - 92
      const numY = tagY - 170
      legibility(c, numY + 40)
      progressBar(c, 0, n, idx, (lt - XFADE) / (dur - XFADE))
      header(c, brand, SAFE.top, `${n} ${input.unit ?? 'HABER'} • ${input.dateLabel.toLocaleUpperCase('tr-TR')}`, false)
      // number badge
      const bk = span(lt, XFADE * 0.6, XFADE + 0.4)
      c.save()
      c.globalAlpha *= bk
      // gelişme haberinde rozet saati, yanındaki küçük yazı sırayı gösterir
      const ns = it.time || String(idx + 1)
      c.font = `${it.time && it.time.length > 5 ? 64 : 92}px ${FONT_XB}`
      const bw = it.time ? Math.ceil(c.measureText(ns).width) + 56 : 132
      c.fillStyle = WHITE
      roundRectPath(c, SAFE.x - 12, numY + 20 * (1 - bk), bw, 132, 26)
      c.fill()
      c.fillStyle = NAVY
      c.textBaseline = 'middle'
      c.fillText(ns, SAFE.x - 12 + bw / 2 - c.measureText(ns).width / 2, numY + 70 + 20 * (1 - bk))
      c.font = `44px ${FONT_XB}`
      c.fillStyle = MUTED
      c.fillText(it.time ? `${idx + 1} / ${n}` : `/ ${n}`, SAFE.x + bw + 8, numY + 72)
      c.restore()
      categoryTag(c, it.category.toLocaleUpperCase('tr-TR'), SAFE.x - 12, tagY, 62, accent, span(lt, XFADE * 0.8, XFADE + 0.45), t)
      if (it.place) {
        c.font = `30px ${FONT_XB}`
        c.fillStyle = MUTED
        c.textBaseline = 'middle'
        const pl = it.place.toLocaleUpperCase('tr-TR')
        c.save()
        c.globalAlpha *= span(lt, XFADE + 0.2, XFADE + 0.6)
        c.fillText(pl, REEL_W - SAFE.right - c.measureText(pl).width, tagY + 33)
        c.restore()
      }
      // headline: lines rise in one by one
      c.fillStyle = RED
      c.fillRect(SAFE.x - 12, headY + 6, 12, (page ? page.lines.length * CAP_LH : lines.length * HEAD_LH - 14) * span(lt, XFADE + 0.1, XFADE + 0.5))
      c.font = `${page ? CAP_SIZE : HEAD_SIZE}px ${FONT_XB}`
      c.textBaseline = 'top'
      ;(page ? page.lines : lines).forEach((line, k) => {
        const a = page ? span(voiceT, page.from, page.from + 0.2) : span(lt, XFADE + 0.15 + k * 0.12, XFADE + 0.55 + k * 0.12)
        c.save()
        c.globalAlpha *= a
        c.fillStyle = WHITE
        c.shadowColor = 'rgba(0,0,0,0.35)'
        c.shadowBlur = 12
        c.fillText(line, SAFE.x + 20, headY + k * (page ? CAP_LH : HEAD_LH) + 30 * (1 - a))
        c.restore()
      })
      ticker(c, brand, tickerText, t, 1)
    }

    for (let f = 0; f < frames; f++) {
      const t = f / REEL_FPS
      const active = scenes.filter((s) => t >= s.start && t < s.start + s.dur)
      for (let a = 0; a < active.length; a++) {
        const s = active[a]!
        const lt = t - s.start
        ctx.save()
        // «Kaydır»: çıkan haber sola itilir, gelen haber onu tamamlar
        const next = active[a + 1]
        if (transition === 'slide' && next?.kind === 'item') ctx.translate(-REEL_W * span(t - next.start, 0, XFADE), 0)
        // incoming scene: fade (default), slide in from the right, or a number card
        if (a > 0) {
          const k = clamp01(lt / XFADE)
          if (transition === 'slide' && s.kind === 'item') ctx.translate(REEL_W * (1 - span(lt, 0, XFADE)), 0)
          else ctx.globalAlpha = k
        }
        if (s.kind === 'title') {
          drawTitle(ctx, Math.max(0, lt - introS))
          if (introKind !== 'list') introOverlay(ctx, brand, introKind, lt)
        } else if (s.kind === 'item') drawItem(ctx, s.index, lt, s.dur, t)
        else endCard(ctx, brand as Brand, 'soft', lt - XFADE, t, brand.sig ? 'Takipte kalın' : fullStoryCta(true), outroKind)
        ctx.restore()
        // «Yumuşak geçiş»: ses yükselirken marka şeridi ekranı süpürür, altında haber değişir
        if (transition === 'fade' && s.kind === 'item' && lt < XFADE + 0.25) {
          const x = -700 + (REEL_W + 1400) * (lt / (XFADE + 0.25))
          ctx.save()
          for (const [dx, w, color, alpha] of [[-150, 60, WHITE, 0.35], [-60, 170, STYLE_ACCENT[input.items[s.index]!.style ?? 'haber'], 0.92], [140, 60, NAVY, 0.7]] as const) {
            ctx.globalAlpha = alpha
            ctx.fillStyle = color
            ctx.beginPath()
            ctx.moveTo(x + dx + 260, 0)
            ctx.lineTo(x + dx + w + 260, 0)
            ctx.lineTo(x + dx + w - 260, 1920)
            ctx.lineTo(x + dx - 260, 1920)
            ctx.closePath()
            ctx.fill()
          }
          ctx.restore()
        }
        // number card: a big «2 / 5» flashes over the first half second of each story
        if (transition === 'number' && s.kind === 'item' && lt < XFADE + 0.55) {
          const nk = lt < XFADE ? span(lt, 0, XFADE) : 1 - span(lt, XFADE + 0.25, XFADE + 0.55)
          ctx.save()
          ctx.globalAlpha = nk
          ctx.fillStyle = 'rgba(7,21,48,0.92)'
          ctx.fillRect(0, 0, REEL_W, 1920)
          ctx.font = `260px ${FONT_XB}`
          ctx.fillStyle = WHITE
          ctx.textBaseline = 'middle'
          const ns = String(s.index + 1)
          ctx.fillText(ns, (REEL_W - ctx.measureText(ns).width) / 2, 900)
          ctx.font = `60px ${FONT_XB}`
          ctx.fillStyle = RED
          const of = `/ ${n}`
          ctx.fillText(of, (REEL_W - ctx.measureText(of).width) / 2, 1080)
          ctx.restore()
        }
      }
      const cur0 = active[active.length - 1]
      if (input.presenter && level && cur0 && cur0.kind === 'item') {
        const it = input.items[cur0.index]!
        presenterCard(ctx, input.presenter, presenterPhoto, STYLE_ACCENT[it.style ?? 'haber'], SAFE.x, SAFE.top + 130, level[f] ?? 0, span(t - cur0.start, XFADE, XFADE + 0.4))
      }
      const endScene = scenes.find((s) => s.kind === 'end')
      if (endScene) drawBrandWatermark(ctx, t, endScene.start + XFADE, brand)
      await enc.frame(canvas)
    }
    await enc.finish()
    return { mp4: await fs.readFile(outPath), seconds: total }
  } finally {
    await fs.rm(work, { recursive: true, force: true }).catch(() => {})
  }
}
