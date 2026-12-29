'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Check as CheckMark, CircleStop, Film, Loader2, Mic, MonitorPlay, Play, Plus, Send, Smartphone, Upload, type LucideIcon } from 'lucide-react'
import toast from 'react-hot-toast'
import { date, useUrlParams } from '@/components/admin/apiMerkezi/client'
import { Badge, Btn, Check, Confirm, F, FIELD, Load, Modal, Sel, useAction } from '@/components/admin/apiMerkezi/ui'
import { CONTENT_TYPE_IDS, CONTENT_TYPES, DEPTH_CEILING, DEPTH_LABEL, DEPTHS, DURATION_MAX, DURATION_MIN, LABEL_TEXT, PROFILE_IDS, STATE_LABEL, VIDEO_ASPECTS, type ContentTypeId } from '@/lib/mercek/config'
import { STUDIO } from '@/lib/mercek/steps'
import { cn } from '@/lib/utils'
import { DocView } from './Belge'
import { ACCEPT, api, CLAIM_KIND, CLAIM_STATUS, ENTITY, stateTone, uploadDocument, usd, useMercek, usePoll, VERIFICATION, type Claim, type ContentDetail, type Detail, type Doc, type EventT, type LinkT, type Note, type Plan, type Source, type Status, AREA } from './client'
import { Harita } from './Harita'
import { Editor } from './Icerik'

const MUTED = 'text-[rgb(var(--color-muted))]'
const PANEL = 'min-w-0 rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]'
/** Araştırma adımının bölümleri; «yaz» ikinci adımdır. */
const TABS = [['dosya', 'Bulgular'], ['kaynaklar', 'Kaynaklar'], ['iliskiler', 'İlişkiler'], ['kronoloji', 'Kronoloji'], ['sohbet', 'Soru sor']] as const
type Tab = (typeof TABS)[number][0]
export type Ctx = { d: Detail; s: Status; reload: () => void; run: (f: () => Promise<unknown>, done?: string) => Promise<boolean>; busy: boolean; locked: boolean; /** Video projesini kurar (varsa bulur) ve stüdyoyu açar. */ studio: (contentId: string) => Promise<boolean> }

export function Arastirma({ id }: { id: string }) {
  const router = useRouter()
  const search = useSearchParams()
  const { write } = useUrlParams()
  const q = useMercek<Detail>(`research/${id}`)
  const st = useMercek<Status>('status')
  const [content, setContent] = useState<string | null>(search.get('icerik'))
  const [writing, setWriting] = useState(search.get('bolum') === 'yaz')
  const [tab, setTab] = useState<Tab>(TABS.find(([t]) => t === search.get('bolum'))?.[0] ?? 'dosya')
  const [opening, setOpening] = useState(false)
  const c = useMercek<ContentDetail>(content ? `contents/${content}` : null)
  const { busy, act } = useAction()
  const reloadQ = q.reload
  const reloadS = st.reload
  const reloadC = c.reload
  const reload = useCallback(() => { void reloadQ(); void reloadS(); void reloadC() }, [reloadQ, reloadS, reloadC])
  const working = !!q.data?.research.busy
  usePoll(working, reload)

  const show = (to: { tab?: Tab; yaz?: boolean; icerik?: string | null }) => {
    if (to.tab) setTab(to.tab)
    setWriting(!!to.yaz)
    setContent(to.icerik ?? null)
    write({ bolum: to.yaz ? 'yaz' : to.tab && to.tab !== 'dosya' ? to.tab : null, icerik: to.icerik ?? null })
    window.scrollTo({ top: 0 })
  }
  const studio = async (cid: string) => {
    setOpening(true)
    const ok = await act(async () => { const { projectId } = await api<{ projectId: string }>('POST', `contents/${cid}/media-studio`, {}); router.push(STUDIO(projectId)) })
    if (!ok) setOpening(false)
    return ok
  }

  // İş bitince son durum bir kez daha okunur. Yeni yazılan video senaryosu doğrudan stüdyoda açılır.
  const before = useRef<Set<string> | null>(null)
  const job = q.data?.research.job
  useEffect(() => {
    if (!job || !q.data) return
    if (working) { before.current ??= new Set(q.data.contents.map((x) => x.id)); return }
    const old = before.current
    if (!old) return
    before.current = null
    reload()
    if (job.error) return void toast.error(job.error, { duration: 9000 })
    if (job.kind !== 'CONTENT') return
    const made = q.data.contents.find((x) => !old.has(x.id))
    if (!made) return void toast.success('Yeni sürüm hazır')
    show({ icerik: made.id })
    if (CONTENT_TYPES[made.type].group !== 'VIDEO') return void toast.success('Yazı hazır')
    toast.success('Senaryo hazır; stüdyo açılıyor')
    void studio(made.id)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- yalnız iş durumu değişince çalışır
  }, [job, working, reload])

  return (
    <Load q={q}>{() => <Load q={st}>{() => {
      const d = q.data!
      const s = st.data!
      const r = d.research
      const ctx: Ctx = { d, s, reload, busy, locked: r.state === 'ARCHIVED' || !s.can.research, run: async (f, done) => { const ok = await act(f, done); reload(); return ok }, studio }
      const open = c.data && c.data.content.id === content ? c.data : null
      const inWrite = writing || !!content
      const ready = r.own ? hasMaterial(d) : d.claims.length > 0
      const videos = d.contents.filter((x) => CONTENT_TYPES[x.type].group === 'VIDEO' && !['REJECTED', 'ARCHIVED'].includes(x.state))
      const target = videos.find((x) => x.id === content) ?? videos[0]
      const writingNow = r.busy && r.job?.kind === 'CONTENT'
      return (
        <div className="mx-auto max-w-6xl space-y-5">
          <Head ctx={ctx} />
          <ol aria-label="Adımlar" className="grid gap-2 sm:grid-cols-3">
            <Step n={1} on={!inWrite} done={ready} title={r.own ? 'Malzeme' : 'Araştırma'} note={r.own ? (ready ? `${d.sources.length} kaynak ve belge` : 'Metninizi ve belgelerinizi ekleyin') : r.busy && !writingNow ? 'Sürüyor' : ready ? `${d.claims.length} bulgu, ${d.sources.length} kaynak` : 'Planı görüp başlatın'} onClick={() => show({ tab: 'dosya' })} />
            <Step n={2} on={inWrite} done={d.contents.length > 0} title="Senaryo" note={writingNow ? 'Yazılıyor' : d.contents.length ? `${d.contents.length} metin hazır` : 'Ne anlatılacağını yazdırın'} onClick={() => show({ yaz: true })} />
            <Step n={3} on={false} done={!!target?.project_id} title="Stüdyo" note={opening ? 'Açılıyor' : target ? 'Seslendirin, görüntüleri yerleştirin' : 'Video senaryosu yazılınca açılır'} busy={opening} disabled={!target || opening || (ctx.locked && !target.project_id)} onClick={() => target && (ctx.locked ? router.push(STUDIO(target.project_id!)) : void studio(target.id))} />
          </ol>

          {!inWrite ? (
            <>
              {r.own ? <section aria-label="Malzeme" className={cn(PANEL, 'p-5 sm:p-6')}><SourcePanel ctx={ctx} /></section> : (
                <section aria-label="Araştırma" className={PANEL}>
                  <div role="tablist" aria-label="Araştırma bölümleri" className="flex gap-1 overflow-x-auto border-b border-[rgb(var(--color-border))] px-3">{TABS.map(([t, l]) => <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => show({ tab: t })} className={cn('whitespace-nowrap border-b-2 px-3 py-3 text-sm', tab === t ? 'border-[rgb(var(--color-brand))] font-semibold' : `border-transparent ${MUTED} hover:text-[rgb(var(--color-text))]`)}>{l}</button>)}</div>
                  <div className="p-5 sm:p-6">{tab === 'kaynaklar' ? <SourcePanel ctx={ctx} /> : tab === 'iliskiler' ? <MapTab ctx={ctx} /> : tab === 'kronoloji' ? <Timeline ctx={ctx} /> : tab === 'sohbet' ? <Chat ctx={ctx} /> : <FileTab ctx={ctx} />}</div>
                </section>
              )}
              {ready && !r.busy && !ctx.locked ? <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-5 py-3 shadow-lg"><p className="text-sm">{r.own ? 'Malzemeniz tamamsa senaryoya geçin.' : 'Araştırma hazır. Şimdi ne anlatacağınızı seçin.'}</p><Btn kind="primary" onClick={() => show({ yaz: true })}>Senaryoya geç</Btn></div> : null}
            </>
          ) : content ? (open ? <Editor key={`${open.content.id}:${open.content.revision}`} c={open} ctx={ctx} opening={opening} back={() => show({ yaz: true })} /> : <Load q={c}>{() => null}</Load>) : (
            <Write ctx={ctx} onOpen={(cid) => show({ icerik: cid })} />
          )}
        </div>
      )
    }}</Load>}</Load>
  )
}

