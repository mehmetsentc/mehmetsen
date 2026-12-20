/**
 * GÖRSELLER ARASI GEÇİŞLER (20 Ara 2026, kullanıcı: «geçişleri profesyonel, farklı farklı, her kategoriye uygun olsun»).
 * Her kategori tasarımının kendi geçiş takımı var; videodaki görseller takımı sırayla kullanır, art arda aynı geçiş gelmez.
 * Kaza, vefat, yangın gibi ağır haberlerde yalnız yumuşak geçişler. Flaş / yanıp sönme yok. Saf modül.
 */
import { createCanvas, type Canvas, type SKRSContext2D } from '@napi-rs/canvas'

export type PhotoTransition = 'kay' | 'yukari' | 'yakin' | 'capraz' | 'kapi' | 'serit' | 'izgara' | 'iris' | 'ortu' | 'erime'

const SETS = {
  agir: ['erime', 'ortu'],
  haber: ['kay', 'capraz', 'yakin', 'kapi', 'yukari'],
  enerjik: ['capraz', 'yakin', 'serit', 'kay', 'kapi'],
  zarif: ['ortu', 'iris', 'yakin', 'yukari', 'erime'],
  modern: ['izgara', 'kay', 'serit', 'yakin', 'kapi'],
} as const satisfies Record<string, readonly PhotoTransition[]>
export type TransitionMood = keyof typeof SETS

const MOOD: Record<string, TransitionMood> = {
  ...Object.fromEntries(['kaza', 'yangin', 'sel', 'deprem', 'vefat', 'sanatci_vefat'].map((k) => [k, 'agir'])),
  ...Object.fromEntries(['spor', 'futbol', 'oyun', 'muzik', 'magazin', 'etkinlik', 'festival', 'transfer', 'teknik_direktor', 'mac_analizi', 'mac_sonucu', 'haftanin_maclari', 'puan_durumu', 'toplu_sonuclar', 'yorumcu', 'otomobil'].map((k) => [k, 'enerjik'])),
  ...Object.fromEntries(['kultur', 'sinema', 'dizi', 'yasam', 'yasam_hikaye', 'yasam_ev', 'yasam_moda', 'yasam_aile', 'astroloji', 'burc', 'gastronomi', 'din', 'turizm', 'turizm_deniz', 'turizm_ucus', 'cevre', 'tarim', 'hayvancilik', 'cerceve_galeri', 'cerceve_baski'].map((k) => [k, 'zarif'])),
  ...Object.fromEntries(['teknoloji', 'bilim', 'ekonomi', 'emlak', 'kariyer', 'saglik', 'egitim', 'turizm_sektor', 'meteoroloji'].map((k) => [k, 'modern'])),
}

export const transitionMood = (design: string | null | undefined, sensitive = false): TransitionMood => (sensitive ? 'agir' : MOOD[design ?? ''] ?? 'haber')
/** `i`: kaçıncı geçiş (0'dan) */
export const transitionFor = (design: string | null | undefined, i: number, sensitive = false): PhotoTransition => {
  const set = SETS[transitionMood(design, sensitive)]
  return set[i % set.length]!
}
/** geçiş süresi (sn); görselin kendi süresinin dörtte birini aşmaz */
export const transitionLen = (kind: PhotoTransition, shotSec: number) => Math.min(kind === 'erime' || kind === 'ortu' ? 0.9 : 0.65, shotSec / 4)

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const inOut = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2)
const out3 = (k: number) => 1 - (1 - k) ** 3

type Paint = (ctx: SKRSContext2D) => void
let layer: Canvas | null = null

