'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, CircleStop, Film, Loader2, Mic, MonitorPlay, Play, Plus, Send, ShieldCheck, Smartphone, type LucideIcon } from 'lucide-react'
import toast from 'react-hot-toast'
import { date, useUrlParams } from '@/components/admin/apiMerkezi/client'
import { Badge, Btn, Check, Confirm, F, FIELD, Load, Modal, Sel, useAction } from '@/components/admin/apiMerkezi/ui'
import { Button, EmptyState, Segmented, Tabs } from '@/components/media-studio/ui'
import { CONTENT_TYPE_IDS, CONTENT_TYPES, DEPTH_CEILING, DEPTH_LABEL, DEPTHS, DURATION_MAX, DURATION_MIN, LABEL_TEXT, PROFILE_IDS, STATE_LABEL, VIDEO_ASPECTS, type ContentTypeId } from '@/lib/mercek/config'
import { openChecks } from '@/lib/mercek/evidence'
import { guide, STUDIO } from '@/lib/mercek/steps'
import { cn } from '@/lib/utils'
import { Findings } from './Bulgular'
import { api, ENTITY, stateTone, usd, useMercek, usePoll, type ContentDetail, type Detail, type EventT, type LinkT, type Plan, type Status, AREA } from './client'
import { Harita } from './Harita'
import { Editor } from './Icerik'
import { Notes, SourceDesk } from './Kaynaklar'
import { Desk } from './Masa'
import { Mark, StatePill } from './ortak'
import { Rehber, StepMark } from './Rehber'
import { ShotList } from './Senaryo'
import { PublishCheck } from './Yayin'

const MUTED = 'text-[rgb(var(--color-muted))]'
const PANEL = 'st-panel min-w-0'
/** Dosyanın beş aşaması; adres çubuğunda `?bolum=` ile durur. Boşsa dosya masası açılır. */
const RESEARCH_TABS = [['plan', 'Plan'], ['kaynaklar', 'Kaynak ve kanıt'], ['iliskiler', 'İlişkiler'], ['kronoloji', 'Kronoloji'], ['sohbet', 'Soru sor']] as const
type ResearchTab = (typeof RESEARCH_TABS)[number][0]
export type View = 'masa' | ResearchTab | 'bulgular' | 'yaz' | 'cekim' | 'yayin'
const VIEWS: readonly string[] = [...RESEARCH_TABS.map(([t]) => t), 'bulgular', 'yaz', 'cekim', 'yayin']
export type Go = (to: View, more?: { icerik?: string | null; kaynak?: string | null }) => void
export type Ctx = { d: Detail; s: Status; reload: () => void; run: (f: () => Promise<unknown>, done?: string) => Promise<boolean>; busy: boolean; locked: boolean; /** Video projesini kurar (varsa bulur) ve stüdyoyu açar. */ studio: (contentId: string) => Promise<boolean>; /** Düzenleyicide kaydedilmemiş yazı var mı; varken ekran değişmez. */ onDirty: (on: boolean) => void }

