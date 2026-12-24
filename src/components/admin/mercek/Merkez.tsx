'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { Clapperboard, FileSearch, Folder, Globe, Network, Paperclip, PenTool, ScanSearch, Search, ShieldCheck, Wallet, X, type LucideIcon } from 'lucide-react'
import toast from 'react-hot-toast'
import { errorText } from '@/components/admin/apiMerkezi/client'
import { Badge, Btn, F, FIELD, Load, Meter, Sel, useAction } from '@/components/admin/apiMerkezi/ui'
import { TURKISH_PROVINCES } from '@/constants/cities'
import { DEFAULT_PROFILES, DEPTH_LABEL, DEPTHS, OWN_KIND, OWN_NOTE_MAX, PROFILE_IDS, START_KINDS, START_LABEL, STATE_LABEL, type Depth, type StartKind } from '@/lib/mercek/config'
import { MERCEK_SECTIONS, type MercekSectionId } from '@/lib/mercek/nav'
import { cn } from '@/lib/utils'
import { ACCEPT, api, researchHref, stateTone, uploadDocument, usd, useMercek, type Status, AREA } from './client'

const ICONS: Partial<Record<MercekSectionId, LucideIcon>> = { merkez: Search, arsiv: Folder, belgeler: FileSearch, iliskiler: Network, yorum: PenTool, reels: Clapperboard, dogrulama: ShieldCheck, butce: Wallet }
const LINK = /https?:\/\/\S+/g
const MODES = [['mercek', 'MERCEK araştırsın', 'Claude kaynak arar, analiz eder, dosyayı çıkarır.'], ['own', 'Kendi araştırmam', 'Metni ve belgeleri siz eklersiniz; Claude yalnız yazar.']] as const
const lines = (s: string) => s.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean)

