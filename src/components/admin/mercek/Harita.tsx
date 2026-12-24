'use client'

import { useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { ENTITY, type Entity, type LinkT, type Source } from './client'

const W = 900
const H = 560
/** Az kayıtta tuval küçülür; yazılar ekranda büyür. */
const canvas = (n: number) => (n <= 12 ? { w: 640, h: 420 } : { w: W, h: H })
const FILL: Record<string, string> = { PERSON: '#2563eb', INSTITUTION: '#0f766e', COMPANY: '#b45309', TENDER: '#7c3aed', EVENT: '#be123c', DOCUMENT: '#475569', STATEMENT: '#0369a1', OFFICE: '#4d7c0f' }

/** Kuvvet yerleşimi: başlangıç konumu sıraya bağlıdır, aynı dosya her açılışta aynı görünür. */
function layout(nodes: Entity[], links: LinkT[]): Map<string, { x: number; y: number }> {
  const p = nodes.map((_, i) => { const a = i * 2.39996; const r = 40 + 26 * Math.sqrt(i); return { x: W / 2 + r * Math.cos(a) * 1.5, y: H / 2 + r * Math.sin(a) } })
  const at = new Map(nodes.map((n, i) => [n.id, i]))
  for (let step = 0; step < 260; step++) {
    const cool = 1 - step / 260
    const d = p.map(() => ({ x: 0, y: 0 }))
    for (let i = 0; i < p.length; i++) for (let k = i + 1; k < p.length; k++) {
      const dx = p[i]!.x - p[k]!.x
      const dy = (p[i]!.y - p[k]!.y) * 1.7
      const q = Math.max(dx * dx + dy * dy, 60)
      const f = 15_000 / q
      const len = Math.sqrt(q)
      d[i]!.x += (dx / len) * f; d[i]!.y += (dy / len) * f; d[k]!.x -= (dx / len) * f; d[k]!.y -= (dy / len) * f
    }
    for (const l of links) {
      const a = at.get(l.from_id); const b = at.get(l.to_id)
      if (a === undefined || b === undefined) continue
      const dx = p[b]!.x - p[a]!.x; const dy = p[b]!.y - p[a]!.y
      const len = Math.max(Math.hypot(dx, dy), 1)
      const f = (len - 190) * 0.05
      d[a]!.x += (dx / len) * f; d[a]!.y += (dy / len) * f; d[b]!.x -= (dx / len) * f; d[b]!.y -= (dy / len) * f
    }
    p.forEach((n, i) => {
      const x = d[i]!.x + (W / 2 - n.x) * 0.012; const y = d[i]!.y + (H / 2 - n.y) * 0.018
      const len = Math.max(Math.hypot(x, y), 0.01); const s = Math.min(len, 22 * cool + 1) / len
      n.x = Math.min(W - 80, Math.max(80, n.x + x * s)); n.y = Math.min(H - 40, Math.max(34, n.y + y * s))
    })
  }
  // Sonuç tuvale yayılır: birkaç kayıtlık harita ortada küçük kalmaz.
  const { w, h } = canvas(nodes.length)
  const spread = (k: 'x' | 'y', from: number, to: number) => {
    const v = p.map((n) => n[k]); const min = Math.min(...v); const size = Math.max(...v) - min
    return (n: number) => (size < 1 ? (from + to) / 2 : from + ((n - min) / size) * (to - from))
  }
  const fx = spread('x', 90, w - 90); const fy = spread('y', 40, h - 50)
  return new Map(nodes.map((n, i) => [n.id, { x: fx(p[i]!.x), y: fy(p[i]!.y) }]))
}

export function Harita({ entities, links, sources, onLink }: { entities: Entity[]; links: LinkT[]; sources: Source[]; onLink?: (l: LinkT) => void }) {
  const [focus, setFocus] = useState<string | null>(null)
  const pos = useMemo(() => layout(entities, links), [entities, links])
  const size = canvas(entities.length)
  const near = useMemo(() => new Set(links.filter((l) => l.from_id === focus || l.to_id === focus).flatMap((l) => [l.from_id, l.to_id])), [focus, links])
  const srcName = (id: string | null) => sources.find((s) => s.id === id)?.name ?? 'kaynak yok'
  const name = (id: string) => entities.find((e) => e.id === id)?.name ?? ''
  if (!entities.length) return <p className="py-10 text-center text-sm text-[rgb(var(--color-muted))]">Haritada henüz kayıt yok.</p>
  return (
    <figure>
      <div className="overflow-x-auto rounded-xl border border-[rgb(var(--color-border))]">
        <svg viewBox={`0 0 ${size.w} ${size.h}`} className={cn('block w-full', entities.length > 12 ? 'min-w-[720px]' : 'min-w-[480px]')} role="group" aria-label={`İlişki haritası: ${entities.length} kayıt, ${links.length} bağlantı`} onClick={() => setFocus(null)}>
          {links.map((l) => {
            const a = pos.get(l.from_id); const b = pos.get(l.to_id)
            if (!a || !b) return null
            const dim = focus && l.from_id !== focus && l.to_id !== focus
            const text = `${l.label}${l.verified ? '' : ' (doğrulanmadı)'}`
            return (
              <g key={l.id} opacity={dim ? 0.12 : 1} className={onLink && 'cursor-pointer'} onClick={(e) => { e.stopPropagation(); onLink?.(l) }}>
                <title>{`${name(l.from_id)} → ${name(l.to_id)}: ${text}. Kaynak: ${srcName(l.source_id)}`}</title>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={14} />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={l.verified ? '#10b981' : '#f59e0b'} strokeWidth={l.verified ? 2 : 1.6} strokeDasharray={l.verified ? undefined : '6 5'} />
                <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 5} textAnchor="middle" fontSize={11} fill="rgb(var(--color-text))" stroke="rgb(var(--color-card))" strokeWidth={4} paintOrder="stroke">{text.length > 38 ? `${text.slice(0, 36)}…` : text}</text>
              </g>
            )
          })}
          {entities.map((e) => {
            const p = pos.get(e.id)!
            const on = focus === e.id
            return (
              <g key={e.id} transform={`translate(${p.x} ${p.y})`} opacity={focus && !on && !near.has(e.id) ? 0.2 : 1} role="button" tabIndex={0} aria-pressed={on} aria-label={`${ENTITY[e.type]}: ${e.name}`} className="cursor-pointer outline-none [&:focus-visible>circle]:stroke-[4]"
                onClick={(x) => { x.stopPropagation(); setFocus(on ? null : e.id) }} onKeyDown={(x) => { if (x.key === 'Enter' || x.key === ' ') { x.preventDefault(); setFocus(on ? null : e.id) } }}>
                <title>{`${ENTITY[e.type]}: ${e.name}${e.note ? `. ${e.note}` : ''}`}</title>
                <circle r={11} fill={FILL[e.type]} stroke="rgb(var(--color-text))" strokeWidth={on ? 3 : 0} />
                <text y={26} textAnchor="middle" fontSize={12.5} fontWeight={600} fill="rgb(var(--color-text))" stroke="rgb(var(--color-card))" strokeWidth={4} paintOrder="stroke">{e.name.length > 28 ? `${e.name.slice(0, 26)}…` : e.name}</text>
              </g>
            )
          })}
        </svg>
      </div>
      <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[rgb(var(--color-muted))]">
        {[...new Set(entities.map((e) => e.type))].map((t) => <span key={t} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: FILL[t] }} />{ENTITY[t]}</span>)}
        <span className="inline-flex items-center gap-1.5"><span className="w-5 border-t-2 border-emerald-500" />Doğrulandı</span>
        <span className={cn('inline-flex items-center gap-1.5')}><span className="w-5 border-t-2 border-dashed border-amber-500" />Doğrulanmadı; ilişki kanıtı değildir</span>
      </figcaption>
    </figure>
  )
}
