'use client'

/** Fotoğraf, video ve yükleme: çekilen ya da seçilen fotoğraf haber taslağına eklenir; video stüdyoda açılır. */
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Camera, FolderOpen, ImagePlus, Loader2, Video } from 'lucide-react'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { imageProblem } from '@/lib/mobileAdminRules'
import { cn } from '@/lib/utils'
import { storageService } from '@/services/storageService'
import { emptyDraft, readDraft, writeDraft } from './editorDraft'
import { M_BAR, M_CARD, M_PRIMARY, M_SECONDARY, MSection, mChip } from './mobileUi'

const TILE = cn(M_CARD, 'flex min-h-24 cursor-pointer flex-col justify-center gap-1 p-3 active:bg-[rgb(var(--color-surface))]')

/** Yüklemesi biten fotoğraf bu sekmede hatırlanır: sayfa yenilense de yeniden yüklenmez. */
const KEPT = 'nh:mobile-pick:v1'
type Picked = { name: string; size: number }
function readKept(): (Picked & { url: string }) | null {
  try {
    const v = JSON.parse(window.sessionStorage.getItem(KEPT) ?? 'null') as (Picked & { url?: unknown }) | null
    return v && typeof v.url === 'string' && v.url.startsWith('https://') ? { url: v.url, name: String(v.name), size: Number(v.size) || 0 } : null
  } catch {
    return null
  }
}
function keep(v: (Picked & { url: string }) | null) {
  try {
    if (v) window.sessionStorage.setItem(KEPT, JSON.stringify(v))
    else window.sessionStorage.removeItem(KEPT)
  } catch {
    // Saklama kapalı: yalnız yenilemede yeniden yüklemek gerekir.
  }
}

