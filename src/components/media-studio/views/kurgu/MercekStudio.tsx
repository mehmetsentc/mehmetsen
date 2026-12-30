'use client'

/**
 * MERCEK stüdyosu — Kurgu düzenleyicisinin senaryodan kurulan projelerdeki panelleri.
 *   Rehber (baştan sona ne nereye gelecek) · Senaryo · Ses · görüntü bulma · dışa aktarma öncesi onay.
 * Çizelge, kayıt ve üretim KurguEditor'dedir; buradakiler yalnız MERCEK uçlarını ve yer doldurmayı çağırır.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AlertTriangle, ArrowRight, Check, Film, ImageIcon, Loader2, Mic, Play, RefreshCw, Search, SkipForward, Sparkles, Upload, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { api, useMercek, usePoll, type ContentDetail, type Status } from '@/components/admin/mercek/client'
import { errorText } from '@/components/admin/apiMerkezi/client'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { VOICE_PROFILE_IDS, type ContentState } from '@/lib/mercek/config'
import { allVoices } from '@/lib/mercek/voiceChoice'
import { quotaPeriod, quotaUnit, type ApiVoicesResponse } from '@/lib/reels/apiVoiceRules'
import { REAL_ONLY } from '@/lib/mercek/shots'
import type { EditAsset, EditProject } from '@/lib/edit/editProject'
import { slotGroups, type ClipSlot } from '@/lib/edit/slots'
import { cn } from '@/lib/utils'
import { brokenAssets } from './assetCheck'
import { chapterAt, chaptersOf, type Chapter } from './chapters'
import { Button, Note, Progress, SearchInput, Skeleton, Thumb, Toggle } from '../../ui'
import { fmt, type Draft, type NewsHit, type TL } from './shared'
import { useLibrary } from './Panels'
import { canFill, canMake, isMade, MakeAsk, MakeRun, quoteText, type VisualMaker } from './VisualMaker'

/** Her tür için ne yapılacağını söyleyen cümle ve çizelgedeki kısa ad. */
const KIND: Record<string, { say: string; short: string }> = {
  PHOTO: { say: 'Buraya bu fotoğrafı ekle', short: 'Fotoğraf ekle' },
  VIDEO: { say: 'Buraya bu video gelsin', short: 'Video ekle' },
  DOCUMENT: { say: 'Buraya bu belgeyi ekle', short: 'Belge ekle' },
  SCREENSHOT: { say: 'Buraya ekran görüntüsü ekle', short: 'Ekran görüntüsü ekle' },
  MAP: { say: 'Buraya harita ekle', short: 'Harita ekle' },
  CHART: { say: 'Buraya grafik ekle', short: 'Grafik ekle' },
  TIMELINE: { say: 'Buraya zaman çizgisi ekle', short: 'Zaman çizgisi ekle' },
  REPRESENTATIVE: { say: 'Buraya temsilî görüntü ekle', short: 'Temsilî görüntü ekle' },
}
export const slotSay = (s: ClipSlot) => (KIND[s.kind] ?? KIND.PHOTO!).say
export const slotShort = (s: ClipSlot) => (KIND[s.kind] ?? KIND.PHOTO!).short
const clock = (ms: number) => fmt(ms).replace(/\.\d$/, '')
const secs = (ms: number) => `${Math.max(1, Math.round(ms / 1000))} saniye`

