'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Download, Film, ImageOff, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { errorText } from '@/components/admin/apiMerkezi/client'
import { FIELD, Modal } from '@/components/admin/apiMerkezi/ui'
import { Button, EmptyState, Pill, Toggle } from '@/components/media-studio/ui'
import { Column, Columns, Fact, ReasonButton } from '@/components/media-studio/ui/Columns'
import { auth } from '@/lib/firebase/auth'
import { MUSIC_LABEL, SFX_LABEL, TRANSITION_LABEL } from '@/lib/edit/editProject'
import { LOOK_OPTIONS, lookOf } from '@/lib/mercek/editPlan'
import { sourceCode } from '@/lib/mercek/evidence'
import { clock, editNotes, EFFECT_LABEL, MEDIA_ACCEPT, placements, REAL_ONLY, SHOT_LABEL, shotListText, shotProgress, timeScenes, type Media, type Scene, type ShotKind } from '@/lib/mercek/shots'
import { cn } from '@/lib/utils'
import type { Ctx, Go } from './Arastirma'
import { api, saveAs, type ContentDetail } from './client'
import { PART, partName } from './Icerik'
import { Mark } from './ortak'

const MB = 1024 * 1024
type Target = { scene: number; shot: number | null }
const keyOf = (t: Target) => `${t.scene}:${t.shot ?? '+'}`

/** Dosya tarayıcıdan doğrudan depoya gider; sunucu yalnız kendi depomuzdaki dosyayı denetleyip listeye bağlar. */
function useUploads(c: ContentDetail, reload: () => void) {
  const [list, setList] = useState<Record<string, { key: string; name: string; pct: number }>>({})
  const active = Object.keys(list).length > 0
  useEffect(() => {
    if (!active) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [active])
  const one = async (file: File, t: Target) => {
    const kind = MEDIA_ACCEPT[file.type as keyof typeof MEDIA_ACCEPT]
    const max = kind === 'video' ? 200 : 50
    if (!kind) return void toast.error(`${file.name}: JPG, PNG, WEBP, MP4, MOV ya da WEBM yükleyin.`)
    if (file.size >= max * MB) return void toast.error(`${file.name}: en çok ${max} MB olabilir.`)
    const uid = auth.currentUser?.uid
    if (!uid) return void toast.error('Oturumunuz kapanmış; yeniden giriş yapın.')
    const id = crypto.randomUUID()
    const set = (pct: number) => setList((l) => ({ ...l, [id]: { key: keyOf(t), name: file.name, pct } }))
    set(0)
    try {
      const [{ getDownloadURL, ref, uploadBytesResumable }, { storage }] = await Promise.all([import('firebase/storage'), import('@/lib/firebase/storage')])
      const ext = /\.[A-Za-z0-9]{1,5}$/.exec(file.name)?.[0] ?? ''
      const task = uploadBytesResumable(ref(storage, `${kind === 'video' ? 'news-videos' : 'news-images'}/${uid}/mercek/${c.content.id}/${id}${ext}`), file, { contentType: file.type })
      await new Promise<void>((ok, no) => task.on('state_changed', (s) => set(Math.round((s.bytesTransferred / s.totalBytes) * 100)), no, () => ok()))
      const { placed } = await api<{ placed: boolean }>('POST', `contents/${c.content.id}/media`, { ...t, revision: c.content.revision, url: await getDownloadURL(task.snapshot.ref), name: file.name.slice(0, 200) })
      if (!placed) toast.info(`${file.name} yüklendi ama senaryo bu sırada değişti. Yüklediğiniz dosyalardan yeniden seçin.`)
    } catch (e) {
      toast.error(`${file.name}: ${(e as { code?: string }).code?.startsWith?.('storage/') ? 'yüklenemedi, yeniden deneyin.' : errorText(e)}`, { duration: 8000 })
    } finally {
      setList((l) => { const { [id]: _, ...rest } = l; return rest })
      reload()
    }
  }
  /** İlk dosya seçilen satıra girer; fazlası aynı bölüme ek görüntü olur. */
  const upload = async (files: File[], t: Target) => { for (const [i, f] of files.entries()) await one(f, i ? { ...t, shot: null } : t) }
  return { list: Object.values(list), upload }
}

function Thumb({ m }: { m: Media }) {
  const box = 'h-14 w-20 shrink-0 rounded-lg bg-slate-500/10 object-cover'
  // eslint-disable-next-line @next/next/no-img-element -- yönetim önizlemesi; dönüştürme gerekmez
  return m.kind === 'image' ? <img src={m.url} alt="" loading="lazy" className={box} /> : <video src={m.url} muted playsInline preload="metadata" aria-hidden className={box} />
}

const LOOK_FIELDS = [['transition', 'Bölüme giriş geçişi', TRANSITION_LABEL], ['effect', 'Görüntü efekti', EFFECT_LABEL], ['sound', 'Ses efekti', SFX_LABEL], ['music', 'Müzik', MUSIC_LABEL]] as const
/** Bir bölümün kurgu seçimleri. Yalnız aktarımda gerçekten uygulanacak seçenekler listelenir. */
function LookForm({ scene, grave, busy, onSave }: { scene: Scene; grave: boolean; busy: boolean; onSave: (look: Record<string, string>) => void }) {
  const now = lookOf(scene, { auto: true, grave })
  const [v, setV] = useState<Record<string, string>>({ transition: now.transition, effect: now.effect ?? 'none', sound: now.sound ?? 'none', music: now.music ?? 'none' })
  const options = LOOK_OPTIONS(grave)
  const none = { transition: 'Düz kesme', effect: 'Yok (fotoğraf hafifçe yakınlaşır)', sound: 'Yok', music: 'Önceki müzik sürsün' }
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); onSave(v) }}>
      {LOOK_FIELDS.map(([k, name, labels]) => options[k].length > 1 ? (
        <label key={k} className="block text-sm">{name}
          <select className={cn(FIELD, 'mt-1')} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })}>{options[k].map((o) => <option key={o} value={o}>{o === 'none' ? none[k] : (labels as Record<string, string>)[o]}</option>)}</select>
        </label>
      ) : null)}
      <Button variant="primary" type="submit" busy={busy}>Kaydet</Button>
    </form>
  )
}

