'use client'

/**
 * AI STÜDYO — kendi GPU sunucumuz (RunPod).
 * Üstte GPU durumu (kapalı / açılıyor / hazır), bakiye ve saatlik ücret; ardından üretim formları ve iş listesi.
 * İş gönderilince GPU kapalıysa otomatik açılır; iş bitip 10 dk boşta kalınca kendiliğinden kapanır.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Clapperboard, Cpu, FileText, Film, Image as ImageIcon, Languages, Loader2, Mic, MonitorPlay, Music, Power, Presentation, RefreshCw, Repeat, Smile, Sparkles, Upload, UserRound, Wand2, X } from 'lucide-react'
import Link from 'next/link'
import { ReelsVideoPicker, type PickedVideo } from '@/components/admin/social/ReelsVideoPicker'
import { freeCapacity, freeEstimate, freeUnsupported, providerProblem, serviceKind } from '@/lib/aiStudio/freeCapacity'
import { cn } from '@/lib/utils'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { AiStudioV2, type AiView } from '@/components/media-studio/views/ai/AiStudioV2'
import { MODAL_BLOCK, modalState, PLACE_BLOCK, type PlacePick } from '@/components/media-studio/views/ai/SourcePicker'
import { cardBlock, type CardChoice } from '@/components/media-studio/views/ai/CardPlace'
import { cardKindOf, type CardView } from '@/lib/aiStudio/cardRules'
import { screenFor, screenOf, type Screen, type ScreenId } from '@/components/media-studio/views/ai/tools'
import { StudioLoadError } from '@/components/media-studio/shell/StudioStates'
import { usdText } from '@/lib/aiStudio/paid'
import { usePaidChoice } from './paidChoice'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { chunkUpload } from './chunkUpload'
import { SkecForm, SunumForm } from './PresentationForms'
import { AiLibrary } from './AiLibrary'
import type { SkecCast } from '@/lib/aiStudio/presentation'
import {
  AI_JOB_LABEL,
  AI_LIMITS,
  AI_STATUS_LABEL,
  AVATAR_SCENE_PROMPT,
  avatarPreset,
  DEFAULT_AVATAR_PROMPT,
  IMAGE_SIZES,
  MUSIC_LANGS,
  MUSIC_SPAN,
  SPEECH_VOICE_TYPES,
  TRANSLATE_LANGS,
  V2V_STRENGTH,
  longPlanChars,
  longPlanSegments,
  type LongPlan,
  type MusicKind, type MusicLang,
  type V2vStrength,
  VIDEO_SIZES,
  estimateSeconds,
  formatDuration,
  isLiveJob,
  type AiJob,
  type AiJobType,
  type GpuState,
  type FilmScene,
  type ImageSize,
  type TranslateLang,
  type VideoSize,
} from '@/lib/aiStudio/model'

const TAB_ICON: Record<AiJobType, typeof Cpu> = {
  avatar: UserRound,
  tts: Mic,
  image: ImageIcon,
  video: Clapperboard,
  film: Film,
  ceviri: Languages,
  v2v: Repeat,
  kalite: Sparkles,
  muzik: Music,
  uzun: MonitorPlay,
  sunum: Presentation,
  skec: Smile,
  yazi: FileText,
}
const TAB_ORDER: AiJobType[] = ['sunum', 'skec', 'video', 'v2v', 'film', 'uzun', 'avatar', 'ceviri', 'tts', 'muzik', 'image', 'kalite']
/** Adreste geçerli türler; yazıya dökme yalnız yeni stüdyo ekranında vardır. */
const URL_TYPES: AiJobType[] = [...TAB_ORDER, 'yazi']
/** Üretim yeri seçimleri, ekran başına bu tarayıcıda */
const PLACE_KEY = 'aiStudio.place'
/** Ses seçimi olan sekmeler */
const VOICE_TABS: AiJobType[] = ['tts', 'avatar', 'film', 'ceviri', 'uzun']
const V2V_LABEL: Record<V2vStrength, string> = { hafif: 'Hafif (özgüne yakın)', orta: 'Orta', guclu: 'Güçlü (tamamen yeni görünüm)' }

/** Sekmeye göre metin kutusu örneği */
const TEXT_PLACEHOLDER: Partial<Record<AiJobType, string>> = {
  video: 'Ör: Aerial drone shot over the Bosphorus at sunrise, a ferry crossing the water, seagulls, slow forward camera move',
  film: 'Ör: Genç bir balıkçı sabah erkenden teknesini denize açar. Boğaz’da ağlarını toplarken martılar etrafında uçar…',
  avatar: 'Ör: İyi akşamlar, NaHaber ana haber bültenine hoş geldiniz…',
  tts: 'Ör: İyi akşamlar, NaHaber ana haber bültenine hoş geldiniz…',
  image: 'Ör: Gaziantep’te sağanak sonrası su basan cadde, akşam ışığı, gerçekçi haber fotoğrafı',
  v2v: 'Ör: Same scene as a hand-painted watercolor animation, soft pastel colors',
  muzik: 'Ör: duygusal Türkçe pop, piyano ve yaylılar, kadın vokal, 90 BPM',
  uzun: 'Ör: Kapadokya’nın oluşumu: peri bacaları nasıl oluştu, yeraltı şehirleri ve bölgenin tarihi',
}