export function Merkez() {
  const router = useRouter()
  const status = useMercek<Status>('status')
  const recent = useMercek<{ items: ResearchItem[] }>('research')
  const input = useRef<HTMLTextAreaElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const { busy, act } = useAction()
  const [q, setQ] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [web, setWeb] = useState(true)
  const [depth, setDepth] = useState<Depth>('DERIN')
  const [kind, setKind] = useState<StartKind>('TOPIC')
  const [o, setO] = useState({ urls: '', from: '', to: '', region: '', citySlug: '', transcript: '', profile: 'arastirmaci' })
  const [more, setMore] = useState(false)
  const [own, setOwn] = useState(false)
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const s = status.data
  const set = (k: keyof typeof o) => (v: string) => setO((x) => ({ ...x, [k]: v }))
  const choose = (k: StartKind) => { setKind(k); if (['NEWS_URL', 'NEWS_LIST', 'DATE_RANGE', 'REGION', 'TRANSCRIPT'].includes(k)) setMore(true); if (['DOCUMENT', 'IMAGE'].includes(k)) picker.current?.click() }

  const submitOwn = () => act(async () => {
    if (!title.trim()) throw new Error('Konu başlığını yazın.')
    const links = [...new Set(lines(o.urls))]
    if (!notes.trim() && !files.length && !links.length) throw new Error('Araştırma metninizi ya da en az bir belge ekleyin.')
    const { id } = await api<{ id: string }>('POST', 'research', { question: title.trim(), startKind: OWN_KIND, depth: 'STANDART', webSearch: false, ...(notes.trim() ? { notes: notes.trim() } : {}) })
    for (const f of files) await uploadDocument(id, f).catch((e) => toast.error(errorText(e), { duration: 7000 }))
    for (const url of links.slice(0, 30)) await api('POST', `research/${id}/sources`, { url }).catch((e) => toast.error(`${url}: ${errorText(e)}`, { duration: 7000 }))
    router.push(researchHref(id))
  })
  const submit = () => act(async () => {
    const question = q.trim()
    if (!question) { input.current?.focus(); throw new Error('Araştırılacak konuyu yazın.') }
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
    <div className="mx-auto max-w-3xl space-y-4">
      <section className="rounded-3xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4 sm:p-6">
        <div className="mb-5 flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-500/15 text-blue-600 dark:text-blue-400"><ScanSearch className="h-6 w-6" aria-hidden /></span>
          <div className="min-w-0"><h1 className="text-lg font-bold leading-tight">NaHaber MERCEK</h1><p className="text-sm text-[rgb(var(--color-muted))]">Araştırmacı Gazetecilik Merkezi</p></div>
        </div>
        <nav aria-label="MERCEK bölümleri" className="grid grid-cols-2 gap-2.5">
          {MERCEK_SECTIONS.filter((x) => ICONS[x.id]).map((x) => {
            const Icon = ICONS[x.id]!
            const cls = 'flex min-h-[4.25rem] items-center gap-3 rounded-2xl border border-[rgb(var(--color-border))] px-3 py-3 text-left text-sm font-medium transition-colors hover:border-blue-500/50 hover:bg-blue-500/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500'
            const inner = <><Icon className="h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden /><span className="min-w-0">{x.label}</span></>
            return x.id === 'merkez' ? <button key={x.id} type="button" className={cls} onClick={() => input.current?.focus()}>{inner}</button> : <Link key={x.id} href={x.href} className={cls}>{inner}</Link>
          })}
        </nav>

        <form className="mt-6 border-t border-[rgb(var(--color-border))] pt-5" onSubmit={(e) => { e.preventDefault(); void (own ? submitOwn() : submit()) }}>
          <h2 className="mb-2 text-sm font-semibold">Yeni araştırma</h2>
          <div role="radiogroup" aria-label="Araştırmayı kim yapacak" className="mb-3 grid gap-2 sm:grid-cols-2">
            {MODES.map(([k, t, d]) => { const on = own === (k === 'own'); return <button key={k} type="button" role="radio" aria-checked={on} onClick={() => setOwn(k === 'own')} className={cn('rounded-xl border px-3 py-2.5 text-left', on ? 'border-blue-600 bg-blue-500/10' : 'border-[rgb(var(--color-border))] hover:bg-slate-500/10')}><span className="block text-sm font-medium">{t}</span><span className="block text-xs text-[rgb(var(--color-muted))]">{d}</span></button> })}
          </div>
          {own ? (
            <div className="space-y-3">
              <F label="Konu başlığı"><input required className={FIELD} maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} /></F>
              <F label="Araştırma metniniz" hint={`${notes.length.toLocaleString('tr-TR')} / ${OWN_NOTE_MAX.toLocaleString('tr-TR')} karakter. Bulduğunuz bilgileri, tarihleri, rakamları ve kimin söylediğini yazın.`}><textarea className={AREA} rows={9} maxLength={OWN_NOTE_MAX} value={notes} onChange={(e) => setNotes(e.target.value)} /></F>
              <div><Btn onClick={() => picker.current?.click()}><Paperclip className="h-4 w-4" aria-hidden />Belge ekle</Btn><span className="ml-2 text-xs text-[rgb(var(--color-muted))]">PDF, görsel ya da düz metin; dosya başına 15 MB.</span></div>
              {files.length ? <FileList files={files} setFiles={setFiles} /> : null}
              <F label="Bağlantılar (isteğe bağlı)" hint="Her satıra bir adres. Yalnız bu sayfalar okunur, başka arama yapılmaz."><textarea className={AREA} rows={2} value={o.urls} onChange={(e) => set('urls')(e.target.value)} /></F>
            </div>
          ) : <>
          <div className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-3 focus-within:border-blue-500">
            <textarea ref={input} aria-label="Araştırılacak konu" rows={3} maxLength={2000} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Araştırılacak konu, kişi, kurum veya olay…" className="block w-full resize-y bg-transparent text-base outline-none placeholder:text-[rgb(var(--color-muted))]" />
            {files.length ? <FileList files={files} setFiles={setFiles} /> : null}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button type="button" onClick={() => picker.current?.click()} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm text-[rgb(var(--color-muted))] hover:bg-slate-500/10"><Paperclip className="h-4 w-4" aria-hidden />Belge ekle</button>
              <button type="button" role="switch" aria-checked={web} onClick={() => setWeb(!web)} className={cn('inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm', web ? 'bg-blue-500/10 font-medium text-blue-700 dark:text-blue-300' : 'text-[rgb(var(--color-muted))] line-through hover:bg-slate-500/10')}><Globe className="h-4 w-4" aria-hidden />Kaynak araştırması</button>
            </div>
          </div>
          <div role="radiogroup" aria-label="Araştırma derinliği" className="mt-3 flex flex-wrap gap-2">
            {DEPTHS.map((d) => <button key={d} type="button" role="radio" aria-checked={d === depth} onClick={() => setDepth(d)} className={cn('h-9 rounded-full border px-3.5 text-sm font-medium', d === depth ? 'border-blue-600 bg-blue-600 text-white' : 'border-[rgb(var(--color-border))] hover:bg-slate-500/10')}>{DEPTH_LABEL[d]}</button>)}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <F label="Başlangıç"><Sel value={kind} onChange={(v) => choose(v as StartKind)} options={START_KINDS.map((k) => [k, START_LABEL[k]] as const)} /></F>
            <F label="Gazetecilik profili"><Sel value={o.profile} onChange={set('profile')} options={PROFILE_IDS.map((p) => [p, s?.names.profiles[p] ?? DEFAULT_PROFILES[p].name] as const)} /></F>
          </div>
          <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="mt-3 text-sm font-medium text-blue-700 dark:text-blue-300">{more ? 'Ayrıntıları gizle' : 'Bağlantı, tarih, bölge ya da döküm ekle'}</button>
          {more ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2"><F label="Haber bağlantıları" hint="Her satıra bir adres; en çok 30."><textarea className={AREA} rows={3} value={o.urls} onChange={(e) => set('urls')(e.target.value)} /></F></div>
              <F label="Başlangıç tarihi"><input type="date" className={FIELD} value={o.from} onChange={(e) => set('from')(e.target.value)} /></F>
              <F label="Bitiş tarihi"><input type="date" className={FIELD} value={o.to} onChange={(e) => set('to')(e.target.value)} /></F>
              <F label="İl"><Sel value={o.citySlug} onChange={set('citySlug')} options={[['', 'Bütün Türkiye'], ...TURKISH_PROVINCES.map((p) => [p.slug, p.name] as const)]} /></F>
              <F label="İlçe ya da bölge"><input className={FIELD} maxLength={120} value={o.region} onChange={(e) => set('region')(e.target.value)} /></F>
              <div className="sm:col-span-2"><F label="Video ya da ses dökümü" hint="MERCEK video ve ses dosyasını kendisi yazıya dökemiyor. Dökümü buraya yapıştırın."><textarea className={AREA} rows={3} maxLength={60000} value={o.transcript} onChange={(e) => set('transcript')(e.target.value)} /></F></div>
            </div>
          ) : null}
          </>}
          <input ref={picker} type="file" multiple hidden accept={ACCEPT} onChange={(e) => { const picked = Array.from(e.target.files ?? []); e.target.value = ''; setFiles((l) => [...l, ...picked].slice(0, 10)) }} />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 flex-1 text-xs text-[rgb(var(--color-muted))]">{!s ? '' : own ? 'Bu adım ücretsizdir. Sonraki ekranda türü ve tutarı görüp yazdırırsınız.' : s.ready ? 'Önce yalnız plan hazırlanır. Tahmini tutarı görüp onaylamadan araştırma başlamaz.' : `${s.blockText} Dosya yine de açılır; planı ve kaynakları elle girebilirsiniz.`}</p>
            <Btn type="submit" kind="primary" busy={busy} disabled={!s?.can.research}>{own ? 'Devam et' : s && !s.ready ? 'Dosyayı aç' : 'Plan hazırla'}</Btn>
          </div>
        </form>
      </section>

      <Load q={status}>{() => <Allowance s={s!} />}</Load>
      {recent.data?.items.length ? (
        <section aria-labelledby="son" className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4">
          <h2 id="son" className="mb-1 text-sm font-semibold">Son araştırmalar</h2>
          <ul className="divide-y divide-[rgb(var(--color-border))]">{recent.data.items.slice(0, 5).map((r) => <li key={r.id}><ResearchLine r={r} /></li>)}</ul>
        </section>
      ) : null}
      <p className="text-center text-sm text-[rgb(var(--color-muted))]">Haber ne olduğunu söyler. MERCEK, neden olduğunu sorgular.</p>
    </div>
  )
}

