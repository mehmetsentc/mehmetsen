/**
 * KALIP ŞABLONLARI — çizim (10 Ara 2026). Ortak düzenler; her şablon kalipCatalog'daki tanımıyla
 * (kategori rengi, etiket, damga) bu düzenlerden birini kullanır. Bilgiler kalipFacts'ten gelir.
 * Düzenin ihtiyaç duyduğu bilgi haberde yoksa kalipResolve daha sade düzene düşürür (uydurma yok).
 * Saf çizim (I/O yok). Spiker kartı ve karaoke altyazı ortak parçalardan (newsStyles5).
 */
import { createCanvas, type Canvas, type Image, type SKRSContext2D } from '@napi-rs/canvas'
import { FONT_ANTON, FONT_BLACK, FONT_CASLON, FONT_CASLON_B, FONT_MD, FONT_XB, RED, SAFE, roundRectPath, span } from './reelTheme'
import { REEL_H, REEL_W } from './timeline'
import { fitLines, up } from './newsStyles'
import type { CatFrame } from './newsStyles3'
import { NAVY } from './reelTheme'
import { headlineBlock, karaoke, label, outK, presenter, type Look } from './newsStyles5'
import { KALIP_DEFS, KALIP_LOOK, type KalipDef, type KalipLayout } from './kalipCatalog'
import type { KalipFacts, KalipNum } from './kalipFacts'
import { buildKonumMap, type KonumMap } from './konumMap'
import { plateLabel, type KonumPlace } from './konumLook'

export type KalipFrame = CatFrame & { def: KalipDef; layout: KalipLayout; kf: KalipFacts; photos?: Image[] | null; mediaH?: number; mediaTop?: number }

const TX = SAFE.x
const FULLW = REEL_W - 2 * SAFE.x // 912
const TW = REEL_W - SAFE.x - SAFE.right
const ease = (k: number) => 1 - (1 - k) ** 3

/** Görüntünün oturduğu bölge (top, h); tam ekran düzenlerde tüm kare. */
// GÖRÜNTÜ ÖNDE (10 Ara 2026): sunucu kartı kalktı; panel aşağı indi, görüntü alanı büyüdü.
// Eski: panel 640, içerik sonu 1196 (görüntü ekranın ~1/3'ü). Yeni: panel 860, içerik altyazının hemen üstüne kadar.
const PANEL_TOP = 860
const CONTENT_END = 1350
const FULL_LAYOUTS: ReadonlySet<KalipLayout> = new Set<KalipLayout>(['bant', 'flas', 'manset', 'soz', 'canli', 'kamera', 'muhur', 'kayan', 'plaka', 'uyari', 'harita', 'perde', 'yorum', 'mozaik', 'burc'])
export function kalipBox(layout: KalipLayout): { top: number; h: number } {
  if (FULL_LAYOUTS.has(layout)) return { top: 0, h: REEL_H }
  if (layout === 'sade') return { top: 420, h: 560 }
  if (layout === 'kartpostal') return { top: 300, h: 740 }
  if (layout === 'oncesonra') return { top: 330, h: 640 }
  if (layout === 'polaroid') return { top: 0, h: REEL_H }
  return { top: 0, h: PANEL_TOP }
}
/** yatay video kutuda kırpılmadan mı (tam ekran düzenlerde bulanık zeminli orta) */
/**
 * GÖRÜNTÜ ALANI (Ara 2026): fotoğraf/video yazının ve dolgunun altında kalmaz.
 * Her düzende görüntü kendi alanına kırpılmadan sığdırılır (kenarlar bulanık zemin);
 * yazı bu alanın altında başlar. Değer: alanın bittiği y (yazının hemen üstü).
 */
const AREA_END: Partial<Record<KalipLayout, number>> = {
  bant: 840, flas: 760, manset: 500, soz: 720, canli: 860, plaka: 800, kamera: 920, muhur: 660, kayan: 820, uyari: 680, harita: 510,
}
/** görüntüyü kendi çerçevesinde/zemininde çizen düzenler (alan yok) */
/** Kullanıcı kararı (10 Ara): görsel varsa ekranın üst 2/3'ü görselin; yazılar alttaki bölümde. */
export const MEDIA_H = 1240
/** yatay görselin ekrandaki yüksekliği ve üst boşluğu (10 Ara: görsel büyük, dolgu az) */
export const LAND_H = 900
export const LAND_TOP = 190
/** alt bölümde altyazının alt sınırı */
const LOWER_CAPTION_BOTTOM = 1740
const SELF_MEDIA: ReadonlySet<KalipLayout> = new Set<KalipLayout>(['polaroid', 'kartpostal', 'oncesonra', 'mozaik', 'yorum', 'burc', 'kadro'])
export function kalipArea(layout: KalipLayout): { top: number; h: number } | null {
  if (SELF_MEDIA.has(layout)) return null
  return { top: 0, h: MEDIA_H }
}
export const kalipFitsBox = (layout: KalipLayout) => !FULL_LAYOUTS.has(layout) && layout !== 'polaroid'
export const kalipChunking = (_l: KalipLayout): [number, number] => [6, 40]

// ── veri: büyük rakam, satırlar ──────────────────────────────────────────────
export function bigNumFor(def: KalipDef, kf: KalipFacts): KalipNum | null {
  const by = (pred: (n: KalipNum) => boolean) => kf.nums.find(pred) ?? null
  const unit = (re: RegExp) => by((n) => n.kind === 'unit' && re.test(n.value))
  switch (def.sub) {
    case 'buyukluk':
    case 'son':
    case 'merkez':
      return by((n) => n.kind === 'mag')
    case 'faiz':
    case 'enflasyon':
      return by((n) => n.kind === 'pct')
    case 'altin':
    case 'doviz':
    case 'kripto':
      return by((n) => n.kind === 'money') ?? by((n) => n.kind === 'pct')
    case 'borsa':
      return by((n) => n.kind === 'count' && /puan/u.test(n.label)) ?? by((n) => n.kind === 'pct') ?? by((n) => n.kind === 'money')
    case 'kar':
      return unit(/cm|metre/u)
    case 'yagmur':
      return unit(/mm/u)
    case 'firtina':
      return unit(/km/u)
    case 'sicak':
      return by((n) => n.kind === 'temp')
    case 'uyusturucu':
      return unit(/kg|ton|gram/u) ?? by((n) => n.kind === 'count')
    case 'atletizm':
      return unit(/saniye|metre/u)
    case 'oylama':
    case 'sonuc':
      return by((n) => n.kind === 'count') ?? by((n) => n.kind !== 'temp')
    case 'yogunluk':
      return def.layout === 'gosterge' ? by((n) => n.kind === 'pct') : by((n) => n.kind === 'count') ?? by((n) => n.kind === 'pct')
    case 'sure':
      return unit(/dakika|saat/u)
    case 'inceleme':
    case 'restoran':
      return by((n) => n.kind === 'count' && /puan/u.test(n.label)) ?? by((n) => n.kind !== 'temp')
    case 'yayin':
    case 'hasat':
      return by((n) => n.kind === 'count') ?? unit(/ton|kg/u) ?? by((n) => n.kind !== 'temp')
    case 'yangin':
      return unit(/hektar|dönüm/u) ?? by((n) => n.kind !== 'temp')
    case 'iklim':
      return by((n) => n.kind === 'temp') ?? by((n) => n.kind !== 'mag')
    case 'kredi':
    case 'su':
    case 'elektrikli':
      return by((n) => n.kind === 'pct') ?? by((n) => n.kind !== 'temp')
    case 'burs':
    case 'maas':
    case 'akaryakit':
      return by((n) => n.kind === 'money') ?? by((n) => n.kind === 'pct')
  }
  if (def.cat === 'deprem') return by((n) => n.kind === 'mag')
  return kf.nums.find((n) => n.kind !== 'temp') ?? null
}

type Rows = Array<[string, string]>
const placeText = (k: KonumPlace | null) => (k ? (k.district ? `${k.district}, ${k.name}` : k.name) : null)
const dateText = (kf: KalipFacts) => (kf.date ? `${kf.date.day} ${kf.date.mon}${kf.date.dow ? ` ${kf.date.dow}` : ''}` : null)
const rows = (list: Array<[string, string | null | undefined]>): Rows => list.filter((r): r is [string, string] => !!r[1])

export function kvRows(layout: KalipLayout, def: KalipDef, kf: KalipFacts): Rows {
  const suspect = kf.nums.find((n) => n.kind === 'count' && /şüpheli|gözaltı|zanlı/u.test(n.label))
  switch (layout) {
    case 'dosya':
      return rows([['Yer', placeText(kf.place)], ['Şüpheli', suspect ? `${suspect.value} ${suspect.label}` : null], ['Durum', kf.status], ['Tarih', dateText(kf)]])
    case 'duyuru':
      return rows([['Tarih', dateText(kf)], ['Saat', kf.timeRange], ['Yer', placeText(kf.place)]])
    case 'takvim':
      return rows([['Yer', placeText(kf.place)], ['Saat', kf.timeRange]])
    case 'imza': {
      const fee = kf.nums.find((n) => n.kind === 'money')
      return rows([['Süre', kf.years], ['Bedel', fee?.value]])
    }
    case 'hesap':
      return kf.nums.filter((n) => n.kind === 'money' || n.kind === 'pct').slice(0, 4).map((n) => [capFirst(n.label || 'Tutar'), n.value])
  }
  return []
}
/** baştaki rakam / virgül artıklarını atar; yine rakam içeriyorsa boş */
const tidyLabel = (l: string) => {
  const t = (l || '').replace(/^[\d.,%\s'’-]+/u, '').trim()
  return /\d/u.test(t) ? '' : t
}
/** ek satırda gösterilecek kadar temiz etiket: kısa, rakamsız */
const cleanLabel = (l: string) => !!l && l.length <= 26 && !/\d/u.test(l)
const capFirst = (s: string) => (s ? s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1) : s)

/** Tablo satırları: sıralı isimler > iller > rakamlar. */
/** Çubuk grafiği değerleri: önce yüzdeler; yoksa aynı türden (tutar / adet / birim) en az üç sayı. */
export function barValues(kf: KalipFacts): KalipNum[] {
  const pct = kf.nums.filter((n) => n.kind === 'pct' || (n.kind === 'unit' && /mm/u.test(n.value)))
  if (pct.length >= 3) return pct.slice(0, 5)
  for (const kind of ['money', 'count', 'unit'] as const) {
    const same = kf.nums.filter((n) => n.kind === kind && cleanLabel(n.label))
    if (same.length >= 3) return same.slice(0, 5)
  }
  return []
}

export function tableRows(def: KalipDef, kf: KalipFacts): Rows {
  if (kf.ranked.length >= 3) return kf.ranked.map((r) => [r.name, r.value])
  if ((def.cat === 'deprem' || def.cat === 'meteo') && kf.provinces.length >= 3) return kf.provinces.map((p) => [p.name, ''])
  const nums = kf.nums.filter((n) => cleanLabel(n.label) && n.kind !== 'mag')
  if (nums.length >= 3) return nums.slice(0, 5).map((n) => [capFirst(n.label), n.value])
  return []
}

/** Düzenin ihtiyacı karşılanmazsa daha sade düzen (bilgi uydurulmaz). */
export function kalipResolve(def: KalipDef, kf: KalipFacts, photos: number): KalipLayout {
  const L = def.layout
  const has = (l: KalipLayout): boolean => {
    switch (l) {
      case 'skor':
        return !!kf.score
      case 'karsi':
        return !!kf.teams
      case 'gol':
        return !!(kf.minute || kf.score)
      case 'rakam':
      case 'grafik':
      case 'gosterge':
        return !!bigNumFor(def, kf)
      case 'pano':
        return kf.nums.filter((n) => n.kind !== 'temp').length >= 2
      case 'cubuk':
        return barValues(kf).length >= 3
      case 'tablo':
        return tableRows(def, kf).length >= 3
      case 'sira':
        return kf.ranked.length >= 2
      case 'fikstur':
        return kf.fixtures.length >= 2
      case 'akis':
        return kf.steps.length >= 2
      case 'liste':
      case 'kayan':
        return kf.items.length >= 2
      case 'dosya':
      case 'duyuru':
      case 'hesap':
        return kvRows(l, def, kf).length >= 2
      case 'imza':
        return kvRows(l, def, kf).length >= 1
      case 'takvim':
        return !!kf.date
      case 'alinti':
      case 'soz':
        return !!kf.quote
      case 'harita':
        return kf.provinces.length > 0 || !!kf.place
      case 'plaka':
      case 'kartpostal':
        return !!kf.place
      case 'hava':
        return !!kf.temp
      case 'rota':
        return !!kf.route
      case 'oncesonra':
        return photos >= 2
      case 'kadro':
        return kf.names11.length >= 11
      case 'sayac':
        return kf.daysTo != null
      case 'mozaik':
        return photos >= 3
      default:
        return true
    }
  }
  const chain: Partial<Record<KalipLayout, KalipLayout[]>> = {
    skor: ['karsi', 'bant'],
    karsi: ['bant'],
    gol: ['bant'],
    rakam: ['pano', 'bant'],
    grafik: ['pano', 'bant'],
    gosterge: ['rakam', 'bant'],
    pano: ['liste', 'bant'],
    cubuk: ['pano', 'liste', 'bant'],
    tablo: ['liste', 'bant'],
    sira: ['liste', 'bant'],
    fikstur: ['liste', 'bant'],
    akis: ['liste', 'bant'],
    dosya: ['liste', 'bant'],
    duyuru: ['liste', 'bant'],
    hesap: ['pano', 'bant'],
    imza: ['muhur'],
    hava: ['bant'],
    alinti: ['bant'],
    soz: ['bant'],
    harita: ['bant'],
    plaka: ['bant'],
    kartpostal: ['bant'],
    takvim: ['bant'],
    rota: ['bant'],
    oncesonra: ['bant'],
    kadro: ['bant'],
    sayac: ['takvim', 'bant'],
    mozaik: ['polaroid'],
    liste: ['bant'],
    kayan: ['bant'],
  }
  if (has(L)) return L
  for (const alt of chain[L] ?? ['bant']) if (has(alt)) return alt
  return 'bant'
}

// ── yardımcılar ─────────────────────────────────────────────────────────────
function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}
const fadeIn = (f: CatFrame) => span(f.t, 0.05, 0.45)

