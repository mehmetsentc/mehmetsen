'use client'

/** GELİŞME HABERİ planı: her gelişmenin saati ve okunacak metni; editör düzeltir, video bu metinle üretilir. */
import { ArrowDownUp, Newspaper, Sparkles } from 'lucide-react'
import { DEVELOPMENT_EDIT_MAX, developmentCue, inTimeOrder, tidyClock } from '@/lib/reels/developmentStory'
import { Button, Note } from '../../ui'
import { KindThumb } from '../../ui/kind'

import type { ReelsCtl } from './types'

export function DevelopmentPlanPanel({ c }: { c: ReelsCtl }) {
  const d = c.dev
  const segs = c.selected.map((n) => d.segments[n.newsId])
  const complete = segs.length >= 2 && segs.every(Boolean)
  const writing = c.busy === 'write'
  return (
    <div className="st-scroll min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant={complete ? 'ghost' : 'primary'} icon={Sparkles} busy={writing} disabled={!!c.busy || c.selected.length < 2} onClick={d.write}>{writing ? 'Metin yazılıyor' : complete ? 'AI yeniden yazsın' : 'Gelişme metnini hazırla'}</Button>
        {inTimeOrder(c.selected, d.clockOf) ? null : <Button size="sm" variant="ghost" icon={ArrowDownUp} disabled={!!c.busy} onClick={d.sort}>Saate göre sırala</Button>}
      </div>
      {complete && d.source === 'rules' ? <Note tone="warn">Yapay zekâ yanıt vermedi; metinler haberlerin özetinden alındı. Okuyup düzeltin ya da yeniden yazdırın.</Note> : null}
      {segs.some(Boolean) && !complete ? <Note tone="warn">Sonradan eklenen haberin metni yok. Metni yeniden hazırlayın.</Note> : null}
      <ol className="space-y-2" aria-label="Gelişme akışı">
        {c.selected.map((n, i) => {
          const s = d.segments[n.newsId]
          const cue = complete ? developmentCue(segs as NonNullable<(typeof segs)[number]>[], i) : ''
          const badTime = !!s?.time && !tidyClock(s.time)
          return (
            <li key={n.newsId} className="st-inset flex gap-3 p-2.5">
              <KindThumb src={n.imageUrl} label={`${i + 1}`} icon={Newspaper} color="blue" compact className="h-[72px] w-[104px] shrink-0 rounded-md max-sm:hidden" />
              <div className="min-w-0 flex-1">
                <div className="flex items-start gap-2">
                  <p className="st-h3 min-w-0 flex-1">{i + 1}. {n.title}</p>
                  {s ? (
                    <input
                      aria-label={`${i + 1}. gelişmenin saati`}
                      aria-invalid={badTime}
                      value={s.time}
                      maxLength={5}
                      placeholder="Saat yok"
                      disabled={!!c.busy}
                      onChange={(e) => d.edit(n.newsId, { time: e.target.value, kind: 'olay' })}
                      onBlur={(e) => tidyClock(e.target.value) && d.edit(n.newsId, { time: tidyClock(e.target.value) })}
                      className="st-input !w-[92px] shrink-0 text-center tabular-nums"
                    />
                  ) : <span className="st-meta shrink-0 tabular-nums">{d.clockOf(n).time.replace('.', ':')}</span>}
                </div>
                {s ? (
                  <>
                    <textarea aria-label={`${i + 1}. gelişmenin metni`} value={s.text} rows={4} maxLength={DEVELOPMENT_EDIT_MAX} disabled={!!c.busy} onChange={(e) => d.edit(n.newsId, { text: e.target.value })} className="st-input mt-1.5 !h-auto w-full py-2 leading-relaxed" />
                    <p className="st-meta mt-1">{badTime ? 'Saati 14.20 gibi yazın' : cue ? `Okunan giriş: “${cue}”` : s.time ? 'Önceki gelişmeyle aynı dakika; saat yinelenmez' : 'Saat bilinmiyor; söylenmez'}</p>
                  </>
                ) : <p className="st-meta mt-1">{writing ? 'Metni yazılıyor' : 'Metni henüz yazılmadı'}</p>}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
