import 'server-only'

/**
 * KATEGORİ KAPAKLARI (12 Ara 2026) — her kategori kendi kapak ailesiyle çıkar; profil ızgarasında
 * paylaşımlar birbirinin aynısı görünmesin. Her ailede 2 düzen var; düzen haber kimliğinden
 * seçilir (aynı haber hep aynı kapağı alır, ardışık haberler değişir).
 * Instagram ızgarası kapağın ortasını (y 240…1680) gösterir: logo, etiket ve başlık bu bantta.
 */
import { createCanvas, loadImage, type Image, type SKRSContext2D } from '@napi-rs/canvas'
import { REEL_H, REEL_W, wrapLines } from './timeline'
import {
  houseText,
  FONT_ANTON, FONT_BLACK, FONT_CASLON, FONT_CASLON_B, FONT_MD, FONT_SERIF, FONT_XB, NAVY, RED, WHITE,
  drawCover, ensureFonts, loadBrand, roundRectPath, slantPath, wordmark, wordmarkWidth, type Brand,
} from './reelTheme'

export type CoverFamily =
  | 'sondakika' | 'asayis' | 'spor' | 'ekonomi' | 'magazin' | 'saglik'
  | 'siyaset' | 'dunya' | 'yasam' | 'yerel' | 'teknoloji' | 'egitim'

export const COVER_FAMILIES: ReadonlyArray<{ id: CoverFamily; label: string; note: string }> = [
  { id: 'sondakika', label: 'Son Dakika', note: 'Kırmızı üst bant, flaş çizgisi' },
  { id: 'asayis', label: 'Asayiş', note: 'Soluk fotoğraf, sarı şerit, dar kalın başlık' },
  { id: 'spor', label: 'Spor', note: 'Saha çizgileri, eğik dar başlık' },
  { id: 'ekonomi', label: 'Ekonomi', note: 'Lacivert, grafik çizgisi, çerçeveli fotoğraf' },
  { id: 'magazin', label: 'Magazin / Kültür-Sanat', note: 'Pembe ışık, beyaz çerçeve, serif italik' },
  { id: 'saglik', label: 'Sağlık', note: 'Beyaz-turkuaz panel, artı işareti' },
  { id: 'siyaset', label: 'Siyaset', note: 'Gazete manşeti, serif, tırnak işareti' },
  { id: 'dunya', label: 'Dünya', note: 'Mavi tonlu fotoğraf, enlem-boylam çizgileri' },
  { id: 'yasam', label: 'Yaşam / Hava / Doğa', note: 'Tam fotoğraf, yumuşak beyaz kart' },
  { id: 'yerel', label: 'Yerel (81 İl)', note: 'Dev il adı, konum işareti' },
  { id: 'teknoloji', label: 'Teknoloji', note: 'Koyu ızgara, camgöbeği ışıma' },
  { id: 'egitim', label: 'Eğitim', note: 'Defter çizgisi, fosforlu kalem vurgusu' },
]

const fold = (s: string) => s.toLocaleLowerCase('tr').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')

/** Haberin kategorisinden kapak ailesi. Hassas haber çağıran tarafta düz karta gider. */
export function coverFamilyFor(s: { categoryId?: string | null; breaking?: boolean }): CoverFamily {
  if (s.breaking) return 'sondakika'
  const c = fold(s.categoryId ?? '').replace(/^yerel-/, '')
  if (/son-dakika/.test(c)) return 'sondakika'
  if (/asayis|polis|adliye|kaza|yangin/.test(c)) return 'asayis'
  if (/spor|futbol|basketbol|voleybol|tenis|formula/.test(c)) return 'spor'
  if (/ekonomi|finans|borsa|piyasa|tarim/.test(c)) return 'ekonomi'
  if (/magazin|unlu|eglence|sinema|dizi|muzik|kultur|sanat/.test(c)) return 'magazin'
  if (/saglik/.test(c)) return 'saglik'
  if (/siyaset|secim|meclis/.test(c)) return 'siyaset'
  if (/dunya/.test(c)) return 'dunya'
  if (/teknoloji|bilim|internet|yapay-zeka/.test(c)) return 'teknoloji'
  if (/egitim|universite|okul/.test(c)) return 'egitim'
  if (/yasam|hava|cevre|doga|turizm|gezi/.test(c)) return 'yasam'
  return 'yerel'
}

