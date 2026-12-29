'use client'

/** Bulgular: dosyadaki iddialar, dayandıkları kanıtlar ve gerekçeli karar. */
import { useState } from 'react'
import { ListChecks, Pencil, Plus } from 'lucide-react'
import { Check, Modal } from '@/components/admin/apiMerkezi/ui'
import { Button, EmptyState, Field } from '@/components/media-studio/ui'
import { Column, Columns, Fact } from '@/components/media-studio/ui/Columns'
import { claimCode, sourceCode } from '@/lib/mercek/evidence'
import type { Ctx } from './Arastirma'
import { api, CLAIM_KIND, VERIFICATION, type Claim } from './client'
import { ClaimHead, Decision, EvidenceList } from './Karar'
import { SourceView } from './Kaynaklar'
import { ClaimPill, Pick } from './ortak'

export function Findings({ ctx }: { ctx: Ctx }) {
  const { d, s, locked, busy, run } = ctx
  const [pick, setPick] = useState<string | null>(null)
  const [edit, setEdit] = useState<Claim | 'new' | null>(null)
  const [source, setSource] = useState<string | null>(null)
  const c = d.claims.find((x) => x.id === pick) ?? d.claims[0]
  const src = d.sources.find((x) => x.id === source)
  const add = locked ? undefined : <Button icon={Plus} onClick={() => setEdit('new')} className="w-full">İddia ekle</Button>
  return (
    <>
      {c ? (
        <Columns>
          <Column title={`İddialar (${d.claims.length})`} footer={add}><ul className="space-y-2">{d.claims.map((x) => <li key={x.id}><button type="button" aria-pressed={x.id === c.id} onClick={() => setPick(x.id)} className="st-row !block"><span className="line-clamp-3 font-semibold text-[rgb(var(--color-text))]">{claimCode(d.claims, x.id)} • {x.text}</span><span className="st-meta my-1 block">{x.source_ids.length ? x.source_ids.map((i) => sourceCode(d.sources, i)).join(' / ') : 'Kaynak bağlı değil'}{x.main ? ' • ana iddia' : ''}</span><ClaimPill status={x.status} /></button></li>)}</ul></Column>
          <Column title={`Seçili iddia • ${claimCode(d.claims, c.id)}`} action={s.can.approve && !locked ? <Button size="sm" icon={Pencil} onClick={() => setEdit(c)}>Düzenle</Button> : null}>
            <ClaimHead c={c} d={d} />
            {c.note ? <Fact label="Son not">{c.note}</Fact> : null}
            <h3 className="st-h3 mt-2">Kanıtlar</h3>
            <EvidenceList c={c} d={d} onSource={setSource} />
          </Column>
          <Column title="Editör kararı"><Decision c={c} d={d} can={s.can.approve && !locked} busy={busy} run={run} /></Column>
        </Columns>
      ) : <div className="st-panel"><EmptyState icon={ListChecks} title="Henüz iddia yok" text={d.research.own ? 'Kendi araştırmanızda iddialar isteğe bağlıdır. Eklerseniz metin, ana iddialar doğrulanmadan onaylanamaz.' : 'Araştırma bitince bulgular burada sıralanır; elle de ekleyebilirsiniz.'} action={locked ? undefined : <Button icon={Plus} onClick={() => setEdit('new')}>İddia ekle</Button>} /></div>}
      {edit ? <ClaimEdit c={edit === 'new' ? null : edit} ctx={ctx} onClose={() => setEdit(null)} /> : null}
      {src ? <SourceView s={src} canReview={s.can.approve && !locked} busy={busy} run={run} onClose={() => setSource(null)} /> : null}
    </>
  )
}
/** Metin, ana iddia ve kaynaklar. Durum burada değişmez; karar gerekçesiyle ayrı verilir. */
function ClaimEdit({ c, ctx: { d, run, busy }, onClose }: { c: Claim | null; ctx: Ctx; onClose: () => void }) {
  const [f, setF] = useState({ text: c?.text ?? '', kind: c?.kind ?? 'FACT', main: c?.main ?? false, sourceIds: c?.source_ids ?? [] })
  const save = async () => { if (await run(() => (c ? api('PATCH', `claims/${c.id}`, { main: f.main, sourceIds: f.sourceIds, ...(f.text.trim() !== c.text ? { text: f.text.trim() } : {}) }) : api('POST', `research/${d.research.id}/claims`, f)), 'Kaydedildi')) onClose() }
  return (
    <Modal title={c ? 'İddiayı düzenle' : 'İddia ekle'} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <Field label="İddia" hint={c && f.text.trim() !== c.text ? 'Metin değişince iddia yeniden «Doğrulanmadı» olur.' : undefined}><textarea required rows={3} maxLength={700} className="st-input" value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} /></Field>
        {c ? null : <Pick label="Tür" value={f.kind} onChange={(kind) => setF({ ...f, kind })} options={Object.entries(CLAIM_KIND)} />}
        <Check checked={f.main} onChange={(main) => setF({ ...f, main })}>Ana iddia (doğrulanmadan metin onaylanamaz)</Check>
        <fieldset><legend className="st-label">Dayandığı kaynaklar</legend>{d.sources.length ? <div className="max-h-52 space-y-2 overflow-y-auto">{d.sources.map((s) => <Check key={s.id} checked={f.sourceIds.includes(s.id)} onChange={(on) => setF({ ...f, sourceIds: on ? [...f.sourceIds, s.id] : f.sourceIds.filter((x) => x !== s.id) })}>{sourceCode(d.sources, s.id)} • {s.name} ({VERIFICATION[s.verification]?.[0]})</Check>)}</div> : <p className="st-meta">Dosyada kaynak yok.</p>}</fieldset>
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Vazgeç</Button><Button type="submit" variant="primary" busy={busy}>Kaydet</Button></div>
      </form>
    </Modal>
  )
}
