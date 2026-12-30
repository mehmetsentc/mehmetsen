'use client'

/** Senaryo editörü: bölümler · okunacak metin, ekran metni ve not · kaynak ve kontrol (Master Talimat s.59). Eski sürüm silinmez. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, History, ListVideo, Plus, ShieldCheck, Trash2, Undo2 } from 'lucide-react'
import { date, num } from '@/components/admin/apiMerkezi/client'
import { Confirm, F, Modal, Sel, useAction } from '@/components/admin/apiMerkezi/ui'
import { Button, Field, IconButton, Note, Pill, Segmented } from '@/components/media-studio/ui'
import { Column, Columns, Fact, ReasonButton } from '@/components/media-studio/ui/Columns'
import { LABEL_TEXT, VOICE_PROFILE_IDS } from '@/lib/mercek/config'
import { openChecks, paragraphDiff, sourceCode, staleSince } from '@/lib/mercek/evidence'
import { shotsOf } from '@/lib/mercek/shots'
import { cn } from '@/lib/utils'
import type { Ctx, Go } from './Arastirma'
import { api, blobUrl, saveAs, usd, useMercek, type ContentDetail } from './client'
import { mmss, StatePill } from './ortak'

export const editable = (c: ContentDetail['content']) => !c.newsId && !['PUBLISHED', 'ARCHIVED'].includes(c.state)
export const staleOf = (c: ContentDetail, d: Ctx['d']) => staleSince(c.revisions[0]?.at, { sources: c.content.meta.sources, claims: c.content.meta.claims }, d.history)
export const PART: Record<string, string> = { HOOK: 'Giriş', EXPLAIN: 'Olay', HISTORY: 'Arka plan', DOCUMENTS: 'Belgeler', CONTRADICTION: 'Çelişki', PUBLIC_INTEREST: 'Kamu yararı', CLOSING: 'Kapanış' }
export const partName = (s: { title?: string; part?: string } | undefined) => s?.title || PART[s?.part ?? ''] || 'Bölüm'
const two = (n: number) => String(n).padStart(2, '0')

/** Sık istenen düzeltmeler; kutuya yazılır, kendiliğinden gönderilmez. */
const ASKS = ['Daha kısa yaz', 'Daha anlaşılır yaz', 'Girişi daha etkileyici yap', 'Tekrarları çıkar']
type Part = { key: string; from: number | null; title: string; screen: string; note: string; text: string }
const paragraphs = (t: string) => t.split(/\n{2,}/).map((x) => x.trim()).filter(Boolean)
/** Bölüm, önceki sürümdeki sırasını taşır; çekim listesi kayıtta onunla birlikte gider. */
function partsOf(c: ContentDetail['content']): Part[] {
  const scenes = c.meta.scenes ?? []
  const list = paragraphs(c.body)
  return list.map((text, i) => {
    const from = scenes.length === list.length ? i : scenes.findIndex((s) => s.text === text)
    const s = from < 0 ? undefined : scenes[from]
    return { key: `b${i}`, from: s ? from : null, title: s?.title ?? '', screen: s?.screen ?? '', note: s?.note ?? '', text }
  })
}
const joined = (l: Part[]) => l.map((p) => p.text.trim().replace(/\n{2,}/g, '\n')).join('\n\n')
/** Kaydedince ekran yeni sürümle yeniden açılır; seçili bölüm unutulmaz. */
const lastPart = new Map<string, number>()

