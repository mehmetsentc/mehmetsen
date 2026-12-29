'use client'

/** MERCEK giriş ekranı: tek soru (malzeme hazır mı, araştırılsın mı), tek yazı alanı ve yarım kalan işler. */
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState, type ReactNode } from 'react'
import { ArrowRight, FileText, Paperclip, ScanSearch, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { date, errorText } from '@/components/admin/apiMerkezi/client'
import { Badge, Btn, Check, F, FIELD, Load, Meter, Sel, useAction } from '@/components/admin/apiMerkezi/ui'
import { TURKISH_PROVINCES } from '@/constants/cities'
import { DEFAULT_PROFILES, DEPTH_LABEL, DEPTHS, OWN_KIND, OWN_NOTE_MAX, PROFILE_IDS, START_KINDS, START_LABEL, STATE_LABEL, type Depth, type ResearchState, type StartKind } from '@/lib/mercek/config'
import { MERCEK_ROOT } from '@/lib/mercek/nav'
import { nextStep } from '@/lib/mercek/steps'
import { cn } from '@/lib/utils'
import { ACCEPT, api, researchHref, stateTone, uploadDocument, usd, useMercek, type ContentItem, type Status, AREA } from './client'

const LINK = /https?:\/\/\S+/g
const MUTED = 'text-[rgb(var(--color-muted))]'
const MODES = [
  { own: true, icon: FileText, name: 'Araştırmam hazır', say: 'Metninizi ve belgelerinizi ekleyin; senaryo onlardan yazılsın.' },
  { own: false, icon: ScanSearch, name: 'MERCEK araştırsın', say: 'Konuyu yazın; kaynakları MERCEK bulsun, siz denetleyin.' },
] as const
const lines = (s: string) => s.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean)