/** Haber kimliğinden 0/1 — aynı haber hep aynı düzen, ardışık haberler değişir. */
export function coverLayoutFor(newsId: string): 0 | 1 {
  let h = 2166136261
  for (let i = 0; i < newsId.length; i++) h = Math.imul(h ^ newsId.charCodeAt(i), 16777619)
  return ((h >>> 0) % 2) as 0 | 1
}

export type CategoryCoverInput = {
  headline: string
  categoryLabel: string
  place?: string | null
  image?: Buffer | null
  family: CoverFamily
  layout?: 0 | 1
}

type D = { ctx: SKRSContext2D; brand: Brand; img: Image | null; t: string; cat: string; place: string | null; v: 0 | 1 }

const TOP = 240
const BOT = 1680
const L = 84
const TW = REEL_W - L * 2

function fit(ctx: SKRSContext2D, font: (s: number) => string, text: string, width: number, maxLines: number, sizes: number[], lh = 1.12) {
  for (const s of sizes) {
    ctx.font = font(s)
    const lines = wrapLines((x) => ctx.measureText(x).width, text, width)
    if (lines.length <= maxLines) return { lines, size: s, lh: Math.round(s * lh), font: font(s) }
  }
  const s = sizes[sizes.length - 1]!
  ctx.font = font(s)
  return { lines: wrapLines((x) => ctx.measureText(x).width, text, width, maxLines), size: s, lh: Math.round(s * lh), font: font(s) }
}

type Fit = { lines: string[]; size: number; lh: number; font: string }
function lines(ctx: SKRSContext2D, f: Fit, x: number, y: number, color = WHITE, shadow = 0): void {
  const ls = f.lines
  const lh = f.lh
  ctx.font = f.font
  ctx.fillStyle = color
  ctx.textBaseline = 'top'
  if (shadow) { ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = shadow }
  ls.forEach((l, i) => ctx.fillText(l, x, y + i * lh))
  ctx.shadowBlur = 0
}

function photo(d: D, x: number, y: number, w: number, h: number, panY = 0.42): void {
  if (d.img) drawCover(d.ctx, d.img, x, y, w, h, 1, 0.5, panY)
  else { d.ctx.fillStyle = '#1a2a4a'; d.ctx.fillRect(x, y, w, h) }
}

function shade(ctx: SKRSContext2D, y0: number, y1: number, a0: number, a1: number, rgb = '0,0,0'): void {
  const g = ctx.createLinearGradient(0, y0, 0, y1)
  g.addColorStop(0, `rgba(${rgb},${a0})`)
  g.addColorStop(1, `rgba(${rgb},${a1})`)
  ctx.fillStyle = g
  ctx.fillRect(0, Math.min(y0, y1), REEL_W, Math.abs(y1 - y0))
}

/** Logo (karo + NaHaber) — açık zeminde koyu yazı için dark=true. */
function logo(d: D, x: number, y: number, size = 64, dark = false): void {
  const { ctx } = d
  if (d.brand.sig) return
  ctx.drawImage(d.brand.tile, x, y, size, size)
  const ws = Math.round(size * 0.62)
  if (!dark) { wordmark(ctx, x + size + 16, y + (size - ws) / 2 - 2, ws); return }
  ctx.font = `${ws}px ${FONT_XB}`
  ctx.textBaseline = 'top'
  ctx.fillStyle = NAVY
  ctx.fillText('Na', x + size + 16, y + (size - ws) / 2 - 2)
  const w = ctx.measureText('Na').width
  ctx.fillStyle = RED
  ctx.fillText('Haber', x + size + 16 + w, y + (size - ws) / 2 - 2)
}

function site(ctx: SKRSContext2D, x: number, y: number, color = 'rgba(255,255,255,0.75)'): void {
  ctx.font = `28px ${FONT_MD}`
  ctx.fillStyle = color
  ctx.textBaseline = 'top'
  ctx.fillText(houseText('nahaber.com'), x, y)
}

function pin(ctx: SKRSContext2D, x: number, y: number, r: number, color: string): void {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, r, Math.PI, 0)
  ctx.quadraticCurveTo(x + r, y + r * 0.9, x, y + r * 2.1)
  ctx.quadraticCurveTo(x - r, y + r * 0.9, x - r, y)
  ctx.fill()
  ctx.fillStyle = WHITE
  ctx.beginPath()
  ctx.arc(x, y, r * 0.4, 0, Math.PI * 2)
  ctx.fill()
}