const hasMaterial = (d: Detail) => d.sources.some((x) => ['READ', 'QUOTE_OK', 'CONFIRMED'].includes(x.verification) || (!!x.documentId && x.verification === 'UNREAD'))
function Step({ n, on, done, title, note, busy, disabled, onClick }: { n: number; on: boolean; done: boolean; title: string; note: string; busy?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <li><button type="button" aria-current={on ? 'step' : undefined} disabled={disabled} onClick={onClick} className={cn('flex w-full items-center gap-3 rounded-2xl border bg-[rgb(var(--color-card))] px-4 py-3 text-left transition-colors disabled:cursor-not-allowed', on ? 'border-[rgb(var(--color-brand))]' : 'border-[rgb(var(--color-border))] enabled:hover:border-[rgb(var(--border-strong))]')}>
      <span aria-hidden className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums', on ? 'bg-[rgb(var(--color-brand))] text-white' : done ? 'bg-emerald-600 text-white' : 'bg-[rgb(var(--color-surface))]')}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : done && !on ? <CheckMark className="h-4 w-4" /> : n}</span>
      <span className="min-w-0"><span className={cn('block text-[15px] font-semibold', disabled && MUTED)}>{title}</span><span className={cn('block truncate text-xs', MUTED)}>{note}</span></span>
    </button></li>
  )
}

export const H = ({ children, right }: { children: ReactNode; right?: ReactNode }) => <div className="mb-2 flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">{children}</h3>{right}</div>

function Head({ ctx: { d, s, run, busy, locked } }: { ctx: Ctx }) {
  const r = d.research
  const [ask, setAsk] = useState<null | 'start' | 'archive' | 'edit'>(null)
  const label = r.state === 'RESEARCH_COMPLETE' ? 'Yeniden araştır' : r.stalled || ['PAUSED', 'FAILED', 'NEEDS_SOURCES'].includes(r.state) ? 'Devam et' : 'Araştırmayı başlat'
  return (
    <header>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-72"><h1 className="text-xl font-bold leading-snug tracking-tight sm:text-2xl">{r.title}</h1>
          <p className={cn('mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs', MUTED)}>{r.own && r.state === 'DRAFT' && !r.stalled ? null : <Badge tone={r.stalled ? 'warn' : stateTone(r.state)}>{r.stalled ? 'Yarıda kaldı' : STATE_LABEL[r.state]}</Badge>}{r.own ? <span>Kendi araştırmam</span> : <><span>{DEPTH_LABEL[r.depth]}</span><span>{s.names.profiles[r.profile]}</span><span>{r.webSearch ? 'Web araması açık' : 'Web araması kapalı'}</span></>}<span>{usd(d.cost.usd)} harcandı, sınır {usd(capOf(r.limits.maxCostUsd, s))}</span></p></div>
        <div className="flex flex-wrap gap-2">
          {r.busy ? <Btn kind="danger" busy={busy} onClick={() => void run(() => api('POST', `research/${r.id}/stop`), 'Durduruldu; bulunanlar kaydedildi')}><CircleStop className="h-4 w-4" aria-hidden />Durdur</Btn> : r.plan && !locked ? <Btn kind={r.state === 'RESEARCH_COMPLETE' ? 'ghost' : 'primary'} disabled={!s.ready} title={s.blockText ?? undefined} onClick={() => setAsk('start')}><Play className="h-4 w-4" aria-hidden />{label}</Btn> : null}
          {!locked && !r.busy ? <Btn onClick={() => setAsk('edit')}>Düzenle</Btn> : null}
          {s.can.research && !r.busy ? <Btn onClick={() => (r.state === 'ARCHIVED' ? void run(() => api('POST', `research/${r.id}/archive`, { on: false }), 'Arşivden çıkarıldı') : setAsk('archive'))}>{r.state === 'ARCHIVED' ? 'Arşivden çıkar' : 'Arşivle'}</Btn> : null}
        </div>
      </div>
      <div aria-live="polite">
        {r.busy && r.job?.kind !== 'CONTENT' ? <p className="mt-3 flex items-center gap-2 text-sm text-[rgb(var(--text-link))]"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{r.job?.kind === 'PLAN' ? 'Plan hazırlanıyor' : r.job?.kind === 'CHAT' ? 'Yanıt hazırlanıyor' : r.job?.kind === 'VOICE' ? 'Seslendiriliyor' : `${r.stepText ?? 'Araştırılıyor'}${r.step === 'SEARCH' ? ` (tur ${r.round + 1}/${r.limits.searchRounds})` : ''}`}. Sayfayı kapatabilirsiniz.</p> : null}
        {r.stateReason && !r.busy ? <p className="mt-3 text-sm text-amber-700 dark:text-amber-300">{r.stateReason}</p> : null}
        {r.job?.error && !r.busy && r.job.error !== r.stateReason ? <p role="alert" className="mt-3 text-sm text-red-600">{r.job.error}</p> : null}
        {!s.ready ? <p className={cn('mt-3 text-sm', MUTED)}>{s.blockText} Dosya elle doldurulabilir.</p> : null}
      </div>
      {ask === 'start' ? <Start d={d} s={s} onClose={() => setAsk(null)} run={run} label={label} /> : null}
      {ask === 'edit' ? <EditResearch d={d} s={s} onClose={() => setAsk(null)} run={run} /> : null}
      {ask === 'archive' ? <Confirm title="Araştırmayı arşivle" action="Arşivle" text="Dosya silinmez. Arşivdeyken değiştirilemez; istediğiniz zaman geri çıkarabilirsiniz." run={() => run(() => api('POST', `research/${r.id}/archive`, { on: true }))} onClose={() => setAsk(null)} /> : null}
    </header>
  )
}
function Start({ d, s, onClose, run, label }: { d: Detail; s: Ctx['s']; onClose: () => void; run: Ctx['run']; label: string }) {
  const r = d.research
  const [from, setFrom] = useState('')
  const [busy, setBusy] = useState(false)
  const again = r.state === 'RESEARCH_COMPLETE'
  return (
    <Modal title={label} onClose={onClose}>
      <p className="text-sm">Tahmini üst tutar <strong>{usd(d.estimate.totalUsd)}</strong>. Bu araştırmada en çok {usd(capOf(r.limits.maxCostUsd, s))} harcanabilir; sınır dolarsa araştırma durur, bulunanlar kalır.</p>
      <ul className="space-y-1 text-sm">{d.estimate.steps.map((x) => <li key={x.name} className="flex justify-between gap-3"><span className={MUTED}>{x.name}</span><span className="tabular-nums">{usd(x.usd)}</span></li>)}</ul>
      <p className={cn('text-xs', MUTED)}>En çok {r.limits.maxSources} kaynak, {r.limits.maxMinutes} dakika. Şimdiye kadar {usd(d.cost.usd)} harcandı.</p>
      {again || d.claims.length ? <F label="Nereden başlasın?"><Sel value={from} onChange={setFrom} options={[['', again ? 'Baştan' : 'Kaldığı yerden'], ['SEARCH', 'Yeni kaynak aramasından'], ['DOCS', 'Belge incelemesinden'], ['ANALYZE', 'Yalnız analizden'], ['VERIFY', 'Yalnız karşı doğrulamadan']]} /></F> : null}
      <div className="flex justify-end gap-2"><Btn onClick={onClose}>Vazgeç</Btn><Btn kind="primary" busy={busy} onClick={async () => { setBusy(true); const ok = await run(() => api('POST', `research/${r.id}/start`, { estimateUsd: d.estimate.totalUsd, ...(from ? { from } : {}) })); setBusy(false); if (ok) onClose() }}>Planı ve tutarı onayla</Btn></div>
    </Modal>
  )
}
function EditResearch({ d, s, onClose, run }: { d: Detail; s: Status; onClose: () => void; run: Ctx['run'] }) {
  const r = d.research
  const [f, setF] = useState({ title: r.title, question: r.question, purpose: r.purpose, profile: r.profile as string, depth: r.depth as string, webSearch: r.webSearch, max: String(r.limits.maxCostUsd) })
  const set = (k: keyof typeof f) => (v: string | boolean) => setF((x) => ({ ...x, [k]: v }))
  const save = async () => {
    const max = Number(f.max.replace(',', '.'))
    const ok = await run(() => api('PATCH', `research/${r.id}`, { title: f.title, purpose: f.purpose, profile: f.profile, webSearch: f.webSearch, ...(f.question !== r.question ? { question: f.question } : {}), ...(f.depth !== r.depth ? { depth: f.depth } : {}), ...(max !== r.limits.maxCostUsd ? { maxCostUsd: max } : {}) }), 'Kaydedildi')
    if (ok) onClose()
  }
  return (
    <Modal title="Araştırmayı düzenle" onClose={onClose}>
      <F label="Başlık"><input className={FIELD} value={f.title} onChange={(e) => set('title')(e.target.value)} /></F>
      <F label="Konu ya da soru" hint="Değişirse plan onayı düşer."><textarea rows={3} className={AREA} value={f.question} onChange={(e) => set('question')(e.target.value)} /></F>
      <F label="Amaç"><textarea rows={2} className={AREA} value={f.purpose} onChange={(e) => set('purpose')(e.target.value)} /></F>
      <div className="grid gap-3 sm:grid-cols-2">{r.own ? null : <><F label="Derinlik"><Sel value={f.depth} onChange={set('depth')} options={DEPTHS.map((x) => [x, DEPTH_LABEL[x]] as const)} /></F><F label="Profil"><Sel value={f.profile} onChange={set('profile')} options={PROFILE_IDS.map((x) => [x, s.names.profiles[x]!] as const)} /></F></>}
        <F label="En yüksek harcama ($)" hint={`En çok ${DEPTH_CEILING.maxCostUsd}. Derinlik değişince sıfırlanır.`}><input inputMode="decimal" className={FIELD} value={f.max} onChange={(e) => set('max')(e.target.value)} /></F></div>
      {r.own ? null : <Check checked={f.webSearch} onChange={set('webSearch')}>Kaynak araştırması (web araması)</Check>}
      <div className="flex justify-end gap-2"><Btn onClick={onClose}>Vazgeç</Btn><Btn kind="primary" onClick={() => void save()}>Kaydet</Btn></div>
    </Modal>
  )
}

