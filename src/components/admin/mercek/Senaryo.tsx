'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Check, Film, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { errorText } from '@/components/admin/apiMerkezi/client'
import { Btn, FIELD, Modal } from '@/components/admin/apiMerkezi/ui'
import { auth } from '@/lib/firebase/auth'
import { MUSIC_LABEL, SFX_LABEL, TRANSITION_LABEL } from '@/lib/edit/editProject'
import { LOOK_OPTIONS, lookOf } from '@/lib/mercek/editPlan'
import { clock, editNotes, EFFECT_LABEL, MEDIA_ACCEPT, placements, SHOT_LABEL, shotListText, shotProgress, timeScenes, type Media, type Scene, type ShotKind } from '@/lib/mercek/shots'
import { cn } from '@/lib/utils'
import type { Ctx } from './Arastirma'
import { api, saveAs, type ContentDetail } from './client'

const MUTED = 'text-[rgb(var(--color-muted))]'
const PART: Record<string, string> = { HOOK: 'Kanca', EXPLAIN: 'Olay', HISTORY: 'Arka plan', DOCUMENTS: 'Belgeler', CONTRADICTION: 'Çelişki', PUBLIC_INTEREST: 'Kamu yararı', CLOSING: 'Kapanış' }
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
      <Btn kind="primary" type="submit" busy={busy}>Kaydet</Btn>
    </form>
  )
}

