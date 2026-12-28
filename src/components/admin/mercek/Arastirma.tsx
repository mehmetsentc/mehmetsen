'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'next/navigation'
import { CircleStop, Loader2, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Paperclip, Play, Send } from 'lucide-react'
import toast from 'react-hot-toast'
import { date, useUrlParams } from '@/components/admin/apiMerkezi/client'
import { Badge, Btn, Check, Confirm, F, FIELD, Load, Meter, Modal, Sel, useAction } from '@/components/admin/apiMerkezi/ui'
import { CONTENT_TYPE_IDS, CONTENT_TYPES, DEPTH_CEILING, DEPTH_LABEL, DEPTHS, DURATION_MAX, DURATION_MIN, DURATIONS, LABEL_TEXT, PROFILE_IDS, STATE_LABEL, VIDEO_ASPECTS, VOICE_PROFILE_IDS, type ContentTypeId } from '@/lib/mercek/config'
import { cn } from '@/lib/utils'
import { DocView } from './Belge'
import { ACCEPT, api, CLAIM_KIND, CLAIM_STATUS, ENTITY, stateTone, uploadDocument, usd, useMercek, usePoll, VERIFICATION, type Claim, type ContentDetail, type Detail, type Doc, type EventT, type LinkT, type Note, type Plan, type Source, type Status, AREA } from './client'
import { Harita } from './Harita'
import { ContentPanel, Editor } from './Icerik'

const MUTED = 'text-[rgb(var(--color-muted))]'
const PANEL = 'min-w-0 rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]'
const TABS = [['dosya', 'Dosya'], ['iliskiler', 'İlişkiler'], ['kronoloji', 'Kronoloji'], ['sohbet', 'Soru-cevap'], ['icerik', 'İçerikler']] as const
type Tab = (typeof TABS)[number][0]
export type Ctx = { d: Detail; s: Status; reload: () => void; run: (f: () => Promise<unknown>, done?: string) => Promise<boolean>; busy: boolean; locked: boolean; /** Bölümün bulunduğu paneli açıp oraya götürür. */ focus: (id: string) => void }

/** Genişlik ve gizleme tercihi bu tarayıcıda kalır. */
function usePanel(key: string, initial: number) {
  const [v, setV] = useState({ w: initial, open: true })
  useEffect(() => { try { const x = JSON.parse(localStorage.getItem(`mercek:${key}`) ?? 'null') as typeof v | null; if (x && typeof x.w === 'number') setV({ w: Math.min(560, Math.max(240, x.w)), open: x.open !== false }) } catch { /* tercih okunamadı */ } }, [key])
  const save = (n: typeof v) => { setV(n); try { localStorage.setItem(`mercek:${key}`, JSON.stringify(n)) } catch { /* tercih yazılamadı */ } }
  return { ...v, setW: (w: number) => save({ ...v, w: Math.min(560, Math.max(240, Math.round(w))) }), toggle: () => save({ ...v, open: !v.open }) }
}
function Handle({ p, dir, label }: { p: ReturnType<typeof usePanel>; dir: 1 | -1; label: string }) {
  const from = useRef<{ x: number; w: number } | null>(null)
  return (
    <div role="separator" aria-orientation="vertical" aria-label={label} aria-valuenow={p.w} aria-valuemin={240} aria-valuemax={560} tabIndex={0} className="hidden w-3 shrink-0 cursor-col-resize touch-none items-center justify-center rounded outline-none hover:bg-blue-500/20 focus-visible:bg-blue-500/30 xl:flex"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, w: p.w } }} onPointerMove={(e) => { if (from.current) p.setW(from.current.w + (e.clientX - from.current.x) * dir) }} onPointerUp={() => { from.current = null }} onPointerCancel={() => { from.current = null }}
      onKeyDown={(e) => { if (e.key === 'ArrowLeft') p.setW(p.w - 20 * dir); if (e.key === 'ArrowRight') p.setW(p.w + 20 * dir) }}><span className="h-8 w-0.5 rounded bg-[rgb(var(--color-border))]" /></div>
  )
}

