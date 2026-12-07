'use client'

/**
 * AI STÜDYO — kendi GPU sunucumuz (RunPod).
 * Üstte GPU durumu (kapalı / açılıyor / hazır), bakiye ve saatlik ücret; ardından üretim formları ve iş listesi.
 * İş gönderilince GPU kapalıysa otomatik açılır; iş bitip 10 dk boşta kalınca kendiliğinden kapanır.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Cpu, Image as ImageIcon, Loader2, Mic, Power, RefreshCw, Upload, UserRound, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { auth } from '@/lib/firebase/auth'
import {
  AI_JOB_LABEL,
  AI_LIMITS,
  AI_STATUS_LABEL,
  DEFAULT_AVATAR_PROMPT,
  IMAGE_SIZES,
  estimateSeconds,
  formatDuration,
  type AiJob,
  type AiJobType,
  type GpuState,
  type ImageSize,
} from '@/lib/aiStudio/model'

type JobRow = AiJob & { urls: string[] }
type StateResp = {
  configured: boolean
  gpu: GpuState | null
  stopped: string | null
  jobs: JobRow[]
  balance: { balance: number; spendPerHr: number } | null
  presenterUrl: string | null
  voices?: Array<{ id: string; name: string; gender: 'kadin' | 'erkek' }>
}

const field = 'w-full rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-3 py-2 text-sm text-[rgb(var(--color-text))]'
const card = 'rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4'
const btn = 'inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold disabled:opacity-50'
const muted = 'text-[rgb(var(--color-muted))]'

const GPU_LABEL: Record<GpuState['status'], string> = {
  kapali: 'Kapalı',
  aciliyor: 'Açılıyor (model yükleniyor)',
  hazir: 'Hazır',
  kapaniyor: 'Kapanıyor',
}

function since(ts: number | null): string {
  if (!ts) return '—'
  return formatDuration((Date.now() - ts) / 1000)
}

export function AiStudio() {
  const [st, setSt] = useState<StateResp | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [tab, setTab] = useState<AiJobType>('avatar')
  const [text, setText] = useState('')
  const [prompt, setPrompt] = useState('')
  const [size, setSize] = useState<ImageSize>('dikey')
  const [count, setCount] = useState(2)
  const [portrait, setPortrait] = useState<{ path: string; preview: string } | null>(null)
  const [voiceId, setVoiceId] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    const r = await reelsCall<StateResp>('GET', '/api/admin/ai-studio')
    if (!r.ok) return toast.error(r.error)
    setSt(r.data)
    if (r.data.stopped) toast(`GPU kapatıldı: ${r.data.stopped}`)
  }, [])

  // Uzun işler için seyrek yoklama: iş varken 15 sn, yokken 60 sn
  const active = st?.jobs.some((j) => j.status === 'sirada' || j.status === 'calisiyor') || (st?.gpu && st.gpu.status !== 'kapali')
  useEffect(() => {
    void load()
  }, [load])
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, active ? 15_000 : 60_000)
    return () => clearInterval(t)
  }, [active, load])

  const post = async (body: Record<string, unknown>, label: string) => {
    setBusy(label)
    const r = await reelsCall<Record<string, unknown>>('POST', '/api/admin/ai-studio', body)
    setBusy(null)
    if (!r.ok) {
      toast.error(r.error)
      return null
    }
    void load()
    return r.data
  }

  const submit = async () => {
    const body: Record<string, unknown> = { action: 'job', type: tab, text }
    if (tab !== 'image' && voiceId) body.voiceId = voiceId
    if (tab === 'image') Object.assign(body, { size, count })
    if (tab === 'avatar') Object.assign(body, { imagePath: portrait?.path ?? null, prompt: prompt || undefined })
    const d = await post(body, 'job')
    if (!d) return
    if (d.gpuError) toast.error(`İş sıraya alındı ama GPU açılamadı: ${String(d.gpuError)}`)
    else toast.success(`Sıraya alındı · tahmini ${formatDuration(Number(d.estimateSec) || 60)} (GPU kapalıysa +açılış)`)
    setText('')
  }

  const upload = async (f: File) => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type)) return toast.error('Yalnız PNG, JPEG ya da WEBP')
    if (f.size > 4 * 1024 * 1024) return toast.error('Görsel 4 MB’dan küçük olmalı')
    setBusy('upload')
    try {
      const token = (await auth.currentUser?.getIdToken()) ?? ''
      const res = await fetch('/api/admin/ai-studio/upload', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': f.type, Authorization: `Bearer ${token}` },
        body: f,
      })
      const j = (await res.json().catch(() => null)) as { path?: string; error?: string } | null
      if (!res.ok || !j?.path) return toast.error(j?.error ?? 'Portre yüklenemedi')
      setPortrait({ path: j.path, preview: URL.createObjectURL(f) })
      toast.success('Portre yüklendi')
    } catch {
      toast.error('Ağ hatası — portre yüklenemedi')
    } finally {
      setBusy(null)
    }
  }

  const gpu = st?.gpu
  const est = text.trim() ? estimateSeconds(tab, { text, count, size }) : null
  const maxLen = tab === 'tts' ? AI_LIMITS.ttsText : tab === 'avatar' ? AI_LIMITS.avatarText : AI_LIMITS.imagePrompt

  if (!st) return <div className={cn(card, 'flex items-center gap-2')}><Loader2 className="h-4 w-4 animate-spin" /> Yükleniyor…</div>

  return (
    <div className="space-y-4">
      {/* GPU durumu */}
      <section className={cn(card, 'flex flex-wrap items-center justify-between gap-4')} aria-label="GPU durumu">
        <div className="flex items-center gap-3">
          <span className={cn('flex h-10 w-10 items-center justify-center rounded-lg', gpu?.status === 'hazir' ? 'bg-green-600/15 text-green-600' : gpu?.status === 'aciliyor' ? 'bg-amber-500/15 text-amber-600' : 'bg-[rgb(var(--color-bg))]')}>
            <Cpu className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <div className="text-sm font-semibold">
              GPU: {st.configured ? GPU_LABEL[gpu?.status ?? 'kapali'] : 'Bağlı değil'}
              {gpu?.gpuType ? <span className={cn('ml-2 font-normal', muted)}>{gpu.gpuType}{gpu.costPerHr ? ` · $${gpu.costPerHr.toFixed(2)}/sa` : ''}</span> : null}
            </div>
            <div className={cn('text-xs', muted)}>
              {!st.configured
                ? 'RunPod API anahtarı (RUNPOD_API_KEY) Vercel ortamına eklenmeli.'
                : gpu?.podId
                  ? `Açık: ${since(gpu.startedAt)} · son iş: ${since(gpu.lastActivityAt)} önce · iş yokken 10 dk sonra kendiliğinden kapanır${gpu.keepWarmUntil && gpu.keepWarmUntil > Date.now() ? ` · sıcak tutuluyor (${formatDuration((gpu.keepWarmUntil - Date.now()) / 1000)})` : ''}`
                  : `İş gönderince otomatik açılır (ilk açılış ~5–10 dk).${gpu?.lastError ? ` Son durum: ${gpu.lastError}` : ''}`}
              {st.balance ? ` · Bakiye $${st.balance.balance.toFixed(2)} · harcama $${st.balance.spendPerHr.toFixed(2)}/sa` : ''}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={cn(btn, 'border border-[rgb(var(--color-border))]')} onClick={() => void load()} aria-label="Yenile">
            <RefreshCw className="h-4 w-4" />
          </button>
          {gpu?.podId ? (
            <>
              <button type="button" disabled={!!busy} className={cn(btn, 'border border-[rgb(var(--color-border))]')} onClick={() => void post({ action: 'keep-warm' }, 'warm')}>
                30 dk sıcak tut
              </button>
              <button type="button" disabled={!!busy} className={cn(btn, 'bg-red-600 text-white')} onClick={() => void post({ action: 'gpu-stop' }, 'stop')}>
                {busy === 'stop' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Power className="h-4 w-4" />} GPU’yu kapat
              </button>
            </>
          ) : (
            <button type="button" disabled={!!busy || !st.configured} className={cn(btn, 'border border-[rgb(var(--color-border))]')} onClick={() => void post({ action: 'gpu-start' }, 'start')}>
              {busy === 'start' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Power className="h-4 w-4" />} GPU’yu şimdi aç (30 dk)
            </button>
          )}
        </div>
      </section>

      {/* Üretim */}
      <section className={card} aria-label="Yeni üretim">
        <div className="mb-3 flex flex-wrap gap-2" role="tablist">
          {(['avatar', 'tts', 'image'] as AiJobType[]).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cn(btn, 'border', tab === t ? 'border-red-600 bg-red-600 text-white' : 'border-[rgb(var(--color-border))]')}
            >
              {t === 'avatar' ? <UserRound className="h-4 w-4" /> : t === 'tts' ? <Mic className="h-4 w-4" /> : <ImageIcon className="h-4 w-4" />}
              {AI_JOB_LABEL[t]}
            </button>
          ))}
        </div>

        <div className="grid gap-4 md:grid-cols-[1fr_220px]">
          <div className="space-y-3">
            <label className="block text-sm font-medium">
              {tab === 'image' ? 'Görsel tarifi' : tab === 'avatar' ? 'Avatarın okuyacağı metin' : 'Seslendirilecek metin'}
              <textarea
                rows={tab === 'image' ? 3 : 5}
                maxLength={maxLen}
                value={text}
                onChange={(e) => setText(e.target.value)}
                className={cn(field, 'mt-1')}
                placeholder={tab === 'image' ? 'Ör: Gaziantep’te sağanak sonrası su basan cadde, akşam ışığı, gerçekçi haber fotoğrafı' : 'Ör: İyi akşamlar, NaHaber ana haber bültenine hoş geldiniz…'}
              />
              <span className={cn('text-xs', muted)}>
                {text.length}/{maxLen}
                {est ? ` · tahmini üretim ${formatDuration(est)}` : ''}
                {tab === 'avatar' ? ' · avatar videosu uzundur: kısa metinle başlayın (1–3 cümle)' : ''}
              </span>
            </label>

            {tab === 'image' ? (
              <div className="flex flex-wrap gap-3">
                <label className="text-sm">
                  Boyut
                  <select value={size} onChange={(e) => setSize(e.target.value as ImageSize)} className={cn(field, 'mt-1')}>
                    {(Object.keys(IMAGE_SIZES) as ImageSize[]).map((k) => (
                      <option key={k} value={k}>{IMAGE_SIZES[k].label}</option>
                    ))}
                  </select>
                </label>
                <label className="text-sm">
                  Adet
                  <select value={count} onChange={(e) => setCount(Number(e.target.value))} className={cn(field, 'mt-1')}>
                    {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
              </div>
            ) : null}

            {tab !== 'image' ? (
              <label className="block text-sm">
                Ses
                <select value={voiceId} onChange={(e) => setVoiceId(e.target.value)} className={cn(field, 'mt-1')}>
                  <option value="">Hazır Türkçe ses (Trendyol-TTS)</option>
                  {(st.voices ?? []).map((v) => (
                    <option key={v.id} value={v.id}>
                      Klon: {v.name} ({v.gender === 'kadin' ? 'kadın' : 'erkek'})
                    </option>
                  ))}
                </select>
                <span className="mt-1 block text-xs text-[rgb(var(--color-muted))]">
                  Klon sesler Seslendirme Stüdyosu → Ses klonlama’da test edilip onaylanınca burada görünür.
                </span>
              </label>
            ) : null}

            {tab === 'avatar' ? (
              <label className="block text-sm">
                Sahne tarifi (isteğe bağlı, İngilizce daha iyi)
                <input value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={AI_LIMITS.avatarPrompt} className={cn(field, 'mt-1')} placeholder={DEFAULT_AVATAR_PROMPT} />
              </label>
            ) : null}

            <button type="button" disabled={!!busy || !st.configured || text.trim().length < 2} onClick={() => void submit()} className={cn(btn, 'bg-red-600 text-white')}>
              {busy === 'job' ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {tab === 'avatar' ? 'Avatar videosu üret' : tab === 'tts' ? 'Seslendir' : 'Görsel üret'}
            </button>
          </div>

          {tab === 'avatar' ? (
            <div className="space-y-2">
              <div className="text-sm font-medium">Portre</div>
              <div className="aspect-[9/16] w-full overflow-hidden rounded-lg bg-[rgb(var(--color-bg))]">
                {portrait?.preview || st.presenterUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={portrait?.preview || st.presenterUrl || ''} alt="Avatar portresi" className="h-full w-full object-cover" />
                ) : (
                  <div className={cn('flex h-full items-center justify-center text-xs', muted)}>Varsayılan sunucu</div>
                )}
              </div>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
              <div className="flex gap-2">
                <button type="button" disabled={!!busy} onClick={() => fileRef.current?.click()} className={cn(btn, 'flex-1 border border-[rgb(var(--color-border))] px-2 text-xs')}>
                  {busy === 'upload' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Portre yükle
                </button>
                {portrait ? (
                  <button type="button" aria-label="Varsayılan sunucuya dön" onClick={() => setPortrait(null)} className={cn(btn, 'border border-[rgb(var(--color-border))] px-2')}>
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
              <p className={cn('text-xs', muted)}>Yalnız AI ile üretilmiş ya da izni alınmış kişilerin portresi. Dikey, yüzü net, ağzı kapalı fotoğraf en iyi sonucu verir.</p>
            </div>
          ) : null}
        </div>
      </section>

      {/* İşler */}
      <section className={card} aria-label="İşler">
        <h2 className="mb-3 text-sm font-semibold">Son işler</h2>
        {st.jobs.length === 0 ? <p className={cn('text-sm', muted)}>Henüz iş yok.</p> : null}
        <ul className="space-y-3">
          {st.jobs.map((j) => (
            <li key={j.id} className="rounded-lg border border-[rgb(var(--color-border))] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold">
                    {AI_JOB_LABEL[j.type]} ·{' '}
                    <span className={cn(j.status === 'hazir' ? 'text-green-600' : j.status === 'hata' ? 'text-red-600' : j.status === 'calisiyor' ? 'text-amber-600' : muted)}>
                      {AI_STATUS_LABEL[j.status]}
                      {j.status === 'calisiyor' ? ` %${Math.round(j.progress * 100)}` : ''}
                    </span>
                  </div>
                  <div className={cn('truncate text-xs', muted)}>
                    {new Date(j.createdAt).toLocaleString('tr-TR')} · {j.input.text.slice(0, 120)}
                    {j.gpuSeconds ? ` · GPU ${formatDuration(j.gpuSeconds)}` : ''}
                  </div>
                  {j.message ? <div className={cn('text-xs', muted)}>{j.message}</div> : null}
                  {j.error ? <div className="text-xs text-red-600">{j.error}</div> : null}
                </div>
                {j.status === 'sirada' ? (
                  <button type="button" className={cn(btn, 'border border-[rgb(var(--color-border))] text-xs')} onClick={() => void post({ action: 'cancel', id: j.id }, 'cancel')}>
                    İptal
                  </button>
                ) : null}
              </div>
              {j.status === 'calisiyor' ? (
                <div className="mt-2 h-1.5 overflow-hidden rounded bg-[rgb(var(--color-bg))]">
                  <div className="h-full bg-amber-500 transition-all" style={{ width: `${Math.round(j.progress * 100)}%` }} />
                </div>
              ) : null}
              {j.status === 'hazir' ? (
                <div className="mt-3 flex flex-wrap gap-3">
                  {j.outputs.map((o, i) =>
                    !j.urls[i] ? null : o.kind === 'video' ? (
                      <div key={o.path} className="w-[220px]">
                        <video src={j.urls[i]} controls playsInline className="w-full rounded-lg bg-black" />
                        <a href={j.urls[i]} download className="text-xs underline">Videoyu indir</a>
                      </div>
                    ) : o.kind === 'image' ? (
                      <a key={o.path} href={j.urls[i]} target="_blank" rel="noreferrer" className="block w-[160px]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={j.urls[i]} alt={`Üretilen görsel ${i + 1}`} className="w-full rounded-lg" />
                      </a>
                    ) : j.type === 'tts' ? (
                      <div key={o.path} className="w-full max-w-md">
                        <audio src={j.urls[i]} controls className="w-full" />
                        <a href={j.urls[i]} download className="text-xs underline">Sesi indir</a>
                      </div>
                    ) : null,
                  )}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
