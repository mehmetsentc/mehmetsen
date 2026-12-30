'use client'

/** MERCEK «Başla»: tek dosya yaşam döngüsü, iki başlangıç. Kaydetmek hiçbir AI çağrısı ya da tarama başlatmaz (Master Talimat s.53). */
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Check as CheckMark, FileText, Link2, Paperclip, ScanSearch, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { errorText } from '@/components/admin/apiMerkezi/client'
import { Badge, Load, Meter, useAction } from '@/components/admin/apiMerkezi/ui'
import { Button, Field, Pill, Toggle } from '@/components/media-studio/ui'
import { Column, Fact, ReasonButton } from '@/components/media-studio/ui/Columns'
import { TURKISH_PROVINCES } from '@/constants/cities'
import { DEFAULT_PROFILES, DEPTH_LABEL, DEPTHS, OUTPUT_LABEL, OUTPUTS, OWN_KIND, OWN_NOTE_MAX, PROFILE_IDS, START_KINDS, START_LABEL, type Depth, type ResearchState } from '@/lib/mercek/config'
import { MERCEK_ROOT } from '@/lib/mercek/nav'
import { cn } from '@/lib/utils'
import { ACCEPT, api, researchHref, uploadDocument, usd, useMercek, type ContentItem, type Status } from './client'
import { FileTable } from './DosyaTablosu'
import { EMPTY_DRAFT, readDraftFiles, readNewFileDraft, writeDraftFiles, writeNewFileDraft, type NewFileDraft } from './newFileDraft'
import { Pick } from './ortak'
import { Road } from './Rehber'

const LINK = /https?:\/\/\S+/g
const MODES = [
  { own: true, icon: FileText, name: 'Malzemem hazır', say: 'Elimdeki metin, belge ya da bağlantıdan yazılsın' },
  { own: false, icon: ScanSearch, name: 'MERCEK araştırsın', say: 'Yalnız konuyu yazayım, kaynakları MERCEK bulsun' },
] as const
const lines = (s: string) => [...new Set(s.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean))]
const FILES_MAX = 10

