import 'server-only'
import { fullStoryCta } from '@/lib/siteMode'

/**
 * KATEGORİ KARTI — şablon seçilmeyen haber videosu (1080×1920, 30 fps).
 * Onaylanan tuval: https://claude.ai/artifact/VyWzERQv82L2D8uc9VriXi
 *
 * Görsel / video üstten ekranın 2/3'ünü kaplar (bant · kart · büyük), arkası aynı görselin
 * flu hali; altta «KATEGORİ | HABER» etiketleri, daktilo başlık, özet. Ses düzeni eski kartla
 * aynı: seslendirme + altyapı (stok ya da müzik deposundan) + efektler.
 */
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createCanvas, loadImage, type Canvas, type Image, type SKRSContext2D } from '@napi-rs/canvas'
import { REEL_FPS, REEL_H, REEL_W, TYPE_CPS, buildTimeline, clickTimes, wrapLines } from './timeline'
import { audioFilterGraph, buildFxTrack, readWav, wavSeconds, writeWav } from './audio'
import {
  FONT_MD, FONT_SERIF, FONT_XB, INTRO_SECONDS, OUTRO_SECONDS, RED, SAFE, WHITE,
  audioDir, bedPath, clamp01, drawCover, endCard, ensureFonts, introOverlay, loadBrand, newCanvas,
  brandWord, voiceEnvelope, progressBar, resolveFfmpegPath, resolveMusic, roundRectPath, signatureBrand, slantPath, span, spawnEncoder, videoFrames, drawAiVoiceBadge,
} from './reelTheme'
import { PHOTO_H, photoRect, type CategoryLook } from './categoryLook'
import { containIn, coverPan, findSplitColumn, fitsByCover, focusPoint, planPhotoLayout } from './photoFit'
import { drawPresenterCharacter } from './presenterCharacter'
import type { ReelInput, ReelResult } from './renderReel'
import { drawBrandWatermark } from './montageLayouts'

/** reelService bu adı yakalayıp fotoğraflarla yeniden üretir (renderDynamic'teki ile aynı ad). */
class RenderBudgetError extends Error {
  constructor(readonly projectedMs: number) {
    super(`reels: render would take ~${Math.round(projectedMs / 1000)} s (over budget)`)
    this.name = 'RenderBudgetError'
  }
}

const TEXT_X = 60
/** Sağdaki beğen / yorum sütununa taşmaz. */
const TEXT_W = REEL_W - TEXT_X - 150
const CHIP_H = 52
const CHIP_Y = PHOTO_H - 40
const BUDGET_PROBE_FRAMES = 90

/** Etiket: düz zemin; strip → solda kategori rengi şerit; pulse → yanıp sönen nokta (son dakika). */
function chip(ctx: SKRSContext2D, x: number, y: number, text: string, c: { bg: string; fg: string; border?: string; strip?: string; pulse?: boolean }, t = 0): number {
  ctx.font = `27px ${FONT_XB}`
  const lead = c.strip ? 14 : c.pulse ? 34 : 0
  const w = ctx.measureText(text).width + 44 + lead
  if (c.bg !== 'transparent') {
    ctx.fillStyle = c.bg
    ctx.fillRect(x, y, w, CHIP_H)
  }
  if (c.strip) {
    ctx.fillStyle = c.strip
    ctx.fillRect(x, y, 12, CHIP_H)
  }
  if (c.pulse) {
    const k = 0.5 + 0.5 * Math.sin(t * 6)
    ctx.fillStyle = `rgba(255,255,255,${0.25 + 0.3 * k})`
    ctx.beginPath()
    ctx.arc(x + 28, y + CHIP_H / 2, 9 + 5 * k, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = WHITE
    ctx.beginPath()
    ctx.arc(x + 28, y + CHIP_H / 2, 8, 0, Math.PI * 2)
    ctx.fill()
  }
  if (c.border) {
    ctx.strokeStyle = c.border
    ctx.lineWidth = 3
    ctx.strokeRect(x + 1.5, y + 1.5, w - 3, CHIP_H - 3)
  }
  ctx.fillStyle = c.fg
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + 22 + lead, y + CHIP_H / 2 + 2)
  return w
}

