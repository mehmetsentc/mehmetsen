/**
 * Haber tarzı Reels şablonları (Aralık 2026) — büyük haber kanallarının kısa video dilinden
 * esinlenen, marka / logo içermeyen üç NaHaber tarzı:
 *  • AKIŞ   — tam ekran görüntü; küçük marka simgesi altında büyük beyaz sola dayalı başlık (kutusuz),
 *             ardından ortada kelime kelime akan kalın alt yazı; sol üstte yer · tarih; hassas uyarı.
 *  • VURGU  — 1–2 kelimelik dev, sıkışık büyük harfli alt yazı; rakam / en uzun kelime vurgu renginde,
 *             vuruşla beliren kelimeler; foto geçişlerinde hızlı yakınlaşma + beyaz flaş.
 *  • GAZETE — beyaz kutular içinde serif başlık (daktilo), siyah kutulu serif alt yazı, kategori
 *             etiketi, sol üstte serif yer · tarih; yavaş geçişler.
 * Saf çizim yardımcıları (I/O yok).
 */
import type { Image, SKRSContext2D } from '@napi-rs/canvas'
import { FONT_ANTON, FONT_CASLON, FONT_CASLON_B, FONT_MD, FONT_SERIF, FONT_XB, SAFE, clamp01, roundRectPath, span } from './reelTheme'
import { REEL_H, REEL_W, wrapLines } from './timeline'

export const NEWS_STYLES = ['akis', 'vurgu', 'gazete'] as const
export type NewsStyle = (typeof NEWS_STYLES)[number]
export const isNewsStyle = (v: unknown): v is NewsStyle => typeof v === 'string' && (NEWS_STYLES as readonly string[]).includes(v)

/** Konuşma penceresinden kelime grupları: her grup kendi zamanında görünür. */
export type WordChunk = { text: string; start: number; end: number }
/** KARAOKE-1: `wordStarts` (pencerenin her kelimesi için ölçülen başlangıç, sn) varsa gruplar sesin gerçek zamanında değişir. */
export type CaptionWindow = { text: string; start: number; end: number; wordStarts?: number[] }
export function wordChunks(windows: CaptionWindow[], maxWords: number, maxChars: number): WordChunk[] {
  const out: WordChunk[] = []
  for (const w of windows) {
    const words = w.text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
    if (!words.length) continue
    // ALTYAZI BÖLME: cümle/virgül sınırında dengeli gruplar (theirs) + KARAOKE-1 kelime zamanları (ours)
    const groups = balancedGroups(words, maxWords, maxChars)
    const firstIdx: number[] = []
    let at = 0
    for (const g of groups) {
      firstIdx.push(at)
      at += g.split(' ').filter(Boolean).length
    }
    const ws = w.wordStarts && w.wordStarts.length === words.length && at === words.length ? w.wordStarts : null
    if (ws) {
      groups.forEach((g, k) => {
        const start = k === 0 ? w.start : ws[firstIdx[k]!]!
        const end = k + 1 < groups.length ? ws[firstIdx[k + 1]!]! : w.end
        out.push({ text: g, start, end: Math.max(start + 0.05, end) })
      })
      continue
    }
    const total = groups.reduce((a, g) => a + g.length + 2, 0)
    let t = w.start
    const dur = Math.max(0.3, w.end - w.start)
    for (const g of groups) {
      const d = (dur * (g.length + 2)) / total
      out.push({ text: g, start: t, end: t + d })
      t += d
    }
  }
  return out
}
/**
 * ALTYAZI BÖLME (Aralık 2026): parçalar cümle / virgül sınırında biter ve bir yan cümle eşit parçalara
 * bölünür — «hedefliyor.» gibi tek kelime artık kalmaz. Kısa yan cümleler (ör. «Öte yandan,») sonrakine eklenir.
 */