export function Arastirma({ id }: { id: string }) {
  const search = useSearchParams()
  const { write } = useUrlParams()
  const q = useMercek<Detail>(`research/${id}`)
  const st = useMercek<Status>('status')
  const [content, setContent] = useState<string | null>(search.get('icerik'))
  const [tab, setTab] = useState<Tab>(() => (search.get('icerik') ? 'icerik' : (TABS.find(([t]) => t === search.get('bolum'))?.[0] ?? 'dosya')))
  const [mobile, setMobile] = useState<'sol' | 'orta' | 'sag'>('orta')
  const c = useMercek<ContentDetail>(content ? `contents/${content}` : null)
  const left = usePanel('sol', 320)
  const right = usePanel('sag', 340)
  const { busy, act } = useAction()
  const reloadQ = q.reload
  const reloadS = st.reload
  const reloadC = c.reload
  const reload = useCallback(() => { void reloadQ(); void reloadS(); void reloadC() }, [reloadQ, reloadS, reloadC])
  const working = !!q.data?.research.busy
  usePoll(working, reload)
  // İş bitince son durum bir kez daha okunur ve sonuç söylenir.
  const seen = useRef(false)
  const own = !!q.data?.research.own
  const shown: Tab = own ? 'icerik' : tab
  const job = q.data?.research.job
  useEffect(() => {
    if (!job) return
    if (seen.current && !working) { seen.current = false; reload(); if (job.error) toast.error(job.error, { duration: 9000 }); else if (job.kind === 'CONTENT') { toast.success('İçerik hazır'); const made = q.data?.contents[0]; if (own && made) { setTab('icerik'); setContent(made.id); write({ bolum: null, icerik: made.id }) } } }
    if (working) seen.current = true
  // eslint-disable-next-line react-hooks/exhaustive-deps -- yalnız iş durumu değişince çalışır
  }, [job, working, reload])
  const go = (t: Tab, cid?: string | null) => { setTab(t); setMobile('orta'); const next = t === 'icerik' ? (cid === undefined ? content : cid) : null; setContent(next); write({ bolum: t === 'dosya' || next ? null : t, icerik: next }) }

  const focus = (to: string) => {
    const side = ['mercek-ses', 'mercek-durum'].includes(to)
    setMobile(side ? 'sag' : 'orta')
    if (side && !right.open) right.toggle()
    requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(to)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })))
  }

  return (
    <Load q={q}>{() => <Load q={st}>{() => {
      const d = q.data!
      const s = st.data!
      const r = d.research
      const ctx: Ctx = { d, s, reload, busy, locked: r.state === 'ARCHIVED' || !s.can.research, run: async (f, done) => { const ok = await act(f, done); reload(); return ok }, focus }
      const open = c.data && c.data.content.id === content ? c.data : null
      return (
        <div className="space-y-3">
          <Head ctx={ctx} />
          <div role="tablist" aria-label="Paneller" className="grid grid-cols-3 gap-1 rounded-xl bg-slate-500/10 p-1 xl:hidden">{([['sol', 'Kaynaklar'], ['orta', 'Çalışma'], ['sag', 'Üretim']] as const).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={mobile === k} onClick={() => setMobile(k)} className={cn('h-9 rounded-lg text-sm', mobile === k ? 'bg-[rgb(var(--color-card))] font-semibold shadow-sm' : MUTED)}>{l}</button>)}</div>
          <div className="xl:flex xl:items-start" style={{ ['--sol' as string]: `${left.w}px`, ['--sag' as string]: `${right.w}px` }}>
            <aside aria-label="Kaynaklar ve belgeler" className={cn(PANEL, 'p-3 xl:shrink-0', mobile !== 'sol' && 'hidden xl:block', left.open ? 'xl:w-[var(--sol)]' : 'xl:w-12 xl:p-1.5')}>
              <button type="button" onClick={left.toggle} aria-expanded={left.open} aria-label={left.open ? 'Sol paneli gizle' : 'Sol paneli göster'} className={cn('hidden rounded-lg p-2 hover:bg-slate-500/10 xl:block', left.open && 'float-right -mr-1 -mt-1', MUTED)}>{left.open ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}</button>
              <div className={cn(!left.open && 'xl:hidden')}><SourcePanel ctx={ctx} /></div>
            </aside>
            {left.open ? <Handle p={left} dir={1} label="Sol panel genişliği" /> : <span className="hidden w-3 xl:block" />}
            <section aria-label="Çalışma alanı" className={cn(PANEL, 'flex-1', mobile !== 'orta' && 'hidden xl:block')}>
              <div role="tablist" aria-label="Çalışma alanı" className="flex gap-1 overflow-x-auto border-b border-[rgb(var(--color-border))] px-2">{TABS.filter(([t]) => !own || t === 'icerik').map(([t, l]) => <button key={t} type="button" role="tab" aria-selected={shown === t} onClick={() => go(t, t === 'icerik' && shown === 'icerik' ? null : undefined)} className={cn('whitespace-nowrap border-b-2 px-3 py-3 text-sm', shown === t ? 'border-blue-600 font-semibold' : `border-transparent ${MUTED}`)}>{l}{t === 'icerik' && d.contents.length ? ` (${d.contents.length})` : ''}</button>)}</div>
              <div className="p-4">
                {shown === 'dosya' ? <FileTab ctx={ctx} /> : shown === 'iliskiler' ? <MapTab ctx={ctx} /> : shown === 'kronoloji' ? <Timeline ctx={ctx} /> : shown === 'sohbet' ? <Chat ctx={ctx} /> : content ? (open ? <Editor key={`${open.content.id}:${open.content.revision}`} c={open} ctx={ctx} back={() => go('icerik', null)} /> : <Load q={c}>{() => null}</Load>) : (
                  d.contents.length ? <ul className="divide-y divide-[rgb(var(--color-border))]">{d.contents.map((x) => <li key={x.id}><button type="button" onClick={() => go('icerik', x.id)} className="flex w-full flex-wrap items-center justify-between gap-2 py-3 text-left hover:text-blue-700 dark:hover:text-blue-300"><span className="min-w-0 flex-1 basis-52"><span className="block font-medium">{x.title}</span><span className={cn('text-xs', MUTED)}>{CONTENT_TYPES[x.type].name}</span></span><Badge tone={stateTone(x.state)}>{STATE_LABEL[x.state]}</Badge></button></li>)}</ul> : <p className={cn('py-10 text-center text-sm', MUTED)}>{own ? 'Malzemeniz hazır. Üretim panelinden türü seçip yazdırın.' : 'Henüz içerik yok. Üretim panelinden tür seçin.'}</p>
                )}
              </div>
            </section>
            {right.open ? <Handle p={right} dir={-1} label="Sağ panel genişliği" /> : <span className="hidden w-3 xl:block" />}
            <aside aria-label="Doğrulama ve üretim" className={cn(PANEL, 'p-3 xl:shrink-0', mobile !== 'sag' && 'hidden xl:block', right.open ? 'xl:w-[var(--sag)]' : 'xl:w-12 xl:p-1.5')}>
              <button type="button" onClick={right.toggle} aria-expanded={right.open} aria-label={right.open ? 'Sağ paneli gizle' : 'Sağ paneli göster'} className={cn('hidden rounded-lg p-2 hover:bg-slate-500/10 xl:block', right.open && 'float-right -mr-1 -mt-1', MUTED)}>{right.open ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}</button>
              <div className={cn('space-y-5', !right.open && 'xl:hidden')}>{open && shown === 'icerik' ? <ContentPanel key={open.content.id} c={open} ctx={ctx} /> : <>{own ? null : <Trust ctx={ctx} />}<Produce ctx={ctx} /></>}<Cost ctx={ctx} /></div>
            </aside>
          </div>
        </div>
      )
    }}</Load>}</Load>
  )
}