export function Arastirma({ id }: { id: string }) {
  const router = useRouter()
  const search = useSearchParams()
  const { write } = useUrlParams()
  const q = useMercek<Detail>(`research/${id}`)
  const st = useMercek<Status>('status')
  const [content, setContent] = useState<string | null>(search.get('icerik'))
  const [source, setSource] = useState<string | null>(search.get('kaynak'))
  const [view, setView] = useState<View>(() => { const b = search.get('bolum'); return b && VIEWS.includes(b) ? (b as View) : search.get('icerik') ? 'yaz' : 'masa' })
  const [opening, setOpening] = useState(false)
  const c = useMercek<ContentDetail>(content ? `contents/${content}` : null)
  const { busy, act } = useAction()
  const reloadQ = q.reload
  const reloadS = st.reload
  const reloadC = c.reload
  const reload = useCallback(() => { void reloadQ(); void reloadS(); void reloadC() }, [reloadQ, reloadS, reloadC])
  const working = !!q.data?.research.busy
  usePoll(working, reload)

  const [dirty, setDirty] = useState(false)
  const unsaved = () => { if (dirty) toast.error('Önce değişiklikleri kaydedin ya da geri alın'); return dirty }
  const go: Go = (to, more = {}) => {
    if (unsaved()) return
    const icerik = more.icerik === undefined ? (['cekim', 'yayin'].includes(to) ? content : null) : more.icerik
    setView(to)
    setContent(icerik)
    setSource(more.kaynak ?? null)
    write({ bolum: to === 'masa' ? null : to, icerik, kaynak: more.kaynak ?? null })
    window.scrollTo({ top: 0 })
  }
  const studio = async (cid: string) => {
    if (unsaved()) return false
    setOpening(true)
    const linked = q.data?.contents.find((x) => x.id === cid)?.project_id
    if (linked && (q.data?.research.state === 'ARCHIVED' || !st.data?.can.research)) { router.push(STUDIO(linked)); return true }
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
    if (!made) return void toast.success('Yeni sürüm hazır; farkı görebilirsiniz')
    go('yaz', { icerik: made.id })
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
      const ctx: Ctx = { d, s, reload, busy, locked: r.state === 'ARCHIVED' || !s.can.research, run: async (f, done) => { const ok = await act(f, done); reload(); return ok }, studio, onDirty: setDirty }
      const open = c.data && c.data.content.id === content ? c.data : null
      const ready = r.own ? hasMaterial(d) : d.claims.length > 0
      const live = d.contents.filter((x) => !['REJECTED', 'ARCHIVED'].includes(x.state))
      const videos = live.filter((x) => CONTENT_TYPES[x.type].group === 'VIDEO')
      const target = videos.find((x) => x.id === content) ?? videos[0]
      const checks = openChecks(d.claims, d.notes)
      const tab = RESEARCH_TABS.find(([t]) => t === view)?.[0]
      // Aşama, dosyanın gerçek durumundan okunur; açık kontrol varken «Bulgular» tamam sayılmaz.
      const done = { arastirma: ready, bulgular: d.claims.length > 0 && !checks.length, senaryo: live.length > 0, studyo: !!target?.project_id, yayin: live.some((x) => x.state === 'PUBLISHED') }
      const active = tab ? 'arastirma' : view === 'bulgular' ? 'bulgular' : view === 'yaz' || view === 'cekim' ? 'senaryo' : view === 'yayin' ? 'yayin' : null
      const stages: Array<{ id: keyof typeof done; label: string; note: string; disabled?: boolean; go: () => void }> = [
        { id: 'arastirma', label: r.own ? 'Malzeme' : 'Araştırma', note: r.busy && r.job?.kind !== 'CONTENT' ? 'Sürüyor' : `${d.sources.length} kaynak`, go: () => go(r.own || d.sources.length ? 'kaynaklar' : 'plan') },
        { id: 'bulgular', label: 'Bulgular', note: checks.length ? `${checks.length} açık kontrol` : d.claims.length ? `${d.claims.length} bulgu` : r.own ? 'İsteğe bağlı' : 'Kayıt yok', go: () => go('bulgular') },
        { id: 'senaryo', label: 'Senaryo', note: r.busy && r.job?.kind === 'CONTENT' ? 'Yazılıyor' : live.length ? `${live.length} metin` : 'Henüz yok', go: () => go('yaz') },
        { id: 'studyo', label: 'Stüdyo', note: opening ? 'Açılıyor' : target ? (target.project_id ? 'Proje bağlı' : 'Proje kurulmadı') : 'Senaryo bekliyor', disabled: !target || opening || (ctx.locked && !target.project_id), go: () => target && void studio(target.id) },
        { id: 'yayin', label: 'Yayın kontrolü', note: live.length ? 'Kontrol, çıktı, karar' : 'Metin bekliyor', disabled: !d.contents.length, go: () => go('yayin', { icerik: content ?? target?.id ?? live[0]?.id ?? d.contents[0]?.id ?? null }) },
      ]
      const optional = r.own && !d.claims.length && !checks.length
      const steps = stages.filter((x) => x.id !== 'bulgular' || !optional)
      const main = open?.content && !['REJECTED', 'ARCHIVED'].includes(open.content.state) ? live.find((x) => x.id === open.content.id) : target ?? live[0]
      const tip = dirty ? { title: 'Değişikliklerinizi kaydedin', say: 'Metinde kaydedilmemiş düzeltme var. Kaydedince diğer adımlara geçebilirsiniz; vazgeçerseniz «Geri al»a basın.', action: null } : guide(content && view === 'yaz' ? 'editor' : view, { own: r.own, busy: r.busy || opening, hasPlan: !!r.plan, ready, checks: checks.length, text: main ? { video: CONTENT_TYPES[main.type].group === 'VIDEO', state: main.state, project: !!main.project_id } : null })
      return (
        <div className="space-y-5">
          <Head ctx={ctx} onTitle={view === 'masa' ? null : () => go('masa')} />
          <nav aria-label="Dosya aşamaları" className="overflow-x-auto scrollbar-hide"><ol className="flex min-w-max gap-2 xl:grid xl:min-w-0 xl:grid-cols-5">{stages.map((x) => (
            <li key={x.id} className="min-w-0"><button type="button" aria-current={active === x.id ? 'step' : undefined} data-selected={active === x.id || undefined} disabled={x.disabled} onClick={x.go} className="st-row !min-h-14 disabled:cursor-not-allowed">
              <StepMark no={x.id === 'bulgular' && optional ? null : steps.indexOf(x) + 1} done={done[x.id]} />
              <span className="min-w-0"><span className={cn('block whitespace-nowrap', active === x.id ? 'font-bold' : 'font-semibold', x.disabled ? 'text-[rgb(var(--color-muted))]' : 'text-[rgb(var(--color-text))]')}>{x.label}</span><span className="st-meta block whitespace-nowrap">{x.note}</span></span>
            </button></li>
          ))}</ol></nav>
          {r.state === 'ARCHIVED' ? null : <Rehber g={tip} busy={opening} onGo={(to) => (to === 'studyo' ? main && void studio(main.id) : go(to === 'editor' ? 'yaz' : to, to === 'yayin' || to === 'editor' ? { icerik: main?.id ?? null } : {}))} />}

          {view === 'masa' ? <Desk ctx={ctx} go={go} ready={ready} opening={opening} />
            : tab ? <>
              <Tabs label="Araştırma bölümleri" value={tab} onChange={(t) => go(t)} options={RESEARCH_TABS.filter(([t]) => !r.own || (t !== 'plan' && t !== 'sohbet')).map(([t, l]) => ({ id: t, label: l }))} />
              {tab === 'kaynaklar' ? <><SourceDesk key={source ?? ''} ctx={ctx} first={source} /><Notes ctx={ctx} /></> : <section className="st-panel p-4 sm:p-5">{tab === 'iliskiler' ? <MapTab ctx={ctx} /> : tab === 'kronoloji' ? <Timeline ctx={ctx} /> : tab === 'sohbet' ? <Chat ctx={ctx} /> : <PlanTab ctx={ctx} />}</section>}
            </>
              : view === 'bulgular' ? <Findings ctx={ctx} />
                : view === 'yayin' ? (content ? (open ? <PublishCheck key={open.content.id} c={open} ctx={ctx} go={go} opening={opening} /> : <Load q={c}>{() => null}</Load>) : <div className="st-panel"><EmptyState icon={ShieldCheck} title="Kontrol edilecek metin yok" text="Önce Senaryo aşamasında bir metin hazırlayın." action={<Button variant="primary" onClick={() => go('yaz')}>Senaryoya git</Button>} /></div>)
                  : content ? (open ? (view === 'cekim' && open.content.group === 'VIDEO' ? <ShotList c={open} ctx={ctx} go={go} opening={opening} /> : <Editor key={`${open.content.id}:${open.content.revision}`} c={open} ctx={ctx} go={go} opening={opening} />) : <Load q={c}>{() => null}</Load>)
                    : <Write ctx={ctx} onOpen={(cid) => go('yaz', { icerik: cid })} />}
        </div>
      )
    }}</Load>}</Load>
  )
}