/** `k`: 0 = yalnız eski görsel, 1 = yalnız yeni görsel. `w` × `h`: görsel alanı. */
export function drawTransition(ctx: SKRSContext2D, kind: PhotoTransition, k0: number, w: number, h: number, from: Paint, to: Paint): void {
  const k = clamp01(k0)
  if (k <= 0) return from(ctx)
  if (k >= 1) return to(ctx)
  const e = inOut(k)
  const at = (dx: number, dy: number, s: number, a: number, paint: Paint) => {
    ctx.save()
    ctx.globalAlpha *= a
    ctx.translate(w / 2 + dx, h / 2 + dy)
    ctx.scale(s, s)
    ctx.translate(-w / 2, -h / 2)
    paint(ctx)
    ctx.restore()
  }
  /** yeni görsel yalnız çizilen yolun içinde görünür */
  const through = (path: () => void, paint: Paint = to) => {
    ctx.save()
    ctx.beginPath()
    path()
    ctx.clip()
    paint(ctx)
    ctx.restore()
  }
  switch (kind) {
    // tam piksele yuvarlanır: iki görselin arasında kıl kadar boşluk kalmaz
    case 'kay': { // yeni görsel sağdan gelir, eskisi daha yavaş kayar (derinlik)
      const x = Math.round(w * (1 - e))
      at(-Math.floor((w - x) * 0.35), 0, 1, 1, from)
      return through(() => ctx.rect(x, 0, w, h), (c) => { c.translate(x, 0); to(c) })
    }
    case 'yukari': {
      const y = Math.round(h * (1 - e))
      at(0, -Math.floor((h - y) * 0.35), 1, 1, from)
      return through(() => ctx.rect(0, y, w, h), (c) => { c.translate(0, y); to(c) })
    }
    case 'yakin': // eski görselin içine dalınır, yenisi arkadan yerine oturur
      at(0, 0, 1.22 - 0.22 * out3(k), 1, to)
      return at(0, 0, 1 + 0.55 * k * k, 1 - inOut(clamp01(k * 1.25)), from)
    case 'capraz': { // eğik kenarla silinir
      from(ctx)
      const lean = h * 0.28, x = -lean + (w + 2 * lean) * e
      return through(() => { ctx.moveTo(-2 * lean, 0); ctx.lineTo(x + lean, 0); ctx.lineTo(x - lean, h); ctx.lineTo(-2 * lean, h); ctx.closePath() })
    }
    case 'kapi': // ortadan iki yana açılır
      from(ctx)
      return through(() => ctx.rect((w / 2) * (1 - e), 0, w * e, h), (c) => { c.translate(w / 2, h / 2); c.scale(1.12 - 0.12 * e, 1.12 - 0.12 * e); c.translate(-w / 2, -h / 2); to(c) })
    case 'serit': { // dikey şeritler sırayla iner
      from(ctx)
      const n = 6, sw = w / n
      return through(() => { for (let i = 0; i < n; i++) { const q = inOut(clamp01(k * 1.6 - (i / (n - 1)) * 0.6)); if (q > 0) ctx.rect(i * sw, i % 2 ? h * (1 - q) : 0, sw + 1, h * q) } })
    }
    case 'izgara': { // kareler köşeden köşeye büyür
      from(ctx)
      const nx = 6, ny = Math.max(1, Math.round((h / w) * nx)), cw = w / nx, ch = h / ny
      return through(() => { for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const q = inOut(clamp01(k * 2 - (x + y) / (nx + ny - 2))); if (q > 0) ctx.rect((x + 0.5) * cw - (cw * q) / 2 - 0.5, (y + 0.5) * ch - (ch * q) / 2 - 0.5, cw * q + 1, ch * q + 1) } })
    }
    case 'iris':
      from(ctx)
      return through(() => ctx.arc(w / 2, h * 0.42, Math.max(1, Math.hypot(w / 2, h * 0.6) * e), 0, Math.PI * 2))
    case 'ortu': { // yumuşak kenarlı silinme
      from(ctx)
      const H = ctx.canvas.height, W = ctx.canvas.width
      if (!layer || layer.width !== W || layer.height !== H) layer = createCanvas(W, H)
      const c = layer.getContext('2d')
      c.save()
      c.clearRect(0, 0, W, H)
      to(c)
      c.globalCompositeOperation = 'destination-in'
      const soft = w * 0.5, x = -soft + (w + soft) * e
      const g = c.createLinearGradient(x, 0, x + soft, 0)
      g.addColorStop(0, '#000')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      c.fillStyle = g
      c.fillRect(0, 0, W, H)
      c.restore()
      ctx.drawImage(layer, 0, 0)
      return
    }
    case 'erime':
      at(0, 0, 1 + 0.06 * k, 1, from)
      return at(0, 0, 1.08 - 0.08 * out3(k), e, to)
  }
}