/** Çekim listesi: bölümler · sahneler · seçili sahne (Master Talimat s.62). Hak kaydı tutulmadığı için «temiz» yazılmaz. */
export function ShotList({ c, ctx, go, opening }: { c: ContentDetail; ctx: Ctx; go: Go; opening: boolean }) {
  const { d, run, busy, reload } = ctx
  const x = c.content
  const input = useRef<HTMLInputElement>(null)
  const target = useRef<Target | null>(null)
  const [pick, setPick] = useState<Target | null>(null)
  const [look, setLook] = useState<number | null>(null)
  const [at, setAt] = useState(0)
  const [sel, setSel] = useState(0)
  const [big, setBig] = useState<Media | null>(null)
  const { list: uploads, upload } = useUploads(c, reload)
  const scenes = timeScenes(x.meta.scenes ?? [], c.duration?.ms ?? 0, c.duration?.marks)
  const head = <div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><button type="button" onClick={() => go('yaz', { icerik: x.id })} className="st-link inline-flex items-center gap-1"><ArrowLeft className="h-4 w-4" aria-hidden />Senaryo editörü</button><h2 className="st-h2 mt-1">Çekim listesi ve sahne planı</h2><p className="st-meta">{x.title} • bölüm bazlı sahne, anlatım, varlık ve hak denetimi.</p></div></div>
  if (!scenes.length) return <div className="space-y-4">{head}<div className="st-panel"><EmptyState icon={Film} title="Bu senaryoda bölüm planı yok" text="Senaryo editöründe bölümleri kaydedince çekim listesi burada açılır." /></div></div>
  const media = x.meta.media ?? []
  const pool = new Map(media.map((m) => [m.id, m]))
  const { total, ready } = shotProgress(x.meta.scenes ?? [], media)
  const grave = !!c.grave
  const mode = { auto: x.meta.autoEdit !== false, grave }
  const notesOf = (s: Scene) => editNotes(lookOf(s, mode))
  const plan = (body: Record<string, unknown>) => run(() => api('POST', `contents/${x.id}/edit-plan`, { revision: x.revision, ...body }))
  const can = !ctx.locked && x.state !== 'ARCHIVED'
  const source = (id: string) => d.sources.find((s) => s.id === id)?.name ?? null
  const choose = (t: Target) => { target.current = t; input.current?.click() }
  const start = (t: Target) => (media.length ? setPick(t) : choose(t))
  const place = (t: Target, id: string | null) => run(() => api('POST', `contents/${x.id}/media/place`, { ...t, revision: x.revision, media: id }))
  const progress = (t: Target) => uploads.filter((u) => u.key === keyOf(t)).map((u, i) => <p key={i} role="status" className="st-meta">{u.name}: {u.pct < 100 ? `%${u.pct}` : 'denetleniyor'}</p>)
  const now = Math.min(at, scenes.length - 1)
  const s = scenes[now]!
  const shown = new Map(placements(s, pool).map((p) => [p.shot, p]))
  const k = Math.min(sel, Math.max(0, s.shots.length - 1))
  const z = s.shots[k]
  const m = z?.media ? pool.get(z.media) : undefined
  const t = { scene: now, shot: k }
  const ms = z ? (shown.get(k)?.ms ?? z.endMs - z.startMs) : 0
  const short = m?.kind === 'video' && (m.durationMs ?? 0) + 250 < ms
  const src = z?.source ? source(z.source) : null
  const notes = notesOf(s.scene)
  const real = (kind: string) => (kind === 'REPRESENTATIVE' ? 'Temsilî; videonun açıklamasında yazar' : kind in REAL_ONLY ? 'Gerçek kaynak gerekir' : ['MAP', 'CHART', 'TIMELINE'].includes(kind) ? 'Çizim ya da veri kartı olabilir' : 'Gerçek görüntü')
  const bind = ctx.locked && !x.projectId ? 'Dosya değiştirilemez.' : c.tooLong ? 'Metin stüdyoya sığmıyor.' : ['REJECTED', 'ARCHIVED'].includes(x.state) ? 'Bu metin kapalı.' : d.research.busy ? 'Dosyada iş sürüyor.' : null
  return (
    <div className="space-y-4">
      <input ref={input} type="file" multiple hidden accept={Object.keys(MEDIA_ACCEPT).join(',')} data-testid="cekim-dosya" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length && target.current) void upload(f, target.current) }} />
      <div className="flex flex-wrap items-end justify-between gap-3">{head}{total ? <Button icon={Download} onClick={() => saveAs(URL.createObjectURL(new Blob([shotListText(x.title, scenes, (p) => PART[p] ?? p, source, notesOf)], { type: 'text/plain;charset=utf-8' })), 'cekim-listesi.txt')}>Listeyi indir</Button> : null}</div>
      <Columns>
        <Column title="Bölümler">
          <ol className="space-y-2">{scenes.map((q, i) => { const n = q.shots.length; const has = q.shots.filter((h) => h.media && pool.has(h.media)).length; return <li key={i}><button type="button" aria-current={i === now ? 'true' : undefined} onClick={() => { setAt(i); setSel(0) }} className="st-row !block"><span className="line-clamp-2 font-semibold text-[rgb(var(--color-text))]">{String(i + 1).padStart(2, '0')} {partName(q.scene)}</span><span className="st-meta block tabular-nums">{clock(q.startMs)}–{clock(q.endMs)} • {n ? `${n} sahne, ${has} hazır` : 'sahne yok'}</span></button></li> })}</ol>
          <p className="st-meta">Toplam {total} sahnenin {ready} tanesi bağlı. Süreler {c.duration?.measured ? 'ses dosyasından' : 'tahmini'}.</p>
          <div className="border-t border-[rgb(var(--border-subtle))] pt-3"><Toggle checked={mode.auto} disabled={!can || busy} onChange={(auto) => void plan({ auto })} label="Otomatik kurgu" /><p className="st-meta">{!mode.auto ? 'Kapalı: görüntüler düz kesmeyle dizilir.' : grave ? `Ağır konu (${c.grave}): müzik, ses efekti, flaş ve sarsıntı kullanılmaz.` : 'Geçiş, efekt ve müzik projeye uygulanır; stüdyoda değişir.'}</p></div>
        </Column>

        <Column title={`${String(now + 1).padStart(2, '0')} • ${partName(s.scene)} / çekim listesi`}>
          <p className="st-text">{s.scene.text}</p>
          {s.scene.note ? <Fact label="Bölüm notu">{s.scene.note}</Fact> : null}
          <ul className="mt-1 space-y-2">{s.shots.map((h, i) => { const g = h.media ? pool.get(h.media) : undefined; return (
            <li key={i}><button type="button" aria-pressed={i === k} onClick={() => setSel(i)} className="st-row !items-start">
              {g ? <Thumb m={g} /> : <span className="flex h-14 w-20 shrink-0 items-center justify-center rounded-lg bg-[rgb(var(--color-surface))] text-[rgb(var(--color-muted))]"><ImageOff className="h-5 w-5" aria-hidden /></span>}
              <span className="min-w-0 flex-1"><span className="block font-semibold text-[rgb(var(--color-text))]"><span className="tabular-nums">{clock(h.startMs)}</span> • {h.own ? 'Sizin eklediğiniz' : SHOT_LABEL[h.kind as ShotKind] ?? h.kind}</span><span className="st-meta line-clamp-2">{h.own ? g?.name : h.add}</span>{h.source ? <span className="st-meta block">Kaynak: {sourceCode(d.sources, h.source)}</span> : null}{progress({ scene: now, shot: i })}</span>
              <span className="flex shrink-0 flex-col items-end gap-1"><Mark tone={g ? 'ok' : 'warn'}>{g ? 'Bağlı' : 'Eksik'}</Mark>{h.kind === 'REPRESENTATIVE' ? <Pill>Temsilî</Pill> : null}</span>
            </button></li>
          ) })}</ul>
          {!s.shots.length ? <p className="st-meta">Bu bölüm için sahne istenmedi.</p> : null}
          {can ? <><Button icon={Plus} onClick={() => start({ scene: now, shot: null })}>Bu bölüme görüntü ekle</Button>{progress({ scene: now, shot: null })}</> : null}
          {mode.auto ? <p className="st-meta flex flex-wrap gap-x-3">Kurgu: {notes.length ? notes.map(([a, v]) => `${a}: ${v}`).join(' • ') : 'düz kesme'}{can ? <button type="button" aria-label={`${now + 1}. bölümün kurgusunu değiştir`} onClick={() => setLook(now)} className="st-link">Değiştir</button> : null}</p> : null}
          <ReasonButton className="mt-2" variant="primary" busy={opening} reason={bind} onClick={() => void ctx.studio(x.id)}>{x.projectId ? 'Sahneleri medya projesine bağla' : 'Sahnelerle medya projesi kur'}</ReasonButton>
          <p className="st-meta">Bütün bölümlerin sahneleri gider. {x.projectId && c.projectCurrent ? 'Hiçbir şey değişmediği için aynı proje açılır, ikinci kopya oluşmaz.' : x.projectId ? 'Metin ya da sahneler değiştiği için güncel proje kurulur; eski proje silinmez.' : 'Aynı sahnelerle yeniden bağlarsanız ikinci kopya oluşmaz.'}</p>
        </Column>

        <Column title="Seçili sahne">{z ? <>
          <Fact label="Süre">{(ms / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} saniye</Fact>
          <Fact label="Kaynak">{src ? `${sourceCode(d.sources, z.source!)} • ${src}` : 'Kaynak bağlı değil'}</Fact>
          <Fact label="Görsel türü">{z.own ? 'Editörün eklediği' : `${SHOT_LABEL[z.kind as ShotKind] ?? z.kind} • ${real(z.kind)}`}</Fact>
          {!z.own ? <Fact label="İstenen">{z.add}</Fact> : null}
          {!m && z.find ? <Fact label="Nereden">{z.find}</Fact> : null}
          <Fact label="Dosya">{m ? `${m.name}${m.durationMs ? `, ${clock(m.durationMs)}` : ''}` : 'Bağlı değil'}</Fact>
          <Fact label="Hak" tone="warn">Kaydı yok; izni siz denetleyin</Fact>
          {short ? <Fact label="Kısa video" tone="warn">Video {clock(m!.durationMs!)}, bu yer {clock(ms)}; tekrar edilir</Fact> : null}
          {m ? <Button onClick={() => setBig(m)}>Önizle</Button> : null}
          {can ? <Button busy={busy} disabled={uploads.some((u) => u.key === keyOf(t))} onClick={() => start(t)}>{m ? 'Değiştir' : 'Görüntü ekle'}</Button> : null}
          {can && m ? <Button variant="danger" busy={busy} onClick={() => void place(t, null)}>Sahneden çıkar</Button> : null}
          {z.source ? <Button variant="ghost" onClick={() => go('kaynaklar', { kaynak: z.source })}>Kaynağı aç</Button> : null}
        </> : <p className="st-meta">Bir sahne seçin.</p>}</Column>
      </Columns>
      {big ? <Modal title={big.name} wide onClose={() => setBig(null)}>{big.kind === 'video' ? <video src={big.url} controls className="max-h-[70vh] w-full rounded-lg bg-black" /> : <>{/* eslint-disable-next-line @next/next/no-img-element -- yönetim önizlemesi */}<img src={big.url} alt={big.name} className="max-h-[70vh] w-full rounded-lg object-contain" /></>}</Modal> : null}
      {look !== null && scenes[look] ? <Modal title={`${look + 1}. bölümün kurgusu`} onClose={() => setLook(null)}><LookForm scene={scenes[look].scene} grave={grave} busy={busy} onSave={async (v) => { if (await plan({ scene: look, look: v })) setLook(null) }} /></Modal> : null}
      {pick ? <Modal title="Görüntü ekle" onClose={() => setPick(null)}>
        <Button variant="primary" onClick={() => { const q = pick; setPick(null); choose(q) }}>Bilgisayardan yükle</Button>
        <h3 className="st-h3">Yüklediğiniz dosyalar</h3>
        <ul className="max-h-80 divide-y divide-[rgb(var(--color-border))] overflow-y-auto">{media.map((g) => (
          <li key={g.id} className="flex items-center gap-3 py-2"><Thumb m={g} /><span className="st-text min-w-0 flex-1 truncate">{g.name}</span><Button size="sm" busy={busy} onClick={async () => { if (await place(pick, g.id)) setPick(null) }}>Seç</Button><Button size="sm" variant="ghost" busy={busy} title="Listeden ve kullanıldığı bölümlerden çıkarır" onClick={() => void run(() => api('POST', `contents/${x.id}/media/remove`, { media: g.id }))}>Kaldır</Button></li>
        ))}</ul>
      </Modal> : null}
    </div>
  )
}
