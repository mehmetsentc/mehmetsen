'use client'

/** SAHNE PLANI (telefon) — zaman çizelgesi bilmeden: sırası, metni ve süresiyle sahneler. Dokununca sahne ayrıntısı açılır. */
import { ChevronDown, ChevronRight, ChevronUp, Layers, Plus } from 'lucide-react'
import type { StoryStudio } from '@/components/admin/social/StoryStudioPro'
import { cn } from '@/lib/utils'
import { MAX_SCENES } from '@/lib/story/storyProject'
import { IconButton } from '../../ui'

export function ScenePlan({ S, onOpen, onLayers }: { S: StoryStudio; onOpen: () => void; onLayers: () => void }) {
  return (
    <>
      <div className="flex min-h-12 shrink-0 items-center gap-1 border-b border-[rgb(var(--border-subtle))] pl-4 pr-1">
        <h2 className="min-w-0 flex-1 truncate text-[16px] font-semibold">Sahne planı</h2>
        {S.cur ? (
          <>
            <IconButton icon={ChevronUp} label="Seçili sahneyi öne al" disabled={S.selIdx <= 0} onClick={() => S.nudge(S.cur!.id, -1)} />
            <IconButton icon={ChevronDown} label="Seçili sahneyi sona al" disabled={S.selIdx >= S.scenes.length - 1} onClick={() => S.nudge(S.cur!.id, 1)} />
          </>
        ) : null}
        <IconButton icon={Plus} label="Sahne ekle" disabled={S.scenes.length >= MAX_SCENES} onClick={S.addScene} />
        <IconButton icon={Layers} label="Profesyonel düzen: katmanlar" onClick={onLayers} />
      </div>
      <ol className="st-scroll min-h-0 flex-1 overflow-y-auto">
        {S.scenes.map((s, i) => (
          <li key={s.id} className="border-b border-[rgb(var(--border-subtle))] last:border-b-0">
            <button type="button" aria-pressed={s.id === S.sel} onClick={() => (S.setSel(s.id), onOpen())} className={cn('flex min-h-[56px] w-full items-center gap-3 px-4 py-2 text-left', s.id === S.sel && 'bg-[rgb(var(--color-surface))]')}>
              <span className="w-6 shrink-0 text-[14px] font-semibold tabular-nums text-[rgb(var(--color-muted))]">{String(i + 1).padStart(2, '0')}</span>
              <span className="min-w-0 flex-1"><span className="block truncate text-[15px]">{s.headline || s.text || 'Boş sahne'}</span><span className="block text-[13px] text-[rgb(var(--color-muted))]">yaklaşık {Math.max(1, Math.round(S.timing[i]?.len ?? 0))} sn</span></span>
              <ChevronRight className="h-5 w-5 shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" />
            </button>
          </li>
        ))}
        {S.scenes.length ? null : <li className="px-4 py-6 text-[14px] text-[rgb(var(--color-muted))]">Sahneler hazırlanınca burada sıralanır.</li>}
      </ol>
    </>
  )
}
