'use client'

/** Kaynak ve kanıt çalışma masası: kaynağı oku, ilgili iddiaya bağla, karşı görüşü kaydet (Master Talimat s.61). */
import { useRef, useState } from 'react'
import { ExternalLink, FileText, Link2, Plus, Upload } from 'lucide-react'
import { date } from '@/components/admin/apiMerkezi/client'
import { Modal, useAction } from '@/components/admin/apiMerkezi/ui'
import { Button, EmptyState, Field, Note as Notice, Pill, Segmented } from '@/components/media-studio/ui'
import { Column, Columns, Fact, ReasonButton } from '@/components/media-studio/ui/Columns'
import { claimCode, contradictionBody, contradicts, rootsOf, sourceCode, tierOf } from '@/lib/mercek/evidence'
import { cn } from '@/lib/utils'
import type { Ctx } from './Arastirma'
import { DocView } from './Belge'
import { ACCEPT, api, uploadDocument, type Doc, type Source } from './client'
import { Pick, SourcePill } from './ortak'

type Run = Ctx['run']
const Suspicious = () => <Notice tone="err">Bu metin yapay zekâya talimat vermeye çalışan ifadeler içeriyor. İçerik yalnız veri olarak işlendi; kaynağa temkinli yaklaşın.</Notice>
export function ReviewButtons({ s, busy, run }: { s: Source; busy: boolean; run: Run }) {
  const set = (verification: string) => void run(() => api('POST', `sources/${s.id}/review`, { verification }), 'Kaynak kararı kaydedildi')
  const unread = ['UNREAD', 'UNREACHABLE'].includes(s.verification)
  return <div className="space-y-2"><ReasonButton busy={busy} reason={unread ? 'Okunmamış kaynak onaylanamaz.' : null} onClick={() => set('CONFIRMED')}>Kaynağı onayla</ReasonButton><Button variant="danger" busy={busy} onClick={() => set('REJECTED')} className="w-full">Kaynağı reddet</Button></div>
}
export function SourceView({ s, canReview, busy, run, onClose }: { s: Source; canReview: boolean; busy: boolean; run: Run; onClose: () => void }) {
  return (
    <Modal title={s.name} wide onClose={onClose}>
      <p className="flex flex-wrap items-center gap-2"><SourcePill verification={s.verification} /><span className="st-meta">{tierOf(s.kind)} • {s.kindText}{s.note ? ` • ${s.note}` : ''}</span></p>
      {s.suspicious ? <Suspicious /> : null}
      <div className="grid gap-2 sm:grid-cols-2"><Fact label="Yayın tarihi">{s.publishedAt ? date(s.publishedAt) : 'Bilinmiyor'}</Fact><Fact label="Erişim tarihi">{s.accessedAt ? date(s.accessedAt) : 'Kaydı yok'}</Fact></div>
      {s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="st-link break-all">{s.url}</a> : null}
      {s.finding ? <Fact label="Elde edilen bilgi">{s.finding}</Fact> : null}
      {s.quote ? <Passage s={s} /> : null}
      {s.excerpt ? <div><h3 className="st-h3">Okunan metinden</h3><p className="st-text mt-1 whitespace-pre-line">{s.excerpt}</p></div> : null}
      {canReview ? <ReviewButtons s={s} busy={busy} run={run} /> : null}
    </Modal>
  )
}
const Passage = ({ s }: { s: Source }) => <blockquote className="rounded-lg bg-[rgb(var(--st-warn-soft))] p-3 text-[15px] leading-6 text-[rgb(var(--st-warn))]">“{s.quote}”{s.location && !s.location.startsWith('haber:') ? <span className="mt-1 block text-[13px]">{s.location}</span> : null}</blockquote>

