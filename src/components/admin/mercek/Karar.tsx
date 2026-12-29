'use client'

/** İddia kararı ve kanıt listesi: Kontrol ekranı ile dosya masası aynı parçaları kullanır (Master Talimat s.57–58). */
import { useEffect, useState } from 'react'
import { Check as CheckMark, RotateCcw, Scale, XCircle } from 'lucide-react'
import { date } from '@/components/admin/apiMerkezi/client'
import { Field, Pill } from '@/components/media-studio/ui'
import { Fact, ReasonButton } from '@/components/media-studio/ui/Columns'
import { claimCode, evidenceOf, independentCount, rootsOf, sourceCode, tierOf } from '@/lib/mercek/evidence'
import { cn } from '@/lib/utils'
import { api, CLAIM_KIND, CLAIM_STATUS, type Claim, type Detail } from './client'
import { ClaimPill, SourcePill } from './ortak'

const READABLE = ['READ', 'QUOTE_OK', 'CONFIRMED']
/** İddianın kanıtları: ilişki, kök ve okunma durumu birlikte. Karar yazmaz. */
export function EvidenceList({ c, d, onSource }: { c: Claim; d: Detail; onSource: (id: string) => void }) {
  const list = evidenceOf(c, d.sources, d.notes)
  const roots = rootsOf(d.sources)
  const n = independentCount(c.source_ids, roots)
  const near = d.notes.filter((x) => x.kind === 'CONTRADICTION' && !x.resolved && !list.some((e) => e.noteId === x.id) && x.source_ids.some((i) => c.source_ids.includes(i)))
  return (
    <div className="space-y-2">
      {list.length ? <ul className="space-y-2">{list.map((e, i) => {
        const s = d.sources.find((x) => x.id === e.sourceId)!
        return (
          <li key={`${e.sourceId}${i}`}><button type="button" onClick={() => onSource(s.id)} className="st-row !items-start">
            <span className="min-w-0 flex-1"><span className="block font-semibold text-[rgb(var(--color-text))]">{sourceCode(d.sources, s.id)} • {s.name}</span>
              <span className="st-meta mt-0.5 block">{e.relation === 'CONTRADICTS' ? 'Çelişiyor' : 'İddiaya bağlı'} • {tierOf(s.kind)}{s.location && !s.location.startsWith('haber:') ? ` • ${s.location}` : ''}{s.publishedAt ? ` • ${date(s.publishedAt)}` : ''}</span>
              {e.independent ? null : <span className="st-meta block">Bağımsız kaynak değil; kökü {sourceCode(d.sources, e.root)}</span>}</span>
            <span className="flex shrink-0 flex-col items-end gap-1">{e.relation === 'CONTRADICTS' ? <Pill tone="err" icon={XCircle}>Çelişiyor</Pill> : null}<SourcePill verification={s.verification} /></span>
          </button></li>
        )
      })}</ul> : <Fact label="Kanıt" tone="warn">Bu iddiaya kaynak bağlı değil</Fact>}
      {list.length ? <p className="st-meta">Birbirinden bağımsız {n} kaynak bağlı.</p> : null}
      {near.map((x) => <Fact key={x.id} label="Aynı kaynaklarda çelişki kaydı" tone="warn">{x.body}</Fact>)}
    </div>
  )
}

const CHOICES = [['VERIFIED', 'Doğrulandı', CheckMark], ['DISPUTED', 'Tartışmalı', Scale], ['REFUTED', 'Çürütüldü', XCircle], ['UNVERIFIED', 'Yeniden incelemeye al', RotateCcw]] as const
/** Gerekçesiz karar kaydedilmez; «Doğrulandı» için okunmuş kaynak gerekir. Kararı yalnız yetkili editör verir. */
export function Decision({ c, d, can, busy, run }: { c: Claim; d: Detail; can: boolean; busy: boolean; run: (f: () => Promise<unknown>, done?: string) => Promise<boolean> }) {
  const [note, setNote] = useState('')
  const [to, setTo] = useState<string | null>(null)
  useEffect(() => { setNote(''); setTo(null) }, [c.id])
  const readable = c.source_ids.some((i) => READABLE.includes(d.sources.find((s) => s.id === i)?.verification ?? ''))
  const reason = !can ? 'Karar yetkisi editördedir.' : !to ? 'Bir karar seçin.' : to === c.status ? 'İddia zaten bu durumda.' : to === 'VERIFIED' && !readable ? 'Okunmuş kaynağı olmayan iddia doğrulanamaz.' : !note.trim() ? 'Gerekçe yazın.' : null
  const past = d.history.filter((h) => h.action === 'claim.review' && h.resource_id === c.id && h.detail?.from !== h.detail?.to)
  return (
    <div className="space-y-3">
      <Field label="Gerekçe zorunlu"><textarea rows={4} maxLength={500} disabled={!can} className="st-input" placeholder="Eksik kanıtı veya çelişkiyi açıklayın." value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <div role="radiogroup" aria-label="Karar" className="space-y-2">{CHOICES.filter(([k]) => k !== 'UNVERIFIED' || c.status !== 'UNVERIFIED').map(([k, t, Icon]) => (
        <button key={k} type="button" role="radio" aria-checked={to === k} disabled={!can} onClick={() => setTo(k)} className={cn('st-row !min-h-11 disabled:cursor-not-allowed', k === 'REFUTED' && '!border-transparent !bg-[rgb(var(--st-err-soft))] !text-[rgb(var(--st-err))]', k === 'REFUTED' && to === k && '!border-[rgb(var(--st-err))] font-bold', to === k && 'font-bold')}><Icon className="h-4 w-4 shrink-0" aria-hidden /><span>{t}</span></button>
      ))}</div>
      <ReasonButton variant="primary" busy={busy} reason={reason} onClick={async () => { if (await run(() => api('PATCH', `claims/${c.id}`, { status: to, note: note.trim() }), 'Karar kaydedildi')) { setNote(''); setTo(null) } }}>Kararı kaydet</ReasonButton>
      <div><h3 className="st-h3">Durum geçmişi</h3>
        {past.length ? <ol className="mt-2 space-y-2">{past.map((h, i) => <li key={i} className="st-meta"><span className="font-semibold text-[rgb(var(--color-text))]">{CLAIM_STATUS[String(h.detail?.from)]?.[0] ?? '—'} → {CLAIM_STATUS[String(h.detail?.to)]?.[0] ?? '—'}</span> • {date(h.created_at)}{h.detail?.note ? <span className="block">{String(h.detail.note)}</span> : null}</li>)}</ol> : <p className="st-meta mt-1">{c.reviewed_by ? `Editör kararı var; ayrıntısı son 40 işlem arasında değil.${c.note ? ` Not: ${c.note}` : ''}` : 'Editör kararı yok. AI sonucu karar sayılmaz.'}</p>}
      </div>
    </div>
  )
}
export const ClaimHead = ({ c, d }: { c: Claim; d: Detail }) => (
  <div className="space-y-2"><p className="text-[16px] font-semibold leading-6 text-[rgb(var(--color-text))]">{c.text}</p><p className="flex flex-wrap items-center gap-2"><ClaimPill status={c.status} /><span className="st-meta">{claimCode(d.claims, c.id)} • {CLAIM_KIND[c.kind]}{c.main ? ' • ana iddia' : ''} • {c.origin === 'AI' ? 'AI çıkardı' : 'editör ekledi'}</span></p></div>
)