// ─────────────────────────── aileler ───────────────────────────

function sondakika(d: D): void {
  const { ctx } = d
  photo(d, 0, 0, REEL_W, REEL_H)
  shade(ctx, 820, BOT, 0, 0.92)
  ctx.fillStyle = 'rgba(0,0,0,0.92)'
  ctx.fillRect(0, BOT, REEL_W, REEL_H - BOT)
  // kırmızı üst bant
  const bandY = d.v === 0 ? TOP + 40 : TOP + 150
  ctx.fillStyle = RED
  ctx.fillRect(0, bandY, REEL_W, 128)
  ctx.font = `92px ${FONT_ANTON}`
  ctx.fillStyle = WHITE
  ctx.textBaseline = 'middle'
  ctx.fillText('SON DAKİKA', L, bandY + 68)
  const sw = ctx.measureText('SON DAKİKA').width
  ctx.fillStyle = 'rgba(255,255,255,0.9)'
  for (let i = 0; i < 3; i++) ctx.fillRect(L + sw + 34 + i * 34, bandY + 30, 14, 68)
  if (d.v === 1) logo(d, L, TOP + 40, 60)
  else logo(d, REEL_W - L - 60 - wordmarkWidth(ctx, 37) - 16, bandY + 160, 60)
  const f = fit(ctx, (s) => `${s}px ${FONT_BLACK}`, d.t, TW, 4, [96, 88, 80, 72])
  const y = BOT - 110 - f.lines.length * f.lh
  ctx.fillStyle = RED
  ctx.fillRect(L, y - 40, 160, 12)
  lines(ctx, f, L, y, WHITE, 20)
  site(ctx, L, BOT - 70)
}

function asayis(d: D): void {
  const { ctx } = d
  photo(d, 0, 0, REEL_W, REEL_H, 0.4)
  // soluk ve koyu
  ctx.fillStyle = 'rgba(12,14,18,0.42)'
  ctx.globalCompositeOperation = 'saturation'
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  shade(ctx, 900, BOT, 0, 0.95)
  ctx.fillStyle = 'rgba(0,0,0,0.95)'
  ctx.fillRect(0, BOT, REEL_W, REEL_H - BOT)
  // sarı-siyah şerit
  const sy = d.v === 0 ? 560 : 420
  ctx.save()
  ctx.translate(REEL_W / 2, sy)
  ctx.rotate(d.v === 0 ? -0.09 : 0.08)
  const w = REEL_W * 1.4
  ctx.fillStyle = '#f6c90e'
  ctx.fillRect(-w / 2, -48, w, 96)
  ctx.fillStyle = '#111'
  for (let x = -w / 2; x < w / 2; x += 70) {
    ctx.beginPath(); ctx.moveTo(x, -48); ctx.lineTo(x + 26, -48); ctx.lineTo(x - 4, 48); ctx.lineTo(x - 30, 48); ctx.fill()
  }
  ctx.fillStyle = '#f6c90e'
  ctx.fillRect(-250, -40, 500, 80)
  ctx.font = `64px ${FONT_ANTON}`
  ctx.fillStyle = '#111'
  ctx.textBaseline = 'middle'
  const lab = d.cat
  ctx.fillText(lab, -ctx.measureText(lab).width / 2, 4)
  ctx.restore()
  ctx.fillStyle = 'rgba(0,0,0,0.6)'
  roundRectPath(ctx, L - 16, TOP + 16, 76 + 16 + wordmarkWidth(ctx, 37) + 28, 88, 44); ctx.fill()
  logo(d, L, TOP + 30, 60)
  const f = fit(ctx, (s) => `${s}px ${FONT_ANTON}`, d.t.toLocaleUpperCase('tr-TR'), TW, 4, [112, 100, 90, 80], 1.08)
  const y = BOT - 120 - f.lines.length * f.lh
  lines(ctx, f, L, y, WHITE, 16)
  if (d.place) {
    ctx.font = `32px ${FONT_XB}`
    ctx.fillStyle = '#f6c90e'
    ctx.textBaseline = 'top'
    ctx.fillText(d.place, L, y - 56)
  }
  site(ctx, L, BOT - 70)
}