// ── SABİT YAZI YOK (Ara 2026): şablonun etiketi/damgası yalnız haber metni destekliyorsa ──
// Her şablon her haberle kullanılabilsin: «Canlı», «Basın toplantısı», «Kar», «YANLIŞ»…
// haberde geçmiyorsa yerine haberin kategorisi (ya da hiçbir şey) yazılır.
const fold = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/[’'`]/gu, ' ')
const textCache = new WeakMap<KalipFacts, string>()
function newsText(f: KalipFrame): string {
  let v = textCache.get(f.kf)
  if (v == null) {
    v = fold([f.headline, ...f.kf.sentences, ...f.chunks.map((c) => c.text)].join(' '))
    textCache.set(f.kf, v)
  }
  return v
}
/** ifadenin anlamlı her sözcüğü (ilk 5 harfi) haber metninde geçiyor mu */
export function saidIn(text: string, phrase: string): boolean {
  const words = fold(phrase).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3)
  if (!words.length) return false
  const t = ` ${text.replace(/[^\p{L}\p{N}]+/gu, ' ')} `
  return words.every((w) => t.includes(` ${w.slice(0, 5)}`))
}
const said = (f: KalipFrame, phrase: string) => saidIn(newsText(f), phrase)
/** şablonun başlık etiketi: haberin kategorisi */
function kick(f: KalipFrame, fb: string = f.category): string {
  // kullanıcı kararı (10 Ara): üst etiket her zaman haberin kategorisi; olay türü (hırsızlık, cinayet, kaza…) yazılmaz
  void f
  return fb
}
/** doğrulama damgası haberin kendi hükmünden; diğer damgalar yalnız haberde geçiyorsa */
export function verdictOf(text: string): 'YANLIŞ' | 'DOĞRU' | 'YANILTICI' | null {
  if (/yanıltıcı|bağlamından kopar/u.test(text)) return 'YANILTICI'
  if (/yanlış|gerçeği yansıtmıyor|asılsız|doğru değil|uydurma|sahte/u.test(text)) return 'YANLIŞ'
  if (/iddia doğru|doğrulandı|doğru çıktı/u.test(text)) return 'DOĞRU'
  return null
}
function stampOf(f: KalipFrame): string | null {
  const st = f.def.opt?.stamp
  if (st === 'YANLIŞ' || st === 'DOĞRU' || st === 'YANILTICI') return verdictOf(newsText(f))
  if (st && said(f, st)) return st
  return /resm[iî] gazete|genelge|yönetmelik|resmi açıklama/u.test(newsText(f)) ? 'RESMİ' : null
}

/** Panel: görüntünün altı düz zemin, üst kenarda yumuşak geçiş. */
function panelBelow(ctx: SKRSContext2D, f: CatFrame, bg: string, top: number) {
  ctx.save()
  ctx.globalAlpha *= f.hasMedia ? fadeIn(f) : 1
  if (!f.hasMedia) {
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, REEL_W, REEL_H)
  }
  // GÖRÜNTÜ ALANI (Ara 2026): görüntü panelin üstündeki alanda, kırpılmadan;
  // panelin altı (altyazı altı) bulanık zemine doğru açılır.
  // görüntü kendi alanında (panelin üstünde); panel yalnız bulanık zemini koyultur
  const body = f.hasMedia ? 0.86 : 1
  // yatay görüntü kutuda: geçiş görüntünün alt kenarında kısa (görüntünün üstüne binmez)
  const g0 = f.hasMedia ? top - 70 : top - 260
  const g = ctx.createLinearGradient(0, g0, 0, top + 120)
  g.addColorStop(0, hexA(bg, 0))
  g.addColorStop(1, hexA(bg, body))
  ctx.fillStyle = g
  ctx.fillRect(0, g0, REEL_W, top + 120 - g0)
  const endY = SAFE.bottom + 20
  ctx.fillStyle = hexA(bg, body)
  ctx.fillRect(0, top + 120, REEL_W, endY - top - 120)
  const b = ctx.createLinearGradient(0, endY, 0, REEL_H)
  b.addColorStop(0, hexA(bg, body))
  b.addColorStop(1, hexA(bg, f.hasMedia ? 0.45 : 1))
  ctx.fillStyle = b
  ctx.fillRect(0, endY, REEL_W, REEL_H - endY)
  // üstte okunurluk için hafif karartma
  const t = ctx.createLinearGradient(0, 0, 0, SAFE.top + 160)
  t.addColorStop(0, 'rgba(0,0,0,0.45)')
  t.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = t
  ctx.fillRect(0, 0, REEL_W, SAFE.top + 160)
  ctx.restore()
}

/** Tam ekran görüntüde alttan koyulaşan geçiş. */
function scrimFull(ctx: SKRSContext2D, f: CatFrame, bg: string, from = 0.42) {
  ctx.save()
  ctx.globalAlpha *= f.hasMedia ? fadeIn(f) : 1
  if (!f.hasMedia) {
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, REEL_W, REEL_H)
  }
  // görüntü varsa: koyulaşma görüntü alanının altından başlar (görüntünün üstüne binmez)
  const m = f.hasMedia
  const ar = m && 'layout' in f ? kalipArea((f as KalipFrame).layout) : null
  if (ar) from = Math.max(from, (ar.top + ar.h) / REEL_H)
  const g = ctx.createLinearGradient(0, REEL_H * from, 0, REEL_H)
  g.addColorStop(0, hexA(bg, 0))
  g.addColorStop(0.35, hexA(bg, m ? 0.66 : 0.78))
  g.addColorStop(0.75, hexA(bg, m ? 0.74 : 0.9))
  g.addColorStop(1, hexA(bg, m ? 0.4 : 0.96))
  ctx.fillStyle = g
  ctx.fillRect(0, REEL_H * from, REEL_W, REEL_H * (1 - from))
  const t = ctx.createLinearGradient(0, 0, 0, SAFE.top + 160)
  t.addColorStop(0, 'rgba(0,0,0,0.5)')
  t.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = t
  ctx.fillRect(0, 0, REEL_W, SAFE.top + 160)
  ctx.restore()
}

function chip(ctx: SKRSContext2D, text: string, x: number, y: number, bg: string, fg: string, size = 30): number {
  ctx.font = `${size}px ${FONT_XB}`
  const tt = up(text)
  let w = size * 1.1
  for (const ch of tt) w += ctx.measureText(ch).width + 2
  const h = Math.round(size * 1.7)
  ctx.fillStyle = bg
  roundRectPath(ctx, x, y, w, h, 8)
  ctx.fill()
  label(ctx, tt, x + size * 0.55, y + (h - size) / 2 - 1, fg, size, 2)
  return w
}

function textAt(ctx: SKRSContext2D, text: string, x: number, y: number, font: string, color: string, base: CanvasTextBaseline = 'top', align: CanvasTextAlign = 'left') {
  ctx.font = font
  ctx.fillStyle = color
  ctx.textBaseline = base
  ctx.textAlign = align
  ctx.fillText(text, x, y)
  ctx.textAlign = 'left'
}

function fitOne(ctx: SKRSContext2D, text: string, font: (s: number) => string, sizes: number[], width: number): { size: number; text: string } {
  const { size, lines } = fitLines(ctx, text, font, sizes, width, 1)
  return { size, text: lines[0] ?? text }
}

/** Üst etiket: kategori rengi şerit + kicker (+ yer). */
function topKicker(ctx: SKRSContext2D, f: KalipFrame, lk: Look, text: string) {
  const k = span(f.t, 0.2, 0.5) * outK(f)
  if (k <= 0) return
  ctx.save()
  ctx.globalAlpha *= k
  const w = chip(ctx, text, TX, SAFE.top + 24, lk.accent, darkOn(lk.accent))
  const place = f.place && f.def.cat !== 'meteo' ? up(f.place) : null
  if (place) {
    ctx.font = `28px ${FONT_XB}`
    const pw = ctx.measureText(place).width + 36
    if (TX + w + 14 + pw < REEL_W - SAFE.right) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)'
      roundRectPath(ctx, TX + w + 12, SAFE.top + 24, pw, 51, 8)
      ctx.fill()
      textAt(ctx, place, TX + w + 30, SAFE.top + 24 + 26, `28px ${FONT_XB}`, '#fff', 'middle')
    }
  }
  ctx.restore()
}

/** açık renk vurguda koyu yazı */
function darkOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  const l = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)
  return l > 150 ? '#111111' : '#FFFFFF'
}

const lookOf = (f: KalipFrame): Look => {
  const L = KALIP_LOOK[f.def.cat]
  return { bg: L.bg, accent: L.accent, accent2: L.accent, ink: L.ink, sub: '#FFFFFF', tone: 'haber', subBox: false }
}

function head(ctx: SKRSContext2D, f: KalipFrame, y: number, k: number, sizes = [62, 56, 50, 46], lines = 3, color = '#FFFFFF', font = FONT_XB): number {
  return headlineBlock(ctx, f.headline, y, (s) => `${s}px ${font}`, sizes, color, lines, k)
}

/** Görüntünün üstüne yazılan satırlar için gölge. */
function shadow(ctx: SKRSContext2D, on: boolean) {
  ctx.shadowColor = on ? 'rgba(0,0,0,0.6)' : 'transparent'
  ctx.shadowBlur = on ? 14 : 0
}

// ── FOTO ÜSTÜ DÜZENLER ──────────────────────────────────────────────────────
function drawBant(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  scrimFull(ctx, f, lk.bg)
  topKicker(ctx, f, lk, kick(f))
  const k = span(t, 0.45, 0.85) * ok
  if (k <= 0) return
  // alt bant: sol kenarda kategori çizgisi, başlık, tek satır ayrıntı
  const y0 = 880
  ctx.save()
  ctx.globalAlpha *= k
  ctx.fillStyle = lk.accent
  ctx.fillRect(TX - 24, y0, 10, 250 * ease(k))
  ctx.restore()
  const yb = head(ctx, f, y0, k)
  const sub = f.kf.items[0]
  if (sub) {
    ctx.save()
    ctx.globalAlpha *= span(t, 0.9, 1.3) * ok
    const { size, lines } = fitLines(ctx, sub, (s) => `${s}px ${FONT_MD}`, [38, 34], TW, 2)
    lines.forEach((l, i) => textAt(ctx, l, TX, Math.min(yb + 22, CONTENT_END - 2 * size * 1.3) + i * size * 1.3, `${size}px ${FONT_MD}`, KALIP_LOOK[f.def.cat].sub))
    ctx.restore()
  }
}

function drawFlas(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  scrimFull(ctx, f, '#140805', 0.35)
  const red = f.breaking ? RED : '#C2410C'
  // üstte flaş bandı: «DEPREM» + saat
  const k = span(t, 0.1, 0.4) * ok
  ctx.save()
  ctx.globalAlpha *= k
  ctx.fillStyle = red
  ctx.fillRect(0, SAFE.top + 10, REEL_W * ease(k), 92)
  const blink = Math.floor(t * 2.2) % 2 === 0 ? 1 : 0.35
  ctx.globalAlpha *= blink
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.arc(TX + 18, SAFE.top + 56, 12, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  ctx.save()
  ctx.globalAlpha *= k
  label(ctx, up(kick(f, f.breaking ? 'Son dakika' : f.category)), TX + 46, SAFE.top + 38, '#fff', 40, 4)
  const time = f.kf.steps[0]?.time
  if (time) textAt(ctx, time, REEL_W - SAFE.right, SAFE.top + 56, `40px ${FONT_BLACK}`, '#fff', 'middle', 'right')
  ctx.restore()
  const hk = span(t, 0.4, 0.8) * ok
  const big = bigNumFor(f.def, f.kf)
  let y = 780
  if (big && hk > 0) {
    ctx.save()
    ctx.globalAlpha *= hk
    textAt(ctx, big.value, TX, y, `170px ${FONT_BLACK}`, lk.accent)
    ctx.restore()
    y += 190
  }
  const yb = head(ctx, f, y, hk, [60, 54, 48], 3)
  const sub = yb + 100 < CONTENT_END ? f.kf.items[0] : null
  if (sub) {
    ctx.save()
    ctx.globalAlpha *= span(t, 1, 1.4) * ok
    const { size, lines } = fitLines(ctx, sub, (s) => `${s}px ${FONT_MD}`, [38, 34], TW, 2)
    lines.forEach((l, i) => textAt(ctx, l, TX, Math.min(yb + 20, CONTENT_END - 2 * size * 1.3) + i * size * 1.3, `${size}px ${FONT_MD}`, '#F1D9CF'))
    ctx.restore()
  }
}

function drawSade(ctx: SKRSContext2D, f: KalipFrame) {
  const { t } = f
  const ok = outK(f)
  const B = kalipBox('sade')
  // görüntü kutusu dışı siyah; görüntü gri tonlu
  ctx.save()
  ctx.globalCompositeOperation = 'saturation'
  ctx.globalAlpha *= span(t, 0, 0.5)
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, B.top, REEL_W, B.h)
  ctx.restore()
  ctx.save()
  ctx.globalAlpha *= f.hasMedia ? span(t, 0, 0.4) : 1
  ctx.fillStyle = '#0B0B0C'
  ctx.fillRect(0, 0, REEL_W, B.top)
  ctx.fillRect(0, B.top + B.h, REEL_W, REEL_H - B.top - B.h)
  if (!f.hasMedia) ctx.fillRect(0, B.top, REEL_W, B.h)
  ctx.restore()
  const k = span(t, 0.3, 0.8) * ok
  ctx.save()
  ctx.globalAlpha *= k
  ctx.fillStyle = '#9CA3AF'
  ctx.fillRect(TX, SAFE.top + 60, 60, 3)
  label(ctx, up(kick(f)), TX, SAFE.top + 82, '#9CA3AF', 26, 4)
  ctx.restore()
  head(ctx, f, B.top + B.h + 50, span(t, 0.6, 1.1) * ok, [54, 50, 46], 3, '#F3F4F6', FONT_CASLON_B)
}

