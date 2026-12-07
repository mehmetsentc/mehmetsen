/**
 * YENİ HABER TARZLARI (Aralık 2026, «ekran kayıtlarından şablon önerileri» — A listesi).
 * Başka kurumların logo / ad / renk kimliği kullanılmaz; yalnız yerleşim fikri, NaHaber renkleriyle:
 *  • KUTULU    — her altyazı satırı ayrı kırmızı kutu; tarih + yer çipi
 *  • AJANS     — simge + kalın başlık, kırmızı çizgili alt bant (yer · tarih), küçük alt yazı
 *  • ÇERÇEVE   — koyu kırmızı-siyah çapraz zemin, üstte büyük harf başlık, görüntü kenarlı kartta
 *  • BANT      — üstte NaHaber bandı, altta büyük harf kalın başlık / alt yazı
 *  • SKOR      — tek büyük kelime (karaoke) + bilgi kartları (skor, alıntı, tarih şeridi)
 *  • MAGAZİN   — eğik alt yazı, kilit kelime sarı, köşede NaHaber rozeti
 *  • MANŞET    — fotoğrafın altında büyük serif manşet
 *  • TEKNOLOJİ — mor-lacivert zemin, kırmızı başlıklı kart + parlayan kilit kelime, vurgulu tek kelime
 * Saf çizim (I/O yok).
 */
import type { SKRSContext2D } from '@napi-rs/canvas'
import { FONT_ANTON, FONT_CASLON, FONT_CASLON_B, FONT_MD, FONT_SERIF, FONT_XB, SAFE, roundRectPath, span } from './reelTheme'
import { REEL_H, REEL_W, wrapLines } from './timeline'
import { categoryLook } from './categoryLook'
import { chunkAt, emphasisIndex, fitLines, scrim, sensitivePill, shadowOff, shadowOn, up, type NewsStyleFrame } from './newsStyles'
import { CATEGORY_STYLES, categoryChunking, categoryHeadStays, categoryKeepsBackdrop, drawCategoryStyle, type CategoryStyle } from './newsStyles3'

export const EXTRA_STYLES = ['kutulu', 'ajans', 'cerceve', 'bant', 'skor', 'magazin', 'manset', 'teknoloji', ...CATEGORY_STYLES] as const
export type ExtraStyle = (typeof EXTRA_STYLES)[number]
export const isExtraStyle = (v: unknown): v is ExtraStyle => typeof v === 'string' && (EXTRA_STYLES as readonly string[]).includes(v)

export type ExtraFrame = Omit<NewsStyleFrame, 'style'> & {
  style: ExtraStyle
  /** yatay video (bulanık zemin) */
  landscape: boolean
  /** haberde görsel / video var mı (Teknoloji kartında görüntü yerine kilit kelime) */
  hasMedia: boolean
  /** kategori renkleri (extraPalette) */
  pal: Palette
}

/**
 * KATEGORİYE GÖRE ŞEKİL (Aralık 2026): her tarz haberin kategori rengini alır (Kategori Kartı
 * paletiyle aynı: spor yeşil, ekonomi turuncu, siyaset mor, dünya mavi, magazin pembe, teknoloji
 * lacivert, sağlık camgöbeği …). Son dakika kırmızı; hassas haber gri ve sakin.
 */
export type Palette = {
  id: string
  /** ana renk (kutular, şeritler, kenarlar) */
  main: string
  /** açık ton (vurgu kelime, parıltı) */
  light: string
  /** koyu ton (zemin geçişi) */
  deep: string
  /** en koyu ton (kart zemini) */
  ink: string
}

function hexRgb(h: string): [number, number, number] {
  const m = h.replace('#', '')
  const v = m.length === 3 ? m.split('').map((c) => c + c).join('') : m
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)]
}
/** a rengini b'ye k oranında karıştırır (0 = a, 1 = b). */
export function mix(a: string, b: string, k: number): string {
  const x = hexRgb(a)
  const y = hexRgb(b)
  return '#' + x.map((v, i) => Math.round(v + (y[i]! - v) * k).toString(16).padStart(2, '0')).join('')
}
export function rgba(hex: string, a: number): string {
  const [r, g, b] = hexRgb(hex)
  return `rgba(${r},${g},${b},${a})`
}

export function extraPalette(category: string, breaking: boolean, sensitive: boolean): Palette {
  if (sensitive) return { id: 'hassas', main: '#52525b', light: '#d4d4d8', deep: '#27272a', ink: '#141416' }
  const lk = categoryLook({ categoryId: category, breaking })
  const main = lk.accent
  // açık ton: kategorinin çizgi rengi (kırmızıyla aynıysa ana rengin açığı)
  const light = lk.line && lk.line.toLowerCase() !== main.toLowerCase() && lk.line.toLowerCase() !== RED ? lk.line : mix(main, '#ffffff', 0.45)
  return { id: lk.id, main, light, deep: mix(main, '#000000', 0.62), ink: mix(main, '#000000', 0.86) }
}

const RED = '#e31b23'
const TX = SAFE.x
const TW = REEL_W - SAFE.x - SAFE.right

/** Çerçeve şablonunda görüntünün oturduğu kart (video bu kutuya yerleşir). */
export const CERCEVE_BOX = { x: 44, top: 470, w: REEL_W - 88, h: 1010, r: 34 } as const

/** Kelime grubu ayarı (en çok kelime, en çok harf) — tarza göre. */
export function extraChunking(s: ExtraStyle): [number, number] {
  switch (s) {
    case 'skor':
    case 'teknoloji':
      return [1, 14]
    case 'magazin':
      return [3, 24]
    case 'cerceve':
      return [4, 26]
    case 'bant':
      return [4, 28]
    case 'kutulu':
      return [6, 40]
    case 'ajans':
      return [7, 46]
    case 'manset':
      return [6, 44]
    default:
      return categoryChunking(s)
  }
}