function spor(d: D): void {
  const { ctx } = d
  const green = d.v === 0 ? ['#0b5d2a', '#063a1a'] : ['#0b2a5d', '#05142e']
  const g = ctx.createLinearGradient(0, 0, 0, REEL_H)
  g.addColorStop(0, green[0]!); g.addColorStop(1, green[1]!)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  if (d.img) {
    ctx.save(); ctx.globalAlpha = 0.55; photo(d, 0, 0, REEL_W, REEL_H); ctx.restore()
    shade(ctx, 0, REEL_H, 0.2, 0.85, d.v === 0 ? '6,58,26' : '5,20,46')
  } else {
    // saha çizgileri
    for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)'; ctx.fillRect(0, i * 240, REEL_W, 240) }
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 6
    ctx.strokeRect(70, 140, REEL_W - 140, REEL_H - 280)
    ctx.beginPath(); ctx.moveTo(70, REEL_H / 2); ctx.lineTo(REEL_W - 70, REEL_H / 2); ctx.stroke()
    ctx.beginPath(); ctx.arc(REEL_W / 2, REEL_H / 2, 170, 0, Math.PI * 2); ctx.stroke()
    ctx.strokeRect(REEL_W / 2 - 230, 140, 460, 220)
    ctx.strokeRect(REEL_W / 2 - 230, REEL_H - 360, 460, 220)
  }
  // eğik hız çizgileri
  ctx.fillStyle = '#d7ff3a'
  for (let i = 0; i < 4; i++) { slantPath(ctx, -40 + i * 46, TOP + 70, 22, 90, 40); ctx.fill() }
  ctx.font = `76px ${FONT_ANTON}`
  ctx.fillStyle = WHITE
  ctx.textBaseline = 'top'
  ctx.fillText(d.cat, 230, TOP + 72)
  logo(d, REEL_W - L - 56 - wordmarkWidth(ctx, 35) - 16, TOP + 86, 56)
  // eğik başlık
  ctx.save()
  ctx.transform(1, 0, -0.12, 1, 0, 0)
  const f = fit(ctx, (s) => `${s}px ${FONT_ANTON}`, d.t.toLocaleUpperCase('tr-TR'), TW - 40, 5, [138, 124, 110, 98, 88], 1.04)
  const y = d.v === 0 ? BOT - 140 - f.lines.length * f.lh : 640
  lines(ctx, f, L + 150, y, WHITE, 18)
  ctx.restore()
  ctx.fillStyle = '#d7ff3a'
  ctx.fillRect(L, BOT - 100, 220, 14)
  site(ctx, L, BOT - 70)
}

function ekonomi(d: D): void {
  const { ctx } = d
  ctx.fillStyle = '#0a1a33'
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  // ince ızgara
  ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 2
  for (let x = 0; x < REEL_W; x += 90) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, REEL_H); ctx.stroke() }
  for (let y = 0; y < REEL_H; y += 90) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(REEL_W, y); ctx.stroke() }
  logo(d, L, TOP + 30, 60)
  // fotoğraf kartı
  const py = TOP + 140
  const ph = 560
  ctx.save(); roundRectPath(ctx, L, py, TW, ph, 28); ctx.clip(); photo(d, L, py, TW, ph, 0.45); ctx.restore()
  // grafik çizgisi
  const up = d.v === 0
  const gold = '#f2b705'
  const pts = up ? [0.75, 0.68, 0.72, 0.55, 0.6, 0.42, 0.46, 0.28] : [0.3, 0.38, 0.33, 0.5, 0.45, 0.62, 0.58, 0.74]
  const gy = py + ph - 220
  ctx.strokeStyle = gold; ctx.lineWidth = 10; ctx.lineJoin = 'round'
  ctx.beginPath()
  pts.forEach((p, i) => { const x = L + 30 + i * ((TW - 60) / (pts.length - 1)); const y = gy + p * 200 - 40; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y) })
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 14
  ctx.stroke(); ctx.shadowBlur = 0
  // etiket
  const ty = py + ph + 50
  ctx.font = `34px ${FONT_XB}`
  const tw = ctx.measureText(d.cat).width
  ctx.fillStyle = gold
  roundRectPath(ctx, L, ty, tw + 104, 64, 32); ctx.fill()
  ctx.fillStyle = '#0a1a33'
  ctx.textBaseline = 'middle'
  ctx.fillText(up ? '▲' : '▼', L + 24, ty + 34)
  ctx.fillText(d.cat, L + 70, ty + 34)
  const f = fit(ctx, (s) => `${s}px ${FONT_XB}`, d.t, TW, 4, [76, 70, 64, 58])
  lines(ctx, f, L, ty + 100)
  ctx.fillStyle = gold
  ctx.fillRect(L, BOT - 92, 120, 6)
  site(ctx, L, BOT - 70)
}

