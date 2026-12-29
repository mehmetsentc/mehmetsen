/** Video için kod ile çizilen kartlar (kapak, kronoloji, alıntı, grafik, harita) ve üstüne "Temsilî görsel" yazılan sahneler. Kartlar gerçek belge taklidi yapmaz. */
import 'server-only'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { ImageResponse } from 'next/og'
import { TURKEY_PROVINCE_PATHS } from '@/constants/turkeyProvincePaths'
import { mapView } from './visuals'

export type Card =
  | { kind: 'COVER'; label: string; title: string }
  | { kind: 'TIMELINE'; events: Array<{ date: string; title: string }>; active: number }
  | { kind: 'QUOTE'; quote: string; source: string }
  | { kind: 'DATES'; title: string; events: Array<{ date: string; title: string }> }
  | { kind: 'CHART'; title: string; bars: Array<{ label: string; value: string; n: number }> }
  | { kind: 'MAP'; title: string; places: Array<{ slug: string; name: string; district: string | null; cx: number; cy: number }> }
  | { kind: 'PHOTO'; src: string }
export const CARD_SIZE: Record<string, [number, number]> = { '9:16': [1080, 1920], '16:9': [1920, 1080], '1:1': [1080, 1080], '4:5': [1080, 1350] }

let fonts: Promise<Array<{ name: string; data: ArrayBuffer; weight: 500 | 800; style: 'normal' }>> | null = null
const loadFonts = () => (fonts ??= Promise.all(([['Inter-Medium.ttf', 500], ['Inter-ExtraBold.ttf', 800]] as const).map(async ([f, weight]) => {
  const b = await readFile(path.join(process.cwd(), 'public', 'fonts', f))
  return { name: 'Inter', data: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, weight, style: 'normal' as const }
})))

const INK = '#0E1524'
const PAPER = '#F3F5F9'
const DIM = '#8D9BB5'
const BLUE = '#4B8DFF'

const png = async (el: React.ReactElement, width: number, height: number) => Buffer.from(await new ImageResponse(el, { width, height, fonts: await loadFonts() }).arrayBuffer())

export async function renderCard(c: Card, aspect: string): Promise<Buffer> {
  const [width, height] = CARD_SIZE[aspect] ?? CARD_SIZE['9:16']!
  const u = Math.min(width, height) / 1080
  const tall = height > width
  const pad = 88 * u
  if (c.kind === 'PHOTO') return png((
    <div style={{ width, height, display: 'flex', fontFamily: 'Inter' }}>
      <img src={c.src} width={width} height={height} style={{ objectFit: 'cover' }} alt="" />
      <div style={{ position: 'absolute', left: pad, top: pad, display: 'flex', padding: `${12 * u}px ${22 * u}px`, borderRadius: 10 * u, background: 'rgba(10,14,22,0.78)', color: PAPER, fontSize: 32 * u, fontWeight: 800 }}>Temsilî görsel</div>
    </div>
  ), width, height)
  if (c.kind === 'MAP') return png(mapCard(c, width, height, u, pad), width, height)
  const heading = (title: string) => <div style={{ display: 'flex', fontSize: 60 * u, fontWeight: 800, lineHeight: 1.15, letterSpacing: -1 * u }}>{title}</div>
  const body = c.kind === 'COVER' ? (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 34 * u }}>
      <div style={{ display: 'flex', color: BLUE, fontSize: 38 * u, fontWeight: 800 }}>{c.label}</div>
      <div style={{ display: 'flex', fontSize: (c.title.length > 60 ? 84 : 108) * u, fontWeight: 800, lineHeight: 1.08, letterSpacing: -2 * u }}>{c.title}</div>
    </div>
  ) : c.kind === 'QUOTE' ? (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 40 * u, borderLeft: `${8 * u}px solid ${BLUE}`, paddingLeft: 44 * u }}>
      <div style={{ display: 'flex', fontSize: (c.quote.length > 160 ? 48 : 60) * u, fontWeight: 500, lineHeight: 1.34 }}>{`“${c.quote}”`}</div>
      <div style={{ display: 'flex', fontSize: 34 * u, color: DIM }}>{`Kaynak: ${c.source}`}</div>
    </div>
  ) : c.kind === 'CHART' ? (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 48 * u }}>
      {heading(c.title)}
      {c.bars.length === 1 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 * u }}>
          <div style={{ display: 'flex', fontSize: (c.bars[0]!.value.length > 14 ? 120 : 170) * u, fontWeight: 800, color: BLUE, letterSpacing: -4 * u, lineHeight: 1.05 }}>{c.bars[0]!.value}</div>
          <div style={{ display: 'flex', fontSize: 44 * u, color: DIM }}>{c.bars[0]!.label}</div>
        </div>
      ) : c.bars.map((b, i) => (
        <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 12 * u }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 40 * u }}><div style={{ display: 'flex', color: PAPER, fontWeight: 500 }}>{b.label}</div><div style={{ display: 'flex', fontWeight: 800 }}>{b.value}</div></div>
          <div style={{ display: 'flex', width: `${Math.max(1, (b.n / Math.max(...c.bars.map((x) => x.n), 1e-9)) * 100)}%`, height: (c.bars.length > 3 ? 40 : 64) * u, borderRadius: 6 * u, background: i === c.bars.length - 1 ? BLUE : '#3A4A68' }} />
        </div>
      ))}
    </div>
  ) : c.kind === 'DATES' ? (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 44 * u }}>
      {heading(c.title)}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 30 * u }}>
        {c.events.map((e, i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 6 * u, borderLeft: `${6 * u}px solid ${BLUE}`, paddingLeft: 32 * u }}>
            <div style={{ display: 'flex', fontSize: 34 * u, color: BLUE, fontWeight: 800 }}>{e.date}</div>
            <div style={{ display: 'flex', fontSize: 42 * u, lineHeight: 1.25, fontWeight: 500 }}>{e.title}</div>
          </div>
        ))}
      </div>
    </div>
  ) : (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 40 * u }}>
      {c.events.map((e, i) => (
        <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 8 * u, opacity: i === c.active ? 1 : i < c.active ? 0.5 : 0.18, borderLeft: `${6 * u}px solid ${i === c.active ? BLUE : '#33415C'}`, paddingLeft: 32 * u }}>
          <div style={{ display: 'flex', fontSize: 34 * u, color: i === c.active ? BLUE : DIM, fontWeight: 800 }}>{e.date}</div>
          <div style={{ display: 'flex', fontSize: 46 * u, lineHeight: 1.25, fontWeight: 500 }}>{e.title}</div>
        </div>
      ))}
    </div>
  )
  return png((
    <div style={{ width, height, display: 'flex', flexDirection: 'column', justifyContent: 'center', background: INK, color: PAPER, fontFamily: 'Inter', padding: `${pad}px ${pad}px ${tall ? 480 * u : pad * 2}px` }}>
      {body}
      <div style={{ position: 'absolute', left: pad, top: pad, display: 'flex', fontSize: 30 * u, fontWeight: 800, color: DIM }}>NaHaber MERCEK</div>
    </div>
  ), width, height)
}