/** Başlık bütün video boyunca kalır mı (yoksa konuşma başlayınca alt yazıya yer açar). */
export const extraHeadStays = (s: ExtraStyle) => s === 'ajans' || s === 'cerceve' || (isCategoryStyle(s) && categoryHeadStays(s))
const isCategoryStyle = (s: string): s is CategoryStyle => (CATEGORY_STYLES as readonly string[]).includes(s)

/** Başlıkta maç skoru (ör. «Trabzonspor, Çorum FK'yi 3-0 mağlup etti»). */
export function parseScore(headline: string): { home: string | null; away: string | null; a: number; b: number } | null {
  const m = headline.match(/(?:^|\s)(\d{1,2})\s*[-–]\s*(\d{1,2})(?=\s|[,.!]|$)/)
  if (!m) return null
  const a = Number(m[1])
  const b = Number(m[2])
  const before = headline.slice(0, m.index ?? 0)
  let home: string | null = null
  let away: string | null = null
  // «A, B'yi …» / «A, B ile …» / «A ile B …»
  const comma = before.match(/^\s*([^,]{2,30}),\s*([^,]{2,30}?)(?:['’](?:[yn]?[iıuü]|[yn]?[ae]|d[ae]n|t[ae]n|l[ae]))?(?:\s+(?:ile|karşısında|deplasmanında))?\s*$/u)
  const ile = before.match(/^\s*(.{2,30}?)\s+ile\s+(.{2,30}?)\s*$/u)
  if (comma) {
    home = comma[1]!.trim()
    away = comma[2]!.trim()
  } else if (ile) {
    home = ile[1]!.trim()
    away = ile[2]!.trim()
  }
  return { home, away, a, b }
}

/** Başlıktaki tırnak içi söz (alıntı kartı). */
export function parseQuote(headline: string): string | null {
  const m = headline.match(/[“"«']([^”"»']{8,90})[”"»']/)
  return m ? m[1]!.trim() : null
}

/** Teknoloji kartındaki parlayan kilit kelime: rakamlı kelime ya da en uzun kelime. */
export function keywordOf(headline: string): string {
  const all = headline.replace(/[“”"«»:;,!?]/g, ' ').split(/\s+/).filter(Boolean)
  // sayı + ardından gelen kelime: «72 AY», «5 BİN», «%40 ZAM»
  const n = all.findIndex((w) => /\d/.test(w))
  if (n >= 0) {
    const next = all[n + 1]?.replace(/['’].*$/, '')
    const unit = next && next.length <= 6 ? next : ''
    return up(`${all[n]!.replace(/[.]$/, '')} ${unit}`.trim())
  }
  const words = all.map((w) => w.replace(/[.]/g, '')).filter((w) => w.length > 1)
  if (!words.length) return up(headline)
  return up(words[emphasisIndex(words)]!.replace(/['’].*$/, ''))
}

/** Teknoloji kartı: tam kart ve görüntü alanı (başlık şeridinin altı). */
export const TEKNO_CARD = { top: SAFE.top - 60, h: 780, head: 86 } as const

/** Ekranın tamamı eksi yuvarlak köşeli kart: kart dışını boyamak için kesme yolu (evenodd). */
function outsideCardClip(ctx: SKRSContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.rect(0, 0, REEL_W, REEL_H)
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
  ctx.clip('evenodd')
}

// ── ortak parçalar ──────────────────────────────────────────────────────────
function chip(ctx: SKRSContext2D, text: string, x: number, y: number, bg: string, fg = '#fff', size = 30): number {
  ctx.font = `${size}px ${FONT_XB}`
  const w = ctx.measureText(text).width + 30
  ctx.fillStyle = bg
  ctx.fillRect(x, y, w, size + 22)
  ctx.fillStyle = fg
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + 15, y + (size + 22) / 2 + 1)
  return w
}

/** Satır satır kutulu yazı (her satır kendi kutusunda); k: satır başına beliriş. */
function boxedLines(ctx: SKRSContext2D, lines: string[], x: number, y: number, size: number, bg: string, fg: string, t0: number, t: number, font = FONT_XB): number {
  const lh = Math.round(size * 1.42)
  ctx.font = `${size}px ${font}`
  ctx.textBaseline = 'middle'
  lines.forEach((l, i) => {
    const k = span(t, t0 + i * 0.09, t0 + 0.25 + i * 0.09)
    if (k <= 0) return
    const w = ctx.measureText(l).width
    ctx.save()
    ctx.globalAlpha *= k
    ctx.fillStyle = bg
    ctx.fillRect(x, y + i * lh, (w + 32) * (0.6 + 0.4 * k), lh - 8)
    ctx.fillStyle = fg
    ctx.fillText(l, x + 16, y + i * lh + (lh - 8) / 2 + 2)
    ctx.restore()
  })
  return lines.length * lh
}

/** Yatay videoda sağ üst kenarda dikey marka yazısı. */
function sideLabel(ctx: SKRSContext2D, k: number) {
  if (k <= 0) return
  ctx.save()
  ctx.globalAlpha *= 0.85 * k
  ctx.translate(REEL_W - 44, SAFE.top - 40)
  ctx.rotate(Math.PI / 2)
  ctx.font = `30px ${FONT_XB}`
  ctx.fillStyle = '#fff'
  shadowOn(ctx, 8, 0.6)
  ctx.textBaseline = 'middle'
  ctx.fillText('NAHABER.COM', 0, 0)
  ctx.restore()
}

function outK(f: ExtraFrame, d = 0.4) {
  return 1 - span(f.t, f.textOut, f.textOut + d)
}
function headK(f: ExtraFrame, a = 0.25, b = 0.65) {
  return span(f.t, a, b) * (1 - span(f.t, f.headOut - 0.2, f.headOut + 0.2))
}
function dateText(f: ExtraFrame) {
  return f.dateLabel ? up(f.dateLabel) : null
}

// ── KUTULU ──────────────────────────────────────────────────────────────────
function drawKutulu(ctx: SKRSContext2D, f: ExtraFrame) {
  const { t } = f
  scrim(ctx, 0.6, 0.25)
  // tarih ve yer çipleri
  const ck = span(t, 0.1, 0.4)
  if (ck > 0) {
    ctx.save()
    ctx.globalAlpha *= ck
    let y = SAFE.top - 40
    if (f.breaking) {
      chip(ctx, 'SON DAKİKA', TX, y, RED)
      y += 62
    }
    const d = f.dateLabel
    if (d) {
      chip(ctx, d, TX, y, f.pal.main)
      y += 62
    }
    if (f.place) chip(ctx, f.place, TX, y, '#fff', '#111')
    ctx.restore()
  }
  if (f.sensitive) sensitivePill(ctx, SAFE.top + 150, span(t, 0.2, 0.6) * (1 - span(t, 6, 6.6)))
  // başlık: kırmızı kutular, ortanın biraz üstü
  const hk = headK(f)
  if (hk > 0) {
    ctx.save()
    ctx.globalAlpha *= hk
    const { size, lines } = fitLines(ctx, f.headline, (s) => `${s}px ${FONT_XB}`, [64, 58, 52, 48], TW - 32, 5)
    boxedLines(ctx, lines, TX - 16, REEL_H * 0.42 - (lines.length * size * 1.42) / 2, size, f.pal.main, '#fff', 0.3, t)
    ctx.restore()
  }
  const c = t >= f.headOut + 0.05 ? chunkAt(f.chunks, t) : null
  if (c) {
    ctx.font = `52px ${FONT_XB}`
    const lines = wrapLines((m) => ctx.measureText(m).width, c.text, TW - 32, 3)
    boxedLines(ctx, lines, TX - 16, REEL_H * 0.66 - (lines.length * 52 * 1.42) / 2, 52, f.pal.main, '#fff', c.start - 0.05, t)
  }
}

// ── AJANS ───────────────────────────────────────────────────────────────────
function drawAjans(ctx: SKRSContext2D, f: ExtraFrame) {
  const { t } = f
  scrim(ctx, 0.35, 0.55)
  if (f.sensitive) sensitivePill(ctx, SAFE.top - 20, span(t, 0.2, 0.6) * (1 - span(t, 6, 6.6)))
  const hk = span(t, 0.3, 0.8)
  const { size, lines } = fitLines(ctx, f.headline, (s) => `${s}px ${FONT_XB}`, [68, 62, 56, 50], TW, 5)
  const lh = Math.round(size * 1.12)
  const y0 = REEL_H * 0.44 - (lines.length * lh) / 2
  // açık renkli görüntüde de okunsun: başlık + alt bant arkasında koyu geçiş
  const pTop = y0 - 160
  const pBot = y0 + lines.length * lh + 190
  const pg = ctx.createLinearGradient(0, pTop, 0, pBot)
  pg.addColorStop(0, 'rgba(0,0,0,0)')
  pg.addColorStop(0.25, `rgba(0,0,0,${0.55 * hk})`)
  pg.addColorStop(0.8, `rgba(0,0,0,${0.55 * hk})`)
  pg.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = pg
  ctx.fillRect(0, pTop, REEL_W, pBot - pTop)
  if (hk > 0) {
    ctx.save()
    ctx.globalAlpha *= hk
    if (f.mark) ctx.drawImage(f.mark, TX, y0 - 92, 70 * (f.mark.width / f.mark.height), 70)
    else {
      ctx.fillStyle = f.pal.main
      ctx.fillRect(TX, y0 - 60, 90, 12)
    }
    if (f.breaking) {
      ctx.font = `28px ${FONT_XB}`
      ctx.fillStyle = RED
      ctx.textBaseline = 'alphabetic'
      ctx.fillText('SON DAKİKA', TX + (f.mark ? 70 * (f.mark.width / f.mark.height) + 18 : 108), y0 - 44)
    }
    shadowOn(ctx, 20, 0.75)
    ctx.font = `${size}px ${FONT_XB}`
    ctx.fillStyle = '#fff'
    ctx.textBaseline = 'top'
    lines.forEach((l, i) => ctx.fillText(l, TX, y0 + i * lh))
    shadowOff(ctx)
    ctx.restore()
  }
  // alt bant: kırmızı dikey çizgi + yer / kategori + tarih
  const bk = span(t, 1.2, 1.6) * (1 - span(t, f.textOut - 0.4, f.textOut))
  const l1 = f.place ? up(f.place) : up(f.category || 'HABER')
  const l2 = dateText(f) ?? up(f.category || '')
  if (bk > 0) {
    const by = y0 + lines.length * lh + 50
    ctx.save()
    ctx.globalAlpha *= bk
    ctx.fillStyle = f.pal.main
    ctx.fillRect(TX, by, 8, 92)
    ctx.font = `40px ${FONT_XB}`
    ctx.fillStyle = '#fff'
    ctx.textBaseline = 'top'
    shadowOn(ctx, 10, 0.7)
    ctx.fillText(l1, TX + 26 - 20 * (1 - bk), by + 2)
    ctx.font = `26px ${FONT_MD}`
    ctx.globalAlpha *= 0.9
    ctx.fillText(l2, TX + 26 - 20 * (1 - bk), by + 56)
    ctx.restore()
  }
  // küçük alt yazı (ortada, aşağıda)
  const c = chunkAt(f.chunks, t)
  if (c) {
    ctx.save()
    ctx.font = `40px ${FONT_MD}`
    const ls = wrapLines((m) => ctx.measureText(m).width, c.text, TW, 2)
    ctx.textBaseline = 'top'
    shadowOn(ctx, 14, 0.85)
    ctx.fillStyle = '#fff'
    ls.forEach((l, i) => ctx.fillText(l, (REEL_W - ctx.measureText(l).width) / 2, REEL_H * 0.76 + i * 54))
    ctx.restore()
  }
}

// ── ÇERÇEVE ─────────────────────────────────────────────────────────────────
function drawCerceve(ctx: SKRSContext2D, f: ExtraFrame) {
  const { t } = f
  const B = CERCEVE_BOX
  // kart dışını kırmızı-siyah çapraz zeminle kapat
  ctx.save()
  outsideCardClip(ctx, B.x, B.top, B.w, B.h, B.r)
  const g = ctx.createLinearGradient(0, 0, REEL_W, REEL_H)
  g.addColorStop(0, '#0d0d0f')
  g.addColorStop(0.42, f.pal.ink)
  g.addColorStop(0.5, f.pal.deep)
  g.addColorStop(0.58, f.pal.ink)
  g.addColorStop(1, '#0d0d0f')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  ctx.restore()
  // kart kenarı
  ctx.save()
  ctx.lineWidth = 5
  ctx.strokeStyle = f.pal.main
  roundRectPath(ctx, B.x, B.top, B.w, B.h, B.r)
  ctx.stroke()
  ctx.restore()
  // başlık: büyük harf, ortalı, üstte (bütün video boyunca)
  const hk = span(t, 0.15, 0.5)
  const { size, lines } = fitLines(ctx, up(f.headline), (s) => `${s}px ${FONT_ANTON}`, [84, 76, 68, 60, 54], REEL_W - 120, 3)
  const lh = Math.round(size * 1.06)
  const y0 = Math.max(150, B.top - 40 - lines.length * lh)
  ctx.save()
  ctx.globalAlpha *= hk
  ctx.font = `${size}px ${FONT_ANTON}`
  ctx.textBaseline = 'top'
  ctx.fillStyle = '#fff'
  shadowOn(ctx, 12, 0.6)
  lines.forEach((l, i) => ctx.fillText(l, (REEL_W - ctx.measureText(l).width) / 2, y0 + i * lh + 16 * (1 - hk)))
  shadowOff(ctx)
  ctx.restore()
  if (f.breaking) {
    ctx.save()
    ctx.globalAlpha *= span(t, 0.1, 0.4)
    ctx.font = `26px ${FONT_XB}`
    const w = ctx.measureText('SON DAKİKA').width + 28
    chip(ctx, 'SON DAKİKA', (REEL_W - w) / 2, y0 - 66, RED, '#fff', 26)
    ctx.restore()
  }
  if (f.sensitive) sensitivePill(ctx, B.top + 24, span(t, 0.2, 0.6) * (1 - span(t, 6, 6.6)))
  // alt yazı: kartın alt kısmında kırmızı etiketli kutu
  const c = chunkAt(f.chunks, t)
  if (c) {
    ctx.save()
    ctx.font = `50px ${FONT_XB}`
    const ls = wrapLines((m) => ctx.measureText(m).width, c.text, B.w - 120, 2)
    const lh2 = 64
    let y = B.top + B.h - 40 - ls.length * lh2
    ctx.textBaseline = 'middle'
    for (const l of ls) {
      const w = ctx.measureText(l).width
      ctx.fillStyle = 'rgba(0,0,0,0.72)'
      roundRectPath(ctx, (REEL_W - w) / 2 - 20, y, w + 40, lh2 - 6, 10)
      ctx.fill()
      ctx.fillStyle = '#fff'
      ctx.fillText(l, (REEL_W - w) / 2, y + (lh2 - 6) / 2 + 2)
      y += lh2
    }
    ctx.restore()
  }
  // marka simgesi kartın alt kenarında
  if (f.mark) {
    const h = 86
    const w = h * (f.mark.width / f.mark.height)
    ctx.drawImage(f.mark, (REEL_W - w) / 2, B.top + B.h - h / 2, w, h)
  }
}

// ── BANT ────────────────────────────────────────────────────────────────────
function drawBant(ctx: SKRSContext2D, f: ExtraFrame) {
  const { t } = f
  scrim(ctx, 0.45, 0.7)
  // üst bant
  const bandH = SAFE.top - 40
  const g = ctx.createLinearGradient(0, 0, 0, bandH)
  g.addColorStop(0, f.pal.deep)
  g.addColorStop(1, f.pal.main)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, REEL_W, bandH)
  ctx.fillStyle = 'rgba(255,255,255,0.18)'
  ctx.fillRect(0, bandH - 4, REEL_W, 4)
  ctx.save()
  ctx.font = `68px ${FONT_XB}`
  ctx.fillStyle = '#fff'
  ctx.textBaseline = 'middle'
  const name = 'NaHaber'
  const w = ctx.measureText(name).width
  const mh = 70
  const mw = f.mark ? mh * (f.mark.width / f.mark.height) + 18 : 0
  const x0 = TX - 20
  if (f.mark) ctx.drawImage(f.mark, x0, bandH / 2 + 30 - mh / 2, mh * (f.mark.width / f.mark.height), mh)
  ctx.fillText(name, x0 + mw, bandH / 2 + 32)
  // sağda kategori etiketi (beyaz zemin, kategori renginde yazı)
  const cat = f.breaking ? 'SON DAKİKA' : up(f.category || 'HABER')
  ctx.font = `30px ${FONT_XB}`
  const cw = ctx.measureText(cat).width + 32
  ctx.fillStyle = '#fff'
  roundRectPath(ctx, REEL_W - SAFE.x + 30 - cw, bandH / 2 + 6, cw, 50, 8)
  ctx.fill()
  ctx.fillStyle = f.breaking ? RED : f.pal.main
  ctx.fillText(cat, REEL_W - SAFE.x + 46 - cw, bandH / 2 + 32)
  ctx.restore()
  if (f.sensitive) sensitivePill(ctx, bandH + 30, span(t, 0.2, 0.6) * (1 - span(t, 6, 6.6)))
  // altta büyük harf başlık, sonra aynı yerde alt yazı
  const hk = headK(f)
  const bottom = SAFE.bottom - 30
  if (hk > 0) {
    const { size, lines } = fitLines(ctx, up(f.headline), (s) => `${s}px ${FONT_ANTON}`, [86, 78, 70, 62, 56], TW, 4)
    const lh = Math.round(size * 1.06)
    ctx.save()
    ctx.globalAlpha *= hk
    ctx.font = `${size}px ${FONT_ANTON}`
    ctx.textBaseline = 'top'
    ctx.fillStyle = '#fff'
    shadowOn(ctx, 16, 0.8)
    lines.forEach((l, i) => ctx.fillText(l, TX, bottom - (lines.length - i) * lh + 18 * (1 - hk)))
    if (f.breaking) {
      shadowOff(ctx)
      chip(ctx, 'SON DAKİKA', TX, bottom - lines.length * lh - 70, RED, '#fff', 26)
    }
    ctx.restore()
  }
  const c = t >= f.headOut + 0.05 ? chunkAt(f.chunks, t) : null
  if (c) {
    ctx.save()
    const { size, lines } = fitLines(ctx, up(c.text), (s) => `${s}px ${FONT_ANTON}`, [80, 70, 62], TW, 2)
    const lh = Math.round(size * 1.08)
    ctx.font = `${size}px ${FONT_ANTON}`
    ctx.textBaseline = 'top'
    ctx.fillStyle = '#fff'
    shadowOn(ctx, 16, 0.85)
    const pk = span(t, c.start, c.start + 0.12)
    lines.forEach((l, i) => ctx.fillText(l, TX, bottom - (lines.length - i) * lh + 12 * (1 - pk)))
    ctx.restore()
  }
}

// ── SKOR (karaoke + bilgi kartları) ─────────────────────────────────────────
function drawSkor(ctx: SKRSContext2D, f: ExtraFrame) {
  const { t } = f
  scrim(ctx, 0.5, 0.4)
  // üst şerit: kategori · tarih
  const sk = span(t, 0.1, 0.4) * (1 - span(t, f.headOut, f.headOut + 0.3))
  const strip = [up(f.category || 'SPOR'), dateText(f)].filter(Boolean).join(' · ')
  const score = parseScore(f.headline)
  const quote = score ? null : parseQuote(f.headline)
  const cardTop = SAFE.top + 40
  if (sk > 0) {
    ctx.save()
    ctx.globalAlpha *= sk
    ctx.font = `28px ${FONT_XB}`
    const w = ctx.measureText(strip).width + 36
    ctx.fillStyle = f.pal.main
    roundRectPath(ctx, (REEL_W - w) / 2, cardTop - 70, w, 50, 12)
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.textBaseline = 'middle'
    ctx.fillText(strip, (REEL_W - w) / 2 + 18, cardTop - 44)
    ctx.restore()
  }
  const hk = headK(f, 0.3, 0.6)
  if (hk > 0) {
    ctx.save()
    ctx.globalAlpha *= hk
    const pop = 0.9 + 0.1 * hk
    ctx.translate(REEL_W / 2, cardTop + 90)
    ctx.scale(pop, pop)
    if (score) {
      // skor kartı: ev sahibi | skor | konuk
      const cw = REEL_W - 2 * SAFE.x + 40
      ctx.fillStyle = rgba(f.pal.ink, 0.94)
      roundRectPath(ctx, -cw / 2, -70, cw, 140, 18)
      ctx.fill()
      ctx.lineWidth = 4
      ctx.strokeStyle = f.pal.main
      ctx.stroke()
      ctx.fillStyle = '#ffc400'
      roundRectPath(ctx, -95, -62, 190, 124, 14)
      ctx.fill()
      ctx.fillStyle = '#111'
      ctx.font = `96px ${FONT_ANTON}`
      ctx.textBaseline = 'middle'
      const st = `${score.a}-${score.b}`
      ctx.fillText(st, -ctx.measureText(st).width / 2, 4)
      ctx.fillStyle = '#fff'
      const team = (s: string | null, right: boolean) => {
        if (!s) return
        const { size, lines } = fitLines(ctx, up(s), (z) => `${z}px ${FONT_ANTON}`, [46, 40, 34, 30], cw / 2 - 130, 2)
        ctx.font = `${size}px ${FONT_ANTON}`
        const lh = size * 1.05
        lines.forEach((l, i) => {
          const w = ctx.measureText(l).width
          const x = right ? cw / 2 - 24 - w : -cw / 2 + 24
          ctx.fillText(l, x, (i - (lines.length - 1) / 2) * lh + 4)
        })
      }
      team(score.home, false)
      team(score.away, true)
    } else {
      // alıntı ya da başlık kartı (neon kenarlı)
      const text = quote ? `“${quote}”` : f.headline
      const { size, lines } = fitLines(ctx, up(text), (z) => `${z}px ${FONT_ANTON}`, [62, 56, 50, 44], REEL_W - 2 * SAFE.x - 20, 4)
      const lh = Math.round(size * 1.1)
      const cw = REEL_W - 2 * SAFE.x + 40
      const ch = lines.length * lh + 60
      ctx.fillStyle = rgba(f.pal.ink, 0.9)
      roundRectPath(ctx, -cw / 2, -40, cw, ch, 18)
      ctx.fill()
      ctx.save()
      ctx.shadowColor = f.pal.light
      ctx.shadowBlur = 22
      ctx.lineWidth = 4
      ctx.strokeStyle = f.pal.light
      ctx.stroke()
      ctx.restore()
      ctx.font = `${size}px ${FONT_ANTON}`
      ctx.fillStyle = '#fff'
      ctx.textBaseline = 'top'
      lines.forEach((l, i) => ctx.fillText(l, -cw / 2 + 30, -10 + i * lh))
    }
    ctx.restore()
  }
  if (f.sensitive) sensitivePill(ctx, SAFE.top - 30, span(t, 0.2, 0.6) * (1 - span(t, 6, 6.6)))
  // tek büyük kelime, ortada
  const c = chunkAt(f.chunks, t)
  if (c) {
    const pk = span(t, c.start, c.start + 0.1)
    ctx.save()
    ctx.font = `110px ${FONT_XB}`
    const word = c.text
    let w = ctx.measureText(word).width
    const maxW = REEL_W - 2 * SAFE.x
    const sc = (w > maxW ? maxW / w : 1) * (1.15 - 0.15 * pk)
    ctx.translate(REEL_W / 2, REEL_H * 0.6)
    ctx.scale(sc, sc)
    ctx.textBaseline = 'middle'
    ctx.lineWidth = 16
    ctx.strokeStyle = 'rgba(0,0,0,0.85)'
    ctx.lineJoin = 'round'
    ctx.strokeText(word, -w / 2, 0)
    ctx.fillStyle = /\d/.test(word) ? '#ffc400' : '#fff'
    ctx.fillText(word, -w / 2, 0)
    w = 0
    ctx.restore()
  }
}

// ── MAGAZİN ─────────────────────────────────────────────────────────────────
function italic(ctx: SKRSContext2D, x: number, y: number) {
  ctx.translate(x, y)
  ctx.transform(1, 0, -0.2, 1, 0, 0)
}
function drawMagazin(ctx: SKRSContext2D, f: ExtraFrame) {
  const { t } = f
  scrim(ctx, 0.5, 0.4)
  // köşe rozeti: yuvarlak simge + ad + etiket
  const bk = span(t, 0.1, 0.5) * (1 - span(t, f.textOut, f.textOut + 0.4))
  if (bk > 0) {
    ctx.save()
    ctx.globalAlpha *= bk
    const cx = SAFE.x + 20
    const cy = SAFE.top - 50
    ctx.beginPath()
    ctx.arc(cx, cy, 52, 0, Math.PI * 2)
    ctx.fillStyle = '#fff'
    ctx.fill()
    ctx.lineWidth = 5
    ctx.strokeStyle = f.pal.light
    ctx.stroke()
    if (f.mark) {
      ctx.save()
      ctx.beginPath()
      ctx.arc(cx, cy, 46, 0, Math.PI * 2)
      ctx.clip()
      ctx.drawImage(f.mark, cx - 40, cy - 40, 80, 80)
      ctx.restore()
    }
    ctx.font = `34px ${FONT_XB}`
    const label = 'NaHaber'
    const lw = ctx.measureText(label).width + 24
    ctx.fillStyle = f.pal.main
    ctx.fillRect(cx + 64, cy - 44, lw, 48)
    ctx.fillStyle = '#fff'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, cx + 76, cy - 19)
    ctx.font = `24px ${FONT_XB}`
    const sub = up(f.category || 'MAGAZİN')
    const sw = ctx.measureText(sub).width + 20
    ctx.fillStyle = f.pal.light
    ctx.fillRect(cx + 64, cy + 6, sw, 36)
    ctx.fillStyle = '#111'
    ctx.fillText(sub, cx + 74, cy + 25)
    ctx.restore()
  }
  if (f.sensitive) sensitivePill(ctx, SAFE.top + 30, span(t, 0.2, 0.6) * (1 - span(t, 6, 6.6)))
  const draw = (text: string, y: number, size: number, k: number, emWord?: string | null) => {
    const words = text.split(' ')
    const em = emWord === undefined ? emphasisIndex(words) : emWord === null ? -1 : words.indexOf(emWord)
    ctx.save()
    ctx.globalAlpha *= k
    ctx.font = `${size}px ${FONT_XB}`
    const gap = size * 0.28
    const widths = words.map((w) => ctx.measureText(w).width)
    let total = widths.reduce((a, b) => a + b, 0) + gap * (words.length - 1)
    const maxW = REEL_W - 2 * SAFE.x
    const sc = total > maxW ? maxW / total : 1
    total *= sc
    italic(ctx, REEL_W / 2, y)
    ctx.scale(sc, sc)
    let x = -total / sc / 2
    ctx.textBaseline = 'middle'
    words.forEach((w, i) => {
      ctx.lineWidth = 10
      ctx.strokeStyle = 'rgba(0,0,0,0.85)'
      ctx.lineJoin = 'round'
      ctx.strokeText(w, x, 0)
      ctx.fillStyle = i === em ? f.pal.light : '#fff'
      ctx.fillText(w, x, 0)
      x += widths[i]! + gap
    })
    ctx.restore()
  }
  const hk = headK(f)
  if (hk > 0) {
    const { lines } = fitLines(ctx, f.headline, (s) => `${s}px ${FONT_XB}`, [62], REEL_W - 2 * SAFE.x, 4)
    // başlıkta tek vurgu (bütün başlığın kilit kelimesi, yalnız bulunduğu satırda)
    const all = f.headline.split(' ')
    const key = all[emphasisIndex(all)] ?? null
    let used = false
    lines.forEach((l, i) => {
      const has = !used && key !== null && l.split(' ').includes(key)
      if (has) used = true
      draw(l, REEL_H * 0.5 + (i - (lines.length - 1) / 2) * 80, 62, hk * span(f.t, 0.3 + i * 0.1, 0.6 + i * 0.1), has ? key : null)
    })
  }
  const c = t >= f.headOut + 0.05 ? chunkAt(f.chunks, t) : null
  if (c) draw(c.text, REEL_H * 0.62, 66, span(t, c.start, c.start + 0.1))
}

// ── MANŞET (serif) ──────────────────────────────────────────────────────────
function drawManset(ctx: SKRSContext2D, f: ExtraFrame) {
  const { t } = f
  // alttan koyu geçiş (fotoğrafın alt yarısı manşet zemini)
  const g = ctx.createLinearGradient(0, REEL_H * 0.42, 0, REEL_H)
  g.addColorStop(0, 'rgba(10,8,6,0)')
  g.addColorStop(0.35, 'rgba(10,8,6,0.75)')
  g.addColorStop(1, 'rgba(10,8,6,0.95)')
  ctx.fillStyle = g
  ctx.fillRect(0, REEL_H * 0.42, REEL_W, REEL_H * 0.58)
  // üstte küçük kategori · tarih
  const ck = span(t, 0.1, 0.5)
  ctx.save()
  ctx.globalAlpha *= ck
  ctx.font = `34px ${FONT_CASLON_B}`
  const label = [f.category, f.dateLabel].filter(Boolean).join(' · ')
  const lw = ctx.measureText(label).width
  ctx.fillStyle = 'rgba(10,8,6,0.72)'
  roundRectPath(ctx, TX - 18, SAFE.top - 50, lw + 36 + 14, 58, 8)
  ctx.fill()
  ctx.fillStyle = f.pal.main
  ctx.fillRect(TX - 18, SAFE.top - 50, 8, 58)
  ctx.fillStyle = '#fff'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, TX + 4, SAFE.top - 19)
  ctx.restore()
  if (f.sensitive) sensitivePill(ctx, SAFE.top + 10, span(t, 0.2, 0.6) * (1 - span(t, 6, 6.6)))
  const bottom = SAFE.bottom - 20
  const hk = headK(f)
  if (hk > 0) {
    const { size, lines } = fitLines(ctx, f.headline, (s) => `${s}px ${FONT_CASLON_B}`, [92, 84, 76, 68, 62], REEL_W - SAFE.x - 120, 5)
    const lh = Math.round(size * 1.02)
    ctx.save()
    ctx.globalAlpha *= hk
    ctx.font = `${size}px ${FONT_CASLON_B}`
    ctx.fillStyle = '#fff'
    ctx.textBaseline = 'alphabetic'
    lines.forEach((l, i) => {
      const k = span(t, 0.3 + i * 0.1, 0.7 + i * 0.1)
      ctx.globalAlpha = hk * k * outK(f)
      ctx.fillText(l, TX - 20, bottom - (lines.length - 1 - i) * lh + 20 * (1 - k))
    })
    ctx.restore()
  }
  const c = t >= f.headOut + 0.05 ? chunkAt(f.chunks, t) : null
  if (c) {
    ctx.save()
    const { size, lines } = fitLines(ctx, c.text, (s) => `${s}px ${FONT_CASLON}`, [64, 58, 52], REEL_W - SAFE.x - 120, 3)
    const lh = Math.round(size * 1.12)
    ctx.font = `${size}px ${FONT_CASLON}`
    ctx.fillStyle = '#fff'
    ctx.textBaseline = 'alphabetic'
    ctx.globalAlpha *= span(t, c.start, c.start + 0.15)
    lines.forEach((l, i) => ctx.fillText(l, TX - 20, bottom - (lines.length - 1 - i) * lh))
    ctx.restore()
  }
}

// ── TEKNOLOJİ ───────────────────────────────────────────────────────────────
function drawTeknoloji(ctx: SKRSContext2D, f: ExtraFrame) {
  const { t } = f
  const cx = SAFE.x - 30
  const cw = REEL_W - 2 * cx
  const top = TEKNO_CARD.top
  const ch = TEKNO_CARD.h
  if (!f.hasMedia) {
    // görselsiz: koyu mor-lacivert zemin
    const g = ctx.createLinearGradient(0, 0, 0, REEL_H)
    g.addColorStop(0, f.pal.deep)
    g.addColorStop(0.5, f.pal.ink)
    g.addColorStop(1, mix(f.pal.deep, '#000000', 0.3))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, REEL_W, REEL_H)
    // ince ızgara (Kategori Kartı'ndaki teknoloji imzası)
    ctx.save()
    ctx.strokeStyle = rgba(f.pal.light, 0.07)
    ctx.lineWidth = 2
    for (let x = 0; x <= REEL_W; x += 72) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, REEL_H)
      ctx.stroke()
    }
    for (let y = 0; y <= REEL_H; y += 72) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(REEL_W, y)
      ctx.stroke()
    }
    ctx.restore()
  } else {
    // görselli: kartın dışı koyulaşır, görüntü kartın içinde görünür kalır
    ctx.save()
    outsideCardClip(ctx, cx, top + 86, cw, ch - 86, 22)
    ctx.fillStyle = rgba(f.pal.ink, 0.84)
    ctx.fillRect(0, 0, REEL_W, REEL_H)
    ctx.restore()
  }
  const kk = span(t, 0.1, 0.45)
  ctx.save()
  ctx.globalAlpha *= kk
  // kart
  ctx.fillStyle = f.hasMedia ? 'rgba(0,0,0,0)' : 'rgba(255,255,255,0.04)'
  roundRectPath(ctx, cx, top, cw, ch, 22)
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = rgba(f.pal.light, 0.6)
  ctx.stroke()
  // kırmızı başlık şeridi
  ctx.save()
  roundRectPath(ctx, cx, top, cw, 86, 22)
  ctx.clip()
  ctx.fillStyle = f.breaking ? RED : f.pal.main
  ctx.fillRect(cx, top, cw, 86)
  ctx.restore()
  ctx.font = `36px ${FONT_XB}`
  ctx.fillStyle = '#fff'
  ctx.textBaseline = 'middle'
  // şeritte kategori (başlık kartın altında büyük yazılır; tekrar yok)
  const head = fitLines(ctx, up(f.breaking ? 'SON DAKİKA' : f.category || 'HABER'), (s) => `${s}px ${FONT_XB}`, [36, 32, 28], cw - 48, 1)
  ctx.font = `${head.size}px ${FONT_XB}`
  ctx.fillText(head.lines[0] ?? '', cx + 24, top + 45)
  if (!f.hasMedia) {
    // parlayan kilit kelime
    const kw = keywordOf(f.headline)
    const { size } = fitLines(ctx, kw, (s) => `${s}px ${FONT_ANTON}`, [150, 130, 110, 92, 78, 66], cw - 60, 1)
    ctx.font = `${size}px ${FONT_ANTON}`
    const w = ctx.measureText(kw).width
    ctx.save()
    ctx.shadowColor = f.pal.light
    ctx.shadowBlur = 40
    ctx.fillStyle = f.pal.light
    ctx.fillText(kw, (REEL_W - w) / 2, top + 86 + (ch - 86) / 2)
    ctx.restore()
  }
  ctx.restore()
  // başlık (görselsizde kartın altında), sonra tek kelime vurgulu kutuyla
  const hk = headK(f)
  if (hk > 0) {
    ctx.save()
    ctx.globalAlpha *= hk
    const { size, lines } = fitLines(ctx, f.headline, (s) => `${s}px ${FONT_XB}`, [70, 62, 56, 50], REEL_W - 2 * SAFE.x, 4)
    ctx.font = `${size}px ${FONT_XB}`
    ctx.fillStyle = '#fff'
    ctx.textBaseline = 'top'
    shadowOn(ctx, 14, 0.6)
    lines.forEach((l, i) => ctx.fillText(l, (REEL_W - ctx.measureText(l).width) / 2, top + ch + 70 + i * size * 1.2))
    ctx.restore()
  }
  const c = t >= f.headOut + 0.05 ? chunkAt(f.chunks, t) : null
  if (c) {
    const pk = span(t, c.start, c.start + 0.1)
    ctx.save()
    ctx.font = `92px ${FONT_XB}`
    const w = ctx.measureText(c.text).width
    const maxW = REEL_W - 2 * SAFE.x
    const sc = (w > maxW ? maxW / w : 1) * (1.1 - 0.1 * pk)
    ctx.translate(REEL_W / 2, top + ch + 220)
    ctx.scale(sc, sc)
    ctx.textBaseline = 'middle'
    ctx.fillStyle = f.pal.main
    roundRectPath(ctx, -w / 2 - 22, -62, w + 44, 124, 18)
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.fillText(c.text, -w / 2, 4)
    ctx.restore()
  }
  if (f.sensitive) sensitivePill(ctx, top + ch + 20, span(t, 0.2, 0.6) * (1 - span(t, 6, 6.6)))
}

export function drawExtraStyle(ctx: SKRSContext2D, f: ExtraFrame): void {
  const out = outK(f)
  if (out <= 0) return
  shadowOff(ctx)
  ctx.save()
  // Çerçeve ve Teknoloji zeminleri video bitince de kalır; yazılar kalkar
  const keeps = f.style === 'cerceve' || f.style === 'teknoloji' || (isCategoryStyle(f.style) && categoryKeepsBackdrop(f.style))
  if (!keeps) ctx.globalAlpha *= out
  switch (f.style) {
    case 'kutulu':
      drawKutulu(ctx, f)
      break
    case 'ajans':
      drawAjans(ctx, f)
      break
    case 'cerceve':
      drawCerceve(ctx, f)
      break
    case 'bant':
      drawBant(ctx, f)
      break
    case 'skor':
      drawSkor(ctx, f)
      break
    case 'magazin':
      drawMagazin(ctx, f)
      break
    case 'manset':
      drawManset(ctx, f)
      break
    case 'teknoloji':
      drawTeknoloji(ctx, f)
      break
    default:
      if (isCategoryStyle(f.style)) drawCategoryStyle(ctx, { ...f, style: f.style })
  }
  if (f.landscape && f.style !== 'cerceve' && f.style !== 'bant' && f.style !== 'teknoloji' && !(isCategoryStyle(f.style) && categoryKeepsBackdrop(f.style))) sideLabel(ctx, span(f.t, 0.2, 0.6))
  ctx.restore()
  shadowOff(ctx)
}