// ── Sol panel ───────────────────────────────────────────────────────────────
function SourcePanel({ ctx }: { ctx: Ctx }) {
  const { d, run, busy, locked } = ctx
  const [view, setView] = useState<Source | null>(null)
  const [doc, setDoc] = useState<Doc | null>(null)
  const [add, setAdd] = useState(false)
  const [over, setOver] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const upload = (files: File[]) => run(async () => { for (const f of files) await uploadDocument(d.research.id, f) }, 'Belge yüklendi')
  return (
    <div className="space-y-6">
      {locked ? null : (
        <div onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); const l = Array.from(e.dataTransfer.files); if (l.length) void upload(l) }} className={cn('flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-dashed px-5 py-5', over ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand)/0.06)]' : 'border-[rgb(var(--color-border))]')}>
          <p className="min-w-0 flex-1 basis-60 text-sm"><span className="block font-semibold">Belgeleri buraya bırakın</span><span className={MUTED}>PDF, görsel ya da düz metin; dosya başına 15 MB.</span></p>
          <span className="flex flex-wrap gap-2"><Btn busy={busy} onClick={() => picker.current?.click()}><Upload className="h-4 w-4" aria-hidden />Dosya seç</Btn><Btn onClick={() => setAdd(true)}>Bağlantı ya da haber ekle</Btn></span>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
      <section><H>Kaynaklar ({d.sources.filter((s) => !s.documentId).length})</H>
        <ul className="space-y-1">{d.sources.filter((s) => !s.documentId).map((s) => { const v = VERIFICATION[s.verification]!; return <li key={s.id}><button type="button" onClick={() => setView(s)} className="w-full rounded-lg px-2 py-2 text-left hover:bg-slate-500/10"><span className="line-clamp-2 text-sm">{s.name}</span><span className={cn('mt-1 flex flex-wrap items-center gap-1.5 text-[11px]', MUTED)}><Badge tone={v[1]}>{v[0]}</Badge>{s.kindText}{s.suspicious ? <Badge tone="bad">Şüpheli metin</Badge> : null}</span></button></li> })}</ul>
        {!d.sources.some((s) => !s.documentId) ? <p className={cn('text-sm', MUTED)}>Henüz kaynak yok.</p> : null}
      </section>
      <section><H>Belgeler ({d.documents.length})</H>
        <input ref={picker} hidden type="file" multiple accept={ACCEPT} onChange={(e) => { const l = Array.from(e.target.files ?? []); e.target.value = ''; if (l.length) void upload(l) }} />
        <ul className="space-y-1">{d.documents.map((x) => { const s = d.sources.find((y) => y.documentId === x.id); return <li key={x.id} className="rounded-lg px-2 py-2 hover:bg-slate-500/10"><button type="button" className="block w-full truncate text-left text-sm" onClick={() => setDoc(x)}>{x.name}</button><span className="mt-1 flex flex-wrap items-center gap-1.5">{d.research.own ? null : <Badge tone={x.status === 'ANALYZED' ? 'ok' : x.status === 'FAILED' ? 'bad' : 'mute'}>{x.status === 'ANALYZED' ? 'İncelendi' : x.status === 'FAILED' ? 'İncelenemedi' : 'Bekliyor'}</Badge>}{s ? <button type="button" onClick={() => setView(s)}><Badge tone={VERIFICATION[s.verification]![1]}>{VERIFICATION[s.verification]![0]}</Badge></button> : null}</span></li> })}</ul>
        {!d.documents.length ? <p className={cn('text-sm', MUTED)}>Henüz belge yok.</p> : null}
      </section>
      </div>
      <Notes ctx={ctx} />
      {view ? <SourceView s={d.sources.find((x) => x.id === view.id) ?? view} ctx={ctx} onClose={() => setView(null)} /> : null}
      {doc ? <DocView doc={doc} onClose={() => setDoc(null)} /> : null}
      {add ? <AddSource ctx={ctx} onClose={() => setAdd(false)} /> : null}
    </div>
  )
}
function SourceView({ s, ctx: { s: st, run, busy }, onClose }: { s: Source; ctx: Ctx; onClose: () => void }) {
  const set = (verification: string) => void run(() => api('POST', `sources/${s.id}/review`, { verification }), 'Karar kaydedildi')
  const v = VERIFICATION[s.verification]!
  return (
    <Modal title={s.name} wide onClose={onClose}>
      <p className="flex flex-wrap items-center gap-2 text-sm"><Badge tone={v[1]}>{v[0]}</Badge>{s.kindText}{s.note ? <span className={MUTED}>{s.note}</span> : null}</p>
      {s.suspicious ? <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300">Bu metin yapay zekâya talimat vermeye çalışan ifadeler içeriyor. İçerik yalnız veri olarak işlendi; kaynağa temkinli yaklaşın.</p> : null}
      <dl className="grid gap-2 text-sm sm:grid-cols-2"><div><dt className={MUTED}>Yayın tarihi</dt><dd>{s.publishedAt ? date(s.publishedAt) : 'Bilinmiyor'}</dd></div><div><dt className={MUTED}>Erişim tarihi</dt><dd>{date(s.accessedAt)}</dd></div>{s.url ? <div className="min-w-0 sm:col-span-2"><dt className={MUTED}>Adres</dt><dd><a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-[rgb(var(--text-link))] underline">{s.url}</a></dd></div> : null}</dl>
      {s.finding ? <div><h3 className="text-sm font-semibold">Elde edilen bilgi</h3><p className="mt-1 text-sm">{s.finding}</p></div> : null}
      {s.quote ? <blockquote className="border-l-2 border-[rgb(var(--color-brand))] pl-3 text-sm">“{s.quote}”{s.location && !s.location.startsWith('haber:') ? <span className={cn('block text-xs', MUTED)}>{s.location}</span> : null}</blockquote> : null}
      {s.excerpt ? <div><h3 className="text-sm font-semibold">Okunan metinden</h3><p className={cn('mt-1 whitespace-pre-line text-sm', MUTED)}>{s.excerpt}</p></div> : null}
      {st.can.approve ? <div className="flex flex-wrap gap-2"><Btn busy={busy} disabled={['UNREAD', 'UNREACHABLE'].includes(s.verification)} onClick={() => set('CONFIRMED')}>Kaynağı onayla</Btn><Btn kind="danger" busy={busy} onClick={() => set('REJECTED')}>Reddet</Btn></div> : null}
    </Modal>
  )
}
function AddSource({ ctx: { d, run }, onClose }: { ctx: Ctx; onClose: () => void }) {
  const [url, setUrl] = useState('')
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<Array<{ id: string; title: string; summary: string; publishedAt: string | null }> | null>(null)
  const { busy, act } = useAction()
  return (
    <Modal title="Kaynak ekle" onClose={onClose}>
      <form className="space-y-2" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api('POST', `research/${d.research.id}/sources`, { url: url.trim() }), 'Kaynak eklendi')) onClose() }}><F label="Web adresi" hint="Sayfa hemen okunur; ücretli çağrı yapılmaz."><input type="url" required className={FIELD} placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} /></F><Btn type="submit" kind="primary">Ekle</Btn></form>
      <form className="space-y-2 border-t border-[rgb(var(--color-border))] pt-4" onSubmit={(e) => { e.preventDefault(); void act(async () => setHits((await api<{ items: NonNullable<typeof hits> }>('GET', `archive?q=${encodeURIComponent(q)}`)).items)) }}><F label="NaHaber arşivinde ara"><input required minLength={4} className={FIELD} value={q} onChange={(e) => setQ(e.target.value)} /></F><Btn type="submit" busy={busy}>Ara</Btn></form>
      {hits ? hits.length ? <ul className="divide-y divide-[rgb(var(--color-border))]">{hits.map((h) => <li key={h.id} className="flex items-start justify-between gap-3 py-2"><span className="min-w-0 text-sm">{h.title}<span className={cn('block text-xs', MUTED)}>{date(h.publishedAt)}</span></span><Btn onClick={() => void run(() => api('POST', `research/${d.research.id}/sources`, { newsId: h.id }), 'Haber eklendi')}>Ekle</Btn></li>)}</ul> : <p className={cn('text-sm', MUTED)}>Eşleşen haber yok.</p> : null}
    </Modal>
  )
}
const NOTE_KIND = { OPEN_QUESTION: 'Cevapsız sorular', CONTRADICTION: 'Çelişkiler', COUNTERVIEW: 'Karşı görüşler', NOTE: 'Notlar' } as const
function Notes({ ctx: { d, run, busy, locked } }: { ctx: Ctx }) {
  const [text, setText] = useState('')
  const [kind, setKind] = useState('NOTE')
  const item = (n: Note) => <li key={n.id} className="text-sm"><label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={n.resolved} disabled={locked} onChange={(e) => void run(() => api('PATCH', `notes/${n.id}`, { resolved: e.target.checked }))} /><span className={cn(n.resolved && 'line-through opacity-60')}>{n.body}</span></label></li>
  return (
    <section className="space-y-4">
      {(Object.keys(NOTE_KIND) as Array<keyof typeof NOTE_KIND>).map((k) => { const l = d.notes.filter((n) => n.kind === k); return l.length ? <div key={k}><H>{NOTE_KIND[k]}</H><ul className="space-y-1.5">{l.map(item)}</ul></div> : null })}
      {locked ? null : <details><summary className={cn('cursor-pointer text-sm', MUTED)}>Not ekle</summary><form className="mt-3 max-w-xl space-y-2" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api('POST', `research/${d.research.id}/notes`, { kind, body: text }))) setText('') }}><Sel label="Not türü" value={kind} onChange={setKind} options={[['NOTE', 'Not'], ['OPEN_QUESTION', 'Cevapsız soru'], ['CONTRADICTION', 'Çelişki'], ['COUNTERVIEW', 'Karşı görüş']]} /><textarea aria-label="Not" required rows={2} className={AREA} value={text} onChange={(e) => setText(e.target.value)} /><Btn type="submit" busy={busy}>Kaydet</Btn></form></details>}
    </section>
  )
}