function magazin(d: D): void {
  const { ctx } = d
  const g = ctx.createLinearGradient(0, 0, REEL_W, REEL_H)
  if (d.v === 0) { g.addColorStop(0, '#ff3d8b'); g.addColorStop(1, '#7b2cff') } else { g.addColorStop(0, '#ff8a3d'); g.addColorStop(1, '#ff2d6f') }
  ctx.fillStyle = g
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  // ışık daireleri
  for (const [x, y, r] of [[160, 380, 260], [940, 1300, 320], [880, 300, 140]] as const) {
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r)
    rg.addColorStop(0, 'rgba(255,255,255,0.35)'); rg.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = rg; ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  logo(d, L, TOP + 30, 60)
  // beyaz çerçeveli, hafif eğik fotoğraf
  const fw = 780, fh = 640
  ctx.save()
  ctx.translate(REEL_W / 2, TOP + 160 + fh / 2 + 20)
  ctx.rotate(d.v === 0 ? -0.035 : 0.035)
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 14
  ctx.fillStyle = WHITE
  ctx.fillRect(-fw / 2 - 22, -fh / 2 - 22, fw + 44, fh + 44)
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0
  if (d.img) drawCover(ctx, d.img, -fw / 2, -fh / 2, fw, fh, 1, 0.5, 0.4)
  ctx.restore()
  const ty = TOP + 160 + fh + 110
  ctx.font = `italic 40px ${FONT_CASLON}`
  ctx.fillStyle = WHITE
  ctx.textBaseline = 'top'
  ctx.fillText(d.cat.toLocaleLowerCase('tr-TR'), L, ty)
  const f = fit(ctx, (s) => `${s}px ${FONT_CASLON_B}`, d.t, TW, 3, [70, 64, 58, 52], 1.16)
  lines(ctx, f, L, ty + 64, WHITE, 10)
  site(ctx, L, BOT - 70, 'rgba(255,255,255,0.85)')
}

function saglik(d: D): void {
  const { ctx } = d
  ctx.fillStyle = '#f2fbfa'
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  const ph = d.v === 0 ? 860 : 760
  const py = d.v === 0 ? 0 : TOP + 130
  const teal = '#00a19a'
  const art = (x: number, y: number, w: number, h: number) => {
    if (d.img) { photo(d, x, y, w, h); return }
    const g = ctx.createLinearGradient(x, y, x + w, y + h)
    g.addColorStop(0, '#36cfc4'); g.addColorStop(1, '#0a8f8a')
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h)
    ctx.fillStyle = 'rgba(255,255,255,0.16)'
    for (let yy = y + 60; yy < y + h; yy += 150) for (let xx = x + 60 + ((yy / 150) % 2) * 75; xx < x + w; xx += 150) { ctx.fillRect(xx - 7, yy - 22, 14, 44); ctx.fillRect(xx - 22, yy - 7, 44, 14) }
    ctx.fillStyle = 'rgba(255,255,255,0.9)'
    const cx = x + w / 2, cy = y + h / 2 + 30
    roundRectPath(ctx, cx - 50, cy - 150, 100, 300, 24); ctx.fill()
    roundRectPath(ctx, cx - 150, cy - 50, 300, 100, 24); ctx.fill()
  }
  if (d.v === 0) art(0, 0, REEL_W, ph + TOP)
  else { ctx.save(); roundRectPath(ctx, L, py, TW, ph, 40); ctx.clip(); art(L, py, TW, ph); ctx.restore() }
  const cy = d.v === 0 ? TOP + ph - 60 : py + ph + 60
  // artı işareti rozet
  ctx.fillStyle = teal
  ctx.beginPath(); ctx.arc(L + 60, cy, 60, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = WHITE
  ctx.fillRect(L + 60 - 12, cy - 36, 24, 72)
  ctx.fillRect(L + 60 - 36, cy - 12, 72, 24)
  ctx.font = `38px ${FONT_XB}`
  ctx.fillStyle = teal
  ctx.textBaseline = 'middle'
  ctx.fillText(d.cat, L + 140, cy + 2)
  if (d.v === 0) logo(d, L, TOP + 30, 60)
  else logo(d, L, TOP + 30, 60, true)
  const f = fit(ctx, (s) => `${s}px ${FONT_XB}`, d.t, TW, 4, [74, 68, 62, 56], 1.15)
  lines(ctx, f, L, cy + 90, '#0b2b3a')
  ctx.fillStyle = teal
  ctx.fillRect(L, BOT - 92, 120, 6)
  site(ctx, L, BOT - 70, '#4a6b75')
}

