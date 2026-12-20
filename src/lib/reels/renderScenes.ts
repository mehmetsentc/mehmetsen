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
import { logoFilterPrefix } from './watermark'
import { createCanvas, loadImage, type Canvas, type Image, type SKRSContext2D } from '@napi-rs/canvas'
import { REEL_FPS, REEL_H, REEL_W, wrapLines } from './timeline'
import { audioFilterGraph, readWav, writeWav } from './audio'
import {
  FONT_BLACK, FONT_MD, FONT_XB, OUTRO_SECONDS, RED, SAFE, WHITE,
  bedPath, drawAiFootageBadge, drawAiVoiceBadge, drawCover, endCard, ensureFonts, loadBrand, newCanvas, resolveFfmpegPath, resolveMusic, signatureBrand, span, spawnEncoder,
} from './reelTheme'
import { focusOf } from './renderCategory'
import { LOWER_BG, LOWER_FADE, MEDIA_H } from './newsStyles9'
import { drawMovingCover, drawWeather, photoMove, weatherFor } from './photoMotion'
import { FILL_BOTTOM, drawFill } from './photoFill'
import { drawTransition, transitionFor, transitionLen } from './photoTransitions'
import { designFor } from './categoryDesigns'
import { createCategoryDesign, designBrand } from './categoryDesignDraw'
import { kalipFacts } from './kalipFacts'
import { alignScenesToVoice, planScenes, sceneSeconds, sceneSentences, tailOffset, type SceneMediaInfo } from './scenePlan'
import type { ReelInput, ReelResult } from './renderReel'
import type { ReelAudioMode } from './reelTemplates'
import { KONUM_COLORS, resolveKonumPlace } from './konumLook'
import { jobProgress } from '@/lib/jobs/jobContext'
import { KONUM_INTRO_SECONDS, buildKonumMap, drawKonumBadge, drawKonumIntro, drawKonumLens } from './konumMap'
import { chunkIndexAt, drawSocialChunk, drawSocialHeadline, drawSourceCard, drawSplitBottom, drawBrandWatermark, drawPersonName, drawPostCard, drawRing, drawSerifCaption, drawSerifHeadline, drawWordChunk, isFullFrame, wordChunks, SPLIT_Y, type MontajStyle } from './montageLayouts'
import { ringView, type MontageExtras, type Post } from './montageExtras'

export type SceneMedia =
  | { kind: 'video'; path: string; duration: number; hasAudio: boolean; width?: number; height?: number; /** temsili AI klibi (etiketlenir) */ ai?: boolean }
  | { kind: 'image'; data: Buffer }

const TEXT_X = 60
const TEXT_W = REEL_W - TEXT_X - 150
const BULLET = 22
const SR = 44100
/** GÖRSEL KUTUSU (Aralık 2026): yatay görsel / video üstten başlar, yazının hemen üstünde biter (yazı görselin üstüne binmez). */
const PHOTO_TOP = 150
/** Bulanık zeminli yatay görüntünün yeri: manşetin üstünde biter. */
const FLU_TOP = 230
const FLU_BOTTOM = 1060
const isWide = (w?: number, h?: number) => !!w && !!h && w / h > 1.2

/** Bir video bölümünün kareleri: yatay video kırpılmaz (tam genişlik, flu zemin), dikey video ekranı doldurur. */
async function* clipFrames(ffmpeg: string, file: string, offset: number, n: number, mode: 'kutu' | 'dolu' | 'flu', box: { top: number; h: number } = { top: PHOTO_TOP, h: 900 }): AsyncGenerator<Uint8Array> {
  const w = REEL_W
  const h = REEL_H
  const logo = await logoFilterPrefix(ffmpeg, file) // başka kanal logosu silinir
  const fillVf = `${logo}fps=${REEL_FPS},scale=${w}:${h}:force_original_aspect_ratio=increase:flags=fast_bilinear,crop=${w}:${h}`
  // 12 Ara: video alanı kırpılarak doldurur, altı düz lacivert (bulanık zemin yok)
  const contain = `${logo}fps=${REEL_FPS},scale=${w}:${Math.round(box.h)}:force_original_aspect_ratio=increase:flags=fast_bilinear,crop=${w}:${Math.round(box.h)},pad=${w}:${h}:0:${Math.round(box.top)}:color=0x0b1a33`
  // Çizgili Manşet: yatay video kırpılmaz; arkada aynı görüntünün bulanık, koyu hâli
  // 18 Ara: bulanık zemin yok — video tam genişlikte, çevresi düz koyu zemin
  const blurFill = `${logo}fps=${REEL_FPS},scale=${w}:-2:flags=fast_bilinear,pad=${w}:${h}:0:'max(${FLU_TOP},${FLU_BOTTOM}-ih)':color=0x0b1a33`
  const proc = spawn(ffmpeg, [
    '-v', 'error', '-ss', offset.toFixed(2), '-stream_loop', '-1', '-i', file, '-t', (n / REEL_FPS).toFixed(3),
    ...(mode === 'kutu' ? ['-filter_complex', contain] : mode === 'flu' ? ['-filter_complex', blurFill] : ['-vf', fillVf]),
    '-an', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-',
  ], { stdio: ['ignore', 'pipe', 'ignore'] })
  const size = w * h * 4
  // HIZ (12 Ara): gelen parçalar önceden ayrılmış kare tamponuna kopyalanır. Eskiden her 64 KB'lık
  // parçada biriken kare baştan birleştiriliyordu (kare başına yüzlerce MB kopya — çizimin en yavaş adımı).
  // Tampon iki tane: tüketici bir kareyi çizerken sonraki kare ötekine dolar.
  const frames = [Buffer.allocUnsafe(size), Buffer.allocUnsafe(size)]
  let which = 0
  let fill = 0
  try {
    for await (const chunk of proc.stdout as AsyncIterable<Buffer>) {
      let off = 0
      while (off < chunk.length) {
        const take = Math.min(size - fill, chunk.length - off)
        chunk.copy(frames[which]!, fill, off, off + take)
        fill += take
        off += take
        if (fill === size) {
          yield frames[which]!
          which ^= 1
          fill = 0
        }
      }
    }
  } finally {
    proc.kill('SIGKILL')
  }
}