// ── Orta panel ──────────────────────────────────────────────────────────────
function FileTab({ ctx }: { ctx: Ctx }) {
  const { d, s, run, busy, locked } = ctx
  const r = d.research
  const [edit, setEdit] = useState(false)
  const p = r.plan
  const list = (t: string, l: string[]) => (l.length ? <div><h4 className={cn('text-xs font-medium', MUTED)}>{t}</h4><ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">{l.map((x, i) => <li key={i}>{x}</li>)}</ul></div> : null)
  const plan = (
      <section><H right={locked || r.busy ? null : <span className="flex gap-2">{p ? <Btn onClick={() => setEdit(true)}>Planı düzenle</Btn> : <Btn onClick={() => setEdit(true)}>Elle yaz</Btn>}<Btn kind={p ? 'ghost' : 'primary'} busy={busy} disabled={!s.ready} title={s.blockText ?? undefined} onClick={() => void run(() => api('POST', `research/${r.id}/plan`))}>{p ? 'Yeniden hazırlat' : 'Planı hazırlat'}</Btn></span>}>Araştırma planı</H>
        {p ? <div className="space-y-3"><p className="text-sm">{p.purpose}</p>{p.scope ? <p className={cn('text-sm', MUTED)}>{p.scope}</p> : null}<div className="grid gap-3 md:grid-cols-2">{list('Araştırma soruları', p.questions)}{list('Bakılacak kaynaklar', p.sourceTargets)}{list('Riskler', p.risks ?? [])}{list('Eksik bilgi', p.missing ?? [])}</div><p className={cn('text-xs', MUTED)}>{r.planApprovedAt ? `Plan ${date(r.planApprovedAt)} tarihinde onaylandı.` : `Onay bekliyor. Tahmini üst tutar ${usd(d.estimate.totalUsd)}.`}</p></div> : <p className={cn('text-sm', MUTED)}>{r.question}</p>}
      </section>
  )
  return (
    <div className="space-y-6">
      {d.claims.length ? <Trust ctx={ctx} /> : null}
      {d.claims.length || r.summary ? <>{r.summary ? <section><H>Özet</H><p className="whitespace-pre-line text-sm leading-relaxed">{r.summary}</p></section> : null}

      <Claims ctx={ctx} /><details><summary className="cursor-pointer text-sm font-semibold">Araştırma planı</summary><div className="mt-3">{plan}</div></details></> : <>{plan}<Claims ctx={ctx} /></>}
      {r.log.length ? <details><summary className="cursor-pointer text-sm font-semibold">Araştırma günlüğü</summary><ol className="mt-2 space-y-1 text-xs">{[...r.log].reverse().map((l, i) => <li key={i} className={MUTED}>{date(new Date(l.at).toISOString())} · {l.note}</li>)}</ol></details> : null}
      {edit ? <PlanEdit ctx={ctx} onClose={() => setEdit(false)} /> : null}
    </div>
  )
}
const FIELDS = [['questions', 'Araştırma soruları'], ['sourceTargets', 'Bakılacak kaynaklar'], ['searchQueries', 'Arama sorguları'], ['risks', 'Riskler'], ['missing', 'Eksik bilgi']] as const
function PlanEdit({ ctx: { d, run }, onClose }: { ctx: Ctx; onClose: () => void }) {
  const p: Plan = d.research.plan ?? { purpose: '', scope: '', questions: [d.research.question.slice(0, 300)], sourceTargets: [], searchQueries: [], risks: [], missing: [] }
  const [purpose, setPurpose] = useState(p.purpose)
  const [scope, setScope] = useState(p.scope)
  const [l, setL] = useState(() => Object.fromEntries(FIELDS.map(([k]) => [k, (p[k] ?? []).join('\n')])) as Record<string, string>)
  return (
    <Modal title="Araştırma planı" wide onClose={onClose}>
      <F label="Amaç"><textarea rows={2} className={AREA} value={purpose} onChange={(e) => setPurpose(e.target.value)} /></F><F label="Kapsam"><textarea rows={2} className={AREA} value={scope} onChange={(e) => setScope(e.target.value)} /></F>
      <div className="grid gap-3 sm:grid-cols-2">{FIELDS.map(([k, t]) => <F key={k} label={t} hint="Her satıra bir madde"><textarea rows={4} className={AREA} value={l[k]} onChange={(e) => setL((x) => ({ ...x, [k]: e.target.value }))} /></F>)}</div>
      <div className="flex justify-end gap-2"><Btn onClick={onClose}>Vazgeç</Btn><Btn kind="primary" onClick={async () => { if (await run(() => api('PUT', `research/${d.research.id}/plan`, { ...(p.title ? { title: p.title } : {}), purpose, scope, ...Object.fromEntries(FIELDS.map(([k]) => [k, l[k]!.split('\n').map((x) => x.trim()).filter(Boolean)])) }), 'Plan kaydedildi')) onClose() }}>Kaydet</Btn></div>
    </Modal>
  )
}
function Claims({ ctx }: { ctx: Ctx }) {
  const { d, s, locked } = ctx
  const [open, setOpen] = useState<Claim | 'new' | null>(null)
  return (
    <section><H right={locked ? null : <Btn onClick={() => setOpen('new')}>İddia ekle</Btn>}>İddialar ({d.claims.length})</H>
      {d.claims.length ? <ul className="divide-y divide-[rgb(var(--color-border))]">{d.claims.map((c) => { const v = CLAIM_STATUS[c.status]!; return <li key={c.id}><button type="button" disabled={!s.can.approve || locked} onClick={() => setOpen(c)} className="w-full py-3 text-left enabled:hover:text-[rgb(var(--text-link))]"><span className={cn('block text-sm', c.main && 'font-semibold')}>{c.text}</span><span className={cn('mt-1 flex flex-wrap items-center gap-2 text-xs', MUTED)}><Badge tone={v[1]}>{v[0]}</Badge>{CLAIM_KIND[c.kind]}<span>{c.source_ids.length ? `${c.source_ids.length} kaynak` : 'Kaynak yok'}</span>{c.reviewed_by ? <span>Editör kararı</span> : null}{c.note ? <span>{c.note}</span> : null}</span></button></li> })}</ul> : <p className={cn('text-sm', MUTED)}>Henüz iddia yok.</p>}
      {open ? <ClaimEdit c={open === 'new' ? null : open} ctx={ctx} onClose={() => setOpen(null)} /> : null}
    </section>
  )
}
function ClaimEdit({ c, ctx: { d, run }, onClose }: { c: Claim | null; ctx: Ctx; onClose: () => void }) {
  const [f, setF] = useState({ text: c?.text ?? '', kind: c?.kind ?? 'FACT', main: c?.main ?? false, note: c?.note ?? '', status: c?.status ?? 'UNVERIFIED', sourceIds: c?.source_ids ?? [] })
  const readable = f.sourceIds.some((x) => ['READ', 'QUOTE_OK', 'CONFIRMED'].includes(d.sources.find((s) => s.id === x)?.verification ?? ''))
  const save = async () => {
    const ok = await run(() => (c ? api('PATCH', `claims/${c.id}`, { main: f.main, note: f.note, sourceIds: f.sourceIds, ...(f.text !== c.text ? { text: f.text } : {}), ...(f.status !== c.status || f.text !== c.text ? { status: f.status } : {}) }) : api('POST', `research/${d.research.id}/claims`, { text: f.text, kind: f.kind, main: f.main, sourceIds: f.sourceIds })), 'Kaydedildi')
    if (ok) onClose()
  }
  return (
    <Modal title={c ? 'İddiayı değerlendir' : 'İddia ekle'} onClose={onClose}>
      <F label="İddia"><textarea rows={3} className={AREA} value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} /></F>
      {c ? <F label="Karar" hint={readable ? undefined : 'Okunmuş kaynağı olmayan iddia “Doğrulandı” yapılamaz.'}><Sel value={f.status} onChange={(status) => setF({ ...f, status })} options={Object.entries(CLAIM_STATUS).map(([k, v]) => [k, v[0]] as const)} /></F> : <F label="Tür"><Sel value={f.kind} onChange={(kind) => setF({ ...f, kind })} options={Object.entries(CLAIM_KIND)} /></F>}
      <Check checked={f.main} onChange={(main) => setF({ ...f, main })}>Ana iddia (doğrulanmadan içerik onaylanamaz)</Check>
      {c ? <F label="Not"><input className={FIELD} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></F> : null}
      <fieldset><legend className="mb-1 text-xs font-medium">Dayandığı kaynaklar</legend><div className="max-h-52 space-y-2 overflow-y-auto">{d.sources.map((s) => <Check key={s.id} checked={f.sourceIds.includes(s.id)} onChange={(on) => setF({ ...f, sourceIds: on ? [...f.sourceIds, s.id] : f.sourceIds.filter((x) => x !== s.id) })}>{s.name} <span className={MUTED}>({VERIFICATION[s.verification]![0]})</span></Check>)}</div></fieldset>
      <div className="flex justify-end gap-2"><Btn onClick={onClose}>Vazgeç</Btn><Btn kind="primary" onClick={() => void save()}>Kaydet</Btn></div>
    </Modal>
  )
}
function MapTab({ ctx }: { ctx: Ctx }) {
  const { d, s, run, busy, locked } = ctx
  const rid = d.research.id
  const [link, setLink] = useState<LinkT | null>(null)
  const [src, setSrc] = useState('')
  const [e, setE] = useState({ type: 'PERSON', name: '' })
  const [l, setL] = useState({ fromId: '', toId: '', label: '', sourceId: '' })
  const names = d.entities.map((x) => [x.id, x.name] as const)
  const sources = [['', 'Kaynak seçilmedi'], ...d.sources.map((x) => [x.id, x.name.slice(0, 90)] as const)] as Array<readonly [string, string]>
  const nm = (id: string) => d.entities.find((x) => x.id === id)?.name
  return (
    <div className="space-y-5">
      <Harita entities={d.entities} links={d.links} sources={d.sources} onLink={(x) => { setLink(x); setSrc(x.source_id ?? '') }} />
      {d.links.length ? <details><summary className="cursor-pointer text-sm font-semibold">Bağlantı listesi ({d.links.length})</summary><ul className="mt-2 divide-y divide-[rgb(var(--color-border))]">{d.links.map((x) => <li key={x.id}><button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 py-2 text-left text-sm" onClick={() => { setLink(x); setSrc(x.source_id ?? '') }}><span>{nm(x.from_id)} → {nm(x.to_id)}: {x.label}</span><Badge tone={x.verified ? 'ok' : 'warn'}>{x.verified ? 'Doğrulandı' : 'Doğrulanmadı'}</Badge></button></li>)}</ul></details> : null}
      {locked ? null : <div className="grid gap-4 border-t border-[rgb(var(--color-border))] pt-4 md:grid-cols-2">
        <form className="space-y-2" onSubmit={async (x) => { x.preventDefault(); if (await run(() => api('POST', `research/${rid}/entities`, e), 'Eklendi')) setE({ ...e, name: '' }) }}><H>Kayıt ekle</H><Sel label="Tür" value={e.type} onChange={(type) => setE({ ...e, type })} options={Object.entries(ENTITY)} /><input aria-label="Ad" required placeholder="Ad" className={FIELD} value={e.name} onChange={(x) => setE({ ...e, name: x.target.value })} /><Btn type="submit" busy={busy}>Ekle</Btn></form>
        <form className="space-y-2" onSubmit={async (x) => { x.preventDefault(); if (await run(() => api('POST', `research/${rid}/links`, { ...l, sourceId: l.sourceId || null }), 'Bağlantı eklendi')) setL({ fromId: '', toId: '', label: '', sourceId: '' }) }}><H>Bağlantı ekle</H><div className="grid grid-cols-2 gap-2"><Sel label="Nereden" value={l.fromId} onChange={(fromId) => setL({ ...l, fromId })} options={[['', 'Kimden'], ...names]} /><Sel label="Nereye" value={l.toId} onChange={(toId) => setL({ ...l, toId })} options={[['', 'Kime'], ...names]} /></div><input aria-label="İlişki" required placeholder="İlişki (ör. ihaleyi aldı)" className={FIELD} value={l.label} onChange={(x) => setL({ ...l, label: x.target.value })} /><Sel label="Kaynak" value={l.sourceId} onChange={(sourceId) => setL({ ...l, sourceId })} options={sources} /><Btn type="submit" busy={busy} disabled={!l.fromId || !l.toId}>Ekle</Btn></form>
      </div>}
      {link ? <Modal title={`${nm(link.from_id)} → ${nm(link.to_id)}`} onClose={() => setLink(null)}>
        <p className="text-sm">{link.label} <Badge tone={link.verified ? 'ok' : 'warn'}>{link.verified ? 'Doğrulandı' : 'Doğrulanmadı'}</Badge></p>
        <F label="Kaynak"><Sel value={src} onChange={setSrc} options={sources} /></F>
        {locked ? null : <div className="flex flex-wrap gap-2">{s.can.approve ? <Btn busy={busy} disabled={!src} onClick={async () => { if (await run(() => api('PATCH', `links/${link.id}`, { verified: true, sourceId: src }), 'Bağlantı doğrulandı')) setLink(null) }}>Doğrula</Btn> : null}{s.can.approve && link.verified ? <Btn busy={busy} onClick={async () => { if (await run(() => api('PATCH', `links/${link.id}`, { verified: false }))) setLink(null) }}>Doğrulamayı kaldır</Btn> : null}<Btn kind="danger" busy={busy} onClick={async () => { if (await run(() => api('POST', `links/${link.id}/remove`), 'Bağlantı silindi')) setLink(null) }}>Sil</Btn></div>}
      </Modal> : null}
    </div>
  )
}
function Timeline({ ctx }: { ctx: Ctx }) {
  const { d, locked } = ctx
  const [open, setOpen] = useState<EventT | 'new' | null>(null)
  return (
    <div><H right={locked ? null : <Btn onClick={() => setOpen('new')}>Olay ekle</Btn>}>Kronoloji</H>
      {d.events.length ? <ol className="ml-1.5 border-l-2 border-[rgb(var(--color-border))]">{d.events.map((e) => <li key={e.id} className="relative pb-5 pl-5"><span aria-hidden className={cn('absolute -left-[7px] top-1.5 h-3 w-3 rounded-full border-2 border-[rgb(var(--color-card))]', e.source_id ? 'bg-[rgb(var(--color-brand))]' : 'bg-amber-500')} /><button type="button" disabled={locked} onClick={() => setOpen(e)} className="text-left"><span className="block text-xs font-semibold text-[rgb(var(--text-link))]">{e.date_text}</span><span className="block text-sm font-medium">{e.title}</span>{e.detail ? <span className={cn('block text-sm', MUTED)}>{e.detail}</span> : null}<span className={cn('block text-xs', MUTED)}>{e.source_id ? d.sources.find((s) => s.id === e.source_id)?.name : 'Kaynak bağlanmadı'}</span></button></li>)}</ol> : <p className={cn('text-sm', MUTED)}>Henüz olay yok.</p>}
      {open ? <EventEdit e={open === 'new' ? null : open} ctx={ctx} onClose={() => setOpen(null)} /> : null}
    </div>
  )
}
function EventEdit({ e, ctx: { d, run }, onClose }: { e: EventT | null; ctx: Ctx; onClose: () => void }) {
  const [f, setF] = useState({ dateText: e?.date_text ?? '', date: e?.date_sort?.slice(0, 10) ?? '', title: e?.title ?? '', detail: e?.detail ?? '', sourceId: e?.source_id ?? '' })
  const body = { ...f, date: f.date || null, sourceId: f.sourceId || null }
  const go = async (r: () => Promise<unknown>) => { if (await run(r, 'Kaydedildi')) onClose() }
  return (
    <Modal title={e ? 'Olayı düzenle' : 'Olay ekle'} onClose={onClose}>
      <div className="grid gap-3 sm:grid-cols-2"><F label="Tarih yazısı" hint="Ör. Mart 2024"><input className={FIELD} value={f.dateText} onChange={(x) => setF({ ...f, dateText: x.target.value })} /></F><F label="Sıralama tarihi"><input type="date" className={FIELD} value={f.date} onChange={(x) => setF({ ...f, date: x.target.value })} /></F></div>
      <F label="Olay"><input className={FIELD} value={f.title} onChange={(x) => setF({ ...f, title: x.target.value })} /></F><F label="Ayrıntı"><textarea rows={3} className={AREA} value={f.detail} onChange={(x) => setF({ ...f, detail: x.target.value })} /></F>
      <F label="Kaynak"><Sel value={f.sourceId} onChange={(sourceId) => setF({ ...f, sourceId })} options={[['', 'Kaynak bağlanmadı'], ...d.sources.map((s) => [s.id, s.name.slice(0, 90)] as const)]} /></F>
      <div className="flex justify-between gap-2">{e ? <Btn kind="danger" onClick={() => void go(() => api('POST', `events/${e.id}/remove`))}>Sil</Btn> : <span />}<Btn kind="primary" onClick={() => void go(() => (e ? api('PATCH', `events/${e.id}`, body) : api('POST', `research/${d.research.id}/events`, body)))}>Kaydet</Btn></div>
    </Modal>
  )
}
function Chat({ ctx: { d, s, run, busy, locked } }: { ctx: Ctx }) {
  const [q, setQ] = useState('')
  const l = d.notes.filter((n) => n.kind.startsWith('CHAT'))
  const wait = d.research.busy && d.research.job?.kind === 'CHAT'
  return (
    <div className="space-y-4">
      <p className={cn('text-xs', MUTED)}>Yanıtlar yalnız bu dosyadaki kaynaklara dayanır; web araması yapmaz.</p>
      <ol className="space-y-3" aria-live="polite">{l.map((n) => <li key={n.id} className={cn('max-w-[90%] whitespace-pre-line rounded-2xl px-4 py-2.5 text-sm', n.kind === 'CHAT_USER' ? 'ml-auto w-fit bg-[rgb(var(--color-brand))] text-white' : 'bg-slate-500/10')}>{n.body}</li>)}{wait ? <li className={cn('text-sm', MUTED)}>Yanıt hazırlanıyor…</li> : null}</ol>
      <form className="flex items-end gap-2" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api('POST', `research/${d.research.id}/chat`, { question: q }))) setQ('') }}><textarea aria-label="Soru" required rows={2} maxLength={2000} className={AREA} placeholder="Dosyaya bir soru sorun" value={q} onChange={(e) => setQ(e.target.value)} /><Btn type="submit" kind="primary" busy={busy} disabled={!s.ready || locked || d.research.busy} title={s.blockText ?? undefined}><Send className="h-4 w-4" aria-hidden />Sor</Btn></form>
    </div>
  )
}