export function balancedGroups(words: string[], maxWords: number, maxChars: number): string[] {
  const len = (ws: string[]) => ws.join(' ').length
  // 1) yan cümleler (noktalama ile biten kelimede kesilir)
  const clauses: string[][] = []
  let cur: string[] = []
  for (const word of words) {
    cur.push(word)
    if (/[.,!?;:]$/.test(word)) {
      clauses.push(cur)
      cur = []
    }
  }
  if (cur.length) clauses.push(cur)
  // 2) sığıyorsa kısa yan cümleyi bir sonrakiyle birleştir (cümle sonunda — nokta — birleştirme yok)
  const merged: string[][] = []
  for (const c of clauses) {
    const prev = merged[merged.length - 1]
    if (prev && !/[.!?]$/.test(prev[prev.length - 1]!) && (prev.length <= 2 || c.length <= 1) && prev.length + c.length <= maxWords && len([...prev, ...c]) <= maxChars) {
      merged[merged.length - 1] = [...prev, ...c]
    } else merged.push(c)
  }
  // 3) uzun yan cümleyi eşit (karakter dengeli) parçalara böl
  const out: string[] = []
  for (const c of merged) {
    const n = Math.max(1, Math.ceil(c.length / Math.max(1, maxWords)), Math.ceil(len(c) / Math.max(1, maxChars)))
    if (n === 1 || c.length <= 1) {
      out.push(c.join(' '))
      continue
    }
    const parts = Math.min(n, c.length)
    const target = len(c) / parts
    let acc: string[] = []
    let made = 0
    c.forEach((word, i) => {
      const left = c.length - i
      const need = parts - made - 1
      if (acc.length && made < parts - 1 && (len([...acc, word]) > target * 1.08 || acc.length >= maxWords || left <= need)) {
        // sayı öbekleri bölünmez: «yüzde | 2,5», «5 | bin dolar» → kesme bir kelime önce yapılır
        const last = acc[acc.length - 1]!
        const keep = acc.length >= 2 && (/^(yüzde|binde|saat|tam)$/i.test(last) || (/^\d/.test(last) && /^(bin|milyon|milyar|dolar|lira|tl|euro|avro|kişi|yaşında|metre|kilometre|derece)/i.test(word)))
        const carry = keep ? acc.pop()! : null
        out.push(acc.join(' '))
        made++
        acc = carry ? [carry] : []
      }
      acc.push(word)
    })
    if (acc.length) out.push(acc.join(' '))
  }
  return out
}

/**
 * Başlık kalktıktan sonraki ilk altyazı cümlenin ortasından başlamasın: `t` anında süren parça
 * bir yan cümlenin devamıysa, bir sonraki yan cümle başına kadar (en çok `maxShift` sn) ertelenir.
 */
export function snapToClause(chunks: WordChunk[], t: number, maxShift = 3): number {
  const i = chunks.findIndex((c) => t < c.end)
  if (i <= 0) return t
  if (chunks[i]!.start >= t - 0.05 || /[.,!?;:]$/.test(chunks[i - 1]!.text)) return t
  for (let j = i; j < chunks.length; j++) {
    const c = chunks[j]!
    if (c.start - t > maxShift) break
    const prev = chunks[j - 1]
    if (c.start >= t && prev && /[.,!?;:]$/.test(prev.text)) return c.start
  }
  return t
}

export function chunkAt(chunks: WordChunk[], t: number): WordChunk | null {
  for (const c of chunks) if (t >= c.start && t < c.end + 0.05) return c
  return null
}

/** Vurgulanacak kelime: rakam içeren ya da en uzun kelime. */
export function emphasisIndex(words: string[]): number {
  const d = words.findIndex((w) => /\d/.test(w))
  if (d >= 0) return d
  let best = 0
  words.forEach((w, i) => {
    if (w.replace(/[^\p{L}]/gu, '').length > words[best]!.replace(/[^\p{L}]/gu, '').length) best = i
  })
  return best
}