export function Merkez() {
  const router = useRouter()
  const status = useMercek<Status>('status')
  const recent = useMercek<{ items: ResearchItem[] }>('research')
  const contents = useMercek<{ items: ContentItem[] }>('contents')
  const picker = useRef<HTMLInputElement>(null)
  const { busy, act } = useAction()
  const [f, setF] = useState<NewFileDraft>(EMPTY_DRAFT)
  const [files, setFiles] = useState<File[]>([])
  const [links, setLinks] = useState(false)
  const [over, setOver] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [kept, setKept] = useState(false)
  const s = status.data
  const set = (x: Partial<NewFileDraft>) => setF((v) => ({ ...v, ...x }))
  const addFiles = (l: File[]) => setFiles((x) => { if (x.length + l.length > FILES_MAX) toast.error(`Bir kerede en çok ${FILES_MAX} belge eklenir; kalanını dosyanın içinde ekleyin.`); return [...x, ...l].slice(0, FILES_MAX) })

  // Taslak ve ekler bu tarayıcıda saklanır; sayfa kapansa da kaybolmaz.
  useEffect(() => {
    let on = true
    void readDraftFiles().then((l) => {
      if (!on) return
      const d = readNewFileDraft()
      if (d) { setF(d); setLinks(!!d.urls) }
      if (l.length) setFiles((x) => (x.length ? x : l))
      setLoaded(true)
    })
    return () => { on = false }
  }, [])
  useEffect(() => {
    if (!loaded) return
    const t = setTimeout(() => { const empty = !f.title && !f.notes && !f.q && !f.urls && !f.transcript; setKept(writeNewFileDraft(empty ? null : f) && !empty) }, 400)
    return () => clearTimeout(t)
  }, [f, loaded])
  useEffect(() => { if (loaded) void writeDraftFiles(files) }, [files, loaded])

  const urls = lines(f.urls)
  const inline = f.own ? [] : (f.q.match(LINK) ?? [])
  const missing = f.own ? (!f.title.trim() ? 'Konu başlığını yazın.' : !f.notes.trim() && !files.length && !urls.length ? 'Araştırma notu, belge ya da bağlantı ekleyin.' : null) : !f.q.trim() ? 'Araştırılacak konuyu yazın.' : null
  const dates = f.from && f.to && f.from > f.to ? 'Bitiş tarihi başlangıçtan önce olamaz.' : null
  const denied = s && !s.can.research ? 'Dosya açma yetkiniz yok.' : null

  const save = () => act(async () => {
    const period = { ...(f.from ? { from: f.from } : {}), ...(f.to ? { to: f.to } : {}), output: f.output }
    const { id } = await api<{ id: string }>('POST', 'research', f.own
      ? { question: f.title.trim(), startKind: OWN_KIND, depth: 'STANDART', webSearch: false, ...period, ...(f.notes.trim() ? { notes: f.notes.trim() } : {}) }
      : { question: f.q.trim(), depth: f.depth, webSearch: f.web, profile: f.profile, startKind: files.length && f.kind === 'TOPIC' ? 'DOCUMENT' : inline.length && f.kind === 'TOPIC' ? 'NEWS_URL' : f.kind, urls: [...new Set([...inline, ...urls])].slice(0, 30), ...period, ...(f.region.trim() ? { region: f.region.trim() } : {}), ...(f.citySlug ? { citySlug: f.citySlug } : {}), ...(f.transcript.trim() ? { transcript: f.transcript.trim() } : {}) })
    // Dosya açıldıktan sonra yüklenemeyen ek adıyla söylenir; kullanıcı onu dosyanın içinde yeniden ekler.
    for (const x of files) await uploadDocument(id, x).catch((e) => toast.error(`${x.name} eklenemedi: ${errorText(e)}`, { duration: 9000 }))
    if (f.own) for (const url of urls.slice(0, 30)) await api('POST', `research/${id}/sources`, { url }).catch((e) => toast.error(`${url}: ${errorText(e)}`, { duration: 9000 }))
    writeNewFileDraft(null)
    await writeDraftFiles([])
    toast.success(f.own ? 'Malzeme kaydedildi; şimdi ne hazırlanacağını seçin' : 'Dosya açıldı; şimdi planı hazırlatın')
    router.push(`${researchHref(id)}?bolum=${f.own ? 'yaz' : 'plan'}`)
  })

  return (
    <div className="space-y-6">
      <Road />
      <form aria-label="Yeni dosya" onSubmit={(e) => { e.preventDefault(); if (!missing && !dates && !denied) void save() }} className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px] 2xl:grid-cols-[minmax(0,1fr)_380px]">
        <Column title="1. Malzemenizi ekleyin" action={kept ? <span role="status" className="st-meta">Taslak bu tarayıcıda saklı</span> : null}>
          <div role="radiogroup" aria-label="Malzeme nereden gelecek" className="grid gap-3 sm:grid-cols-2">
            {MODES.map((m) => { const on = f.own === m.own; return (
              <button key={m.name} type="button" role="radio" aria-checked={on} onClick={() => set({ own: m.own })} className="st-row !items-start !p-4">
                {on ? <CheckMark className="mt-0.5 h-5 w-5 shrink-0 text-[rgb(var(--st-info))]" aria-hidden /> : <m.icon className="mt-0.5 h-5 w-5 shrink-0 text-[rgb(var(--color-muted))]" aria-hidden />}
                <span className="min-w-0"><span className="block text-[16px] font-semibold text-[rgb(var(--color-text))]">{m.name}</span><span className="st-meta mt-0.5 block">{m.say}</span></span>
              </button>
            ) })}
          </div>
          <div onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); addFiles(Array.from(e.dataTransfer.files)) }} className={cn('mt-2 space-y-4 rounded-lg', over && 'outline-dashed outline-2 outline-offset-4 outline-[rgb(var(--st-focus))]')}>
            {f.own ? <>
              <Field label="Konu nedir?"><input required maxLength={200} className="st-input" placeholder="Ör. 2026’da sanat dünyasında neler oldu?" value={f.title} onChange={(e) => set({ title: e.target.value })} /></Field>
              <Field label="Elinizdeki metin ve notlar" hint={f.notes.length > 40_000 ? `${f.notes.length.toLocaleString('tr-TR')} / ${OWN_NOTE_MAX.toLocaleString('tr-TR')} karakter` : 'Metniniz belgedeyse burayı boş bırakıp «Belge ekle»ye basın ya da dosyayı buraya sürükleyin.'}><textarea rows={9} maxLength={OWN_NOTE_MAX} className="st-input text-[16px] !leading-7" placeholder="Haber metnini, araştırmanızı ya da notlarınızı buraya yapıştırın" value={f.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>
            </> : <Field label="Araştırılacak konu" hint="Haber bağlantısı da yapıştırabilirsiniz."><textarea rows={5} maxLength={2000} className="st-input text-[16px] !leading-7" placeholder="Konu, kişi, kurum ya da olay; kapsam ve sorularınız" value={f.q} onChange={(e) => set({ q: e.target.value })} /></Field>}
            {files.length ? <ul aria-label="Eklenen belgeler" className="flex flex-wrap gap-2">{files.map((x, i) => <li key={`${x.name}${i}`} className="st-chip max-w-full"><span className="truncate">{x.name}</span><button type="button" aria-label={`${x.name} belgesini çıkar`} onClick={() => setFiles((l) => l.filter((_, k) => k !== i))}><X className="h-4 w-4" /></button></li>)}</ul> : null}
            {links ? <Field label="Bağlantılar" hint={f.own ? 'Her satıra bir adres. Yalnız bu sayfalar okunur, başka arama yapılmaz.' : 'Her satıra bir adres; en çok 30.'}><textarea rows={3} className="st-input" value={f.urls} onChange={(e) => set({ urls: e.target.value })} /></Field> : null}
            {f.own ? null : (
              <details>
                <summary className="cursor-pointer text-[14px] font-semibold text-[rgb(var(--color-text))]">Kapsam ve kaynak ayrıntıları</summary>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <Pick label="Derinlik" value={f.depth} onChange={(depth) => set({ depth })} options={DEPTHS.map((d) => [d, DEPTH_LABEL[d]] as const)} />
                  <Pick label="Bakış açısı" value={f.profile} onChange={(profile) => set({ profile })} options={PROFILE_IDS.map((p) => [p, s?.names.profiles[p] ?? DEFAULT_PROFILES[p].name] as const)} />
                  <Pick label="Neyle başlıyorsunuz?" value={f.kind} onChange={(kind) => set({ kind })} options={START_KINDS.map((k) => [k, START_LABEL[k]] as const)} />
                  <Pick label="İl" value={f.citySlug} onChange={(citySlug) => set({ citySlug })} options={[['', 'Bütün Türkiye'], ...TURKISH_PROVINCES.map((p) => [p.slug, p.name] as const)]} />
                  <Field label="İlçe ya da bölge"><input className="st-input" maxLength={120} value={f.region} onChange={(e) => set({ region: e.target.value })} /></Field>
                  <Field className="sm:col-span-2" label="Video ya da ses dökümü" hint="MERCEK video ve ses dosyasını yazıya dökemez; dökümü buraya yapıştırın."><textarea className="st-input" rows={3} maxLength={60000} value={f.transcript} onChange={(e) => set({ transcript: e.target.value })} /></Field>
                </div>
              </details>
            )}
          </div>
          <input ref={picker} type="file" multiple hidden accept={ACCEPT} onChange={(e) => { const picked = Array.from(e.target.files ?? []); e.target.value = ''; addFiles(picked) }} />
          <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-wrap gap-2"><Button icon={Paperclip} onClick={() => picker.current?.click()}>Belge ekle</Button><Button icon={Link2} aria-expanded={links} onClick={() => setLinks((x) => !x)}>Bağlantı ekle</Button></div>
            <ReasonButton type="submit" variant="primary" busy={busy} disabled={!s} reason={denied ?? missing ?? dates} className="w-full sm:w-60">{f.own ? 'Kaydet ve senaryoya geç' : 'Kaydet ve plana geç'}</ReasonButton>
          </div>
        </Column>

        <Column title="Ayrıntılar" action={<Pill>İsteğe bağlı</Pill>}>
          <fieldset className="st-fact space-y-2"><legend className="sr-only">Dönem</legend><p className="font-semibold">Dönem</p>
            <p className="st-meta">{f.from || f.to ? `${f.from || 'Başlangıç yok'} – ${f.to || 'bugün'}` : 'Tarih aralığı seçilmedi'}</p>
            <div className="grid grid-cols-2 gap-2 max-[420px]:grid-cols-1 lg:grid-cols-1 2xl:grid-cols-2"><input type="date" aria-label="Dönem başlangıcı" className="st-input" value={f.from} onChange={(e) => set({ from: e.target.value })} /><input type="date" aria-label="Dönem bitişi" className="st-input" value={f.to} onChange={(e) => set({ to: e.target.value })} /></div>
          </fieldset>
          <div className="st-fact"><Pick label="Çıktı" value={f.output} onChange={(output) => set({ output })} options={OUTPUTS.map((o) => [o, OUTPUT_LABEL[o]] as const)} /></div>
          {f.own ? <Fact label="Web araması">Kapalı; yalnız eklediğiniz kaynaklar okunur</Fact> : <div className="st-fact"><Toggle checked={f.web} onChange={(web) => set({ web })} label={<><span className="font-semibold">Web araması</span><span className="st-meta block">{f.web ? 'İzin verildi; plan onayıyla başlar' : 'Kapalı'}</span></>} /></div>}
          <Fact label="Maliyet tahmini">{f.own ? 'Dosya açmak ücretsiz; yazım tutarı dosyada gösterilir' : 'Hesaplanmadı'}</Fact>
          {s && !f.own && !s.ready ? <Fact label="AI durumu" tone="warn">{s.blockText}</Fact> : null}
          <p className="st-meta">Kaydetmek ücretsizdir. AI, tutarı görüp onaylamadan çalışmaz.</p>
        </Column>
      </form>

      <Load q={recent}>{() => recent.data!.items.length ? (
        <section aria-labelledby="devam">
          <div className="mb-3 flex items-baseline justify-between gap-3"><h2 id="devam" className="st-h2">Kaldığınız yerden devam edin</h2><Link href={`${MERCEK_ROOT}/arsiv`} className="st-link">Bütün dosyalar</Link></div>
          <FileTable items={recent.data!.items.slice(0, 5)} contents={contents.data?.items ?? null} />
        </section>
      ) : null}</Load>
      {s ? <p className="st-meta flex flex-wrap gap-x-2"><span>{s.key ? `Kalan AI hakkı ${usd(s.key.remainingUsd)}, bugün harcanan ${usd(s.spent.dayUsd)}.` : 'Claude anahtarı eklenmedi.'}</span><Link href={`${MERCEK_ROOT}/butce`} className="st-link">Bütçe</Link></p> : null}
    </div>
  )
}

export type ResearchItem = { id: string; title: string; own: boolean; state: ResearchState; depth: Depth; profile: string; sources: number; claims: number; verified: number; contents: number; usd: number; updatedAt: string }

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