export function Editor({ c, ctx, go, opening }: { c: ContentDetail; ctx: Ctx; go: Go; opening: boolean }) {
  const { run, busy, locked, s, d, onDirty } = ctx
  const x = c.content
  const video = x.group === 'VIDEO'
  const can = editable(x) && !locked
  const initial = useMemo(() => partsOf(x), [x])
  const [f, setF] = useState({ title: x.title, spot: x.spot, body: x.body })
  const [parts, setParts] = useState<Part[]>(initial)
  const [at, setAt] = useState(() => Math.min(lastPart.get(x.id) ?? 0, Math.max(0, initial.length - 1)))
  const [field, setField] = useState<'text' | 'screen' | 'note'>('text')
  const [ask, setAsk] = useState('')
  const [scope, setScope] = useState<'part' | 'all'>(video ? 'part' : 'all')
  const [modal, setModal] = useState<'versions' | 'ai' | null>(null)
  const [drop, setDrop] = useState<number | null>(null)
  const dirty = f.title !== x.title || f.spot !== x.spot || (video ? JSON.stringify(parts) !== JSON.stringify(initial) : f.body !== x.body)
  useEffect(() => { onDirty(dirty); return () => onDirty(false) }, [dirty, onDirty])
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const listRef = useRef<HTMLOListElement>(null)
  useEffect(() => { listRef.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' }) }, [at])
  const part = parts[at]
  const pick = (i: number) => { setAt(i); lastPart.set(x.id, i) }
  const edit = (v: Partial<Part>) => setParts((l) => l.map((p, i) => (i === at ? { ...p, ...v } : p)))
  const swap = (to: number) => { setParts((l) => { const n = [...l]; [n[at], n[to]] = [n[to]!, n[at]!]; return n }); pick(to) }
  const add = () => { setParts((l) => [...l.slice(0, at + 1), { key: crypto.randomUUID(), from: null, title: '', screen: '', note: '', text: '' }, ...l.slice(at + 1)]); pick(parts.length ? at + 1 : 0); setField('text') }
  const scene = part?.from != null ? x.meta.scenes?.[part.from] : undefined
  const nameOf = (p: Part, i: number) => p.title || (p.from !== null ? partName(x.meta.scenes?.[p.from]) : `Yeni bölüm ${i + 1}`)
  // Süre, metnin geneliyle aynı okuma hızından hesaplanır; değişmemiş metinde ses ölçümü varsa o kullanılır.
  const perChar = (c.duration?.ms ?? 0) / Math.max(1, x.body.length)
  const lengthOf = (p: Part) => Math.round(p.text.trim().length * perChar)
  const total = parts.reduce((n, p) => n + lengthOf(p), 0)
  const used = [...new Set(scene ? shotsOf(scene).flatMap((z) => (z.source ? [z.source] : [])) : [])]
  const whole = (x.meta.sources ?? []).filter((id) => d.sources.some((z) => z.id === id))
  const stale = staleOf(c, d)
  const checks = openChecks(d.claims, d.notes)
  const blocks = c.checks.filter((k) => k.block && !k.ok).length
  const empty = video && parts.some((p) => !p.text.trim())
  const saveReason = !can ? (x.newsId ? 'Haber Masası’na aktarıldı; orada düzenlenir.' : 'Bu metin düzenlenemez.') : !f.title.trim() ? 'Başlık boş olamaz.' : empty ? 'Metni boş bölüm var.' : !dirty ? 'Kaydedilecek değişiklik yok.' : null
  const save = () => run(() => api('PATCH', `contents/${x.id}`, video
    ? { revision: x.revision, title: f.title, spot: f.spot, body: joined(parts), sections: parts.map((p) => ({ title: p.title, screen: p.screen, note: p.note, from: p.from })) }
    : { revision: x.revision, ...f }), 'Yeni sürüm kaydedildi')
  const instruction = scope === 'part' && part ? `Yalnız ${at + 1}. bölümü («${nameOf(part, at).slice(0, 80)}») değiştir; diğer bölümleri sözcüğü sözcüğüne aynen bırak. İstek: ${ask.trim()}` : ask.trim()
  const aiReason = !can ? 'Metin düzenlenemez.' : !s.ready ? (s.blockText ?? 'AI kapalı.') : dirty ? 'Önce değişikliklerinizi kaydedin.' : d.research.busy ? 'Dosyada iş sürüyor.' : !ask.trim() ? 'İsteğinizi yazın.' : null
  const latestAi = c.revisions[0]?.ai && c.revisions.length > 1
  const chips = (ids: string[]) => <span className="flex flex-wrap gap-2">{ids.map((id) => <button key={id} type="button" onClick={() => go('kaynaklar', { kaynak: id })} className="st-chip max-w-full"><span className="truncate">{sourceCode(d.sources, id)} – {d.sources.find((z) => z.id === id)?.name}</span></button>)}</span>

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><button type="button" onClick={() => go('yaz')} className="st-link inline-flex items-center gap-1"><ArrowLeft className="h-4 w-4" aria-hidden />Bütün metinler</button>
          <h2 className="st-h2 mt-1">{video ? 'Senaryo editörü' : 'Yazı editörü'}</h2>
          <p className="st-meta flex flex-wrap items-center gap-x-2 gap-y-1"><span>{x.typeName}{video ? ` ${x.aspect ?? ''}` : ` • ${LABEL_TEXT[x.label]}`} • sürüm {x.revision}</span><StatePill state={x.state} />{dirty ? <Pill tone="warn">Kaydedilmedi</Pill> : null}</p></div>
        <div className="flex flex-wrap gap-2">{video ? <Button icon={ListVideo} disabled={dirty} title={dirty ? 'Önce değişiklikleri kaydedin' : undefined} onClick={() => go('cekim', { icerik: x.id })}>Çekim listesi</Button> : null}{dirty && can ? <Button variant="primary" busy={busy} disabled={!!saveReason} title={saveReason ?? undefined} onClick={() => void save()}>Değişiklikleri kaydet</Button> : null}{dirty ? <Button icon={Undo2} onClick={() => { setF({ title: x.title, spot: x.spot, body: x.body }); setParts(initial); pick(Math.min(at, Math.max(0, initial.length - 1))) }}>Geri al</Button> : null}<Button icon={ShieldCheck} disabled={dirty} title={dirty ? 'Önce değişiklikleri kaydedin' : undefined} onClick={() => go('yayin', { icerik: x.id })}>Yayın kontrolü</Button>{video && !c.tooLong && !['REJECTED', 'ARCHIVED'].includes(x.state) ? <Button icon={ListVideo} busy={opening} disabled={dirty || d.research.busy || (locked && !x.projectId)} onClick={() => void ctx.studio(x.id)}>Stüdyoda aç</Button> : null}</div>
      </div>
      {stale.length ? <Note tone="warn"><p className="font-semibold">Güncel değil (STALE)</p><ul>{stale.map((t) => <li key={t}>{t}.</li>)}</ul><p>{x.state === 'APPROVED' ? 'Onay bu değişikliklerden önceki bilgiye dayanıyor; yeniden okuyup onaylayın.' : 'Metni değişen bilgiyle karşılaştırın.'}{x.projectId ? ' Bağlı medya projesi de bu metinden kuruldu.' : ''}</p></Note> : null}
      {latestAi && !dirty ? <Note><span className="flex flex-wrap items-center justify-between gap-2"><span>Bu sürümü AI yazdı. Önceki sürüm duruyor.</span><Button size="sm" onClick={() => setModal('versions')}>Farkı gör</Button></span></Note> : null}
      {x.stateReason ? <Note tone="warn">{x.stateReason}</Note> : null}
      {c.tooLong ? <Note tone="warn">{c.tooLong}</Note> : null}

      <Columns>
        <Column sticky title={video ? `Bölümler (${parts.length})` : 'Yazı bilgisi'} footer={video && can ? <Button icon={Plus} onClick={add} className="w-full">Bölüm ekle</Button> : undefined}>
          {video ? <>
            <ol ref={listRef} className="max-h-[60vh] space-y-2 overflow-y-auto pr-1">{parts.map((p, i) => <li key={p.key}><button type="button" aria-current={i === at ? 'true' : undefined} onClick={() => pick(i)} className="st-row !block"><span className="line-clamp-2 font-semibold text-[rgb(var(--color-text))]">{two(i + 1)} • {nameOf(p, i)}</span><span className="st-meta block tabular-nums">{p.text.trim() ? `${mmss(lengthOf(p))} ${c.duration?.measured && !dirty ? 'sesten' : 'tahmini'}` : 'Metin boş'}</span></button></li>)}</ol>
            <p className="st-meta">Toplam {mmss(total)} {c.duration?.measured && !dirty ? '(ses dosyasından)' : '(tahmini)'}, {num(joined(parts).length, 0)} karakter.</p>
          </> : <>
            <Fact label="Tür">{x.typeName}</Fact><Fact label="Etiket">{LABEL_TEXT[x.label]}{x.label === 'YORUM' ? '; olgu değil, görüş' : ''}</Fact>
            <Fact label="Uzunluk">{num(f.body.split(/\s+/).filter(Boolean).length, 0)} sözcük</Fact>
            <Fact label="Haber Masası">{x.newsId ? 'Aktarıldı' : 'Aktarılmadı'}</Fact>
            {f.body.match(/^##\s+.+$/gm)?.length ? <div><h3 className="st-h3">Ara başlıklar</h3><ol className="st-text mt-1 list-decimal space-y-1 pl-5">{f.body.match(/^##\s+.+$/gm)!.map((h, i) => <li key={i}>{h.replace(/^##\s+/, '')}</li>)}</ol></div> : null}
          </>}
        </Column>

        <Column title={video ? (part ? `${two(at + 1)} • ${nameOf(part, at)}` : 'Bölüm') : 'Metin'} action={video && part && can ? <span className="flex shrink-0"><IconButton icon={ArrowUp} label="Bölümü yukarı taşı" disabled={!at} onClick={() => swap(at - 1)} /><IconButton icon={ArrowDown} label="Bölümü aşağı taşı" disabled={at === parts.length - 1} onClick={() => swap(at + 1)} /><IconButton icon={Trash2} label="Bölümü kaldır" disabled={parts.length < 2} onClick={() => setDrop(at)} /></span> : null}>
          <Field label={video ? 'Videonun başlığı' : 'Başlık'}><input className="st-input font-semibold" readOnly={!can} maxLength={240} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
          {x.meta.alternativeTitles?.length && can ? <details><summary className="st-meta cursor-pointer">Başka başlık önerileri</summary><div className="mt-2 flex flex-wrap gap-2">{x.meta.alternativeTitles.map((t) => <button key={t} type="button" onClick={() => setF({ ...f, title: t })} className="st-chip !h-auto !whitespace-normal py-1 text-left">{t}</button>)}</div></details> : null}
          {video ? part ? <>
            <Field label="Bölüm adı" className="mt-2"><input className="st-input" readOnly={!can} maxLength={160} placeholder={nameOf(part, at)} value={part.title} onChange={(e) => edit({ title: e.target.value })} /></Field>
            <Segmented className="mt-2" label="Bölüm alanı" value={field} onChange={setField} options={[{ id: 'text', label: 'Okunacak metin' }, { id: 'screen', label: part.screen ? 'Ekrandaki yazı ✓' : 'Ekrandaki yazı' }, { id: 'note', label: part.note ? 'Notum ✓' : 'Notum' }]} />
            {field === 'text' ? <Field label="Seslendirme bu metni okur" hint={`${num(part.text.length, 0)} karakter, yaklaşık ${mmss(lengthOf(part))}`}><textarea rows={11} className="st-input text-[16px] !leading-7" readOnly={!can} value={part.text} onChange={(e) => edit({ text: e.target.value })} /></Field>
              : field === 'screen' ? <Field label="Bölüm başında ekranda görünür, okunmaz" hint={`${part.screen.length} / 160 karakter. Stüdyo projesine alt bant yazısı olarak girer.`}><textarea rows={3} maxLength={160} className="st-input text-[16px]" readOnly={!can} value={part.screen} onChange={(e) => edit({ screen: e.target.value })} /></Field>
                : <Field label="Yalnız ekip görür; okunmaz ve videoya girmez"><textarea rows={6} maxLength={1000} className="st-input" readOnly={!can} value={part.note} onChange={(e) => edit({ note: e.target.value })} /></Field>}
            <div><h3 className="st-h3 mb-2">Bu bölümün kaynakları</h3>{used.length ? chips(used) : <p className="st-meta">Bölüme bağlı kaynak kaydı yok. Metnin geneli {whole.length ? whole.map((i) => sourceCode(d.sources, i)).join(', ') : 'hiçbir kaynağa bağlı değil'}{whole.length ? ' kaynaklarına dayanıyor.' : '.'}</p>}</div>
          </> : <p className="st-meta">Henüz bölüm yok.</p> : <>
            <Field label="Spot"><textarea rows={2} className="st-input" readOnly={!can} maxLength={600} value={f.spot} onChange={(e) => setF({ ...f, spot: e.target.value })} /></Field>
            <Field label="Metin" hint="Ara başlık için satıra ## ile başlayın."><textarea rows={20} className="st-input text-[16px] !leading-7" readOnly={!can} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
          </>}
          {video && part ? <div className="mt-2 flex items-center justify-between gap-3"><Button icon={ArrowLeft} disabled={!at} onClick={() => pick(at - 1)}>Önceki bölüm</Button><span className="st-meta tabular-nums">{at + 1} / {parts.length}</span><Button icon={ArrowRight} disabled={at === parts.length - 1} onClick={() => pick(at + 1)}>Sonraki bölüm</Button></div> : null}
          <div className="mt-2 flex flex-wrap items-start justify-between gap-3 border-t border-[rgb(var(--border-subtle))] pt-3"><Button icon={History} onClick={() => setModal('versions')}>Eski sürümler ({c.revisions.length})</Button><ReasonButton className="w-full sm:w-64" variant="primary" busy={busy} reason={saveReason} onClick={() => void save()}>Değişiklikleri kaydet</ReasonButton></div>
          {dirty && x.state === 'APPROVED' ? <Note tone="warn">Kaydederseniz metin onayı düşer.</Note> : null}
          {x.meta.socialCaption ? <details><summary className="cursor-pointer text-[14px] font-semibold text-[rgb(var(--color-text))]">Sosyal medya açıklaması</summary><p className="st-text mt-2 whitespace-pre-line">{x.meta.socialCaption}</p></details> : null}
        </Column>

        <Column title="AI yardımı ve kontrol">
          <form className="mt-2 space-y-3" onSubmit={(e) => { e.preventDefault(); if (!aiReason) setModal('ai') }}>
            <Field label="AI’a düzelttirin" hint="Tutar gösterilir; onaylamadan harcama olmaz."><textarea rows={4} maxLength={1200} disabled={!can} className="st-input" placeholder="Ör. daha anlaşılır yaz, tarihleri başa al" value={ask} onChange={(e) => setAsk(e.target.value)} /></Field>
            {can ? <div className="flex flex-wrap gap-1.5">{ASKS.map((t) => <button key={t} type="button" onClick={() => setAsk(t)} className="st-chip">{t}</button>)}</div> : null}
            {video ? <Segmented label="Düzeltmenin kapsamı" value={scope} onChange={setScope} options={[{ id: 'part', label: 'Bu bölüm' }, { id: 'all', label: 'Bütün metin' }]} /> : null}
            <ReasonButton type="submit" busy={busy} reason={aiReason}>Tutarı göster</ReasonButton>
          </form>
          {x.meta.warnings?.length ? <Note tone="warn"><details><summary className="cursor-pointer font-semibold">Yayından önce kontrol edin ({x.meta.warnings.length})</summary><ul className="mt-2 list-disc space-y-1 pl-4">{x.meta.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></details></Note> : null}
          <Fact label="Açık kontrol" tone={checks.length || blocks ? 'warn' : 'ok'}>{checks.length || blocks ? `dosyada ${checks.length}, yayın kontrolünde ${blocks}` : 'Yok'}</Fact>
          {checks[0] ? <button type="button" onClick={() => go('bulgular')} className="st-meta text-left hover:underline"><span className="line-clamp-3">{checks[0].text}</span></button> : null}
          <Fact label="Metnin kaynakları" tone={whole.length ? undefined : 'warn'}>{whole.length ? whole.map((i) => sourceCode(d.sources, i)).join(', ') : 'Bağlı kaynak yok'}</Fact>
          <Fact label="Metin onayı" tone={['APPROVED', 'PUBLISHED'].includes(x.state) ? (stale.length ? 'warn' : 'ok') : undefined}>{['APPROVED', 'PUBLISHED'].includes(x.state) ? (stale.length ? 'Verildi, güncel değil' : `Verildi${x.approvedAt ? `, ${date(x.approvedAt)}` : ''}`) : 'Bekliyor'}</Fact>
        </Column>
      </Columns>
      {c.tooLong ? <section className="st-panel p-4"><Voice c={c} ctx={ctx} /></section> : null}
      {modal === 'versions' ? <Versions c={c} can={can && !dirty} run={run} onClose={() => setModal(null)} /> : null}
      {modal === 'ai' ? <AskAi c={c} rid={d.research.id} busy={busy} what={scope === 'part' && part ? `yalnız ${at + 1}. bölüm` : 'bütün metin'} onClose={() => setModal(null)} send={async () => { if (await run(() => api('POST', `contents/${x.id}/revise`, { instruction }))) setModal(null) }} /> : null}
      {drop !== null ? <Confirm title="Bölümü kaldır" action="Kaldır" text="Bölüm, çekim listesiyle birlikte bu taslaktan çıkar. Kaydedene kadar kesinleşmez; eski sürüm silinmez." run={async () => { setParts((l) => l.filter((_, i) => i !== drop)); pick(Math.max(0, drop - 1)) }} onClose={() => setDrop(null)} /> : null}
    </div>
  )
}

/** Ücretli iş açık onayla başlar: tutar üst sınırı ve kapsam burada görünür. */
function AskAi({ c, rid, what, busy, send, onClose }: { c: ContentDetail; rid: string; what: string; busy: boolean; send: () => Promise<void>; onClose: () => void }) {
  const x = c.content
  const cost = useMercek<{ usd: number; leftUsd: number; model: string }>(`research/${rid}/content-estimate?type=${x.type}${x.group === 'VIDEO' ? `&seconds=${Math.max(30, Math.min(3600, Math.round((c.duration?.ms ?? 60_000) / 1000)))}` : ''}`)
  const over = !!cost.data && cost.data.usd > cost.data.leftUsd
  return (
    <Modal title="AI düzeltmesi" onClose={onClose}>
      <p className="st-text">Kapsam: {what}. AI yeni bir sürüm yazar; {x.revision}. sürüm silinmez, farkı görüp geri dönebilirsiniz.</p>
      <Fact label="Tahmini tutar" tone={over || cost.error ? 'warn' : undefined}>{cost.data ? `yaklaşık ${usd(cost.data.usd)} (${cost.data.model}); dosyanın kalan bütçesi ${usd(cost.data.leftUsd)}` : cost.error ? `okunamadı: ${cost.error}` : 'hesaplanıyor'}</Fact>
      {x.state === 'APPROVED' ? <Note tone="warn">Yeni sürüm metin onayını düşürür.</Note> : null}
      <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Vazgeç</Button><Button variant="primary" busy={busy} disabled={!cost.data} onClick={() => void send()}>Tutarı onayla ve yazdır</Button></div>
    </Modal>
  )
}

type Revision = { revision: number; title: string; spot: string; body: string; ai: boolean; at: string }
/** Sürümler ve iki sürümün farkı. Geri dönmek de yeni sürüm açar; hiçbir metin silinmez. */
function Versions({ c, can, run, onClose }: { c: ContentDetail; can: boolean; run: Ctx['run']; onClose: () => void }) {
  const x = c.content
  const [rev, setRev] = useState(c.revisions.find((r) => r.revision !== x.revision)?.revision ?? null)
  const old = useMercek<Revision>(rev === null ? null : `contents/${x.id}/revisions/${rev}`)
  const [back, setBack] = useState(false)
  const rows = old.data && old.data.revision === rev ? paragraphDiff(old.data.body, x.body) : null
  const changed = rows?.filter((r) => r.type !== 'same').length ?? 0
  if (back && rev !== null) return <Confirm title={`${rev}. sürüme dön`} action="Geri dön" text="Eski metin yeni bir sürüm olarak eklenir; hiçbir sürüm silinmez. Varsa onay düşer." run={async () => { if (await run(() => api('POST', `contents/${x.id}/revert`, { revision: rev }), 'Eski metin yeni sürüm olarak eklendi')) onClose() }} onClose={() => setBack(false)} />
  return (
    <Modal title="Sürümler" wide onClose={onClose}>
      <ul className="max-h-44 space-y-2 overflow-y-auto">{c.revisions.map((r) => <li key={r.revision}><button type="button" aria-pressed={r.revision === rev} disabled={r.revision === x.revision} onClick={() => setRev(r.revision)} className="st-row !min-h-11 disabled:cursor-default"><span className="font-semibold text-[rgb(var(--color-text))]">Sürüm {r.revision}{r.revision === x.revision ? ' • şimdiki' : ''}</span><span className="st-meta">{r.ai ? 'AI yazdı' : 'Editör kaydetti'} • {date(r.at)}</span></button></li>)}</ul>
      {rev === null ? <p className="st-meta">Başka sürüm yok.</p> : old.error ? <Note tone="err">Sürüm okunamadı: {old.error}</Note> : !rows ? <p className="st-meta" aria-busy="true">Sürüm okunuyor.</p> : <>
        <p className="st-text">{changed ? `${rev}. sürümden bu yana ${changed} bölüm değişti.` : `Metin ${rev}. sürümle aynı.`}{old.data!.title !== x.title ? ` Eski başlık: ${old.data!.title}` : ''}</p>
        <div className="max-h-[45vh] space-y-3 overflow-y-auto">{rows.filter((r) => r.type !== 'same').map((r, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-2">
            <div className={cn('rounded-lg p-3 text-[14px] leading-6', r.before ? 'bg-[rgb(var(--st-err-soft))] text-[rgb(var(--st-err))]' : 'st-inset st-meta')}><span className="block font-semibold">Eski</span>{r.before || 'Bu bölüm yoktu.'}</div>
            <div className={cn('rounded-lg p-3 text-[14px] leading-6', r.after ? 'bg-[rgb(var(--st-ok-soft))] text-[rgb(var(--st-ok))]' : 'st-inset st-meta')}><span className="block font-semibold">Şimdiki</span>{r.after || 'Bu bölüm çıkarıldı.'}</div>
          </div>
        ))}</div>
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Kapat</Button>{can ? <Button onClick={() => setBack(true)}>{rev}. sürüme dön</Button> : null}</div>
      </>}
    </Modal>
  )
}

export function Files({ c }: { c: ContentDetail }) {
  const x = c.content
  const { busy, act } = useAction()
  return (
    <div className="flex flex-wrap gap-2">
      <Button busy={busy} onClick={() => void act(async () => { const { srt } = await api<{ srt: string }>('GET', `contents/${x.id}/subtitles`); saveAs(URL.createObjectURL(new Blob([srt], { type: 'text/plain;charset=utf-8' })), 'mercek-altyazi.srt') })}>Altyazıyı indir</Button>
      {x.voice ? <Button busy={busy} onClick={() => void act(async () => saveAs(await blobUrl(`contents/${x.id}/audio`), 'mercek-ses.wav'))}>Sesi indir</Button> : null}
    </div>
  )
}

/** Yalnız stüdyoya sığmayan (20 dakikadan uzun) metinlerde; öbür videolar stüdyoda seslendirilir. */
type Estimate = { text: string; chars: number; seconds: number; freeLeft: number | null; overFree: boolean; cost: string; voice: { name: string } }
function Voice({ c, ctx: { run, busy, locked, s, d } }: { c: ContentDetail; ctx: Ctx }) {
  const x = c.content
  const [p, setP] = useState(x.meta.voiceProfile ?? 'arastirmaci-erkek')
  const [e, setE] = useState<Estimate | null>(null)
  const [src, setSrc] = useState<string | null>(null)
  const { busy: loading, act } = useAction()
  const at = x.voice?.at
  useEffect(() => { setSrc(null) }, [at])
  useEffect(() => () => { if (src) URL.revokeObjectURL(src) }, [src])
  return (
    <div className="space-y-3"><h2 className="st-h2">Ses</h2>
      <p className="st-text">Süre {mmss(c.duration?.ms ?? 0)} ({c.duration?.measured ? 'ses dosyasından' : 'tahmini'})</p>
      {x.voice ? <div className="space-y-2">{x.voice.stale ? <Note tone="warn">Ses eski metne ait; yeniden seslendirin.</Note> : null}{x.voice.note ? <Note tone="warn">{x.voice.note}</Note> : null}{src ? <audio controls src={src} className="w-full" /> : <Button busy={loading} onClick={() => void act(async () => setSrc(await blobUrl(`contents/${x.id}/audio`)))}>Dinle</Button>}</div> : null}
      {locked ? null : <><F label="Ses profili"><Sel value={p} onChange={setP} options={VOICE_PROFILE_IDS.map((v) => [v, s.names.voices[v]!] as const)} /></F>
        <Button busy={loading} disabled={!s.flags.MERCEK_TTS_ENABLED || d.research.busy} onClick={() => void act(async () => setE(await api<Estimate>('GET', `contents/${x.id}/voice-estimate?profile=${p}`)))}>{x.voice ? 'Yeniden seslendir' : 'Seslendir'}</Button>
        {!s.flags.MERCEK_TTS_ENABLED ? <p className="st-meta">Seslendirme bu sunucuda kapalı (MERCEK_TTS_ENABLED).</p> : null}</>}
      <Files c={c} />
      {e ? <Modal title="Seslendirme onayı" onClose={() => setE(null)}>
        <p className="st-text"><strong>{num(e.chars, 0)}</strong> karakter, yaklaşık {mmss(e.seconds * 1000)}. Ses: {e.voice.name}. {e.cost}.</p>
        {e.freeLeft !== null ? <Fact label="Bu ayki ücretsiz kotadan kalan" tone={e.overFree ? 'err' : undefined}>{num(e.freeLeft, 0)} karakter</Fact> : null}
        <div className="st-inset st-text max-h-64 overflow-y-auto p-3">{e.text}</div>
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setE(null)}>Vazgeç</Button><Button variant="primary" busy={busy} onClick={async () => { if (await run(() => api('POST', `contents/${x.id}/voice`, { profile: p, chars: e.chars }))) setE(null) }}>Seslendir</Button></div>
      </Modal> : null}
    </div>
  )
}