function drawManset(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  scrimFull(ctx, f, lk.bg, 0.3)
  topKicker(ctx, f, lk, kick(f))
  const k = span(t, 0.35, 0.75) * ok
  if (k <= 0) return
  const { size, lines } = fitLines(ctx, up(f.headline), (s) => `${s}px ${FONT_ANTON}`, [150, 130, 112, 96, 84], FULLW, 4)
  const lh = Math.round(size * 1.02)
  const y0 = CONTENT_END - lines.length * lh - 40
  ctx.save()
  lines.forEach((l, i) => {
    const kk = span(t, 0.35 + i * 0.12, 0.7 + i * 0.12) * ok
    ctx.globalAlpha = kk
    textAt(ctx, l, TX - (1 - ease(kk)) * 60, y0 + i * lh, `${size}px ${FONT_ANTON}`, i === 0 ? lk.accent : '#fff')
  })
  ctx.restore()
}

function drawSoz(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  scrimFull(ctx, f, lk.bg, 0.38)
  topKicker(ctx, f, lk, kick(f))
  const q = f.kf.quote!
  const k = span(t, 0.5, 0.9) * ok
  ctx.save()
  ctx.globalAlpha *= k
  const { size, lines } = fitLines(ctx, `“${q.text}”`, (s) => `${s}px ${FONT_XB}`, [64, 58, 52, 46], FULLW, 4)
  const lh = Math.round(size * 1.18)
  const y0 = 860
  shadow(ctx, true)
  lines.forEach((l, i) => {
    // vurgu: ilk satır sarı alt çizgi
    if (i === 0) {
      ctx.font = `${size}px ${FONT_XB}`
      ctx.fillStyle = hexA(lk.accent, 0.9)
      ctx.fillRect(TX - 6, y0 + size * 0.78, ctx.measureText(l).width + 12, size * 0.26)
    }
    textAt(ctx, l, TX, y0 + i * lh, `${size}px ${FONT_XB}`, '#fff')
  })
  shadow(ctx, false)
  const yy = y0 + lines.length * lh + 26
  if (q.who) textAt(ctx, `— ${q.who}`, TX, yy, `36px ${FONT_MD}`, KALIP_LOOK[f.def.cat].sub)
  ctx.restore()
  // başlık küçük, en altta
  head(ctx, f, Math.min(CONTENT_END - 100, yy + 76), span(t, 1.2, 1.6) * ok, [38, 34], 2, '#E5E7EB')
}