/** Part part senaryo: ne söyleniyor, o sırada hangi görüntü gerekiyor, eklenen dosya ve kurgu önerisi. */
export function ShotList({ c, ctx }: { c: ContentDetail; ctx: Ctx }) {
  const { d, run, busy, reload } = ctx
  const x = c.content
  const input = useRef<HTMLInputElement>(null)
  const target = useRef<Target | null>(null)
  const [pick, setPick] = useState<Target | null>(null)
  const [look, setLook] = useState<number | null>(null)
  const { list: uploads, upload } = useUploads(c, reload)
  const scenes = timeScenes(x.meta.scenes ?? [], c.duration?.ms ?? 0)
  if (!scenes.length) return null
  const media = x.meta.media ?? []
  const pool = new Map(media.map((m) => [m.id, m]))
  const { total, ready } = shotProgress(x.meta.scenes ?? [], media)
  const grave = !!c.grave
  const mode = { auto: x.meta.autoEdit !== false, grave }
  const notesOf = (s: Scene) => editNotes(lookOf(s, mode))
  const plan = (body: Record<string, unknown>) => run(() => api('POST', `contents/${x.id}/edit-plan`, { revision: x.revision, ...body }))
  const can = !ctx.locked && x.state !== 'ARCHIVED'
  const part = (p: string) => PART[p] ?? p
  const source = (id: string) => d.sources.find((s) => s.id === id)?.name ?? null
  const choose = (t: Target) => { target.current = t; input.current?.click() }
  const start = (t: Target) => (media.length ? setPick(t) : choose(t))
  const place = (t: Target, id: string | null) => run(() => api('POST', `contents/${x.id}/media/place`, { ...t, revision: x.revision, media: id }))
  const progress = (t: Target) => uploads.filter((u) => u.key === keyOf(t)).map((u, i) => <p key={i} role="status" className={cn('text-xs', MUTED)}>{u.name}: {u.pct < 100 ? `%${u.pct}` : 'denetleniyor'}</p>)
  let first = true
  return (
    <section id="mercek-cekim" aria-label="Senaryo ve çekim listesi" className="scroll-mt-20 space-y-3 border-t border-[rgb(var(--color-border))] pt-4">
      <input ref={input} type="file" multiple hidden accept={Object.keys(MEDIA_ACCEPT).join(',')} data-testid="cekim-dosya" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length && target.current) void upload(f, target.current) }} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h3 className="text-sm font-semibold">Senaryo ve çekim listesi</h3><p className={cn('text-xs', MUTED)}>{scenes.length} bölüm, {total} görüntünün {ready} tanesi eklendi. Süreler {c.duration?.measured ? 'ses dosyasına' : 'tahmini okuma hızına'} göre.</p></div>
        {total ? <Btn onClick={() => saveAs(URL.createObjectURL(new Blob([shotListText(x.title, scenes, part, source, notesOf)], { type: 'text/plain;charset=utf-8' })), 'cekim-listesi.txt')}>Listeyi indir</Btn> : null}
      </div>
      <div className="rounded-xl bg-slate-500/10 p-3 text-sm">
        <label className="flex items-start gap-2"><input type="checkbox" className="mt-0.5 h-4 w-4" checked={mode.auto} disabled={!can || busy} onChange={(e) => void plan({ auto: e.target.checked })} /><span><span className="font-medium">Otomatik kurgu</span><span className={cn('block text-xs', MUTED)}>{!mode.auto ? 'Kapalı: görüntüler düz kesmeyle dizilir, müzik ve efekt eklenmez.' : grave ? `Ağır konu (${c.grave}): müzik, ses efekti, flaş ve sarsıntı kullanılmaz; geçişler yumuşak kalır.` : 'Aşağıdaki geçiş, efekt, ses ve müzikler aktarımda projeye uygulanır. Kurgu’da değiştirebilirsiniz.'}</span></span></label>
      </div>
      <ol className="space-y-3">{scenes.map((s, i) => {
        const notes = notesOf(s.scene)
        const shown = new Map(placements(s, pool).map((p) => [p.shot, p]))
        return (
          <li key={i} className="rounded-xl border border-[rgb(var(--color-border))] p-3 text-sm">
            <p className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="font-semibold">{i + 1}. {s.scene.title || part(s.scene.part)}</span><span className={cn('text-xs tabular-nums', MUTED)}>{clock(s.startMs)}–{clock(s.endMs)}</span></p>
            <p className="mt-1 leading-relaxed">{s.scene.text}</p>
            {s.shots.length ? <><h4 className="mt-3 text-xs font-semibold">Eklemeniz gerekenler</h4><ul className="mt-1 divide-y divide-[rgb(var(--color-border))]">{s.shots.map((z, k) => {
              const src = z.source ? source(z.source) : null
              const m = z.media ? pool.get(z.media) : undefined
              const t = { scene: i, shot: k }
              const ms = shown.get(k)?.ms ?? 0
              const short = m?.kind === 'video' && (m.durationMs ?? 0) + 250 < ms
              const mark = !m && first
              if (mark) first = false
              return (
                <li key={k} id={mark ? 'mercek-eksik' : undefined} className="flex scroll-mt-24 flex-wrap items-start gap-3 py-2">
                  <span className={cn('w-9 shrink-0 tabular-nums', MUTED)}>{clock(z.startMs)}</span>
                  <span className="min-w-0 flex-1 basis-48">
                    {z.own ? <span className="font-medium">Sizin eklediğiniz</span> : <><span className="font-medium">{SHOT_LABEL[z.kind as ShotKind] ?? z.kind}:</span> {z.add}</>}
                    {!m && z.find ? <span className={cn('block text-xs', MUTED)}>Nereden: {z.find}</span> : null}
                    {!m && src ? <span className={cn('block text-xs', MUTED)}>Malzemenizde: {src}</span> : null}
                    {m ? <span className={cn('block break-words text-xs', MUTED)}>{m.name}{m.durationMs ? `, ${clock(m.durationMs)}` : ''}</span> : null}
                    {short ? <span className="block text-xs text-amber-700 dark:text-amber-300">Video {clock(m!.durationMs!)}, bu yer {clock(ms)}. Kısa olduğu için tekrar edilir.</span> : null}
                    {progress(t)}
                  </span>
                  {m ? <Thumb m={m} /> : null}
                  {can ? <span className="flex gap-2">{m ? <><Btn busy={busy} onClick={() => start(t)}>Değiştir</Btn><Btn busy={busy} onClick={() => void place(t, null)}>Çıkar</Btn></> : <Btn disabled={uploads.some((u) => u.key === keyOf(t))} title={z.add} onClick={() => start(t)}>Ekle</Btn>}</span> : null}
                </li>
              )
            })}</ul></> : null}
            {can ? <div className="mt-2"><button type="button" onClick={() => start({ scene: i, shot: null })} className="inline-flex items-center gap-1 text-xs text-blue-700 hover:underline dark:text-blue-300"><Plus className="h-3.5 w-3.5" aria-hidden />Bu bölüme başka görüntü ekle</button>{progress({ scene: i, shot: null })}</div> : null}
            {mode.auto ? <p className={cn('mt-3 flex flex-wrap gap-x-3 text-xs', MUTED)}><span>Kurgu: {notes.length ? notes.map(([k, v]) => `${k}: ${v}`).join(' · ') : 'düz kesme'}</span>{can ? <button type="button" aria-label={`${i + 1}. bölümün kurgusunu değiştir`} onClick={() => setLook(i)} className="text-blue-700 hover:underline dark:text-blue-300">Değiştir</button> : null}</p> : null}
          </li>
        )
      })}</ol>
      {look !== null && scenes[look] ? <Modal title={`${look + 1}. bölümün kurgusu`} onClose={() => setLook(null)}><LookForm scene={scenes[look].scene} grave={grave} busy={busy} onSave={async (v) => { if (await plan({ scene: look, look: v })) setLook(null) }} /></Modal> : null}
      {pick ? <Modal title="Görüntü ekle" onClose={() => setPick(null)}>
        <Btn kind="primary" onClick={() => { const t = pick; setPick(null); choose(t) }}>Bilgisayardan yükle</Btn>
        <h4 className="text-sm font-semibold">Yüklediğiniz dosyalar</h4>
        <ul className="max-h-80 divide-y divide-[rgb(var(--color-border))] overflow-y-auto">{media.map((m) => (
          <li key={m.id} className="flex items-center gap-3 py-2 text-sm"><Thumb m={m} /><span className="min-w-0 flex-1 truncate">{m.name}</span><Btn busy={busy} onClick={async () => { if (await place(pick, m.id)) setPick(null) }}>Seç</Btn><Btn busy={busy} title="Listeden ve kullanıldığı bölümlerden çıkarır" onClick={() => void run(() => api('POST', `contents/${x.id}/media/remove`, { media: m.id }))}>Kaldır</Btn></li>
        ))}</ul>
      </Modal> : null}
    </section>
  )
}

