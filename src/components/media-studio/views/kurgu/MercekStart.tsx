'use client'

/**
 * MERCEK sekmesi: malzeme (kendi metniniz ya da MERCEK'in araştırması) → senaryo → dolu çizelge, hepsi bu panelde.
 * Aşama her zaman sunucudaki dosyadan okunur; pencere kapanıp açılınca iş kaldığı yerden sürer. Ücretli her adımın tutarı düğmeden önce yazar.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, FileText, Loader2, Paperclip, Search, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { errorText } from '@/components/admin/apiMerkezi/client'
import { ACCEPT, api, uploadDocument, usd, useMercek, usePoll, type Detail, type Status } from '@/components/admin/mercek/client'
import { Button, ErrorState, Field, Segmented, Skeleton } from '../../ui'
import { startStage } from './mercekFlow'

type Job = { id: string; /** bu sekmeden yazdırıldı: bitince stüdyo kendiliğinden açılır */ writing?: string[] }
type Recent = { items: Array<{ id: string; title: string; state: string }> }
const PAD = 'flex flex-col gap-3 p-4'
const LENGTHS = { REELS: [30, 60, 90, 180], YOUTUBE: [300, 480, 600, 900, 1200] } as const
const len = (s: number) => (s % 60 ? `${s} sn` : `${s / 60} dk`)
const Wait = ({ title, text, children }: { title: string; text: string; children?: ReactNode }) => (
  <div aria-live="polite" className="flex flex-col items-center gap-2 py-10 text-center">
    <Loader2 className="h-7 w-7 animate-spin text-[rgb(var(--color-brand))]" aria-hidden="true" />
    <p className="text-[15px] font-semibold">{title}</p><p className="st-meta">{text}</p>{children}
  </div>
)

export function MercekStart({ projectId, open }: { projectId: string; open: (projectId: string) => void }) {
  const store = `mercek-sekme:${projectId}`
  const [job, setJobState] = useState<Job | null>(() => { try { return JSON.parse(localStorage.getItem(store) ?? 'null') as Job | null } catch { return null } })
  const setJob = (j: Job | null) => {
    setJobState(j)
    try { if (j) localStorage.setItem(store, JSON.stringify(j)); else localStorage.removeItem(store) } catch { /* saklama kapalı */ }
  }
  const st = useMercek<Status>('status')
  if (st.error && !st.data) return <div className={PAD}><ErrorState compact text={st.error} onRetry={() => void st.reload()} /></div>
  if (!st.data) return <div className={PAD}><Skeleton className="h-24" /><Skeleton className="h-40" /></div>
  if (!st.data.can.research) return <p className="st-meta p-4">MERCEK’i kullanma yetkiniz yok. Yetkiyi yönetici açar.</p>
  return job ? <Work key={job.id} job={job} setJob={setJob} s={st.data} projectId={projectId} open={open} /> : <Material s={st.data} onStart={(id) => setJob({ id })} />
}

