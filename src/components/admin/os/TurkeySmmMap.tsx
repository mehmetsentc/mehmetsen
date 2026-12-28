'use client'

import { TURKEY_PROVINCE_PATHS } from '@/constants/turkeyProvincePaths'
import { TURKISH_PROVINCES } from '@/constants/cities'
import { cn } from '@/lib/utils'

type DotStatus = 'active' | 'warn' | 'down' | 'unknown'

const STATUS_FILL: Record<DotStatus, string> = {
  active: '#22c55e',
  warn: '#f59e0b',
  down: '#ef4444',
  unknown: '#94a3b8',
}

/** Reference style: white provinces, black borders, blue sea, grey neighbors. */
const SEA = 'rgb(var(--bg-muted))'
const NEIGHBOR = 'rgb(var(--border-default))'
const PROVINCE_FILL = 'rgb(var(--bg-card))'
const PROVINCE_ACTIVE = 'color-mix(in srgb, #22c55e 18%, rgb(var(--bg-card)))'
const PROVINCE_STROKE = 'rgb(var(--text-muted))'

function resolveStatus(slug: string, activeSlugs?: Set<string>, warnSlugs?: Set<string>): DotStatus {
  if (activeSlugs?.has(slug)) return 'active'
  if (warnSlugs?.has(slug)) return 'warn'
  return 'unknown'
}

