'use client'

/** MERCEK ekranlarının ortak küçük parçaları: durum etiketi, süzgeç satırı, gecikmeli arama. */
import { useEffect, useState, type ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, CircleDashed, XCircle } from 'lucide-react'
import { Pill, SearchInput, type Tone } from '@/components/media-studio/ui'
import { STATE_LABEL, type ContentState, type ResearchState } from '@/lib/mercek/config'
import { CLAIM_STATUS, stateTone, VERIFICATION } from './client'

type Old = 'ok' | 'bad' | 'warn' | 'mute'
const TONE: Record<Old, Tone> = { ok: 'ok', bad: 'err', warn: 'warn', mute: 'neutral' }
const ICON = { ok: CheckCircle2, bad: XCircle, warn: AlertTriangle, mute: CircleDashed }
/** Durum yalnız renkle anlatılmaz: her etikette simge ve metin birlikte durur. */
export const Mark = ({ tone, children, className }: { tone: Old; children: ReactNode; className?: string }) => <Pill tone={TONE[tone]} icon={ICON[tone]} className={className}>{children}</Pill>
export const StatePill = ({ state }: { state: ResearchState | ContentState }) => <Mark tone={stateTone(state)}>{STATE_LABEL[state]}</Mark>
export const ClaimPill = ({ status }: { status: string }) => { const v = CLAIM_STATUS[status] ?? ['Bilinmiyor', 'mute' as const]; return <Mark tone={v[1]}>{v[0]}</Mark> }
export const SourcePill = ({ verification }: { verification: string }) => { const v = VERIFICATION[verification] ?? ['Bilinmiyor', 'mute' as const]; return <Mark tone={v[1]}>{v[0]}</Mark> }

export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value)
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t) }, [value, ms])
  return v
}
export function Pick({ label, value, onChange, options, className }: { label: string; value: string; onChange: (v: string) => void; options: ReadonlyArray<readonly [string, string]>; className?: string }) {
  return <label className={className ?? 'block min-w-0'}><span className="st-label">{label}</span><select className="st-input" value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
}
/** Ara + iki seçim: Dosyalar, Videolar ve Yazılar aynı satırı kullanır. */
export function Filters({ q, setQ, placeholder, children }: { q: string; setQ: (v: string) => void; placeholder: string; children: ReactNode }) {
  return (
    <div role="search" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)]">
      <div className="sm:col-span-2 lg:col-span-1"><span className="st-label">Ara</span><SearchInput value={q} onChange={setQ} placeholder={placeholder} label="Ara" /></div>
      {children}
    </div>
  )
}
export const mmss = (ms: number) => { const s = Math.round(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` }
/** Türkçe karakterleri bozmadan arama. */
export const has = (hay: string, needle: string) => hay.toLocaleLowerCase('tr-TR').includes(needle.trim().toLocaleLowerCase('tr-TR'))
