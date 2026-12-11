/**
 * ÇIKARTMALAR (8 Ara 2026) — Kurgu editöründe ve haber videolarında kullanılan özgün çıkartmalar.
 *
 * Hepsi kodla çizilir (Path2D + şekil + yazı): başka bir uygulamanın çizimi, logo ya da marka
 * kullanılmaz; tarayıcı önizlemesi ile sunucu render'ı (@napi-rs/canvas) aynı kodu çalıştırır.
 * Her çıkartma 100 birimlik bir kutuya çizilir (w × 100); `size` = ekrandaki yüksekliği (1080 kısa kenarda px).
 * Saf modül (I/O yok).
 */
import { PRESET_FONT_FAMILY } from './textPresets'

export const STICKER_CATEGORIES = [
  { id: 'haber', label: 'Haber' },
  { id: 'sosyal', label: 'Sosyal medya' },
  { id: 'isaret', label: 'Ok · işaret' },
  { id: 'duygu', label: 'Duygu' },
  { id: 'spor', label: 'Spor' },
  { id: 'ekonomi', label: 'Ekonomi' },
  { id: 'hava', label: 'Hava' },
  { id: 'kutlama', label: 'Kutlama' },
  { id: 'yerel', label: 'Yerel · yaşam' },
] as const
export type StickerCategory = (typeof STICKER_CATEGORIES)[number]['id']

type Ctx = CanvasRenderingContext2D
export interface Sticker {
  id: string
  label: string
  category: StickerCategory
  /** kutunun genişliği (yükseklik 100) */
  w: number
  /** yalnız açık renkli zeminde iyi görünür değil — koyu gölge eklenir */
  draw: (g: Ctx) => void
  /** arama için ek kelimeler */
  tags?: string
}

const BLACK = PRESET_FONT_FAMILY.black
const BEBAS = PRESET_FONT_FAMILY.bebas
const BALOO = PRESET_FONT_FAMILY.baloo

function rr(g: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.min(r, w / 2, h / 2)
  g.beginPath()
  g.moveTo(x + k, y)
  g.arcTo(x + w, y, x + w, y + h, k)
  g.arcTo(x + w, y + h, x, y + h, k)
  g.arcTo(x, y + h, x, y, k)
  g.arcTo(x, y, x + w, y, k)
  g.closePath()
}
function fitText(g: Ctx, text: string, font: string, maxW: number, size: number): number {
  let s = size
  for (; s > 8; s -= 1) {
    g.font = `${s}px ${font}`
    if (g.measureText(text).width <= maxW) break
  }
  return s
}
function label(g: Ctx, text: string, cx: number, cy: number, maxW: number, size: number, color: string, font = BLACK) {
  fitText(g, text, font, maxW, size)
  g.fillStyle = color
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, cx, cy + size * 0.04)
}
/** Tarayıcıda yerleşik Path2D; sunucuda @napi-rs/canvas'ınki setStickerPath2D ile verilir. */
type P2DCtor = new (d?: string) => Path2D
let P2D: P2DCtor | null = typeof Path2D === 'undefined' ? null : Path2D
export function setStickerPath2D(ctor: unknown): void {
  P2D = ctor as P2DCtor
}
function path(g: Ctx, d: string, fill: string | null, stroke?: string, lw = 0) {
  if (!d || !P2D) return
  const p = new P2D(d)
  if (fill) {
    g.fillStyle = fill
    g.fill(p)
  }
  if (stroke && lw) {
    g.strokeStyle = stroke
    g.lineWidth = lw
    g.lineJoin = 'round'
    g.lineCap = 'round'
    g.stroke(p)
  }
}
function star(g: Ctx, cx: number, cy: number, r1: number, r2: number, n = 5, rot = -Math.PI / 2) {
  g.beginPath()
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1
    const a = rot + (i * Math.PI) / n
    g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
  }
  g.closePath()
}

