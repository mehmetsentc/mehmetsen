import 'server-only'

/**
 * SKOR VİDEOLARI (10 Ara 2026) — altı toplu skor şablonu, 1080×1920 dikey video.
 *   gunun_sonuclari · hafta_puan (2 sahne) · skor_kartlari (maç başına kart + özet) ·
 *   mac_programi · zirve_yarisi · hafta_istatistik
 * Sahne sırası scoreNarration().scenes ile aynıdır; her sahnenin kendi ses satırı vardır.
 * Kapanış: NaHaber mini kapanış kartı. Müzik + ses düzeni renderDigest ile aynı.
 */
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { loadImage, type Image, type SKRSContext2D } from '@napi-rs/canvas'
import { REEL_FPS, REEL_H, REEL_W } from './timeline'
import { audioFilterGraph, readWav, writeWav, type Pcm } from './audio'
import {
  FONT_BLACK, FONT_MD, FONT_XB, SAFE, audioDir, bedPath, brandWord, brandWordWidth, clamp01, endCard, ensureFonts, loadBrand, newCanvas,
  resolveFfmpegPath, roundRectPath, signatureBrand, span, spawnEncoder, type Brand, type ReelMusic, type VideoSignature,
} from './reelTheme'
import {
  bigMatchNote, biggestWin, groupByKickoff, isFinished, kickoffHm, shortTeam, standingsWindow, teamCode, teamColor, weekStats, type ScoreMatch, type ScoreVideoData,
} from '@/lib/skor/scoreVideo'
import type { SportsStandingRow } from '@/lib/skor/types'
import { drawBrandWatermark } from './montageLayouts'

export type ScoreRenderInput = {
  data: ScoreVideoData
  introVoiceWav: Buffer
  /** sahne başına bir ses (scoreNarration().scenes sırası) */
  sceneVoiceWavs: Buffer[]
  outroVoiceWav: Buffer
  music?: ReelMusic
  /** Müzik deposundan seçilen parça (yerel dosya); hazır müziğin yerine çalar. */
  musicFile?: string | null
  musicVolume?: number
  signature?: VideoSignature | null
  /** takım adı → logo (PNG/JPEG/SVG baytları); yoksa baş harf rozeti */
  logos?: Record<string, Buffer>
}

export type ScoreRenderResult = { mp4: Buffer; seconds: number }

const XFADE = 0.35
const YELLOW = '#FFD21F'
const INK = '#141414'
const W = REEL_W
const X0 = SAFE.x
const X1 = REEL_W - SAFE.x

/** Sahne başına en kısa süre (animasyonların bitmesi için). */
function minSceneSeconds(tpl: ScoreVideoData['template'], i: number, n: number): number {
  switch (tpl) {
    case 'skor_kartlari':
      return i === n - 1 ? 3.2 : 2.6
    case 'gunun_sonuclari':
    case 'mac_programi':
      return 6
    case 'hafta_puan':
      return i === 0 ? 4.5 : 6
    default:
      return 5.5
  }
}

type Scene = { kind: 'main' | 'end'; start: number; dur: number; index: number }

function mixVoice(dst: Float32Array, sr: number, clip: Pcm, at: number): void {
  const ratio = clip.sampleRate / sr
  const start = Math.round(at * sr)
  const n = Math.floor(clip.data.length / ratio)
  for (let i = 0; i < n; i++) {
    const j = start + i
    if (j >= dst.length || j < 0) continue
    const x = i * ratio
    const a = Math.floor(x)
    const f = x - a
    dst[j]! += (clip.data[a] ?? 0) * (1 - f) + (clip.data[a + 1] ?? 0) * f
  }
}

// ---------------------------------------------------------------- küçük çizim yardımcıları

function text(c: SKRSContext2D, s: string, x: number, y: number, size: number, font: string, color: string, align: 'left' | 'center' | 'right' = 'left', maxW = Infinity): number {
  c.font = `${size}px ${font}`
  let w = c.measureText(s).width
  if (w > maxW) {
    const k = maxW / w
    c.font = `${Math.max(18, Math.floor(size * k))}px ${font}`
    w = c.measureText(s).width
  }
  c.fillStyle = color
  c.textBaseline = 'middle'
  const xx = align === 'left' ? x : align === 'center' ? x - w / 2 : x - w
  c.fillText(s, xx, y)
  return w
}

function fade(c: SKRSContext2D, a: number, dx: number, dy: number, draw: () => void): void {
  if (a <= 0) return
  c.save()
  c.globalAlpha *= clamp01(a)
  c.translate(dx * (1 - a), dy * (1 - a))
  draw()
  c.restore()
}

function badge(c: SKRSContext2D, team: string, logo: Image | null, cx: number, cy: number, r: number, ring = false): void {
  c.save()
  c.beginPath()
  c.arc(cx, cy, r, 0, Math.PI * 2)
  if (logo) {
    c.fillStyle = '#ffffff'
    c.fill()
    const s = r * 1.5
    const k = Math.min(s / logo.width, s / logo.height)
    c.drawImage(logo, cx - (logo.width * k) / 2, cy - (logo.height * k) / 2, logo.width * k, logo.height * k)
  } else {
    c.fillStyle = teamColor(team)
    c.fill()
    const code = teamCode(team)
    text(c, code, cx, cy + r * 0.04, Math.round(r * (code.length > 2 ? 0.62 : 0.78)), FONT_XB, '#ffffff', 'center')
  }
  if (ring) {
    c.beginPath()
    c.arc(cx, cy, r, 0, Math.PI * 2)
    c.lineWidth = Math.max(4, r * 0.08)
    c.strokeStyle = '#ffffff'
    c.stroke()
  }
  c.restore()
}