/** Videodan tek kare (bölünmüş ekranın alt yarısı); okunamazsa null. */
async function stillOf(ffmpeg: string, file: string, at: number): Promise<Image | null> {
  return new Promise((resolve) => {
    const p = spawn(ffmpeg, ['-v', 'error', '-ss', at.toFixed(2), '-i', file, '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'mjpeg', '-q:v', '3', '-'], { stdio: ['ignore', 'pipe', 'ignore'] })
    const chunks: Buffer[] = []
    const timer = setTimeout(() => p.kill('SIGKILL'), 20_000)
    p.stdout.on('data', (c: Buffer) => chunks.push(c))
    p.on('close', () => { clearTimeout(timer); void loadImage(Buffer.concat(chunks)).then(resolve, () => resolve(null)) })
    p.on('error', () => { clearTimeout(timer); resolve(null) })
  })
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
  input: ReelInput & { sceneMedia: SceneMedia[]; audioMode: ReelAudioMode; sceneLook?: 'konum'; montaj?: MontajStyle; sourceName?: string | null; /** editörün verdiği halka yeri / ad / gönderi */ extras?: MontageExtras | null },
  opts: { root?: string } = {},
): Promise<ReelResult & { usedOriginalSound: boolean }> {
  const root = opts.root ?? process.cwd()
  ensureFonts(root)
  const ffmpeg = await resolveFfmpegPath()
  const outro = input.outro ?? 'mini'
  const work = await fs.mkdtemp(path.join(os.tmpdir(), 'reels-'))
  try {
    // ---- sahneler
    const person = input.montaj === 'konusan' ? input.extras?.person ?? null : null
    const ring = input.montaj === 'halka' ? input.extras?.ring ?? null : null
    // KONUŞAN KİŞİ: başlık (ve ad) okunurken altyazı akmaz; cümleler bu açılış sahnesinden sonra başlar
    const openSec = input.montaj === 'konusan' ? (person ? 6.6 : 3.6) : 0
    const sentences = [...(openSec ? [''] : []), ...sceneSentences(input.captions || '', `${input.headline}. ${input.summary}`)]
    const infos: SceneMediaInfo[] = input.sceneMedia.map((m) => (m.kind === 'video' ? { kind: 'video', duration: m.duration } : { kind: 'image' }))
    const planned = planScenes(sentences, infos, openSec ? sentences.map((s, i) => (i ? sceneSeconds(s) : openSec)) : undefined, !!ring)

    // ---- SES-SÜRE: seslendirme ölçülür; video seslendirme bitmeden kapanmaz.
    // Önce «5 sn orijinal ses» duyulur mu bakılır (seslendirme o zaman 5 sn sonra başlar),
    // sonra sahneler ölçülen ses süresine göre uzatılır.
    const voiced = !!input.voiceWav && input.audioMode !== 'video_only'
    const tts = voiced ? readWav(input.voiceWav!) : null
    const voiceSec = tts ? tts.data.length / tts.sampleRate : 0
    // SOSYAL HABER (12 Ara): ilk 10 sn haberin kendi sesi → seslendirme → kısa orijinal ses bölümü → kapanış
    const sosyal = input.audioMode === 'video10_voice_video'
    const introWanted = sosyal ? 10 : 5
    let first5: Float32Array | null = null
    if ((input.audioMode === 'video5_then_voice' || sosyal) && tts) {
      const firstVidSc = planned.find((sc) => input.sceneMedia[sc.media]?.kind === 'video')
      const m = firstVidSc ? input.sceneMedia[firstVidSc.media] : undefined
      if (firstVidSc && m?.kind === 'video' && m.hasAudio) {
        const len = Math.max(3, Math.min(introWanted, m.duration - firstVidSc.offset))
        const a = await clipAudio(ffmpeg, m.path, firstVidSc.offset, len)
        if (a && peak(a) > 0.02) first5 = a
      }
    }
    const introSec = first5 ? Math.round((first5.length / SR) * 10) / 10 : 0
    const voiceStart = introSec
    const scenes = voiced
      ? planScenes(sentences, infos, alignScenesToVoice(sentences, voiceStart, voiceSec), !!ring)
      : planned
    // SOSYAL HABER: seslendirme bitince videonun kendi sesiyle kısa bölüm (~4 sn), sonra kapanış
    let tailAudio: Float32Array | null = null
    if (sosyal) {
      const sounded = (i: number) => { const x = input.sceneMedia[i]; return x?.kind === 'video' && x.hasAudio }
      // ekrandaki son video sürer; sesi yoksa sesli ilk video
      const lastMedia = scenes.at(-1)?.media ?? -1
      const vi = sounded(lastMedia) ? lastMedia : input.sceneMedia.findIndex((_, i) => sounded(i))
      const m = vi >= 0 ? input.sceneMedia[vi] : undefined
      if (m?.kind === 'video' && m.duration >= 2) {
        const dur = Math.min(4, m.duration)
        // seslendirmenin bittiği yerden sürer; kaynak tanıtımı zaten kesilmiştir (sourceEndCard)
        const offset = tailOffset(scenes, vi, m.duration, dur)
        const a = await clipAudio(ffmpeg, m.path, offset, dur)
        if (a && peak(a) > 0.02) {
          tailAudio = a
          const start = scenes.reduce((sum, x) => sum + x.dur, 0)
          scenes.push({ text: '', start, dur, media: vi, offset })
        }
      }
    }
    const endStart = scenes.reduce((s, x) => s + x.dur, 0)
    const total = endStart + OUTRO_SECONDS[outro]
    const frames = Math.ceil(total * REEL_FPS)

    // ---- ses: audioMode'a göre
    const n = Math.ceil(total * SR)
    const track = new Float32Array(n)
    let audible = false
    let usedOriginalSound = false

    if (input.audioMode === 'video_only') {
      // Tüm video sahnelerinin sesi birleştirilir
      for (const sc of scenes) {
        const m = input.sceneMedia[sc.media]
        if (m?.kind !== 'video' || !m.hasAudio) continue
        const a = await clipAudio(ffmpeg, m.path, sc.offset, sc.dur)
        if (!a) continue
        if (peak(a) > 0.02) audible = true
        const at = Math.floor(sc.start * SR)
        const fade = Math.floor(0.04 * SR)
        for (let i = 0; i < a.length && at + i < n; i++) {
          const g = Math.min(1, i / fade, (a.length - i) / fade)
          track[at + i] = a[i]! * g
        }
      }
      usedOriginalSound = audible
    } else if ((input.audioMode === 'video5_then_voice' || sosyal) && tts) {
      // İlk 5 saniye (Sosyal Haber: 10 sn): birinci video sahnesi orijinal ses; sonrası TTS sesi
      if (first5) {
        audible = true
        const a = first5
        const dur5 = Math.min(Math.floor(introSec * SR), a.length)
        const fadeOut = Math.floor(0.4 * SR)
        for (let i = 0; i < dur5 && i < n; i++) {
          const g = i > dur5 - fadeOut ? (dur5 - i) / fadeOut : 1
          track[i] = (a[i] ?? 0) * g
        }
      }
      // TTS sesi: 5 sn sonrası (video sesi yoksa hemen başlar); gerekirse 44100 Hz'e örnekleme
      const delay = audible ? Math.floor(introSec * SR) : 0
      const srcLen = tts.data.length
      const dstLen = Math.min(n - delay, Math.round(srcLen * SR / tts.sampleRate))
      const ratio = tts.sampleRate / SR
      const fadeInSmp = Math.floor(0.3 * SR)
      for (let i = 0; i < dstLen; i++) {
        const pos = i * ratio
        const lo = Math.floor(pos)
        const frac = pos - lo
        const v = (tts.data[lo] ?? 0) * (1 - frac) + (tts.data[Math.min(lo + 1, srcLen - 1)] ?? 0) * frac
        const fi = audible && i < fadeInSmp ? i / fadeInSmp : 1
        track[delay + i] = (track[delay + i] ?? 0) + v * fi
      }
      // SOSYAL HABER: kapanıştan önce videonun kendi sesiyle kısa bölüm
      const tailSc = sosyal && tailAudio ? scenes[scenes.length - 1] : null
      if (tailSc && tailAudio) {
        audible = true
        const at = Math.floor(tailSc.start * SR)
        const fade = Math.floor(0.25 * SR)
        for (let i = 0; i < tailAudio.length && at + i < n; i++) {
          const g = Math.min(1, i / fade, (tailAudio.length - i) / fade)
          track[at + i] = (track[at + i] ?? 0) + tailAudio[i]! * g
        }
      }
      usedOriginalSound = audible
    }

    const voicePath = path.join(work, 'voice.wav')
    const fxPath = path.join(work, 'fx.wav')
    const outPath = path.join(work, 'reel.mp4')

    if (input.audioMode === 'video_only') {
      await fs.writeFile(voicePath, writeWav({ sampleRate: SR, data: audible ? track : new Float32Array(n) }))
    } else if ((input.audioMode === 'video5_then_voice' || sosyal) && input.voiceWav) {
      await fs.writeFile(voicePath, writeWav({ sampleRate: SR, data: track }))
    } else if ((input.audioMode === 'voice_then_video' || input.audioMode === 'video_then_voice') && input.voiceWav) {
      await fs.writeFile(voicePath, input.voiceWav)
    } else {
      await fs.writeFile(voicePath, writeWav({ sampleRate: SR, data: new Float32Array(n) }))
    }
    await fs.writeFile(fxPath, writeWav({ sampleRate: SR, data: new Float32Array(Math.ceil(0.5 * SR)) }))
    // MÜZİK-ORİJİNAL SES (Aralık 2026): haberin kendi sesi duyulurken üstüne müzik konmaz.
    // «Orijinal Ses + Altyazı» (video_only) sesli videoda müziksiz; Standart Haber'de müzik ilk 5 sn'lik
    // orijinal ses bitince girer. Video sessizse yedek müzik çalar — editör «Müziksiz» demediyse.
    const originalOnly = input.audioMode === 'video_only' && audible
    const needsMusicFallback = input.audioMode === 'video_only' && !audible && !input.musicOff
    const music = input.musicFile || originalOnly ? null : resolveMusic(needsMusicFallback && input.music === 'none' ? 'auto' : input.music, input.style ?? 'haber', input.breaking)
    const bed = originalOnly ? null : (input.musicFile ?? bedPath(root, music))
    const bedVol = bed ? (input.musicVolume ?? 0.9) : 0
    const enc = spawnEncoder(ffmpeg, { voice: voicePath, bed, fx: fxPath, bedStart: input.musicStartSec ?? 0, effect: input.effect ?? null, sticker: input.sticker ?? null, stickerSlot: input.stickerSlot, stickerUntil: endStart, filter: audioFilterGraph(0, bedVol, { bedFrom: voiceStart > 0 ? voiceStart : 0, total }), total, out: outPath })

    // ---- görsel malzeme
    const brand = await signatureBrand(await loadBrand(root), input.signature)
    const images = new Map<number, { img: Image | Canvas; focus: { x: number; y: number }; blur: Canvas }>()
    for (const [i, m] of input.sceneMedia.entries()) {
      if (m.kind !== 'image') continue
      const img = await loadImage(m.data).catch(() => null)
      if (img && img.width > 0) {
        // BULANIK ZEMİN YOK (18 Ara 2026, kullanıcı: «ekranda buğulu yer olmasın»): düz koyu zemin, bir kez hazırlanır
        const blur = createCanvas(REEL_W, REEL_H)
        const fx = blur.getContext('2d')
        const g = fx.createLinearGradient(0, 0, 0, REEL_H)
        g.addColorStop(0, '#0b1a33')
        g.addColorStop(1, '#040812')
        fx.fillStyle = g
        fx.fillRect(0, 0, REEL_W, REEL_H)
        images.set(i, { img, focus: focusOf(img), blur })
      }
    }

    // ---- fotoğraf geçiş efektleri: 6 farklı Ken Burns (ardışık fotoğraf sahnelerine dağıtılır)
    const weather = input.weather === false || input.effect ? null : weatherFor(input)
    /** fotoğraf → hareketin başladığı durak (photoMove) */
    const photoEffects = new Map<number, number>()
    {
      let pe = 0
      for (const sc of scenes) {
        if (input.sceneMedia[sc.media]?.kind === 'image' && !photoEffects.has(sc.media)) {
          photoEffects.set(sc.media, pe++ % 6)
        }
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
        if (lines.length <= 6 && !(lines[lines.length - 1] ?? '').endsWith('…')) break
      }
      const lh = Math.round(size * 1.24)
      return { size, lines, lh, top: SAFE.bottom - lines.length * lh }
    })
    const cat = (input.breaking ? 'SON DAKİKA' : input.category).toLocaleUpperCase('tr-TR')
    // bütün sahnelerde aynı kutu (görsel sahneden sahneye zıplamasın): en uzun yazının üstünde biter
    const textTop = Math.min(...layouts.map((l) => l.top - 78 - 30))
    const box = { top: PHOTO_TOP, h: Math.max(760, Math.min(1080, textTop - PHOTO_TOP)) }
    // GÖRSEL ŞEKLİ (10 Ara, tüm şablonlar): görsel/video tam genişlikte kendi oranında; dikeyde en çok
    // ekranın 2/3'ü (yazının üstünde biter), yatayda ortaya yakın. Arkada aynı görselin bulanık hâli.
    // 12 Ara (kullanıcı kararı): görsel/video her zaman üstteki 2/3'ü doldurur (gerekirse kırpılır); bulanık alan yok
    // KATEGORİ TASARIMI (17 Ara 2026): montajsız sahne videoları haberin kategorisinin tasarımıyla çizilir
    const dsgId = input.design ?? designFor({ categoryId: input.category, headline: input.headline, summary: input.summary, breaking: input.breaking, sensitive: input.sensitive })
    const dsg = input.montaj || input.sceneLook === 'konum' ? null : createCategoryDesign(
      dsgId,
      { headline: input.headline, summary: input.summary, category: input.category, breaking: !!input.breaking, place: input.place, facts: kalipFacts({ headline: input.headline, body: input.captions?.trim() || input.summary || '', place: input.place }), source: input.sourceText, dateLabel: input.dateLabel },
      designBrand(input.signature),
    )
    const areaFor = (_w: number, _h: number) => ({ top: 0, h: input.montaj === 'bolunmus' ? SPLIT_Y : dsg?.mediaH ?? MEDIA_H })
    void textTop
    let curArea = areaFor(0, 0)

    // KONUM şablonu (81 İl): harita açılışı, plaka + il etiketi, konum merceği, mercan vurgu
    const konumOn = input.sceneLook === 'konum'
    const konum = konumOn ? resolveKonumPlace(input.place) : null
    const introMap = konumOn ? buildKonumMap(konum, 960, 12) : null
    const lensMap = konum ? buildKonumMap(konum, 2400, 13) : null
    const accent = konumOn ? KONUM_COLORS.coral : RED
    const introEnd = konumOn ? KONUM_INTRO_SECONDS : 0
    // MONTAJ (Aralık 2026): bölünmüş ekranın alt yarısı için aynı sahne dışındaki ilk fotoğraf
    const montaj = input.montaj
    const full = isFullFrame(montaj)
    const serif = montaj === 'cizgili' || montaj === 'konusan' || montaj === 'halka'
    const stills = new Map<number, Image>()
    if (montaj === 'bolunmus') {
      for (const [i, m] of input.sceneMedia.entries()) {
        const im = m.kind === 'video' ? await stillOf(ffmpeg, m.path, m.duration * 0.6) : null
        if (im) stills.set(i, im)
      }
    }
    const post: Post | null = montaj !== 'gonderi' ? null : input.extras?.post
      // gönderi yazılmadıysa kart haberin kendi özetidir; kimseye ait açıklama gibi gösterilmez
      ?? { author: brand.sig ? brand.sig.name ?? '' : 'NaHaber', handle: '', text: (input.summary || input.headline).replace(/\s+/g, ' ').trim(), date: '' }
    const bottomImgFor = (si: number): { img: Image | Canvas; same: boolean } | null => {
      const cur = scenes[si]!.media
      for (let k = 1; k <= scenes.length; k++) {
        const other = scenes[(si + k) % scenes.length]!.media
        const hit = other !== cur ? images.get(other) : undefined
        if (hit) return { img: hit.img, same: false }
      }
      // başka fotoğraf yoksa: öteki videodan, o da yoksa aynı videonun ileri bir anından kare; tek fotoğrafta yakın plan
      const still = [...stills].find(([i]) => i !== cur) ?? [...stills][0]
      if (still) return { img: still[1], same: false }
      const own = images.get(cur)
      return own ? { img: own.img, same: true } : null
    }

    const { canvas, ctx } = newCanvas()
    const vidData = ctx.createImageData(REEL_W, REEL_H)

    // ---- HIZ (12 Ara): her karede aynı kalan katmanlar sahne başına bir kez çizilir.
    // chrome: üst/alt geçiş + «N» işareti (+ konum yoksa AI ses etiketi); görsel alanına göre önbellekte.
    const chromeCache = new Map<string, Canvas>()
    const chromeFor = (area: { top: number; h: number }): Canvas => {
      const key = `${area.top}:${area.h}`
      const hit = chromeCache.get(key)
      if (hit) return hit
      const c = createCanvas(REEL_W, REEL_H)
      const x = c.getContext('2d')
      const gtH = Math.max(PHOTO_TOP + 60, area.top)
      const gt = x.createLinearGradient(0, 0, 0, gtH)
      gt.addColorStop(0, 'rgba(7,21,48,0.45)')
      gt.addColorStop(1, 'rgba(7,21,48,0)')
      x.fillStyle = gt
      x.fillRect(0, 0, REEL_W, gtH)
      if (!dsg) {
      // alt bölüm: düz lacivert zemin + görselin bittiği çizgide ince vurgu
      const pTop = area.top + area.h
      // ara çizgi yok: lacivert zemin görsele doğru giderek azalarak karışır
      const fade = x.createLinearGradient(0, pTop - LOWER_FADE, 0, pTop)
      fade.addColorStop(0, 'rgba(7,22,48,0)')
      fade.addColorStop(0.55, 'rgba(7,22,48,0.55)')
      fade.addColorStop(1, 'rgba(7,22,48,1)')
      x.fillStyle = fade
      x.fillRect(0, pTop - LOWER_FADE, REEL_W, LOWER_FADE)
      x.fillStyle = LOWER_BG
      x.fillRect(0, pTop, REEL_W, REEL_H - pTop)
      }
      if (!brand.sig || brand.sig.name) {
        x.save()
        x.shadowColor = 'rgba(0,0,0,0.55)'
        x.shadowBlur = 12
        x.drawImage(brand.mark, SAFE.x - 30, 44, 84, 84)
        x.restore()
      }
      if (!konumOn && voiced && input.aiVoiceLabel !== false) drawAiVoiceBadge(x as unknown as SKRSContext2D)
      chromeCache.set(key, c)
      return c
    }
    let darkLayer: Canvas | null = null
    /** manşetin okunması için alt kısımda koyu geçiş (+ AI ses etiketi) */
    const darkChrome = (): Canvas => {
      if (darkLayer) return darkLayer
      const c = createCanvas(REEL_W, REEL_H)
      const x = c.getContext('2d')
      const g = x.createLinearGradient(0, 880, 0, 1500)
      g.addColorStop(0, 'rgba(4,8,18,0)')
      g.addColorStop(1, montaj === 'bolunmus' ? 'rgba(4,8,18,0.5)' : 'rgba(4,8,18,0.92)')
      x.fillStyle = g
      x.fillRect(0, 880, REEL_W, REEL_H - 880)
      if (voiced && input.aiVoiceLabel !== false) drawAiVoiceBadge(x as unknown as SKRSContext2D)
      darkLayer = c
      return c
    }
    // KONUŞAN KİŞİ: ad okunduktan sonra kadraj yavaşça açılır (yakın → geniş)
    const zoomCanvas = montaj === 'konusan' ? createCanvas(REEL_W, REEL_H) : null
    let sosyalLayer: Canvas | null = null
    const sosyalChrome = (): Canvas => {
      if (sosyalLayer) return sosyalLayer
      const c = createCanvas(REEL_W, REEL_H)
      const x = c.getContext('2d')
      const g = x.createLinearGradient(0, 1050, 0, REEL_H)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(0.5, 'rgba(0,0,0,0.28)')
      g.addColorStop(1, 'rgba(0,0,0,0.5)')
      x.fillStyle = g
      x.fillRect(0, 1050, REEL_W, REEL_H - 1050)
      if (voiced && input.aiVoiceLabel !== false) drawAiVoiceBadge(x as unknown as SKRSContext2D)
      sosyalLayer = c
      return c
    }
    // yazı katmanı: kategori etiketi + madde işareti + gölgeli cümle, tam görünür hâlde; karede yalnız saydamlık / kayma
    // ALT BÖLÜM (12 Ara): etiket + manşet görselin bittiği çizgiden başlar, sahne cümlesi altında 2–4 kelimelik
    // dönen altyazı olarak akar
    const LOW_TOP = 1200
    const lower = (() => {
      // onaylı tasarım (12 Ara): etiket görselin alt kısmına biner, manşet 2/3 çizgisinden başlar
      const c = createCanvas(REEL_W, REEL_H - LOW_TOP)
      const x = c.getContext('2d')
      x.font = `28px ${FONT_XB}`
      const lab = input.place && !input.breaking ? `${cat}  ·  ${input.place.toLocaleUpperCase('tr-TR')}` : cat
      const cw = x.measureText(lab).width + 36
      x.fillStyle = accent
      x.fillRect(TEXT_X, 0, cw, 50)
      x.fillStyle = WHITE
      x.textBaseline = 'middle'
      x.fillText(lab, TEXT_X + 18, 26)
      let size = 68
      let hl: string[] = []
      for (const s of [68, 62, 56, 50]) {
        size = s
        x.font = `${s}px ${FONT_BLACK}`
        hl = wrapLines((q) => x.measureText(q).width, input.headline, TEXT_W + 60, 3)
        if (!(hl[hl.length - 1] ?? '').endsWith('…')) break
      }
      const lh = Math.round(size * 1.16)
      x.font = `${size}px ${FONT_BLACK}`
      x.fillStyle = WHITE
      x.textBaseline = 'top'
      x.shadowColor = 'rgba(0,0,0,0.5)'
      x.shadowBlur = 16
      hl.forEach((l, k) => x.fillText(l, TEXT_X, 72 + k * lh))
      x.shadowBlur = 0
      let yy = 72 + hl.length * lh + 14
      // kısa açıklama: tek satır
      const sum = (input.summary ?? '').replace(/\s+/g, ' ').trim()
      if (sum) {
        x.font = `34px ${FONT_MD}`
        x.fillStyle = 'rgba(255,255,255,0.78)'
        const sl = wrapLines((q) => x.measureText(q).width, sum, TEXT_W + 60, 1)[0] ?? ''
        x.fillText(sl, TEXT_X, yy)
        yy += 48
      }
      return { canvas: c, subY: LOW_TOP + yy + 18 }
    })()
    const drawNarration = (text: string, local: number, alpha: number) => {
      const chunks = wordChunks(text)
      const chunk = chunks[chunkIndexAt(chunks.length, local)] ?? ''
      if (!chunk || alpha <= 0) return
      ctx.save()
      ctx.globalAlpha = alpha
      let size = 50
      for (const s of [50, 44, 40]) { size = s; ctx.font = `${s}px ${FONT_XB}`; if (ctx.measureText(chunk).width <= TEXT_W + 40) break }
      ctx.fillStyle = 'rgba(255,255,255,0.08)'
      ctx.beginPath()
      ctx.roundRect(TEXT_X - 14, lower.subY - 14, Math.min(REEL_W - TEXT_X * 2 + 28, ctx.measureText(chunk).width + 40), size + 30, 18)
      ctx.fill()
      const words = chunk.split(' ')
      const em = words.reduce((bi, w, i) => (w.length > (words[bi]?.length ?? 0) ? i : bi), 0)
      ctx.textBaseline = 'top'
      let cx = TEXT_X + 6
      words.forEach((w, i) => {
        const tx = (i ? ' ' : '') + w
        ctx.fillStyle = i === em && words.length > 1 ? '#ffc81a' : WHITE
        ctx.fillText(tx, cx, lower.subY)
        cx += ctx.measureText(tx).width
      })
      ctx.restore()
    }
    // MONTAJSIZ FOTOĞRAF (20 Ara 2026): art arda aynı görseli kullanan sahneler tek çekim sayılır, hareket baştan başlamaz
    const shotOf = (si: number) => {
      let a = si, b = si
      while (a > 0 && scenes[a - 1]!.media === scenes[si]!.media) a--
      while (b + 1 < scenes.length && scenes[b + 1]!.media === scenes[si]!.media) b++
      const start = scenes[a]!.start
      return { first: a, start, dur: Math.max(0.5, scenes[b]!.start + scenes[b]!.dur - start) }
    }
    const drawPhotoShot = (c: SKRSContext2D, si: number, t: number) => {
      const im = images.get(scenes[si]!.media)
      if (!im) return
      const shot = shotOf(si)
      c.fillStyle = dsg?.bg ?? LOWER_BG
      c.fillRect(0, 0, REEL_W, REEL_H)
      // görsel üstten dolguya kadar alanı doldurur; süzülür, büyür, belirir (photoFill.ts)
      drawFill(c, im.img, im.focus, REEL_W, dsg ? Math.min(dsg.mediaH, FILL_BOTTOM) : MEDIA_H, { seed: shot.first, dur: shot.dur }, Math.max(0, t - shot.start))
    }
    /** önceki çekim videoysa son karesi (geçişte kullanılır) */
    let lastVid: Canvas | null = null
    let vidLayer: Canvas | null = null
    /** Sahne başındaki geçiş; geçiş yoksa yalnız yeni görüntüyü çizer. */
    const withTransition = (si: number, t: number, to: (c: SKRSContext2D) => void) => {
      const shot = shotOf(si)
      const prev = shot.first - 1
      const c = ctx as unknown as SKRSContext2D
      if (prev < 0) return to(c)
      const n = scenes.slice(1, shot.first + 1).filter((s, i) => s.media !== scenes[i]!.media).length - 1
      const kind = transitionFor(dsg ? dsgId : null, Math.max(0, n), input.sensitive)
      const k = span(t, shot.start, shot.start + transitionLen(kind, shot.dur))
      const photo = images.has(scenes[prev]!.media)
      if (k >= 1 || (!photo && !lastVid)) return to(c)
      drawTransition(c, kind, k, REEL_W, dsg?.mediaH ?? MEDIA_H, (x) => (photo ? drawPhotoShot(x, prev, t) : x.drawImage(lastVid!, 0, 0)), to)
    }
    let cur = -1
    let frameGen: AsyncGenerator<Uint8Array> | null = null
    let haveVid = false

    for (let i = 0; i < frames; i++) {
      const t = i / REEL_FPS
      const si = Math.min(scenes.length - 1, scenes.findIndex((s) => t < s.start + s.dur) === -1 ? scenes.length - 1 : scenes.findIndex((s) => t < s.start + s.dur))
      const sc = scenes[si]!
      const local = Math.max(0, Math.min(1, (t - sc.start) / sc.dur))
      if (si !== cur) {
        if (!montaj && frameGen && haveVid && cur >= 0 && scenes[cur]!.media !== sc.media) {
          lastVid ??= createCanvas(REEL_W, REEL_H)
          lastVid.getContext('2d').putImageData(vidData, 0, 0)
        }
        cur = si
        await frameGen?.return(undefined)
        frameGen = null
        haveVid = false
        const m = input.sceneMedia[sc.media]
        if (m?.kind === 'video') {
          curArea = areaFor(m.width ?? 0, m.height ?? 0)
          // Sosyal Haber: video ekranı doldurur (kırpılır, flu kutu yok)
          frameGen = clipFrames(ffmpeg, m.path, sc.offset, Math.ceil((sc.dur + 0.2) * REEL_FPS), !full ? 'kutu' : serif && isWide(m.width, m.height) ? 'flu' : 'dolu', curArea)
        }
      }
      ctx.fillStyle = '#05070b'
      ctx.fillRect(0, 0, REEL_W, REEL_H)
      // ilk karede iki görüntü de kısmen görünür (akıştaki küçük resim boş kalmasın)
      const enter = montaj === 'bolunmus' ? 0.45 + 0.55 * (1 - (1 - span(t, 0, 0.7)) ** 3) : 1
      let ringAt: { x: number; y: number; r: number } | null = null
      if (t < endStart) {
        if (frameGen) {
          const nx = await frameGen.next()
          if (!nx.done) {
            vidData.data.set(nx.value)
            haveVid = true
          }
          // video tam ekran zemin: doğrudan ana tuvale (ara tuval + ikinci kopya yok)
          const close = zoomCanvas ? 1.18 - 0.18 * (1 - (1 - span(t, openSec - 0.6, openSec + 1)) ** 3) : 1
          if (haveVid && zoomCanvas && close > 1.001) {
            zoomCanvas.getContext('2d').putImageData(vidData, 0, 0)
            drawCover(ctx as SKRSContext2D, zoomCanvas, 0, 0, REEL_W, REEL_H, close, 0.5, 0.35)
          } else if (haveVid && !montaj && si > 0 && t < shotOf(si).start + 1) {
            vidLayer ??= createCanvas(REEL_W, REEL_H)
            vidLayer.getContext('2d').putImageData(vidData, 0, 0)
            withTransition(si, t, (c) => c.drawImage(vidLayer!, 0, 0))
          } else if (haveVid) ctx.putImageData(vidData, 0, -Math.round(SPLIT_Y * (1 - enter)))
        } else {
          const im = images.get(sc.media)
          // dikey (9:16'ya yakın) fotoğraf tam ekran; diğerleri kırpılmadan, yazının üstünde kalacak şekilde yukarıda
          if (im) {
            curArea = areaFor(im.img.width, im.img.height)
            const box = curArea
            // 12 Ara: bulanık kopya çizilmez; alt bölüm düz zemin (chrome katmanı)
            {
              if (ring && si === 0) {
                // işaretlenen yere yaklaşma: halka kadrajla birlikte taşınır
                // yatay fotoğraf manşetin üstündeki bölümde kalır; dikey fotoğraf bütün ekranı doldurur
                const wide = isWide(im.img.width, im.img.height)
                const top = wide ? FLU_TOP : 0
                const vh = wide ? FLU_BOTTOM - FLU_TOP : REEL_H
                const v = ringView(im.img.width, im.img.height, ring, 1 - (1 - span(t, 0.5, 2.6)) ** 3, REEL_W, vh, wide ? 0 : 0.22)
                if (wide) ctx.drawImage(im.blur, 0, 0)
                else {
                  ctx.fillStyle = '#040812'
                  ctx.fillRect(0, 0, REEL_W, REEL_H)
                }
                const sh = Math.min(v.sh, im.img.height - v.sy)
                ctx.drawImage(im.img as Image, v.sx, v.sy, v.sw, sh, 0, top, REEL_W, (vh * sh) / v.sh)
                ringAt = { x: v.x, y: top + v.y, r: v.r }
              } else if (serif && isWide(im.img.width, im.img.height)) {
                // yatay fotoğraf kırpılmaz: bulanık zemin üstünde tam genişlik
                const ih = Math.min(FLU_BOTTOM - FLU_TOP, REEL_W * im.img.height / im.img.width)
                ctx.drawImage(im.blur, 0, 0)
                drawCover(ctx as SKRSContext2D, im.img, 0, FLU_BOTTOM - ih, REEL_W, ih, 1 + 0.04 * local)
              } else if (!montaj) {
                withTransition(si, t, (c) => drawPhotoShot(c, si, t))
              } else {
                // büyük kutuyu doldurur, odak noktası korunur; hareket photoMotion.ts'te
                const fy = dsg?.faceTop && im.img.height > im.img.width ? Math.min(im.focus.y, 0.28) : im.focus.y
                const [by, bh] = full ? [0, REEL_H] : [box.top - Math.round(SPLIT_Y * (1 - enter)), box.h]
                drawMovingCover(ctx as unknown as SKRSContext2D, im.img, { x: im.focus.x, y: fy }, 0, by, REEL_W, bh, photoEffects.get(sc.media) ?? 0, t - sc.start)
              }
              if (weather) drawWeather(ctx as unknown as SKRSContext2D, weather, t, REEL_W, full ? REEL_H : box.h)
            }
          }
        }
        // üst/alt geçiş + «N» işareti (+ AI ses etiketi): sahne başına hazırlanan katman
        // Sosyal Haber: logo / geçiş yok — yalnız alt kısımda hafif koyulaştırma (yazı okunsun); filigran sağ üstte dikey
        if (montaj === 'bolunmus') {
          const bi = bottomImgFor(si)
          if (bi) drawSplitBottom(ctx as unknown as SKRSContext2D, bi.img, (bi.same ? 1.6 : 1) + 0.06 * local, enter)
          ctx.drawImage(darkChrome(), 0, 0)
        } else if (serif) {
          ctx.save()
          if (montaj === 'konusan') ctx.globalAlpha = 1 - 0.45 * span(t, openSec - 0.4, openSec + 0.4)
          ctx.drawImage(darkChrome(), 0, 0)
          ctx.restore()
        } else {
          if (montaj === 'gonderi') {
            ctx.fillStyle = `rgba(4,8,18,${0.35 * span(t, 0.8, 1.4)})`
            ctx.fillRect(0, 0, REEL_W, REEL_H)
          }
          if (dsg) {
            const chunks = wordChunks(sc.text, 4)
            const ca = Math.min(span(t, sc.start + 0.1, sc.start + 0.45), si < scenes.length - 1 ? 1 - span(t, sc.start + sc.dur - 0.22, sc.start + sc.dur) : 1)
            dsg.draw(ctx as unknown as SKRSContext2D, { t, chunk: chunks[chunkIndexAt(chunks.length, local)] ?? '', chunkK: ca, hasMedia: true })
          }
          ctx.drawImage(full ? sosyalChrome() : chromeFor(curArea), 0, 0)
        }

        if (konumOn) {
          drawKonumBadge(ctx, konum, SAFE.x - 30 + 84 + 14, 86)
          if (lensMap) drawKonumLens(ctx, t, lensMap, span(t, introEnd - 0.2, introEnd + 0.4))
        }
        if (konumOn && voiced && input.aiVoiceLabel !== false) drawAiVoiceBadge(ctx, 1, SAFE.x - 30, 44 + 84 + 40)
        // HABERE AI GÖRÜNTÜ: temsili klip oynarken şeffaflık etiketi (olayın kendi görüntüsü sanılmasın)
        const curMedia = input.sceneMedia[sc.media]
        if (curMedia?.kind === 'video' && curMedia.ai) {
          const fade = Math.min(span(t, sc.start, sc.start + 0.25), si < scenes.length - 1 ? 1 - span(t, sc.start + sc.dur - 0.2, sc.start + sc.dur) : 1)
          drawAiFootageBadge(ctx, fade, SAFE.x - 30, 44 + 84 + 40 + (konumOn && voiced && input.aiVoiceLabel !== false ? 48 : 0))
        }

        // sahne cümlesi: belirir, yukarı kayar; sahne sonunda söner
        // konum: ilk cümle açılış paneli kalkarken gelir
        const tStart = si === 0 && konumOn ? Math.max(sc.start, introEnd - 0.35) : sc.start
        const tin = span(t, tStart + 0.1, tStart + 0.45)
        const tout = si < scenes.length - 1 ? 1 - span(t, sc.start + sc.dur - 0.22, sc.start + sc.dur) : 1
        const a = Math.min(tin, tout)
        if (konumOn && t >= introEnd - 0.35) {
          ctx.drawImage(lower.canvas, 0, LOW_TOP)
          drawNarration(sc.text, local, a)
        } else if (a > 0 && montaj === 'bolunmus') {
          // önce haberin başlığı, sonra cümleleri: aynı yerde, kalın ve sola yaslı
          drawSocialHeadline(ctx as unknown as SKRSContext2D, si === 0 ? input.headline : sc.text, a, 0, 1580)
        }
      }
      if (montaj) {
        const c = ctx as unknown as SKRSContext2D
        const outA = si < scenes.length - 1 ? 1 - span(t, sc.start + sc.dur - 0.2, sc.start + sc.dur) : 1
        if (montaj === 'sosyal') {
          if (t < Math.max(voiceStart, 3.5) && t < endStart) {
            // açılış: haberin kendi sesi duyulurken başlık (sola yaslı, kalın, gölgeli)
            const tailOut = Math.max(voiceStart, 3.5)
            // başlık sönmez: son 0,9 sn'de harf harf silinir, görüntü temiz kalır
            drawSocialHeadline(c, input.headline, span(t, 0.15, 0.55), span(t, tailOut - 1, tailOut - 0.1))
          } else if (sc.text && t < endStart) {
            // anlatım: seslendirmeyle eş zamanlı 2–3 kelimelik altyazı (ortalı)
            const from = Math.max(sc.start, voiceStart)
            const chunks = wordChunks(sc.text)
            const lv = Math.max(0, Math.min(1, (t - from) / Math.max(0.5, sc.start + sc.dur - from)))
            drawSocialChunk(c, chunks[chunkIndexAt(chunks.length, lv)] ?? '', Math.min(span(t, from + 0.02, from + 0.14), outA))
          }
        } else if (serif || montaj === 'gonderi') {
          const gone = 1 - span(t, endStart - 0.35, endStart)
          if (t < endStart) {
            const speaking = montaj === 'konusan'
            const headOut = person ? 3 : openSec
            if (ringAt) drawRing(c, ringAt, span(t, 1.2, 2.2), t, outA)
            if (post) drawPostCard(c, post, t - 0.8, gone)
            else if (!speaking) drawSerifHeadline(c, input.headline, t - 0.2, gone)
            else {
              drawSerifHeadline(c, input.headline, t - 0.2, 1 - span(t, headOut - 0.4, headOut))
              if (person) drawPersonName(c, person, t - headOut - 0.1, 1 - span(t, openSec - 0.4, openSec))
            }
            // anlatım: seslendirmeyle (konuşan kişide sahneyle) eş zamanlı kelime parçaları
            const from = Math.max(sc.start, voiced ? voiceStart : 0)
            if (sc.text && t >= from) {
              const chunks = wordChunks(sc.text)
              const lv = Math.max(0, Math.min(1, (t - from) / Math.max(0.5, sc.start + sc.dur - from)))
              const chunk = chunks[chunkIndexAt(chunks.length, lv)] ?? ''
              const ca = Math.min(span(t, from + 0.02, from + 0.14), outA, gone)
              if (speaking || post) drawSocialChunk(c, chunk, ca)
              else if (t > 1.2) drawSerifCaption(c, chunk, ca)
            }
          }
        } else if (montaj === 'hizli') {
          const chunks = wordChunks(sc.text)
          drawWordChunk(c, chunks[chunkIndexAt(chunks.length, local)] ?? '', Math.min(span(t, sc.start + 0.04, sc.start + 0.16), outA))
        } else if (montaj === 'kaynak') {
          drawSourceCard(c, sc.text, input.sourceName ?? null, Math.min(span(t, sc.start + 0.1, sc.start + 0.45), outA))
        }
      }
      // DİKEY FİLİGRAN: her sahne düzeninde (montaj olsun olmasın) aynı; yalnız NaHaber imzalı videoda
      drawBrandWatermark(ctx as unknown as SKRSContext2D, t, endStart, brand)
      if (introMap && t < introEnd) {
        drawKonumIntro(ctx, t, introMap, konum, input.headline, cat, (text, maxW) => wrapLines((x) => ctx.measureText(x).width, text, maxW))
        if (!brand.sig || brand.sig.name) ctx.drawImage(brand.mark, SAFE.x - 30, 44, 84, 84)
      }
      endCard(ctx, brand, 'minimal', t - endStart, t, 'Haberin tamamı', outro)
      await enc.frame(canvas)
      if (i % 45 === 0) jobProgress(i / frames, `Kare ${i} / ${frames}`)
    }
    await frameGen?.return(undefined)
    await enc.finish()
    return { mp4: await fs.readFile(outPath), seconds: total, usedOriginalSound } as ReelResult & { usedOriginalSound: boolean }
  } finally {
    await fs.rm(work, { recursive: true, force: true }).catch(() => {})
  }
}