/** Rozet: renkli hap + yazı (+ sol simge alanı) */
const badge = (text: string, bg: string, fg = '#fff', o: { w?: number; dot?: boolean; skew?: boolean; border?: string } = {}) => (g: Ctx) => {
  const w = o.w ?? 300
  g.save()
  if (o.skew) {
    g.translate(w / 2, 50)
    g.transform(1, 0, -0.18, 1, 0, 0)
    g.translate(-w / 2, -50)
  }
  rr(g, 6, 18, w - 12, 64, 14)
  g.fillStyle = bg
  g.fill()
  if (o.border) {
    g.lineWidth = 5
    g.strokeStyle = o.border
    g.stroke()
  }
  g.restore()
  if (o.dot) {
    g.beginPath()
    g.arc(40, 50, 11, 0, Math.PI * 2)
    g.fillStyle = fg
    g.fill()
    label(g, text, w / 2 + 18, 50, w - 90, 40, fg)
  } else label(g, text, w / 2, 50, w - 48, 40, fg)
}

/** Basit özgün yüz (sarı daire + ağız/göz yolları) */
const face = (eyes: string, mouth: string, extra?: (g: Ctx) => void, color = '#FFC93C') => (g: Ctx) => {
  g.beginPath()
  g.arc(50, 50, 44, 0, Math.PI * 2)
  g.fillStyle = color
  g.fill()
  g.lineWidth = 4
  g.strokeStyle = '#E0A100'
  g.stroke()
  path(g, eyes, '#3B2A1A', '#3B2A1A', 2)
  path(g, mouth, null, '#3B2A1A', 5)
  extra?.(g)
}

const S = (id: string, lbl: string, category: StickerCategory, w: number, draw: (g: Ctx) => void, tags?: string): Sticker => ({ id, label: lbl, category, w, draw, tags })