export type NewsStyleFrame = {
  t: number
  style: NewsStyle
  headline: string
  category: string
  place: string | null
  dateLabel: string | null
  breaking: boolean
  sensitive: boolean
  accent: string
  /** başlık bu andan sonra kalkar (Akış / Vurgu); Gazete'de başlık kutusu kalır */
  headOut: number
  /** yazıların tamamen kalktığı an (videonun kendi sesi / bitiş kartı) */
  textOut: number
  chunks: WordChunk[]
  mark: Image | null
}

export const up = (s: string) => s.toLocaleUpperCase('tr-TR')
const TX = SAFE.x
const TW = REEL_W - SAFE.x - SAFE.right

export function shadowOn(ctx: SKRSContext2D, blur = 18, a = 0.6) {
  ctx.shadowColor = `rgba(0,0,0,${a})`
  ctx.shadowBlur = blur
  ctx.shadowOffsetY = 2
}
export function shadowOff(ctx: SKRSContext2D) {
  ctx.shadowColor = 'transparent'
  ctx.shadowBlur = 0
  ctx.shadowOffsetY = 0
}
export function fitLines(ctx: SKRSContext2D, text: string, font: (s: number) => string, sizes: number[], width: number, maxLines: number): { size: number; lines: string[] } {
  for (const s of sizes) {
    ctx.font = font(s)
    const lines = wrapLines((m) => ctx.measureText(m).width, text, width)
    if (lines.length <= maxLines) return { size: s, lines }
  }
  const s = sizes[sizes.length - 1]!
  ctx.font = font(s)
  return { size: s, lines: wrapLines((m) => ctx.measureText(m).width, text, width) }
}

/** Okunurluk için hafif karartma (tam ekran görüntünün üstüne). */
export function scrim(ctx: SKRSContext2D, from: number, a: number) {
  const g = ctx.createLinearGradient(0, REEL_H * from, 0, REEL_H)
  g.addColorStop(0, 'rgba(0,0,0,0)')
  g.addColorStop(0.5, `rgba(0,0,0,${a * 0.6})`)
  g.addColorStop(1, `rgba(0,0,0,${a})`)
  ctx.fillStyle = g
  ctx.fillRect(0, REEL_H * from, REEL_W, REEL_H * (1 - from))
  const gt = ctx.createLinearGradient(0, 0, 0, SAFE.top + 140)
  gt.addColorStop(0, 'rgba(0,0,0,0.4)')
  gt.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = gt
  ctx.fillRect(0, 0, REEL_W, SAFE.top + 140)
}

function stamp(ctx: SKRSContext2D, f: NewsStyleFrame, k: number, serif: boolean) {
  if (!f.place && !f.dateLabel) return
  ctx.save()
  ctx.globalAlpha *= k
  shadowOn(ctx, 10, 0.7)
  ctx.textBaseline = 'top'
  ctx.fillStyle = '#fff'
  let y = SAFE.top - 30
  if (f.place) {
    ctx.font = serif ? `36px ${FONT_CASLON_B}` : `30px ${FONT_XB}`
    ctx.fillText(serif ? f.place : up(f.place), TX, y)
    y += serif ? 44 : 38
  }
  if (f.dateLabel) {
    ctx.font = serif ? `30px ${FONT_SERIF}` : `26px ${FONT_MD}`
    ctx.globalAlpha *= 0.85
    ctx.fillText(serif ? f.dateLabel : up(f.dateLabel), TX, y)
  }
  ctx.restore()
}

export function sensitivePill(ctx: SKRSContext2D, y: number, k: number) {
  if (k <= 0) return
  ctx.save()
  ctx.globalAlpha *= k
  ctx.font = `26px ${FONT_XB}`
  const label = 'HASSAS GÖRÜNTÜ'
  const w = ctx.measureText(label).width + 74
  ctx.fillStyle = 'rgba(0,0,0,0.75)'
  roundRectPath(ctx, TX, y, w, 50, 10)
  ctx.fill()
  ctx.fillStyle = '#e31b23'
  ctx.beginPath()
  ctx.moveTo(TX + 30, y + 11)
  ctx.lineTo(TX + 44, y + 38)
  ctx.lineTo(TX + 16, y + 38)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, TX + 58, y + 26)
  ctx.restore()
}