function AddSource({ ctx: { d, run }, onClose }: { ctx: Ctx; onClose: () => void }) {
  const [url, setUrl] = useState('')
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<Array<{ id: string; title: string; summary: string; publishedAt: string | null }> | null>(null)
  const [w, setW] = useState('')
  const [kind, setKind] = useState<'web' | 'iddia'>('web')
  const [found, setFound] = useState<{ provider: string; items: Array<{ title: string; url: string; note: string; at: string | null }> } | null>(null)
  const { busy, act } = useAction()
  return (
    <Modal title="Bağlantı ya da haber ekle" onClose={onClose}>
      <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api('POST', `research/${d.research.id}/sources`, { url: url.trim() }), 'Kaynak eklendi')) onClose() }}><Field label="Web adresi" hint="Sayfa hemen okunur; ücretli çağrı yapılmaz."><input type="url" required className="st-input" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} /></Field><Button type="submit" variant="primary">Kaynağı ekle</Button></form>
      <form className="space-y-3 border-t border-[rgb(var(--color-border))] pt-4" onSubmit={(e) => { e.preventDefault(); void act(async () => setHits((await api<{ items: NonNullable<typeof hits> }>('GET', `archive?q=${encodeURIComponent(q)}`)).items)) }}><Field label="NaHaber arşivinde ara"><input required minLength={4} className="st-input" value={q} onChange={(e) => setQ(e.target.value)} /></Field><Button type="submit" busy={busy}>Arşivde ara</Button></form>
      {hits ? hits.length ? <ul className="divide-y divide-[rgb(var(--color-border))]">{hits.map((h) => <li key={h.id} className="flex items-start justify-between gap-3 py-2"><span className="st-text min-w-0">{h.title}<span className="st-meta block">{date(h.publishedAt)}</span></span><Button size="sm" onClick={() => void run(() => api('POST', `research/${d.research.id}/sources`, { newsId: h.id }), 'Haber eklendi')}>Ekle</Button></li>)}</ul> : <p className="st-meta">Eşleşen haber yok.</p> : null}
      <form className="space-y-3 border-t border-[rgb(var(--color-border))] pt-4" onSubmit={(e) => { e.preventDefault(); void act(async () => setFound(await api<NonNullable<typeof found>>('POST', `research/${d.research.id}/web`, { q: w.trim(), kind }))) }}>
        <Segmented label="Arama türü" value={kind} onChange={(v) => (setKind(v), setFound(null))} options={[{ id: 'web', label: 'Web' }, { id: 'iddia', label: 'Doğrulanmış iddialar' }]} />
        <Field label={kind === 'web' ? 'Web’de ara' : 'İddia sorgula'} hint="Yalnız bu kutuya yazdığınız gider. Gizli bilgi ya da kişisel veri yazmayın."><input required minLength={3} maxLength={200} className="st-input" value={w} onChange={(e) => setW(e.target.value)} /></Field>
        <Button type="submit" busy={busy}>Ara</Button>
      </form>
      {found ? found.items.length ? <><p className="st-meta">{found.provider} sonuçları. Dosyaya eklenen sayfa okunur ve onayınızı bekler.</p><ul className="divide-y divide-[rgb(var(--color-border))]">{found.items.map((h) => <li key={h.url} className="flex items-start justify-between gap-3 py-2"><span className="st-text min-w-0"><a href={h.url} target="_blank" rel="noopener noreferrer nofollow" className="st-link">{h.title}</a><span className="st-meta line-clamp-2 block">{[h.note, h.at ? date(h.at) : ''].filter(Boolean).join(' • ')}</span></span><Button size="sm" onClick={() => void run(() => api('POST', `research/${d.research.id}/sources`, { url: h.url }), 'Kaynak eklendi')}>Ekle</Button></li>)}</ul></> : <p className="st-meta">Sonuç yok.</p> : null}
    </Modal>
  )
}