export const STICKERS: Sticker[] = [
  // HABER
  S('son-dakika', 'Son dakika', 'haber', 300, badge('SON DAKİKA', '#E31B23', '#fff', { dot: true }), 'flaş acil'),
  S('canli', 'Canlı', 'haber', 190, badge('CANLI', '#E31B23', '#fff', { dot: true, w: 190 }), 'yayın live'),
  S('ozel-haber', 'Özel haber', 'haber', 300, badge('ÖZEL HABER', '#111827', '#FACC15', { border: '#FACC15' })),
  S('flas', 'Flaş', 'haber', 200, badge('FLAŞ', '#FACC15', '#111', { w: 200, skew: true })),
  S('gelisme', 'Gelişme', 'haber', 280, badge('YENİ GELİŞME', '#1D4ED8')),
  S('aciklama', 'Açıklama', 'haber', 280, badge('AÇIKLAMA', '#0F766E')),
  S('dogrulandi', 'Doğrulandı', 'haber', 280, (g) => {
    badge('DOĞRULANDI', '#16A34A', '#fff', { w: 280 })(g)
  }, 'teyit onay'),
  S('iddia', 'İddia', 'haber', 200, badge('İDDİA', '#F97316', '#fff', { w: 200 })),
  S('mikrofon', 'Mikrofon', 'haber', 100, (g) => {
    rr(g, 34, 8, 32, 52, 16)
    g.fillStyle = '#E5E7EB'
    g.fill()
    g.lineWidth = 4
    g.strokeStyle = '#374151'
    g.stroke()
    path(g, 'M24 44 Q24 74 50 74 Q76 74 76 44 M50 74 V90 M34 92 H66', null, '#E5E7EB', 6)
  }, 'röportaj'),
  S('kamera', 'Kamera', 'haber', 120, (g) => {
    rr(g, 8, 28, 74, 52, 10)
    g.fillStyle = '#1F2937'
    g.fill()
    path(g, 'M82 42 L112 28 V80 L82 66 Z', '#1F2937')
    g.beginPath()
    g.arc(30, 54, 12, 0, Math.PI * 2)
    g.fillStyle = '#60A5FA'
    g.fill()
    g.beginPath()
    g.arc(18, 36, 4, 0, Math.PI * 2)
    g.fillStyle = '#EF4444'
    g.fill()
  }, 'video çekim'),

  // SOSYAL
  S('abone-ol', 'Abone ol', 'sosyal', 280, (g) => {
    rr(g, 6, 20, 268, 60, 12)
    g.fillStyle = '#E31B23'
    g.fill()
    path(g, 'M30 38 L52 50 L30 62 Z', '#fff')
    label(g, 'ABONE OL', 160, 50, 190, 36, '#fff')
  }, 'subscribe'),
  S('takip-et', 'Takip et', 'sosyal', 260, (g) => {
    rr(g, 6, 20, 248, 60, 30)
    const gr = g.createLinearGradient(0, 0, 260, 0)
    gr.addColorStop(0, '#F59E0B')
    gr.addColorStop(0.5, '#EC4899')
    gr.addColorStop(1, '#8B5CF6')
    g.fillStyle = gr
    g.fill()
    path(g, 'M28 50 H52 M40 38 V62', null, '#fff', 6)
    label(g, 'TAKİP ET', 150, 50, 170, 34, '#fff')
  }, 'follow'),
  S('begen', 'Beğen', 'sosyal', 100, (g) => {
    g.beginPath()
    g.arc(50, 50, 46, 0, Math.PI * 2)
    g.fillStyle = '#E31B23'
    g.fill()
    path(g, 'M50 74 C24 56 20 42 28 34 C36 26 46 30 50 38 C54 30 64 26 72 34 C80 42 76 56 50 74 Z', '#fff')
  }, 'kalp like'),
  S('zil', 'Bildirim zili', 'sosyal', 100, (g) => {
    path(g, 'M50 12 C30 12 26 30 26 46 V62 L16 74 H84 L74 62 V46 C74 30 70 12 50 12 Z', '#FACC15', '#B45309', 4)
    g.beginPath()
    g.arc(50, 82, 9, 0, Math.PI * 2)
    g.fillStyle = '#B45309'
    g.fill()
    path(g, 'M10 30 Q6 44 12 56 M90 30 Q94 44 88 56', null, '#FACC15', 5)
  }, 'bildirim'),
  S('yorum-yap', 'Yorum yap', 'sosyal', 240, (g) => {
    path(g, 'M14 18 H226 Q236 18 236 28 V66 Q236 76 226 76 H70 L44 94 L48 76 H14 Q4 76 4 66 V28 Q4 18 14 18 Z', '#fff', '#111827', 4)
    label(g, 'Fikrin ne?', 120, 47, 200, 34, '#111827', BALOO)
  }, 'yorum'),
  S('paylas', 'Paylaş', 'sosyal', 100, (g) => {
    g.beginPath()
    g.arc(50, 50, 46, 0, Math.PI * 2)
    g.fillStyle = '#2563EB'
    g.fill()
    path(g, 'M30 54 V72 H70 V54 M50 64 V26 M36 40 L50 26 L64 40', null, '#fff', 7)
  }, 'share'),
  S('linke-tikla', 'Linke tıkla', 'sosyal', 280, (g) => {
    badge('DETAYLAR LİNKTE', '#111827', '#fff', { w: 280, border: '#E31B23' })(g)
  }, 'link bio'),
  S('kaydet', 'Kaydet', 'sosyal', 100, (g) => {
    path(g, 'M26 10 H74 V92 L50 72 L26 92 Z', '#FACC15', '#B45309', 4)
  }, 'yer imi bookmark'),

  // OK · İŞARET
  S('daire', 'Kırmızı daire', 'isaret', 140, (g) => {
    g.save()
    g.translate(70, 50)
    g.rotate(-0.08)
    g.beginPath()
    g.ellipse(0, 0, 62, 40, 0, 0.15, Math.PI * 2.05)
    g.lineWidth = 7
    g.strokeStyle = '#EF4444'
    g.lineCap = 'round'
    g.stroke()
    g.restore()
  }, 'vurgula işaretle'),
  S('ok-sag', 'Ok', 'isaret', 140, (g) => path(g, 'M8 50 Q60 20 112 46 M96 26 L118 48 L92 62', null, '#FACC15', 9), 'ok işaret'),
  S('ok-asagi', 'Aşağı ok', 'isaret', 80, (g) => path(g, 'M40 6 V80 M14 56 L40 88 L66 56', null, '#fff', 10)),
  S('unlem', 'Ünlem', 'isaret', 100, (g) => {
    path(g, 'M50 6 L96 88 H4 Z', '#FACC15', '#111', 5)
    path(g, 'M50 34 V62 M50 74 V76', null, '#111', 9)
  }, 'dikkat uyarı'),
  S('soru', 'Soru işareti', 'isaret', 80, (g) => {
    fitText(g, '?', BLACK, 80, 96)
    g.lineWidth = 8
    g.strokeStyle = '#111'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.strokeText('?', 40, 54)
    g.fillStyle = '#FACC15'
    g.fillText('?', 40, 54)
  }),
  S('dogru', 'Doğru', 'isaret', 100, (g) => {
    g.beginPath()
    g.arc(50, 50, 44, 0, Math.PI * 2)
    g.fillStyle = '#16A34A'
    g.fill()
    path(g, 'M28 52 L44 68 L74 34', null, '#fff', 10)
  }, 'tik onay'),
  S('yanlis', 'Yanlış', 'isaret', 100, (g) => {
    g.beginPath()
    g.arc(50, 50, 44, 0, Math.PI * 2)
    g.fillStyle = '#DC2626'
    g.fill()
    path(g, 'M32 32 L68 68 M68 32 L32 68', null, '#fff', 10)
  }, 'çarpı hata'),
  S('isik-patlama', 'Patlama', 'isaret', 120, (g) => {
    star(g, 60, 50, 50, 26, 12)
    g.fillStyle = '#FACC15'
    g.fill()
    g.lineWidth = 4
    g.strokeStyle = '#EA580C'
    g.stroke()
    label(g, 'WOW', 60, 52, 60, 26, '#B91C1C')
  }, 'vay'),

  // DUYGU
  S('gulen', 'Gülen yüz', 'duygu', 100, face('M33 38 a5 6 0 1 0 0.1 0 M67 38 a5 6 0 1 0 0.1 0', 'M28 58 Q50 82 72 58')),
  S('kahkaha', 'Kahkaha', 'duygu', 100, face('M26 40 Q34 32 42 40 M58 40 Q66 32 74 40', 'M26 56 Q50 90 74 56 Z', (g) => path(g, 'M28 58 Q50 86 72 58 Z', '#7F1D1D'))),
  S('saskin', 'Şaşkın', 'duygu', 100, face('M33 38 a6 8 0 1 0 0.1 0 M67 38 a6 8 0 1 0 0.1 0', 'M50 66 a9 11 0 1 0 0.1 0')),
  S('uzgun', 'Üzgün', 'duygu', 100, face('M33 40 a5 6 0 1 0 0.1 0 M67 40 a5 6 0 1 0 0.1 0', 'M30 72 Q50 54 70 72', (g) => path(g, 'M70 48 Q74 58 70 62 Q66 58 70 48 Z', '#60A5FA'))),
  S('sinirli', 'Sinirli', 'duygu', 100, face('M26 32 L42 40 M74 32 L58 40 M33 44 a4 4 0 1 0 0.1 0 M67 44 a4 4 0 1 0 0.1 0', 'M32 70 Q50 58 68 70'), 'kızgın'),
  S('dusunceli', 'Düşünceli', 'duygu', 100, face('M33 40 a5 6 0 1 0 0.1 0 M67 36 a5 6 0 1 0 0.1 0', 'M36 66 H62', (g) => path(g, 'M64 74 q12 -4 16 8 q-6 8 -16 4 Z', '#FDBA74', '#C2410C', 2)), 'hmm'),
  S('kalp-goz', 'Kalp gözlü', 'duygu', 100, face('', 'M28 58 Q50 82 72 58', (g) => {
    path(g, 'M33 46 C22 38 22 30 28 28 C31 26 33 28 33 31 C33 28 35 26 38 28 C44 30 44 38 33 46 Z', '#E31B23')
    path(g, 'M67 46 C56 38 56 30 62 28 C65 26 67 28 67 31 C67 28 69 26 72 28 C78 30 78 38 67 46 Z', '#E31B23')
  }), 'aşk sevgi'),
  S('alkis', 'Alkış', 'duygu', 110, (g) => {
    path(g, 'M40 92 C20 86 16 64 22 48 L34 20 C36 14 44 16 42 24 L38 40 L58 12 C62 6 70 10 66 18 L54 40 L72 20 C76 14 84 20 80 26 L62 50 L78 38 C84 34 88 42 84 46 L64 70 C58 80 50 94 40 92 Z', '#FDBA74', '#C2410C', 3)
    path(g, 'M86 10 L96 4 M92 24 L104 22 M78 4 L80 -4', null, '#FACC15', 4)
  }, 'tebrik'),

  // SPOR
  S('futbol-topu', 'Futbol topu', 'spor', 100, (g) => {
    g.beginPath()
    g.arc(50, 50, 44, 0, Math.PI * 2)
    g.fillStyle = '#fff'
    g.fill()
    g.lineWidth = 4
    g.strokeStyle = '#111'
    g.stroke()
    path(g, 'M50 34 L64 44 L59 61 L41 61 L36 44 Z', '#111')
    path(g, 'M50 34 V10 M64 44 L88 36 M59 61 L72 82 M41 61 L28 82 M36 44 L12 36', null, '#111', 3)
  }, 'maç gol'),
  S('gol', 'GOL!', 'spor', 220, (g) => {
    g.save()
    g.translate(110, 50)
    g.rotate(-0.08)
    fitText(g, 'GOL!', BLACK, 210, 80)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineWidth = 12
    g.strokeStyle = '#111'
    g.strokeText('GOL!', 0, 4)
    g.fillStyle = '#FACC15'
    g.fillText('GOL!', 0, 4)
    g.restore()
  }),
  S('kupa', 'Kupa', 'spor', 100, (g) => {
    path(g, 'M28 10 H72 V36 C72 56 60 64 50 64 C40 64 28 56 28 36 Z', '#FACC15', '#B45309', 4)
    path(g, 'M28 18 H12 C12 36 20 42 30 44 M72 18 H88 C88 36 80 42 70 44', null, '#FACC15', 6)
    path(g, 'M44 64 H56 V78 H66 V90 H34 V78 H44 Z', '#B45309')
  }, 'şampiyon'),
  S('skor', 'Skor tabelası', 'spor', 220, (g) => {
    rr(g, 6, 22, 208, 56, 10)
    g.fillStyle = '#111827'
    g.fill()
    rr(g, 82, 28, 56, 44, 8)
    g.fillStyle = '#FACC15'
    g.fill()
    label(g, '2 - 1', 110, 50, 50, 30, '#111')
    label(g, 'EV', 44, 50, 60, 26, '#fff')
    label(g, 'DEP', 176, 50, 60, 26, '#fff')
  }, 'sonuç'),
  S('duduk', 'Düdük', 'spor', 120, (g) => {
    path(g, 'M10 40 H58 A26 26 0 1 1 58 76 H40 Q30 76 26 66 L10 52 Z', '#9CA3AF', '#374151', 4)
    path(g, 'M58 40 V30 H78', null, '#374151', 5)
  }, 'hakem'),
  S('kirmizi-kart', 'Kırmızı kart', 'spor', 80, (g) => {
    g.save()
    g.translate(40, 50)
    g.rotate(0.15)
    rr(g, -24, -38, 48, 76, 6)
    g.fillStyle = '#DC2626'
    g.fill()
    g.restore()
  }, 'hakem ihraç'),

  // EKONOMİ
  S('yukselis', 'Yükseliş', 'ekonomi', 140, (g) => {
    path(g, 'M10 84 L46 52 L70 66 L120 18', null, '#16A34A', 9)
    path(g, 'M96 16 H124 V44', null, '#16A34A', 9)
  }, 'artış borsa'),
  S('dusus', 'Düşüş', 'ekonomi', 140, (g) => {
    path(g, 'M10 16 L46 48 L70 34 L120 82', null, '#DC2626', 9)
    path(g, 'M96 84 H124 V56', null, '#DC2626', 9)
  }, 'azalış'),
  S('lira', 'Türk lirası', 'ekonomi', 100, (g) => {
    g.beginPath()
    g.arc(50, 50, 44, 0, Math.PI * 2)
    g.fillStyle = '#FACC15'
    g.fill()
    g.lineWidth = 4
    g.strokeStyle = '#B45309'
    g.stroke()
    label(g, '₺', 50, 52, 60, 60, '#92400E', BLACK)
  }, 'para tl'),
  S('zam', 'Zam', 'ekonomi', 180, badge('ZAM', '#DC2626', '#fff', { w: 180, skew: true }), 'fiyat'),
  S('indirim', 'İndirim', 'ekonomi', 200, badge('İNDİRİM', '#16A34A', '#fff', { w: 200, skew: true }), 'ucuz'),
  S('altin', 'Altın', 'ekonomi', 130, (g) => {
    path(g, 'M20 70 L34 40 H96 L110 70 Z', '#FACC15', '#B45309', 4)
    path(g, 'M40 40 L48 24 H82 L90 40', '#FDE047', '#B45309', 4)
  }, 'külçe'),

  // HAVA
  S('gunes', 'Güneş', 'hava', 100, (g) => {
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6
      path(g, `M${50 + Math.cos(a) * 30} ${50 + Math.sin(a) * 30} L${50 + Math.cos(a) * 46} ${50 + Math.sin(a) * 46}`, null, '#F59E0B', 6)
    }
    g.beginPath()
    g.arc(50, 50, 24, 0, Math.PI * 2)
    g.fillStyle = '#FACC15'
    g.fill()
  }, 'sıcak güneşli'),
  S('yagmur', 'Yağmur', 'hava', 110, (g) => {
    path(g, 'M26 58 A18 18 0 0 1 30 22 A24 24 0 0 1 76 20 A18 18 0 0 1 86 58 Z', '#CBD5E1', '#64748B', 3)
    for (const x of [34, 54, 74]) path(g, `M${x} 68 L${x - 6} 88`, null, '#3B82F6', 6)
  }, 'sağanak bulut'),
  S('kar', 'Kar', 'hava', 100, (g) => {
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI) / 3
      path(g, `M${50 - Math.cos(a) * 42} ${50 - Math.sin(a) * 42} L${50 + Math.cos(a) * 42} ${50 + Math.sin(a) * 42}`, null, '#BAE6FD', 7)
    }
    g.beginPath()
    g.arc(50, 50, 8, 0, Math.PI * 2)
    g.fillStyle = '#E0F2FE'
    g.fill()
  }, 'soğuk kış'),
  S('simsek', 'Fırtına', 'hava', 80, (g) => path(g, 'M46 4 L14 56 H38 L28 96 L68 38 H44 L58 4 Z', '#FACC15', '#B45309', 3), 'yıldırım'),
  S('termometre', 'Sıcaklık', 'hava', 70, (g) => {
    rr(g, 24, 6, 22, 66, 11)
    g.fillStyle = '#F1F5F9'
    g.fill()
    g.lineWidth = 3
    g.strokeStyle = '#475569'
    g.stroke()
    g.beginPath()
    g.arc(35, 80, 16, 0, Math.PI * 2)
    g.fillStyle = '#DC2626'
    g.fill()
    rr(g, 30, 30, 10, 46, 5)
    g.fill()
  }, 'derece'),

  // KUTLAMA
  S('konfeti', 'Konfeti', 'kutlama', 140, (g) => {
    const cols = ['#EF4444', '#FACC15', '#22C55E', '#3B82F6', '#EC4899', '#A855F7']
    for (let i = 0; i < 26; i++) {
      const x = 8 + ((i * 37) % 124)
      const y = 8 + ((i * 53) % 84)
      g.save()
      g.translate(x, y)
      g.rotate(i)
      g.fillStyle = cols[i % cols.length]
      g.fillRect(-5, -2.5, 10, 5)
      g.restore()
    }
  }, 'parti'),
  S('yildizlar', 'Yıldızlar', 'kutlama', 120, (g) => {
    for (const [x, y, r] of [[30, 34, 22], [84, 24, 14], [78, 70, 18], [40, 80, 10]] as const) {
      star(g, x, y, r, r * 0.42, 4)
      g.fillStyle = '#FDE68A'
      g.fill()
    }
  }, 'parıltı ışıltı'),
  S('tebrikler', 'Tebrikler', 'kutlama', 280, (g) => {
    rr(g, 6, 22, 268, 56, 28)
    g.fillStyle = '#7C3AED'
    g.fill()
    label(g, 'Tebrikler!', 140, 50, 230, 40, '#fff', PRESET_FONT_FAMILY.pacifico)
  }),
  S('balon', 'Balon', 'kutlama', 80, (g) => {
    g.beginPath()
    g.ellipse(40, 38, 28, 34, 0, 0, Math.PI * 2)
    g.fillStyle = '#EF4444'
    g.fill()
    path(g, 'M36 72 L44 72 L40 78 Z', '#B91C1C')
    path(g, 'M40 78 Q34 88 42 98', null, '#E5E7EB', 2)
    g.beginPath()
    g.ellipse(30, 26, 6, 10, -0.5, 0, Math.PI * 2)
    g.fillStyle = 'rgba(255,255,255,0.5)'
    g.fill()
  }, 'doğum günü'),
  S('hediye', 'Hediye', 'kutlama', 100, (g) => {
    rr(g, 14, 40, 72, 52, 6)
    g.fillStyle = '#DC2626'
    g.fill()
    rr(g, 8, 30, 84, 16, 4)
    g.fill()
    g.fillStyle = '#FACC15'
    g.fillRect(44, 30, 12, 62)
    path(g, 'M50 30 C36 10 22 22 34 30 M50 30 C64 10 78 22 66 30', null, '#FACC15', 6)
  }, 'yılbaşı'),

  // YEREL · YAŞAM
  S('konum', 'Konum', 'yerel', 80, (g) => {
    path(g, 'M40 96 C40 96 8 58 8 36 A32 32 0 0 1 72 36 C72 58 40 96 40 96 Z', '#E31B23', '#7F1D1D', 3)
    g.beginPath()
    g.arc(40, 36, 12, 0, Math.PI * 2)
    g.fillStyle = '#fff'
    g.fill()
  }, 'pin harita yer'),
  S('duyuru', 'Duyuru', 'yerel', 120, (g) => {
    path(g, 'M14 40 H34 L84 14 V86 L34 60 H14 Z', '#F97316', '#7C2D12', 4)
    path(g, 'M34 60 L42 88 H54 L48 60', '#7C2D12')
    path(g, 'M96 36 Q104 50 96 64', null, '#F97316', 5)
  }, 'megafon ilan'),
  S('saat', 'Saat', 'yerel', 100, (g) => {
    g.beginPath()
    g.arc(50, 50, 44, 0, Math.PI * 2)
    g.fillStyle = '#fff'
    g.fill()
    g.lineWidth = 6
    g.strokeStyle = '#111827'
    g.stroke()
    path(g, 'M50 22 V50 L68 60', null, '#111827', 6)
  }, 'zaman'),
  S('takvim', 'Takvim', 'yerel', 100, (g) => {
    rr(g, 10, 16, 80, 76, 10)
    g.fillStyle = '#fff'
    g.fill()
    g.lineWidth = 4
    g.strokeStyle = '#111827'
    g.stroke()
    rr(g, 10, 16, 80, 22, 10)
    g.fillStyle = '#E31B23'
    g.fill()
    label(g, '8', 50, 66, 50, 40, '#111827')
  }, 'tarih etkinlik'),
  S('yemek', 'Yemek', 'yerel', 110, (g) => {
    path(g, 'M8 52 H102 A47 40 0 0 1 8 52 Z', '#F1F5F9', '#475569', 4)
    path(g, 'M34 40 Q30 28 36 18 M54 40 Q50 26 56 14 M74 40 Q70 28 76 18', null, '#CBD5E1', 4)
  }, 'tarif lezzet gastronomi'),
  S('kalp-sehir', 'Şehrimi seviyorum', 'yerel', 240, (g) => {
    rr(g, 6, 22, 228, 56, 12)
    g.fillStyle = '#fff'
    g.fill()
    path(g, 'M36 66 C18 54 16 44 22 38 C28 32 34 34 36 40 C38 34 44 32 50 38 C56 44 54 54 36 66 Z', '#E31B23')
    label(g, 'ŞEHRİMİ SEVİYORUM', 140, 50, 170, 28, '#111827', BEBAS)
  }),
]