function siyaset(d: D): void {
  const { ctx } = d
  const paper = d.v === 0 ? '#f4efe4' : '#0b1838'
  const ink = d.v === 0 ? '#14161c' : '#f4efe4'
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  if (d.img) {
    ctx.save(); ctx.globalAlpha = 0.18; photo(d, 0, 0, REEL_W, REEL_H); ctx.restore()
  }
  // gazete başlığı
  logo(d, L, TOP + 40, 60, d.v === 0)
  ctx.fillStyle = ink
  ctx.fillRect(L, TOP + 140, TW, 4)
  ctx.fillRect(L, TOP + 152, TW, 1.5)
  ctx.font = `30px ${FONT_SERIF}`
  ctx.textBaseline = 'top'
  const lab = d.cat.toLocaleUpperCase('tr-TR')
  ctx.fillText(lab, REEL_W - L - ctx.measureText(lab).width, TOP + 172)
  // büyük tırnak
  ctx.font = `300px ${FONT_CASLON_B}`
  ctx.fillStyle = RED
  ctx.fillText('“', L - 12, TOP + 230)
  const f = fit(ctx, (s) => `${s}px ${FONT_CASLON_B}`, d.t, TW, 6, [92, 84, 76, 70, 64], 1.18)
  const y = TOP + 500
  lines(ctx, f, L, y, ink)
  ctx.fillStyle = RED
  ctx.fillRect(L, y + f.lines.length * f.lh + 40, 200, 10)
  ctx.fillStyle = ink
  ctx.fillRect(L, BOT - 110, TW, 1.5)
  site(ctx, L, BOT - 80, d.v === 0 ? '#555' : 'rgba(244,239,228,0.7)')
}

function dunya(d: D): void {
  const { ctx } = d
  photo(d, 0, 0, REEL_W, REEL_H)
  // mavi ton
  ctx.globalCompositeOperation = 'color'
  ctx.fillStyle = d.v === 0 ? '#0d3b8c' : '#0b5e74'
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = 'rgba(4,16,44,0.35)'
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  // enlem-boylam
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 2
  const cx = d.v === 0 ? REEL_W - 160 : 160, cy = TOP + 300, R = 420
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke()
  for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.ellipse(cx, cy, R * k / 4, R, 0, 0, Math.PI * 2); ctx.stroke() }
  for (let k = -2; k <= 2; k++) { const yy = cy + (R * k) / 3; const hw = Math.sqrt(Math.max(0, R * R - (yy - cy) ** 2)); ctx.beginPath(); ctx.moveTo(cx - hw, yy); ctx.lineTo(cx + hw, yy); ctx.stroke() }
  shade(ctx, 900, BOT, 0, 0.92, '4,16,44')
  ctx.fillStyle = 'rgba(4,16,44,0.92)'
  ctx.fillRect(0, BOT, REEL_W, REEL_H - BOT)
  logo(d, L, TOP + 30, 60)
  const f = fit(ctx, (s) => `${s}px ${FONT_XB}`, d.t, TW, 4, [86, 78, 70, 64])
  const y = BOT - 120 - f.lines.length * f.lh
  ctx.font = `34px ${FONT_XB}`
  ctx.fillStyle = '#7cc4ff'
  ctx.textBaseline = 'top'
  const lab = `◉  ${d.cat}${d.place ? `  ·  ${d.place}` : ''}`
  ctx.fillText(lab, L, y - 64)
  lines(ctx, f, L, y, WHITE, 16)
  site(ctx, L, BOT - 70)
}