/** Logo satırı: Instagram / TikTok üst arayüzünün (kullanıcı adı, «Reels») altında. */
const HEADER_Y = SAFE.top - 20
/** Yazı bloğunun alt sınırı: altındaki açıklama ve düğmeler yazının üstüne gelmez. */
const TEXT_BOTTOM = SAFE.bottom

export async function renderCategory(input: ReelInput & { look: CategoryLook }, opts: { root?: string; budgetMs?: number } = {}): Promise<ReelResult> {
  const root = opts.root ?? process.cwd()
  ensureFonts(root)
  const ffmpeg = await resolveFfmpegPath()
  const look = input.look
  const intro = input.intro ?? 'soft'
  const outro = input.outro ?? 'mini'
  const music = input.musicFile ? null : resolveMusic(input.music, input.style ?? 'haber', input.breaking)
  const introS = INTRO_SECONDS[intro]
  const voiceWav = input.voiceWav!
  const work = await fs.mkdtemp(path.join(os.tmpdir(), 'reelk-'))
  try {
    const voiceSec = wavSeconds(voiceWav)
    // ---- metin yerleşimi (görselin alt kenarından başlar)
    // FERAH DÜZEN: başlık cümle düzeninde (tümü büyük harf değil), ölçülü boyut; özet küçük
    const SS = 32
    const SL = 44
    const m = createCanvas(10, 10).getContext('2d')
    const headSrc = input.headline
    // uzun başlık kesilmesin: 3 satıra sığmazsa yazı küçülür, 4 satıra çıkar
    const fit = (size: number, max: number) => {
      m.font = `${size}px ${look.serif ? FONT_SERIF : FONT_XB}`
      return wrapLines((s) => m.measureText(s).width, headSrc, TEXT_W, max)
    }
    const sizes = look.serif ? [60, 54, 48] : [58, 52, 46]
    let HS = sizes[0]!
    let headLines = fit(HS, 3)
    for (const [k, size] of sizes.entries()) {
      HS = size
      headLines = fit(size, k === 0 ? 3 : 4)
      if (!headLines[headLines.length - 1]!.endsWith('…')) break
    }
    const HL = Math.round(HS * (look.serif ? 1.15 : 1.12))
    m.font = `${SS}px ${FONT_MD}`
    // dört satırlık başlıkta özet tek satır (alt kenardaki Instagram yazılarının altında kalmasın)
    const sumLines = wrapLines((s) => m.measureText(s).width, input.summary, TEXT_W, headLines.length >= 4 ? 1 : 2)
    const headText = headLines.join('\n')
    const tl = buildTimeline(voiceSec, headText.length, introS, OUTRO_SECONDS[outro])
    // VİDEO: tam ekran (kırpmasız değil, ekranı doldurur); yazı bloğu alttan güvenli sınıra oturur.
    // Fotoğraf: görsel üstte, yazı görselin altından başlar; sığmazsa yukarı kayar (alt sınır aşılmaz).
    const isVideo = input.media.kind === 'video'
    const blockH = CHIP_H + 26 + headLines.length * HL + (sumLines.length ? 40 + sumLines.length * SL : 0)
    // ÇOK GÖRSEL (3 Ara 2026): videosuz haberde haberin BÜTÜN görselleri sırayla, geçiş efektleriyle
    const photos: Array<Image | Canvas> = []
    if (input.media.kind === 'image') {
      for (const buf of [input.media.data, ...(input.media.more ?? [])]) {
        const im = await loadImage(buf).catch(() => null)
        if (im && im.width > 0 && im.height > 0) photos.push(im)
      }
    }
    // KOLAJ (4 Ara 2026): ortasında ayırıcı olan yan yana iki fotoğraf iki ayrı slayt olur
    if (photos[0] && !input.photoTextCards && photos[0].width / photos[0].height >= 1.3) {
      const halves = splitCollage(photos[0])
      if (halves) photos.splice(0, 1, ...halves)
    }
    // GÖRSEL YERLEŞİMİ (4 Ara 2026): oranına göre tam ekran / alanı doldur / kırpmadan göster
    const baseRect = photoRect(look.placement, !!look.band)
    const plan = isVideo || !photos[0]
      ? null
      : planPhotoLayout({
          w: photos[0].width,
          h: photos[0].height,
          base: baseRect,
          blockH,
          defaultChipY: Math.min(CHIP_Y, TEXT_BOTTOM - blockH),
          textCard: !!input.photoTextCards,
          screen: { w: REEL_W, h: REEL_H },
          topMin: look.band ? 340 : 310,
          bottom: TEXT_BOTTOM,
        })
    const chipY = isVideo ? TEXT_BOTTOM - blockH : plan ? plan.chipY : Math.min(CHIP_Y, TEXT_BOTTOM - blockH)
    const headY = chipY + CHIP_H + 26
    const sumY = headY + headLines.length * HL + 40
    const tagIn = Math.max(0.1, tl.typeStart - 0.3)

    // ---- ses
    const adir = audioDir(root)
    const load = async (f: string) => readWav(await fs.readFile(path.join(adir, f)))
    const fx = buildFxTrack(
      {
        // açılış logosu yok: «minimal» girişte açılış sesi de çalmaz (logo ve ses yalnız kapanışta)
        intro: intro === 'minimal' ? { ...(await load('click.wav')), data: new Float32Array(0) } : await load(`intro-${intro}.wav`),
        outro: await load(outro === 'follow' ? 'outro-follow.wav' : outro === 'short' ? 'outro-short.wav' : 'outro-soft.wav'),
        click: await load('click.wav'),
        whooshUp: await load('whoosh-up.wav'),
        whooshDown: await load('whoosh-down.wav'),
      },
      tl,
      clickTimes(headText, tl.typeStart),
      [{ clip: 'whooshUp', at: tagIn - 0.05, gain: 0.05 }],
    )
    const voicePath = path.join(work, 'voice.wav')
    const fxPath = path.join(work, 'fx.wav')
    const outPath = path.join(work, 'reel.mp4')
    await fs.writeFile(voicePath, voiceWav)
    await fs.writeFile(fxPath, writeWav(fx))
    const bed = input.musicFile ?? bedPath(root, music)
    const enc = spawnEncoder(ffmpeg, {
      voice: voicePath, bed, fx: fxPath, bedStart: input.musicStartSec ?? 0,
      filter: audioFilterGraph(tl.voiceStart, bed ? input.musicVolume ?? 0.9 : 0, { total: tl.total }), total: tl.total, out: outPath,
      effect: input.effect ?? null, sticker: input.sticker ?? null, stickerSlot: input.stickerSlot, stickerUntil: tl.endStart,
    })

    // ---- görsel
    // İMZA: NaHaber dışı imzada logo yerine imza
    const brand = await signatureBrand(await loadBrand(root), input.signature)
    const image: Image | Canvas | null = photos[0] ?? null
    // her görselin ilgi noktası (kırpma yüze / konuya göre)
    const focus = photos.map((p) => focusOf(p))
    // videoda sunucu kartı yok (görüntünün üstünü kapatmasın)
    // sunucu adı / kartı ekranda yok (görüntüyü kapatmasın, ekran ferah kalsın)
    const R = isVideo ? { x: 0, y: 0, w: REEL_W, h: REEL_H, r: 0 } : plan ? plan.rect : baseRect
    const vid = input.media.kind === 'video' ? videoFrames(ffmpeg, input.media.path, tl.frames, R.w, R.h) : null
    const vidCanvas = createCanvas(R.w, R.h)
    const vctx = vidCanvas.getContext('2d')
    const vidData = vctx.createImageData(R.w, R.h)
    let haveVid = false
    // flu zemin: küçük kopya büyütülür (bir kez; videoda 10 karede bir)
    const tiny = createCanvas(27, 48)
    const tctx = tiny.getContext('2d')
    const bg = createCanvas(REEL_W, REEL_H)
    const bgx = bg.getContext('2d')
    const refreshBackdrop = (src: Image | Canvas | null) => {
      bgx.fillStyle = '#0b0d12'
      bgx.fillRect(0, 0, REEL_W, REEL_H)
      if (src) {
        drawCover(tctx, src, 0, 0, 27, 48)
        bgx.imageSmoothingEnabled = true
        bgx.imageSmoothingQuality = 'high'
        if (look.gray) bgx.filter = 'grayscale(1)'
        bgx.drawImage(tiny, 0, 0, REEL_W, REEL_H)
        bgx.filter = 'none'
      }
      bgx.fillStyle = 'rgba(7,9,13,0.38)'
      bgx.fillRect(0, 0, REEL_W, REEL_H)
      const g = bgx.createLinearGradient(0, 0, 0, REEL_H)
      g.addColorStop(0, 'rgba(7,9,13,0.30)')
      g.addColorStop(0.32, 'rgba(7,9,13,0.10)')
      g.addColorStop(0.58, 'rgba(7,9,13,0.72)')
      g.addColorStop(1, 'rgba(7,9,13,0.94)')
      bgx.fillStyle = g
      bgx.fillRect(0, 0, REEL_W, REEL_H)
      if (look.tint) {
        bgx.fillStyle = look.tint
        bgx.fillRect(0, 0, REEL_W, REEL_H)
      }
      if (look.grid) {
        bgx.save()
        bgx.globalAlpha = 0.16
        bgx.strokeStyle = '#60a5fa'
        bgx.lineWidth = 2
        for (let x = 0; x <= REEL_W; x += 84) { bgx.beginPath(); bgx.moveTo(x, 0); bgx.lineTo(x, REEL_H); bgx.stroke() }
        for (let y = 0; y <= REEL_H; y += 84) { bgx.beginPath(); bgx.moveTo(0, y); bgx.lineTo(REEL_W, y); bgx.stroke() }
        bgx.restore()
      }
    }
    refreshBackdrop(image)
    const show = slideshowPlan(photos.length, tl.endStart)
    let backdropFor = 0
    // büyük yerleşim: görselin alt kenarı flu zemine erir
    const fadeC = look.placement === 'buyuk' ? createCanvas(R.w, R.h) : null
    const fctx = fadeC?.getContext('2d') ?? null

    const drawPhoto = (ctx: SKRSContext2D, p: number, t: number) => {
      const target = fctx ?? ctx
      const ox = fctx ? 0 : R.x
      const oy = fctx ? 0 : R.y
      if (fctx) {
        fctx.globalCompositeOperation = 'source-over'
        fctx.clearRect(0, 0, R.w, R.h)
      }
      target.save()
      if (plan?.mode === 'contain' && R.r) roundRectPath(target, ox, oy, R.w, R.h, R.r)
      else {
        target.beginPath()
        target.rect(ox, oy, R.w, R.h)
      }
      target.clip()
      if (look.gray) target.filter = 'grayscale(1)'
      if (photos.length > 1) {
        const f = slideAt(show, t)
        if (f.index !== backdropFor) {
          backdropFor = f.index
          refreshBackdrop(photos[f.index]!)
        }
        // her görsel yavaşça yakınlaşır, yönü sırayla değişir (Ken Burns)
        const kb = (k: number, lp: number, extra = 1) => drawFitted(target, photos[k]!, focus[k]!, ox, oy, R.w, R.h, (1.03 + 0.06 * lp) * extra)
        if (f.next == null || f.mix <= 0) kb(f.index, f.local)
        else drawTransition(target, f.kind, f.mix, { x: ox, y: oy, w: R.w, h: R.h }, () => kb(f.index, f.local), (extra) => kb(f.next!, 0, extra), look.accent)
      } else if (image) drawFitted(target, image, focus[0]!, ox, oy, R.w, R.h, 1.02 + 0.06 * p)
      else if (haveVid) target.drawImage(vidCanvas, ox, oy)
      target.filter = 'none'
      target.restore()
      if (fctx && fadeC) {
        const g = fctx.createLinearGradient(0, R.h * 0.78, 0, R.h)
        g.addColorStop(0, 'rgba(0,0,0,1)')
        g.addColorStop(1, 'rgba(0,0,0,0)')
        fctx.globalCompositeOperation = 'destination-in'
        fctx.fillStyle = g
        fctx.fillRect(0, 0, R.w, R.h)
        fctx.globalCompositeOperation = 'source-over'
        ctx.drawImage(fadeC, R.x, R.y)
      }
    }

    const cat = (look.chipText ?? (input.breaking ? 'SON DAKİKA' : input.category)).toLocaleUpperCase('tr-TR')
    // konum rozeti yok: ekran ferah kalsın (il, etiket ve açıklamada zaten var)
    const placeLabel: string | null = null
    void placeLabel
    const headerY = HEADER_Y
    const { canvas, ctx } = newCanvas()
    const renderStart = Date.now()
    // SUNUCU KARAKTER: sesin düzeyiyle canlanır (ücretsiz; ağız hareketi yok, beden ve baş hareketi)
    const charImg = input.presenterCharacter?.png ? await loadImage(input.presenterCharacter.png).catch(() => null) : null
    const charLevel = charImg ? voiceEnvelope(readWav(voiceWav), tl.voiceStart, tl.frames, REEL_FPS) : null

    for (let i = 0; i < tl.frames; i++) {
      if (opts.budgetMs && vid && i === BUDGET_PROBE_FRAMES) {
        const projected = ((Date.now() - renderStart) / i) * tl.frames
        if (projected > opts.budgetMs) {
          await vid.return(undefined)
          await enc.finish().catch(() => {})
          throw new RenderBudgetError(projected)
        }
      }
      const t = i / REEL_FPS
      const mainP = clamp01((t - introS) / Math.max(0.1, tl.endStart - introS))
      if (vid) {
        const nx = await vid.next()
        if (!nx.done) {
          vidData.data.set(nx.value)
          vctx.putImageData(vidData, 0, 0)
          // tam ekran videoda flu zemin görünmez: yenilemeye gerek yok
          haveVid = true
        }
      }
      ctx.drawImage(bg, 0, 0)

      // görsel
      if (isVideo) {
        if (haveVid) ctx.drawImage(vidCanvas, 0, 0)
        const gt = ctx.createLinearGradient(0, 0, 0, 420)
        gt.addColorStop(0, 'rgba(0,0,0,0.5)')
        gt.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = gt
        ctx.fillRect(0, 0, REEL_W, 420)
      } else if (look.placement === 'kart' && plan?.mode !== 'full') {
        ctx.save()
        if (look.glow) {
          ctx.shadowColor = look.accent
          ctx.shadowBlur = 90
        } else {
          ctx.shadowColor = 'rgba(0,0,0,0.55)'
          ctx.shadowBlur = 60
          ctx.shadowOffsetY = 30
        }
        roundRectPath(ctx, R.x, R.y, R.w, R.h, R.r)
        ctx.fillStyle = '#000'
        ctx.fill()
        ctx.restore()
        ctx.save()
        roundRectPath(ctx, R.x, R.y, R.w, R.h, R.r)
        ctx.clip()
        drawPhoto(ctx, mainP, t)
        ctx.restore()
        roundRectPath(ctx, R.x, R.y, R.w, R.h, R.r)
        ctx.strokeStyle = look.glow ? look.accent : 'rgba(255,255,255,0.14)'
        ctx.lineWidth = look.glow ? 6 : 3
        ctx.stroke()
      } else {
        if (look.placement === 'bant') {
          ctx.save()
          ctx.shadowColor = 'rgba(0,0,0,0.45)'
          ctx.shadowBlur = 80
          ctx.shadowOffsetY = 40
          ctx.fillStyle = '#000'
          ctx.fillRect(R.x, R.y, R.w, R.h)
          ctx.restore()
        }
        drawPhoto(ctx, mainP, t)
        // logonun okunması için üstte hafif karartma
        const gt = ctx.createLinearGradient(0, 0, 0, 330)
        gt.addColorStop(0, 'rgba(0,0,0,0.55)')
        gt.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = gt
        ctx.fillRect(0, 0, REEL_W, 330)
      }
      // okunurluk: yazı bloğunun arkası koyulaşır (görsel / video ne olursa olsun)
      // kırpılmadan gösterilen görselin üstü karartılmaz: geçiş yazının hemen üstünden başlar
      const gTop = plan?.mode === 'contain' ? chipY - 70 : chipY - 320
      const gb = ctx.createLinearGradient(0, gTop, 0, REEL_H)
      gb.addColorStop(0, 'rgba(5,7,11,0)')
      gb.addColorStop(0.45, 'rgba(5,7,11,0.78)')
      gb.addColorStop(1, 'rgba(5,7,11,0.94)')
      ctx.fillStyle = gb
      ctx.fillRect(0, gTop, REEL_W, REEL_H - gTop)
      progressBar(ctx, mainP)

      // son dakika şeridi
      if (look.band) {
        ctx.fillStyle = RED
        ctx.fillRect(0, 0, REEL_W, 96)
        const pulse = 0.5 + 0.5 * Math.sin(t * 6)
        ctx.fillStyle = `rgba(255,255,255,${0.25 + 0.25 * pulse})`
        ctx.beginPath()
        ctx.arc(SAFE.x + 12, 48, 12 + 8 * pulse, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = WHITE
        ctx.beginPath()
        ctx.arc(SAFE.x + 12, 48, 12, 0, Math.PI * 2)
        ctx.fill()
        ctx.font = `40px ${FONT_XB}`
        ctx.textBaseline = 'middle'
        ctx.fillText('SON DAKİKA', SAFE.x + 44, 50)
      }
      if (look.ribbon) {
        ctx.save()
        ctx.translate(REEL_W - 120, 120)
        ctx.rotate(Math.PI / 4)
        ctx.fillStyle = '#111'
        ctx.fillRect(-260, -27, 520, 54)
        ctx.strokeStyle = '#444'
        ctx.lineWidth = 3
        ctx.strokeRect(-260, -27, 520, 54)
        ctx.restore()
      }
      // logo: üstte yalnız küçük «N» işareti (Aralık 2026 kullanıcı kararı)
      if (!brand.sig || brand.sig.name) {
        const hy = -100 + 144 * span(t, Math.max(0, introS - 0.1), introS + 0.4)
        ctx.save()
        ctx.shadowColor = 'rgba(0,0,0,0.5)'
        ctx.shadowBlur = 12
        ctx.drawImage(brand.mark, SAFE.x - 30, hy, 84, 84)
        ctx.restore()
        if (input.aiVoiceLabel !== false) drawAiVoiceBadge(ctx, 1, undefined, hy + 42)
      } else if (input.aiVoiceLabel !== false) drawAiVoiceBadge(ctx)

      // etiketler
      const k = span(t, tagIn, tagIn + 0.45)
      const slide = (1 - k) * -700
      if (look.skew) {
        ctx.fillStyle = look.accent
        // şerit başlığın üstüne taşmaz: alt kenarı başlıktan 12 px yukarıda biter
        slantPath(ctx, -60 + slide, chipY - 14, 690, CHIP_H + 28, 24)
        ctx.fill()
      }
      let x = TEXT_X + slide
      x += chip(ctx, x, chipY, cat, look.chip, t)
      if (look.second) x += 10 + chip(ctx, x + 10, chipY, look.second.text, look.second, t)

      // daktilo başlık
      const shown = Math.max(0, Math.min(headText.length, Math.floor((t - tl.typeStart) * TYPE_CPS)))
      const typed = headText.slice(0, shown).split('\n')
      ctx.font = `${HS}px ${look.serif ? FONT_SERIF : FONT_XB}`
      ctx.fillStyle = WHITE
      ctx.textBaseline = 'top'
      ctx.shadowColor = 'rgba(0,0,0,0.35)'
      ctx.shadowBlur = 12
      typed.forEach((line, n) => ctx.fillText(line, TEXT_X, headY + n * HL))
      ctx.shadowBlur = 0
      const caretOn = shown < headText.length || (Math.floor(t * 2) % 2 === 0 && t < tl.summaryStart + 1)
      if (caretOn && t >= tl.typeStart - 0.2 && t < tl.endStart) {
        const cx = TEXT_X + ctx.measureText(typed[typed.length - 1] ?? '').width + 8
        ctx.fillStyle = look.line
        ctx.fillRect(cx, headY + HL * (typed.length - 1) + 6, 9, HS - 4)
      }

      // özet (kısa renkli çizgiyle)
      if (t >= tl.summaryStart && sumLines.length) {
        const s = span(t, tl.summaryStart, tl.summaryStart + 0.5)
        ctx.save()
        ctx.globalAlpha = s
        ctx.fillStyle = look.line
        ctx.fillRect(TEXT_X, sumY - 22, 100 * s, 9)
        ctx.font = `${SS}px ${FONT_MD}`
        ctx.fillStyle = 'rgba(255,255,255,0.88)'
        sumLines.forEach((line, n) => ctx.fillText(line, TEXT_X, sumY + n * SL + Math.round(20 * (1 - s))))
        ctx.restore()
      }

      if (charImg && charLevel) drawPresenterCharacter(ctx, charImg, { t, level: charLevel[i] ?? 0, footY: chipY - 14, enter: introS, exit: tl.endStart })
      introOverlay(ctx, brand, intro, t)
      drawBrandWatermark(ctx, t, tl.endStart, brand)
      endCard(ctx, brand, intro, t - tl.endStart, t, fullStoryCta(), outro)
      await enc.frame(canvas)
    }
    await enc.finish()
    return { mp4: await fs.readFile(outPath), seconds: tl.total, timeline: tl }
  } finally {
    await fs.rm(work, { recursive: true, force: true }).catch(() => {})
  }
}


// ---------------------------------------------------------------- çok görsel
export type SlideKind = 'fade' | 'push' | 'zoom' | 'wipe' | 'slideUp'
const SLIDE_KINDS: SlideKind[] = ['push', 'zoom', 'wipe', 'fade', 'slideUp']
const SLIDE_TR_S = 0.6
const SLIDE_MIN_SEC = 1.6

/** Görsel sayısı ve süre: her görsel en az 1,6 sn ekranda kalır; sığmayanlar için süre yetmezse son görseller düşer. */
export function slideshowPlan(count: number, endSec: number): { n: number; len: number } {
  const n = Math.max(1, Math.min(count, Math.floor(Math.max(0, endSec) / SLIDE_MIN_SEC) || 1))
  return { n, len: Math.max(0.1, endSec) / n }
}

/** t anında hangi görsel, sıradakine geçişin neresi (mix 0→1), hangi efekt. Son görsel kapanışa kadar kalır. */
export function slideAt(plan: { n: number; len: number }, t: number): { index: number; local: number; next: number | null; mix: number; kind: SlideKind } {
  const idx = Math.max(0, Math.min(plan.n - 1, Math.floor(Math.max(0, t) / plan.len)))
  const local = Math.max(0, Math.min(1, (t - idx * plan.len) / plan.len))
  const nextStart = (idx + 1) * plan.len
  const tr = Math.min(SLIDE_TR_S, plan.len * 0.4)
  const hasNext = idx + 1 < plan.n
  const raw = hasNext ? (t - (nextStart - tr)) / tr : 0
  const mix = Math.max(0, Math.min(1, raw))
  return { index: idx, local, next: hasNext ? idx + 1 : null, mix: mix * mix * (3 - 2 * mix), kind: SLIDE_KINDS[idx % SLIDE_KINDS.length]! }
}

function drawTransition(
  ctx: SKRSContext2D,
  kind: SlideKind,
  e: number,
  r: { x: number; y: number; w: number; h: number },
  cur: () => void,
  next: (zoom: number) => void,
  accent: string,
): void {
  if (kind === 'push') {
    ctx.save(); ctx.translate(-r.w * e, 0); cur(); ctx.restore()
    ctx.save(); ctx.translate(r.w * (1 - e), 0); next(1); ctx.restore()
    return
  }
  if (kind === 'slideUp') {
    cur()
    ctx.save(); ctx.translate(0, r.h * (1 - e)); next(1); ctx.restore()
    return
  }
  if (kind === 'wipe') {
    cur()
    const w = r.w * e
    ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, w, r.h); ctx.clip(); next(1); ctx.restore()
    if (e > 0 && e < 1) {
      ctx.save(); ctx.fillStyle = accent; ctx.globalAlpha = 0.9; ctx.fillRect(r.x + w - 4, r.y, 8, r.h); ctx.restore()
    }
    return
  }
  cur()
  ctx.save(); ctx.globalAlpha = e
  next(kind === 'zoom' ? 1.22 - 0.22 * e : 1)
  ctx.restore()
}


