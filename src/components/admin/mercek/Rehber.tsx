'use client'

/** Yönlendirme şeridi: her ekranda sıradaki tek işi söyler ve oraya götürür. */
import { ArrowRight, Check, Compass } from 'lucide-react'
import { Button } from '@/components/media-studio/ui'
import type { Guide } from '@/lib/mercek/steps'

export function Rehber({ g, busy, onGo }: { g: Guide; busy?: boolean; onGo: (to: NonNullable<Guide['action']>['to']) => void }) {
  return (
    <section aria-label="Şimdi ne yapacaksınız" className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-[rgb(var(--st-info))] bg-[rgb(var(--st-info-soft))] p-4">
      <Compass className="hidden h-6 w-6 shrink-0 sm:block text-[rgb(var(--st-info))]" aria-hidden />
      <div className="min-w-0 flex-1 basis-72">
        <p className="text-[16px] font-semibold text-[rgb(var(--color-text))]"><span className="text-[rgb(var(--st-info))]">Şimdi: </span>{g.title}</p>
        <p className="st-text mt-0.5">{g.say}</p>
      </div>
      {g.action ? <Button variant="primary" icon={ArrowRight} busy={busy} onClick={() => onGo(g.action!.to)}>{g.action.label}</Button> : null}
    </section>
  )
}

/** Numaralı adım işareti; tamamlanınca onay işaretine döner. İsteğe bağlı adım numara almaz (`null`). */
export function StepMark({ no, done }: { no: number | null; done: boolean }) {
  return done
    ? <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[rgb(var(--st-ok-soft))] text-[rgb(var(--st-ok))]"><Check className="h-4 w-4" aria-label="Tamam" /></span>
    : <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-[rgb(var(--border-strong))] text-[13px] font-bold tabular-nums text-[rgb(var(--color-muted))]">{no ?? '–'}</span>
}

const ROAD = [['Malzeme', 'Metin, belge ya da bağlantı ekleyin'], ['Senaryo', 'Türü ve uzunluğu seçin, AI yazsın'], ['Stüdyo', 'Ses, görüntü, müzik ve geçişler tek tuşla'], ['Yayın kontrolü', 'Okuyun, onaylayın, videoyu üretin']] as const
/** Yeni dosyada bütün yol bir bakışta. */
export function Road() {
  return (
    <ol aria-label="Nasıl ilerler" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{ROAD.map(([name, say], i) => (
      <li key={name} aria-current={i === 0 ? 'step' : undefined} className="st-panel flex items-center gap-3 p-3.5"><StepMark no={i + 1} done={false} /><span className="min-w-0"><span className="block text-[15px] font-semibold text-[rgb(var(--color-text))]">{name}</span><span className="st-meta block">{say}</span></span></li>
    ))}</ol>
  )
}