function yasam(d: D): void {
  const { ctx } = d
  photo(d, 0, 0, REEL_W, REEL_H, 0.45)
  shade(ctx, 0, TOP + 220, 0.5, 0)
  logo(d, L, TOP + 30, 60)
  const f = fit(ctx, (s) => `${s}px ${FONT_XB}`, d.t, TW - 80, 4, [68, 62, 56, 52], 1.16)
  const ch = 40 + 56 + f.lines.length * f.lh + 50
  const cy = d.v === 0 ? BOT - 60 - ch : TOP + 150
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 12
  ctx.fillStyle = 'rgba(255,255,255,0.94)'
  roundRectPath(ctx, L - 20, cy, TW + 40, ch, 44); ctx.fill()
  ctx.restore()
  ctx.font = `34px ${FONT_XB}`
  ctx.fillStyle = '#e07a00'
  ctx.textBaseline = 'top'
  ctx.fillText(`☀  ${d.cat}${d.place ? `  ·  ${d.place}` : ''}`, L + 20, cy + 40)
  lines(ctx, f, L + 20, cy + 96, '#1d2433')
  if (d.v === 1) site(ctx, L, BOT - 70, 'rgba(255,255,255,0.9)')
  else site(ctx, L + 20, cy + ch - 46, '#7a8090')
}

function yerel(d: D): void {
  const { ctx } = d
  const city = (d.place ?? d.cat).split(/[·,]/)[0]!.trim().toLocaleUpperCase('tr-TR')
  photo(d, 0, 0, REEL_W, REEL_H)
  shade(ctx, 0, REEL_H, 0.15, 0.6)
  shade(ctx, 1000, BOT, 0, 0.9, '7,21,48')
  ctx.fillStyle = 'rgba(7,21,48,0.9)'
  ctx.fillRect(0, BOT, REEL_W, REEL_H - BOT)
  // dev il adı (kontur)
  ctx.save()
  const size = Math.min(300, Math.floor((REEL_W - 40) / Math.max(4, city.length * 0.52)))
  ctx.font = `${size}px ${FONT_ANTON}`
  ctx.textBaseline = 'top'
  ctx.lineWidth = 5
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'
  const cy = d.v === 0 ? TOP + 130 : 760
  ctx.strokeText(city, L - 10, cy)
  ctx.restore()
  logo(d, L, TOP + 30, 60)
  const f = fit(ctx, (s) => `${s}px ${FONT_XB}`, d.t, TW, 4, [84, 76, 68, 62])
  const y = BOT - 120 - f.lines.length * f.lh
  pin(ctx, L + 20, y - 72, 18, RED)
  ctx.font = `34px ${FONT_XB}`
  ctx.fillStyle = WHITE
  ctx.textBaseline = 'top'
  ctx.fillText(d.place ?? d.cat, L + 56, y - 82)
  lines(ctx, f, L, y, WHITE, 16)
  ctx.fillStyle = RED
  ctx.fillRect(L, BOT - 92, 120, 6)
  site(ctx, L, BOT - 70)
}

