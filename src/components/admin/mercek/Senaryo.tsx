'use client'

import { Btn } from '@/components/admin/apiMerkezi/ui'
import { clock, editNotes, SHOT_LABEL, shotListText, timeScenes, type ShotKind } from '@/lib/mercek/shots'
import { cn } from '@/lib/utils'
import { saveAs, type ContentDetail } from './client'

const MUTED = 'text-[rgb(var(--color-muted))]'
const PART: Record<string, string> = { HOOK: 'Kanca', EXPLAIN: 'Olay', HISTORY: 'Arka plan', DOCUMENTS: 'Belgeler', CONTRADICTION: 'Çelişki', PUBLIC_INTEREST: 'Kamu yararı', CLOSING: 'Kapanış' }

/** Part part senaryo: ne söyleniyor, o sırada editör hangi görüntüyü ekleyecek, kurgu önerisi. */
export function ShotList({ c, sources }: { c: ContentDetail; sources: Array<{ id: string; name: string }> }) {
  const x = c.content
  const scenes = timeScenes(x.meta.scenes ?? [], c.duration?.ms ?? 0)
  if (!scenes.length) return null
  const total = scenes.reduce((n, s) => n + s.shots.length, 0)
  const part = (p: string) => PART[p] ?? p
  const source = (id: string) => sources.find((s) => s.id === id)?.name ?? null
  return (
    <section aria-label="Senaryo ve çekim listesi" className="space-y-3 border-t border-[rgb(var(--color-border))] pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h3 className="text-sm font-semibold">Senaryo ve çekim listesi</h3><p className={cn('text-xs', MUTED)}>{scenes.length} bölüm, {total} görüntü. Süreler {c.duration?.measured ? 'ses dosyasına' : 'tahmini okuma hızına'} göre.</p></div>
        {total ? <Btn onClick={() => saveAs(URL.createObjectURL(new Blob([shotListText(x.title, scenes, part, source)], { type: 'text/plain;charset=utf-8' })), 'cekim-listesi.txt')}>Listeyi indir</Btn> : null}
      </div>
      <ol className="space-y-3">{scenes.map((s, i) => {
        const notes = editNotes(s.scene)
        return (
          <li key={i} className="rounded-xl border border-[rgb(var(--color-border))] p-3 text-sm">
            <p className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="font-semibold">{i + 1}. {s.scene.title || part(s.scene.part)}</span><span className={cn('text-xs tabular-nums', MUTED)}>{clock(s.startMs)}–{clock(s.endMs)}</span></p>
            <p className="mt-1 leading-relaxed">{s.scene.text}</p>
            {s.shots.length ? <><h4 className="mt-3 text-xs font-semibold">Eklemeniz gerekenler</h4><ul className="mt-1 space-y-2">{s.shots.map((z, k) => {
              const src = z.source ? source(z.source) : null
              return <li key={k} className="flex gap-3"><span className={cn('w-9 shrink-0 tabular-nums', MUTED)}>{clock(z.startMs)}</span><span className="min-w-0"><span className="font-medium">{SHOT_LABEL[z.kind as ShotKind] ?? z.kind}:</span> {z.add}{z.find ? <span className={cn('block text-xs', MUTED)}>Nereden: {z.find}</span> : null}{src ? <span className={cn('block text-xs', MUTED)}>Malzemenizde: {src}</span> : null}</span></li>
            })}</ul></> : null}
            {notes.length ? <p className={cn('mt-3 text-xs', MUTED)}>Kurgu önerisi: {notes.map(([k, v]) => `${k}: ${v}`).join(' · ')}</p> : null}
          </li>
        )
      })}</ol>
    </section>
  )
}