// ── Sağ panel ───────────────────────────────────────────────────────────────
function Trust({ ctx: { d } }: { ctx: Ctx }) {
  const n = (s: string) => d.claims.filter((c) => c.status === s).length
  const read = d.sources.filter((s) => ['READ', 'QUOTE_OK', 'CONFIRMED'].includes(s.verification)).length
  return <section aria-label="Doğrulama"><dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3 lg:grid-cols-6">{([['Doğrulanan iddia', n('VERIFIED')], ['Doğrulanmayan', n('UNVERIFIED')], ['Tartışmalı', n('DISPUTED')], ['Çürütülen', n('REFUTED')], ['Okunan kaynak', `${read}/${d.sources.length}`], ['Doğrulanan bağlantı', `${d.links.filter((l) => l.verified).length}/${d.links.length}`]] as const).map(([k, v]) => <div key={k} className="rounded-lg bg-slate-500/10 px-3 py-2"><dt className={cn('text-xs', MUTED)}>{k}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>)}</dl></section>
}
const WRITINGS = CONTENT_TYPE_IDS.filter((x) => CONTENT_TYPES[x].group !== 'VIDEO')
const VIDEOS: Array<{ id: ContentTypeId; name: string; say: string; icon: LucideIcon; seconds: number[]; start: number; aspect: string }> = [
  { id: 'REELS', name: 'Kısa video', say: 'Dikey; Instagram, TikTok ve Shorts için', icon: Smartphone, seconds: [30, 60, 90, 180], start: 60, aspect: '9:16' },
  { id: 'YOUTUBE', name: 'YouTube videosu', say: 'Yatay, bölümlere ayrılmış anlatım', icon: MonitorPlay, seconds: [300, 480, 600, 900, 1200], start: 600, aspect: '16:9' },
  { id: 'MINI_BELGESEL', name: 'Mini belgesel', say: 'Belge, arşiv ve tarih ağırlıklı', icon: Film, seconds: [300, 480, 600, 900, 1200], start: 480, aspect: '16:9' },
  { id: 'PODCAST', name: 'Podcast', say: 'Yalnız dinlemek için yazılır', icon: Mic, seconds: [300, 600, 900, 1200], start: 600, aspect: '16:9' },
]
const length = (sec: number) => (sec % 60 ? `${sec} sn` : `${sec / 60} dk`)
const CHOICE = (on: boolean) => cn('rounded-xl border text-left transition-colors', on ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand)/0.06)]' : 'border-[rgb(var(--color-border))] hover:border-[rgb(var(--border-strong))]')