export function Merkez() {
  const router = useRouter()
  const status = useMercek<Status>('status')
  const recent = useMercek<{ items: ResearchItem[] }>('research')
  const contents = useMercek<{ items: ContentItem[] }>('contents')
  const picker = useRef<HTMLInputElement>(null)
  const { busy, act } = useAction()
  const [own, setOwn] = useState(true)
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [q, setQ] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [web, setWeb] = useState(true)
  const [depth, setDepth] = useState<Depth>('DERIN')
  const [kind, setKind] = useState<StartKind>('TOPIC')
  const [o, setO] = useState({ urls: '', from: '', to: '', region: '', citySlug: '', transcript: '', profile: 'arastirmaci' })
  const [over, setOver] = useState(false)
  const s = status.data
  const set = (k: keyof typeof o) => (v: string) => setO((x) => ({ ...x, [k]: v }))
  const addFiles = (l: File[]) => setFiles((x) => [...x, ...l].slice(0, 10))

  const submitOwn = () => act(async () => {
    if (!title.trim()) throw new Error('Konu başlığını yazın.')
    const links = [...new Set(lines(o.urls))]
    if (!notes.trim() && !files.length && !links.length) throw new Error('Araştırma metninizi ya da en az bir belge ekleyin.')
    const { id } = await api<{ id: string }>('POST', 'research', { question: title.trim(), startKind: OWN_KIND, depth: 'STANDART', webSearch: false, ...(notes.trim() ? { notes: notes.trim() } : {}) })
    for (const f of files) await uploadDocument(id, f).catch((e) => toast.error(errorText(e), { duration: 7000 }))
    for (const url of links.slice(0, 30)) await api('POST', `research/${id}/sources`, { url }).catch((e) => toast.error(`${url}: ${errorText(e)}`, { duration: 7000 }))
    router.push(`${researchHref(id)}?bolum=yaz`)
  })
  const submit = () => act(async () => {
    const question = q.trim()
    if (!question) throw new Error('Araştırılacak konuyu yazın.')
    const inline = question.match(LINK) ?? []
    const { id } = await api<{ id: string }>('POST', 'research', {
      question, depth, webSearch: web, profile: o.profile, startKind: files.length && kind === 'TOPIC' ? 'DOCUMENT' : inline.length && kind === 'TOPIC' ? 'NEWS_URL' : kind, urls: [...new Set([...inline, ...lines(o.urls)])].slice(0, 30),
      ...(o.from ? { from: o.from } : {}), ...(o.to ? { to: o.to } : {}), ...(o.region.trim() ? { region: o.region.trim() } : {}), ...(o.citySlug ? { citySlug: o.citySlug } : {}), ...(o.transcript.trim() ? { transcript: o.transcript.trim() } : {}),
    })
    // Dosya açıldıktan sonraki aksaklık araştırmayı kaybettirmez: kullanıcı dosyaya geçer ve oradan sürdürür.
    for (const f of files) await uploadDocument(id, f).catch((e) => toast.error(errorText(e), { duration: 7000 }))
    if (s?.ready) await api('POST', `research/${id}/plan`).catch((e) => toast.error(errorText(e), { duration: 7000 }))
    router.push(researchHref(id))
  })

  return (
    <div className="mx-auto max-w-5xl space-y-10">
      <form aria-label="Yeni dosya" onSubmit={(e) => { e.preventDefault(); void (own ? submitOwn() : submit()) }}>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Bugün neyi anlatıyorsunuz?</h1>
        <div role="radiogroup" aria-label="Malzeme nereden gelecek" className="mt-5 grid gap-3 sm:grid-cols-2">
          {MODES.map((m) => { const on = own === m.own; return (
            <button key={m.name} type="button" role="radio" aria-checked={on} onClick={() => setOwn(m.own)} className={cn('flex items-start gap-4 rounded-2xl border bg-[rgb(var(--color-card))] p-5 text-left transition-colors', on ? 'border-[rgb(var(--color-brand))]' : 'border-[rgb(var(--color-border))] hover:border-[rgb(var(--border-strong))]')}>
              <m.icon className={cn('mt-0.5 h-6 w-6 shrink-0', on ? 'text-[rgb(var(--color-brand))]' : MUTED)} aria-hidden />
              <span><span className="block text-base font-semibold">{m.name}</span><span className={cn('mt-1 block text-sm leading-relaxed', MUTED)}>{m.say}</span></span>
            </button>
          ) })}
        </div>

        <div onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); addFiles(Array.from(e.dataTransfer.files)) }}
          className={cn('mt-3 rounded-2xl border bg-[rgb(var(--color-card))] transition-colors focus-within:border-[rgb(var(--border-strong))]', over ? 'border-dashed border-[rgb(var(--color-brand))]' : 'border-[rgb(var(--color-border))]')}>
          <div className="px-5 pt-5">
            {own ? <>
              <input aria-label="Konu başlığı" required maxLength={200} placeholder="Konu başlığı" value={title} onChange={(e) => setTitle(e.target.value)} className="block w-full bg-transparent text-lg font-semibold outline-none placeholder:font-normal placeholder:text-[rgb(var(--color-muted))]" />
              <textarea aria-label="Araştırma metniniz" rows={7} maxLength={OWN_NOTE_MAX} placeholder="Araştırma metninizi buraya yapıştırın: ne oldu, ne zaman, kim ne dedi, rakamlar neler. Belgelerinizi bu alana bırakabilirsiniz." value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-3 block w-full resize-y bg-transparent text-[15px] leading-relaxed outline-none placeholder:text-[rgb(var(--color-muted))]" />
            </> : <textarea aria-label="Araştırılacak konu" rows={4} maxLength={2000} placeholder="Araştırılacak konu, kişi, kurum ya da olay. Haber bağlantısı da yapıştırabilirsiniz." value={q} onChange={(e) => setQ(e.target.value)} className="block w-full resize-y bg-transparent text-lg leading-relaxed outline-none placeholder:text-[rgb(var(--color-muted))]" />}
            {files.length ? <div className="mt-3"><FileList files={files} setFiles={setFiles} /></div> : null}
          </div>
          <input ref={picker} type="file" multiple hidden accept={ACCEPT} onChange={(e) => { const picked = Array.from(e.target.files ?? []); e.target.value = ''; addFiles(picked) }} />
          <div className="flex flex-wrap items-center gap-3 px-5 py-4">
            <Btn onClick={() => picker.current?.click()}><Paperclip className="h-4 w-4" aria-hidden />Belge ekle</Btn>
            <p className={cn('min-w-0 flex-1 basis-52 text-xs', MUTED)}>{!s ? '' : own ? (notes.length > 40_000 ? `${notes.length.toLocaleString('tr-TR')} / ${OWN_NOTE_MAX.toLocaleString('tr-TR')} karakter` : 'Bu adım ücretsizdir.') : s.ready ? 'Önce plan ve tutar gösterilir; siz onaylamadan araştırma başlamaz.' : `${s.blockText} Dosya yine de açılır; planı ve kaynakları elle girebilirsiniz.`}</p>
            <Btn type="submit" kind="primary" busy={busy} disabled={!s?.can.research}>{own ? 'Senaryoya geç' : s && !s.ready ? 'Dosyayı aç' : 'Planı hazırla'}<ArrowRight className="h-4 w-4" aria-hidden /></Btn>
          </div>
          <details className="border-t border-[rgb(var(--color-border))] px-5 py-3 text-sm">
            <summary className={cn('cursor-pointer', MUTED)}>{own ? 'Bağlantı da eklemek istiyorum' : 'Araştırmanın derinliği, yeri ve tarihi'}</summary>
            {own ? <div className="mt-3 pb-2"><F label="Bağlantılar" hint="Her satıra bir adres. Yalnız bu sayfalar okunur, başka arama yapılmaz."><textarea className={AREA} rows={3} value={o.urls} onChange={(e) => set('urls')(e.target.value)} /></F></div> : (
              <div className="mt-3 grid gap-4 pb-2 sm:grid-cols-2">
                <F label="Derinlik"><Sel value={depth} onChange={(v) => setDepth(v as Depth)} options={DEPTHS.map((d) => [d, DEPTH_LABEL[d]] as const)} /></F>
                <F label="Bakış açısı"><Sel value={o.profile} onChange={set('profile')} options={PROFILE_IDS.map((p) => [p, s?.names.profiles[p] ?? DEFAULT_PROFILES[p].name] as const)} /></F>
                <F label="Neyle başlıyorsunuz?"><Sel value={kind} onChange={(v) => setKind(v as StartKind)} options={START_KINDS.map((k) => [k, START_LABEL[k]] as const)} /></F>
                <div className="self-end pb-2"><Check checked={web} onChange={setWeb}>İnternette kaynak ara</Check></div>
                <F label="İl"><Sel value={o.citySlug} onChange={set('citySlug')} options={[['', 'Bütün Türkiye'], ...TURKISH_PROVINCES.map((p) => [p.slug, p.name] as const)]} /></F>
                <F label="İlçe ya da bölge"><input className={FIELD} maxLength={120} value={o.region} onChange={(e) => set('region')(e.target.value)} /></F>
                <F label="Başlangıç tarihi"><input type="date" className={FIELD} value={o.from} onChange={(e) => set('from')(e.target.value)} /></F>
                <F label="Bitiş tarihi"><input type="date" className={FIELD} value={o.to} onChange={(e) => set('to')(e.target.value)} /></F>
                <div className="sm:col-span-2"><F label="Haber bağlantıları" hint="Her satıra bir adres; en çok 30."><textarea className={AREA} rows={2} value={o.urls} onChange={(e) => set('urls')(e.target.value)} /></F></div>
                <div className="sm:col-span-2"><F label="Video ya da ses dökümü" hint="MERCEK video ve ses dosyasını yazıya dökemez; dökümü buraya yapıştırın."><textarea className={AREA} rows={3} maxLength={60000} value={o.transcript} onChange={(e) => set('transcript')(e.target.value)} /></F></div>
              </div>
            )}
          </details>
        </div>
      </form>

      <Load q={recent}>{() => recent.data!.items.length ? (
        <section aria-labelledby="devam">
          <div className="mb-3 flex items-baseline justify-between gap-3"><h2 id="devam" className="text-lg font-semibold">Kaldığınız yerden</h2><Link href={`${MERCEK_ROOT}/arsiv`} className="text-sm font-medium text-[rgb(var(--text-link))]">Bütün dosyalar</Link></div>
          <ul className="space-y-2.5">{recent.data!.items.slice(0, 6).map((r) => <li key={r.id}><ResearchLine r={r} contents={contents.data?.items ?? null} /></li>)}</ul>
        </section>
      ) : null}</Load>
      {s ? <p className={cn('flex flex-wrap gap-x-2 text-sm', MUTED)}><span>{s.key ? `Kalan AI hakkı ${usd(s.key.remainingUsd)}, bugün harcanan ${usd(s.spent.dayUsd)}.` : 'Claude anahtarı eklenmedi.'}</span><Link href={`${MERCEK_ROOT}/butce`} className="text-[rgb(var(--text-link))]">Bütçe</Link></p> : null}
    </div>
  )
}