function Material({ s, onStart }: { s: Status; onStart: (id: string) => void }) {
  const [mode, setMode] = useState<'own' | 'research'>('own')
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [q, setQ] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const pick = useRef<HTMLInputElement>(null)
  const recent = useMercek<Recent>('research')
  const own = mode === 'own'
  const ok = own ? !!title.trim() && (!!notes.trim() || files.length > 0) : q.trim().length > 4
  const submit = async () => {
    setBusy(true)
    try {
      const body = own ? { question: title.trim(), startKind: 'OWN', depth: 'STANDART', webSearch: false, ...(notes.trim() ? { notes: notes.trim() } : {}) } : { question: q.trim(), startKind: files.length ? 'DOCUMENT' : 'TOPIC', depth: 'STANDART', webSearch: true }
      const { id } = await api<{ id: string }>('POST', 'research', body)
      for (const f of files) await uploadDocument(id, f).catch((e) => toast.error(errorText(e), { duration: 7000 }))
      if (!own) await api('POST', `research/${id}/plan`).catch((e) => toast.error(errorText(e), { duration: 7000 }))
      onStart(id)
    } catch (e) {
      toast.error(errorText(e), { duration: 7000 })
      setBusy(false)
    }
  }
  return (
    <form className={PAD} onSubmit={(e) => { e.preventDefault(); if (ok && !busy) void submit() }} onDragOver={(e) => e.dataTransfer.types.includes('Files') && e.preventDefault()} onDrop={(e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); const l = Array.from(e.dataTransfer.files); setFiles((x) => [...x, ...l].slice(0, 10)) }}>
      <Segmented label="Malzeme nereden gelecek" className="w-full [&>button]:flex-1 [&>button]:justify-center" value={mode} onChange={setMode} options={[{ id: 'own', label: 'Araştırmam hazır', icon: FileText }, { id: 'research', label: 'MERCEK araştırsın', icon: Search }]} />
      {own ? (
        <>
          <Field label="Konu başlığı" htmlFor="mercek-baslik"><input id="mercek-baslik" maxLength={200} className="st-input" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
          <Field label="Araştırma metniniz" htmlFor="mercek-metin"><textarea id="mercek-metin" rows={8} className="st-input h-auto resize-y py-2 leading-relaxed" placeholder="Ne oldu, ne zaman, kim ne dedi, rakamlar neler" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        </>
      ) : <Field label="Ne araştırılsın?" htmlFor="mercek-soru"><textarea id="mercek-soru" rows={5} maxLength={2000} className="st-input h-auto resize-y py-2 leading-relaxed" placeholder="Konu, kişi, kurum ya da olay" value={q} onChange={(e) => setQ(e.target.value)} /></Field>}
      {files.length ? <ul className="flex flex-col gap-1">{files.map((f, i) => <li key={i} className="flex items-center gap-2 rounded-lg bg-[rgb(var(--color-surface))] py-1 pl-3 pr-1 text-[13px]"><span className="min-w-0 flex-1 truncate">{f.name}</span><button type="button" className="st-icon-btn" aria-label={`${f.name} dosyasını çıkar`} onClick={() => setFiles((l) => l.filter((_, k) => k !== i))}><X aria-hidden="true" /></button></li>)}</ul> : null}
      <input ref={pick} type="file" hidden multiple accept={ACCEPT} onChange={(e) => { const l = Array.from(e.target.files ?? []); e.target.value = ''; setFiles((x) => [...x, ...l].slice(0, 10)) }} />
      <div className="flex flex-wrap gap-2">
        <Button icon={Paperclip} onClick={() => pick.current?.click()}>Belge ekle</Button>
        <Button type="submit" variant="primary" icon={ArrowRight} busy={busy} disabled={!ok || (!own && !s.ready)}>{own ? 'Senaryoya geç' : 'Araştırma planını hazırla'}</Button>
      </div>
      <p className="st-meta">{own ? 'Bu adım ücretsizdir. Projeye eklediğiniz fotoğraf ve videolar yeni çizelgede de hazır olur.' : s.ready ? 'Plan ve tutar önünüze gelir; siz onaylamadan araştırma başlamaz. Planı yazmak da AI hakkınızdan küçük bir pay düşer.' : s.blockText}</p>
      {recent.data?.items.length ? (
        <section aria-label="Hazır dosyalar" className="border-t border-[rgb(var(--border-subtle))] pt-3">
          <h3 className="text-[14px] font-semibold">Dosyalarınız</h3>
          <ul className="mt-1.5">{recent.data.items.filter((r) => r.state !== 'ARCHIVED').slice(0, 6).map((r) => <li key={r.id}><button type="button" onClick={() => onStart(r.id)} className="block w-full truncate rounded-lg px-2 py-2 text-left text-[14px] hover:bg-[rgb(var(--color-surface))]">{r.title}</button></li>)}</ul>
        </section>
      ) : null}
    </form>
  )
}