const MAX_STUDIO_MS = 180_000
/** Alttaki iş akışı: nerede kalındı, sıradaki tek adım ne. Görüntü eksikliği aktarımı engellemez, ne olacağı söylenir. */
export function Flow({ c, ctx, dirty }: { c: ContentDetail; ctx: Ctx; dirty: boolean }) {
  const { s, d, run, busy, locked, focus } = ctx
  const x = c.content
  const { total, ready } = shotProgress(x.meta.scenes ?? [], x.meta.media ?? [])
  const voiced = !!x.voice && !x.voice.stale
  const approved = ['APPROVED', 'PUBLISHED'].includes(x.state)
  const long = (c.duration?.ms ?? 0) > MAX_STUDIO_MS
  const current = !!x.projectId && !!c.projectCurrent
  const missing = total - ready
  const steps: Array<[string, boolean, string | null, string]> = [
    ['Senaryo', true, null, 'mercek-cekim'],
    ['Görüntüler', missing === 0, total ? `${ready}/${total}` : null, 'mercek-cekim'],
    ['Ses', voiced, null, 'mercek-ses'],
    ['Onay', approved, null, 'mercek-durum'],
    ['Media Studio', current, null, 'mercek-akis'],
  ]
  const next = dirty ? 'Önce metindeki değişiklikleri kaydedin.'
    : long ? 'Media Studio en çok 3 dakikalık video alıyor. Ses ve altyazıyı indirip kullanabilirsiniz.'
    : !voiced ? (x.voice ? 'Metin değişti; yeniden seslendirin.' : 'Sırada seslendirme var.')
    : !approved ? 'Ses hazır. Kontrolleri işaretleyip onaylayın.'
    : current ? 'Video projesi hazır.'
    : x.projectId ? 'Son aktarımdan sonra değişiklik yaptınız. Yeniden aktarırsanız yeni proje açılır; eski projedeki düzenlemeleriniz orada kalır.'
    : 'Ses, altyazı ve görüntüler birlikte aktarılır.'
  return (
    <section id="mercek-akis" aria-label="Video iş akışı" className="scroll-mt-20 space-y-3 rounded-xl bg-slate-500/10 p-3">
      <ol className="flex flex-wrap gap-x-4 gap-y-2 text-sm">{steps.map(([name, done, note, to], i) => (
        <li key={name}><button type="button" onClick={() => focus(to)} className="inline-flex items-center gap-1.5 hover:underline">
          <span className={cn('inline-flex h-5 w-5 items-center justify-center rounded-full text-xs tabular-nums', done ? 'bg-emerald-600 text-white' : 'border border-[rgb(var(--color-border))]')}>{done ? <Check className="h-3 w-3" aria-label="Tamam" /> : i + 1}</span>
          {name}{note ? <span className={cn('tabular-nums', MUTED)}>{note}</span> : null}
        </button></li>
      ))}</ol>
      <p className="text-sm">{next}</p>
      {missing > 0 && !current ? <p className={cn('text-xs', MUTED)}>{missing} görüntü eksik. Eklemezseniz bölümdeki diğer görüntü uzar; hiç yoksa kapak ya da belge kartı konur.</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        {dirty || long || locked ? null
          : !voiced ? <Btn kind="primary" onClick={() => focus('mercek-ses')}>Seslendirmeye geç</Btn>
          : !approved ? <Btn kind="primary" onClick={() => focus('mercek-durum')}>Onaya geç</Btn>
          : current ? null
          : s.can.approve ? <Btn kind="primary" busy={busy} disabled={d.research.busy} onClick={() => void run(() => api('POST', `contents/${x.id}/media-studio`), 'Video projesi hazır')}>{x.projectId ? 'Yeniden aktar' : 'Media Studio’ya aktar'}</Btn>
          : <span className="text-sm">Aktarım için onay yetkisi gerekir.</span>}
        {missing > 0 && !locked ? <Btn onClick={() => focus('mercek-eksik')}>Eksik görüntüye git</Btn> : null}
        {x.projectId ? <Link className="inline-flex items-center gap-1.5 text-sm text-blue-700 underline dark:text-blue-300" href={`/admin/video?e=${x.projectId}`}><Film className="h-4 w-4" aria-hidden />Video projesini aç</Link> : null}
      </div>
    </section>
  )
}
