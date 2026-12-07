'use client'

/**
 * AI STÜDYO — kendi GPU sunucumuz (RunPod).
 * Üstte GPU durumu (kapalı / açılıyor / hazır), bakiye ve saatlik ücret; ardından üretim formları ve iş listesi.
 * İş gönderilince GPU kapalıysa otomatik açılır; iş bitip 10 dk boşta kalınca kendiliğinden kapanır.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Clapperboard, Cpu, Film, Image as ImageIcon, Languages, Loader2, Mic, Power, RefreshCw, Upload, UserRound, Wand2, X } from 'lucide-react'
import Link from 'next/link'
import { ReelsVideoPicker, type PickedVideo } from '@/components/admin/social/ReelsVideoPicker'
import { cn } from '@/lib/utils'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { auth } from '@/lib/firebase/auth'
import {
  AI_JOB_LABEL,
  AI_LIMITS,
  AI_STATUS_LABEL,
  AVATAR_SCENE_PROMPT,
  avatarPreset,
  DEFAULT_AVATAR_PROMPT,
  IMAGE_SIZES,
  TRANSLATE_LANGS,
  VIDEO_SIZES,
  estimateSeconds,
  formatDuration,
  type AiJob,
  type AiJobType,
  type GpuState,
  type FilmScene,
  type ImageSize,
  type TranslateLang,
  type VideoSize,
} from '@/lib/aiStudio/model'

const TAB_ICON: Record<AiJobType, typeof Cpu> = { avatar: UserRound, tts: Mic, image: ImageIcon, video: Clapperboard, film: Film, ceviri: Languages }
const TAB_ORDER: AiJobType[] = ['video', 'film', 'ceviri', 'avatar', 'tts', 'image']

/** Sekmeye göre metin kutusu örneği */
const TEXT_PLACEHOLDER: Partial<Record<AiJobType, string>> = {
  video: 'Ör: Aerial drone shot over the Bosphorus at sunrise, a ferry crossing the water, seagulls, slow forward camera move',
  film: 'Ör: Genç bir balıkçı sabah erkenden teknesini denize açar. Boğaz’da ağlarını toplarken martılar etrafında uçar…',
  avatar: 'Ör: İyi akşamlar, NaHaber ana haber bültenine hoş geldiniz…',
  tts: 'Ör: İyi akşamlar, NaHaber ana haber bültenine hoş geldiniz…',
  image: 'Ör: Gaziantep’te sağanak sonrası su basan cadde, akşam ışığı, gerçekçi haber fotoğrafı',
}

