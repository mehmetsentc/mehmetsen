'use client'

/** Kontrol: kuyruk · seçili iddia ve kanıtları · gerekçeli editör kararı (Master Talimat s.57). */
import Link from 'next/link'
import { useState } from 'react'
import { ArrowRight, CheckCircle2, SlidersHorizontal } from 'lucide-react'
import { Load, useAction } from '@/components/admin/apiMerkezi/ui'
import { Button, btn, EmptyState, SearchInput, Toggle } from '@/components/media-studio/ui'
import { Column, Columns, Fact } from '@/components/media-studio/ui/Columns'
import { claimCode } from '@/lib/mercek/evidence'
import { researchHref, useMercek, VERIFICATION, type ContentItem, type Detail, type Status } from './client'
import { ClaimHead, Decision, EvidenceList } from './Karar'
import { SourceView } from './Kaynaklar'
import { ClaimPill, has, Mark, StatePill, useDebounced } from './ortak'

type Review = { contents: ContentItem[]; claims: Array<{ id: string; text: string; status: string; kind: string; note: string; sources: number; research_id: string; title: string }> }
type Sel = { kind: 'claim' | 'content'; id: string }
const MEANING = [['READ', 'Sayfa ya da belge okundu; alıntı yeri denetlenmedi.'], ['QUOTE_OK', 'Alıntı, okunan metinde birebir bulundu.'], ['UNREACHABLE', 'Sayfa açılamadı; kanıt sayılmaz.'], ['CONFIRMED', 'Editör kaynağı kendisi inceledi.']] as const