/** İkinci adım: hazır metinler ve yeni yazdırma. Yazım sürerken yalnız ilerleme görünür. */
function Write({ ctx, onOpen }: { ctx: Ctx; onOpen: (id: string) => void }) {
  const { d, locked } = ctx
  const [more, setMore] = useState(false)
  if (d.research.busy && d.research.job?.kind === 'CONTENT') return (
    <section aria-live="polite" className={cn(PANEL, 'px-5 py-14 text-center')}>
      <Loader2 className="mx-auto h-8 w-8 animate-spin text-[rgb(var(--color-brand))]" aria-hidden />
      <h2 className="mt-4 text-lg font-semibold">Metin yazılıyor</h2>
      <p className={cn('mx-auto mt-1 max-w-md text-sm', MUTED)}>Uzun videolar birkaç dakika sürer. Video senaryosu bitince stüdyo kendiliğinden açılır. Sayfayı kapatırsanız metin yine burada olur.</p>
    </section>
  )
  const list = d.contents
  return (
    <div className="space-y-5">
      {list.length ? (
        <section aria-label="Hazır metinler" className={PANEL}>
          <ul className="divide-y divide-[rgb(var(--color-border))]">{list.map((x) => {
            const video = CONTENT_TYPES[x.type].group === 'VIDEO'
            const dead = ['REJECTED', 'ARCHIVED'].includes(x.state)
            return (
              <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
                <span className="min-w-0 flex-1 basis-64"><span className="block font-semibold">{x.title}</span><span className={cn('mt-1 flex flex-wrap items-center gap-2 text-xs', MUTED)}>{CONTENT_TYPES[x.type].name}<Badge tone={stateTone(x.state)}>{STATE_LABEL[x.state]}</Badge></span></span>
                <span className="flex gap-2"><Btn onClick={() => onOpen(x.id)}>{video ? 'Metni gör' : 'Aç'}</Btn>{video && !dead && !locked ? <Btn kind="primary" onClick={() => void ctx.studio(x.id)}>Stüdyoda aç</Btn> : null}</span>
              </li>
            )
          })}</ul>
          {locked || more ? null : <div className="border-t border-[rgb(var(--color-border))] px-5 py-3"><button type="button" onClick={() => setMore(true)} className="inline-flex items-center gap-1.5 text-sm font-medium text-[rgb(var(--text-link))]"><Plus className="h-4 w-4" aria-hidden />Aynı malzemeden yeni bir metin yazdır</button></div>}
        </section>
      ) : null}
      {!list.length || more ? <Produce ctx={ctx} /> : null}
    </div>
  )
}