/** Aramaya hazır gelen sözcük: cümle içindeki özel ad (yer, kurum). Yoksa boş; kullanıcı yazar. */
export function searchHint(add: string): string {
  const words = add.replace(/[.,;:()«»“”"]/g, ' ').split(/\s+/).filter(Boolean)
  const names = words.slice(1).map((w) => w.replace(/['’].*$/, '')).filter((w) => w.length > 3 && /^\p{Lu}\p{Ll}/u.test(w))
  return names[0] ?? ''
}

/** Düzenleyicinin MERCEK projelerinde sunduğu işlemler (KurguEditor'de tanımlanır). */
export interface MercekCtl {
  studio: MercekStudio
  maker: VisualMaker
  /** geçişleri, ses efektlerini ve müziği tek adımda kurar; «Geri al» hepsini geri alır */
  finish: (o: { motion: boolean; music: boolean }) => void
  current: string | null
  currentEmpty: boolean
  empty: number
  total: number
  uploads: Record<string, number>
  finding: boolean
  setFinding: (v: boolean) => void
  slot: (ClipSlot & { ms: number }) | null
  go: (key: string) => void
  next: () => void
  skip: (key: string) => void
  place: (key: string, a: EditAsset) => void
  placeFiles: (key: string, f: File[]) => void
  placeLibrary: (key: string, id: string) => Promise<void>
  placeNews: (key: string, hit: NewsHit) => Promise<void>
  swap: (a: string, b: string) => void
  researchHref: string
}

export interface MercekStudio {
  data: ContentDetail | null
  status: Status | null
  error: string | null
  /** senaryo ya da ses bu projeden sonra değişti */
  outdated: boolean
  /** seslendirme sürüyor */
  voicing: boolean
  busy: boolean
  approved: boolean
  reload: () => void
  /** projeyi yeni metne ve sese göre yeniden kurar; yerleştirilen görüntüler taşınır */
  rebuild: () => Promise<void>
  act: (fn: () => Promise<unknown>) => Promise<boolean>
}

export function useMercekStudio(m: EditProject['mercek'] | undefined, projectId: string, flush: () => Promise<boolean>, open: (id: string) => void): MercekStudio | null {
  const q = useMercek<ContentDetail>(m ? `contents/${m.contentId}` : null)
  const st = useMercek<Status>(m ? 'status' : null)
  const [busy, setBusy] = useState(false)
  const data = q.data
  const reload = q.reload
  const job = data?.job
  const voicing = !!m && !!data?.busy && job?.kind === 'VOICE'
  usePoll(voicing, () => void reload())
  const fns = useRef({ flush, open })
  fns.current = { flush, open }

  const rebuild = useCallback(async () => {
    if (!m) return
    setBusy(true)
    try {
      if (!(await fns.current.flush())) throw new Error('Değişiklikler kaydedilemedi; bağlantınızı denetleyin.')
      const r = await api<{ projectId: string }>('POST', `contents/${m.contentId}/media-studio`, {})
      if (r.projectId !== projectId) fns.current.open(r.projectId)
      else await reload()
    } catch (e) {
      toast.error(errorText(e))
    } finally {
      setBusy(false)
    }
  }, [m, projectId, reload])

  // Seslendirme bitince çizelge yeni sese göre kendiliğinden kurulur.
  const seen = useRef(false)
  useEffect(() => {
    if (!data) return
    if (data.busy && job?.kind === 'VOICE') return void (seen.current = true)
    if (!seen.current || data.busy) return
    seen.current = false
    if (job?.error) toast.error(job.error, { duration: 9000 })
    else {
      toast.success('Ses hazır; görüntüler ve altyazı sese göre yerleşiyor')
      void rebuild()
    }
  }, [data, job, rebuild])

  const act = useCallback(async (fn: () => Promise<unknown>) => {
    setBusy(true)
    try {
      await fn()
      await reload()
      return true
    } catch (e) {
      toast.error(errorText(e), { duration: 7000 })
      await reload()
      return false
    } finally {
      setBusy(false)
    }
  }, [reload])

  if (!m) return null
  const c = data?.content
  return {
    data,
    status: st.data,
    error: q.error,
    outdated: !!c && !voicing && (c.projectId !== projectId || data?.projectCurrent === false),
    voicing,
    busy,
    approved: !!c && c.revision === m.revision && ['APPROVED', 'PUBLISHED'].includes(c.state),
    reload: () => void reload(),
    rebuild,
    act,
  }
}

const PAD = 'flex flex-col gap-3 p-3'
const Row = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cn('rounded-lg bg-[rgb(var(--color-surface))] p-3', className)}>{children}</div>

/* ── Rehber ────────────────────────────────────────────────────────────── */
export function GuidePanel({ m, maker, finish, d, assets, tl, empty, current, t, uploads, onChapter, onPick, onFind, onFiles, onSkip, onVoice, onExport }: {
  m: MercekStudio; maker: VisualMaker; finish: MercekCtl['finish']; d: Draft; assets: Map<string, EditAsset>; tl: TL; empty: number; current: string | null; /** oynatma çizgisinin bulunduğu bölümün başı */ t: number; uploads: Record<string, number>
  onChapter: (c: Chapter) => void; onPick: (key: string) => void; onFind: (key: string) => void; onFiles: (key: string, f: File[]) => void; onSkip: (key: string) => void; onVoice: () => void; onExport: () => void
}) {
  const groups = useMemo(() => slotGroups(d.clips), [d.clips])
  const ready = groups.length - empty
  const chapters = useMemo(() => chaptersOf(d.clips, tl), [d.clips, tl])
  const here = chapterAt(chapters, t)
  const placed = useMemo(() => [...new Map(d.clips.flatMap((c) => { const a = assets.get(c.assetId); return a && a.source !== 'slot' ? [[a.id, a] as const] : [] })).values()], [d.clips, assets])
  const hasVoice = d.audio.some((a) => a.kind === 'voice')
  const file = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLOListElement>(null)
  /** Açılışta bölüm listesi görünür kalır; rehber yalnız başka yere geçince o satıra kayar. */
  const was = useRef(current)
  useEffect(() => {
    if (was.current === current) return
    const first = was.current === null
    was.current = current
    if (first) return
    list.current?.querySelector('[aria-current=step]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [current])
  const up = Object.entries(uploads)
  // Gerçek görüntü istediği anlaşılan yerler yeniden sorulmaz.
  const makeable = groups.filter((g) => { const a = assets.get(d.clips[g.from]!.assetId); return (!a || a.source === 'slot') && canFill(g.slot, maker.plans) }).map((g) => g.slot)
  const hasMusic = d.audio.some((a) => a.kind === 'music')
  const [auto, setAuto] = useState({ visuals: true, motion: true, music: !hasMusic })
  const want = makeable.length > 0 && !m.voicing && !maker.run
  useEffect(() => { if (want) maker.want(makeable.map((x) => x.key)) }) // aynı sayı için yeniden sorulmaz
  const price = want ? quoteText(maker, makeable) : null
  const visuals = auto.visuals && makeable.length > 0
  const canStart = visuals ? !!price : auto.motion || auto.music
  return (
    <div className={PAD}>
      {m.outdated ? <Outdated m={m} /> : null}
      <Row className="flex flex-col gap-2.5">
        {m.voicing ? (
          <p className="flex items-center gap-2 text-[14px] font-semibold"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Seslendiriliyor. Bitince görüntüler sese göre yerleşir.</p>
        ) : !hasVoice ? (
          <>
            <p className="text-[14px] font-semibold">1. Önce metni seslendirin</p>
            <p className="st-meta">Görüntülerin süresi sese göre ayarlanır. Şu anki süreler tahminidir.</p>
            <Button size="sm" variant="primary" icon={Mic} onClick={onVoice}>Ses seç ve oluştur</Button>
          </>
        ) : empty ? (
          <>
            <p className="text-[14px] font-semibold">2. Görüntüleri tamamlayın</p>
            <p className="st-meta">Aşağıdaki «Hepsini hazırla» boş yerleri doldurur. İsterseniz bir sahneye basıp kendi görüntünüzü koyun.</p>
          </>
        ) : (
          <>
            <p className="text-[14px] font-semibold">3. İzleyin ve videoyu üretin</p>
            <p className="st-meta">Bütün görüntüler yerinde. Baştan sona izleyin, sonra kontrole geçin.</p>
            <Button size="sm" variant="primary" icon={ArrowRight} onClick={onExport}>Kontrol et ve videoyu üret</Button>
          </>
        )}
        <div>
          <p className="mb-1.5 flex justify-between text-[13px]"><span>Görüntüler</span><span className="tabular-nums">{ready} / {groups.length} yerleşti</span></p>
          <Progress value={groups.length ? (ready / groups.length) * 100 : 0} label="Yerleşen görüntüler" />
          {placed.length ? <FileCheck list={placed} /> : null}
        </div>
        {maker.run ? <MakeRun v={maker} /> : maker.ask && maker.ask.keys.length > 1 ? <MakeAsk v={maker} /> : !m.voicing ? (
          <div className="flex flex-col gap-2 border-t border-[rgb(var(--border-subtle))] pt-2.5">
            <p className="text-[14px] font-semibold">Tek tuşla hazırla</p>
            {makeable.length ? <Toggle checked={auto.visuals} onChange={(visuals) => setAuto((x) => ({ ...x, visuals }))} label={`Görselleri bul ve ekle (${makeable.length} yer)`} /> : null}
            <Toggle checked={auto.motion} onChange={(motion) => setAuto((x) => ({ ...x, motion }))} label="Geçişler ve anlatıma göre ses efektleri" />
            <Toggle checked={auto.music} onChange={(music) => setAuto((x) => ({ ...x, music }))} label={hasMusic ? 'Müziği yeniden bestele' : 'Habere göre müzik'} />
            <Button size="sm" variant={hasVoice ? 'primary' : 'secondary'} icon={Sparkles} disabled={!canStart} onClick={async () => { if (await maker.go(visuals ? makeable.map((x) => x.key) : []) && (auto.motion || auto.music)) finish(auto) }}>Hepsini hazırla</Button>
            <p className="st-meta">{visuals ? `Kişilerin gerçek fotoğrafları aranır, diğer yerlere gerçekçi görsel hazırlanır. ${price ?? 'Tutar hesaplanıyor.'}` : 'Ücretsiz.'} Hepsini sonra elle değiştirebilirsiniz.</p>
          </div>
        ) : null}
      </Row>
      {up.map(([n, pct]) => <div key={n}><p className="st-meta mb-1 flex justify-between gap-2"><span className="truncate">{n}</span><span className="tabular-nums">%{pct}</span></p><Progress value={pct} label={`${n} yükleniyor`} /></div>)}
      <input ref={file} type="file" accept="video/*,image/*" hidden onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ''; if (current && f.length) onFiles(current, f) }} />
      {chapters.length > 1 ? (
        <ol aria-label="Bölümler" className="flex flex-col gap-1.5">
          {chapters.map((c) => <li key={c.no}><button type="button" aria-current={here?.no === c.no ? 'true' : undefined} onClick={() => onChapter(c)} className="st-row !block !py-2"><span className={cn('block truncate text-[14px] text-[rgb(var(--color-text))]', here?.no === c.no ? 'font-bold' : 'font-semibold')}>{String(c.no).padStart(2, '0')} {c.title}</span><span className="st-meta block tabular-nums">{clock(c.start)} – {clock(c.end)} • {c.keys.length} sahne</span></button></li>)}
        </ol>
      ) : null}
      <h3 className="st-h3">Çekim rehberi</h3>
      <ol ref={list} className="flex flex-col gap-1">
        {groups.map((g, i) => {
          const a = assets.get(d.clips[g.from]!.assetId)
          const missing = !a || a.source === 'slot'
          const on = current === g.slot.key
          const why = missing ? (REAL_ONLY[g.slot.kind] ?? maker.plans[g.slot.key]?.reason) : ''
          const made = !missing && isMade(a.url)
          const part = groups[i - 1]?.slot.part !== g.slot.part
          return (
            <li key={g.slot.key}>
              {part ? <p className="px-1 pb-1.5 pt-3 text-[13px] font-semibold text-[rgb(var(--text-secondary))]">{g.slot.part}</p> : null}
              <div aria-current={on ? 'step' : undefined} className={cn('rounded-lg', on ? 'bg-[rgb(var(--st-info-soft))] ring-1 ring-inset ring-[rgb(var(--st-info))]' : 'hover:bg-[rgb(var(--color-surface))]')}>
                <button type="button" onClick={() => onPick(g.slot.key)} className="flex w-full items-start gap-3 p-2.5 text-left">
                  <span className="w-10 shrink-0 pt-0.5 text-[13px] tabular-nums text-[rgb(var(--color-muted))]">{clock(tl.starts[g.from] ?? 0)}</span>
                  <span className="min-w-0 flex-1">
                    <span className={cn('block text-[13px]', missing ? 'text-[rgb(var(--st-warn))]' : 'text-[rgb(var(--st-ok))]')}>{missing ? slotSay(g.slot) : 'Eklendi'}</span>
                    <span className={cn('block text-[14px] leading-5 text-[rgb(var(--color-text))]', on ? 'font-semibold' : 'line-clamp-2')}>{g.slot.add}</span>
                    {on && missing && (g.slot.find || g.slot.source) ? <span className="mt-1 block text-[13px] leading-[18px] text-[rgb(var(--color-muted))]">{g.slot.find}{g.slot.source ? ` Kaynak: ${g.slot.source}` : ''}</span> : null}
                    {on && why ? <span className="mt-1 block text-[13px] leading-[18px] text-[rgb(var(--st-warn))]">{why}</span> : null}
                  </span>
                  {missing ? null : <Thumb src={a.posterUrl ?? (a.kind === 'image' ? a.url : null)} icon={a.kind === 'video' ? Film : ImageIcon} className="h-9 w-14 shrink-0 rounded" />}
                </button>
                {on ? (
                  <div className="flex flex-wrap gap-2 px-2.5 pb-2.5 pl-[3.9rem]">
                    <Button size="sm" variant={missing ? 'primary' : 'secondary'} icon={Search} onClick={() => onFind(g.slot.key)}>{missing ? 'Bul' : 'Değiştir'}</Button>
                    {(missing || made) && canMake(g.slot) ? <Button size="sm" icon={Sparkles} disabled={!!maker.run} onClick={() => maker.open([g.slot.key], made || maker.plans[g.slot.key]?.spec === null)}>{made ? 'Yeniden oluştur' : 'Oluştur'}</Button> : null}
                    <Button size="sm" icon={Upload} onClick={() => file.current?.click()}>Dosyamdan ekle</Button>
                    {missing ? <Button size="sm" variant="ghost" icon={SkipForward} title="Önceki görüntü burada da sürer" onClick={() => onSkip(g.slot.key)}>Atla</Button> : null}
                    {maker.ask?.keys.length === 1 && maker.ask.keys[0] === g.slot.key ? <MakeAsk v={maker} /> : null}
                  </div>
                ) : null}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
/** «Yerleşti» dosyanın açıldığını göstermez; bu düğme her dosyayı bu tarayıcıda açıp denetler. */
function FileCheck({ list }: { list: EditAsset[] }) {
  const [n, setN] = useState<number | null>(null)
  const [bad, setBad] = useState<EditAsset[] | null>(null)
  const ids = list.map((a) => a.id).join()
  const off = useRef(false)
  useEffect(() => { setBad(null) }, [ids])
  useEffect(() => { off.current = false; return () => void (off.current = true) }, [])
  const run = async () => {
    setBad(null)
    setN(0)
    const r = await brokenAssets(list, setN, () => off.current)
    if (off.current) return
    setN(null)
    setBad(r)
  }
  return (
    <div className="mt-2 flex flex-col gap-2">
      <Button size="sm" busy={n !== null} onClick={() => void run()}>{n !== null ? `${n} / ${list.length} dosya denetlendi` : 'Dosyaları denetle'}</Button>
      {bad ? bad.length ? <Note tone="err">{bad.length} dosya açılmadı: {bad.slice(0, 4).map((a) => a.name).join(', ')}{bad.length > 4 ? ' ve diğerleri' : ''}.</Note> : <p role="status" className="flex items-center gap-1.5 text-[13px] text-[rgb(var(--st-ok))]"><Check className="h-4 w-4" aria-hidden="true" />{list.length} dosyanın hepsi açıldı.</p> : <p className="st-meta">Yerleşmiş olması dosyanın açıldığını ya da videonun üretildiğini göstermez.</p>}
    </div>
  )
}
function Outdated({ m }: { m: MercekStudio }) {
  return (
    <Note tone="warn">
      Senaryo ya da ses bu videodan sonra değişti. Yenileyince yerleştirdiğiniz görüntüler korunur; bu düzen ayrı bir proje olarak kalır.
      <span className="mt-2 block"><Button size="sm" icon={RefreshCw} busy={m.busy} onClick={() => void m.rebuild()}>Videoyu yenile</Button></span>
    </Note>
  )
}

/** Oynatıcıda boş yer: neyin geleceği, ne kadar süreceği; dosya buraya da bırakılır. */
export function SlotCard({ slot, ms, small, onFind, onFiles }: { slot: ClipSlot; ms: number; small: boolean; onFind: () => void; onFiles: (f: File[]) => void }) {
  const [over, setOver] = useState(false)
  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onDragOver={(e) => e.dataTransfer.types.includes('Files') && (e.preventDefault(), setOver(true))}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = Array.from(e.dataTransfer.files); if (f.length) onFiles(f) }}
      className={cn('absolute inset-0 flex flex-col items-center justify-center gap-1.5 border border-dashed bg-[rgb(var(--bg-subtle))] px-[8%] pb-[12%] text-center', over ? 'border-white' : 'border-[rgb(var(--st-warn))]')}
    >
      <p className="text-[13px] text-[rgb(var(--st-warn))] [@media(max-height:560px)]:hidden">{slotSay(slot)}</p>
      <p className={cn('line-clamp-3 font-semibold [@media(max-height:560px)]:hidden text-[rgb(var(--color-text))]', small ? 'text-[14px] leading-5' : 'text-[19px] leading-6')}>{slot.add}</p>
      {small ? null : <p className="st-meta">{secs(ms)}. Dosyayı buraya bırakın.</p>}
      <Button size="sm" variant="primary" icon={Search} className="mt-2 [@media(max-height:560px)]:mt-0" onClick={onFind}>Bul</Button>
    </div>
  )
}

/* ── Senaryo ───────────────────────────────────────────────────────────── */
export function ScriptPanel({ m, researchHref }: { m: MercekStudio; researchHref: string }) {
  const c = m.data?.content
  const base = useMemo(() => (c?.meta.scenes?.length ? c.meta.scenes.map((s) => ({ title: s.title ?? '', text: s.text })) : c ? c.body.split(/\n{2,}/).map((text) => ({ title: '', text })) : []), [c])
  const [edit, setEdit] = useState<{ rev: number; title: string; parts: string[] } | null>(null)
  if (!c) return <div className={PAD}>{m.error ? <Note tone="err">{m.error}</Note> : <Skeleton className="h-40" />}</div>
  const f = edit?.rev === c.revision ? edit : { rev: c.revision, title: c.title, parts: base.map((b) => b.text) }
  const dirty = f.title !== c.title || f.parts.some((t, i) => t !== base[i]?.text)
  const locked = !!c.newsId || ['PUBLISHED', 'ARCHIVED'].includes(c.state)
  const save = async () => {
    const body = f.parts.map((t) => t.replace(/\n{2,}/g, '\n').trim()).filter(Boolean).join('\n\n')
    if (!body) return void toast.error('Anlatım metni boş olamaz.')
    if (await m.act(() => api('PATCH', `contents/${c.id}`, { revision: c.revision, title: f.title.trim() || c.title, spot: c.spot, body }))) await m.rebuild()
  }
  return (
    <div className={PAD}>
      <label className="block"><span className="st-label">Başlık</span><input className="st-input" readOnly={locked} maxLength={240} value={f.title} onChange={(e) => setEdit({ ...f, title: e.target.value })} /></label>
      {f.parts.map((t, i) => (
        <label key={i} className="block">
          <span className="st-label">{i + 1}. {base[i]?.title || 'Bölüm'}</span>
          <textarea rows={Math.min(12, Math.max(3, Math.ceil(t.length / 46)))} readOnly={locked} value={t} onChange={(e) => setEdit({ ...f, parts: f.parts.map((x, k) => (k === i ? e.target.value : x)) })} className="st-input h-auto py-2 text-[14px] leading-6" />
        </label>
      ))}
      <a href={researchHref} className="st-link">Senaryoyu MERCEK’te yeniden yazdır</a>
      {dirty ? (
        <div className="sticky bottom-0 -mx-3 -mb-3 flex flex-col gap-2 border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-3">
          <p className="st-meta">Kaydedince videonun süreleri yeniden hesaplanır. Ses eski metne ait kalacağı için yeniden seslendirmeniz gerekir.</p>
          <div className="flex gap-2"><Button size="sm" variant="primary" busy={m.busy} onClick={() => void save()}>Kaydet ve uygula</Button><Button size="sm" variant="ghost" onClick={() => setEdit(null)}>Vazgeç</Button></div>
        </div>
      ) : null}
    </div>
  )
}

/* ── Ses ───────────────────────────────────────────────────────────────── */
const VOICES_STEP = 40
const GENDER = { FEMALE: 'kadın', MALE: 'erkek', UNKNOWN: '' } as const
type Estimate = { chars: number; seconds: number; freeLeft: number | null; overFree: boolean; cost: string; voice: { name: string; voice: string; rate: number } }
const num = (n: number) => n.toLocaleString('tr-TR')
export function VoicePanel({ m, music }: { m: MercekStudio; music: ReactNode }) {
  const c = m.data?.content
  const [tab, setTab] = useState<'ses' | 'muzik'>('ses')
  const [picked, setPicked] = useState<string | null>(null)
  const [all, setAll] = useState<ApiVoicesResponse | null>(null)
  const [allError, setAllError] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [from, setFrom] = useState('')
  const [shown, setShown] = useState(VOICES_STEP)
  useEffect(() => {
    let off = false
    void reelsCall<ApiVoicesResponse>('GET', '/api/admin/social/reels/api-voices').then((r) => { if (off) return; if (r.ok) setAll(r.data); else setAllError(r.error) })
    return () => { off = true }
  }, [])
  const list = useMemo(() => allVoices(all), [all])
  const [est, setEst] = useState<Estimate | null>(null)
  const [loading, setLoading] = useState<string | null>(null)
  const player = useRef<HTMLAudioElement | null>(null)
  useEffect(() => () => player.current?.pause(), [])
  if (!c || !m.status) return <div className={PAD}>{m.error ? <Note tone="err">{m.error}</Note> : <Skeleton className="h-40" />}</div>
  const profile = picked ?? c.voice?.choice ?? c.meta.voiceProfile ?? VOICE_PROFILE_IDS[0]
  const estimate = (p: string) => api<Estimate>('GET', `contents/${c.id}/voice-estimate?profile=${encodeURIComponent(p)}`)
  const work = async (key: string, fn: () => Promise<void>) => {
    setLoading(key)
    try {
      await fn()
    } catch (e) {
      toast.error(errorText(e))
    }
    setLoading(null)
  }
  const sample = (p: string) => work(p, async () => {
    // Örnek, bu videonun kendi girişidir: kullanıcı ne duyuyorsa videoda o okunur.
    const { audio } = await api<{ audio: string }>('POST', `contents/${c.id}/voice-sample`, { profile: p })
    player.current?.pause()
    const bytes = Uint8Array.from(atob(audio), (x) => x.charCodeAt(0))
    player.current = new Audio(URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' })))
    await player.current.play()
  })
  const start = () => est && void m.act(() => api('POST', `contents/${c.id}/voice`, { profile, chars: est.chars })).then((ok) => ok && setEst(null))
  const has = c.voice && !c.voice.stale
  const needle = q.trim().toLocaleLowerCase('tr')
  const found = list.filter((v) => (!from || v.providerId === from) && (!needle || `${v.label} ${v.detail}`.toLocaleLowerCase('tr').includes(needle)))
  const provider = all?.providers.find((x) => x.id === from)
  const chosen = list.find((v) => v.id === profile)
  const voiceRow = (id: string, name: string, detail: string | null, blocked: string | null) => {
    const on = id === profile
    return (
      <li key={id} className={cn('flex items-center rounded-lg', on ? 'bg-[rgb(var(--st-info-soft))] ring-1 ring-inset ring-[rgb(var(--st-info))]' : 'hover:bg-[rgb(var(--color-surface))]')}>
        <button type="button" role="radio" aria-checked={on} onClick={() => { setPicked(id); setEst(null) }} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 px-3 py-1.5 text-left text-[14px] font-medium">
          <Mic className="h-4 w-4 shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" />
          <span className="min-w-0"><span className="block truncate">{name}</span>{detail ? <span className="block truncate text-[12px] font-normal text-[rgb(var(--color-muted))]">{detail}</span> : null}{blocked ? <span className="block text-[12px] font-normal text-[rgb(var(--st-warn))]">Videoda okuyamaz: {blocked}</span> : null}</span>
        </button>
        <button type="button" onClick={() => void sample(id)} disabled={!!loading} aria-label={`${name} sesinden örnek dinle`} title="Örnek dinle" className="st-icon-btn mr-1.5">{loading === id ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Play aria-hidden="true" />}</button>
      </li>
    )
  }
  return (
    <div className={PAD}>
      <div className="flex gap-1 rounded-lg bg-[rgb(var(--color-surface))] p-1" role="tablist" aria-label="Ses türü">
        {([['ses', 'Anlatım sesi'], ['muzik', 'Müzik ve efekt']] as const).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('h-8 flex-1 rounded-md text-[13px] font-semibold', tab === k ? 'bg-[rgb(var(--border-default))] text-[rgb(var(--color-text))]' : 'text-[rgb(var(--color-muted))]')}>{l}</button>)}
      </div>
      {tab === 'muzik' ? (
        <>
          {m.data?.grave ? <Note tone="warn">Ağır konu ({m.data.grave}) olduğu için müzik ve ses efekti kendiliğinden eklenmedi.</Note> : null}
          <div className="-mx-3">{music}</div>
        </>
      ) : (
        <>
          {has ? <p className="flex items-center gap-2 text-[14px]"><Check className="h-4 w-4 text-[rgb(var(--st-ok))]" aria-hidden="true" />Ses hazır, {clock(c.voice!.seconds * 1000)}. Oynatıcıda dinleyebilirsiniz.</p> : c.voice ? <Note tone="warn">Ses eski metne ait. Yeniden seslendirin.</Note> : <p className="st-meta">Anlatım metnini okuyacak sesi seçin.</p>}
          {!m.voicing && m.data?.job?.kind === 'VOICE' && m.data.job.error ? <Note tone="err">{m.data.job.error}</Note> : null}
          {c.voice?.note ? <Note tone="warn">{c.voice.note}</Note> : null}
          <div role="radiogroup" aria-label="Anlatım sesi" className="flex flex-col gap-3">
            <ul className="flex flex-col gap-1">{VOICE_PROFILE_IDS.map((v) => voiceRow(v, m.status!.names.voices[v]!, null, null))}</ul>
            <h3 className="pt-2 text-[14px] font-semibold">Bütün sesler</h3>
            <SearchInput value={q} onChange={(v: string) => { setQ(v); setShown(VOICES_STEP) }} placeholder="Ses adı ara" />
            <select value={from} onChange={(e) => { setFrom(e.target.value); setShown(VOICES_STEP) }} aria-label="Sağlayıcı" className="st-input text-[14px]">
              <option value="">Bütün sağlayıcılar</option>
              {[...new Map(list.map((v) => [v.providerId, v.provider]))].map(([id, n]) => <option key={id} value={id}>{n} ({list.filter((v) => v.providerId === id).length})</option>)}
            </select>
            {provider ? <ul className="st-meta flex flex-col gap-0.5">{provider.quotas.length ? provider.quotas.map((x, i) => <li key={i}>{x.remaining === null ? 'Kalan bilinmiyor' : `${num(Math.floor(x.remaining))} ${quotaUnit(x.metric)} kaldı`} ({quotaPeriod(x.period)} sınır {num(x.limit)})</li>) : <li>Kota tanımlı değil.</li>}</ul> : null}
            {allError ? <Note tone="err">Diğer sağlayıcıların sesleri açılamadı: {allError}</Note> : !all ? <Skeleton className="h-24" /> : null}
            <ul className="flex flex-col gap-1">{found.slice(0, shown).map((v) => voiceRow(v.id, v.label, [v.provider, GENDER[v.gender], v.detail].filter(Boolean).join(', '), v.blocked))}</ul>
            {found.length > shown ? <Button size="sm" variant="ghost" onClick={() => setShown(shown + VOICES_STEP)}>{num(found.length - shown)} ses daha göster</Button> : !found.length && all ? <p className="st-meta">Bu aramaya uyan ses yok.</p> : null}
          </div>
          <div className="sticky bottom-0 -mx-3 -mb-3 flex flex-col gap-2 border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-3">
            {chosen ? <p className="text-[13px] text-[rgb(var(--color-muted))]">Seçilen ses: {chosen.label}, {chosen.provider}</p> : null}
          {!m.status.flags.MERCEK_TTS_ENABLED ? <Note tone="warn">Seslendirme bu sunucuda kapalı.</Note> : m.voicing ? (
            <p role="status" className="flex items-center gap-2 text-[14px] font-semibold"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Seslendiriliyor. Bitince video sese göre yenilenir.</p>
          ) : est ? (
            <Row className="flex flex-col gap-2 text-[14px]">
              <p>{est.voice.name}: {num(est.chars)} karakter, yaklaşık {clock(est.seconds * 1000)}.</p>
              <p className={cn('text-[13px]', est.overFree ? 'text-[rgb(var(--st-err))]' : 'text-[rgb(var(--color-muted))]')}>{est.cost.replace(/\.$/, '')}.{est.freeLeft !== null ? ` Bu ay kalan ücretsiz hak: ${num(est.freeLeft)} karakter.` : ''}</p>
              <div className="flex gap-2"><Button size="sm" variant="primary" icon={Mic} busy={m.busy} disabled={est.overFree} onClick={start}>Seslendir</Button><Button size="sm" variant="ghost" onClick={() => setEst(null)}>Vazgeç</Button></div>
            </Row>
          ) : (
            <Button variant={has ? 'secondary' : 'primary'} icon={Mic} busy={loading === 'tahmin'} disabled={m.data!.busy} onClick={() => void work('tahmin', async () => setEst(await estimate(profile)))}>{c.voice ? 'Bu sesle yeniden oluştur' : 'Bu sesle oluştur'}</Button>
          )}
          </div>
        </>
      )}
    </div>
  )
}

type HitProps = { id: string; src?: string | null; video: boolean; title: string; meta: string; busy: boolean; off: boolean; onClick: () => void }
const Hit = ({ src, video, title, meta, busy, off, onClick }: HitProps) => (
  <li>
    <button type="button" disabled={off} onClick={onClick} className="w-full text-left disabled:opacity-60" aria-label={`${title}: buraya koy`}>
      <Thumb src={src} icon={video ? Film : ImageIcon} className="aspect-video w-full rounded-lg">{busy ? <span className="absolute inset-0 flex items-center justify-center bg-black/60"><Loader2 className="h-5 w-5 animate-spin text-white" /></span> : null}</Thumb>
      <span className="mt-1 line-clamp-2 text-[13px] leading-[17px] text-[rgb(var(--color-text))]">{title}</span>
      <span className="st-meta">{meta}</span>
    </button>
  </li>
)
const Sect = ({ title, children }: { title: string; children: ReactNode }) => <section><h3 className="mb-2 text-[13px] font-semibold text-[rgb(var(--text-secondary))]">{title}</h3><ul className="grid grid-cols-2 gap-2.5">{children}</ul></section>

/* ── Görüntü bulma ─────────────────────────────────────────────────────── */
export function FindPanel({ slot, ms, visual, used, onAsset, onLibrary, onNews, onFiles, onClose }: {
  slot: ClipSlot; ms: number; visual: EditAsset[]; used: Set<string>
  onAsset: (a: EditAsset) => void; onLibrary: (id: string) => Promise<void>; onNews: (hit: NewsHit) => Promise<void>; onFiles: (f: File[]) => void; onClose: (() => void) | null
}) {
  const [q, setQ] = useState(() => searchHint(slot.add))
  const [news, setNews] = useState<NewsHit[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const lib = useLibrary()
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => {
    let off = false
    const timer = setTimeout(() => void reelsCall<{ items: NewsHit[] }>('GET', `/api/admin/social/reels/news?q=${encodeURIComponent(q.trim())}`).then((r) => !off && setNews(r.ok ? r.data.items : [])), 350)
    return () => { off = true; clearTimeout(timer) }
  }, [q])
  const has = (s: string) => s.toLocaleLowerCase('tr-TR').includes(q.trim().toLocaleLowerCase('tr-TR'))
  const mine = visual.filter((a) => !used.has(a.id) || (q.trim() && has(a.name)))
  const videos = (lib.items ?? []).filter((i) => has(i.title ?? ''))
  const run = async (id: string, fn: () => Promise<void>) => { setBusy(id); await fn(); setBusy(null) }
  const hit = (o: Omit<HitProps, 'busy' | 'off'>) => <Hit key={o.id} {...o} busy={busy === o.id} off={!!busy} />
  return (
    <div className={PAD}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1"><p className="text-[13px] text-[rgb(var(--st-warn))]">{slotSay(slot)}</p><p className="text-[14px] font-semibold leading-5">{slot.add}</p><p className="st-meta mt-1">{secs(ms)}. Seçtiğiniz görüntünün süresi buna uydurulur.</p></div>
        {onClose ? <button type="button" className="st-icon-btn" aria-label="Aramayı kapat" onClick={onClose}><X aria-hidden="true" /></button> : null}
      </div>
      <input ref={file} type="file" accept="video/*,image/*" hidden onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ''; if (f.length) onFiles(f) }} />
      <Button icon={Upload} onClick={() => file.current?.click()}>Bilgisayarımdan ekle</Button>
      <SearchInput value={q} onChange={setQ} placeholder="Görüntülerde ara" />
      {mine.length ? <Sect title="Bu projede">{mine.slice(0, 8).map((a) => hit({ id: a.id, src: a.posterUrl ?? (a.kind === 'image' ? a.url : null), video: a.kind === 'video', title: a.name, meta: a.kind === 'video' ? (a.durationMs ? clock(a.durationMs) : 'Video') : 'Görsel', onClick: () => onAsset(a) }))}</Sect> : null}
      {videos.length ? <Sect title="Video kütüphanesi">{videos.slice(0, 8).map((i) => hit({ id: i.id, src: i.posterPublicUrl ?? i.thumbnailUrl, video: true, title: i.title || 'Adsız video', meta: i.durationMs ? clock(i.durationMs) : 'Video', onClick: () => void run(i.id, () => onLibrary(i.id)) }))}</Sect> : null}
      {news === null ? <Skeleton className="h-32" /> : news.length ? <Sect title="NaHaber haberleri">{news.slice(0, 12).map((n) => hit({ id: n.newsId, src: n.imageUrl, video: false, title: n.title, meta: n.hasVideo ? 'Video ve görsel' : 'Görsel', onClick: () => void run(n.newsId, () => onNews(n)) }))}</Sect> : null}
      {news && !news.length && !mine.length && !videos.length ? <p className="st-meta py-4 text-center">“{q}” için görüntü bulunamadı. Başka bir sözcük deneyin ya da bilgisayarınızdan ekleyin.</p> : null}
    </div>
  )
}

/* ── Dışa aktarma öncesi ───────────────────────────────────────────────── */
export function ExportChecks({ m, empty, silent, onNext, onFillAll }: { m: MercekStudio; empty: number; silent: boolean; onNext: () => void; onFillAll: () => void }) {
  const x = m.data
  if (!x || !m.status) return m.error ? <Note tone="err">{m.error}</Note> : <Skeleton className="h-32" />
  const c = x.content
  const can = m.status.can.approve
  const open = x.checks.filter((k) => k.block && !k.ok)
  const save = (body: object) => void m.act(() => api('POST', `contents/${c.id}/checks`, { revision: c.revision, ...body }))
  const approve = () => void m.act(async () => {
    let state: ContentState = c.state
    for (const to of ['FACT_CHECK', 'EDITORIAL_REVIEW'] as const) if (state !== 'EDITORIAL_REVIEW') { if (state !== to) await api('POST', `contents/${c.id}/move`, { to }); state = to }
    await api('POST', `contents/${c.id}/approve`, { revision: c.revision })
  })
  return (
    <div className="flex flex-col gap-4">
      {m.outdated ? <Outdated m={m} /> : null}
      {empty ? (
        <Note tone="warn">
          {empty} görüntü yeri boş.
          <span className="mt-2 flex flex-wrap gap-2"><Button size="sm" onClick={onNext}>Sıradaki eksiğe git</Button><Button size="sm" variant="ghost" onClick={onFillAll}>Boşlarda önceki görüntü sürsün</Button></span>
        </Note>
      ) : null}
      {silent ? <Note tone="warn">Anlatım seslendirilmedi. Bu haliyle video konuşmasız olur; «Ses» sekmesinden oluşturabilirsiniz.</Note> : null}
      {m.approved ? <p className="flex items-center gap-2 text-[14px] font-semibold text-[rgb(var(--st-ok))]"><Check className="h-4 w-4" aria-hidden="true" />Metin onaylandı</p> : (
        <>
          <ul className="flex flex-col gap-2 text-[14px]">
            {x.checks.filter((k) => !(k.id in x.humanChecks)).map((k) => <li key={k.id} className="flex items-start gap-2">{k.ok ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-[rgb(var(--st-ok))]" aria-label="Tamam" /> : k.block ? <X className="mt-0.5 h-4 w-4 shrink-0 text-[rgb(var(--st-err))]" aria-label="Eksik" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[rgb(var(--st-warn))]" aria-label="Uyarı" />}<span>{k.text}</span></li>)}
          </ul>
          <fieldset disabled={!can || m.busy} className="flex flex-col gap-2.5 border-t border-[rgb(var(--border-subtle))] pt-4">
            <legend className="sr-only">Sizin kontrolünüz</legend>
            {Object.entries(x.humanChecks).map(([k, t]) => <label key={k} className="flex cursor-pointer items-start gap-3 text-[14px]"><input type="checkbox" className="st-check mt-0.5" checked={c.manual.human?.[k as 'legal'] === true} onChange={(e) => save({ human: { [k]: e.target.checked } })} /><span>{t}</span></label>)}
            <label className="block"><span className="st-label">Cevap hakkı</span><select className="st-input" value={c.manual.reply ?? 'UNSET'} onChange={(e) => save({ reply: e.target.value })}>{Object.entries(x.replyStates).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
          </fieldset>
          {can ? <Button variant="primary" busy={m.busy} disabled={open.length > 0 || m.outdated} onClick={approve}>{open.length ? `Onay için ${open.length} kontrol eksik` : 'Metni onayla'}</Button> : <p className="st-meta">Onay için editör yetkisi gerekir.</p>}
        </>
      )}
    </div>
  )
}