function drawCanli(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  scrimFull(ctx, f, lk.bg)
  const k = span(t, 0.15, 0.45) * ok
  ctx.save()
  ctx.globalAlpha *= k
  const w = chip(ctx, /canlı|naklen/u.test(newsText(f)) ? 'CANLI' : up(f.category), TX, SAFE.top + 24, RED, '#fff', 32)
  ctx.globalAlpha *= Math.floor(t * 2) % 2 === 0 ? 1 : 0.3
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.arc(TX + w + 26, SAFE.top + 51, 10, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  const hk = span(t, 0.45, 0.85) * ok
  const loc = placeText(f.kf.place)
  let y = 900
  if (loc && hk > 0) {
    ctx.save()
    ctx.globalAlpha *= hk
    ctx.fillStyle = lk.accent
    ctx.fillRect(TX, y, 8, 46)
    textAt(ctx, up(loc), TX + 24, y + 4, `38px ${FONT_XB}`, lk.accent)
    ctx.restore()
    y += 74
  }
  head(ctx, f, y, hk)
}

function drawKartpostal(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  const B = kalipBox('kartpostal')
  const x = 70
  const w = REEL_W - 140
  // kart: kenar boşluğu kâğıt rengi, kutu dışı zemin
  ctx.save()
  ctx.globalAlpha *= f.hasMedia ? span(t, 0, 0.4) : 1
  ctx.fillStyle = lk.bg
  ctx.beginPath()
  ctx.rect(0, 0, REEL_W, REEL_H)
  ctx.rect(x, B.top, w, B.h)
  ctx.clip('evenodd')
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  ctx.restore()
  ctx.save()
  ctx.globalAlpha *= span(t, 0, 0.4)
  ctx.strokeStyle = '#F7F1E6'
  ctx.lineWidth = 22
  ctx.strokeRect(x - 11, B.top - 11, w + 22, B.h + 22)
  ctx.restore()
  const name = up(f.kf.place?.name ?? f.place ?? '')
  const k = span(t, 0.4, 0.9) * ok
  if (name && k > 0) {
    ctx.save()
    ctx.globalAlpha *= k
    const { size } = fitOne(ctx, name, (s) => `${s}px ${FONT_ANTON}`, [200, 170, 140, 120, 100], w - 60)
    ctx.font = `${size}px ${FONT_ANTON}`
    shadow(ctx, true)
    textAt(ctx, name, REEL_W / 2, B.top + B.h - size * 1.05, `${size}px ${FONT_ANTON}`, '#fff', 'top', 'center')
    shadow(ctx, false)
    ctx.restore()
  }
  head(ctx, f, B.top + B.h + 44, span(t, 0.9, 1.3) * ok, [44, 40, 36], 2, '#fff')
}

function drawPlaka(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  scrimFull(ctx, f, lk.bg)
  const p = f.kf.place!
  const k = span(t, 0.3, 0.7) * ok
  ctx.save()
  ctx.globalAlpha *= k
  // plaka rozeti: mavi TR şeridi + beyaz alan
  const y = 830
  const w = 360
  const h = 110
  ctx.fillStyle = '#fff'
  roundRectPath(ctx, TX, y, w, h, 12)
  ctx.fill()
  ctx.strokeStyle = '#111'
  ctx.lineWidth = 5
  ctx.stroke()
  ctx.fillStyle = '#1D4ED8'
  roundRectPath(ctx, TX + 4, y + 4, 54, h - 8, 8)
  ctx.fill()
  textAt(ctx, 'TR', TX + 31, y + h - 22, `24px ${FONT_XB}`, '#fff', 'middle', 'center')
  textAt(ctx, plateLabel(p.plate), TX + 60 + (w - 60) / 2, y + h / 2 + 4, `84px ${FONT_BLACK}`, '#111', 'middle', 'center')
  textAt(ctx, up(placeText(p) ?? ''), TX + w + 28, y + h / 2, `38px ${FONT_XB}`, lk.accent, 'middle')
  ctx.restore()
  head(ctx, f, y + h + 44, span(t, 0.6, 1) * ok)
}

function drawKamera(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  // gri ton + tarama çizgileri + kayıt çerçevesi
  ctx.save()
  ctx.globalCompositeOperation = 'saturation'
  ctx.globalAlpha *= span(t, 0, 0.4)
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  ctx.restore()
  ctx.save()
  ctx.globalAlpha *= 0.12
  ctx.fillStyle = '#000'
  for (let y = (t * 60) % 6; y < REEL_H; y += 6) ctx.fillRect(0, y, REEL_W, 2)
  ctx.restore()
  scrimFull(ctx, f, '#0A0A0A', 0.5)
  const k = span(t, 0.1, 0.4) * ok
  ctx.save()
  ctx.globalAlpha *= k
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'
  ctx.lineWidth = 5
  const m = 60
  const L = 70
  for (const [cx, cy, sx, sy] of [[m, SAFE.top, 1, 1], [REEL_W - m, SAFE.top, -1, 1], [m, 930, 1, -1], [REEL_W - m, 930, -1, -1]] as const) {
    ctx.beginPath()
    ctx.moveTo(cx, cy + sy * L)
    ctx.lineTo(cx, cy)
    ctx.lineTo(cx + sx * L, cy)
    ctx.stroke()
  }
  ctx.globalAlpha *= Math.floor(t * 2) % 2 === 0 ? 1 : 0.25
  ctx.fillStyle = RED
  ctx.beginPath()
  ctx.arc(m + 40, SAFE.top + 50, 12, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  ctx.save()
  ctx.globalAlpha *= k
  const stamp = [f.dateLabel, f.kf.steps[0]?.time].filter(Boolean).join(' ')
  if (stamp) textAt(ctx, stamp, REEL_W - m - 20, SAFE.top + 50, `28px ${FONT_MD}`, '#fff', 'middle', 'right')
  ctx.restore()
  const hk = span(t, 0.5, 0.9) * ok
  ctx.save()
  ctx.globalAlpha *= hk
  chip(ctx, kick(f), TX, 960, lk.accent, darkOn(lk.accent), 28)
  ctx.restore()
  head(ctx, f, 1036, hk, [52, 48, 44], 2)
}

const STAMP_COLOR: Record<string, string> = { YANLIŞ: '#DC2626', DOĞRU: '#16A34A', YANILTICI: '#F59E0B' }

function drawMuhur(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  scrimFull(ctx, f, lk.bg)
  topKicker(ctx, f, lk, kick(f))
  const stamp = stampOf(f)
  const k = span(t, 0.7, 0.95)
  if (k > 0 && stamp) {
    ctx.save()
    ctx.globalAlpha *= Math.min(1, k * 1.4) * ok
    ctx.translate(REEL_W / 2, 770)
    ctx.rotate(-0.16)
    const s = 1 + (1 - ease(k)) * 0.8
    ctx.scale(s, s)
    ctx.font = `130px ${FONT_BLACK}`
    const w = ctx.measureText(stamp).width + 80
    const color = STAMP_COLOR[stamp] ?? (f.def.cat === 'asayis' ? '#DC2626' : KALIP_LOOK[f.def.cat].accent)
    ctx.strokeStyle = color
    ctx.lineWidth = 12
    roundRectPath(ctx, -w / 2, -95, w, 190, 18)
    ctx.stroke()
    ctx.lineWidth = 4
    roundRectPath(ctx, -w / 2 + 16, -79, w - 32, 158, 12)
    ctx.stroke()
    textAt(ctx, stamp, 0, 6, `130px ${FONT_BLACK}`, color, 'middle', 'center')
    ctx.restore()
  }
  head(ctx, f, 900, span(t, 0.4, 0.8) * ok)
}

function drawKayan(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  scrimFull(ctx, f, lk.bg)
  topKicker(ctx, f, lk, kick(f))
  const yb = head(ctx, f, 860, span(t, 0.4, 0.8) * ok)
  // kayan bant: haberin maddeleri
  const y = Math.min(yb + 50, CONTENT_END - 90)
  const k = span(t, 0.8, 1.1) * ok
  if (k <= 0) return
  ctx.save()
  ctx.globalAlpha *= k
  ctx.fillStyle = 'rgba(0,0,0,0.65)'
  ctx.fillRect(0, y, REEL_W, 86)
  ctx.fillStyle = lk.accent
  ctx.fillRect(0, y, 200, 86)
  textAt(ctx, up(kick(f, 'Haber')), 100, y + 44, `30px ${FONT_BLACK}`, darkOn(lk.accent), 'middle', 'center')
  ctx.beginPath()
  ctx.rect(200, y, REEL_W - 200, 86)
  ctx.clip()
  const text = f.kf.items.join('   •   ')
  ctx.font = `34px ${FONT_XB}`
  const tw = ctx.measureText(text).width + 120
  const off = ((t - 0.8) * 160) % tw
  for (let x = 230 - off; x < REEL_W; x += tw) textAt(ctx, text, x, y + 44, `34px ${FONT_XB}`, '#fff', 'middle')
  ctx.restore()
}

function drawPolaroid(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  if (!f.photos?.length) {
    polSnap ??= createCanvas(REEL_W, REEL_H)
    polSnap.getContext('2d').drawImage(ctx.canvas as unknown as Canvas, 0, 0)
  }
  ctx.save()
  ctx.globalAlpha *= span(t, 0, 0.3)
  ctx.fillStyle = '#E9E4DA'
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  ctx.restore()
  const k = span(t, 0.2, 0.8) * ok
  const w = 760
  const ih = 540
  const h = ih + 140
  ctx.save()
  ctx.globalAlpha *= Math.min(1, k * 2)
  ctx.translate(REEL_W / 2, 330 + h / 2 - (1 - ease(k)) * 260)
  ctx.rotate(-0.035)
  ctx.shadowColor = 'rgba(0,0,0,0.25)'
  ctx.shadowBlur = 40
  ctx.shadowOffsetY = 14
  ctx.fillStyle = '#fff'
  ctx.fillRect(-w / 2, -h / 2, w, h)
  ctx.shadowColor = 'transparent'
  const src = f.photos?.[0] ?? polSnap
  if (src) {
    const s = Math.max((w - 44) / src.width, ih / src.height)
    const sw = (w - 44) / s
    const sh = ih / s
    ctx.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, -w / 2 + 22, -h / 2 + 22, w - 44, ih)
  }
  const cap = f.kf.place?.name ?? null
  if (cap) textAt(ctx, cap, 0, h / 2 - 62, `46px ${FONT_CASLON}`, '#333', 'middle', 'center')
  ctx.restore()
  head(ctx, f, 330 + h + 30, span(t, 1, 1.4) * ok, [44, 40, 36], 2, '#111', FONT_CASLON_B)
  void lk
}
let polSnap: Canvas | null = null

function drawUyari(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  scrimFull(ctx, f, lk.bg, 0.25)
  const lv = f.kf.level
  const color = lv === 'kirmizi' ? '#DC2626' : lv === 'turuncu' ? '#F28C28' : f.def.cat === 'ekonomi' ? '#F2A900' : '#FFC233'
  const lvWord = /uyarı|alarm/u.test(newsText(f)) ? 'UYARI' : up(f.category)
  const levelText = lv ? `${lv === 'kirmizi' ? 'KIRMIZI' : lv === 'turuncu' ? 'TURUNCU' : 'SARI'} ${lvWord}` : lvWord
  const k = span(t, 0.3, 0.7) * ok
  const y = 700
  ctx.save()
  ctx.globalAlpha *= k
  ctx.fillStyle = 'rgba(10,10,10,0.82)'
  roundRectPath(ctx, TX - 20, y, FULLW + 40, 520, 22)
  ctx.fill()
  ctx.fillStyle = color
  roundRectPath(ctx, TX - 20, y, FULLW + 40, 96, 22)
  ctx.fill()
  ctx.fillRect(TX - 20, y + 60, FULLW + 40, 36)
  // üçgen
  ctx.fillStyle = '#111'
  ctx.beginPath()
  ctx.moveTo(TX + 30, y + 22)
  ctx.lineTo(TX + 62, y + 76)
  ctx.lineTo(TX - 2, y + 76)
  ctx.closePath()
  ctx.fill()
  textAt(ctx, '!', TX + 30, y + 52, `40px ${FONT_BLACK}`, color, 'middle', 'center')
  const { size } = fitOne(ctx, up(levelText), (s) => `${s}px ${FONT_BLACK}`, [40, 36, 32, 28], FULLW - 100)
  textAt(ctx, up(levelText), TX + 84, y + 50, `${size}px ${FONT_BLACK}`, '#111', 'middle')
  ctx.restore()
  const yb = head(ctx, f, y + 130, span(t, 0.6, 1) * ok, [56, 50, 46], 3)
  const chips = f.kf.provinces.length ? f.kf.provinces.map((p) => p.name) : f.kf.nums.filter((n) => n.dir).map((n) => `${n.label} ${n.dir === 'up' ? '▲' : '▼'} ${n.value}`)
  let x = TX
  let cy = yb + 30
  ctx.save()
  ctx.globalAlpha *= span(t, 1, 1.4) * ok
  for (const c of chips.slice(0, 6)) {
    ctx.font = `30px ${FONT_XB}`
    const w = ctx.measureText(c).width + 40
    if (x + w > TX + FULLW) {
      x = TX
      cy += 64
    }
    if (cy > y + 520 - 70) break
    ctx.strokeStyle = color
    ctx.lineWidth = 3
    roundRectPath(ctx, x, cy, w, 52, 26)
    ctx.stroke()
    textAt(ctx, c, x + 20, cy + 27, `30px ${FONT_XB}`, '#fff', 'middle')
    x += w + 14
  }
  ctx.restore()
}

let mapCache: { key: string; map: KonumMap } | null = null
function drawHarita(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  scrimFull(ctx, f, lk.bg, 0.2)
  topKicker(ctx, f, lk, kick(f))
  const main = f.kf.place ?? f.kf.provinces[0] ?? null
  const key = `${main?.slug ?? '-'}`
  if (!mapCache || mapCache.key !== key) mapCache = { key, map: buildKonumMap(main, FULLW + 40, 11) }
  const m = mapCache.map
  const mx = TX - 20
  const my = 560
  const k = span(t, 0.25, 0.7) * ok
  ctx.save()
  ctx.globalAlpha *= k
  ctx.fillStyle = 'rgba(5,10,20,0.72)'
  roundRectPath(ctx, mx - 20, my - 30, m.canvas.width + 40, m.canvas.height + 60, 20)
  ctx.fill()
  ctx.drawImage(m.canvas, mx, my)
  // diğer iller: küçük iğneler; ana il: dalga halkalı büyük iğne
  const pins = f.kf.provinces.filter((p) => p.slug !== main?.slug).slice(0, 6)
  pins.forEach((p, i) => {
    const pk = span(t, 0.9 + i * 0.15, 1.2 + i * 0.15)
    if (pk <= 0) return
    ctx.globalAlpha = k * pk
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.arc(mx + p.cx * m.scale, my + p.cy * m.scale, 9, 0, Math.PI * 2)
    ctx.fill()
  })
  if (main) {
    const px = mx + main.cx * m.scale
    const py = my + main.cy * m.scale
    ctx.globalAlpha = k
    for (let r = 0; r < 3; r++) {
      const ph = ((t * 0.8 + r / 3) % 1)
      ctx.strokeStyle = hexA(lk.accent, 1 - ph)
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.arc(px, py, 14 + ph * 70, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.fillStyle = lk.accent
    ctx.beginPath()
    ctx.arc(px, py, 15, 0, Math.PI * 2)
    ctx.fill()
    const lab = up(main.name)
    ctx.font = `32px ${FONT_XB}`
    const lw = ctx.measureText(lab).width + 30
    const lx = Math.min(Math.max(px - lw / 2, TX), TX + FULLW - lw)
    ctx.fillStyle = lk.accent
    roundRectPath(ctx, lx, py - 82, lw, 50, 8)
    ctx.fill()
    textAt(ctx, lab, lx + 15, py - 56, `32px ${FONT_XB}`, darkOn(lk.accent), 'middle')
  }
  ctx.restore()
  head(ctx, f, my + m.canvas.height + 70, span(t, 0.6, 1) * ok)
}

// ── PANEL DÜZENLERİ (görüntü üstte, bilgi altta) ────────────────────────────
function panelStart(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  panelBelow(ctx, f, lk.bg, PANEL_TOP)
  topKicker(ctx, f, lk, kick(f))
}

function drawRakam(ctx: SKRSContext2D, f: KalipFrame, lk: Look, gauge = false) {
  const { t } = f
  const ok = outK(f)
  panelStart(ctx, f, lk)
  const n = bigNumFor(f.def, f.kf)!
  const k = span(t, 0.5, 1) * ok
  let y = PANEL_TOP - 40
  ctx.save()
  ctx.globalAlpha *= k
  if (gauge) {
    const v = Number(n.value.replace(/[^\d,]/g, '').replace(',', '.'))
    const max = /km/u.test(n.value) ? 150 : 100
    const cx = REEL_W / 2
    const cy = y + 200
    const r = 180
    ctx.lineWidth = 34
    ctx.lineCap = 'round'
    ctx.strokeStyle = 'rgba(255,255,255,0.15)'
    ctx.beginPath()
    ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 2.25)
    ctx.stroke()
    ctx.strokeStyle = lk.accent
    ctx.beginPath()
    ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * Math.min(1, v / max) * ease(k)))
    ctx.stroke()
    textAt(ctx, n.value.replace(/\s.*$/u, ''), cx, cy - 10, `120px ${FONT_BLACK}`, '#fff', 'middle', 'center')
    const glab = fitOne(ctx, n.value.includes(' ') ? n.value.replace(/^\S+\s/u, '') : capFirst(tidyLabel(n.label)), (s2) => `${s2}px ${FONT_XB}`, [34, 30, 26], 2 * r - 90)
    if (glab.text) textAt(ctx, glab.text, cx, cy + 74, `${glab.size}px ${FONT_XB}`, lk.accent, 'middle', 'center')
    y = cy + r + 30
  } else {
    const { size } = fitOne(ctx, n.value, (s) => `${s}px ${FONT_BLACK}`, [220, 190, 160, 130, 110, 92, 78], FULLW)
    const dy = (1 - ease(k)) * 40
    textAt(ctx, n.value, TX, y + dy, `${size}px ${FONT_BLACK}`, lk.accent)
    y += size + 6
    const unit = [n.kind === 'mag' ? 'büyüklüğünde' : n.label, n.dir ? (n.dir === 'up' ? '▲' : '▼') : ''].filter(Boolean).join(' ')
    if (unit) {
      textAt(ctx, unit, TX, y, `40px ${FONT_XB}`, n.dir === 'up' ? '#4ADE80' : n.dir === 'down' ? '#F87171' : '#fff')
      y += 64
    }
  }
  ctx.restore()
  // ikincil satırlar: diğer rakamlar
  const extra = f.kf.nums.filter((x) => x !== n && x.kind !== 'temp' && x.kind !== 'mag' && cleanLabel(x.label)).slice(0, 2)
  y = head(ctx, f, y + 20, span(t, 0.9, 1.3) * ok, [50, 46, 42], 2)
  ctx.save()
  ctx.globalAlpha *= span(t, 1.2, 1.6) * ok
  extra.forEach((x, i) => {
    const yy = y + 24 + i * 58
    if (yy > CONTENT_END - 50) return
    ctx.fillStyle = 'rgba(255,255,255,0.12)'
    ctx.fillRect(TX, yy + 50, FULLW, 2)
    textAt(ctx, capFirst(x.label), TX, yy, `34px ${FONT_MD}`, KALIP_LOOK[f.def.cat].sub)
    textAt(ctx, x.value, TX + FULLW, yy, `34px ${FONT_XB}`, '#fff', 'top', 'right')
  })
  ctx.restore()
}

function drawGrafik(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  panelStart(ctx, f, lk)
  const n = bigNumFor(f.def, f.kf)!
  const ch = f.kf.nums.find((x) => x.kind === 'pct' && x !== n)
  const k = span(t, 0.5, 1) * ok
  const y = PANEL_TOP - 30
  ctx.save()
  ctx.globalAlpha *= k
  textAt(ctx, up(kick(f, '')), TX, y, `30px ${FONT_XB}`, KALIP_LOOK[f.def.cat].sub)
  const { size } = fitOne(ctx, n.value, (s) => `${s}px ${FONT_BLACK}`, [170, 150, 130, 110, 92, 78, 66], FULLW - 280)
  textAt(ctx, n.value, TX, y + 50, `${size}px ${FONT_BLACK}`, '#fff')
  const dir = (ch ?? n).dir
  if (ch || n.dir) {
    const txt = `${dir === 'down' ? '▼' : '▲'} ${ch ? ch.value : ''}`.trim()
    ctx.font = `48px ${FONT_BLACK}`
    const w = ctx.measureText(txt).width + 50
    ctx.fillStyle = dir === 'down' ? '#7F1D1D' : '#14532D'
    roundRectPath(ctx, TX + FULLW - w, y + 70, w, 84, 16)
    ctx.fill()
    textAt(ctx, txt, TX + FULLW - w / 2, y + 114, `48px ${FONT_BLACK}`, dir === 'down' ? '#FCA5A5' : '#4ADE80', 'middle', 'center')
  }
  ctx.restore()
  head(ctx, f, y + 50 + size + 40, span(t, 0.9, 1.3) * ok, [52, 48, 44], 3)
}

function drawGol(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  panelStart(ctx, f, lk)
  const k = span(t, 0.4, 0.8) * ok
  ctx.save()
  ctx.globalAlpha *= k
  const s = 1 + (1 - ease(k)) * 0.5
  ctx.translate(REEL_W / 2, PANEL_TOP + 60)
  ctx.scale(s, s)
  textAt(ctx, /\bgol/u.test(newsText(f)) ? 'GOL!' : up(f.category), 0, 0, `190px ${FONT_ANTON}`, lk.accent, 'middle', 'center')
  ctx.restore()
  ctx.save()
  ctx.globalAlpha *= span(t, 0.8, 1.1) * ok
  const parts = [f.kf.minute, f.kf.score ? `${f.kf.score.a}-${f.kf.score.b}` : null].filter(Boolean).join('  ·  ')
  textAt(ctx, parts, REEL_W / 2, PANEL_TOP + 190, `64px ${FONT_BLACK}`, '#fff', 'middle', 'center')
  ctx.restore()
  head(ctx, f, PANEL_TOP + 270, span(t, 1, 1.4) * ok)
}