function FileList({ files, setFiles }: { files: File[]; setFiles: (f: (l: File[]) => File[]) => void }) {
  return <ul className="mb-2 flex flex-wrap gap-1.5">{files.map((f, i) => <li key={i} className="flex max-w-full items-center gap-1 rounded-lg bg-slate-500/10 px-2 py-1 text-xs"><span className="truncate">{f.name}</span><button type="button" aria-label={`${f.name} dosyasını çıkar`} onClick={() => setFiles((l) => l.filter((_, k) => k !== i))}><X className="h-3.5 w-3.5" /></button></li>)}</ul>
}

export type ResearchItem = { id: string; title: string; own: boolean; state: ResearchState; depth: Depth; profile: string; sources: number; claims: number; verified: number; contents: number; usd: number; updatedAt: string }
const STEPS = ['Malzeme', 'Senaryo', 'Stüdyo']
/** Bir dosya: nerede kalındı ve sıradaki tek iş. İçerikler okunana kadar düğme dosyayı açar. */
export function ResearchLine({ r, contents }: { r: ResearchItem; contents: ContentItem[] | null }) {
  const next = contents && r.state !== 'ARCHIVED' ? nextStep(r, contents.filter((c) => c.researchId === r.id)) : null
  const note: ReactNode = r.own ? `${r.sources} kaynak ve belge` : r.state === 'RESEARCH_COMPLETE' ? `${r.sources} kaynak, ${r.verified} doğrulanmış bulgu` : <Badge tone={stateTone(r.state)}>{STATE_LABEL[r.state]}</Badge>
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-5 py-4">
      <div className="min-w-0 flex-1 basis-72"><Link href={researchHref(r.id)} className="font-semibold hover:text-[rgb(var(--text-link))]">{r.title}</Link><p className={cn('mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs', MUTED)}><span>{note}</span><span>{date(r.updatedAt)}</span></p></div>
      {next ? <ol aria-label="İlerleme" className="grid w-52 grid-cols-3 gap-1">{STEPS.map((x, i) => <li key={x} className={cn('text-[11px]', i < next.done ? '' : MUTED)}><span aria-hidden className={cn('mb-1 block h-1 rounded-full', i < next.done ? 'bg-emerald-600' : 'bg-[rgb(var(--color-border))]')} />{x}<span className="sr-only">{i < next.done ? ' tamam' : ' bekliyor'}</span></li>)}</ol> : null}
      <Link href={next?.href ?? researchHref(r.id)} className="inline-flex h-9 w-44 items-center justify-center rounded-lg border border-[rgb(var(--color-border))] px-3 text-sm font-medium hover:border-[rgb(var(--color-brand))] hover:text-[rgb(var(--text-link))]">{next?.label ?? 'Dosyayı aç'}</Link>
    </div>
  )
}