// ── AKIŞ ────────────────────────────────────────────────────────────────────
function drawAkis(ctx: SKRSContext2D, f: NewsStyleFrame) {
  const { t } = f
  const out = 1 - span(t, f.textOut, f.textOut + 0.4)
  if (out <= 0) return
  ctx.save()
  ctx.globalAlpha *= out
  scrim(ctx, 0.3, 0.55)
  stamp(ctx, f, span(t, 0.1, 0.5), false)
  if (f.sensitive) sensitivePill(ctx, SAFE.top + 60, span(t, 0.2, 0.6) * (1 - span(t, 6, 6.6)))
  // başlık: marka simgesi + kutusuz büyük beyaz yazı
  const hk = span(t, 0.3, 0.8) * (1 - span(t, f.headOut - 0.25, f.headOut + 0.15))
  if (hk > 0) {
    const { size, lines } = fitLines(ctx, f.headline, (s) => `${s}px ${FONT_XB}`, [84, 76, 68, 60, 54], TW, 5)
    const lh = Math.round(size * 1.12)
    const y0 = REEL_H * 0.47 - (lines.length * lh) / 2
    ctx.save()
    ctx.globalAlpha *= hk
    if (f.mark) ctx.drawImage(f.mark, TX, y0 - 92, 74 * (f.mark.width / f.mark.height), 74)
    else {
      ctx.fillStyle = f.accent
      ctx.fillRect(TX, y0 - 70, 90, 12)
    }
    if (f.breaking) {
      ctx.font = `30px ${FONT_XB}`
      ctx.fillStyle = '#e31b23'
      ctx.fillText('SON DAKİKA', TX + (f.mark ? 74 * (f.mark.width / f.mark.height) + 18 : 108), y0 - 34)
    }
    shadowOn(ctx, 22, 0.75)
    ctx.font = `${size}px ${FONT_XB}`
    ctx.fillStyle = '#fff'
    ctx.textBaseline = 'top'
    lines.forEach((l, i) => {
      const k = span(t, 0.35 + i * 0.1, 0.75 + i * 0.1)
      ctx.globalAlpha = hk * out * k
      ctx.fillText(l, TX + 30 * (1 - k), y0 + i * lh)
    })
    ctx.restore()
  }
  // kelime kelime alt yazı (konuşmayla birlikte, başlığın altında)
  const c = chunkAt(f.chunks, t)
  if (c) {
    const pk = span(t, c.start, c.start + 0.12)
    ctx.save()
    ctx.font = `64px ${FONT_XB}`
    ctx.textBaseline = 'middle'
    const w = ctx.measureText(c.text).width
    const s = 1.08 - 0.08 * pk
    ctx.translate(REEL_W / 2, REEL_H * 0.66)
    ctx.scale(s, s)
    ctx.lineWidth = 10
    ctx.strokeStyle = 'rgba(0,0,0,0.75)'
    ctx.lineJoin = 'round'
    ctx.strokeText(c.text, -w / 2, 0)
    shadowOn(ctx, 16, 0.5)
    ctx.fillStyle = '#fff'
    ctx.fillText(c.text, -w / 2, 0)
    ctx.restore()
  }
  ctx.restore()
}