function Work({ job, setJob, s, projectId, open }: { job: Job; setJob: (j: Job | null) => void; s: Status; projectId: string; open: (projectId: string) => void }) {
  const q = useMercek<Detail>(`research/${job.id}`)
  const d = q.data
  const [busy, setBusy] = useState(false)
  const [placing, setPlacing] = useState(false)
  const [again, setAgain] = useState(false)
  const [type, setType] = useState<'REELS' | 'YOUTUBE'>('YOUTUBE')
  const [sec, setSec] = useState<number>(300)
  const [note, setNote] = useState('')
  const stage = d ? startStage(d, job.writing ?? null, again) : null
  usePoll(!!d?.research.busy, q.reload)
  const est = useMercek<{ usd: number; textUsd: number; leftUsd: number; files: number }>(stage?.step === 'write' ? `research/${job.id}/content-estimate?type=${type}&seconds=${sec}` : null)

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    try { await fn() } catch (e) { toast.error(errorText(e), { duration: 8000 }) }
    await q.reload()
    setBusy(false)
  }
  const place = async (contentId: string) => {
    setPlacing(true)
    try {
      const r = await api<{ projectId: string }>('POST', `contents/${contentId}/media-studio`, { from: projectId })
      setJob(null)
      open(r.projectId)
    } catch (e) {
      toast.error(errorText(e), { duration: 8000 })
      setJob({ id: job.id })
      setPlacing(false)
    }
  }
  const made = stage?.step === 'place' ? stage.contentId : null
  const once = useRef<string | null>(null)
  useEffect(() => {
    if (!made || once.current === made) return
    once.current = made
    void place(made)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- senaryo bitince bir kez
  }, [made])

  if (q.error && !d) return <div className={PAD}><ErrorState compact text={q.error} onRetry={() => void q.reload()} /><Button onClick={() => setJob(null)}>Başka konu seç</Button></div>
  if (!d || !stage) return <div className={PAD}><Skeleton className="h-24" /><Skeleton className="h-40" /></div>
  const r = d.research
  const over = !!est.data && est.data.textUsd > est.data.leftUsd
  return (
    <div className={PAD}>
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 text-[15px] font-semibold">{r.title}</h3>
        {placing || stage.step === 'wait' ? null : <button type="button" onClick={() => setJob(null)} className="shrink-0 text-[13px] font-semibold text-[rgb(var(--text-link))]">Başka konu</button>}
      </div>
      {placing || stage.step === 'place' ? <Wait title="Çizelgeye yerleştiriliyor" text="Senaryo, altyazılar ve görüntü yerleri birazdan bu ekranda açılır." /> : stage.step === 'wait' ? (
        <Wait title={stage.title} text={r.stepText ?? 'Birkaç dakika sürebilir. Pencereyi kapatsanız da sürer.'}><Button size="sm" variant="ghost" busy={busy} onClick={() => void act(() => api('POST', `research/${job.id}/stop`))}>Durdur</Button></Wait>
      ) : (
        <>
          {r.job?.error ? <p role="alert" className="text-[13px] text-[rgb(var(--st-err))]">{r.job.error}</p> : null}
          {stage.step === 'plan' ? <Button variant="primary" busy={busy} disabled={!s.ready} onClick={() => void act(() => api('POST', `research/${job.id}/plan`))}>Araştırma planını hazırla</Button> : null}
          {stage.step === 'approve' && r.plan ? (
            <>
              <p className="text-[14px] leading-relaxed">{r.plan.purpose}</p>
              <ul className="list-disc space-y-1 pl-5 text-[14px]">{r.plan.questions.map((x, i) => <li key={i}>{x}</li>)}</ul>
              <Button variant="primary" busy={busy} disabled={!s.ready} onClick={() => void act(() => api('POST', `research/${job.id}/start`, { estimateUsd: d.estimate.totalUsd }))}>Araştırmayı başlat</Button>
              <p className="st-meta">Tahmini üst tutar {usd(d.estimate.totalUsd)}. Bu dosyada en çok {usd(Math.min(r.limits.maxCostUsd, s.limits.perResearchUsd || Infinity))} harcanabilir.</p>
            </>
          ) : null}
          {stage.step === 'empty' ? <p className="text-[14px]">Bu dosyada henüz okunabilen malzeme yok. <a className="font-semibold text-[rgb(var(--text-link))]" href={`/admin/mercek/arastirma/${job.id}`}>Dosyayı açıp malzeme ekleyin</a>.</p> : null}
          {stage.step === 'ready' ? (
            <>
              <p className="text-[14px]">Bu konunun senaryosu hazır: <strong>{stage.title}</strong></p>
              <div className="flex flex-wrap gap-2"><Button variant="primary" onClick={() => void place(stage.contentId)}>Çizelgeye yerleştir</Button><Button onClick={() => setAgain(true)}>Yeni senaryo yaz</Button></div>
            </>
          ) : null}
          {stage.step === 'write' ? (
            <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void act(async () => { const before = d.contents.map((x) => x.id); await api('POST', `research/${job.id}/contents`, { type, profile: 'yorumcu', instruction: note.trim(), seconds: sec, aspect: type === 'REELS' ? '9:16' : '16:9' }); setJob({ id: job.id, writing: before }) }) }}>
              <Segmented label="Video türü" className="w-full [&>button]:flex-1 [&>button]:justify-center" value={type} onChange={(v) => (setType(v), setSec(LENGTHS[v][v === 'REELS' ? 1 : 0]))} options={[{ id: 'YOUTUBE', label: 'Yatay video' }, { id: 'REELS', label: 'Dikey kısa video' }]} />
              <Field label="Uzunluk" htmlFor="mercek-sure"><select id="mercek-sure" className="st-input" value={sec} onChange={(e) => setSec(Number(e.target.value))}>{LENGTHS[type].map((x) => <option key={x} value={x}>{len(x)}</option>)}</select></Field>
              <Field label="Özellikle anlatılsın (isteğe bağlı)" htmlFor="mercek-istek"><textarea id="mercek-istek" rows={2} maxLength={1500} className="st-input h-auto resize-y py-2" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
              <Button type="submit" variant="primary" icon={ArrowRight} busy={busy} disabled={!s.ready || !est.data || over}>Senaryoyu yaz ve yerleştir</Button>
              <p className="st-meta">{!s.ready ? s.blockText : est.error ? est.error : !est.data ? 'Tutar hesaplanıyor.' : over ? `Bu uzunluk için ${usd(est.data.usd)} gerekiyor, dosyada ${usd(est.data.leftUsd)} kaldı. Süreyi kısaltın.` : `En çok ${usd(est.data.usd)} harcanır${est.data.files ? '; belgelerin uzunluğuna göre değişebilir' : ''}. Bitince çizelge bu ekranda dolu açılır; şimdiki projeniz Projelerim’de kalır.`}</p>
            </form>
          ) : null}
        </>
      )}
    </div>
  )
}