type JobRow = AiJob & { urls: string[] }
type StateResp = {
  configured: boolean
  freeEngine?: import('@/lib/apiCenter/media').EngineStatus | null
  card?: CardView | null
  gpu: GpuState | null
  stopped: string | null
  jobs: JobRow[]
  balance: { balance: number; spendPerHr: number } | null
  presenterUrl: string | null
  avatars?: Array<{ id: string; name: string; look: string; gender: 'kadin' | 'erkek'; url: string }>
  characters?: Array<{ id: string; name: string; role: string; path: string; url: string }>
  voices?: Array<{ id: string; name: string; gender: 'kadin' | 'erkek' }>
  gpuLog?: { podId: string; text: string; at: number } | null
  skecCast?: Array<SkecCast & { preset: boolean }>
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
  const { active: shell } = useStudioShell()
  // V2: katalog → araç → kitaplık. Adres `?tur=` ile eşleşir; geri tuşu kataloğa döner.
  const [view, setView] = useState<AiView>('katalog')
  // Bağlı servisi olmayan araç (yüz değiştirme…): görünür, iş göndermez.
  const [planned, setPlanned] = useState<ScreenId | null>(null)
  const go = useCallback((next: AiView, tool?: AiJobType, soon?: ScreenId) => {
    setView(next)
    if (tool) setPlanned(soon ?? null)
    if (tool) setTab(tool)
    const u = new URL(window.location.href)
    for (const k of ['tur', 'avatar', 'karakter']) u.searchParams.delete(k)
    if (next !== 'katalog') u.searchParams.set('tur', next === 'kitaplik' ? 'kitaplik' : tool ?? 'video')
    if (u.href !== window.location.href) window.history.pushState(null, '', u)
    document.querySelector('[data-studio-v2] main')?.scrollTo({ top: 0 })
  }, [])
  useEffect(() => {
    const sync = () => {
      const q = new URLSearchParams(window.location.search)
      const tur = (shell ? URL_TYPES : TAB_ORDER).find((t) => t === q.get('tur'))
      setPlanned(null)
      setView(q.get('tur') === 'kitaplik' ? 'kitaplik' : q.get('avatar') || q.get('karakter') || tur ? 'arac' : 'katalog')
      return tur
    }
    sync()
    if (!shell) return
    // geri / ileri tuşu: içerik yeniden kurulmasa da ekran adresle aynı kalır
    const onPop = () => {
      const tur = sync()
      if (tur) setTab(tur)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [shell])
  const [st, setSt] = useState<StateResp | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [tab, setTab] = useState<AiJobType>(shell ? 'tts' : 'avatar')
  const [text, setText] = useState('')
  const [prompt, setPrompt] = useState('')
  const [size, setSize] = useState<ImageSize>('dikey')
  const [count, setCount] = useState(2)
  const [portrait, setPortrait] = useState<{ path: string; preview: string } | null>(null)
  // AVATAR GALERİSİ: hazır avatar (portre yüklenmemişse)
  const [presetId, setPresetId] = useState<string>('selin')
  const [voiceId, setVoiceId] = useState('')
  // Yalnız yeni ekran: okuma sesi, üretim yeri, sözsüz müzik, görselden video
  const [speechVoice, setSpeechVoice] = useState('')
  const [picks, setPicks] = useState<Record<string, PlacePick>>({})
  const [instrumental, setInstrumental] = useState(false)
  const [fromImage, setFromImage] = useState(false)
  useEffect(() => {
    try {
      const v: unknown = JSON.parse(window.localStorage.getItem(PLACE_KEY) ?? '{}')
      if (v && typeof v === 'object') setPicks(v as Record<string, PlacePick>)
    } catch {
      /* depolama kapalı ya da kayıt bozuk: varsayılan seçim */
    }
  }, [])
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
  // videodan video / kalite artırma / çeviri: yüklenen ya da önceki bir işten seçilen dosya
  const [source, setSource] = useState<{ path: string; url: string; kind: 'video' | 'image' | 'audio'; name?: string } | null>(null)
  const [upPct, setUpPct] = useState<number | null>(null)
  const srcRef = useRef<HTMLInputElement>(null)
  const [strength, setStrength] = useState<V2vStrength>('orta')
  const [scale, setScale] = useState<2 | 4>(2)
  const [smooth, setSmooth] = useState(false)
  // müzik
  const [lyrics, setLyrics] = useState('')
  const [idea, setIdea] = useState('')
  const [duration, setDuration] = useState(60)
  const [musicLang, setMusicLang] = useState<MusicLang>('tr')
  const [musicKind, setMusicKind] = useState<MusicKind>('muzik')
  const [archive, setArchive] = useState(false)
  // uzun video
  const [minutes, setMinutes] = useState(8)
  const [look, setLook] = useState<'gercekci' | 'illustrasyon'>('gercekci')
  const [longPlan, setLongPlan] = useState<LongPlan | null>(null)

  const load = useCallback(async () => {
    const r = await reelsCall<StateResp>('GET', '/api/admin/ai-studio')
    setLoadError(r.ok ? null : r.error)
    if (!r.ok) return toast.error(r.error)
    setSt(r.data)
    if (r.data.stopped) toast(`GPU kapatıldı: ${r.data.stopped}`)
    // Kurgu → YZ avatar → «Konuştur»: ?avatar=<hazır id> ya da ?karakter=<id> ile avatar seçili açılır (iş başlatmaz)
    if (!deepLinked.current && typeof window !== 'undefined') {
      deepLinked.current = true
      const q = new URLSearchParams(window.location.search)
      const av = q.get('avatar')
      const ch = q.get('karakter')
      const c = ch ? r.data.characters?.find((x) => x.id === ch) : null
      if (c) setPortrait({ path: c.path, preview: c.url })
      else if (av && r.data.avatars?.some((a) => a.id === av)) setPresetId(av)
      if (c || av) setTab('avatar')
      // «+ Yeni İçerik»: ?tur=<iş türü> yalnız sekmeyi seçer, iş ya da GPU başlatmaz
      const tur = (shell ? URL_TYPES : TAB_ORDER).find((t) => t === q.get('tur'))
      if (tur && !c && !av) setTab(tur)
    }
  }, [shell])
  const deepLinked = useRef(false)

  // Uzun işler için seyrek yoklama: iş varken 15 sn, yokken 60 sn
  const active = st?.jobs.some((j) => isLiveJob(j.status)) || (st?.gpu && st.gpu.status !== 'kapali') || Object.values(st?.card?.cards ?? {}).some((c) => c.status !== 'kapali')
  useEffect(() => {
    void load()
  }, [load])
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, active ? 15_000 : 60_000)
    return () => clearInterval(t)
  }, [active, load])

  const post = async (body: Record<string, unknown>, label: string, onError?: (message: string) => void) => {
    setBusy(label)
    const r = await reelsCall<Record<string, unknown>>('POST', '/api/admin/ai-studio', body)
    setBusy(null)
    if (!r.ok) {
      if (onError) onError(r.error)
      else toast.error(r.error)
      return null
    }
    void load()
    return r.data
  }

  const screen: Screen = planned ? screenOf(planned) : screenFor(tab, { musicKind, instrumental, fromImage })
  const kindId = serviceKind(tab, { sourceIsVideo: source?.kind === 'video', sfx: musicKind === 'efekt' })
  const kind = kindId && st?.freeEngine?.on ? st.freeEngine[kindId] : null
  const saved = picks[screen.id]
  // Motor kapalıyken iş eski üretim sunucusuna gider; ekranda da öyle görünür.
  const pick: PlacePick = { place: st && !st.freeEngine?.on && saved?.place !== 'kaggle' ? 'gpu' : saved?.place ?? 'api', provider: saved?.place === 'modal' && st?.freeEngine?.on ? 'modal' : saved?.provider && saved.provider !== 'modal' && kind?.providers.some((p) => p.id === saved.provider) ? saved.provider : '' }
  const modal = modalState(kindId, kind)
  const cardChoice: CardChoice = { kind: screen.planned ? null : cardKindOf(tab, { musicKind }), view: st?.card ?? null }
  // Motor kapalıyken «Ekran kartı» eski üretim sunucusudur; kiralık kart yalnız yeni düzende seçilir.
  const onCard = !!shell && !!st?.freeEngine?.on && pick.place === 'gpu'
  const setPick = (p: PlacePick) => setPicks((all) => {
    const next = { ...all, [screen.id]: p }
    try {
      window.localStorage.setItem(PLACE_KEY, JSON.stringify(next))
    } catch {
      /* depolama kapalı: seçim yalnız bu oturumda kalır */
    }
    return next
  })
  /** Yeni ekranda seçilen servis ve okuma sesi; eski ekranda boş. */
  const extras = (): Record<string, unknown> => (!shell ? {} : onCard ? { place: 'kart' } : { ...(pick.provider ? { provider: pick.provider } : {}), ...(speechVoice && !voiceId && SPEECH_VOICE_TYPES.includes(tab) ? { speechVoice } : {}) })
  const openScreen = (s: Screen) => {
    if (!s.planned && s.section === 'muzik') {
      const next: MusicKind = s.id === 'jingle' || s.id === 'efekt' ? s.id : 'muzik'
      if (next !== musicKind) (setMusicKind(next), setDuration(MUSIC_SPAN[next][2]))
      setInstrumental(s.id === 'enst')
    }
    if (!s.planned && s.tool === 'video') setFromImage(s.id === 'gorv')
    go('arac', s.tool, s.planned ? s.id : undefined)
  }

  const jobBody = () => {
    const body: Record<string, unknown> & { type: AiJobType } = { type: tab, text, ...extras() }
    if (VOICE_TABS.includes(tab) && voiceId && !(tab === 'ceviri' && ownVoice)) body.voiceId = voiceId
    if (tab === 'image') Object.assign(body, { size, count })
    if (tab === 'avatar') Object.assign(body, { imagePath: portrait?.path ?? null, presetId: portrait ? null : presetId, prompt: prompt || undefined })
    if (tab === 'video') Object.assign(body, { imagePath: shell && !fromImage ? null : portrait?.path ?? null, videoSize: vSize, videoQuality: vQuality })
    if (tab === 'film') Object.assign(body, { imagePath: portrait?.path ?? null, videoSize: vSize, character: character || undefined, scenes: scenes ?? undefined })
    if (tab === 'ceviri') Object.assign(body, source?.kind === 'video' ? { sourcePath: source.path } : { videoItemId: srcVideo?.id }, { lang, ownVoice, consent })
    if (tab === 'v2v') Object.assign(body, { sourcePath: source?.path, strength })
    if (tab === 'kalite') Object.assign(body, { sourcePath: source?.path, scale, smooth })
    if (tab === 'yazi') Object.assign(body, { text: source?.name ?? '', sourcePath: source?.path })
    if (tab === 'muzik') Object.assign(body, { lyrics: shell && instrumental ? '' : lyrics, duration, musicLang, musicKind })
    if (tab === 'uzun') Object.assign(body, { minutes, look, archive, longPlan: longPlan ?? undefined })
    return body
  }
  const choice = usePaidChoice(onCard ? null : st?.freeEngine, jobBody())
  const placeBlock = !shell ? null : screen.planned ? 'Bu araç henüz üretim yapmıyor.' : onCard ? cardBlock(cardChoice) : pick.place === 'kaggle' || st?.freeEngine?.on ? PLACE_BLOCK[pick.place] ?? (pick.place === 'modal' && !choice.on ? MODAL_BLOCK[modal] : null) ?? (choice.on ? null : providerProblem(st?.freeEngine, kindId, pick.provider)) : null
  const submit = async () => {
    if (choice.on && !choice.paid) return void toast.error(choice.reason ?? 'Tutar hesaplanmadı')
    const d = await post({ action: 'job', ...jobBody(), ...(choice.paid ? { paid: choice.paid } : {}) }, 'job')
    if (!d) return
    if (d.gpuError) toast.error(`İş sıraya alındı ama GPU açılamadı: ${String(d.gpuError)}`)
    else if (typeof d.paidUsd === 'number') toast.success(`Sıraya alındı, en çok ${usdText(d.paidUsd)}`)
    else if (d.card) toast.success('Karta gönderildi')
    else if (d.free) toast.success(`Sıraya alındı · yaklaşık ${formatDuration(Number(d.estimateSec) || 60)}, ücretsiz servis`)
    else toast.success(`Sıraya alındı · tahmini ${formatDuration(Number(d.estimateSec) || 60)} (GPU kapalıysa +açılış) · Görev Merkezi’nden izleyebilirsiniz`)
    setText('')
    setScenes(null)
    setLongPlan(null)
  }

  const planLong = async () => {
    const d = await post({ action: 'long-plan', text, minutes, look }, 'plan')
    if (d?.plan) setLongPlan(d.plan as LongPlan)
  }

  const makeLyrics = async () => {
    const d = await post({ action: 'lyrics', text, idea, musicLang, duration }, 'lyrics')
    if (typeof d?.lyrics === 'string') setLyrics(d.lyrics)
  }

  /** Film: karakter tarifinden özgün karakter resmi üret (sonuç «Son işler»de → «Karakter olarak kullan») */
  const makeCharacter = async () => {
    const desc = character.trim()
    if (desc.length < 5) return toast.error('Önce karakter tarifini yazın')
    const d = await post(
      {
        action: 'job',
        type: 'image',
        size: vSize === 'yatay' ? 'yatay' : 'dikey',
        count: 2,
        text: `Photorealistic cinematic portrait of an original fictional character (not a real person): ${desc}. Waist-up, facing the camera, face fully visible and sharp, neutral expression, simple background, soft film lighting. No text, no logo.`,
      },
      'char',
    )
    if (d) toast.success(shell ? 'Karakter resmi üretiliyor; hazır olunca Üretimlerim’de «Filmde karakter yap»ı seçin' : 'Karakter resmi üretiliyor · hazır olunca «Son işler»de «Karakter olarak kullan»a basın')
  }

  /** Önceki bir işin çıktısını başka bir sekmede kullan */
  const reuseOutput = (next: AiJobType, o: { path: string; kind: string }, url: string) => {
    if (next === 'film' || next === 'video') setPortrait({ path: o.path, preview: url })
    else setSource({ path: o.path, url, kind: o.kind === 'video' ? 'video' : 'image' })
    if (next === 'video') setFromImage(true)
    setTab(next)
    if (shell) return go('arac', next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  /** Kütüphaneden «Formda düzenle»: işin türü ve ayarları forma geri yüklenir; editör değiştirip yeniden üretir. */
  const editInForm = (j: JobRow) => {
    const i = j.input
    setTab(j.type)
    setText(i.text ?? '')
    if (typeof i.prompt === 'string') setPrompt(i.prompt)
    if (i.size) setSize(i.size)
    if (typeof i.count === 'number') setCount(i.count)
    if (i.videoSize) setVSize(i.videoSize)
    if (i.videoQuality) setVQuality(i.videoQuality)
    if (i.voiceId) setVoiceId(i.voiceId)
    if (i.presetId) setPresetId(i.presetId)
    if (i.strength) setStrength(i.strength)
    if (i.scale) setScale(i.scale)
    if (typeof i.smooth === 'boolean') setSmooth(i.smooth)
    if (typeof i.lyrics === 'string') setLyrics(i.lyrics)
    if (typeof i.duration === 'number') setDuration(i.duration)
    if (i.musicLang) setMusicLang(i.musicLang)
    if (j.type === 'muzik') {
      setMusicKind(i.musicKind ?? 'muzik')
      setInstrumental(!i.lyrics?.trim())
    }
    // Başlangıç resmi işten geri yüklenmez; görselden video yeniden resim ister.
    if (j.type === 'video') (setFromImage(!!i.imagePath), setPortrait(null))
    if (SPEECH_VOICE_TYPES.includes(j.type)) setSpeechVoice(i.speechVoice ?? '')
    if (i.lang) setLang(i.lang)
    if (j.type === 'film' && i.scenes) setScenes(i.scenes)
    if (typeof i.character === 'string') setCharacter(i.character)
    toast.success(`${AI_JOB_LABEL[j.type]} ayarları forma yüklendi — değiştirip yeniden üretin`)
    if (shell) return go('arac', j.type)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const uploadSource = async (f: File) => {
    const record = tab === 'yazi'
    const want = tab === 'kalite' ? ['video/', 'image/'] : record ? ['video/', 'audio/'] : ['video/']
    if (!want.some((w) => f.type.startsWith(w))) return toast.error(record ? 'Ses ya da video kaydı seçin' : tab === 'kalite' ? 'Video ya da görsel seçin' : 'Video seçin (MP4, MOV, WEBM)')
    setBusy('src')
    setUpPct(0)
    try {
      const j = await chunkUpload(f, record ? 'record' : 'media', setUpPct)
      if (j.kind === 'audio' && !record) return toast.error('Ses dosyası bu sekmede kullanılamaz')
      setSource({ path: j.path, url: URL.createObjectURL(f), kind: j.kind, name: f.name })
      toast.success('Dosya yüklendi')
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(null)
      setUpPct(null)
    }
  }

  const planScenes = async () => {
    const d = await post({ action: 'film-plan', text, character: character || undefined }, 'plan')
    if (!d) return
    setScenes((d.scenes as FilmScene[]) ?? null)
    if (typeof d.character === 'string' && d.character) setCharacter(d.character)
  }

  const upload = async (f: File) => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type)) return toast.error('Yalnız PNG, JPEG ya da WEBP')
    setBusy('upload')
    try {
      const j = await chunkUpload(f, 'media')
      setPortrait({ path: j.path, preview: URL.createObjectURL(f) })
      toast.success('Resim yüklendi')
    } catch (e) {
      toast.error((e as Error).message || 'Resim yüklenemedi')
    } finally {
      setBusy(null)
    }
  }

  const gpu = st?.gpu
  const est =
    text.trim() || tab === 'ceviri' || tab === 'kalite' || tab === 'yazi'
      ? (st?.freeEngine?.on ? freeEstimate : estimateSeconds)(tab, { text, count, size, videoQuality: vQuality, scenes: scenes ?? undefined, duration, minutes, longPlan: longPlan ?? undefined, sourcePath: source?.path })
      : null
  /** Ücretsiz motor açıksa GPU sunucusu aranmaz. */
  const free = freeCapacity(st?.freeEngine, tab, source ? source.kind === 'video' : undefined, { sfx: musicKind === 'efekt', paid: choice.on ? choice.kind : null })
  const canRun = onCard ? !placeBlock : free ? free.ready && !freeUnsupported(tab, { text, voiceId: voiceId || null, ownVoice, smooth }) : !!st?.configured
  const maxLen =
    tab === 'tts' ? AI_LIMITS.ttsText
    : tab === 'avatar' ? AI_LIMITS.avatarText
    : tab === 'video' || tab === 'v2v' ? AI_LIMITS.videoPrompt
    : tab === 'film' ? AI_LIMITS.filmStory
    : tab === 'muzik' ? AI_LIMITS.musicStyle
    : tab === 'uzun' ? AI_LIMITS.longTopic
    : AI_LIMITS.imagePrompt
  const canSubmit =
    tab === 'ceviri' ? (!!srcVideo || source?.kind === 'video') && (!ownVoice || consent)
    : tab === 'kalite' ? !!source && source.kind !== 'audio'
    : tab === 'yazi' ? !!source && source.kind !== 'image'
    : tab === 'v2v' ? source?.kind === 'video' && text.trim().length >= 3
    : text.trim().length >= (tab === 'film' || tab === 'uzun' ? 10 : 2)
  const usesSource = tab === 'v2v' || tab === 'kalite' || tab === 'ceviri'
  const usesImage = tab === 'avatar' || tab === 'video' || tab === 'film'

  /** Sunum ve skeç formları kendi gövdesini kurar; seçilen servis ve ses burada eklenir. */
  const postForm: typeof post = (body, label) => post(body.action === 'job' ? { ...body, ...extras(), ...(body.voiceId ? { speechVoice: undefined } : {}) } : body, label)

  if (shell)
    return (
      <AiStudioV2
        {...{ st, loadError, load, view, go, busy, tab, post, submit, canSubmit, est, maxLen, text, setText, prompt, setPrompt, size, setSize, count, setCount, portrait, setPortrait, presetId, setPresetId, voiceId, setVoiceId }}
        {...{ vSize, setVSize, vQuality, setVQuality, scenes, setScenes, character, setCharacter, srcVideo, setSrcVideo, lang, setLang, ownVoice, setOwnVoice, consent, setConsent, source, setSource, upPct, strength, setStrength, scale, setScale, smooth, setSmooth }}
        {...{ choice, free, musicKind, archive, setArchive, screen, openScreen, kind, modal, cardChoice, onCard, pick, setPick, placeBlock, speechVoice, setSpeechVoice }}
        {...{ lyrics, setLyrics, idea, setIdea, duration, setDuration, musicLang, setMusicLang, minutes, setMinutes, look, setLook, longPlan, setLongPlan, planLong, planScenes, makeLyrics, makeCharacter, uploadSource, upload }}
        placeholder={(TEXT_PLACEHOLDER[tab] ?? TEXT_PLACEHOLDER.avatar ?? '').replace(/^Ör: /, 'Örnek: ')}
        scenePlaceholder={!portrait && avatarPreset(presetId) ? AVATAR_SCENE_PROMPT[avatarPreset(presetId)!.scene] : DEFAULT_AVATAR_PROMPT}
        presentation={
          !st ? null : tab === 'sunum' ? (
            <SunumForm engine={st.freeEngine} busy={busy} block={placeBlock} configured={free ? free.ready : st.configured} free={free} post={postForm} voices={st.voices ?? []} avatars={st.avatars ?? []} characters={st.characters ?? []} />
          ) : tab === 'skec' ? (
            <SkecForm engine={st.freeEngine} busy={busy} block={placeBlock} configured={free ? free.ready : st.configured} free={free} post={postForm} voices={st.voices ?? []} cast={st.skecCast ?? []} reload={() => void load()} />
          ) : null
        }
        library={(mode) => (st ? <AiLibrary key={mode} mode={mode} screen={screen} jobs={st.jobs} reload={load} reuse={reuseOutput} editInForm={editInForm} onCancel={(id) => void post({ action: 'cancel', id }, 'cancel')} /> : null)}
      />
    )

  if (!st)
    return (
      <StudioLoadError error={loadError} onRetry={() => void load()}>
        <div className={cn(card, 'flex items-center gap-2')}><Loader2 className="h-4 w-4 animate-spin" /> Yükleniyor…</div>
      </StudioLoadError>
    )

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

      {st.gpuLog ? (
        <details className={cn(card, 'text-xs')}>
          <summary className="cursor-pointer font-semibold">Son GPU günlüğü · {new Date(st.gpuLog.at).toLocaleString('tr-TR')}</summary>
          <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-all rounded bg-[rgb(var(--color-bg))] p-2 text-[11px]">{st.gpuLog.text}</pre>
        </details>
      ) : null}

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

        {tab === 'sunum' ? (
          <SunumForm busy={busy} configured={free ? free.ready : st.configured} free={free} post={post} voices={st.voices ?? []} avatars={st.avatars ?? []} characters={st.characters ?? []} />
        ) : tab === 'skec' ? (
          <SkecForm busy={busy} configured={free ? free.ready : st.configured} free={free} post={post} voices={st.voices ?? []} cast={st.skecCast ?? []} reload={() => void load()} />
        ) : (
        <div className="grid gap-4 md:grid-cols-[1fr_220px]">
          <div className="space-y-3">
            {tab === 'ceviri' ? (
              <div className="space-y-3">
                <div className="text-sm font-medium">Çevrilecek video: Video Kütüphanesi’nden seçin ya da sağdan yükleyin (en çok 50 MB)</div>
                {source?.kind === 'video' ? (
                  <p className={cn('text-xs', muted)}>Yüklenen video kullanılacak (kütüphane seçimi yok sayılır).</p>
                ) : (
                  <ReelsVideoPicker value={srcVideo} onChange={setSrcVideo} />
                )}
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
                <p className={cn('text-xs', muted)}>Akış: konuşma yazıya dökülür → çevrilir → seçtiğiniz sesle (hazır ses, onaylı klon ses ya da konuşmacının kendi sesi) hedef dilde seslendirilir → videonun sesi altta kısılarak yeni ses ve altyazı eklenir. Dudak senkronu sonraki aşamada.{est ? ` Tahmini ${formatDuration(est)}+ (video uzunluğuna göre).` : ''}</p>
              </div>
            ) : tab === 'kalite' ? (
              <div className="space-y-3">
                <p className="text-sm">Sağdan görsel ya da video yükleyin (en çok 50 MB) veya «Son işler»deki bir sonuçta «Kaliteyi artır»a basın.</p>
                {source?.kind === 'image' ? (
                  <label className="text-sm">
                    Büyütme
                    <select value={scale} onChange={(e) => setScale(Number(e.target.value) === 4 ? 4 : 2)} className={cn(field, 'mt-1')}>
                      <option value={2}>2× (önerilen)</option>
                      <option value={4}>4×</option>
                    </select>
                  </label>
                ) : null}
                {source?.kind === 'video' ? (
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" checked={smooth} onChange={(e) => setSmooth(e.target.checked)} className="mt-1" />
                    <span>Daha akıcı (kare sayısını 2× yap, en çok 60 fps)</span>
                  </label>
                ) : null}
                <p className={cn('text-xs', muted)}>Real-ESRGAN ile çözünürlük artırılır, gürültü ve bulanıklık azalır. Video 2× büyütülür (uzun kenar en çok 4K), en çok 2 dakika. İlk kullanımda model GPU’ya bir kez kurulur (~5 dk).</p>
              </div>
            ) : (
            <label className="block text-sm font-medium">
              {tab === 'image' ? 'Görsel tarifi'
                : tab === 'avatar' ? 'Avatarın okuyacağı metin'
                : tab === 'video' ? 'Video tarifi (İngilizce daha iyi)'
                : tab === 'v2v' ? 'Yeni görünümün tarifi (İngilizce daha iyi)'
                : tab === 'film' ? 'Filmin hikâyesi'
                : tab === 'muzik' ? 'Müziğin tarzı (tür, çalgılar, vokal, tempo)'
                : tab === 'uzun' ? 'Videonun konusu'
                : 'Seslendirilecek metin'}
              <textarea
                rows={tab === 'image' || tab === 'video' || tab === 'v2v' || tab === 'muzik' ? 3 : tab === 'film' ? 7 : 5}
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
                {tab === 'video' ? ' · 5 saniyelik klip; başlangıç resmi verirseniz video o kareden başlar (resimden video)' : ''}
                {tab === 'v2v' ? ' · hareket ve kompozisyon korunur, görünüm tarife göre yeniden çizilir; en çok 10 sn işlenir' : ''}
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
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={!!busy || character.trim().length < 5} onClick={() => void makeCharacter()} className={cn(btn, 'border border-[rgb(var(--color-border))]')}>
                    {busy === 'char' ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserRound className="h-4 w-4" />} Karakteri oluştur (resim)
                  </button>
                  <button type="button" disabled={!!busy || text.trim().length < 10} onClick={() => void planScenes()} className={cn(btn, 'border border-[rgb(var(--color-border))]')}>
                    {busy === 'plan' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />} AI sahne planı çıkar
                  </button>
                </div>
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

            {tab === 'v2v' ? (
              <label className="block text-sm">
                Değişim gücü
                <select value={strength} onChange={(e) => setStrength(e.target.value as V2vStrength)} className={cn(field, 'mt-1')}>
                  {(Object.keys(V2V_STRENGTH) as V2vStrength[]).map((k) => <option key={k} value={k}>{V2V_LABEL[k]}</option>)}
                </select>
              </label>
            ) : null}

            {tab === 'muzik' ? (
              <div className="space-y-3 rounded-lg border border-[rgb(var(--color-border))] p-3">
                <div className="flex flex-wrap gap-3">
                  <label className="text-sm">
                    Süre
                    <select value={duration} onChange={(e) => setDuration(Number(e.target.value))} className={cn(field, 'mt-1')}>
                      {[30, 60, 90, 120, 180, 240].map((n) => <option key={n} value={n}>{n < 60 ? `${n} sn` : `${n / 60} dk`}</option>)}
                    </select>
                  </label>
                  <label className="text-sm">
                    Söz dili
                    <select value={musicLang} onChange={(e) => setMusicLang(e.target.value as MusicLang)} className={cn(field, 'mt-1')}>
                      {(Object.keys(MUSIC_LANGS) as MusicLang[]).map((k) => <option key={k} value={k}>{MUSIC_LANGS[k]}</option>)}
                    </select>
                  </label>
                </div>
                <label className="block text-sm">
                  Şarkının konusu (AI söz yazsın diye, isteğe bağlı)
                  <input value={idea} onChange={(e) => setIdea(e.target.value)} maxLength={600} className={cn(field, 'mt-1')} placeholder="Ör: İstanbul’da sonbahar, eski bir dostluk" />
                </label>
                <button type="button" disabled={!!busy || text.trim().length < 3} onClick={() => void makeLyrics()} className={cn(btn, 'border border-[rgb(var(--color-border))]')}>
                  {busy === 'lyrics' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />} Sözleri AI yazsın
                </button>
                <label className="block text-sm">
                  Sözler (boş bırakılırsa enstrümantal)
                  <textarea rows={8} maxLength={AI_LIMITS.lyrics} value={lyrics} onChange={(e) => setLyrics(e.target.value)} className={cn(field, 'mt-1 font-mono text-xs')} placeholder={'[verse]\n...\n[chorus]\n...'} />
                </label>
                <p className={cn('text-xs', muted)}>ACE-Step 1.5 ile kendi GPU’muzda üretilir (özgün müzik; var olan şarkı ya da sanatçı taklit edilmez). Türkçe vokal desteği model kartında açıkça yazmıyor; ilk denemede dinleyip kontrol edin. İlk kullanımda model GPU’ya bir kez kurulur (~15 dk).</p>
              </div>
            ) : null}

            {tab === 'uzun' ? (
              <div className="space-y-3 rounded-lg border border-[rgb(var(--color-border))] p-3">
                <div className="flex flex-wrap gap-3">
                  <label className="text-sm">
                    Süre
                    <select value={minutes} onChange={(e) => { setMinutes(Number(e.target.value)); setLongPlan(null) }} className={cn(field, 'mt-1')}>
                      {[3, 5, 8, 10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} dk</option>)}
                    </select>
                  </label>
                  <label className="text-sm">
                    Görsel tarzı
                    <select value={look} onChange={(e) => setLook(e.target.value as 'gercekci' | 'illustrasyon')} className={cn(field, 'mt-1')}>
                      <option value="gercekci">Gerçekçi (belgesel fotoğrafı)</option>
                      <option value="illustrasyon">İllüstrasyon</option>
                    </select>
                  </label>
                </div>
                <button type="button" disabled={!!busy || text.trim().length < 10} onClick={() => void planLong()} className={cn(btn, 'border border-[rgb(var(--color-border))]')}>
                  {busy === 'plan' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />} AI bölüm planı ve metni yazsın
                </button>
                {longPlan ? (
                  <div className="space-y-2 text-xs">
                    <input value={longPlan.title} onChange={(e) => setLongPlan({ ...longPlan, title: e.target.value })} className={cn(field, 'font-semibold')} aria-label="Video başlığı" />
                    <p className={muted}>
                      {longPlan.chapters.length} bölüm · {longPlanSegments(longPlan)} parça · ~{formatDuration(longPlanChars(longPlan) / 14)} konuşma
                    </p>
                    <ol className="max-h-80 space-y-2 overflow-y-auto">
                      {longPlan.chapters.map((c, ci) => (
                        <li key={ci} className="rounded-lg bg-[rgb(var(--color-bg))] p-2">
                          <input
                            value={c.title}
                            onChange={(e) => setLongPlan({ ...longPlan, chapters: longPlan.chapters.map((x, k) => (k === ci ? { ...x, title: e.target.value } : x)) })}
                            className={cn(field, 'mb-1 text-xs font-semibold')}
                            aria-label={`Bölüm ${ci + 1} başlığı`}
                          />
                          {c.segments.map((sg, si) => (
                            <textarea
                              key={si}
                              rows={2}
                              value={sg.narration}
                              onChange={(e) =>
                                setLongPlan({
                                  ...longPlan,
                                  chapters: longPlan.chapters.map((x, k) => (k === ci ? { ...x, segments: x.segments.map((y, m) => (m === si ? { ...y, narration: e.target.value } : y)) } : x)),
                                })
                              }
                              className={cn(field, 'mb-1 text-xs')}
                              aria-label={`Bölüm ${ci + 1} parça ${si + 1}`}
                              title={sg.prompt}
                            />
                          ))}
                        </li>
                      ))}
                    </ol>
                  </div>
                ) : (
                  <p className={cn('text-xs', muted)}>Plan çıkarmadan da gönderebilirsiniz; AI metni iş oluşturulurken yazar. Her parça bir AI görseli üzerinde yavaş yakınlaşmayla ~10 sn seslendirilir. Çıktı: 16:9 video, kapak görseli, altyazı (.srt) ve bölüm zamanlı YouTube açıklaması. YouTube’a otomatik yükleme yapılmaz.</p>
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

            {VOICE_TABS.includes(tab) && !(tab === 'ceviri' && ownVoice) ? (
              <label className="block text-sm">
                Ses
                <select value={voiceId} onChange={(e) => setVoiceId(e.target.value)} className={cn(field, 'mt-1')}>
                  <option value="">{tab === 'ceviri' ? 'Hazır ses (hedef dilde)' : 'Hazır Türkçe ses (Trendyol-TTS)'}</option>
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

            <button type="button" disabled={!!busy || !canRun || !canSubmit} onClick={() => void submit()} className={cn(btn, 'bg-red-600 text-white')}>
              {busy === 'job' ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {tab === 'avatar' ? 'Avatar videosu üret'
                : tab === 'tts' ? 'Seslendir'
                : tab === 'video' ? 'Video üret'
                : tab === 'v2v' ? 'Videoyu dönüştür'
                : tab === 'film' ? `Filmi üret${scenes ? ` (${scenes.length} sahne)` : ''}`
                : tab === 'ceviri' ? 'Videoyu çevir'
                : tab === 'kalite' ? 'Kaliteyi artır'
                : tab === 'muzik' ? (lyrics.trim() ? 'Şarkıyı üret' : 'Müziği üret (enstrümantal)')
                : tab === 'uzun' ? `Uzun videoyu üret${longPlan ? ` (${longPlan.chapters.length} bölüm)` : ''}`
                : 'Görsel üret'}
            </button>
          </div>

          {usesSource ? (
            <div className="space-y-2">
              <div className="text-sm font-medium">{tab === 'kalite' ? 'Görsel ya da video' : 'Kaynak video'}{tab === 'ceviri' ? ' (isteğe bağlı)' : ''}</div>
              <div className="aspect-[9/16] w-full overflow-hidden rounded-lg bg-[rgb(var(--color-bg))]">
                {source ? (
                  source.kind === 'video' ? (
                    <video src={source.url} controls playsInline className="h-full w-full bg-black object-contain" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={source.url} alt="Kaynak" className="h-full w-full object-contain" />
                  )
                ) : (
                  <div className={cn('flex h-full items-center justify-center p-3 text-center text-xs', muted)}>Dosya yok</div>
                )}
              </div>
              <input ref={srcRef} type="file" accept={tab === 'kalite' ? 'video/mp4,video/quicktime,video/webm,image/png,image/jpeg,image/webp' : 'video/mp4,video/quicktime,video/webm'} className="hidden" onChange={(e) => e.target.files?.[0] && void uploadSource(e.target.files[0])} />
              <div className="flex gap-2">
                <button type="button" disabled={!!busy} onClick={() => srcRef.current?.click()} className={cn(btn, 'flex-1 border border-[rgb(var(--color-border))] px-2 text-xs')}>
                  {busy === 'src' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} {busy === 'src' && upPct != null ? `%${Math.round(upPct * 100)}` : 'Yükle (≤ 50 MB)'}
                </button>
                {source ? (
                  <button type="button" aria-label="Dosyayı kaldır" onClick={() => setSource(null)} className={cn(btn, 'border border-[rgb(var(--color-border))] px-2')}>
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
              <p className={cn('text-xs', muted)}>Yalnız yayın hakkı bize ait ya da izni alınmış videolar. YouTube videosu indirilip kullanılmaz.</p>
            </div>
          ) : null}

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
        )}
      </section>

      {/* KÜTÜPHANE: kategoriler, klasörler, sıralama, sil / taşı / düzenle / paylaş */}
      <AiLibrary jobs={st.jobs} reload={load} reuse={reuseOutput} editInForm={editInForm} onCancel={(id) => void post({ action: 'cancel', id }, 'cancel')} />
    </div>
  )
}
