/** Video için kod ile çizilen kartlar (kapak, kronoloji, alıntı). Yapay görsel üretilmez; kartlar gerçek belge taklidi yapmaz. */
import 'server-only'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { ImageResponse } from 'next/og'

export type Card =
  | { kind: 'COVER'; label: string; title: string }
  | { kind: 'TIMELINE'; events: Array<{ date: string; title: string }>; active: number }
  | { kind: 'QUOTE'; quote: string; source: string }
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

export async function renderCard(c: Card, aspect: string): Promise<Buffer> {
  const [width, height] = CARD_SIZE[aspect] ?? CARD_SIZE['9:16']!
  const u = Math.min(width, height) / 1080
  const tall = height > width
  const pad = 88 * u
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
  const res = new ImageResponse((
    <div style={{ width, height, display: 'flex', flexDirection: 'column', justifyContent: 'center', background: INK, color: PAPER, fontFamily: 'Inter', padding: `${pad}px ${pad}px ${tall ? 480 * u : pad * 2}px` }}>
      {body}
      <div style={{ position: 'absolute', left: pad, top: pad, display: 'flex', fontSize: 30 * u, fontWeight: 800, color: DIM }}>NaHaber MERCEK</div>
    </div>
  ), { width, height, fonts: await loadFonts() })
  return Buffer.from(await res.arrayBuffer())
}