function brandTop(c: SKRSContext2D, brand: Brand, dark = true): void {
  if (!brand.sig || brand.sig.name) {
    c.drawImage(brand.tile, X0, 96, 72, 72)
    if (dark) brandWord(c, brand, X0 + 88, 112, 40, 1, 360)
    else {
      // açık zemin: kelime işareti beyaz olduğu için koyu bir şerit üstüne yazılır
      c.save()
      c.fillStyle = INK
      roundRectPath(c, X0 + 80, 100, Math.min(300, brandWordWidth(c, brand, 40) + 32), 64, 14)
      c.fill()
      c.restore()
      brandWord(c, brand, X0 + 96, 112, 40, 1, 270)
    }
  }
}

function footer(c: SKRSContext2D, s: string, color: string, a = 1): void {
  fade(c, a, 0, 0, () => text(c, s, X0, SAFE.bottom - 40, 32, FONT_MD, color))
}

const scoreStr = (m: ScoreMatch) => `${m.homeGoals ?? '-'}-${m.awayGoals ?? '-'}`

// ---------------------------------------------------------------- renderer

export async function renderScore(input: ScoreRenderInput, opts: { root?: string } = {}): Promise<ScoreRenderResult> {
  const root = opts.root ?? process.cwd()
  const d = input.data
  const n = input.sceneVoiceWavs.length
  if (n < 1) throw new Error('skor: sahne yok')
  ensureFonts(root)
  const ffmpeg = await resolveFfmpegPath()
  const brand = await signatureBrand(await loadBrand(root), input.signature)
  const url = brand.sig ? (brand.sig.handle ? `@${brand.sig.handle}` : '') : 'nahaber.com/skor'

  const logos = new Map<string, Image>()
  for (const [team, buf] of Object.entries(input.logos ?? {})) {
    const img = await loadImage(buf).catch(() => null)
    if (img && img.width > 4 && img.height > 4) logos.set(team, img)
  }
  const logo = (t: string) => logos.get(t) ?? null

  const work = await fs.mkdtemp(path.join(os.tmpdir(), 'skor-'))
  try {
    // ---- zaman çizelgesi
    const sec = (p: Pcm) => p.data.length / p.sampleRate
    const v0 = readWav(input.introVoiceWav)
    const vEnd = readWav(input.outroVoiceWav)
    const vs = input.sceneVoiceWavs.map((b) => readWav(b))
    const scenes: Scene[] = []
    const voiceAt: number[] = []
    let cur = 0
    for (let i = 0; i < n; i++) {
      const lead = i === 0 ? 0.4 + sec(v0) + 0.25 : 0.25
      const dur = Math.max(minSceneSeconds(d.template, i, n), lead + sec(vs[i]!) + 0.6)
      const start = i === 0 ? 0 : cur - XFADE
      scenes.push({ kind: 'main', start, dur: dur + (i === 0 ? 0 : XFADE), index: i })
      voiceAt.push(cur + lead)
      cur += dur
    }
    const endDur = Math.max(2.1, 0.35 + sec(vEnd) + 0.9)
    scenes.push({ kind: 'end', start: cur - XFADE, dur: endDur + XFADE, index: -1 })
    const total = cur + endDur
    const frames = Math.ceil(total * REEL_FPS)

    // ---- ses
    const SR = 24000
    const voice = new Float32Array(Math.ceil(total * SR))
    mixVoice(voice, SR, v0, 0.4)
    vs.forEach((v, i) => mixVoice(voice, SR, v, voiceAt[i]!))
    mixVoice(voice, SR, vEnd, cur + 0.2)
    const adir = audioDir(root)
    const load = async (f: string) => readWav(await fs.readFile(path.join(adir, f)))
    const intro = await load('intro-soft.wav')
    const outro = await load('outro-soft.wav')
    const whoosh = await load('whoosh-up.wav')
    const click = await load('click.wav').catch(() => whoosh)
    const fxSr = intro.sampleRate
    const fx = new Float32Array(Math.ceil(total * fxSr))
    const put = (clip: Pcm, at: number, g: number) => {
      const r = clip.sampleRate / fxSr
      const s0 = Math.round(at * fxSr)
      for (let i = 0; i * r < clip.data.length && s0 + i < fx.length; i++) if (s0 + i >= 0) fx[s0 + i]! += (clip.data[Math.floor(i * r)] ?? 0) * g
    }
    put(intro, 0, 0.7)
    scenes.slice(1, -1).forEach((s) => put(d.template === 'skor_kartlari' ? click : whoosh, s.start + 0.05, d.template === 'skor_kartlari' ? 0.4 : 0.14))
    put(outro, scenes[scenes.length - 1]!.start + XFADE * 0.5, 0.8)
    const voicePath = path.join(work, 'voice.wav')
    const fxPath = path.join(work, 'fx.wav')
    const outPath = path.join(work, 'skor.mp4')
    await fs.writeFile(voicePath, writeWav({ sampleRate: SR, data: voice }))
    await fs.writeFile(fxPath, writeWav({ sampleRate: fxSr, data: fx }))
    const music = input.music === 'none' ? null : !input.music || input.music === 'auto' ? 'enerjik' : input.music

    const enc = spawnEncoder(ffmpeg, {
      voice: voicePath, bed: input.musicFile ?? bedPath(root, music), fx: fxPath,
      filter: audioFilterGraph(0, input.musicFile ? input.musicVolume ?? 0.9 : music ? 0.9 : 0, { total }), total, out: outPath,
    })
    const { canvas, ctx } = newCanvas()
    const draw = sceneDrawer(d, brand, logo, url, n)

    for (let f = 0; f < frames; f++) {
      const t = f / REEL_FPS
      const active = scenes.filter((s) => t >= s.start && t < s.start + s.dur)
      for (let a = 0; a < active.length; a++) {
        const s = active[a]!
        const lt = t - s.start
        ctx.save()
        if (a > 0) ctx.globalAlpha = clamp01(lt / XFADE)
        if (s.kind === 'main') draw(ctx, s.index, s.index === 0 ? lt : lt - XFADE, s.dur)
        else {
          ctx.fillStyle = '#071530'
          ctx.fillRect(0, 0, W, REEL_H)
          endCard(ctx, brand, 'soft', lt - XFADE, t, brand.sig ? 'Takipte kalın' : 'Tüm skorlar', 'mini')
        }
        ctx.restore()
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

// ---------------------------------------------------------------- şablonlar

type Drawer = (c: SKRSContext2D, scene: number, lt: number, dur: number) => void

function sceneDrawer(d: ScoreVideoData, brand: Brand, logo: (t: string) => Image | null, url: string, n: number): Drawer {
  switch (d.template) {
    case 'gunun_sonuclari':
      return (c, _i, lt) => drawDayResults(c, d, brand, logo, url, lt)
    case 'hafta_puan':
      return (c, i, lt) => (i === 0 ? drawWeekResults(c, d, brand, logo, url, lt) : drawStandings(c, d, brand, logo, url, lt))
    case 'skor_kartlari':
      return (c, i, lt, dur) => (i < n - 1 ? drawScoreCard(c, d, brand, logo, url, i, n, lt, dur) : drawCardsSummary(c, d, brand, url, lt))
    case 'mac_programi':
      return (c, _i, lt) => drawProgram(c, d, brand, logo, url, lt)
    case 'zirve_yarisi':
      return (c, _i, lt) => drawTitleRace(c, d, brand, logo, url, lt)
    case 'hafta_istatistik':
      return (c, _i, lt) => drawWeekStats(c, d, brand, url, lt)
  }
}

const UP = (s: string) => s.toLocaleUpperCase('tr-TR')

function matchRow(c: SKRSContext2D, m: ScoreMatch, logo: (t: string) => Image | null, y: number, h: number, hl: boolean, scoreBg = YELLOW): void {
  if (hl) {
    c.fillStyle = 'rgba(255,210,31,0.13)'
    c.fillRect(0, y, W, h)
  }
  c.fillStyle = 'rgba(255,255,255,0.08)'
  c.fillRect(X0 - 30, y + h - 2, W - 2 * (X0 - 30), 2)
  const cy = y + h / 2
  const r = Math.min(34, h * 0.3)
  const fs = Math.min(38, Math.round(h * 0.34))
  badge(c, m.homeTeam, logo(m.homeTeam), X0 + r, cy, r)
  text(c, shortTeam(m.homeTeam, 14), X0 + 2 * r + 18, cy, fs, FONT_XB, '#ffffff', 'left', 300)
  badge(c, m.awayTeam, logo(m.awayTeam), X1 - r, cy, r)
  text(c, shortTeam(m.awayTeam, 14), X1 - 2 * r - 18, cy, fs, FONT_XB, '#ffffff', 'right', 300)
  const done = isFinished(m)
  const label = done ? scoreStr(m) : kickoffHm(m)
  const bw = 150
  const bh = Math.min(76, h * 0.62)
  c.fillStyle = done ? scoreBg : '#2A3A55'
  roundRectPath(c, W / 2 - bw / 2, cy - bh / 2, bw, bh, 12)
  c.fill()
  text(c, label, W / 2, cy + 2, Math.round(bh * 0.6), FONT_BLACK, done ? INK : '#ffffff', 'center')
}

/** 1 · Günün sonuçları */
function drawDayResults(c: SKRSContext2D, d: ScoreVideoData, brand: Brand, logo: (t: string) => Image | null, url: string, lt: number): void {
  c.fillStyle = '#0E1726'
  c.fillRect(0, 0, W, REEL_H)
  const bandA = span(lt, 0, 0.45)
  c.fillStyle = '#E30A17'
  c.fillRect(0, 210, W * bandA, 200)
  brandTop(c, brand)
  fade(c, span(lt, 0.15, 0.6), -40, 0, () => {
    text(c, UP(d.dateLabel), X0, 262, 34, FONT_MD, 'rgba(255,255,255,0.88)')
    text(c, 'GÜNÜN SONUÇLARI', X0, 340, 92, FONT_BLACK, '#ffffff', 'left', W - 2 * X0)
  })
  fade(c, span(lt, 0.4, 0.8), 0, 0, () => {
    c.font = `30px ${FONT_XB}`
    const lw = c.measureText(d.leagueName).width
    c.fillStyle = '#1F2D44'
    roundRectPath(c, X0, 440, lw + 48, 58, 29)
    c.fill()
    text(c, d.leagueName, X0 + 24, 470, 30, FONT_XB, '#ffffff')
  })
  const ms = d.matches
  const big = biggestWin(ms)
  const top = 530
  const h = Math.min(130, Math.floor((1330 - top) / Math.max(1, ms.length)))
  ms.forEach((m, i) => fade(c, span(lt, 0.7 + i * 0.22, 1.1 + i * 0.22), 80, 0, () => matchRow(c, m, logo, top + i * h, h, big?.id === m.id)))
  const after = top + ms.length * h
  if (big) fade(c, span(lt, 1.3 + ms.length * 0.22, 1.8 + ms.length * 0.22), 0, 20, () =>
    text(c, `Günün farkı: ${shortTeam(big.homeTeam, 14)} ${scoreStr(big)} ${shortTeam(big.awayTeam, 14)}`, X0, Math.min(after + 60, 1400), 36, FONT_XB, YELLOW, 'left', W - 2 * X0))
  if (url) footer(c, url, 'rgba(255,255,255,0.55)', span(lt, 0.8, 1.2))
}

/** 2a · Haftanın sonuçları */
function drawWeekResults(c: SKRSContext2D, d: ScoreVideoData, brand: Brand, logo: (t: string) => Image | null, url: string, lt: number): void {
  c.fillStyle = '#0B2A1C'
  c.fillRect(0, 0, W, REEL_H)
  brandTop(c, brand)
  fade(c, span(lt, 0.1, 0.5), -40, 0, () => {
    text(c, UP(`${d.leagueName}${d.roundLabel ? ` · ${d.roundLabel}` : ''}`), X0, 262, 34, FONT_XB, '#9FE1CB', 'left', W - 2 * X0)
    text(c, 'HAFTANIN SONUÇLARI', X0, 340, 84, FONT_BLACK, '#ffffff', 'left', W - 2 * X0)
  })
  const ms = d.matches
  const top = 440
  const h = Math.min(116, Math.floor((1380 - top) / Math.max(1, ms.length)))
  ms.forEach((m, i) => fade(c, span(lt, 0.5 + i * 0.12, 0.9 + i * 0.12), 80, 0, () => matchRow(c, m, logo, top + i * h, h, false, '#ffffff')))
  if (url) footer(c, url, 'rgba(255,255,255,0.55)', span(lt, 0.6, 1))
}

/** 2b · Puan durumu */
function drawStandings(c: SKRSContext2D, d: ScoreVideoData, brand: Brand, logo: (t: string) => Image | null, url: string, lt: number): void {
  c.fillStyle = '#0B2A1C'
  c.fillRect(0, 0, W, REEL_H)
  brandTop(c, brand)
  fade(c, span(lt, 0.05, 0.45), -40, 0, () => {
    text(c, UP(`${d.leagueName}${d.roundLabel ? ` · ${d.roundLabel}` : ''}`), X0, 262, 34, FONT_XB, '#9FE1CB', 'left', W - 2 * X0)
    text(c, 'PUAN DURUMU', X0, 340, 92, FONT_BLACK, '#ffffff')
  })
  const total = d.standings.length
  const { top, bottom } = standingsWindow(d.standings)
  const colO = X1 - 250
  const colAV = X1 - 130
  const colP = X1 - 10
  const hy = 440
  fade(c, span(lt, 0.3, 0.6), 0, 0, () => {
    text(c, '#', X0, hy, 28, FONT_MD, 'rgba(255,255,255,0.55)')
    text(c, 'Takım', X0 + 70, hy, 28, FONT_MD, 'rgba(255,255,255,0.55)')
    text(c, 'O', colO, hy, 28, FONT_MD, 'rgba(255,255,255,0.55)', 'right')
    text(c, 'AV', colAV, hy, 28, FONT_MD, 'rgba(255,255,255,0.55)', 'right')
    text(c, 'P', colP, hy, 28, FONT_MD, 'rgba(255,255,255,0.55)', 'right')
  })
  const h = 104
  const zone = (r: SportsStandingRow) => (r.rank <= 4 ? '#1D9E75' : total >= 10 && r.rank > total - 3 ? '#E24B4A' : null)
  const row = (r: SportsStandingRow, y: number, k: number) =>
    fade(c, span(lt, 0.5 + k * 0.12, 0.9 + k * 0.12), 80, 0, () => {
      const cy = y + h / 2
      c.fillStyle = 'rgba(255,255,255,0.06)'
      c.fillRect(X0 - 30, y + h - 2, W - 2 * (X0 - 30), 2)
      const z = zone(r)
      if (z) {
        c.fillStyle = z
        c.fillRect(X0 - 30, y + 10, 10, h - 20)
      }
      text(c, String(r.rank), X0, cy, 38, FONT_XB, '#ffffff')
      badge(c, r.teamName, logo(r.teamName), X0 + 100, cy, 30)
      const nw = text(c, shortTeam(r.teamName, 15), X0 + 148, cy, 38, FONT_XB, '#ffffff', 'left', colO - X0 - 230)
      const mv = d.moves[r.teamName] ?? 0
      if (mv) text(c, mv > 0 ? '▲' : '▼', X0 + 160 + nw, cy, 28, FONT_XB, mv > 0 ? '#5DCAA5' : '#F09595')
      text(c, String(r.played), colO, cy, 36, FONT_MD, '#ffffff', 'right')
      const av = r.goalsFor - r.goalsAgainst
      text(c, av > 0 ? `+${av}` : String(av), colAV, cy, 36, FONT_MD, '#ffffff', 'right')
      text(c, String(r.points), colP, cy, 42, FONT_BLACK, r.rank === 1 ? YELLOW : '#ffffff', 'right')
    })
  let y = 480
  top.forEach((r, k) => row(r, y + k * h, k))
  y += top.length * h
  if (bottom.length) {
    fade(c, span(lt, 0.5 + top.length * 0.12, 0.9 + top.length * 0.12), 0, 0, () => text(c, '···', W / 2, y + 30, 44, FONT_XB, 'rgba(255,255,255,0.4)', 'center'))
    y += 60
    bottom.forEach((r, k) => row(r, y + k * h, top.length + 1 + k))
    y += bottom.length * h
  }
  fade(c, span(lt, 1.6, 2), 0, 0, () => {
    const ly = Math.min(y + 50, 1420)
    c.fillStyle = '#1D9E75'
    c.fillRect(X0, ly - 12, 24, 24)
    const w1 = text(c, 'Üst sıralar', X0 + 36, ly, 30, FONT_MD, 'rgba(255,255,255,0.8)')
    if (total >= 10) {
      c.fillStyle = '#E24B4A'
      c.fillRect(X0 + 70 + w1, ly - 12, 24, 24)
      text(c, 'Düşme hattı', X0 + 106 + w1, ly, 30, FONT_MD, 'rgba(255,255,255,0.8)')
    }
  })
  if (url) footer(c, url, 'rgba(255,255,255,0.55)', 1)
}

/** 3 · Skor kartı (tek maç) */
function drawScoreCard(c: SKRSContext2D, d: ScoreVideoData, brand: Brand, logo: (t: string) => Image | null, url: string, i: number, n: number, lt: number, dur: number): void {
  const m = d.matches[i]!
  c.fillStyle = INK
  c.fillRect(0, 0, W, REEL_H)
  // ilerleme çubukları (son sahne özet; kartlar n-1)
  const cards = n - 1
  const gap = 14
  const bw = (W - 2 * X0 - gap * (cards - 1)) / cards
  for (let k = 0; k < cards; k++) {
    c.fillStyle = 'rgba(255,255,255,0.25)'
    roundRectPath(c, X0 + k * (bw + gap), 210, bw, 10, 5)
    c.fill()
    const p = k < i ? 1 : k === i ? clamp01(lt / Math.max(0.5, dur - XFADE)) : 0
    if (p > 0) {
      c.fillStyle = YELLOW
      roundRectPath(c, X0 + k * (bw + gap), 210, Math.max(10, bw * p), 10, 5)
      c.fill()
    }
  }
  brandTop(c, brand)
  text(c, `${UP(d.title)} · ${i + 1}/${cards}`, X0, 270, 32, FONT_XB, 'rgba(255,255,255,0.6)', 'left', W - 2 * X0)
  const big = biggestWin(d.matches)
  const winner = m.homeGoals! >= m.awayGoals! ? m.homeTeam : m.awayTeam
  const ka = span(lt, 0, 0.45)
  c.save()
  c.translate(W / 2, 760)
  c.rotate(((-2 - 6 * (1 - ka)) * Math.PI) / 180)
  c.scale(0.85 + 0.15 * ka, 0.85 + 0.15 * ka)
  c.globalAlpha *= ka
  const cw = W - 2 * X0
  const ch = 660
  c.fillStyle = teamColor(winner)
  roundRectPath(c, -cw / 2, -ch / 2, cw, ch, 48)
  c.fill()
  text(c, UP(`${d.leagueName} · maç sonu`), 0, -ch / 2 + 70, 34, FONT_XB, 'rgba(255,255,255,0.9)', 'center', cw - 80)
  badge(c, m.homeTeam, logo(m.homeTeam), -cw / 2 + 130, -60, 82, true)
  badge(c, m.awayTeam, logo(m.awayTeam), cw / 2 - 130, -60, 82, true)
  const cnt = span(lt, 0.35, 1.1)
  const hg = Math.round((m.homeGoals ?? 0) * cnt)
  const ag = Math.round((m.awayGoals ?? 0) * cnt)
  text(c, `${hg}-${ag}`, 0, -50, 170, FONT_BLACK, '#ffffff', 'center', cw - 2 * 230)
  text(c, UP(shortTeam(m.homeTeam, 13)), -cw / 2 + 130, 90, 38, FONT_XB, '#ffffff', 'center', 250)
  text(c, UP(shortTeam(m.awayTeam, 13)), cw / 2 - 130, 90, 38, FONT_XB, '#ffffff', 'center', 250)
  const tag = big?.id === m.id ? 'GECENİN EN FARKLI SKORU' : m.homeGoals === m.awayGoals ? 'PUANLAR PAYLAŞILDI' : m.homeGoals! < m.awayGoals! ? 'DEPLASMAN GALİBİYETİ' : null
  if (tag) {
    const ta = span(lt, 1.0, 1.35)
    c.globalAlpha *= ta
    c.font = `34px ${FONT_XB}`
    const tw = c.measureText(tag).width + 60
    c.fillStyle = YELLOW
    roundRectPath(c, -tw / 2, ch / 2 - 150, tw, 70, 14)
    c.fill()
    text(c, tag, 0, ch / 2 - 114, 34, FONT_XB, INK, 'center')
  }
  c.restore()
  const next = d.matches[i + 1]
  if (next) fade(c, span(lt, 0.8, 1.2), 0, 30, () => {
    c.fillStyle = '#1E1E1E'
    roundRectPath(c, X0, 1220, W - 2 * X0, 150, 28)
    c.fill()
    text(c, 'Sonraki kart', X0 + 40, 1265, 28, FONT_MD, 'rgba(255,255,255,0.55)')
    text(c, `${shortTeam(next.homeTeam, 14)} ${scoreStr(next)} ${shortTeam(next.awayTeam, 14)}`, X0 + 40, 1320, 38, FONT_XB, '#ffffff', 'left', W - 2 * X0 - 80)
  })
  const st = weekStats(d.matches)
  text(c, `${st.matches} maç · ${st.goals} gol`, X0, SAFE.bottom - 40, 32, FONT_XB, 'rgba(255,255,255,0.75)')
  if (url) text(c, url, X1, SAFE.bottom - 40, 30, FONT_MD, 'rgba(255,255,255,0.55)', 'right')
}

/** 3 · Skor kartları — özet */
function drawCardsSummary(c: SKRSContext2D, d: ScoreVideoData, brand: Brand, url: string, lt: number): void {
  c.fillStyle = INK
  c.fillRect(0, 0, W, REEL_H)
  brandTop(c, brand)
  const st = weekStats(d.matches)
  fade(c, span(lt, 0, 0.4), 0, 30, () => {
    text(c, 'GECENİN ÖZETİ', X0, 300, 44, FONT_XB, YELLOW)
    text(c, `${Math.round(st.matches * span(lt, 0.1, 0.7))} maç`, X0, 430, 150, FONT_BLACK, '#ffffff')
    text(c, `${Math.round(st.goals * span(lt, 0.3, 1.1))} gol`, X0, 590, 150, FONT_BLACK, YELLOW)
  })
  const h = Math.min(86, Math.floor(700 / Math.max(1, d.matches.length)))
  d.matches.forEach((m, k) => fade(c, span(lt, 0.6 + k * 0.1, 1.0 + k * 0.1), 60, 0, () => {
    const y = 730 + k * h
    text(c, shortTeam(m.homeTeam, 14), X1 - 560, y, 36, FONT_XB, '#ffffff', 'right', 380)
    text(c, scoreStr(m), W / 2 + 60, y, 40, FONT_BLACK, YELLOW, 'center')
    text(c, shortTeam(m.awayTeam, 14), W / 2 + 140, y, 36, FONT_XB, '#ffffff', 'left', 380)
  }))
  if (url) footer(c, url, 'rgba(255,255,255,0.55)', span(lt, 0.5, 0.9))
}

/** 4 · Maç programı (açık zemin) */
function drawProgram(c: SKRSContext2D, d: ScoreVideoData, brand: Brand, logo: (t: string) => Image | null, url: string, lt: number): void {
  c.fillStyle = '#F4F1EA'
  c.fillRect(0, 0, W, REEL_H)
  brandTop(c, brand, false)
  fade(c, span(lt, 0.05, 0.45), -40, 0, () => {
    text(c, 'SAHADA BUGÜN', X0, 262, 34, FONT_XB, '#A32D2D')
    text(c, 'MAÇ PROGRAMI', X0, 340, 96, FONT_BLACK, INK)
    text(c, `${d.dateLabel} · ${d.leagueName}`, X0, 418, 32, FONT_MD, '#5F5E5A', 'left', W - 2 * X0)
  })
  const groups = groupByKickoff(d.matches)
  const notes = new Map(d.matches.map((m) => [m.id, bigMatchNote(m, d.standings)]))
  const needed = groups.length * 96 + d.matches.length * 86 + [...notes.values()].filter(Boolean).length * 48 + (groups.length - 1) * 28
  const k = Math.min(1, (1390 - 500) / needed)
  let y = 500
  let step = 0
  for (const g of groups) {
    const gy = y
    const gh = (96 + g.matches.length * 86 + g.matches.filter((m) => notes.get(m.id)).length * 48) * k
    fade(c, span(lt, 0.5 + step * 0.2, 0.9 + step * 0.2), 60, 0, () => {
      c.fillStyle = '#E30A17'
      c.fillRect(X0, gy, 10, gh - 16 * k)
      const tw = text(c, g.hm, X0 + 36, gy + 44 * k, Math.round(68 * k), FONT_BLACK, '#E30A17')
      if (g.matches.some((m) => notes.get(m.id)?.includes('karşı karşıya'))) {
        c.font = `${Math.round(28 * k)}px ${FONT_XB}`
        const dw = c.measureText('DERBİ').width + 28
        c.fillStyle = INK
        roundRectPath(c, X0 + 60 + tw, gy + 24 * k, dw, 44 * k, 8)
        c.fill()
        text(c, 'DERBİ', X0 + 74 + tw, gy + 46 * k, Math.round(28 * k), FONT_XB, YELLOW)
      }
      let my = gy + 96 * k
      for (const m of g.matches) {
        const cy = my + 43 * k
        const r = 28 * k
        badge(c, m.homeTeam, logo(m.homeTeam), X0 + 36 + r, cy, r)
        const w1 = text(c, shortTeam(m.homeTeam, 14), X0 + 36 + 2 * r + 16, cy, Math.round(40 * k), FONT_XB, INK, 'left', 330)
        const w2 = text(c, '-', X0 + 36 + 2 * r + 30 + w1, cy, Math.round(40 * k), FONT_XB, '#888780')
        const ax = X0 + 36 + 2 * r + 48 + w1 + w2
        const w3 = text(c, shortTeam(m.awayTeam, 14), ax, cy, Math.round(40 * k), FONT_XB, INK, 'left', 330)
        badge(c, m.awayTeam, logo(m.awayTeam), ax + w3 + 16 + r, cy, r)
        my += 86 * k
        const note = notes.get(m.id)
        if (note) {
          text(c, note, X0 + 36, my + 18 * k, Math.round(30 * k), FONT_MD, '#5F5E5A', 'left', W - 2 * X0 - 40)
          my += 48 * k
        }
      }
    })
    y += gh + 28 * k
    step++
  }
  footer(c, url ? `Sonuçlar maç sonunda · ${url}` : 'Sonuçlar maç sonunda', '#5F5E5A', span(lt, 0.8, 1.2))
}

/** 5 · Zirve yarışı */
function drawTitleRace(c: SKRSContext2D, d: ScoreVideoData, brand: Brand, logo: (t: string) => Image | null, url: string, lt: number): void {
  c.fillStyle = '#1A1033'
  c.fillRect(0, 0, W, REEL_H)
  brandTop(c, brand)
  fade(c, span(lt, 0.05, 0.45), -40, 0, () => {
    text(c, UP(`${d.leagueName}${d.roundLabel ? ` · ${d.roundLabel}` : ''}`), X0, 262, 34, FONT_XB, '#AFA9EC', 'left', W - 2 * X0)
    text(c, 'ZİRVE YARIŞI', X0, 340, 96, FONT_BLACK, '#ffffff')
  })
  const rows = [...d.standings].sort((a, b) => a.rank - b.rank).slice(0, 5)
  const maxP = Math.max(1, ...rows.map((r) => r.points))
  const bx = X0 + 100
  const bwMax = X1 - bx
  const colors = [YELLOW, '#7F77DD', '#534AB7', '#3C3489', '#3C3489']
  rows.forEach((r, i) => {
    const y = 470 + i * 130
    const g = span(lt, 0.5 + i * 0.15, 1.6 + i * 0.15)
    fade(c, span(lt, 0.3 + i * 0.1, 0.6 + i * 0.1), 0, 0, () => {
      badge(c, r.teamName, logo(r.teamName), X0 + 40, y + 45, 40)
      c.fillStyle = 'rgba(255,255,255,0.08)'
      roundRectPath(c, bx, y, bwMax, 90, 14)
      c.fill()
      const w = Math.max(120, bwMax * (r.points / maxP) * g)
      c.fillStyle = colors[i]!
      roundRectPath(c, bx, y, w, 90, 14)
      c.fill()
      const dark = i === 0
      text(c, shortTeam(r.teamName, 16), bx + 24, y + 45, 36, FONT_XB, dark ? INK : '#ffffff', 'left', Math.max(100, w - 150))
      text(c, String(Math.round(r.points * g)), bx + w - 22, y + 46, 46, FONT_BLACK, dark ? INK : '#ffffff', 'right')
    })
  })
  const [l, s] = rows
  if (l && s) {
    const gap = l.points - s.points
    fade(c, span(lt, 2.0, 2.4), 0, 40, () => {
      const y = 1160
      c.fillStyle = YELLOW
      roundRectPath(c, X0, y, W - 2 * X0, 170, 28)
      c.fill()
      text(c, gap === 0 ? 'PUANLAR EŞİT' : `FARK: ${gap} PUAN`, X0 + 40, y + 48, 32, FONT_XB, INK)
      const line = gap === 0 ? `${shortTeam(l.teamName)} averajla önde, ${shortTeam(s.teamName)} aynı puanda` : `${shortTeam(l.teamName)} zirvede, ${shortTeam(s.teamName)} ${gap} puan geride`
      text(c, line, X0 + 40, y + 112, 40, FONT_XB, INK, 'left', W - 2 * X0 - 80)
    })
    const forms = rows.slice(0, 2).filter((r) => r.form)
    if (forms.length) fade(c, span(lt, 2.4, 2.8), 0, 0, () => {
      let x = X0
      text(c, 'Son 5:', x, 1400, 30, FONT_MD, '#AFA9EC')
      x += 110
      for (const r of forms) {
        x += text(c, teamCode(r.teamName), x, 1400, 30, FONT_XB, '#AFA9EC') + 14
        for (const ch of (r.form ?? '').slice(-5)) {
          c.beginPath()
          c.arc(x + 12, 1400, 12, 0, Math.PI * 2)
          c.fillStyle = ch === 'W' ? '#5DCAA5' : ch === 'L' ? '#E24B4A' : '#888780'
          c.fill()
          x += 32
        }
        x += 30
      }
    })
  }
  if (url) footer(c, url, 'rgba(255,255,255,0.55)', span(lt, 0.8, 1.2))
}

/** 6 · Haftanın istatistikleri */
function drawWeekStats(c: SKRSContext2D, d: ScoreVideoData, brand: Brand, url: string, lt: number): void {
  c.fillStyle = '#0F1A12'
  c.fillRect(0, 0, W, REEL_H)
  brandTop(c, brand)
  const st = weekStats(d.matches, d.standings)
  const GREEN = '#97C459'
  fade(c, span(lt, 0.05, 0.45), -40, 0, () => {
    text(c, UP(`${d.leagueName}${d.roundLabel ? ` · ${d.roundLabel}` : ''} · sayılarla`), X0, 262, 34, FONT_XB, GREEN, 'left', W - 2 * X0)
    text(c, 'HAFTANIN ÖZETİ', X0, 340, 92, FONT_BLACK, '#ffffff', 'left', W - 2 * X0)
  })
  const tile = (x: number, y: number, w: number, h: number) => {
    c.fillStyle = 'rgba(255,255,255,0.08)'
    roundRectPath(c, x, y, w, h, 28)
    c.fill()
  }
  fade(c, span(lt, 0.3, 0.7), 0, 30, () => {
    tile(X0, 430, W - 2 * X0, 220)
    const g = Math.round(st.goals * span(lt, 0.4, 1.6))
    const gw = text(c, String(g), X0 + 40, 545, 170, FONT_BLACK, GREEN)
    text(c, `gol · maç başı ${String(st.avg).replace('.', ',')}`, X0 + 80 + Math.max(gw, 200), 555, 40, FONT_XB, '#ffffff', 'left', W - 2 * X0 - Math.max(gw, 200) - 120)
  })
  const cells: Array<[number, string]> = [[st.home, 'ev sahibi galibiyeti'], [st.away, 'deplasman galibiyeti'], [st.draw, 'beraberlik'], [st.goalless, 'golsüz maç']]
  const cw = (W - 2 * X0 - 24) / 2
  cells.forEach(([v, label], i) => fade(c, span(lt, 0.8 + i * 0.15, 1.2 + i * 0.15), 0, 30, () => {
    const x = X0 + (i % 2) * (cw + 24)
    const y = 674 + Math.floor(i / 2) * 194
    tile(x, y, cw, 170)
    text(c, String(v), x + 34, y + 66, 84, FONT_BLACK, '#ffffff')
    text(c, label, x + 34, y + 132, 30, FONT_MD, 'rgba(255,255,255,0.75)', 'left', cw - 60)
  }))
  if (st.matches) fade(c, span(lt, 1.6, 2.0), 0, 0, () => {
    const y = 1080
    const bw = W - 2 * X0
    const parts: Array<[number, string, string]> = [[st.home, GREEN, 'Ev'], [st.draw, '#888780', 'X'], [st.away, '#378ADD', 'Dep']]
    let x = X0
    c.save()
    roundRectPath(c, X0, y, bw, 40, 20)
    c.clip()
    for (const [v, col] of parts) {
      const w = (bw * v) / st.matches
      c.fillStyle = col
      c.fillRect(x, y, w, 40)
      x += w
    }
    c.restore()
    const pct = (v: number) => `%${Math.round((v / st.matches) * 100)}`
    text(c, `Ev ${pct(st.home)}`, X0, y + 80, 30, FONT_MD, 'rgba(255,255,255,0.75)')
    text(c, `X ${pct(st.draw)}`, W / 2, y + 80, 30, FONT_MD, 'rgba(255,255,255,0.75)', 'center')
    text(c, `Dep ${pct(st.away)}`, X1, y + 80, 30, FONT_MD, 'rgba(255,255,255,0.75)', 'right')
  })
  fade(c, span(lt, 2.1, 2.5), 0, 20, () => {
    c.fillStyle = 'rgba(255,255,255,0.12)'
    c.fillRect(X0, 1210, W - 2 * X0, 2)
    let y = 1265
    if (st.mostGoals) {
      const m = st.mostGoals
      const w = text(c, 'En gollü:', X0, y, 34, FONT_XB, YELLOW)
      text(c, `${shortTeam(m.homeTeam, 14)} ${scoreStr(m)} ${shortTeam(m.awayTeam, 14)}`, X0 + w + 16, y, 34, FONT_MD, '#ffffff', 'left', W - 2 * X0 - w - 16)
      y += 66
    }
    if (st.surprise) {
      const w = text(c, 'Sürpriz:', X0, y, 34, FONT_XB, YELLOW)
      text(c, st.surprise.why, X0 + w + 16, y, 34, FONT_MD, '#ffffff', 'left', W - 2 * X0 - w - 16)
    }
  })
  if (url) footer(c, url, 'rgba(255,255,255,0.55)', span(lt, 0.8, 1.2))
}