export const H = ({ children, right }: { children: ReactNode; right?: ReactNode }) => <div className="mb-2 flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">{children}</h3>{right}</div>

function Head({ ctx: { d, s, run, busy, locked } }: { ctx: Ctx }) {
  const r = d.research
  const [ask, setAsk] = useState<null | 'start' | 'archive' | 'edit'>(null)
  const label = r.state === 'RESEARCH_COMPLETE' ? 'Yeniden araştır' : r.stalled || ['PAUSED', 'FAILED', 'NEEDS_SOURCES'].includes(r.state) ? 'Devam et' : 'Araştırmayı başlat'
  return (
    <div className={cn(PANEL, 'p-4')}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-72"><h2 className="text-lg font-bold leading-snug">{r.title}</h2>
          <p className={cn('mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs', MUTED)}><Badge tone={r.stalled ? 'warn' : stateTone(r.state)}>{r.stalled ? 'Yarıda kaldı' : STATE_LABEL[r.state]}</Badge>{r.own ? <span>Kendi araştırmam: Claude yalnız yazar, arama yapmaz</span> : <><span>{DEPTH_LABEL[r.depth]}</span><span>{s.names.profiles[r.profile]}</span><span>{r.webSearch ? 'Web araması açık' : 'Web araması kapalı'}</span></>}<span>{usd(d.cost.usd)} / {usd(capOf(r.limits.maxCostUsd, s))}</span></p></div>
        <div className="flex flex-wrap gap-2">
          {r.busy ? <Btn kind="danger" busy={busy} onClick={() => void run(() => api('POST', `research/${r.id}/stop`), 'Durduruldu; bulunanlar kaydedildi')}><CircleStop className="h-4 w-4" aria-hidden />Durdur</Btn> : r.plan && !locked ? <Btn kind="primary" disabled={!s.ready} title={s.blockText ?? undefined} onClick={() => setAsk('start')}><Play className="h-4 w-4" aria-hidden />{label}</Btn> : null}
          {!locked && !r.busy ? <Btn onClick={() => setAsk('edit')}>Düzenle</Btn> : null}
          {s.can.research && !r.busy ? <Btn onClick={() => (r.state === 'ARCHIVED' ? void run(() => api('POST', `research/${r.id}/archive`, { on: false }), 'Arşivden çıkarıldı') : setAsk('archive'))}>{r.state === 'ARCHIVED' ? 'Arşivden çıkar' : 'Arşivle'}</Btn> : null}
        </div>
      </div>
      <div aria-live="polite">
        {r.busy ? <p className="mt-3 flex items-center gap-2 text-sm text-blue-700 dark:text-blue-300"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{r.job?.kind === 'PLAN' ? 'Plan hazırlanıyor' : r.job?.kind === 'CHAT' ? 'Yanıt hazırlanıyor' : r.job?.kind === 'CONTENT' ? 'İçerik yazılıyor' : r.job?.kind === 'VOICE' ? 'Seslendiriliyor' : `${r.stepText ?? 'Araştırılıyor'}${r.step === 'SEARCH' ? ` (tur ${r.round + 1}/${r.limits.searchRounds})` : ''}`}. Sayfayı kapatabilirsiniz.</p> : null}
        {r.stateReason && !r.busy ? <p className="mt-3 text-sm text-amber-700 dark:text-amber-300">{r.stateReason}</p> : null}
        {r.job?.error && !r.busy && r.job.error !== r.stateReason ? <p role="alert" className="mt-3 text-sm text-red-600">{r.job.error}</p> : null}
        {!s.ready ? <p className={cn('mt-3 text-sm', MUTED)}>{s.blockText} Dosya elle doldurulabilir.</p> : null}
      </div>
      {ask === 'start' ? <Start d={d} s={s} onClose={() => setAsk(null)} run={run} label={label} /> : null}
      {ask === 'edit' ? <EditResearch d={d} s={s} onClose={() => setAsk(null)} run={run} /> : null}
      {ask === 'archive' ? <Confirm title="Araştırmayı arşivle" action="Arşivle" text="Dosya silinmez. Arşivdeyken değiştirilemez; istediğiniz zaman geri çıkarabilirsiniz." run={() => run(() => api('POST', `research/${r.id}/archive`, { on: true }))} onClose={() => setAsk(null)} /> : null}
    </div>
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
  const picker = useRef<HTMLInputElement>(null)
  const upload = (files: File[]) => run(async () => { for (const f of files) await uploadDocument(d.research.id, f) }, 'Belge yüklendi')
  return (
    <div className="space-y-5">
      <section><H right={locked ? null : <Btn onClick={() => setAdd(true)}>Ekle</Btn>}>Kaynaklar ({d.sources.filter((s) => !s.documentId).length})</H>
        <ul className="space-y-1">{d.sources.filter((s) => !s.documentId).map((s) => { const v = VERIFICATION[s.verification]!; return <li key={s.id}><button type="button" onClick={() => setView(s)} className="w-full rounded-lg px-2 py-2 text-left hover:bg-slate-500/10"><span className="line-clamp-2 text-sm">{s.name}</span><span className={cn('mt-1 flex flex-wrap items-center gap-1.5 text-[11px]', MUTED)}><Badge tone={v[1]}>{v[0]}</Badge>{s.kindText}{s.suspicious ? <Badge tone="bad">Şüpheli metin</Badge> : null}</span></button></li> })}</ul>
        {!d.sources.some((s) => !s.documentId) ? <p className={cn('text-sm', MUTED)}>Henüz kaynak yok.</p> : null}
      </section>
      <section><H right={locked ? null : <Btn busy={busy} onClick={() => picker.current?.click()}><Paperclip className="h-4 w-4" aria-hidden />Yükle</Btn>}>Belgeler ({d.documents.length})</H>
        <input ref={picker} hidden type="file" multiple accept={ACCEPT} onChange={(e) => { const l = Array.from(e.target.files ?? []); e.target.value = ''; if (l.length) void upload(l) }} />
        <ul className="space-y-1">{d.documents.map((x) => { const s = d.sources.find((y) => y.documentId === x.id); return <li key={x.id} className="rounded-lg px-2 py-2 hover:bg-slate-500/10"><button type="button" className="block w-full truncate text-left text-sm" onClick={() => setDoc(x)}>{x.name}</button><span className="mt-1 flex flex-wrap items-center gap-1.5">{d.research.own ? null : <Badge tone={x.status === 'ANALYZED' ? 'ok' : x.status === 'FAILED' ? 'bad' : 'mute'}>{x.status === 'ANALYZED' ? 'İncelendi' : x.status === 'FAILED' ? 'İncelenemedi' : 'Bekliyor'}</Badge>}{s ? <button type="button" onClick={() => setView(s)}><Badge tone={VERIFICATION[s.verification]![1]}>{VERIFICATION[s.verification]![0]}</Badge></button> : null}</span></li> })}</ul>
      </section>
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
      <dl className="grid gap-2 text-sm sm:grid-cols-2"><div><dt className={MUTED}>Yayın tarihi</dt><dd>{s.publishedAt ? date(s.publishedAt) : 'Bilinmiyor'}</dd></div><div><dt className={MUTED}>Erişim tarihi</dt><dd>{date(s.accessedAt)}</dd></div>{s.url ? <div className="min-w-0 sm:col-span-2"><dt className={MUTED}>Adres</dt><dd><a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-blue-700 underline dark:text-blue-300">{s.url}</a></dd></div> : null}</dl>
      {s.finding ? <div><h3 className="text-sm font-semibold">Elde edilen bilgi</h3><p className="mt-1 text-sm">{s.finding}</p></div> : null}
      {s.quote ? <blockquote className="border-l-2 border-blue-500 pl-3 text-sm">“{s.quote}”{s.location && !s.location.startsWith('haber:') ? <span className={cn('block text-xs', MUTED)}>{s.location}</span> : null}</blockquote> : null}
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
      {locked ? null : <form className="space-y-2" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api('POST', `research/${d.research.id}/notes`, { kind, body: text }))) setText('') }}><Sel label="Not türü" value={kind} onChange={setKind} options={[['NOTE', 'Not'], ['OPEN_QUESTION', 'Cevapsız soru'], ['CONTRADICTION', 'Çelişki'], ['COUNTERVIEW', 'Karşı görüş']]} /><textarea aria-label="Not" required rows={2} className={AREA} value={text} onChange={(e) => setText(e.target.value)} /><Btn type="submit" busy={busy}>Not ekle</Btn></form>}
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
  return (
    <div className="space-y-6">
      <section><H right={locked || r.busy ? null : <span className="flex gap-2">{p ? <Btn onClick={() => setEdit(true)}>Planı düzenle</Btn> : <Btn onClick={() => setEdit(true)}>Elle yaz</Btn>}<Btn kind={p ? 'ghost' : 'primary'} busy={busy} disabled={!s.ready} title={s.blockText ?? undefined} onClick={() => void run(() => api('POST', `research/${r.id}/plan`))}>{p ? 'Yeniden hazırlat' : 'Planı hazırlat'}</Btn></span>}>Araştırma planı</H>
        {p ? <div className="space-y-3"><p className="text-sm">{p.purpose}</p>{p.scope ? <p className={cn('text-sm', MUTED)}>{p.scope}</p> : null}<div className="grid gap-3 md:grid-cols-2">{list('Araştırma soruları', p.questions)}{list('Bakılacak kaynaklar', p.sourceTargets)}{list('Riskler', p.risks ?? [])}{list('Eksik bilgi', p.missing ?? [])}</div><p className={cn('text-xs', MUTED)}>{r.planApprovedAt ? `Plan ${date(r.planApprovedAt)} tarihinde onaylandı.` : `Onay bekliyor. Tahmini üst tutar ${usd(d.estimate.totalUsd)}.`}</p></div> : <p className={cn('text-sm', MUTED)}>{r.question}</p>}
      </section>
      {r.summary ? <section><H>Özet</H><p className="whitespace-pre-line text-sm leading-relaxed">{r.summary}</p></section> : null}
      <Claims ctx={ctx} />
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
      {d.claims.length ? <ul className="divide-y divide-[rgb(var(--color-border))]">{d.claims.map((c) => { const v = CLAIM_STATUS[c.status]!; return <li key={c.id}><button type="button" disabled={!s.can.approve || locked} onClick={() => setOpen(c)} className="w-full py-3 text-left enabled:hover:text-blue-700 dark:enabled:hover:text-blue-300"><span className={cn('block text-sm', c.main && 'font-semibold')}>{c.text}</span><span className={cn('mt-1 flex flex-wrap items-center gap-2 text-xs', MUTED)}><Badge tone={v[1]}>{v[0]}</Badge>{CLAIM_KIND[c.kind]}<span>{c.source_ids.length ? `${c.source_ids.length} kaynak` : 'Kaynak yok'}</span>{c.reviewed_by ? <span>Editör kararı</span> : null}{c.note ? <span>{c.note}</span> : null}</span></button></li> })}</ul> : <p className={cn('text-sm', MUTED)}>Henüz iddia yok.</p>}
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
      {d.events.length ? <ol className="ml-1.5 border-l-2 border-[rgb(var(--color-border))]">{d.events.map((e) => <li key={e.id} className="relative pb-5 pl-5"><span aria-hidden className={cn('absolute -left-[7px] top-1.5 h-3 w-3 rounded-full border-2 border-[rgb(var(--color-card))]', e.source_id ? 'bg-blue-600' : 'bg-amber-500')} /><button type="button" disabled={locked} onClick={() => setOpen(e)} className="text-left"><span className="block text-xs font-semibold text-blue-700 dark:text-blue-300">{e.date_text}</span><span className="block text-sm font-medium">{e.title}</span>{e.detail ? <span className={cn('block text-sm', MUTED)}>{e.detail}</span> : null}<span className={cn('block text-xs', MUTED)}>{e.source_id ? d.sources.find((s) => s.id === e.source_id)?.name : 'Kaynak bağlanmadı'}</span></button></li>)}</ol> : <p className={cn('text-sm', MUTED)}>Henüz olay yok.</p>}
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
      <ol className="space-y-3" aria-live="polite">{l.map((n) => <li key={n.id} className={cn('max-w-[90%] whitespace-pre-line rounded-2xl px-4 py-2.5 text-sm', n.kind === 'CHAT_USER' ? 'ml-auto w-fit bg-blue-600 text-white' : 'bg-slate-500/10')}>{n.body}</li>)}{wait ? <li className={cn('text-sm', MUTED)}>Yanıt hazırlanıyor…</li> : null}</ol>
      <form className="flex items-end gap-2" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api('POST', `research/${d.research.id}/chat`, { question: q }))) setQ('') }}><textarea aria-label="Soru" required rows={2} maxLength={2000} className={AREA} placeholder="Dosyaya bir soru sorun" value={q} onChange={(e) => setQ(e.target.value)} /><Btn type="submit" kind="primary" busy={busy} disabled={!s.ready || locked || d.research.busy} title={s.blockText ?? undefined}><Send className="h-4 w-4" aria-hidden />Sor</Btn></form>
    </div>
  )
}