/** Pasaj, kaydedilen alıntıdan, belge bulgusundan ya da metinden seçilerek alınır. */
const passageNote = (claim: string, passage: string) => `«${claim}» için pasaj: “${passage}”`
export function SourceDesk({ ctx, first }: { ctx: Ctx; first: string | null }) {
  const { d, s: st, run, busy, locked } = ctx
  const [pick, setPick] = useState<string | null>(first)
  const [doc, setDoc] = useState<Doc | null>(null)
  const [add, setAdd] = useState(false)
  const [over, setOver] = useState(false)
  const [passage, setPassage] = useState('')
  const [claimId, setClaimId] = useState('')
  const [relation, setRelation] = useState<'SUPPORTS' | 'CONTRADICTS'>('SUPPORTS')
  const picker = useRef<HTMLInputElement>(null)
  const src = d.sources.find((x) => x.id === pick) ?? d.sources[0]
  const orphan = d.documents.filter((x) => !d.sources.some((s) => s.documentId === x.id))
  const file = src?.documentId ? d.documents.find((x) => x.id === src.documentId) : undefined
  const roots = rootsOf(d.sources)
  const claim = d.claims.find((c) => c.id === claimId)
  const upload = (files: File[]) => { if (files.length) void run(async () => { for (const f of files) await uploadDocument(d.research.id, f) }, files.length > 1 ? 'Belgeler yüklendi' : 'Belge yüklendi') }
  const open = (id: string) => { setPick(id); setPassage(d.sources.find((x) => x.id === id)?.quote ?? '') }
  const reason = locked ? 'Dosya değiştirilemez.' : !st.can.approve ? 'İddiaya kaynak bağlama yetkisi editördedir.' : !d.claims.length ? 'Dosyada iddia yok; önce Bulgular aşamasında ekleyin.' : !claim ? 'Bağlanacak iddiayı seçin.' : !passage.trim() ? 'Pasajı yazın ya da metinden seçin.' : null
  const bind = () => run(async () => {
    const text = passage.trim().slice(0, 1500)
    if (relation === 'CONTRADICTS') return api('POST', `research/${d.research.id}/notes`, { kind: 'CONTRADICTION', body: contradictionBody(claim!.text, `“${text}”`), sourceIds: [src!.id] })
    if (!claim!.source_ids.includes(src!.id)) await api('PATCH', `claims/${claim!.id}`, { sourceIds: [...claim!.source_ids, src!.id] })
    return api('POST', `research/${d.research.id}/notes`, { kind: 'NOTE', body: passageNote(claim!.text, text), sourceIds: [src!.id] })
  }, relation === 'CONTRADICTS' ? 'Çelişki kaydedildi' : 'Pasaj iddiaya bağlandı')
  const grab = () => { const t = window.getSelection()?.toString().trim(); if (t && t.length > 3) setPassage(t.slice(0, 1500)) }
  const links = src ? d.claims.flatMap((c) => [...(c.source_ids.includes(src.id) ? [`${claimCode(d.claims, c.id)} • bağlı`] : []), ...(d.notes.some((n) => !n.resolved && contradicts(n, c) && n.source_ids.includes(src.id)) ? [`${claimCode(d.claims, c.id)} • çelişir`] : [])]) : []
  const past = src ? d.history.filter((h) => h.resource_id && [src.id, src.documentId].includes(h.resource_id)) : []
  const ACTION: Record<string, string> = { 'source.review': 'Kaynak kararı değişti', 'document.add': 'Belge eklendi', 'document.download': 'Belge indirildi' }
  return (
    <div onDragOver={(e) => { if (!locked) { e.preventDefault(); setOver(true) } }} onDragLeave={() => setOver(false)} onDrop={(e) => { if (locked) return; e.preventDefault(); setOver(false); upload(Array.from(e.dataTransfer.files)) }} className={cn('rounded-xl', over && 'outline-dashed outline-2 outline-offset-4 outline-[rgb(var(--st-focus))]')}>
      <input ref={picker} hidden type="file" multiple accept={ACCEPT} onChange={(e) => { const l = Array.from(e.target.files ?? []); e.target.value = ''; upload(l) }} />
      <Columns>
        <Column title="Kaynaklar" footer={locked ? undefined : <div className="space-y-2"><Button icon={Upload} busy={busy} onClick={() => picker.current?.click()} className="w-full">Belge yükle</Button><Button icon={Plus} onClick={() => setAdd(true)} className="w-full">Kaynak ekle</Button><p className="st-meta">PDF, görsel ya da düz metin; dosya başına 15 MB. Belgeyi bu alana da bırakabilirsiniz.</p></div>}>
          {d.sources.length ? <ul className="space-y-2">{d.sources.map((s) => { const root = roots.get(s.id)!; return (
            <li key={s.id}><button type="button" aria-pressed={src?.id === s.id} onClick={() => open(s.id)} className="st-row !block"><span className="line-clamp-2 font-semibold text-[rgb(var(--color-text))]">{sourceCode(d.sources, s.id)} • {s.name}</span><span className="st-meta my-1 block">{tierOf(s.kind)} • {s.documentId ? 'belge' : s.kindText.toLocaleLowerCase('tr-TR')}{root === s.id ? '' : ` • aynı kök: ${sourceCode(d.sources, root)}`}</span><SourcePill verification={s.verification} /></button></li>
          ) })}</ul> : <p className="st-meta">Henüz kaynak yok.</p>}
          {orphan.length ? <><h3 className="st-h3 mt-2">İnceleme bekleyen belgeler</h3><ul className="space-y-2">{orphan.map((x) => <li key={x.id}><button type="button" onClick={() => setDoc(x)} className="st-row"><FileText className="h-4 w-4 shrink-0" aria-hidden /><span className="truncate">{x.name}</span></button></li>)}</ul></> : null}
        </Column>

        {src ? <>
          <Column title={`${sourceCode(d.sources, src.id)} • ${src.name}`} action={file ? <Button size="sm" icon={FileText} onClick={() => setDoc(file)}>Belgeyi aç</Button> : src.url ? <a href={src.url} target="_blank" rel="noopener noreferrer nofollow" className="st-btn st-btn-secondary st-btn-sm"><ExternalLink aria-hidden />Sayfayı aç</a> : null}>
            {src.suspicious ? <Suspicious /> : null}
            {src.finding ? <Fact label="Elde edilen bilgi">{src.finding}</Fact> : null}
            {src.quote ? <><h3 className="st-h3">İlgili pasaj</h3><Passage s={src} /></> : null}
            {file?.analysis?.facts?.length ? <><h3 className="st-h3">Belgedeki bulgular</h3><ul className="space-y-2">{file.analysis.facts.map((x, i) => <li key={i}><button type="button" aria-pressed={passage === x.quote} onClick={() => setPassage(x.quote)} className="st-row !block"><span className="block">{x.text}</span><span className="st-meta block">“{x.quote}” ({x.location}{x.checked === true ? '; metinde bulundu' : x.checked === false ? '; metinde bulunamadı' : ''})</span></button></li>)}</ul></> : null}
            {src.excerpt ? <><h3 className="st-h3">Okunan metin</h3><p onMouseUp={grab} className="st-inset max-h-80 overflow-y-auto whitespace-pre-line p-4 text-[15px] leading-7 text-[rgb(var(--color-text))]">{src.excerpt}</p><p className="st-meta">Metnin ilk bölümü gösterilir. Bağlamak istediğiniz yeri fareyle seçin ya da aşağıya yazın.</p></> : !src.quote ? <p className="st-meta">Bu kaynaktan okunmuş metin yok.{file ? ' Belgeyi açıp pasajı elle yazabilirsiniz.' : ''}</p> : null}
            <div className="mt-2 space-y-3 border-t border-[rgb(var(--border-subtle))] pt-4">
              <Field label="Bağlanacak pasaj"><textarea rows={3} maxLength={1500} disabled={locked} className="st-input" value={passage} onChange={(e) => setPassage(e.target.value)} /></Field>
              <Pick label="İddia" value={claimId} onChange={setClaimId} options={[['', 'İddia seçin'], ...d.claims.map((c) => [c.id, `${claimCode(d.claims, c.id)} • ${c.text.slice(0, 90)}`] as const)]} />
              <Segmented label="Pasajın iddiayla ilişkisi" value={relation} onChange={setRelation} options={[{ id: 'SUPPORTS', label: 'Destekliyor' }, { id: 'CONTRADICTS', label: 'Çelişiyor' }]} />
              <ReasonButton variant="primary" icon={Link2} busy={busy} reason={reason} onClick={() => void bind()}>Pasajı iddiaya bağla</ReasonButton>
            </div>
          </Column>
          <Column title="Kaynak ayrıntısı">
            <Fact label="Kaynak türü">{tierOf(src.kind)} • {src.kindText}</Fact>
            <Fact label="Erişim tarihi">{src.accessedAt ? date(src.accessedAt) : 'Kaydı yok'}</Fact>
            <Fact label="Yayın tarihi">{src.publishedAt ? date(src.publishedAt) : 'Bilinmiyor'}</Fact>
            <Fact label="Kök kaynak">{roots.get(src.id) === src.id ? 'Kendisi • bağımsız' : `${sourceCode(d.sources, roots.get(src.id)!)} • aynı site ya da aynı alıntı`}</Fact>
            <Fact label="İddia ilişkisi">{links.length ? links.join(', ') : 'Hiçbir iddiaya bağlı değil'}</Fact>
            <Fact label="Hak durumu" tone="warn">Kaydı yok; görüntü ya da uzun alıntı kullanmadan izni kontrol edin</Fact>
            <Fact label="Okuma">{<SourcePill verification={src.verification} />}{src.note ? ` ${src.note}` : ''}</Fact>
            {st.can.approve && !locked ? <ReviewButtons s={src} busy={busy} run={run} /> : null}
            <details><summary className="cursor-pointer text-[14px] font-semibold text-[rgb(var(--color-text))]">Belge geçmişi</summary>{past.length ? <ol className="mt-2 space-y-1">{past.map((h, i) => <li key={i} className="st-meta">{date(h.created_at)} • {ACTION[h.action] ?? h.action}</li>)}</ol> : <p className="st-meta mt-2">Son 40 işlem arasında bu kaynağa ait kayıt yok.</p>}</details>
            <p className="st-meta">AI önerisi karar sayılmaz.</p>
          </Column>
        </> : <div className="lg:col-span-2"><EmptyState icon={FileText} title="Henüz kaynak yok" text="Belge yükleyin ya da bağlantı ekleyin; dosyadaki bütün metinler bu kaynaklara dayanır." action={locked ? undefined : <Button variant="primary" icon={Upload} onClick={() => picker.current?.click()}>Belge yükle</Button>} /></div>}
      </Columns>
      {doc ? <DocView doc={doc} onClose={() => setDoc(null)} /> : null}
      {add ? <AddSource ctx={ctx} onClose={() => setAdd(false)} /> : null}
    </div>
  )
}