type JobRow = AiJob & { urls: string[] }
type StateResp = {
  configured: boolean
  gpu: GpuState | null
  stopped: string | null
  jobs: JobRow[]
  balance: { balance: number; spendPerHr: number } | null
  presenterUrl: string | null
  avatars?: Array<{ id: string; name: string; look: string; gender: 'kadin' | 'erkek'; url: string }>
  characters?: Array<{ id: string; name: string; role: string; path: string; url: string }>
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
  // AVATAR GALERİSİ: hazır avatar (portre yüklenmemişse)
  const [presetId, setPresetId] = useState<string>('selin')
  const [voiceId, setVoiceId] = useState('')
  // video / film / çeviri
  const [vSize, setVSize] = useState<VideoSize>('dikey')
  const [vQuality, setVQuality] = useState<'hizli' | 'iyi'>('hizli')
  const [scenes, setScenes] = useState<FilmScene[] | null>(null)
  const [character, setCharacter] = useState('')
  const [srcVideo, setSrcVideo] = useState<PickedVideo | null>(null)
  const [lang, setLang] = useState<TranslateLang>('en')
  const [ownVoice, setOwnVoice] = useState(false)
  const [consent, setConsent] = useState(false)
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
    if (tab !== 'image' && tab !== 'video' && voiceId && !(tab === 'ceviri' && ownVoice)) body.voiceId = voiceId
    if (tab === 'image') Object.assign(body, { size, count })
    if (tab === 'avatar') Object.assign(body, { imagePath: portrait?.path ?? null, presetId: portrait ? null : presetId, prompt: prompt || undefined })
    if (tab === 'video') Object.assign(body, { imagePath: portrait?.path ?? null, videoSize: vSize, videoQuality: vQuality })
    if (tab === 'film') Object.assign(body, { imagePath: portrait?.path ?? null, videoSize: vSize, character: character || undefined, scenes: scenes ?? undefined })
    if (tab === 'ceviri') Object.assign(body, { videoItemId: srcVideo?.id, lang, ownVoice, consent })
    const d = await post(body, 'job')
    if (!d) return
    if (d.gpuError) toast.error(`İş sıraya alındı ama GPU açılamadı: ${String(d.gpuError)}`)
    else toast.success(`Sıraya alındı · tahmini ${formatDuration(Number(d.estimateSec) || 60)} (GPU kapalıysa +açılış) · Görev Merkezi’nden izleyebilirsiniz`)
    setText('')
    setScenes(null)
  }

  const planScenes = async () => {
    const d = await post({ action: 'film-plan', text, character: character || undefined }, 'plan')
    if (!d) return
    setScenes((d.scenes as FilmScene[]) ?? null)
    if (typeof d.character === 'string' && d.character) setCharacter(d.character)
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
      if (!res.ok || !j?.path) return toast.error(j?.error ?? 'Resim yüklenemedi')
      setPortrait({ path: j.path, preview: URL.createObjectURL(f) })
      toast.success('Resim yüklendi')
    } catch {
      toast.error('Ağ hatası — resim yüklenemedi')
    } finally {
      setBusy(null)
    }
  }

  const gpu = st?.gpu
  const est = text.trim() || tab === 'ceviri' ? estimateSeconds(tab, { text, count, size, videoQuality: vQuality, scenes: scenes ?? undefined }) : null
  const maxLen = tab === 'tts' ? AI_LIMITS.ttsText : tab === 'avatar' ? AI_LIMITS.avatarText : tab === 'video' ? AI_LIMITS.videoPrompt : tab === 'film' ? AI_LIMITS.filmStory : AI_LIMITS.imagePrompt
  const canSubmit = tab === 'ceviri' ? !!srcVideo && (!ownVoice || consent) : text.trim().length >= (tab === 'film' ? 10 : 2)
  const usesImage = tab === 'avatar' || tab === 'video' || tab === 'film'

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
          {TAB_ORDER.map((t) => { const Icon = TAB_ICON[t]; return (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cn(btn, 'border', tab === t ? 'border-red-600 bg-red-600 text-white' : 'border-[rgb(var(--color-border))]')}
            >
              <Icon className="h-4 w-4" />
              {AI_JOB_LABEL[t]}
            </button>
          )})}
          <Link href="/admin/gorev-merkezi" className={cn(btn, 'ml-auto text-xs underline')}>Görev Merkezi →</Link>
        </div>

        <div className="grid gap-4 md:grid-cols-[1fr_220px]">
          <div className="space-y-3">
            {tab === 'ceviri' ? (
              <div className="space-y-3">
                <div className="text-sm font-medium">Çevrilecek video (Video Kütüphanesi, yayın hakkı onaylı)</div>
                <ReelsVideoPicker value={srcVideo} onChange={setSrcVideo} />
                <label className="block text-sm">
                  Hedef dil
                  <select value={lang} onChange={(e) => setLang(e.target.value as TranslateLang)} className={cn(field, 'mt-1')}>
                    {(Object.keys(TRANSLATE_LANGS) as TranslateLang[]).map((k) => <option key={k} value={k}>{TRANSLATE_LANGS[k]}</option>)}
                  </select>
                </label>
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" checked={ownVoice} onChange={(e) => setOwnVoice(e.target.checked)} className="mt-1" />
                  <span>Konuşmacının kendi sesiyle (videodaki ses örnek alınır)</span>
                </label>
                {ownVoice ? (
                  <label className="flex items-start gap-2 rounded-lg bg-amber-500/10 p-2 text-xs">
                    <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5" />
                    <span>Videodaki konuşmacının sesinin klonlanması için iznim var (ya da ses bize ait). İzinsiz ses klonlanmaz.</span>
                  </label>
                ) : null}
                <p className={cn('text-xs', muted)}>Akış: konuşma yazıya dökülür → çevrilir → hedef dilde seslendirilir → videonun sesi altta kısılarak yeni ses ve altyazı eklenir. Dudak senkronu sonraki aşamada.{est ? ` Tahmini ${formatDuration(est)}+ (video uzunluğuna göre).` : ''}</p>
              </div>
            ) : (
            <label className="block text-sm font-medium">
              {tab === 'image' ? 'Görsel tarifi' : tab === 'avatar' ? 'Avatarın okuyacağı metin' : tab === 'video' ? 'Video tarifi (İngilizce daha iyi)' : tab === 'film' ? 'Filmin hikâyesi' : 'Seslendirilecek metin'}
              <textarea
                rows={tab === 'image' || tab === 'video' ? 3 : tab === 'film' ? 7 : 5}
                maxLength={maxLen}
                value={text}
                onChange={(e) => setText(e.target.value)}
                className={cn(field, 'mt-1')}
                placeholder={TEXT_PLACEHOLDER[tab] ?? TEXT_PLACEHOLDER.avatar}
              />
              <span className={cn('text-xs', muted)}>
                {text.length}/{maxLen}
                {est ? ` · tahmini üretim ${formatDuration(est)}` : ''}
                {tab === 'avatar' ? ' · avatar videosu uzundur: kısa metinle başlayın (1–3 cümle)' : ''}
                {tab === 'video' ? ' · 5 saniyelik klip; başlangıç resmi verirseniz video o kareden başlar' : ''}
              </span>
            </label>
            )}

            {tab === 'video' || tab === 'film' ? (
              <div className="flex flex-wrap gap-3">
                <label className="text-sm">
                  Oran
                  <select value={vSize} onChange={(e) => setVSize(e.target.value as VideoSize)} className={cn(field, 'mt-1')}>
                    {(Object.keys(VIDEO_SIZES) as VideoSize[]).map((k) => <option key={k} value={k}>{VIDEO_SIZES[k].label}</option>)}
                  </select>
                </label>
                {tab === 'video' ? (
                  <label className="text-sm">
                    Kalite
                    <select value={vQuality} onChange={(e) => setVQuality(e.target.value as 'hizli' | 'iyi')} className={cn(field, 'mt-1')}>
                      <option value="hizli">Hızlı (25 adım)</option>
                      <option value="iyi">İyi (40 adım)</option>
                    </select>
                  </label>
                ) : null}
              </div>
            ) : null}

            {tab === 'film' ? (
              <div className="space-y-2 rounded-lg border border-[rgb(var(--color-border))] p-3">
                <label className="block text-sm">
                  Ana karakter tarifi (isteğe bağlı; boşsa AI yazar — her sahnede aynı kalır)
                  <input value={character} onChange={(e) => setCharacter(e.target.value)} maxLength={300} className={cn(field, 'mt-1')} placeholder="Ör: 30s woman teacher, short black hair, red scarf, beige coat" />
                </label>
                <button type="button" disabled={!!busy || text.trim().length < 10} onClick={() => void planScenes()} className={cn(btn, 'border border-[rgb(var(--color-border))]')}>
                  {busy === 'plan' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />} AI sahne planı çıkar
                </button>
                {scenes ? (
                  <ol className="max-h-72 space-y-2 overflow-y-auto">
                    {scenes.map((sc, i) => (
                      <li key={i} className="rounded-lg bg-[rgb(var(--color-bg))] p-2 text-xs">
                        <div className="mb-1 flex items-center justify-between font-semibold">
                          Sahne {i + 1}
                          <button type="button" aria-label={`Sahne ${i + 1} sil`} onClick={() => setScenes(scenes.filter((_, k) => k !== i))}><X className="h-3.5 w-3.5" /></button>
                        </div>
                        <input value={sc.prompt} onChange={(e) => setScenes(scenes.map((x, k) => (k === i ? { ...x, prompt: e.target.value } : x)))} className={cn(field, 'mb-1 text-xs')} aria-label="Görüntü tarifi" />
                        <input value={sc.narration} onChange={(e) => setScenes(scenes.map((x, k) => (k === i ? { ...x, narration: e.target.value } : x)))} className={cn(field, 'text-xs')} aria-label="Seslendirme" />
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className={cn('text-xs', muted)}>Plan çıkarmadan da gönderebilirsiniz; AI planı iş başlarken yapar. Her sahne ~5 sn; sahneler bir öncekinin son karesinden başlar (karakter devamlılığı).</p>
                )}
              </div>
            ) : null}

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

            {tab !== 'image' && tab !== 'video' && !(tab === 'ceviri' && ownVoice) ? (
              <label className="block text-sm">
                Ses
                <select value={voiceId} onChange={(e) => setVoiceId(e.target.value)} className={cn(field, 'mt-1')}>
                  <option value="">{tab === 'ceviri' ? 'Hazır ses' : 'Hazır Türkçe ses (Trendyol-TTS)'}</option>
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
                <input value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={AI_LIMITS.avatarPrompt} className={cn(field, 'mt-1')} placeholder={!portrait && avatarPreset(presetId) ? AVATAR_SCENE_PROMPT[avatarPreset(presetId)!.scene] : DEFAULT_AVATAR_PROMPT} />
              </label>
            ) : null}

            {usesImage && (tab === 'avatar' ? (st.avatars?.length ?? 0) + (st.characters?.length ?? 0) > 0 : (st.characters?.length ?? 0) > 0) ? (
              <div className="text-sm">
                <div className="mb-1 font-medium">{tab === 'avatar' ? 'Avatar seçin' : 'Karakterlerimizden seçin (isteğe bağlı)'}</div>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8" role="listbox" aria-label="Avatar galerisi">
                  {tab === 'avatar'
                    ? (st.avatars ?? []).map((a) => {
                        const on = !portrait && presetId === a.id
                        return (
                          <button
                            key={a.id}
                            type="button"
                            role="option"
                            aria-selected={on}
                            title={`${a.name} — ${a.look}`}
                            onClick={() => {
                              setPortrait(null)
                              setPresetId(a.id)
                            }}
                            className={cn('group overflow-hidden rounded-lg border-2 text-left transition', on ? 'border-red-600' : 'border-transparent hover:border-[rgb(var(--color-border))]')}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={a.url} alt={a.name} loading="lazy" className="aspect-[9/16] w-full object-cover" />
                            <div className="truncate px-1 py-0.5 text-[11px] font-semibold">{a.name}</div>
                            <div className={cn('truncate px-1 pb-1 text-[10px]', muted)}>{a.look}</div>
                          </button>
                        )
                      })
                    : null}
                  {(st.characters ?? []).map((c) => {
                    const on = portrait?.path === c.path
                    return (
                      <button
                        key={c.id}
                        type="button"
                        role="option"
                        aria-selected={on}
                        title={`${c.name} (Karakter Stüdyosu)`}
                        onClick={() => setPortrait(on ? null : { path: c.path, preview: c.url })}
                        className={cn('overflow-hidden rounded-lg border-2 text-left transition', on ? 'border-red-600' : 'border-transparent hover:border-[rgb(var(--color-border))]')}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={c.url} alt={c.name} loading="lazy" className="aspect-[9/16] w-full object-cover" />
                        <div className="truncate px-1 py-0.5 text-[11px] font-semibold">{c.name}</div>
                        <div className={cn('truncate px-1 pb-1 text-[10px]', muted)}>Karakter</div>
                      </button>
                    )
                  })}
                </div>
                <p className={cn('mt-1 text-xs', muted)}>
                  Hazır avatarlar tamamen AI ile üretilmiş özgün sunuculardır. Yeni karakter için{' '}
                  <Link href="/admin/karakter-studyosu" className="underline">
                    Karakter Stüdyosu
                  </Link>
                  ; onaylanan karakterler burada görünür.
                </p>
              </div>
            ) : null}

            <button type="button" disabled={!!busy || !st.configured || !canSubmit} onClick={() => void submit()} className={cn(btn, 'bg-red-600 text-white')}>
              {busy === 'job' ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {tab === 'avatar' ? 'Avatar videosu üret' : tab === 'tts' ? 'Seslendir' : tab === 'video' ? 'Video üret' : tab === 'film' ? `Filmi üret${scenes ? ` (${scenes.length} sahne)` : ''}` : tab === 'ceviri' ? 'Videoyu çevir' : 'Görsel üret'}
            </button>
          </div>

          {usesImage ? (
            <div className="space-y-2">
              <div className="text-sm font-medium">{tab === 'avatar' ? 'Portre' : tab === 'film' ? 'Karakter resmi (isteğe bağlı)' : 'Başlangıç resmi (isteğe bağlı)'}</div>
              <div className="aspect-[9/16] w-full overflow-hidden rounded-lg bg-[rgb(var(--color-bg))]">
                {portrait?.preview || (tab === 'avatar' && (st.avatars?.find((a) => a.id === presetId)?.url || st.presenterUrl)) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={portrait?.preview || (tab === 'avatar' ? st.avatars?.find((a) => a.id === presetId)?.url || st.presenterUrl : '') || ''} alt={tab === 'avatar' ? 'Avatar portresi' : 'Başlangıç resmi'} className="h-full w-full object-cover" />
                ) : (
                  <div className={cn('flex h-full items-center justify-center p-3 text-center text-xs', muted)}>{tab === 'avatar' ? 'Varsayılan sunucu' : 'Resim yok — video yalnız tariften üretilir'}</div>
                )}
              </div>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
              <div className="flex gap-2">
                <button type="button" disabled={!!busy} onClick={() => fileRef.current?.click()} className={cn(btn, 'flex-1 border border-[rgb(var(--color-border))] px-2 text-xs')}>
                  {busy === 'upload' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} {tab === 'avatar' ? 'Portre yükle' : 'Resim yükle'}
                </button>
                {portrait ? (
                  <button type="button" aria-label={tab === 'avatar' ? 'Galeriden avatara dön' : 'Resmi kaldır'} onClick={() => setPortrait(null)} className={cn(btn, 'border border-[rgb(var(--color-border))] px-2')}>
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
              <p className={cn('text-xs', muted)}>{tab === 'film' ? 'Karakter Stüdyosu’ndaki özgün karakterleri kullanın. ' : ''}Yalnız AI ile üretilmiş ya da izni alınmış kişilerin portresi. Dikey, yüzü net, ağzı kapalı fotoğraf en iyi sonucu verir.</p>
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
                    ) : o.kind === 'text' ? (
                      <a key={o.path} href={j.urls[i]} download className="self-end text-xs underline">Altyazıyı indir (.srt)</a>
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
