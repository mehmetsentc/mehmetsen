/** Geçişin tarayıcıdaki yaklaşık görünümü (dışa aktarmada gerçeği ffmpeg xfade çizer). `p`: 0 eski görüntü, 1 yeni görüntü. */
import type { Transition } from './editProject'

type Css = { opacity?: number; transform?: string; clipPath?: string; maskImage?: string; WebkitMaskImage?: string; filter?: string }
export interface TransitionLook { /** üstte duran eski görüntü */ out: Css; /** alttaki yeni görüntü */ in: Css; /** ikisinin üstündeki düz renk */ flash?: { color: string; opacity: number } }

const mask = (m: string): Css => ({ maskImage: m, WebkitMaskImage: m })
export function transitionLook(t: Transition, p: number): TransitionLook | null {
  const q = 1 - p
  const pct = (n: number) => `${(n * 100).toFixed(2)}%`
  const slide = (axis: 'X' | 'Y', dir: number): TransitionLook => ({ out: { transform: `translate${axis}(${pct(dir * p)})` }, in: { transform: `translate${axis}(${pct(-dir * q)})` } })
  const dip = (color: string): TransitionLook => ({ out: { opacity: p < 0.5 ? 1 : 0 }, in: {}, flash: { color, opacity: 1 - Math.abs(2 * p - 1) } })
  switch (t) {
    case 'none': return null
    case 'slideleft': return slide('X', -1)
    case 'slideright': return slide('X', 1)
    case 'slideup': return slide('Y', -1)
    case 'wipeleft': return { out: { clipPath: `inset(0 ${pct(p)} 0 0)` }, in: {} }
    case 'smoothleft': return { out: mask(`linear-gradient(to right, #000 ${pct(q * 1.3 - 0.3)}, transparent ${pct(q * 1.3)})`), in: {} }
    case 'circleopen': return { out: mask(`radial-gradient(circle, transparent ${pct(p)}, #000 ${pct(p + 0.08)})`), in: {} }
    case 'radial': return { out: mask(`conic-gradient(transparent ${pct(p)}, #000 ${pct(p)})`), in: {} }
    case 'zoomin': return { out: { opacity: q, transform: `scale(${(1 + p).toFixed(3)})` }, in: {} }
    case 'hblur': return { out: { opacity: q, filter: `blur(${(p * 14).toFixed(1)}px)` }, in: { filter: `blur(${(q * 14).toFixed(1)}px)` } }
    case 'fadeblack': return dip('#000')
    case 'fadewhite': return dip('#fff')
    default: return { out: { opacity: q }, in: {} }
  }
}