function drawImza(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  panelStart(ctx, f, lk)
  const k = span(t, 0.4, 0.8) * ok
  ctx.save()
  ctx.globalAlpha *= k
  chip(ctx, stampOf(f) === 'RESMİ' ? 'RESMİ' : up(kick(f)), TX, PANEL_TOP - 40, lk.accent, darkOn(lk.accent), 34)
  ctx.restore()
  let y = head(ctx, f, PANEL_TOP + 50, k, [58, 52, 46], 3)
  const r = kvRows('imza', f.def, f.kf)
  ctx.save()
  ctx.globalAlpha *= span(t, 0.9, 1.3) * ok
  r.forEach(([a, b], i) => {
    const x = TX + i * (FULLW / 2)
    ctx.fillStyle = 'rgba(255,255,255,0.08)'
    roundRectPath(ctx, x, y + 30, FULLW / 2 - 16, 150, 16)
    ctx.fill()
    textAt(ctx, up(a), x + 28, y + 56, `28px ${FONT_XB}`, KALIP_LOOK[f.def.cat].sub)
    const { size } = fitOne(ctx, b, (s) => `${s}px ${FONT_BLACK}`, [60, 52, 44, 38], FULLW / 2 - 70)
    textAt(ctx, b, x + 28, y + 100, `${size}px ${FONT_BLACK}`, lk.accent)
  })
  ctx.restore()
  y += 200
  // imza çizgisi
  const sk = span(t, 1.3, 2.2) * ok
  if (sk > 0 && y < CONTENT_END - 60) {
    ctx.save()
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 5
    ctx.beginPath()
    const w = 420 * sk
    for (let x = 0; x <= w; x += 6) {
      const yy = y + 30 + Math.sin(x / 26) * 16 * Math.cos(x / 90)
      if (x === 0) ctx.moveTo(TX + x, yy)
      else ctx.lineTo(TX + x, yy)
    }
    ctx.stroke()
    ctx.restore()
  }
}

/** Satır listeleri: madde, numaralı sıra, saatli akış, etiket : değer, tablo. */
function drawRows(ctx: SKRSContext2D, f: KalipFrame, lk: Look, kind: 'liste' | 'sira' | 'akis' | 'kv' | 'tablo' | 'fikstur') {
  const { t } = f
  const ok = outK(f)
  panelStart(ctx, f, lk)
  let y = head(ctx, f, PANEL_TOP - 50, span(t, 0.4, 0.8) * ok, [54, 50, 46], 2)
  y += 34
  type R = { a: string; b?: string; c?: string }
  let list: R[] = []
  if (kind === 'liste') list = f.kf.items.slice(0, 4).map((s) => ({ a: s }))
  else if (kind === 'sira') list = f.kf.ranked.slice(0, 5).map((r) => ({ a: r.name, b: r.value }))
  else if (kind === 'akis') list = f.kf.steps.slice(0, 4).map((s) => ({ a: s.text, c: s.time ?? '' }))
  else if (kind === 'kv') list = kvRows(f.layout, f.def, f.kf).map(([a, b]) => ({ a, b }))
  else if (kind === 'tablo') list = tableRows(f.def, f.kf).slice(0, 5).map(([a, b]) => ({ a, b }))
  else list = f.kf.fixtures.slice(0, 5).map((x) => ({ c: x.time, a: `${x.a} – ${x.b}` }))
  const avail = CONTENT_END - y
  const rh = Math.min(118, Math.floor(avail / Math.max(1, list.length)))
  list.forEach((r, i) => {
    const k = span(t, 0.8 + i * 0.25, 1.1 + i * 0.25) * ok
    if (k <= 0) return
    const yy = y + i * rh
    ctx.save()
    ctx.globalAlpha *= k
    const dx = (1 - ease(k)) * 40
    let x = TX + dx
    if (kind === 'liste' || kind === 'sira' || kind === 'tablo') {
      ctx.fillStyle = lk.accent
      roundRectPath(ctx, x, yy + 6, 58, 58, 10)
      ctx.fill()
      textAt(ctx, String(i + 1), x + 29, yy + 36, `36px ${FONT_BLACK}`, darkOn(lk.accent), 'middle', 'center')
      x += 80
    } else if (kind === 'akis' || kind === 'fikstur') {
      textAt(ctx, r.c ?? '', x, yy + 36, `40px ${FONT_BLACK}`, lk.accent, 'middle')
      ctx.fillStyle = hexA(lk.accent, 0.5)
      ctx.fillRect(x + 150, yy + 8, 4, rh - 16)
      x += 178
    }
    const right = r.b ?? null
    ctx.font = `40px ${FONT_XB}`
    const rw = right ? ctx.measureText(right).width + 24 : 0
    const width = TX + FULLW - x - rw
    if (kind === 'kv') {
      textAt(ctx, up(r.a), x, yy + 10, `26px ${FONT_XB}`, KALIP_LOOK[f.def.cat].sub)
      const { size, text } = fitOne(ctx, r.b ?? '', (s) => `${s}px ${FONT_XB}`, [42, 38, 34, 30], FULLW)
      textAt(ctx, text, x, yy + 44, `${size}px ${FONT_XB}`, '#fff')
    } else {
      const { size, lines } = fitLines(ctx, r.a, (s) => `${s}px ${FONT_XB}`, [40, 36, 32], width, 2)
      const lh = size * 1.2
      lines.forEach((l, li) => textAt(ctx, l, x, yy + 36 - ((lines.length - 1) * lh) / 2 + li * lh, `${size}px ${FONT_XB}`, '#fff', 'middle'))
      if (right) textAt(ctx, right, TX + FULLW, yy + 36, `40px ${FONT_BLACK}`, lk.accent, 'middle', 'right')
    }
    ctx.fillStyle = 'rgba(255,255,255,0.1)'
    ctx.fillRect(TX, yy + rh - 6, FULLW, 2)
    ctx.restore()
  })
}

function drawPano(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  panelStart(ctx, f, lk)
  const y = head(ctx, f, PANEL_TOP - 50, span(t, 0.4, 0.8) * ok, [52, 48, 44], 2) + 34
  const nums = f.kf.nums.filter((n) => n.kind !== 'temp').slice(0, 4)
  const cols = 2
  const gw = (FULLW - 24) / cols
  const gh = Math.min(200, (CONTENT_END - y - 24) / Math.ceil(nums.length / cols))
  nums.forEach((n, i) => {
    const k = span(t, 0.8 + i * 0.2, 1.1 + i * 0.2) * ok
    if (k <= 0) return
    const x = TX + (i % cols) * (gw + 24)
    const yy = y + Math.floor(i / cols) * (gh + 24)
    ctx.save()
    ctx.globalAlpha *= k
    const col = n.dir === 'up' ? '#22C55E' : n.dir === 'down' ? '#EF4444' : lk.accent
    ctx.fillStyle = 'rgba(255,255,255,0.08)'
    roundRectPath(ctx, x, yy, gw, gh, 18)
    ctx.fill()
    ctx.fillStyle = col
    ctx.fillRect(x, yy + 20, 8, gh - 40)
    const v = `${n.dir === 'up' ? '▲ ' : n.dir === 'down' ? '▼ ' : ''}${n.value}`
    const { size } = fitOne(ctx, v, (s) => `${s}px ${FONT_BLACK}`, [84, 72, 60, 50, 42], gw - 60)
    textAt(ctx, v, x + 32, yy + 26, `${size}px ${FONT_BLACK}`, n.dir ? col : '#fff')
    const { size: ls, lines } = fitLines(ctx, n.kind === 'mag' ? 'büyüklüğünde' : cleanLabel(n.label) ? n.label : '', (s) => `${s}px ${FONT_MD}`, [32, 28], gw - 60, 2)
    lines.forEach((l, li) => textAt(ctx, l, x + 32, yy + 36 + size + li * ls * 1.2, `${ls}px ${FONT_MD}`, KALIP_LOOK[f.def.cat].sub))
    ctx.restore()
  })
}