// ---------------------------------------------------------------- görsel yerleşimi (4 Ara 2026)
const GW = 48

function grayOf(img: Image | Canvas, W: number, H: number): Uint8Array {
  const c = createCanvas(W, H)
  const x = c.getContext('2d')
  x.drawImage(img as Image, 0, 0, W, H)
  const d = x.getImageData(0, 0, W, H).data
  const g = new Uint8Array(W * H)
  for (let i = 0; i < W * H; i++) g[i] = Math.round(0.299 * d[i * 4]! + 0.587 * d[i * 4 + 1]! + 0.114 * d[i * 4 + 2]!)
  return g
}

export function focusOf(img: Image | Canvas): { x: number; y: number } {
  try {
    const H = Math.max(8, Math.round((GW * img.height) / img.width))
    return focusPoint(grayOf(img, GW, H), GW, H)
  } catch {
    return { x: 0.5, y: 0.45 }
  }
}

/** Yan yana iki fotoğraf (ortada açık / koyu ayırıcı) → iki ayrı görsel; ayırıcı yoksa null. */
function splitCollage(img: Image | Canvas): [Canvas, Canvas] | null {
  try {
    const W = 160
    const H = Math.max(20, Math.round((W * img.height) / img.width))
    const at = findSplitColumn(grayOf(img, W, H), W, H)
    if (at == null) return null
    const cut = Math.round(at * img.width)
    const trim = Math.max(2, Math.round(img.width * 0.012))
    const part = (sx: number, sw: number): Canvas => {
      const c = createCanvas(sw, img.height)
      c.getContext('2d').drawImage(img as Image, sx, 0, sw, img.height, 0, 0, sw, img.height)
      return c
    }
    const lw = cut - trim
    const rx = cut + trim
    if (lw < img.width * 0.25 || img.width - rx < img.width * 0.25) return null
    return [part(0, lw), part(rx, img.width - rx)]
  } catch {
    return null
  }
}