export function MobileMediaPick() {
  const router = useRouter()
  const { user } = useCmsAuth()
  const [file, setFile] = useState<File | null>(null)
  const [kept, setKept] = useState<Picked | null>(null)
  const [url, setUrl] = useState('')
  /** Yükleme bitmeden telefondaki dosyanın kendisi gösterilir */
  const [local, setLocal] = useState('')
  const [hint, setHint] = useState<string | null>(null)
  const [pct, setPct] = useState(0)
  const [state, setState] = useState<'bos' | 'yukleniyor' | 'hazir' | 'hata'>('bos')
  const [error, setError] = useState<string | null>(null)
  const [source, setSource] = useState(() => (typeof window === 'undefined' ? '' : readDraft()?.sourceLabel ?? ''))
  const ticket = useRef(0)
  /** Firebase yükleme görevi: duraklayan ya da bağlantısı kesilen yükleme aynı yerden sürer */
  const task = useRef<{ pause: () => boolean; resume: () => boolean; cancel: () => boolean } | null>(null)
  const [paused, setPaused] = useState(false)
  const [offline, setOffline] = useState(false)
  useEffect(() => {
    const read = () => setOffline(!navigator.onLine)
    read()
    window.addEventListener('online', read)
    window.addEventListener('offline', read)
    return () => {
      window.removeEventListener('online', read)
      window.removeEventListener('offline', read)
    }
  }, [])

  useEffect(() => {
    const k = readKept()
    if (!k) return
    setKept(k)
    setUrl(k.url)
    setState('hazir')
  }, [])
  useEffect(() => () => { if (local) URL.revokeObjectURL(local) }, [local])
  useEffect(() => () => { ticket.current += 1; task.current?.cancel() }, [])
  // Yükleme sürerken sayfa kapanır ya da yenilenirse yükleme baştan başlar: tarayıcı önce sorar.
  useEffect(() => {
    if (state !== 'yukleniyor') return
    const ask = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [state])

  /** Yüklemeyi bırakır: dosya seçili kalır, yarım yükleme habere bağlanmaz. */
  const cancel = () => {
    ticket.current += 1
    task.current?.cancel()
    task.current = null
    setPaused(false)
    setError('Yükleme iptal edildi.')
    setState('hata')
  }

  const upload = async (f: File | null) => {
    if (!f) return
    keep(null)
    setKept(null)
    setHint(null)
    const mine = ++ticket.current
    task.current?.cancel()
    task.current = null
    setPaused(false)
    setFile(f)
    setLocal(URL.createObjectURL(f))
    setUrl('')
    const bad = imageProblem(f)
    setError(bad)
    if (bad || !user) return setState('hata')
    setState('yukleniyor')
    setPct(0)
    try {
      const u = await storageService.uploadPostImage(f, user.uid, `mobile-${Date.now()}`, (n) => mine === ticket.current && setPct(n), (t) => { if (mine === ticket.current) task.current = t })
      if (mine !== ticket.current) return
      setUrl(u)
      setState('hazir')
      keep({ url: u, name: f.name, size: f.size })
    } catch {
      if (mine !== ticket.current) return
      setError('Yükleme tamamlanmadı. Bağlantını kontrol et; dosya seçili kaldı.')
      setState('hata')
    }
  }
  const use = () => {
    if (!writeDraft({ ...(readDraft() ?? emptyDraft()), imageUrl: url, sourceLabel: source.trim() })) return setError('Bu tarayıcı taslak kaydına izin vermiyor. Fotoğrafı haber editöründen ekle.')
    keep(null)
    router.push('/admin/news/create')
  }
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null
    e.target.value = ''
    void upload(f)
  }
  const shown: Picked | null = file ?? kept
  const rights = source.trim().length > 0
  /** Kamera izni kapalıysa tarayıcı yalnız «vazgeçildi» bildirir; seçenek gösterilir. */
  const noPhoto = () => setHint('Fotoğraf alınmadı. Kamera izni kapalıysa telefonun ayarlarından açabilir ya da fotoğrafı Galeri’den seçebilirsin.')
  const onCancel = (el: HTMLInputElement | null) => { if (el) el.oncancel = noPhoto }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 p-4 pb-28">
      <div className="grid grid-cols-2 gap-2.5">
        <label className={TILE}><Camera className="h-6 w-6 text-[rgb(var(--text-link))]" aria-hidden /><span className="text-[15px] font-semibold">Kamera</span><span className="text-[13px] text-[rgb(var(--color-muted))]">Fotoğraf çek</span><input ref={onCancel} type="file" accept="image/*" capture="environment" className="sr-only" onChange={pick} /></label>
        <label className={TILE}><ImagePlus className="h-6 w-6 text-[rgb(var(--text-link))]" aria-hidden /><span className="text-[15px] font-semibold">Galeri</span><span className="text-[13px] text-[rgb(var(--color-muted))]">Fotoğraf seç</span><input type="file" accept="image/*" className="sr-only" onChange={pick} /></label>
        <Link href="/admin/video?olustur=cihaz" className={TILE}><Video className="h-6 w-6 text-[rgb(var(--text-link))]" aria-hidden /><span className="text-[15px] font-semibold">Video</span><span className="text-[13px] text-[rgb(var(--color-muted))]">Çek veya yükle</span></Link>
        <Link href="/admin/videos" className={TILE}><FolderOpen className="h-6 w-6 text-[rgb(var(--text-link))]" aria-hidden /><span className="text-[15px] font-semibold">Kütüphane</span><span className="text-[13px] text-[rgb(var(--color-muted))]">Mevcut medya</span></Link>
      </div>
      {hint ? <p role="status" className={cn(M_CARD, 'p-3 text-[14px]')}>{hint}</p> : null}
      <MSection title="Seçilen medya">
        {!shown ? <p className="text-[15px] text-[rgb(var(--color-muted))]">Henüz fotoğraf seçmedin.</p> : (
          <div className={cn(M_CARD, 'space-y-3 p-3')}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {(url || local) ? <img src={local || url} alt="Seçilen fotoğraf" className="aspect-video w-full rounded-lg object-cover" /> : null}
            <p className="break-words text-[15px] font-medium">{shown.name}</p>
            <p role="status" className="text-[13px] text-[rgb(var(--color-muted))]">{(shown.size / 1048576).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MB · {state === 'yukleniyor' ? `${paused ? 'duraklatıldı' : offline ? 'bağlantı bekleniyor' : 'yükleniyor'}, %${Math.round(pct)}` : state === 'hazir' ? 'yükleme tamamlandı' : 'yüklenmedi'}</p>
            {state === 'yukleniyor' ? <div className="h-1.5 overflow-hidden rounded-full bg-[rgb(var(--color-surface))]"><div className="h-full bg-[rgb(var(--text-link))]" style={{ width: `${Math.max(3, pct)}%` }} /></div> : null}
            {state === 'yukleniyor' ? (
              <div className="flex items-center gap-3">
                <p className="min-w-0 flex-1 text-[13px] text-[rgb(var(--color-muted))]">{offline ? 'Bağlantı gelince kaldığı yerden sürer.' : 'Bu ekran açık kaldıkça yükleme sürer.'}</p>
                <button type="button" onClick={() => { if (paused ? task.current?.resume() : task.current?.pause()) setPaused(!paused) }} className={cn(M_SECONDARY, 'min-h-11')}>{paused ? 'Sürdür' : 'Duraklat'}</button>
                <button type="button" onClick={cancel} className={cn(M_SECONDARY, 'min-h-11')}>İptal</button>
              </div>
            ) : null}
            {state === 'hazir' ? <button type="button" onClick={() => { keep(null); setKept(null); setFile(null); setLocal(''); setUrl(''); setState('bos') }} className={cn(M_SECONDARY, 'min-h-11')}>Fotoğrafı kaldır</button> : null}
            {error ? <p role="alert" className="text-[14px] text-red-700 dark:text-red-300">{error}</p> : null}
            {state === 'hata' && file && !imageProblem(file) ? <button type="button" onClick={() => void upload(file)} className={cn(M_SECONDARY, 'w-full')}>Yeniden dene</button> : null}
          </div>
        )}
      </MSection>
      <div role="group" aria-label="Hak bilgisi" className="flex gap-2">{['Kendi çekimim', 'İzin alındı'].map((v) => <button key={v} type="button" aria-pressed={source.startsWith(v)} onClick={() => setSource(v)} className={mChip(source.startsWith(v))}>{v}</button>)}</div>
      <label className="!mt-3 block">
        <span className="text-[13px] font-medium text-[rgb(var(--color-muted))]">Hak bilgisi ve kaynak</span>
        <input value={source} maxLength={120} onChange={(e) => setSource(e.target.value)} placeholder="Kendi çekimim ya da izin veren kişi / kurum" className="mt-1.5 h-12 w-full rounded-[10px] border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 text-[16px] outline-none focus:ring-2 focus:ring-[rgb(var(--color-brand))]/30" />
        <span className="mt-1 block text-[13px] text-[rgb(var(--color-muted))]">Haberin kaynak notuna yazılır.</span>
      </label>
      <div className={M_BAR}>
        {state === 'hazir' && !rights ? <p role="status" className="mb-2 text-[13px] text-amber-800 dark:text-[#EDB64F]">Hak bilgisi olmadan fotoğraf habere eklenmez. Yukarıdan seç ya da yaz.</p> : null}
        <button type="button" disabled={state !== 'hazir' || !rights} onClick={use} className={cn(M_PRIMARY, 'w-full')}>{state === 'yukleniyor' ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Yükleniyor</> : 'Medya ile devam et'}</button>
      </div>
    </div>
  )
}