const cyOf = (c: Extract<Card, { kind: 'MAP' }>, slug: string) => c.places.find((p) => p.slug === slug)!.cy
function mapCard(c: Extract<Card, { kind: 'MAP' }>, width: number, height: number, u: number, pad: number) {
  const slugs = c.places.map((p) => p.slug)
  const [x, y, w, h] = mapView(slugs, width / height)
  const k = width / w
  // Yalnız il sınırları bilinir: ilçe, ilin adıyla birlikte yazılır ve nokta konmaz. Yakın illerin etiketleri alt alta kaydırılır.
  const high = 70 * u
  const labels: Array<{ slug: string; name: string; x: number; y: number; w: number }> = []
  for (const s of [...new Set(slugs)].sort((a, b) => cyOf(c, a) - cyOf(c, b))) {
    const of = c.places.filter((p) => p.slug === s)
    const inner = [...new Set(of.map((p) => p.district).filter(Boolean))].join(', ')
    const name = inner ? `${inner} (${of[0]!.name})` : of[0]!.name
    const w = (name.length * 24 + 60) * u
    const at = { slug: s, name, x: (of[0]!.cx - x) * k, y: (of[0]!.cy - y) * k, w }
    for (const l of labels) if (Math.abs(l.x - at.x) < (l.w + w) / 2 && Math.abs(l.y - at.y) < high) at.y = l.y + high
    labels.push(at)
  }
  return (
    <div style={{ width, height, display: 'flex', background: INK, color: PAPER, fontFamily: 'Inter' }}>
      <svg width={width} height={height} viewBox={`${x} ${y} ${w} ${h}`} style={{ position: 'absolute', left: 0, top: 0 }}>
        {TURKEY_PROVINCE_PATHS.map((p) => <path key={p.slug} d={p.d} fill={slugs.includes(p.slug) ? BLUE : '#1E2A42'} stroke="#42526F" strokeWidth={1.6 * u / k} />)}
      </svg>
      {labels.map((p) => (
        <div key={p.slug} style={{ position: 'absolute', left: p.x - 450 * u, top: p.y - high / 2, width: 900 * u, display: 'flex', justifyContent: 'center' }}>
          <div style={{ display: 'flex', padding: `${10 * u}px ${22 * u}px`, borderRadius: 10 * u, background: 'rgba(10,14,22,0.86)', fontSize: 40 * u, fontWeight: 800 }}>{p.name}</div>
        </div>
      ))}
      <div style={{ position: 'absolute', left: pad, top: pad, display: 'flex', flexDirection: 'column', gap: 18 * u, maxWidth: width - pad * 2 }}>
        <div style={{ display: 'flex', fontSize: 30 * u, fontWeight: 800, color: DIM }}>NaHaber MERCEK</div>
        <div style={{ display: 'flex', alignSelf: 'flex-start', padding: `${8 * u}px ${18 * u}px`, marginLeft: -18 * u, borderRadius: 10 * u, background: 'rgba(14,21,36,0.85)', fontSize: 56 * u, fontWeight: 800, lineHeight: 1.15 }}>{c.title}</div>
      </div>
    </div>
  )
}