const BY_ID = new Map(STICKERS.map((s) => [s.id, s]))
export const sticker = (id: string | null | undefined): Sticker | null => (id ? BY_ID.get(id) ?? null : null)
export const isStickerId = (v: unknown): v is string => typeof v === 'string' && BY_ID.has(v)

/** Çıkartmanın ekrandaki kutusu (yükseklik = size) */
export function stickerBox(s: Sticker, size: number): { w: number; h: number } {
  return { w: (s.w / 100) * size, h: size }
}

/** Çıkartmayı merkezi (cx, cy), yüksekliği size px olacak şekilde çizer. */
export function drawSticker(g: Ctx, id: string, o: { cx: number; cy: number; size: number; shadow?: boolean }): void {
  const s = sticker(id)
  if (!s) return
  const k = o.size / 100
  g.save()
  g.translate(o.cx - (s.w * k) / 2, o.cy - o.size / 2)
  g.scale(k, k)
  if (o.shadow !== false) {
    g.shadowColor = 'rgba(0,0,0,0.35)'
    g.shadowBlur = 6
    g.shadowOffsetY = 3
  }
  s.draw(g)
  g.restore()
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
}

/**
 * OTOMATİK ÇIKARTMA: haber videosunda konuya göre önerilen çıkartma (köşe rozeti).
 * Hassas haberde çıkartma yok (vefat, ağır asayiş, afet: neşeli simge yakışmaz).
 */
export function autoStickerFor(input: { categoryId?: string | null; breaking?: boolean; sensitive?: boolean; live?: boolean }): string | null {
  if (input.sensitive) return null
  if (input.breaking) return 'son-dakika'
  if (input.live) return 'canli'
  const c = String(input.categoryId ?? '').toLowerCase()
  if (/futbol|basketbol|voleybol|spor/.test(c)) return 'futbol-topu'
  if (/ekonomi|finans|borsa|piyasa|kripto/.test(c)) return 'yukselis'
  if (/meteoroloji|hava/.test(c)) return 'gunes'
  if (/etkinlik|festival|konser/.test(c)) return 'takvim'
  if (/gastronomi/.test(c)) return 'yemek'
  if (/magazin|muzik|kultur|sinema|dizi/.test(c)) return 'yildizlar'
  // yerel haberde otomatik konum iğnesi yok: yer adı taşımayan iğne amaçsızdı (9 Ara 2026); «Konum» şablonu yeri zaten gösterir
  return null
}