// ── Sağ panel ───────────────────────────────────────────────────────────────
function Trust({ ctx: { d } }: { ctx: Ctx }) {
  const n = (s: string) => d.claims.filter((c) => c.status === s).length
  const read = d.sources.filter((s) => ['READ', 'QUOTE_OK', 'CONFIRMED'].includes(s.verification)).length
  return <section><H>Doğrulama</H><dl className="grid grid-cols-2 gap-2 text-sm">{([['Doğrulanan iddia', n('VERIFIED')], ['Doğrulanmayan', n('UNVERIFIED')], ['Tartışmalı', n('DISPUTED')], ['Çürütülen', n('REFUTED')], ['Okunan kaynak', `${read}/${d.sources.length}`], ['Doğrulanan bağlantı', `${d.links.filter((l) => l.verified).length}/${d.links.length}`]] as const).map(([k, v]) => <div key={k} className="rounded-lg bg-slate-500/10 px-3 py-2"><dt className={cn('text-xs', MUTED)}>{k}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>)}</dl></section>
}
function Produce({ ctx: { d, s, run, busy, locked } }: { ctx: Ctx }) {
  const [f, setF] = useState({ type: (d.research.own ? 'REELS' : 'ARASTIRMA_HABERI') as ContentTypeId, profile: 'yorumcu', instruction: '', seconds: '60', custom: '', voiceProfile: 'arastirmaci-erkek', aspect: '9:16' })
  const t = CONTENT_TYPES[f.type]
  const video = t.group === 'VIDEO'
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }))
  // YouTube yatay, Reels dikey başlar.
  const setType = (v: string) => setF((x) => ({ ...x, type: v as ContentTypeId, ...(v === 'YOUTUBE' ? { aspect: '16:9' } : v === 'REELS' ? { aspect: '9:16' } : {}) }))
  const sec = Number(f.seconds === 'ozel' ? f.custom : f.seconds)
  const valid = !video || (Number.isInteger(sec) && sec >= DURATION_MIN && sec <= DURATION_MAX)
  const own = d.research.own
  const empty = own ? !d.sources.some((x) => ['READ', 'QUOTE_OK', 'CONFIRMED'].includes(x.verification) || (!!x.documentId && x.verification === 'UNREAD')) : !d.claims.length
  // Malzeme değişince tutar yeniden okunur (n sunucuda kullanılmaz).
  const cost = useMercek<{ usd: number; textUsd: number; files: number; leftUsd: number; model: string }>(locked || empty || !valid ? null : `research/${d.research.id}/content-estimate?type=${f.type}&voice=${f.voiceProfile}${video ? `&seconds=${sec}` : ''}&n=${d.sources.map((x) => x.verification[0]).join('')}${d.notes.length}`)
  const over = !!cost.data && cost.data.usd > cost.data.leftUsd
  // Belge varken tutar varsayımdır: kısa PDF sığabilir. Kesin karar sunucudaki sayımdadır; sığmazsa çağrı yapılmaz.
  const maybe = over && cost.data!.textUsd <= cost.data!.leftUsd
  if (locked) return null
  return (
    <section><H>{own ? 'Yazdır' : 'İçerik üret'}</H>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void run(() => api('POST', `research/${d.research.id}/contents`, { type: f.type, profile: f.profile, instruction: f.instruction, ...(video ? { seconds: sec, voiceProfile: f.voiceProfile, aspect: f.aspect } : {}) })) }}>
        <F label="Tür" hint={`${LABEL_TEXT[t.label]} etiketiyle yayımlanır`}><Sel value={f.type} onChange={setType} options={CONTENT_TYPE_IDS.map((x) => [x, CONTENT_TYPES[x].name] as const)} /></F>
        <F label="Yazım profili"><Sel value={f.profile} onChange={set('profile')} options={PROFILE_IDS.map((x) => [x, s.names.profiles[x]!] as const)} /></F>
        {video ? <><div className="grid grid-cols-2 gap-2"><F label="Süre"><Sel value={f.seconds} onChange={set('seconds')} options={[...DURATIONS.map((x) => [String(x), x > 180 ? `${x / 60} dk` : `${x} sn`] as const), ['ozel', 'Özel']]} /></F><F label="Biçim"><Sel value={f.aspect} onChange={set('aspect')} options={VIDEO_ASPECTS.map((x) => [x, x] as const)} /></F></div>
          {f.seconds === 'ozel' ? <F label="Süre (saniye)" hint={`${DURATION_MIN}–${DURATION_MAX}`}><input required type="number" min={DURATION_MIN} max={DURATION_MAX} className={FIELD} value={f.custom} onChange={(e) => set('custom')(e.target.value)} /></F> : null}
          <F label="Ses" hint="Metnin uzunluğu bu sesin ölçülen hızına göre ayarlanır."><Sel value={f.voiceProfile} onChange={set('voiceProfile')} options={VOICE_PROFILE_IDS.map((x) => [x, s.names.voices[x]!] as const)} /></F></> : null}
        <F label="Yönlendirme (isteğe bağlı)"><textarea rows={2} maxLength={1500} className={AREA} value={f.instruction} onChange={(e) => set('instruction')(e.target.value)} /></F>
        {video && valid && sec > 1200 ? <p className="text-xs text-amber-700 dark:text-amber-300">Media Studio 20 dakikadan uzun video kuramaz. Bu sürede senaryo, ses dosyası ve altyazı hazırlanır; videoyu bölümlere ayırmanız gerekir.</p> : video && valid && sec > 180 && f.aspect !== '16:9' ? <p className={cn('text-xs', MUTED)}>3 dakikadan uzun video Media Studio’da 16:9 kurulur.</p> : null}
        {over ? <p role="alert" className="text-sm text-amber-700 dark:text-amber-300">{maybe ? `Tahmin ${usd(cost.data!.usd)}, dosyanın kalan bütçesi ${usd(cost.data!.leftUsd)}. Belgeleriniz kısaysa sığabilir; sığmazsa çağrı yapılmaz ve ücret yazılmaz.` : `Bu yazım için ${usd(cost.data!.usd)} ayrılması gerekiyor, dosyanın kalan bütçesi ${usd(cost.data!.leftUsd)}. ${video ? 'Süreyi kısaltın' : 'Yeni bir dosya açın'} ya da Ayarlar’dan yazım modelini, AI ve bütçe ekranından araştırma sınırını değiştirin.`}</p> : null}
        {cost.data ? <p className={cn('text-xs', MUTED)}>Tahmini üst tutar {usd(cost.data.usd)}{cost.data.files ? `; ${cost.data.files} PDF/görselin uzunluğuna göre değişebilir` : ''}. {cost.data.model} yazar. Seslendirme ayrıca onaylanır.</p> : null}
        <Btn type="submit" kind="primary" busy={busy} disabled={!s.ready || d.research.busy || empty || (over && !maybe)} title={empty ? (own ? 'Önce metin ya da belge ekleyin' : 'Dosyada henüz iddia yok') : (s.blockText ?? undefined)}>{own ? 'Yazdır' : 'Üret'}</Btn>
      </form>
    </section>
  )
}
/** Gerçek sınır: dosyanın kendi sınırı ile genel ayarın küçüğü. */
const capOf = (own: number, s: Ctx['s']) => Math.min(own, s.limits.perResearchUsd || Infinity)
function Cost({ ctx: { d, s } }: { ctx: Ctx }) {
  const cap = capOf(d.research.limits.maxCostUsd, s)
  return (
    <section><H>Maliyet</H><div className="space-y-2 text-sm"><div className="flex justify-between"><span>Bu araştırma</span><span className="tabular-nums">{usd(d.cost.usd)} / {usd(cap)}</span></div><Meter label="Araştırma bütçesi" ratio={cap ? d.cost.usd / cap : null} /><div className="flex justify-between"><span>Kalan kullanım hakkı</span><span className="tabular-nums">{s.key ? usd(s.key.remainingUsd) : 'Anahtar yok'}</span></div></div></section>
  )
}