function teknoloji(d: D): void {
  const { ctx } = d
  ctx.fillStyle = '#05070d'
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  if (d.img) { ctx.save(); ctx.globalAlpha = 0.35; photo(d, 0, 0, REEL_W, REEL_H); ctx.restore() }
  const cyan = d.v === 0 ? '#22e4ff' : '#9b6bff'
  // ızgara + devre
  ctx.strokeStyle = 'rgba(34,228,255,0.08)'; ctx.lineWidth = 2
  for (let x = 0; x < REEL_W; x += 60) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, REEL_H); ctx.stroke() }
  for (let y = 0; y < REEL_H; y += 60) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(REEL_W, y); ctx.stroke() }
  ctx.strokeStyle = cyan; ctx.lineWidth = 4
  ctx.shadowColor = cyan; ctx.shadowBlur = 20
  const paths = [[[600, 300], [780, 300], [840, 360], [1080, 360]], [[680, 480], [900, 480], [960, 420]], [[0, 1180], [220, 1180], [280, 1240], [520, 1240]]]
  for (const p of paths) { ctx.beginPath(); p.forEach(([x, y], i) => (i ? ctx.lineTo(x!, y!) : ctx.moveTo(x!, y!))); ctx.stroke(); const e = p[p.length - 1]!; ctx.fillStyle = cyan; ctx.beginPath(); ctx.arc(e[0]!, e[1]!, 10, 0, Math.PI * 2); ctx.fill() }
  ctx.shadowBlur = 0
  logo(d, L, TOP + 30, 60)
  // terminal etiketi
  ctx.font = `36px ${FONT_XB}`
  ctx.fillStyle = cyan
  ctx.textBaseline = 'top'
  const ty = 720
  ctx.fillText(`> ${d.cat.toLocaleLowerCase('tr-TR')}_`, L, ty)
  const f = fit(ctx, (s) => `${s}px ${FONT_BLACK}`, d.t, TW, 5, [88, 80, 72, 64])
  lines(ctx, f, L, ty + 80)
  ctx.fillStyle = cyan
  ctx.fillRect(L, BOT - 92, 120, 6)
  site(ctx, L, BOT - 70, 'rgba(255,255,255,0.6)')
}

function egitim(d: D): void {
  const { ctx } = d
  ctx.fillStyle = '#fffdf6'
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  // defter çizgileri + kenar
  ctx.strokeStyle = 'rgba(70,120,200,0.22)'; ctx.lineWidth = 2
  for (let y = 120; y < REEL_H; y += 76) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(REEL_W, y); ctx.stroke() }
  ctx.strokeStyle = 'rgba(227,27,35,0.45)'
  ctx.beginPath(); ctx.moveTo(L - 24, 0); ctx.lineTo(L - 24, REEL_H); ctx.stroke()
  logo(d, L, TOP + 30, 60, true)
  let ty = d.img ? TOP + 170 : TOP + 260
  if (d.img) {
    ctx.save(); roundRectPath(ctx, L, ty, TW, 520, 24); ctx.clip(); photo(d, L, ty, TW, 520); ctx.restore()
    ty += 580
  }
  ctx.font = `36px ${FONT_XB}`
  ctx.fillStyle = '#2d5bb9'
  ctx.textBaseline = 'top'
  ctx.fillText(`✎  ${d.cat}`, L, ty)
  const f = fit(ctx, (s) => `${s}px ${FONT_XB}`, d.t, TW, d.img ? 4 : 7, d.img ? [76, 70, 64, 58] : [112, 102, 94, 86, 78], 1.2)
  const y = ty + 80
  // fosforlu kalem: ilk satır (d.v=1 → ikinci satır)
  const hi = Math.min(d.v, f.lines.length - 1)
  ctx.font = `${f.size}px ${FONT_XB}`
  const hw = ctx.measureText(f.lines[hi] ?? '').width
  ctx.fillStyle = d.v === 0 ? 'rgba(255,230,0,0.7)' : 'rgba(120,240,140,0.6)'
  ctx.save(); ctx.translate(L - 10, y + hi * f.lh + f.size * 0.42); ctx.rotate(-0.012); ctx.fillRect(0, 0, hw + 20, f.size * 0.62); ctx.restore()
  lines(ctx, f, L, y, '#1b2340')
  site(ctx, L, BOT - 70, '#6a7090')
}

const DRAW: Record<CoverFamily, (d: D) => void> = { sondakika, asayis, spor, ekonomi, magazin, saglik, siyaset, dunya, yasam, yerel, teknoloji, egitim }

export async function renderCategoryCover(input: CategoryCoverInput, opts: { root?: string } = {}): Promise<Buffer> {
  const root = opts.root ?? process.cwd()
  ensureFonts(root)
  const brand = await loadBrand(root)
  const img = input.image ? await loadImage(input.image).catch(() => null) : null
  const canvas = createCanvas(REEL_W, REEL_H)
  const ctx = canvas.getContext('2d')
  DRAW[input.family]({
    ctx, brand, img,
    t: input.headline.replace(/\s+/g, ' ').trim(),
    cat: input.categoryLabel.toLocaleUpperCase('tr-TR'),
    place: input.place ? input.place.toLocaleUpperCase('tr-TR') : null,
    v: input.layout ?? 0,
  })
  return canvas.encode('jpeg', 90)
}