const hasMaterial = (d: Detail) => d.sources.some((x) => ['READ', 'QUOTE_OK', 'CONFIRMED'].includes(x.verification) || (!!x.documentId && x.verification === 'UNREAD'))

export const H = ({ children, right }: { children: ReactNode; right?: ReactNode }) => <div className="mb-2 flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">{children}</h3>{right}</div>

function Head({ ctx: { d, s, run, busy, locked }, onTitle }: { ctx: Ctx; onTitle: (() => void) | null }) {
  const r = d.research
  const [ask, setAsk] = useState<null | 'start' | 'archive' | 'edit'>(null)
  const label = r.state === 'RESEARCH_COMPLETE' ? 'Yeniden araştır' : r.stalled || ['PAUSED', 'FAILED', 'NEEDS_SOURCES'].includes(r.state) ? 'Devam et' : 'Araştırmayı başlat'
  return (
    <header>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-72">
          {onTitle ? <button type="button" onClick={onTitle} className="st-link mb-1 inline-flex items-center gap-1"><ArrowLeft className="h-4 w-4" aria-hidden />Dosya özeti</button> : null}
          <h1 className="st-h1">{r.title}</h1>
          <p className="st-meta mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1"><span>{r.own ? 'Kendi araştırmam' : `Araştırma sürümü ${d.runs || '—'}`}</span>{r.own && r.state === 'DRAFT' && !r.stalled ? null : r.stalled ? <Mark tone="warn">Yarıda kaldı</Mark> : <StatePill state={r.state} />}{r.own ? null : <span>{DEPTH_LABEL[r.depth]} • {s.names.profiles[r.profile]} • {r.webSearch ? 'web araması açık' : 'web araması kapalı'}</span>}<span>{usd(d.cost.usd)} harcandı, sınır {usd(capOf(r.limits.maxCostUsd, s))}</span></p></div>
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

function PlanTab({ ctx }: { ctx: Ctx }) {
  const { d, s, run, busy, locked } = ctx
  const r = d.research
  const [edit, setEdit] = useState(false)
  const p = r.plan
  const list = (t: string, l: string[]) => (l.length ? <div><h3 className="st-h3">{t}</h3><ul className="st-text mt-1 list-disc space-y-1 pl-5">{l.map((x, i) => <li key={i}>{x}</li>)}</ul></div> : null)
  return (
    <div className="space-y-6">
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="st-h2">Araştırma planı</h2>{locked || r.busy ? null : <span className="flex flex-wrap gap-2"><Button onClick={() => setEdit(true)}>{p ? 'Planı düzenle' : 'Elle yaz'}</Button><Button variant={p ? 'secondary' : 'primary'} busy={busy} disabled={!s.ready} title={s.blockText ?? undefined} onClick={() => void run(() => api('POST', `research/${r.id}/plan`))}>{p ? 'Yeniden hazırlat' : 'Planı AI’a hazırlat'}</Button></span>}</div>
        {p ? <div className="space-y-4"><p className="st-text">{p.purpose}</p>{p.scope ? <p className="st-meta">{p.scope}</p> : null}<div className="grid gap-4 md:grid-cols-2">{list('Araştırma soruları', p.questions)}{list('Bakılacak kaynaklar', p.sourceTargets)}{list('Riskler', p.risks ?? [])}{list('Eksik bilgi', p.missing ?? [])}</div><p className="st-meta">{r.planApprovedAt ? `Plan ${date(r.planApprovedAt)} tarihinde onaylandı.` : `Onay bekliyor. Tahmini üst tutar ${usd(d.estimate.totalUsd)}.`}</p></div> : <><p className="st-text">{r.question}</p><p className="st-meta mt-2">Planı AI hazırlarsa küçük bir ücret yazılır. Araştırma, planı ve tutarı onaylamadan başlamaz.</p></>}
      </section>
      {r.log.length ? <details><summary className="cursor-pointer text-[14px] font-semibold">Araştırma günlüğü</summary><ol className="mt-2 space-y-1">{[...r.log].reverse().map((l, i) => <li key={i} className="st-meta">{date(new Date(l.at).toISOString())} • {l.note}</li>)}</ol></details> : null}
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
      <ol className="space-y-3" aria-live="polite">{l.map((n) => <li key={n.id} className={cn('max-w-[90%] whitespace-pre-line rounded-2xl px-4 py-2.5 text-sm', n.kind === 'CHAT_USER' ? 'ml-auto w-fit bg-[rgb(var(--st-info-soft))] text-[rgb(var(--st-info))]' : 'bg-slate-500/10')}>{n.body}</li>)}{wait ? <li className={cn('text-sm', MUTED)}>Yanıt hazırlanıyor…</li> : null}</ol>
      <form className="flex items-end gap-2" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api('POST', `research/${d.research.id}/chat`, { question: q }))) setQ('') }}><textarea aria-label="Soru" required rows={2} maxLength={2000} className={AREA} placeholder="Dosyaya bir soru sorun" value={q} onChange={(e) => setQ(e.target.value)} /><Btn type="submit" kind="primary" busy={busy} disabled={!s.ready || locked || d.research.busy} title={s.blockText ?? undefined}><Send className="h-4 w-4" aria-hidden />Sor</Btn></form>
    </div>
  )
}