// ── VURGU ───────────────────────────────────────────────────────────────────
function drawVurgu(ctx: SKRSContext2D, f: NewsStyleFrame) {
  const { t } = f
  const out = 1 - span(t, f.textOut, f.textOut + 0.35)
  if (out <= 0) return
  ctx.save()
  ctx.globalAlpha *= out
  scrim(ctx, 0.5, 0.45)
  if (f.mark) {
    ctx.save()
    ctx.globalAlpha *= 0.9
    const h = 84
    ctx.drawImage(f.mark, SAFE.x - 30, 44, h * (f.mark.width / f.mark.height), h)
    ctx.restore()
  }
  if (f.sensitive) sensitivePill(ctx, SAFE.top - 10, span(t, 0.2, 0.6) * (1 - span(t, 6, 6.6)))
  // başlık: üst bant (kelimeler ortada akarken okunur)
  const hk = span(t, 0.2, 0.5) * (1 - span(t, f.headOut - 0.2, f.headOut + 0.2))
  if (hk > 0) {
    const { size, lines } = fitLines(ctx, up(f.headline), (s) => `${s}px ${FONT_ANTON}`, [74, 66, 58, 52], REEL_W - 2 * SAFE.x, 3)
    const lh = Math.round(size * 1.08)
    const y0 = SAFE.top + 60
    ctx.save()
    ctx.globalAlpha *= hk
    ctx.textBaseline = 'top'
    ctx.font = `${size}px ${FONT_ANTON}`
    lines.forEach((l, i) => {
      const w = ctx.measureText(l).width
      const k = span(t, 0.2 + i * 0.08, 0.45 + i * 0.08)
      ctx.globalAlpha = hk * k * (1 - span(t, f.textOut, f.textOut + 0.35))
      ctx.fillStyle = i === 0 && f.breaking ? '#e31b23' : f.accent
      ctx.fillRect(SAFE.x - 14, y0 + i * lh - 4, w + 28, lh)
      ctx.fillStyle = '#fff'
      ctx.fillText(l, SAFE.x, y0 + i * lh)
    })
    ctx.restore()
  }
  const c = chunkAt(f.chunks, t)
  if (c) {
    const words = up(c.text).split(' ')
    const em = emphasisIndex(words)
    const pk = span(t, c.start, c.start + 0.1)
    const base = words.join(' ').length > 12 ? 118 : 150
    ctx.save()
    ctx.textBaseline = 'alphabetic'
    const sizes = words.map((_, i) => (i === em ? base * 1.15 : base))
    const widths = words.map((w, i) => {
      ctx.font = `${sizes[i]}px ${FONT_ANTON}`
      return ctx.measureText(w).width
    })
    const gap = 24
    let total = widths.reduce((a, b) => a + b, 0) + gap * (words.length - 1)
    const maxW = REEL_W - 2 * SAFE.x
    const shrink = total > maxW ? maxW / total : 1
    total *= shrink
    const s = (1.25 - 0.25 * pk) * shrink
    ctx.translate(REEL_W / 2, REEL_H * 0.72)
    ctx.scale(s, s)
    let x = -total / shrink / 2
    words.forEach((w, i) => {
      ctx.font = `${sizes[i]}px ${FONT_ANTON}`
      ctx.lineWidth = 14
      ctx.strokeStyle = 'rgba(0,0,0,0.9)'
      ctx.lineJoin = 'round'
      ctx.strokeText(w, x, 0)
      ctx.fillStyle = i === em ? f.accent : '#fff'
      ctx.fillText(w, x, 0)
      x += widths[i]! + gap
    })
    ctx.restore()
  }
  ctx.restore()
}

