'use client'

/** Zaman çizelgesi: sahneler, başlıklar, anlatım ve müzik. Sahne sürüklenerek taşınır; medya sahneye bırakılır. */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Image as ImageIcon, Music2, Plus, Sparkles, Trash2, Type, Video } from 'lucide-react'
import { cn } from '@/lib/utils'
import { MAX_SCENES, MUSIC_LABEL, OUTRO_S } from '@/lib/story/storyProject'
import type { StoryStudio } from '@/components/admin/social/StoryStudioPro'
import { Button, IconButton } from '../../ui'
import { clock } from './parts'

const GAP = 3
function Row({ label, h, children }: { label: string; h: string; children: ReactNode }) {
  return (
    <div className={cn('flex', h)}>
      <div className="sticky left-0 z-10 flex w-[84px] shrink-0 items-center border-r border-[rgb(var(--border-subtle))] bg-[rgb(var(--color-card))] pl-4 text-[12px] font-semibold text-[rgb(var(--text-secondary))] max-sm:w-[72px] max-sm:pl-3">{label}</div>
      <div className="flex items-center pl-2" style={{ gap: GAP }}>{children}</div>
    </div>
  )
}

export function StoryTimeline({ S, onSelect }: { S: StoryStudio; onSelect: () => void }) {
  const { scenes, sel, cur, selIdx, timing, total, draft } = S
  const [drop, setDrop] = useState<string | null>(null)
  const active = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [sel])
  const px = (draft.targetMin === 1 ? 26 : draft.targetMin === 3 ? 12 : draft.targetMin === 5 ? 8 : 5) * S.zoom
  const w = (i: number) => Math.max(28, (timing[i]?.len ?? 2) * px - GAP)
  const tick = px >= 20 ? 5 : px >= 10 ? 10 : 30
  return (
    <>
      <div className="flex min-h-11 shrink-0 items-center gap-1 border-b border-[rgb(var(--border-subtle))] px-3">
        <Button size="sm" icon={Plus} disabled={scenes.length >= MAX_SCENES} onClick={S.addScene}>Sahne</Button>
        {cur ? (
          <>
            <IconButton icon={ChevronLeft} label="Seçili sahneyi sola taşı" disabled={selIdx <= 0} onClick={() => S.nudge(cur.id, -1)} />
            <IconButton icon={ChevronRight} label="Seçili sahneyi sağa taşı" disabled={selIdx >= scenes.length - 1} onClick={() => S.nudge(cur.id, 1)} />
            <IconButton icon={Trash2} label="Seçili sahneyi sil" onClick={() => S.deleteScene(cur.id)} />
          </>
        ) : null}
        <span className={cn('st-meta ml-2 truncate tabular-nums max-sm:hidden', total > S.maxSec && '!text-[rgb(var(--st-err))] font-semibold')}>{scenes.length} sahne · yaklaşık {clock(total)}, {total > S.maxSec ? `en fazla ${clock(S.maxSec)} olabilir` : `üst sınır ${clock(S.maxSec)}`}</span>
        <label className="ml-auto flex items-center gap-2 text-[13px] text-[rgb(var(--color-muted))]">
          <span className="max-sm:sr-only">Yakınlık</span>
          <input type="range" min={0.5} max={3} step={0.1} value={S.zoom} onChange={(e) => S.setZoom(Number(e.target.value))} className="st-range w-28 max-sm:w-20" />
        </label>
      </div>
      <div className="st-scroll min-h-0 flex-1 overflow-auto pb-1">
        {scenes.length ? (
          <div className="w-max min-w-full">
            <div className="flex h-5 pl-[92px] text-[12px] leading-5 tabular-nums text-[rgb(var(--color-muted))] max-sm:pl-20">
              {Array.from({ length: Math.ceil(total / tick) + 1 }, (_, i) => <span key={i} className="shrink-0 border-l border-[rgb(var(--border-default))] pl-1" style={{ width: tick * px }}>{clock(i * tick)}</span>)}
            </div>
            <Row label="Görüntü" h="h-[62px]">
              {scenes.map((s, i) => {
                const t = S.thumbOf(s.visual)
                const on = s.id === sel
                const Icon = s.visual.kind === 'ai' ? Sparkles : s.visual.kind === 'card' ? Type : S.assetOf(s.visual)?.kind === 'video' ? Video : ImageIcon
                const kind = s.visual.kind === 'ai' ? 'AI çizimi' : s.visual.kind === 'card' ? 'Metin kartı' : S.assetOf(s.visual)?.kind === 'video' ? 'Video' : 'Fotoğraf'
                return (
                  <button
                    key={s.id}
                    ref={on ? active : undefined}
                    type="button"
                    draggable
                    aria-pressed={on}
                    aria-label={`Sahne ${i + 1}, ${kind}: ${s.text}`}
                    title={s.text}
                    onClick={() => (onSelect(), S.setSel(s.id))}
                    onDragStart={(e) => (e.dataTransfer.setData('text/plain', s.id), S.setDrag({ kind: 'scene', id: s.id }))}
                    onDragEnd={() => (S.setDrag(null), setDrop(null))}
                    onDragOver={(e) => S.drag && (e.preventDefault(), setDrop(s.id))}
                    onDragLeave={() => setDrop(null)}
                    onDrop={(e) => {
                      e.preventDefault()
                      if (S.drag?.kind === 'asset') S.assignAsset(s.id, S.drag.id)
                      else if (S.drag) S.moveScene(S.drag.id, s.id)
                      S.setDrag(null)
                      setDrop(null)
                    }}
                    className={cn('relative h-14 shrink-0 overflow-hidden rounded-md bg-[rgb(var(--st-navy))] text-left text-white', on ? 'ring-2 ring-inset ring-[rgb(var(--color-brand))]' : '', drop === s.id && 'opacity-60')}
                    style={{ width: w(i) }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {t ? <img src={t} alt="" draggable={false} className={cn('absolute inset-0 h-full w-full object-cover', on && 'p-[2px] rounded-md')} /> : null}
                    <span className="absolute left-1 top-1 flex items-center gap-1 rounded bg-black/70 px-1 text-[12px] font-bold leading-[18px] tabular-nums"><Icon className="h-3 w-3" aria-hidden="true" />{i + 1}</span>
                  </button>
                )
              })}
              <span className="flex h-14 shrink-0 items-center justify-center overflow-hidden rounded-md bg-[rgb(var(--st-navy))] px-1 text-[12px] font-semibold text-white" style={{ width: Math.max(84, OUTRO_S * px) }} title="Her video nahaber.com kapanışıyla biter">nahaber.com</span>
            </Row>
            <Row label="Başlık" h="h-7">
              {scenes.map((s, i) => {
                const t = s.headline || s.label
                return <span key={s.id} className="shrink-0" style={{ width: w(i) }}>{t ? <span title={t} className="block truncate rounded-md bg-[rgb(var(--st-warn-soft))] px-1.5 text-[12px] font-semibold leading-6 text-[rgb(var(--st-warn))]">{t}</span> : null}</span>
              })}
            </Row>
            <Row label="Anlatım" h="h-7">
              {scenes.map((s, i) => <span key={s.id} title={s.text} className="block shrink-0 truncate rounded-md bg-[rgb(var(--st-info-soft))] px-1.5 text-[12px] leading-6 text-[rgb(var(--st-info))]" style={{ width: w(i) }}>{s.text}</span>)}
            </Row>
            <Row label="Müzik" h="h-7">
              <span className="flex h-6 items-center gap-1.5 rounded-md bg-[rgb(var(--color-surface))] px-2 text-[12px] text-[rgb(var(--text-secondary))]" style={{ width: scenes.reduce((a, _, i) => a + w(i) + GAP, 0) + Math.max(84, OUTRO_S * px) }}>
                <Music2 className="h-3.5 w-3.5" aria-hidden="true" /> {draft.music === 'none' ? 'Müzik yok' : `${MUSIC_LABEL[draft.music]} · konuşurken kısılır`}
              </span>
            </Row>
          </div>
        ) : (
          <p className="st-meta px-4 py-6">Sahneler hazırlanınca burada sıralanır.</p>
        )}
      </div>
    </>
  )
}
