'use client'

/** Projeye göre müzik: yazılı tarif + videonun bölümleri → kendi müzik motorumuz (lib/edit/score.ts). */
import { useState } from 'react'
import { Music, RefreshCw, Trash2 } from 'lucide-react'
import { readPrompt, SCORE_MOOD_LABEL, SCORE_PROMPT_MAX, type Score } from '@/lib/edit/score'
import { Button, Field } from '../../ui'

const IDEAS = ['Sakin piyano, davulsuz', 'Gerilimli, sonda yükselsin', 'Hüzünlü keman, yavaş tempo', 'Enerjik, davullu']

export function ScorePanel({ score, grave, onMake, onRemove }: { score: Score | null; grave: boolean; onMake: (prompt: string, fresh: boolean) => void; onRemove: () => void }) {
  const [text, setText] = useState(score?.prompt ?? '')
  const plan = readPrompt(text)
  return (
    <section className="flex flex-col gap-3 border-b border-[rgb(var(--border-subtle))] pb-4">
      <Field label="Bu videoya müzik bestele" hint="Boş bırakırsanız haberin metnine göre bestelenir. Müzik videonun başından sonuna sürer, bölümlere göre yükselip alçalır. Ücretsiz ve telifsizdir.">
        <textarea rows={3} maxLength={SCORE_PROMPT_MAX} value={text} onChange={(e) => setText(e.target.value)} className="st-input" placeholder="İsterseniz nasıl olacağını yazın. Örnek: piyano ağırlıklı, gerilimli, davulsuz, sonda yükselsin" />
      </Field>
      {text.trim() ? (
        <p className="st-meta" role="status">
          {plan.understood.length ? `Anlaşılan: ${plan.understood.join(', ')}.` : 'Bu tarifte tanınan bir sözcük yok; müzik haberin metnine göre bestelenir. Ton, çalgı, tempo ya da davul yazabilirsiniz.'}
          {plan.missing.length ? ` Bu motorda yok: ${plan.missing.join(', ')}.` : ''}
        </p>
      ) : (
        <div className="flex flex-wrap gap-1.5">{IDEAS.map((x) => <button key={x} type="button" onClick={() => setText(x)} className="st-chip">{x}</button>)}</div>
      )}
      <Button variant="primary" icon={Music} onClick={() => onMake(text, !score)}>{text.trim() ? (score ? 'Bu tarifle yenile' : 'Bu tarifle bestele') : 'Habere göre bestele'}</Button>
      {score ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="st-meta w-full">Projede: {SCORE_MOOD_LABEL[score.mood].toLocaleLowerCase('tr')} müzik. Oynatınca duyulur.</p>
          <Button size="sm" icon={RefreshCw} onClick={() => onMake(text, true)}>Başka bir beste</Button>
          <Button size="sm" icon={Trash2} onClick={onRemove}>Kaldır</Button>
        </div>
      ) : grave ? <p className="st-meta">Ağır konu olduğu için tarif yazmazsanız sakin ve davulsuz bestelenir.</p> : null}
    </section>
  )
}