function FileList({ files, setFiles }: { files: File[]; setFiles: (f: (l: File[]) => File[]) => void }) {
  return <ul className="mb-2 flex flex-wrap gap-1.5">{files.map((f, i) => <li key={i} className="flex max-w-full items-center gap-1 rounded-lg bg-slate-500/10 px-2 py-1 text-xs"><span className="truncate">{f.name}</span><button type="button" aria-label={`${f.name} dosyasını çıkar`} onClick={() => setFiles((l) => l.filter((_, k) => k !== i))}><X className="h-3.5 w-3.5" /></button></li>)}</ul>
}

export type ResearchItem = { id: string; title: string; own: boolean; state: keyof typeof STATE_LABEL; depth: Depth; profile: string; sources: number; claims: number; verified: number; contents: number; usd: number; updatedAt: string }
export function ResearchLine({ r }: { r: ResearchItem }) {
  return (
    <Link href={researchHref(r.id)} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 hover:text-blue-700 dark:hover:text-blue-300">
      <span className="min-w-0 flex-1 basis-60 font-medium">{r.title}</span>
      <span className="flex flex-wrap items-center gap-2 text-xs text-[rgb(var(--color-muted))]"><span>{r.sources} kaynak</span><span>{r.own ? `Kendi araştırmam · ${r.contents} içerik` : `${r.verified}/${r.claims} doğrulanmış iddia`}</span><span>{usd(r.usd)}</span><Badge tone={stateTone(r.state)}>{STATE_LABEL[r.state]}</Badge></span>
    </Link>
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