const WRITINGS = CONTENT_TYPE_IDS.filter((x) => CONTENT_TYPES[x].group !== 'VIDEO')
const VIDEOS: Array<{ id: ContentTypeId; name: string; say: string; icon: LucideIcon; seconds: number[]; start: number; aspect: string }> = [
  { id: 'REELS', name: 'Kısa video', say: 'Dikey; Instagram, TikTok ve Shorts için', icon: Smartphone, seconds: [30, 60, 90, 180], start: 60, aspect: '9:16' },
  { id: 'YOUTUBE', name: 'YouTube videosu', say: 'Yatay, bölümlere ayrılmış anlatım', icon: MonitorPlay, seconds: [300, 480, 600, 900, 1200], start: 600, aspect: '16:9' },
  { id: 'MINI_BELGESEL', name: 'Mini belgesel', say: 'Belge, arşiv ve tarih ağırlıklı', icon: Film, seconds: [300, 480, 600, 900, 1200], start: 480, aspect: '16:9' },
  { id: 'PODCAST', name: 'Podcast', say: 'Yalnız dinlemek için yazılır', icon: Mic, seconds: [300, 600, 900, 1200], start: 600, aspect: '16:9' },
]
const length = (sec: number) => (sec % 60 ? `${sec} sn` : `${sec / 60} dk`)
const CHOICE = (on: boolean) => cn('rounded-xl border text-left transition-colors', on ? 'border-[rgb(var(--st-info))] bg-[rgb(var(--st-info-soft))]' : 'border-[rgb(var(--color-border))] hover:border-[rgb(var(--border-strong))]')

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
          {([['Video senaryoları', true], ['Yazılar', false]] as const).map(([name, videos]) => ({ name, items: list.filter((x) => (CONTENT_TYPES[x.type].group === 'VIDEO') === videos) })).filter((g) => g.items.length).map((g) => <div key={g.name} className="border-b border-[rgb(var(--color-border))] last:border-b-0"><h2 className="st-h2 px-5 pt-4">{g.name}</h2>
          <ul className="divide-y divide-[rgb(var(--color-border))]">{g.items.map((x) => {
            const video = CONTENT_TYPES[x.type].group === 'VIDEO'
            const dead = ['REJECTED', 'ARCHIVED'].includes(x.state)
            return (
              <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
                <span className="min-w-0 flex-1 basis-64"><span className="block font-semibold">{x.title}</span><span className={cn('mt-1 flex flex-wrap items-center gap-2 text-xs', MUTED)}>{CONTENT_TYPES[x.type].name}<Badge tone={stateTone(x.state)}>{STATE_LABEL[x.state]}</Badge></span></span>
                <span className="flex gap-2"><Btn onClick={() => onOpen(x.id)}>{video ? 'Senaryoyu düzenle' : 'Yazıyı düzenle'}</Btn>{video && !dead && !locked ? <Btn kind="primary" onClick={() => void ctx.studio(x.id)}>Stüdyoda aç</Btn> : null}</span>
              </li>
            )
          })}</ul></div>)}
          {locked || more ? null : <div className="border-t border-[rgb(var(--color-border))] px-5 py-3"><button type="button" onClick={() => setMore(true)} className="inline-flex items-center gap-1.5 text-sm font-medium text-[rgb(var(--text-link))]"><Plus className="h-4 w-4" aria-hidden />Aynı malzemeden yeni bir video ya da yazı hazırlat</button></div>}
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
      <fieldset><legend className="text-lg font-semibold">1. Ne hazırlansın?</legend>
        <Segmented className="mt-3" label="Video ya da yazı" value={video ? 'video' : 'yazi'} onChange={(v) => (v === 'video' ? pick(VIDEOS[d.research.own ? 1 : 0]!) : setType(WRITINGS[0]!))} options={[{ id: 'video', label: 'Video ya da podcast' }, { id: 'yazi', label: 'Yazı' }]} />
        {video ? <div role="radiogroup" aria-label="Tür" className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">{VIDEOS.map((v) => <button key={v.id} type="button" role="radio" aria-checked={type === v.id} onClick={() => pick(v)} className={cn(CHOICE(type === v.id), 'flex gap-3 p-4 lg:flex-col')}><v.icon className={cn('h-6 w-6 shrink-0', type === v.id ? 'text-[rgb(var(--st-info))]' : MUTED)} aria-hidden /><span><span className="block text-[15px] font-semibold">{v.name}</span><span className={cn('mt-0.5 block text-xs leading-relaxed', MUTED)}>{v.say}</span></span></button>)}</div>
        : <div role="radiogroup" aria-label="Yazı türü" className="mt-3 flex flex-wrap gap-2">{WRITINGS.map((x) => <button key={x} type="button" role="radio" aria-checked={type === x} onClick={() => setType(x)} className={cn(CHOICE(type === x), 'px-4 py-2.5 text-[14px] font-semibold')}>{CONTENT_TYPES[x].name}</button>)}</div>}
      </fieldset>
      {kind ? (
        <fieldset><legend className="text-lg font-semibold">2. Ne kadar uzun olsun?</legend>
          <div role="radiogroup" aria-label="Uzunluk" className="mt-2 flex flex-wrap items-center gap-2">
            {kind.seconds.map((x) => { const on = !f.other && f.seconds === x; return <button key={x} type="button" role="radio" aria-checked={on} onClick={() => set({ seconds: x, other: false })} className={cn('h-10 rounded-full border px-4 text-sm font-medium tabular-nums', on ? 'border-[rgb(var(--st-info))] bg-[rgb(var(--st-info-soft))] font-bold text-[rgb(var(--st-info))]' : 'border-[rgb(var(--color-border))] hover:border-[rgb(var(--border-strong))]')}>{length(x)}</button> })}
            <button type="button" role="radio" aria-checked={f.other} onClick={() => set({ other: true })} className={cn('h-10 rounded-full border px-4 text-sm font-medium', f.other ? 'border-[rgb(var(--st-info))] bg-[rgb(var(--st-info-soft))] font-bold text-[rgb(var(--st-info))]' : 'border-[rgb(var(--color-border))] hover:border-[rgb(var(--border-strong))]')}>Başka</button>
            {f.other ? <label className="flex items-center gap-2 text-sm"><input required inputMode="decimal" aria-label="Süre (dakika)" className={cn(FIELD, '!w-20')} value={f.minutes} onChange={(e) => set({ minutes: e.target.value })} />dakika, en çok {DURATION_MAX / 60}</label> : null}
          </div>
          {valid && sec > 1200 ? <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">Stüdyo en çok 20 dakikalık video kurar. Bu uzunlukta yalnız senaryo, ses ve altyazı hazırlanır; videoyu bölümlere ayırmanız gerekir.</p> : null}
        </fieldset>
      ) : null}
      <fieldset><legend className="text-lg font-semibold">{kind ? 3 : 2}. Özel bir isteğiniz var mı?</legend><F label="İsteğe bağlı; boş bırakabilirsiniz"><textarea rows={2} maxLength={1500} className={AREA} placeholder="Ör. Erteleme tarihleriyle başla, bedel artışını sona bırak" value={f.instruction} onChange={(e) => set({ instruction: e.target.value })} /></F></fieldset>
      <details className="text-sm"><summary className={cn('cursor-pointer', MUTED)}>Anlatım tarzı{kind ? ' ve ekran biçimi' : ''}</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2"><F label="Anlatım tarzı"><Sel value={f.profile} onChange={(profile) => set({ profile })} options={PROFILE_IDS.map((x) => [x, s.names.profiles[x]!] as const)} /></F>{kind ? <F label="Ekran biçimi" hint={valid && sec > 180 && f.aspect !== '16:9' ? '3 dakikadan uzun video yatay (16:9) kurulur.' : undefined}><Sel value={f.aspect} onChange={(aspect) => set({ aspect })} options={VIDEO_ASPECTS.map((x) => [x, x] as const)} /></F> : null}</div>
      </details>
      <div className="border-t border-[rgb(var(--color-border))] pt-5">
        {over ? <p role="alert" className="mb-3 text-sm text-amber-700 dark:text-amber-300">{maybe ? `Tahmin ${usd(cost.data!.usd)}, dosyanın kalan bütçesi ${usd(cost.data!.leftUsd)}. Belgeleriniz kısaysa sığabilir; sığmazsa çağrı yapılmaz ve ücret yazılmaz.` : `Bu yazım için ${usd(cost.data!.usd)} ayrılması gerekiyor, dosyanın kalan bütçesi ${usd(cost.data!.leftUsd)}. ${video ? 'Süreyi kısaltın' : 'Yeni bir dosya açın'} ya da Ayarlar’dan yazım modelini, AI ve bütçe ekranından araştırma sınırını değiştirin.`}</p> : null}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className={cn('min-w-0 flex-1 basis-64 text-sm', MUTED)}><strong className="block text-[15px] text-[rgb(var(--color-text))]">Seçiminiz: {kind ? `${kind.name}${valid ? `, ${length(sec)}` : ''}, ${f.aspect}` : `yazı (${CONTENT_TYPES[type].name})`}</strong>{block ?? <>{cost.data ? `En çok ${usd(cost.data.usd)} harcanır${cost.data.files ? '; belgelerin uzunluğuna göre değişebilir' : ''}. ` : ''}{video ? 'Bitince stüdyo açılır; sesi orada seçersiniz.' : `${LABEL_TEXT[CONTENT_TYPES[type].label]} etiketiyle yazılır.`}</>}</p>
          <Btn type="submit" kind="primary" busy={busy} disabled={!!block || !valid || d.research.busy || (over && !maybe)}>{video ? 'Senaryoyu yaz' : 'Yazıyı yaz'}</Btn>
        </div>
      </div>
    </form>
  )
}
/** Gerçek sınır: dosyanın kendi sınırı ile genel ayarın küçüğü. */
const capOf = (own: number, s: Ctx['s']) => Math.min(own, s.limits.perResearchUsd || Infinity)