const NOTE_KIND = { CONTRADICTION: 'Çelişkiler', OPEN_QUESTION: 'Cevapsız sorular', COUNTERVIEW: 'Karşı görüşler', NOTE: 'Notlar' } as const
/** Notlar ve karşı görüş: çözülen kayıt silinmez, üstü çizilir. */
export function Notes({ ctx: { d, run, busy, locked } }: { ctx: Ctx }) {
  const [text, setText] = useState('')
  const [kind, setKind] = useState('NOTE')
  const groups = (Object.keys(NOTE_KIND) as Array<keyof typeof NOTE_KIND>).map((k) => [k, d.notes.filter((n) => n.kind === k)] as const).filter(([, l]) => l.length)
  if (locked && !groups.length) return null
  return (
    <section className="st-panel p-4">
      <h2 className="st-h2">Karşı görüş ve notlar</h2>
      {groups.length ? <div className="mt-3 grid gap-5 lg:grid-cols-2">{groups.map(([k, l]) => <div key={k}><h3 className="st-h3 mb-2 flex items-center gap-2">{NOTE_KIND[k]}<Pill tone={k === 'CONTRADICTION' && l.some((n) => !n.resolved) ? 'warn' : 'neutral'}>{l.filter((n) => !n.resolved).length} açık</Pill></h3><ul className="space-y-2">{l.map((n) => <li key={n.id}><label className="st-text flex items-start gap-2.5"><input type="checkbox" className="st-check mt-1" checked={n.resolved} disabled={locked} onChange={(e) => void run(() => api('PATCH', `notes/${n.id}`, { resolved: e.target.checked }))} /><span className={cn('min-w-0', n.resolved && 'text-[rgb(var(--color-muted))] line-through')}>{n.body}{n.source_ids.length ? <span className="st-meta"> ({n.source_ids.map((i) => sourceCode(d.sources, i)).join(', ')})</span> : null}</span></label></li>)}</ul></div>)}</div> : null}
      {locked ? null : <form className="mt-4 grid items-end gap-3 sm:grid-cols-[180px_minmax(0,1fr)_auto]" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api('POST', `research/${d.research.id}/notes`, { kind, body: text }), 'Not eklendi')) setText('') }}><Pick label="Tür" value={kind} onChange={setKind} options={[['NOTE', 'Not'], ['OPEN_QUESTION', 'Cevapsız soru'], ['CONTRADICTION', 'Çelişki'], ['COUNTERVIEW', 'Karşı görüş']]} /><Field label="Metin"><input required maxLength={4000} className="st-input" value={text} onChange={(e) => setText(e.target.value)} /></Field><Button type="submit" busy={busy}>Not ekle</Button></form>}
    </section>
  )
}