// ── GAZETE ──────────────────────────────────────────────────────────────────
function drawGazete(ctx: SKRSContext2D, f: NewsStyleFrame) {
  const { t } = f
  const out = 1 - span(t, f.textOut, f.textOut + 0.45)
  if (out <= 0) return
  ctx.save()
  ctx.globalAlpha *= out
  scrim(ctx, 0.55, 0.35)
  stamp(ctx, f, span(t, 0.1, 0.6), true)
  if (f.mark) {
    ctx.save()
    ctx.globalAlpha *= 0.85
    const h = 84
    ctx.drawImage(f.mark, SAFE.x - 30, 44, h * (f.mark.width / f.mark.height), h)
    ctx.restore()
  }
  if (f.sensitive) sensitivePill(ctx, SAFE.top + 70, span(t, 0.2, 0.6) * (1 - span(t, 6, 6.6)))
  // başlık: beyaz kutular, siyah serif yazı, daktilo
  const { size, lines } = fitLines(ctx, f.headline, (s) => `${s}px ${FONT_CASLON}`, [62, 56, 50, 46], TW - 40, 4)
  const lh = Math.round(size * 1.32)
  const y0 = REEL_H * 0.5 - (lines.length * lh) / 2
  const shown = Math.floor(Math.max(0, t - 0.4) * 34)
  // kategori etiketi
  const kk = span(t, 0.2, 0.5)
  if (kk > 0) {
    ctx.save()
    ctx.globalAlpha *= kk
    ctx.font = `24px ${FONT_XB}`
    const label = f.breaking ? 'SON DAKİKA' : up(f.category || 'HABER')
    const w = ctx.measureText(label).width + 28
    ctx.fillStyle = f.breaking ? '#e31b23' : '#111'
    ctx.fillRect(TX, y0 - 58, w, 42)
    ctx.fillStyle = '#fff'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, TX + 14, y0 - 37)
    ctx.restore()
  }
  let used = 0
  ctx.font = `${size}px ${FONT_CASLON}`
  ctx.textBaseline = 'middle'
  lines.forEach((l, i) => {
    const n = Math.max(0, Math.min(l.length, shown - used))
    used += l.length
    if (n <= 0) return
    const part = l.slice(0, n)
    const w = ctx.measureText(part).width
    ctx.fillStyle = '#fff'
    ctx.fillRect(TX, y0 + i * lh, w + 28, lh - 8)
    ctx.fillStyle = '#111'
    ctx.fillText(part, TX + 14, y0 + i * lh + (lh - 8) / 2 + 2)
  })
  // alt yazı: siyah kutu, serif (konuşmayla birlikte, başlık kutusunun altında)
  const c = chunkAt(f.chunks, t)
  if (c) {
    ctx.save()
    ctx.font = `38px ${FONT_SERIF}`
    const ls = wrapLines((m) => ctx.measureText(m).width, c.text, TW - 60, 2)
    const clh = 52
    let y = y0 + lines.length * lh + 70
    ctx.textBaseline = 'middle'
    for (const l of ls) {
      const w = ctx.measureText(l).width
      ctx.fillStyle = 'rgba(0,0,0,0.82)'
      ctx.fillRect((REEL_W - w) / 2 - 14, y, w + 28, clh)
      ctx.fillStyle = '#fff'
      ctx.fillText(l, (REEL_W - w) / 2, y + clh / 2 + 1)
      y += clh + 6
    }
    ctx.restore()
  }
  ctx.restore()
}

export function drawNewsStyle(ctx: SKRSContext2D, f: NewsStyleFrame): void {
  shadowOff(ctx)
  if (f.style === 'akis') drawAkis(ctx, f)
  else if (f.style === 'vurgu') drawVurgu(ctx, f)
  else drawGazete(ctx, f)
  shadowOff(ctx)
}

/** Foto geçişi tarza göre: Akış = itme, Vurgu = yakınlaşma + flaş, Gazete = yumuşak çözülme. */
export type SlideTransition = 'push' | 'punch' | 'fade'
export const slideTransitionOf = (s: NewsStyle | null): SlideTransition => (s === 'akis' ? 'push' : s === 'vurgu' ? 'punch' : 'fade')
export const transitionSeconds = (tr: SlideTransition) => (tr === 'punch' ? 0.22 : tr === 'push' ? 0.4 : 0.6)
/** flaş beyazı (Vurgu) */
export function flashAlpha(local: number): number {
  return clamp01(1 - Math.abs(local - 0.5) * 4) * 0.85
}