function Produce({ ctx: { d, s, run, busy, locked } }: { ctx: Ctx }) {
  const [type, setType] = useState<ContentTypeId>(d.research.own ? 'YOUTUBE' : 'REELS')
  const start = VIDEOS.find((v) => v.id === type)
  const [f, setF] = useState({ profile: 'yorumcu', instruction: '', seconds: start?.start ?? 60, other: false, minutes: '', aspect: start?.aspect ?? '9:16' })
  const set = (x: Partial<typeof f>) => setF((v) => ({ ...v, ...x }))
  const kind = VIDEOS.find((v) => v.id === type)
  const video = !!kind
  const pick = (v: (typeof VIDEOS)[number]) => { setType(v.id); set({ seconds: v.start, aspect: v.aspect, other: false }) }
  const sec = f.other ? Math.round(Number(f.minutes.replace(',', '.')) * 60) : f.seconds
  const valid = !video || (Number.isInteger(sec) && sec >= DURATION_MIN && sec <= DURATION_MAX)
  const own = d.research.own
  const empty = own ? !hasMaterial(d) : !d.claims.length
  // Malzeme değişince tutar yeniden okunur (n sunucuda kullanılmaz).
  const cost = useMercek<{ usd: number; textUsd: number; files: number; leftUsd: number; model: string }>(locked || empty || !valid ? null : `research/${d.research.id}/content-estimate?type=${type}${video ? `&seconds=${sec}` : ''}&n=${d.sources.map((x) => x.verification[0]).join('')}${d.notes.length}`)
  const over = !!cost.data && cost.data.usd > cost.data.leftUsd
  // Belge varken tutar varsayımdır: kısa PDF sığabilir. Kesin karar sunucudaki sayımdadır; sığmazsa çağrı yapılmaz.
  const maybe = over && cost.data!.textUsd <= cost.data!.leftUsd
  if (locked) return <p className={cn(PANEL, 'p-5 text-sm', MUTED)}>Bu dosyada yeni metin yazdırılamaz.</p>
  const block = empty ? (own ? 'Önce malzeme adımında metin ya da belge ekleyin.' : 'Önce araştırmayı tamamlayın; dosyada henüz bulgu yok.') : !s.ready ? s.blockText : null
  return (
    <form className={cn(PANEL, 'space-y-7 p-5 sm:p-6')} onSubmit={(e) => { e.preventDefault(); void run(() => api('POST', `research/${d.research.id}/contents`, { type, profile: f.profile, instruction: f.instruction, ...(video ? { seconds: sec, aspect: f.aspect } : {}) })) }}>
      <fieldset><legend className="text-lg font-semibold">Ne hazırlansın?</legend>
        <div role="radiogroup" aria-label="Tür" className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">{VIDEOS.map((v) => <button key={v.id} type="button" role="radio" aria-checked={type === v.id} onClick={() => pick(v)} className={cn(CHOICE(type === v.id), 'flex gap-3 p-4 lg:flex-col')}><v.icon className={cn('h-6 w-6 shrink-0', type === v.id ? 'text-[rgb(var(--color-brand))]' : MUTED)} aria-hidden /><span><span className="block text-[15px] font-semibold">{v.name}</span><span className={cn('mt-0.5 block text-xs leading-relaxed', MUTED)}>{v.say}</span></span></button>)}</div>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm"><span>Video değil, yazı istiyorum:</span><span className="w-64 max-w-full"><Sel label="Yazı türü" value={video ? '' : type} onChange={(v) => (v ? setType(v as ContentTypeId) : pick(VIDEOS[0]!))} options={[['', 'Yazı türü seçin'], ...WRITINGS.map((x) => [x, CONTENT_TYPES[x].name] as const)]} /></span></div>
      </fieldset>
      {kind ? (
        <fieldset><legend className="text-sm font-semibold">Uzunluk</legend>
          <div role="radiogroup" aria-label="Uzunluk" className="mt-2 flex flex-wrap items-center gap-2">
            {kind.seconds.map((x) => { const on = !f.other && f.seconds === x; return <button key={x} type="button" role="radio" aria-checked={on} onClick={() => set({ seconds: x, other: false })} className={cn('h-10 rounded-full border px-4 text-sm font-medium tabular-nums', on ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand))] text-white' : 'border-[rgb(var(--color-border))] hover:border-[rgb(var(--border-strong))]')}>{length(x)}</button> })}
            <button type="button" role="radio" aria-checked={f.other} onClick={() => set({ other: true })} className={cn('h-10 rounded-full border px-4 text-sm font-medium', f.other ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand))] text-white' : 'border-[rgb(var(--color-border))] hover:border-[rgb(var(--border-strong))]')}>Başka</button>
            {f.other ? <label className="flex items-center gap-2 text-sm"><input required inputMode="decimal" aria-label="Süre (dakika)" className={cn(FIELD, '!w-20')} value={f.minutes} onChange={(e) => set({ minutes: e.target.value })} />dakika, en çok {DURATION_MAX / 60}</label> : null}
          </div>
          {valid && sec > 1200 ? <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">Stüdyo en çok 20 dakikalık video kurar. Bu uzunlukta yalnız senaryo, ses ve altyazı hazırlanır; videoyu bölümlere ayırmanız gerekir.</p> : null}
        </fieldset>
      ) : null}
      <F label="Özellikle anlatılmasını istediğiniz bir şey var mı? (isteğe bağlı)"><textarea rows={2} maxLength={1500} className={AREA} placeholder="Ör. Erteleme tarihleriyle başla, bedel artışını sona bırak" value={f.instruction} onChange={(e) => set({ instruction: e.target.value })} /></F>
      <details className="text-sm"><summary className={cn('cursor-pointer', MUTED)}>Anlatım tarzı{kind ? ' ve ekran biçimi' : ''}</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2"><F label="Anlatım tarzı"><Sel value={f.profile} onChange={(profile) => set({ profile })} options={PROFILE_IDS.map((x) => [x, s.names.profiles[x]!] as const)} /></F>{kind ? <F label="Ekran biçimi" hint={valid && sec > 180 && f.aspect !== '16:9' ? '3 dakikadan uzun video yatay (16:9) kurulur.' : undefined}><Sel value={f.aspect} onChange={(aspect) => set({ aspect })} options={VIDEO_ASPECTS.map((x) => [x, x] as const)} /></F> : null}</div>
      </details>
      <div className="border-t border-[rgb(var(--color-border))] pt-5">
        {over ? <p role="alert" className="mb-3 text-sm text-amber-700 dark:text-amber-300">{maybe ? `Tahmin ${usd(cost.data!.usd)}, dosyanın kalan bütçesi ${usd(cost.data!.leftUsd)}. Belgeleriniz kısaysa sığabilir; sığmazsa çağrı yapılmaz ve ücret yazılmaz.` : `Bu yazım için ${usd(cost.data!.usd)} ayrılması gerekiyor, dosyanın kalan bütçesi ${usd(cost.data!.leftUsd)}. ${video ? 'Süreyi kısaltın' : 'Yeni bir dosya açın'} ya da Ayarlar’dan yazım modelini, AI ve bütçe ekranından araştırma sınırını değiştirin.`}</p> : null}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className={cn('min-w-0 flex-1 basis-64 text-sm', MUTED)}>{block ?? <>{cost.data ? `En çok ${usd(cost.data.usd)} harcanır${cost.data.files ? '; belgelerin uzunluğuna göre değişebilir' : ''}. ` : ''}{video ? 'Bitince stüdyo açılır; sesi orada seçersiniz.' : `${LABEL_TEXT[CONTENT_TYPES[type].label]} etiketiyle yazılır.`}</>}</p>
          <Btn type="submit" kind="primary" busy={busy} disabled={!!block || !valid || d.research.busy || (over && !maybe)}>{video ? 'Senaryoyu yaz' : 'Yazıyı yaz'}</Btn>
        </div>
      </div>
    </form>
  )
}
/** Gerçek sınır: dosyanın kendi sınırı ile genel ayarın küçüğü. */
const capOf = (own: number, s: Ctx['s']) => Math.min(own, s.limits.perResearchUsd || Infinity)