function drawCubuk(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  panelStart(ctx, f, lk)
  const y = head(ctx, f, PANEL_TOP - 50, span(t, 0.4, 0.8) * ok, [52, 48, 44], 2) + 40
  const vals = barValues(f.kf)
  const num = (v: string) => Number(v.replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.')) || 0
  const max = Math.max(...vals.map((v) => num(v.value)), 1)
  const rh = Math.min(100, (CONTENT_END - y) / vals.length)
  vals.forEach((v, i) => {
    const k = span(t, 0.8 + i * 0.18, 1.4 + i * 0.18) * ok
    if (k <= 0) return
    const yy = y + i * rh
    ctx.save()
    ctx.globalAlpha *= Math.min(1, k * 2)
    const lab = fitOne(ctx, capFirst(tidyLabel(v.label)), (s) => `${s}px ${FONT_MD}`, [30, 26], FULLW - 160)
    textAt(ctx, lab.text, TX, yy, `${lab.size}px ${FONT_MD}`, KALIP_LOOK[f.def.cat].sub)
    ctx.fillStyle = 'rgba(255,255,255,0.1)'
    roundRectPath(ctx, TX, yy + 40, FULLW - 160, 34, 17)
    ctx.fill()
    ctx.fillStyle = lk.accent
    roundRectPath(ctx, TX, yy + 40, Math.max(34, (FULLW - 160) * (num(v.value) / max) * ease(k)), 34, 17)
    ctx.fill()
    textAt(ctx, v.value, TX + FULLW, yy + 57, `38px ${FONT_BLACK}`, '#fff', 'middle', 'right')
    ctx.restore()
  })
}

function drawSkor(ctx: SKRSContext2D, f: KalipFrame, lk: Look, versus = false) {
  const { t } = f
  const ok = outK(f)
  panelStart(ctx, f, lk)
  const s = f.kf.score
  const [a, b] = s?.home && s.away ? [s.home, s.away] : f.kf.teams ?? ['', '']
  const k = span(t, 0.4, 0.8) * ok
  const y = PANEL_TOP - 60
  ctx.save()
  ctx.globalAlpha *= k
  ctx.fillStyle = 'rgba(0,0,0,0.55)'
  roundRectPath(ctx, TX - 20, y, FULLW + 40, 300, 24)
  ctx.fill()
  const colW = (FULLW - 330) / 2
  const nameAt = (n: string, x: number, win: boolean) => {
    const { size, lines } = fitLines(ctx, up(n), (sz) => `${sz}px ${FONT_XB}`, [40, 34, 30, 26], colW, 2)
    lines.forEach((l, i) => textAt(ctx, l, x, y + 150 - ((lines.length - 1) * size * 0.6) + i * size * 1.2, `${size}px ${FONT_XB}`, win ? lk.accent : '#fff', 'middle', 'center'))
  }
  const winA = !!s && s.a > s.b
  const winB = !!s && s.b > s.a
  if (a) nameAt(a, TX + colW / 2, winA)
  if (b) nameAt(b, TX + FULLW - colW / 2, winB)
  const mid = versus || !s ? 'VS' : `${s.a} - ${s.b}`
  const { size } = fitOne(ctx, mid, (sz) => `${sz}px ${FONT_BLACK}`, [130, 110, 96, 84, 72, 62], 300)
  textAt(ctx, mid, REEL_W / 2, y + 150, `${size}px ${FONT_BLACK}`, '#fff', 'middle', 'center')
  if (!versus && s && /maç|karşılaşma/u.test(newsText(f))) textAt(ctx, 'MAÇ SONU', REEL_W / 2, y + 250, `26px ${FONT_XB}`, KALIP_LOOK[f.def.cat].sub, 'middle', 'center')
  ctx.restore()
  head(ctx, f, y + 340, span(t, 0.9, 1.3) * ok, [52, 48, 44], 3)
}

function drawAlinti(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  panelStart(ctx, f, lk)
  const q = f.kf.quote!
  const k = span(t, 0.4, 0.9) * ok
  ctx.save()
  ctx.globalAlpha *= k
  textAt(ctx, '“', TX - 10, PANEL_TOP - 110, `220px ${FONT_CASLON_B}`, lk.accent)
  const { size, lines } = fitLines(ctx, q.text, (s) => `${s}px ${FONT_CASLON}`, [60, 54, 48, 44, 40], FULLW, 6)
  const lh = Math.round(size * 1.25)
  lines.forEach((l, i) => textAt(ctx, l, TX, PANEL_TOP + 50 + i * lh, `${size}px ${FONT_CASLON}`, '#fff'))
  let y = PANEL_TOP + 50 + lines.length * lh + 30
  if (q.who) {
    ctx.fillStyle = lk.accent
    ctx.fillRect(TX, y + 6, 50, 4)
    textAt(ctx, q.who, TX + 70, y - 8, `36px ${FONT_XB}`, '#fff')
    y += 60
  }
  ctx.restore()
  if (y < CONTENT_END - 100) head(ctx, f, y + 30, span(t, 1.2, 1.6) * ok, [38, 34], 2, KALIP_LOOK[f.def.cat].sub)
}

function wxIcon(ctx: SKRSContext2D, key: string, x: number, y: number, s: number, t: number) {
  ctx.save()
  ctx.translate(x, y)
  const sun = () => {
    ctx.fillStyle = '#FFC233'
    ctx.beginPath()
    ctx.arc(0, 0, s * 0.32, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#FFC233'
    ctx.lineWidth = s * 0.06
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + t * 0.4
      ctx.beginPath()
      ctx.moveTo(Math.cos(a) * s * 0.42, Math.sin(a) * s * 0.42)
      ctx.lineTo(Math.cos(a) * s * 0.55, Math.sin(a) * s * 0.55)
      ctx.stroke()
    }
  }
  const cloud = (dx = 0, dy = 0, c = '#E5E7EB') => {
    ctx.fillStyle = c
    ctx.beginPath()
    ctx.arc(dx - s * 0.2, dy, s * 0.22, 0, Math.PI * 2)
    ctx.arc(dx + s * 0.05, dy - s * 0.12, s * 0.28, 0, Math.PI * 2)
    ctx.arc(dx + s * 0.3, dy, s * 0.2, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillRect(dx - s * 0.2, dy, s * 0.5, s * 0.2)
  }
  if (key === 'gunes') sun()
  else if (key === 'bulut') {
    ctx.translate(-s * 0.15, -s * 0.1)
    sun()
    ctx.translate(s * 0.15, s * 0.1)
    cloud(s * 0.05, s * 0.1)
  } else {
    cloud(0, -s * 0.1, key === 'firtina' ? '#9CA3AF' : '#E5E7EB')
    ctx.strokeStyle = key === 'kar' ? '#fff' : '#60A5FA'
    ctx.fillStyle = '#fff'
    ctx.lineWidth = s * 0.05
    for (let i = 0; i < 3; i++) {
      const ph = (t * 1.2 + i / 3) % 1
      const xx = -s * 0.2 + i * s * 0.2
      const yy = s * 0.18 + ph * s * 0.3
      if (key === 'kar') {
        ctx.beginPath()
        ctx.arc(xx, yy, s * 0.04, 0, Math.PI * 2)
        ctx.fill()
      } else if (key !== 'sis') {
        ctx.beginPath()
        ctx.moveTo(xx, yy)
        ctx.lineTo(xx - s * 0.04, yy + s * 0.1)
        ctx.stroke()
      }
    }
    if (key === 'firtina') {
      ctx.fillStyle = '#FFC233'
      ctx.beginPath()
      ctx.moveTo(s * 0.05, s * 0.05)
      ctx.lineTo(-s * 0.08, s * 0.3)
      ctx.lineTo(s * 0.02, s * 0.3)
      ctx.lineTo(-s * 0.05, s * 0.5)
      ctx.lineTo(s * 0.15, s * 0.22)
      ctx.lineTo(s * 0.05, s * 0.22)
      ctx.closePath()
      ctx.fill()
    }
  }
  ctx.restore()
}

function drawHava(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  panelStart(ctx, f, lk)
  const kf = f.kf
  const k = span(t, 0.4, 0.9) * ok
  const y = PANEL_TOP - 60
  ctx.save()
  ctx.globalAlpha *= k
  const city = kf.place?.name ?? null
  if (city) textAt(ctx, up(city), TX, y, `40px ${FONT_XB}`, '#fff')
  textAt(ctx, kf.temp!, TX, y + 50, `230px ${FONT_BLACK}`, '#fff')
  if (kf.cond) {
    wxIcon(ctx, kf.cond.key, TX + FULLW - 150, y + 170, 260, t)
    textAt(ctx, kf.cond.label, TX + FULLW - 150, y + 330, `36px ${FONT_XB}`, lk.accent, 'top', 'center')
  }
  ctx.restore()
  let yy = y + 330
  // günler varsa tahmin satırı, yoksa nem / rüzgâr çipleri
  if (kf.days.length >= 3) {
    const w = FULLW / kf.days.length
    kf.days.forEach((d, i) => {
      const dk = span(t, 0.9 + i * 0.12, 1.2 + i * 0.12) * ok
      ctx.save()
      ctx.globalAlpha *= dk
      ctx.fillStyle = 'rgba(255,255,255,0.08)'
      roundRectPath(ctx, TX + i * w + 6, yy + 70, w - 12, 150, 16)
      ctx.fill()
      textAt(ctx, d.day.slice(0, 3), TX + i * w + w / 2, yy + 90, `28px ${FONT_XB}`, KALIP_LOOK[f.def.cat].sub, 'top', 'center')
      textAt(ctx, d.temp, TX + i * w + w / 2, yy + 140, `52px ${FONT_BLACK}`, '#fff', 'top', 'center')
      ctx.restore()
    })
    yy += 250
  } else if (kf.wx.length) {
    const w = FULLW / 3
    kf.wx.forEach(([a, b], i) => {
      const dk = span(t, 0.9 + i * 0.12, 1.2 + i * 0.12) * ok
      ctx.save()
      ctx.globalAlpha *= dk
      textAt(ctx, up(a), TX + i * w, yy + 70, `26px ${FONT_XB}`, KALIP_LOOK[f.def.cat].sub)
      textAt(ctx, b, TX + i * w, yy + 106, `48px ${FONT_BLACK}`, '#fff')
      ctx.restore()
    })
    yy += 190
  } else yy += 60
  head(ctx, f, yy, span(t, 1.1, 1.5) * ok, [46, 42, 38], 2)
}

function drawTakvim(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  panelStart(ctx, f, lk)
  const d = f.kf.date!
  const k = span(t, 0.4, 0.8) * ok
  const y = PANEL_TOP - 90
  ctx.save()
  ctx.globalAlpha *= k
  ctx.fillStyle = '#fff'
  roundRectPath(ctx, TX, y, 260, 300, 20)
  ctx.fill()
  ctx.fillStyle = lk.accent === '#FFE0B2' ? KALIP_LOOK[f.def.cat].panel : lk.accent
  roundRectPath(ctx, TX, y, 260, 74, 20)
  ctx.fill()
  ctx.fillRect(TX, y + 50, 260, 24)
  textAt(ctx, up(d.mon), TX + 130, y + 38, `34px ${FONT_BLACK}`, '#fff', 'middle', 'center')
  textAt(ctx, d.day, TX + 130, y + 180, `150px ${FONT_BLACK}`, '#111', 'middle', 'center')
  if (d.dow) textAt(ctx, d.dow, TX + 130, y + 262, `28px ${FONT_XB}`, '#555', 'middle', 'center')
  ctx.restore()
  const info = kvRows('takvim', f.def, f.kf)
  ctx.save()
  ctx.globalAlpha *= span(t, 0.8, 1.2) * ok
  info.forEach(([a, b], i) => {
    textAt(ctx, up(a), TX + 300, y + 30 + i * 110, `26px ${FONT_XB}`, KALIP_LOOK[f.def.cat].sub)
    const { size, lines } = fitLines(ctx, b, (s) => `${s}px ${FONT_XB}`, [40, 34, 30], FULLW - 300, 2)
    lines.forEach((l, li) => textAt(ctx, l, TX + 300, y + 64 + i * 110 + li * size * 1.15, `${size}px ${FONT_XB}`, '#fff'))
  })
  ctx.restore()
  head(ctx, f, y + 340, span(t, 1, 1.4) * ok)
}

function drawRota(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  panelStart(ctx, f, lk)
  const r = f.kf.route!
  const y = PANEL_TOP + 20
  const k = span(t, 0.5, 1.6) * ok
  ctx.save()
  ctx.globalAlpha *= Math.min(1, span(t, 0.4, 0.7) * ok)
  const x0 = TX + 30
  const x1 = TX + FULLW - 30
  ctx.strokeStyle = 'rgba(255,255,255,0.2)'
  ctx.lineWidth = 14
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x0, y + 60)
  ctx.lineTo(x1, y + 60)
  ctx.stroke()
  ctx.strokeStyle = lk.accent
  ctx.beginPath()
  ctx.moveTo(x0, y + 60)
  ctx.lineTo(x0 + (x1 - x0) * ease(k), y + 60)
  ctx.stroke()
  for (const [x, n, al] of [[x0, r.a, 'left'], [x1, r.b, 'right']] as const) {
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.arc(x, y + 60, 24, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = lk.accent
    ctx.beginPath()
    ctx.arc(x, y + 60, 12, 0, Math.PI * 2)
    ctx.fill()
    textAt(ctx, up(n), al === 'left' ? x - 24 : x + 24, y + 110, `40px ${FONT_BLACK}`, '#fff', 'top', al)
  }
  if (r.info) textAt(ctx, r.info, REEL_W / 2, y - 10, `36px ${FONT_XB}`, lk.accent, 'top', 'center')
  ctx.restore()
  head(ctx, f, y + 200, span(t, 0.9, 1.3) * ok)
}

function drawOncesonra(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  const B = kalipBox('oncesonra')
  const ph = f.photos ?? []
  ctx.save()
  ctx.fillStyle = lk.bg
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  const split = REEL_W * (0.5 + 0.18 * Math.sin(Math.min(1, span(t, 0.8, 3)) * Math.PI))
  const cover = (img: Image, x: number, w: number) => {
    const s = Math.max(REEL_W / img.width, B.h / img.height)
    const sw = w / s
    const sh = B.h / s
    ctx.drawImage(img, (img.width - REEL_W / s) / 2 + x / s, (img.height - sh) / 2, sw, sh, x, B.top, w, B.h)
  }
  if (ph[0]) cover(ph[0], 0, split)
  if (ph[1]) cover(ph[1], split, REEL_W - split)
  ctx.fillStyle = '#fff'
  ctx.fillRect(split - 3, B.top, 6, B.h)
  ctx.restore()
  topKicker(ctx, f, lk, kick(f))
  ctx.save()
  ctx.globalAlpha *= span(t, 0.4, 0.7) * ok
  if (/önce|sonra|eski|yeni hali/u.test(newsText(f))) {
    chip(ctx, 'ÖNCE', 40, B.top + 30, 'rgba(0,0,0,0.6)', '#fff', 28)
    ctx.font = `28px ${FONT_XB}`
    chip(ctx, 'SONRA', REEL_W - 210, B.top + 30, lk.accent, darkOn(lk.accent), 28)
  }
  ctx.restore()
  head(ctx, f, B.top + B.h + 50, span(t, 0.6, 1) * ok)
}

function drawKadro(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  ctx.save()
  ctx.globalAlpha *= span(t, 0, 0.4)
  ctx.fillStyle = '#0B3D20'
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'
  ctx.lineWidth = 4
  ctx.strokeRect(TX, 380, FULLW, 760)
  ctx.beginPath()
  ctx.moveTo(TX, 760)
  ctx.lineTo(TX + FULLW, 760)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(REEL_W / 2, 760, 90, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
  topKicker(ctx, f, lk, kick(f))
  // 4-3-3: kaleci, 4 defans, 3 orta saha, 3 forvet (aşağıdan yukarı)
  const rowsY = [1040, 910, 760, 540]
  const shape = [1, 4, 3, 3]
  let idx = 0
  shape.forEach((n, r) => {
    for (let j = 0; j < n; j++) {
      const name = f.kf.names11[idx++] ?? ''
      const x = TX + ((j + 1) * FULLW) / (n + 1)
      const y = rowsY[r]!
      const k = span(t, 0.4 + idx * 0.08, 0.7 + idx * 0.08) * ok
      ctx.save()
      ctx.globalAlpha *= k
      ctx.fillStyle = lk.accent
      ctx.beginPath()
      ctx.arc(x, y, 30, 0, Math.PI * 2)
      ctx.fill()
      const { size, text } = fitOne(ctx, name.split(' ').slice(-1)[0] ?? name, (s) => `${s}px ${FONT_XB}`, [28, 24, 20], 190)
      textAt(ctx, up(text), x, y + 52, `${size}px ${FONT_XB}`, '#fff', 'middle', 'center')
      ctx.restore()
    }
  })
  head(ctx, f, 1168, span(t, 1.4, 1.8) * ok, [40, 36], 1)
}

function drawDosya(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  panelStart(ctx, f, lk)
  const k = span(t, 0.4, 0.8) * ok
  const y = PANEL_TOP - 70
  const r = kvRows('dosya', f.def, f.kf)
  const h = 150 + r.length * 74
  ctx.save()
  ctx.globalAlpha *= k
  ctx.translate(0, (1 - ease(k)) * 40)
  ctx.fillStyle = '#E8DCC4'
  roundRectPath(ctx, TX - 10, y, FULLW + 20, h, 10)
  ctx.fill()
  ctx.fillStyle = '#D6C6A6'
  roundRectPath(ctx, TX - 10, y - 30, 280, 50, 10)
  ctx.fill()
  textAt(ctx, /soruşturma/u.test(newsText(f)) ? 'SORUŞTURMA DOSYASI' : `${up(f.category)} DOSYASI`, TX + 20, y + 30, `30px ${FONT_BLACK}`, '#3B2F1E')
  ctx.fillStyle = '#B91C1C'
  ctx.fillRect(TX + 20, y + 76, FULLW - 40, 3)
  r.forEach(([a, b], i) => {
    const yy = y + 100 + i * 74
    textAt(ctx, up(a), TX + 20, yy + 6, `26px ${FONT_XB}`, '#6B5B3E')
    const { size, text } = fitOne(ctx, b, (s) => `${s}px ${FONT_XB}`, [38, 34, 30], FULLW - 260)
    textAt(ctx, text, TX + 230, yy, `${size}px ${FONT_XB}`, '#1F1A12')
  })
  ctx.restore()
  head(ctx, f, y + h + 40, span(t, 0.9, 1.3) * ok, [48, 44, 40], 2)
}


// ── İKİNCİ TUR DÜZENLERİ ────────────────────────────────────────────────────
const MON_FULL: Record<string, string> = {}
function drawSayac(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  panelStart(ctx, f, lk)
  const n = f.kf.daysTo!
  const k = span(t, 0.4, 0.9) * ok
  const y = PANEL_TOP - 80
  ctx.save()
  ctx.globalAlpha *= k
  // sayaç: ilk saniyede sıfırdan yukarı sayar
  const shown = Math.round(n * ease(Math.min(1, span(t, 0.4, 1.4))))
  const txt = String(shown)
  const { size } = fitOne(ctx, String(n), (s) => `${s}px ${FONT_BLACK}`, [260, 220, 190], FULLW - 260)
  ctx.fillStyle = 'rgba(255,255,255,0.08)'
  roundRectPath(ctx, TX - 20, y, FULLW + 40, size + 120, 24)
  ctx.fill()
  textAt(ctx, txt, TX + 20, y + 40, `${size}px ${FONT_BLACK}`, lk.accent)
  ctx.font = `${size}px ${FONT_BLACK}`
  const w = ctx.measureText(String(n)).width
  textAt(ctx, 'GÜN', TX + 50 + w, y + 40 + size * 0.42, `64px ${FONT_BLACK}`, '#fff')
  const d = f.kf.date
  if (d) textAt(ctx, `${d.day} ${d.mon}${d.dow ? ` ${d.dow}` : ''}`, TX + 54 + w, y + 40 + size * 0.42 + 74, `34px ${FONT_XB}`, KALIP_LOOK[f.def.cat].sub)
  ctx.restore()
  head(ctx, f, y + size + 160, span(t, 0.9, 1.3) * ok, [54, 50, 46], 3)
  void MON_FULL
}

function drawYorum(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  ctx.save()
  ctx.fillStyle = '#F4F1EA'
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  ctx.restore()
  const k = span(t, 0.2, 0.6) * ok
  ctx.save()
  ctx.globalAlpha *= k
  chip(ctx, kick(f), TX, SAFE.top + 60, KALIP_LOOK[f.def.cat].panel, '#fff', 30)
  ctx.fillStyle = '#1F2937'
  ctx.fillRect(TX, SAFE.top + 160, 120, 6)
  ctx.restore()
  const yb = head(ctx, f, SAFE.top + 200, span(t, 0.35, 0.9) * ok, [86, 76, 68, 60], 5, '#111827', FONT_CASLON_B)
  const dek = f.kf.items[0]
  if (dek && yb + 120 < CONTENT_END) {
    ctx.save()
    ctx.globalAlpha *= span(t, 0.9, 1.4) * ok
    const { size, lines } = fitLines(ctx, dek, (s) => `${s}px ${FONT_CASLON}`, [42, 38, 34], FULLW, 3)
    lines.forEach((l, i) => textAt(ctx, l, TX, yb + 40 + i * size * 1.3, `${size}px ${FONT_CASLON}`, '#374151'))
    ctx.restore()
  }
  void lk
}

function drawPerde(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  const top = 360
  const bot = 1000
  const k = span(t, 0, 0.5)
  ctx.save()
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, REEL_W, top * ease(k))
  ctx.fillRect(0, REEL_H - (REEL_H - bot) * ease(k), REEL_W, REEL_H - bot)
  if (!f.hasMedia) ctx.fillRect(0, 0, REEL_W, REEL_H)
  ctx.restore()
  const tk = span(t, 0.4, 0.8) * ok
  ctx.save()
  ctx.globalAlpha *= tk
  label(ctx, up(kick(f)), TX, top - 90, lk.accent, 30, 6)
  ctx.fillStyle = lk.accent
  ctx.fillRect(TX, top - 40, 80 * ease(tk), 4)
  ctx.restore()
  // tırnaklı film adı varsa büyük yazılır
  const title = /[“"«]([^”"»]{2,40})[”"»]/u.exec(f.headline)?.[1] ?? null
  let y = bot + 40
  if (title) {
    ctx.save()
    ctx.globalAlpha *= tk
    const { size } = fitOne(ctx, up(title), (s) => `${s}px ${FONT_ANTON}`, [110, 96, 84, 72, 60], FULLW)
    textAt(ctx, up(title), TX, y, `${size}px ${FONT_ANTON}`, '#fff')
    ctx.restore()
    y += size + 20
  }
  head(ctx, f, y, span(t, 0.7, 1.1) * ok, title ? [40, 36] : [54, 48, 44], title ? 2 : 3, title ? KALIP_LOOK[f.def.cat].sub : '#fff')
}

function drawMozaik(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  const ph = f.photos ?? []
  ctx.save()
  ctx.fillStyle = lk.bg
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  const g = 10
  const tiles: Array<[number, number, number, number]> = [
    [0, 0, REEL_W, 640],
    [0, 640 + g, REEL_W / 2 - g / 2, 420],
    [REEL_W / 2 + g / 2, 640 + g, REEL_W / 2 - g / 2, 420],
  ]
  tiles.forEach(([x, y, w, h], i) => {
    const img = ph[i]
    if (!img) return
    const kk = span(t, i * 0.15, 0.4 + i * 0.15)
    ctx.globalAlpha = kk
    const s = Math.max(w / img.width, h / img.height)
    const sw = w / s
    const sh = h / s
    ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y + (1 - ease(kk)) * 30, w, h)
  })
  ctx.restore()
  topKicker(ctx, f, lk, kick(f))
  head(ctx, f, 640 + g + 420 + 40, span(t, 0.6, 1) * ok, [48, 44, 40], 2)
}


// ── ÜÇÜNCÜ TUR: BURÇ KARTI ─────────────────────────────────────────────────
const BURC_ORDER = ['koc', 'boga', 'ikizler', 'yengec', 'aslan', 'basak', 'terazi', 'akrep', 'yay', 'oglak', 'kova', 'balik']
const ELEMENT_COLOR: Record<string, string> = { Ateş: '#F26B3A', Toprak: '#9BB068', Hava: '#8EC5E8', Su: '#5B8DEF' }

/** Element simgesi: üçgen (ateş/hava yukarı, toprak/su aşağı), toprak ve hava çizgili. */
function elementGlyph(ctx: SKRSContext2D, el: string, cx: number, cy: number, r: number, color: string) {
  const upward = el === 'Ateş' || el === 'Hava'
  const d = upward ? -1 : 1
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = 10
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(cx, cy + d * r)
  ctx.lineTo(cx + r * 0.9, cy - d * r * 0.55)
  ctx.lineTo(cx - r * 0.9, cy - d * r * 0.55)
  ctx.closePath()
  ctx.stroke()
  if (el === 'Toprak' || el === 'Hava') {
    ctx.beginPath()
    ctx.moveTo(cx - r * 0.75, cy + d * r * 0.15)
    ctx.lineTo(cx + r * 0.75, cy + d * r * 0.15)
    ctx.stroke()
  }
  ctx.restore()
}

/** haber metninde geçen burç (şablonun kendi burcu öncelikli) */
function burcOf(f: KalipFrame): NonNullable<KalipDef['opt']> {
  const signs = KALIP_DEFS.filter((d) => d.layout === 'burc' && d.opt?.kicker)
  const t = newsText(f)
  const hit = (d: KalipDef) => new RegExp(`(^|[^\\p{L}])${fold(d.opt!.kicker!.replace(/\s*burcu$/u, ''))}(?![\\p{L}]{0,1}[^\\p{L}\\s]*luk)`, 'u').test(t)
  const own = signs.find((d) => d.id === f.def.id && hit(d))
  return (own ?? signs.find(hit))?.opt ?? {}
}
function drawBurc(ctx: SKRSContext2D, f: KalipFrame, lk: Look) {
  const { t } = f
  const ok = outK(f)
  // burç haberde geçiyorsa o burç; geçmiyorsa çark nötr, ad yerine kategori
  const o = burcOf(f)
  const el = o.level ?? null
  const col = (el && ELEMENT_COLOR[el]) || lk.accent
  const idx = o.icon ? BURC_ORDER.indexOf(o.icon) : -1
  ctx.save()
  const g = ctx.createLinearGradient(0, 0, 0, REEL_H)
  g.addColorStop(0, lk.bg)
  g.addColorStop(1, hexA(col, 0.35))
  ctx.fillStyle = lk.bg
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, REEL_W, REEL_H)
  // yıldız tozu: sabit tohumlu noktalar
  let seed = 7 + Math.max(0, idx) * 13
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280)
  for (let i = 0; i < 70; i++) {
    ctx.globalAlpha = 0.15 + rnd() * 0.5
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.arc(rnd() * REEL_W, rnd() * REEL_H, 1 + rnd() * 2.2, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
  topKicker(ctx, f, lk, o.kicker ?? f.category)
  // burç çarkı: 12 dilim, burcun dilimi renkli; giriş sırasında döner
  const cx = REEL_W / 2
  const cy = 430
  const R = 205
  const k = span(t, 0.1, 0.9)
  const rot = -Math.PI / 2 - (Math.max(0, idx) + 0.5) * (Math.PI / 6) + (1 - ease(k)) * 1.2
  ctx.save()
  ctx.globalAlpha *= Math.min(1, k * 1.5) * ok
  ctx.translate(cx, cy)
  ctx.rotate(rot)
  for (let i = 0; i < 12; i++) {
    const a0 = i * (Math.PI / 6)
    const a1 = a0 + Math.PI / 6
    ctx.beginPath()
    ctx.arc(0, 0, R, a0 + 0.02, a1 - 0.02)
    ctx.arc(0, 0, R - 54, a1 - 0.02, a0 + 0.02, true)
    ctx.closePath()
    ctx.fillStyle = i === idx ? col : 'rgba(255,255,255,0.08)'
    ctx.fill()
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(0, 0, R + 18, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
  ctx.save()
  ctx.globalAlpha *= span(t, 0.5, 1) * ok
  if (el) elementGlyph(ctx, el, cx, cy, 76, col)
  ctx.restore()
  // ad, tarih, element
  const nk = span(t, 0.6, 1.0) * ok
  ctx.save()
  ctx.globalAlpha *= nk
  const name = up(o.kicker ? o.kicker.replace(/\s*burcu$/u, '') : f.category)
  const { size } = fitOne(ctx, name, (s) => `${s}px ${FONT_ANTON}`, [120, 104, 90], FULLW)
  textAt(ctx, name, cx, 680 + (1 - ease(nk)) * 30, `${size}px ${FONT_ANTON}`, '#fff', 'top', 'center')
  const line = [o.stamp, el ? `${el} grubu` : null].filter(Boolean).join('  ·  ')
  textAt(ctx, line, cx, 680 + size + 16, `34px ${FONT_XB}`, col, 'top', 'center')
  ctx.restore()
  // yorum maddeleri (haber metninden; yoksa başlık)
  const items = f.kf.items.slice(0, 3)
  const y0 = 680 + size + 90
  if (items.length >= 2) {
    items.forEach((it, i) => {
      const kk = span(t, 1.0 + i * 0.2, 1.4 + i * 0.2) * ok
      if (kk <= 0) return
      ctx.save()
      ctx.globalAlpha *= kk
      const { size: fs, lines } = fitLines(ctx, it, (s) => `${s}px ${FONT_MD}`, [32, 30], FULLW - 50, 2)
      const yy = y0 + i * 88
      if (yy + fs * 2 > CONTENT_END) return ctx.restore()
      ctx.fillStyle = col
      ctx.beginPath()
      ctx.arc(TX + 10, yy + fs * 0.6, 8, 0, Math.PI * 2)
      ctx.fill()
      lines.forEach((l, j) => textAt(ctx, l, TX + 40, yy + j * fs * 1.25, `${fs}px ${FONT_MD}`, '#fff'))
      ctx.restore()
    })
  } else {
    head(ctx, f, y0, span(t, 1.0, 1.4) * ok, [44, 40, 36], 3)
  }
}

// ── giriş ───────────────────────────────────────────────────────────────────
// ── ALT BÖLÜM (10 Ara 2026): görsel üstte 2/3, yazılar altta; veri kısa ──────────────
// Görsel olan haberde her şablon aynı iskeleti kullanır: kategori etiketi, başlık,
// şablonun tek kısa verisi (skor / büyük rakam / 2 satır / alıntı / damga / uyarı / güzergâh), altyazı.
// Görselsiz haberde şablonların tam tasarımı aynen çizilir.
type Datum =
  | { kind: 'score'; home: string; away: string; a: number; b: number }
  | { kind: 'num'; value: string; label: string }
  | { kind: 'rows'; rows: Rows }
  | { kind: 'quote'; text: string; who: string | null }
  | { kind: 'stamp'; text: string }
  | { kind: 'alert'; text: string }
  | { kind: 'route'; a: string; b: string }
  | { kind: 'dek'; text: string }

function datumFor(f: KalipFrame): Datum | null {
  const { def, kf, layout } = f
  const R = (r: Rows) => (r.length ? ({ kind: 'rows', rows: r.slice(0, 2) } as Datum) : null)
  switch (layout) {
    case 'skor':
    case 'karsi':
    case 'gol': {
      const sc = kf.score
      if (sc && sc.home && sc.away) return { kind: 'score', home: sc.home, away: sc.away, a: sc.a, b: sc.b }
      if (kf.teams) return { kind: 'route', a: kf.teams[0], b: kf.teams[1] }
      break
    }
    case 'rakam':
    case 'gosterge':
    case 'grafik': {
      const n = bigNumFor(def, kf)
      if (n) return { kind: 'num', value: n.value, label: n.kind === 'mag' ? 'büyüklüğünde' : capFirst(tidyLabel(n.label)) }
      break
    }
    case 'sayac':
      if (kf.daysTo) return { kind: 'num', value: `${kf.daysTo} gün`, label: dateText(kf) ?? '' }
      break
    case 'cubuk': {
      const b = barValues(kf)
      if (b.length) return R(b.map((n) => [capFirst(tidyLabel(n.label)) || n.value, n.value]))
      break
    }
    case 'akis':
      if (kf.steps.length) return R(kf.steps.map((st): [string, string] => [st.time ?? "", st.text]))
      break
    case 'liste':
      if (kf.items.length) return R(kf.items.map((it, i) => [`${i + 1}`, it]))
      break
    case 'tablo':
    case 'sira':
    case 'fikstur':
    case 'pano':
      return R(tableRows(def, kf)) ?? R(kvRows('hesap', def, kf))
    case 'duyuru':
    case 'hesap':
    case 'dosya':
    case 'imza':
    case 'takvim':
      return R(kvRows(layout, def, kf))
    case 'alinti':
    case 'soz':
      if (kf.quote) return { kind: 'quote', text: kf.quote.text, who: kf.quote.who }
      break
    case 'muhur': {
      const st = stampOf(f)
      if (st) return { kind: 'stamp', text: st }
      break
    }
    case 'uyari':
      return { kind: 'alert', text: /uyarı|alarm/u.test(newsText(f)) ? 'UYARI' : up(f.category) }
    case 'rota':
      if (kf.route) return { kind: 'route', a: kf.route.a, b: kf.route.b }
      break
    case 'hava':
      if (kf.temp) return { kind: 'num', value: kf.temp, label: placeText(kf.place) ?? '' }
      break
  }
  const dek = kf.items[0] ?? kf.sentences[0]
  return dek ? { kind: 'dek', text: dek } : null
}

/** alt bölümü çizer; içeriğin bittiği y'yi döndürür (altyazı onun altına gelir) */
function drawLower(ctx: SKRSContext2D, f: KalipFrame, lk: Look): number {
  const { t } = f
  const ok = outK(f)
  const mTop = f.mediaTop ?? 0
  const top = mTop + (f.mediaH ?? MEDIA_H)
  // zemin (10 Ara): düz blok yok. Arkada görselin bulanık hâli kalır; NaHaber laciverti yalnız
  // yazıların arkasında hafif bir geçiş olarak durur ve yazının bittiği yerde yeniden açılır.
  const dPre = datumFor(f)
  const dhPre = !dPre ? 0 : dPre.kind === 'score' ? 100 : dPre.kind === 'num' ? 110 : dPre.kind === 'rows' ? dPre.rows.length * 62 : dPre.kind === 'quote' ? 140 : dPre.kind === 'dek' ? 50 : 72
  const textEnd = Math.min(REEL_H, top + 30 + 70 + 120 + 20 + dhPre + 170)
  ctx.save()
  ctx.globalAlpha *= fadeIn(f)
  if (mTop > 0) {
    const u = ctx.createLinearGradient(0, 0, 0, mTop)
    u.addColorStop(0, hexA(NAVY, 0.4))
    u.addColorStop(1, hexA(NAVY, 0))
    ctx.fillStyle = u
    ctx.fillRect(0, 0, REEL_W, mTop)
  }
  const gTop = top - 160
  const gEnd = Math.min(REEL_H, textEnd + 220)
  const g = ctx.createLinearGradient(0, gTop, 0, gEnd)
  const at = (y: number) => Math.max(0, Math.min(1, (y - gTop) / (gEnd - gTop)))
  g.addColorStop(0, hexA(NAVY, 0))
  g.addColorStop(at(top + 20), hexA(NAVY, 0.45))
  g.addColorStop(at(textEnd), hexA(NAVY, 0.52))
  g.addColorStop(1, hexA(NAVY, gEnd >= REEL_H ? 0.45 : 0))
  ctx.fillStyle = g
  ctx.fillRect(0, gTop, REEL_W, gEnd - gTop)
  ctx.restore()
  // etiket + yer
  const kk = span(t, 0.2, 0.5) * ok
  let y = top + 30
  if (kk > 0) {
    ctx.save()
    ctx.globalAlpha *= kk
    const w = chip(ctx, kick(f), TX, y, lk.accent, darkOn(lk.accent), 28)
    const place = f.place ? up(f.place) : null
    if (place) {
      ctx.font = `26px ${FONT_XB}`
      if (TX + w + 20 + ctx.measureText(place).width < REEL_W - SAFE.right) textAt(ctx, place, TX + w + 18, y + 12, `26px ${FONT_XB}`, KALIP_LOOK[f.def.cat].sub)
    }
    ctx.restore()
  }
  y += 70
  // başlık
  y = head(ctx, f, y, span(t, 0.3, 0.7) * ok, [48, 44, 40, 36], 2) + 20
  const d = datumFor(f)
  const dk = span(t, 0.7, 1.1) * ok
  const dh = !d ? 0 : d.kind === 'score' ? 100 : d.kind === 'num' ? 110 : d.kind === 'rows' ? d.rows.length * 62 : d.kind === 'quote' ? 140 : d.kind === 'dek' ? 50 : 72
  const yEnd = y + dh
  if (d && dk > 0) {
    ctx.save()
    ctx.globalAlpha *= dk
    const dy = (1 - ease(dk)) * 20
    y += dy
    switch (d.kind) {
      case 'score': {
        const mid = `${d.a} - ${d.b}`
        textAt(ctx, mid, REEL_W / 2, y + 44, `84px ${FONT_BLACK}`, '#fff', 'middle', 'center')
        ctx.font = `84px ${FONT_BLACK}`
        const mw = ctx.measureText(mid).width
        const side = (REEL_W - mw) / 2 - 60
        const hn = fitOne(ctx, up(d.home), (s) => `${s}px ${FONT_BLACK}`, [36, 30, 26], side)
        const an = fitOne(ctx, up(d.away), (s) => `${s}px ${FONT_BLACK}`, [36, 30, 26], side)
        textAt(ctx, hn.text, REEL_W / 2 - mw / 2 - 30, y + 44, `${hn.size}px ${FONT_BLACK}`, lk.accent, 'middle', 'right')
        textAt(ctx, an.text, REEL_W / 2 + mw / 2 + 30, y + 44, `${an.size}px ${FONT_BLACK}`, '#fff', 'middle', 'left')
        break
      }
      case 'num': {
        const { size } = fitOne(ctx, d.value, (s) => `${s}px ${FONT_BLACK}`, [96, 84, 72, 60], FULLW)
        textAt(ctx, d.value, TX, y, `${size}px ${FONT_BLACK}`, lk.accent)
        if (d.label) {
          ctx.font = `${size}px ${FONT_BLACK}`
          const vw = ctx.measureText(d.value).width
          const lab = fitOne(ctx, d.label, (s) => `${s}px ${FONT_XB}`, [32, 28, 24], FULLW - vw - 24)
          if (lab.text) textAt(ctx, lab.text, TX + vw + 22, y + size * 0.55, `${lab.size}px ${FONT_XB}`, '#fff')
        }
        break
      }
      case 'rows':
        d.rows.forEach(([a, b], i) => {
          const yy = y + i * 62
          const aw = fitOne(ctx, a, (s) => `${s}px ${FONT_XB}`, [36, 32, 28], FULLW * 0.5)
          textAt(ctx, aw.text, TX, yy, `${aw.size}px ${FONT_XB}`, KALIP_LOOK[f.def.cat].sub)
          ctx.font = `${aw.size}px ${FONT_XB}`
          const x2 = TX + Math.min(FULLW * 0.5, ctx.measureText(aw.text).width) + 24
          const bw = fitOne(ctx, b, (s) => `${s}px ${FONT_BLACK}`, [38, 34, 30, 26], REEL_W - SAFE.right - x2)
          textAt(ctx, bw.text, x2, yy - 1, `${bw.size}px ${FONT_BLACK}`, '#fff')
        })
        break
      case 'quote': {
        const { size, lines } = fitLines(ctx, `“${d.text}”`, (s) => `${s}px ${FONT_CASLON}`, [40, 36, 32], FULLW, 2)
        lines.forEach((l, i) => textAt(ctx, l, TX, y + i * size * 1.2, `${size}px ${FONT_CASLON}`, '#fff'))
        if (d.who) textAt(ctx, `— ${d.who}`, TX, y + lines.length * size * 1.2 + 6, `26px ${FONT_XB}`, lk.accent)
        break
      }
      case 'stamp':
        chip(ctx, d.text, TX, y, STAMP_COLOR[d.text] ?? lk.accent, '#fff', 44)
        break
      case 'alert': {
        ctx.fillStyle = '#F59E0B'
        roundRectPath(ctx, TX, y, FULLW, 64, 10)
        ctx.fill()
        textAt(ctx, `⚠  ${d.text}`, TX + 22, y + 32, `32px ${FONT_BLACK}`, '#111', 'middle')
        break
      }
      case 'route': {
        const txt = `${up(d.a)}  →  ${up(d.b)}`
        const r = fitOne(ctx, txt, (s) => `${s}px ${FONT_BLACK}`, [48, 42, 36, 30], FULLW)
        textAt(ctx, r.text, TX, y, `${r.size}px ${FONT_BLACK}`, lk.accent)
        break
      }
      case 'dek': {
        const { size, lines } = fitLines(ctx, d.text, (s) => `${s}px ${FONT_MD}`, [32, 30, 28], FULLW, 1)
        lines.forEach((l, i) => textAt(ctx, l, TX, y + i * size * 1.3, `${size}px ${FONT_MD}`, KALIP_LOOK[f.def.cat].sub))
        break
      }
    }
    ctx.restore()
  }
  return yEnd
}

export function drawKalip(ctx: SKRSContext2D, f: KalipFrame): void {
  const lk = lookOf(f)
  if (f.hasMedia && kalipArea(f.layout)) {
    const yEnd = drawLower(ctx, f, lk)
    karaoke(ctx, f, lk, Math.min(LOWER_CAPTION_BOTTOM, yEnd + 150))
    return
  }
  switch (f.layout) {
    case 'bant':
      drawBant(ctx, f, lk)
      break
    case 'flas':
      drawFlas(ctx, f, lk)
      break
    case 'sade':
      drawSade(ctx, f)
      break
    case 'manset':
      drawManset(ctx, f, lk)
      break
    case 'soz':
      drawSoz(ctx, f, lk)
      break
    case 'canli':
      drawCanli(ctx, f, lk)
      break
    case 'kartpostal':
      drawKartpostal(ctx, f, lk)
      break
    case 'plaka':
      drawPlaka(ctx, f, lk)
      break
    case 'kamera':
      drawKamera(ctx, f, lk)
      break
    case 'muhur':
      drawMuhur(ctx, f, lk)
      break
    case 'polaroid':
      drawPolaroid(ctx, f, lk)
      break
    case 'rakam':
      drawRakam(ctx, f, lk)
      break
    case 'gosterge':
      drawRakam(ctx, f, lk, true)
      break
    case 'grafik':
      drawGrafik(ctx, f, lk)
      break
    case 'gol':
      drawGol(ctx, f, lk)
      break
    case 'imza':
      drawImza(ctx, f, lk)
      break
    case 'liste':
      drawRows(ctx, f, lk, 'liste')
      break
    case 'duyuru':
    case 'hesap':
      drawRows(ctx, f, lk, 'kv')
      break
    case 'tablo':
      drawRows(ctx, f, lk, 'tablo')
      break
    case 'sira':
      drawRows(ctx, f, lk, 'sira')
      break
    case 'fikstur':
      drawRows(ctx, f, lk, 'fikstur')
      break
    case 'akis':
      drawRows(ctx, f, lk, 'akis')
      break
    case 'pano':
      drawPano(ctx, f, lk)
      break
    case 'cubuk':
      drawCubuk(ctx, f, lk)
      break
    case 'skor':
      drawSkor(ctx, f, lk)
      break
    case 'karsi':
      drawSkor(ctx, f, lk, true)
      break
    case 'harita':
      drawHarita(ctx, f, lk)
      break
    case 'dosya':
      drawDosya(ctx, f, lk)
      break
    case 'uyari':
      drawUyari(ctx, f, lk)
      break
    case 'alinti':
      drawAlinti(ctx, f, lk)
      break
    case 'hava':
      drawHava(ctx, f, lk)
      break
    case 'kayan':
      drawKayan(ctx, f, lk)
      break
    case 'takvim':
      drawTakvim(ctx, f, lk)
      break
    case 'rota':
      drawRota(ctx, f, lk)
      break
    case 'oncesonra':
      drawOncesonra(ctx, f, lk)
      break
    case 'kadro':
      drawKadro(ctx, f, lk)
      break
    case 'sayac':
      drawSayac(ctx, f, lk)
      break
    case 'burc':
      drawBurc(ctx, f, lk)
      break
    case 'yorum':
      drawYorum(ctx, f, lk)
      break
    case 'perde':
      drawPerde(ctx, f, lk)
      break
    case 'mozaik':
      drawMozaik(ctx, f, lk)
      break
  }
  presenter(ctx, f, lk)
  karaoke(ctx, f, f.layout === 'polaroid' || f.layout === 'yorum' ? { ...lk, bg: '#F3EEE4', sub: '#111111', accent2: '#B91C1C' } : lk)
}

void FONT_CASLON