export function TurkeySmmMap({
  activeSlugs,
  warnSlugs,
  className,
  showLegend = true,
  hrefFor = (slug: string) => `/admin/smm?city=${encodeURIComponent(slug)}`,
  legend,
  recentSlug,
  previousSlug,
  selectedSlug,
  onSelect,
}: {
  activeSlugs?: Set<string>
  /** Amber dots (e.g. connected account without enabled automation). */
  warnSlugs?: Set<string>
  className?: string
  showLegend?: boolean
  hrefFor?: (slug: string) => string
  /** Custom legend labels; default keeps the SMM agent wording. */
  legend?: { active: string; warn: string; unknown: string }
  /** İL AĞI: en son paylaşım yapılan il (kırmızı) */
  recentSlug?: string | null
  /** İL AĞI: ondan önceki il (turuncu) */
  previousSlug?: string | null
  /** seçili il (mavi çerçeve) */
  selectedSlug?: string | null
  /** verilirse il tıklanınca sayfa değişmez, bu çağrılır */
  onSelect?: (slug: string) => void
}) {
  const nameBySlug = new Map(TURKISH_PROVINCES.map((p) => [p.slug, p.name]))
  const activeCount = activeSlugs?.size ?? 0

  // Original paths use viewBox 0 0 1000 338 — pad for sea/neighbors
  const vb = '0 0 1000 380'

  return (
    <div
      className={cn(
        'relative w-full overflow-hidden rounded-xl border border-[rgb(var(--color-border))]',
        className
      )}
    >
      <svg
        viewBox={vb}
        className="h-auto w-full"
        role="img"
        aria-label="81 il Türkiye SMM canlı ağı haritası"
      >
        <defs>
          <filter id="smm-dot-glow" x="-120%" y="-120%" width="340%" height="340%">
            <feGaussianBlur stdDeviation="2.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Seas — Black / Aegean / Mediterranean / Marmara framing */}
        <rect x="0" y="0" width="1000" height="380" fill={SEA} />

        {/* Neighbor landmasses (schematic, non-interactive) */}
        <g aria-hidden fill={NEIGHBOR} stroke="rgb(var(--border-strong))" strokeWidth="0.6">
          {/* Greece / Balkans NW */}
          <path d="M0 40 L70 20 L95 80 L55 130 L0 150 Z" />
          {/* Bulgaria / Thrace north strip */}
          <path d="M70 0 L220 0 L200 35 L90 45 Z" />
          {/* Georgia / Armenia east */}
          <path d="M960 40 L1000 30 L1000 160 L940 150 L930 90 Z" />
          {/* Iran / SE */}
          <path d="M960 160 L1000 160 L1000 320 L940 280 Z" />
          {/* Syria / Iraq south-east */}
          <path d="M620 320 L1000 300 L1000 380 L600 380 Z" />
          {/* Cyprus */}
          <ellipse cx="520" cy="350" rx="28" ry="12" />
        </g>

        {/* Province layer centered vertically in padded canvas */}
        <g transform="translate(0 18)">
          {TURKEY_PROVINCE_PATHS.map((p) => {
            const status = resolveStatus(p.slug, activeSlugs, warnSlugs)
            const isActive = status === 'active'
            const label = nameBySlug.get(p.slug) ?? p.name
            return (
              <a key={p.slug} href={onSelect ? undefined : hrefFor(p.slug)} onClick={onSelect ? (e) => { e.preventDefault(); onSelect(p.slug) } : undefined}>
                <path
                  d={p.d}
                  fill={p.slug === recentSlug ? 'color-mix(in srgb, #ef4444 45%, rgb(var(--bg-card)))' : p.slug === previousSlug ? 'color-mix(in srgb, #f97316 35%, rgb(var(--bg-card)))' : p.slug === selectedSlug ? 'rgb(var(--border-strong))' : isActive ? PROVINCE_ACTIVE : PROVINCE_FILL}
                  stroke={p.slug === selectedSlug ? 'rgb(var(--color-brand))' : PROVINCE_STROKE}
                  strokeWidth={p.slug === selectedSlug ? 2 : 0.85}
                  strokeLinejoin="round"
                  className="cursor-pointer transition-[fill] duration-150 hover:fill-[rgb(var(--border-default))]"
                >
                  <title>{label}</title>
                </path>
              </a>
            )
          })}

          {TURKEY_PROVINCE_PATHS.map((p) => {
            const status = resolveStatus(p.slug, activeSlugs, warnSlugs)
            const label = nameBySlug.get(p.slug) ?? p.name
            return (
              <a key={`${p.slug}-dot`} href={onSelect ? undefined : hrefFor(p.slug)} onClick={onSelect ? (e) => { e.preventDefault(); onSelect(p.slug) } : undefined}>
                <g filter={status === 'active' ? 'url(#smm-dot-glow)' : undefined}>
                  {p.slug === recentSlug ? (
                    <circle cx={p.cx} cy={p.cy} r={4} fill="none" stroke="#dc2626" strokeWidth={1.2}>
                      <animate attributeName="r" values="3;9;3" dur="1.8s" repeatCount="indefinite" />
                      <animate attributeName="opacity" values="1;0;1" dur="1.8s" repeatCount="indefinite" />
                    </circle>
                  ) : null}
                  {status === 'active' ? (
                    <circle cx={p.cx} cy={p.cy} r={4.2} fill="rgba(34,197,94,0.4)" />
                  ) : null}
                  <circle
                    cx={p.cx}
                    cy={p.cy}
                    r={2.2}
                    fill={STATUS_FILL[status]}
                    stroke="rgb(var(--bg-card))"
                    strokeWidth={0.4}
                    className="cursor-pointer"
                  >
                    <title>{label}</title>
                  </circle>
                </g>
              </a>
            )
          })}
        </g>
      </svg>

      {showLegend && legend ? (
        <div className="flex flex-wrap items-center gap-3 border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]/80 px-3 py-2 text-[10px] text-[rgb(var(--color-muted))]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            {legend.active} ({activeCount})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            {legend.warn} ({warnSlugs?.size ?? 0})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-slate-400" />
            {legend.unknown}
          </span>
          {recentSlug ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-3 rounded-sm bg-red-300" />
              En son paylaşım: {nameBySlug.get(recentSlug) ?? recentSlug}
            </span>
          ) : null}
          {previousSlug ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-3 rounded-sm bg-orange-200" />
              Önceki: {nameBySlug.get(previousSlug) ?? previousSlug}
            </span>
          ) : null}
        </div>
      ) : showLegend ? (
        <div className="flex flex-wrap items-center gap-3 border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]/80 px-3 py-2 text-[10px] text-[rgb(var(--color-muted))]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(34,197,94,0.8)]" />
            Aktif ({activeCount})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            Uyarı
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-red-500" />
            Pasif
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-slate-400" />
            Seed bekleniyor
          </span>
        </div>
      ) : null}
    </div>
  )
}