/**
 * Görseli alana çizer: oran yakınsa alanı doldurur (kırpma ilgi noktasına göre), değilse
 * kırpmadan sığdırır (en çok 1,5 kat büyütme) ve çevresini aynı görselin flu haliyle doldurur.
 */
export function drawFitted(
  ctx: SKRSContext2D,
  img: Image | Canvas,
  f: { x: number; y: number },
  x: number,
  y: number,
  w: number,
  h: number,
  zoom: number,
): void {
  if (fitsByCover(img.width, img.height, { w, h })) {
    const s = Math.max(w / img.width, h / img.height) * zoom
    drawCover(ctx, img, x, y, w, h, zoom, coverPan(f.x, img.width, w / s), coverPan(f.y, img.height, h / s))
    return
  }
  // flu dolgu: küçük kopya büyütülür
  const tiny = createCanvas(24, Math.max(8, Math.round((24 * h) / w)))
  drawCover(tiny.getContext('2d'), img, 0, 0, tiny.width, tiny.height)
  ctx.save()
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(tiny, x, y, w, h)
  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  ctx.fillRect(x, y, w, h)
  ctx.restore()
  const c = containIn(img.width, img.height, { x, y, w, h })
  const zx = (c.w * (zoom - 1)) / 2
  const zy = (c.h * (zoom - 1)) / 2
  ctx.drawImage(img as Image, c.x - zx, c.y - zy, c.w + 2 * zx, c.h + 2 * zy)
}