/** Kalan kullanım hakkı: her ekranda aynı kaynaktan. */
export function Allowance({ s }: { s: Status }) {
  const line = (label: string, used: number, limit: number) => (
    <div className="min-w-0 space-y-1"><div className="flex justify-between gap-2 text-xs"><span>{label}</span><span className="tabular-nums text-[rgb(var(--color-muted))]">{limit ? `${usd(used)} / ${usd(limit)}` : 'Belirlenmedi'}</span></div><Meter label={label} ratio={limit ? used / limit : null} /></div>
  )
  return (
    <section aria-label="AI kullanım hakkı" className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm">{s.key ? <>Kalan kullanım hakkı <strong className="ml-1 text-xl tabular-nums">{usd(s.key.remainingUsd)}</strong></> : 'Claude anahtarı eklenmedi'}</p>
        <Badge tone={s.ready ? 'ok' : s.emergencyStop ? 'bad' : 'warn'}>{s.ready ? 'AI çalışıyor' : s.blockText}</Badge>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">{line('Anahtar', s.key?.spentUsd ?? 0, s.key?.allowanceUsd ?? 0)}{line('Bugün', s.spent.dayUsd, s.limits.dailyUsd)}{line('Bu ay', s.spent.monthUsd, s.limits.monthlyUsd)}</div>
    </section>
  )
}