export function Kontrol() {
  const [all, setAll] = useState(false)
  const [filters, setFilters] = useState(false)
  const [q, setQ] = useState('')
  const [pick, setPick] = useState<Sel | null>(null)
  const [source, setSource] = useState<string | null>(null)
  const list = useMercek<Review>(`review${all ? '?hepsi=1' : ''}`)
  const status = useMercek<Status>('status')
  const { busy, act } = useAction()
  const text = useDebounced(q)
  const claims = (list.data?.claims ?? []).filter((c) => !text.trim() || has(`${c.text} ${c.title}`, text))
  const contents = (list.data?.contents ?? []).filter((c) => !text.trim() || has(`${c.title} ${c.research ?? ''}`, text))
  const sel: Sel | null = pick ?? (claims[0] ? { kind: 'claim', id: claims[0].id } : contents[0] ? { kind: 'content', id: contents[0].id } : null)
  const claim = sel?.kind === 'claim' ? list.data?.claims.find((c) => c.id === sel.id) : undefined
  const content = sel?.kind === 'content' ? list.data?.contents.find((c) => c.id === sel.id) : undefined
  const detail = useMercek<Detail>(claim ? `research/${claim.research_id}` : null)
  const d = detail.data?.research.id === claim?.research_id ? detail.data : null
  const full = d?.claims.find((c) => c.id === claim?.id)
  const src = d?.sources.find((s) => s.id === source)
  const can = !!status.data?.can.approve && d?.research.state !== 'ARCHIVED'
  const run = async (f: () => Promise<unknown>, done?: string) => { const ok = await act(f, done); await Promise.all([list.reload(), detail.reload()]); return ok }
  return (
    <Load q={list}>{() => !list.data!.claims.length && !list.data!.contents.length && !all ? <EmptyState icon={CheckCircle2} title="Karar bekleyen kayıt yok" text="Doğrulanmamış ana iddialar ve incelemedeki metinler burada sıralanır." action={<Button onClick={() => setAll(true)}>Karara bağlananları göster</Button>} /> : (
      <Columns>
        <Column title="Kontrol kuyruğu" footer={<Button icon={SlidersHorizontal} aria-expanded={filters} onClick={() => setFilters((x) => !x)} className="w-full">{filters ? 'Filtreleri kapat' : 'Filtreleri aç'}</Button>}>
          {filters ? <div className="space-y-2"><SearchInput value={q} onChange={setQ} placeholder="İddia ya da dosya ara" /><Toggle checked={all} onChange={(v) => { setAll(v); setPick(null) }} label="Karara bağlananlar da" /></div> : null}
          <ul aria-label="İddialar" className="space-y-2">{claims.map((c) => <li key={c.id}><button type="button" aria-pressed={sel?.id === c.id} onClick={() => setPick({ kind: 'claim', id: c.id })} className="st-row !block"><span className="line-clamp-2 font-semibold text-[rgb(var(--color-text))]">{c.text}</span><span className="st-meta my-1 block truncate">{c.title} • {c.sources} kaynak</span><ClaimPill status={c.status} /></button></li>)}</ul>
          {contents.length ? <><h3 className="st-h3 mt-2">Metinler</h3><ul className="space-y-2">{contents.map((c) => <li key={c.id}><button type="button" aria-pressed={sel?.id === c.id} onClick={() => setPick({ kind: 'content', id: c.id })} className="st-row !block"><span className="line-clamp-2 font-semibold text-[rgb(var(--color-text))]">{c.title}</span><span className="st-meta my-1 block truncate">{c.typeName} • v{c.revision}</span><StatePill state={c.state} /></button></li>)}</ul></> : null}
          {!claims.length && !contents.length ? <p className="st-meta py-4">Eşleşen kayıt yok.</p> : null}
        </Column>

        {content ? <>
          <Column title="Seçili metin"><p className="text-[16px] font-semibold leading-6 text-[rgb(var(--color-text))]">{content.title}</p><Fact label="Dosya">{content.research}</Fact><Fact label="Tür">{content.typeName} • v{content.revision}</Fact>{content.stateReason ? <Fact label="Gerekçe" tone="warn">{content.stateReason}</Fact> : null}<Fact label="Bağlı kaynak" tone={content.sources === 0 ? 'warn' : undefined}>{content.sources ?? 'Okunamadı'}</Fact></Column>
          <Column title="Editör kararı"><StatePill state={content.state} /><p className="st-meta">Metin kararı, kontrol listesi ve cevap hakkı metnin yayın kontrolünde verilir. Metin onayı yayın onayı değildir.</p><Link href={`${researchHref(content.researchId, content.id)}&bolum=yayin`} className={btn('primary')}>Yayın kontrolünü aç</Link></Column>
        </> : claim ? <>
          <Column title={full && d ? `Seçili iddia • ${claimCode(d.claims, full.id)}` : 'Seçili iddia'}>
            {full && d ? <>
              <ClaimHead c={full} d={d} />
              {full.note ? <Fact label="Son not">{full.note}</Fact> : null}
              <h3 className="st-h3 mt-2">Kanıtlar</h3>
              <EvidenceList c={full} d={d} onSource={setSource} />
              <Link href={`${researchHref(d.research.id)}?bolum=kaynaklar${full.source_ids[0] ? `&kaynak=${full.source_ids[0]}` : ''}`} className="st-link mt-1 inline-flex items-center gap-1">Kaynak belgesini aç<ArrowRight className="h-4 w-4" aria-hidden /></Link>
              <Link href={researchHref(d.research.id)} className="st-meta hover:underline">Dosya: {d.research.title}</Link>
            </> : <Load q={detail}>{() => <p className="st-meta">İddia bu dosyada bulunamadı; listeyi yenileyin.</p>}</Load>}
            <details className="mt-2"><summary className="st-meta cursor-pointer">Kaynak durumları ne anlama geliyor?</summary><dl className="mt-2 space-y-2">{MEANING.map(([k, t]) => <div key={k}><dt><Mark tone={VERIFICATION[k]![1]}>{VERIFICATION[k]![0]}</Mark></dt><dd className="st-meta mt-1">{t}</dd></div>)}</dl></details>
          </Column>
          <Column title="Editör kararı">{full && d ? <Decision c={full} d={d} can={can} busy={busy} run={run} /> : <p className="st-meta">İddia okunuyor.</p>}</Column>
        </> : <div className="lg:col-span-2"><EmptyState icon={CheckCircle2} title="Seçili kayıt yok" text="Soldan bir iddia ya da metin seçin." /></div>}
        {src ? <SourceView s={src} canReview={can} busy={busy} run={run} onClose={() => setSource(null)} /> : null}
      </Columns>
    )}</Load>
  )
}
