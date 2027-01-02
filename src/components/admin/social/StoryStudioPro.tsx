'use client'

/**
 * STORY-2 — «Konu → Video» profesyonel oluşturma stüdyosu.
 *
 *   ┌ üst çubuk: proje · başlık · biçim (dikey / yatay) · süre (1 / 3 / 5 / 10 dk) · stil · planla · üret ┐
 *   │ sol: Medya kutusu (sürükle-bırak yükleme, kütüphane videosu) · Çekim listesi · Proje ayarları     │
 *   │ orta: gerçek kare önizleme (altyazı, etiket) · üretilen video · paylaşım      │
 *   │ sağ: sahne denetçisi (metin, vurgu, etiket, görüntü, video başlangıcı, çekim notu)                │
 *   └ alt: zaman çizelgesi — süreyle orantılı bloklar, sürükleyerek sıralama, medyayı bloğa bırakma     ┘
 *
 * 1 dakikalık videolar AI çizimi kullanabilir (ücretli, bütçeli). 3 / 5 / 10 dakikalık videolar
 * yalnızca editörün kendi fotoğraf / videolarını kullanır; görüntüsü olmayan sahne ücretsiz
 * «metin kartı» olur ve çekim listesinde ne eklenmesi gerektiği yazar.
 */
import { newEditSession, revOf } from '@/lib/drafts/editRev'
import { audioFromData } from '@/lib/client/playAudioData'
import { askConfirm } from '@/components/admin/ui/confirm'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardList,
  Clapperboard,
  Film,
  ImagePlus,
  Images,
  Loader2,
  Monitor,
  Plus,
  RefreshCw,
  Save,
  Send,
  Settings2,
  Smartphone,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Wand2,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { getDownloadURL, ref as storageRef, uploadBytesResumable } from 'firebase/storage'
import { auth } from '@/lib/firebase/auth'
import { storage } from '@/lib/firebase/storage'
import { cn } from '@/lib/utils'
import { reelsCall, runReelJob } from './reelsApi'
import { CharacterModePicker, GraphicPreview, MotionPackPicker, SceneTools, type AnimUsage } from './StoryExtras'
import { resolvePack, stillMoveFor, type MotionPack } from '@/lib/story/storyMotion'
import { ReelsVideoPicker, uploadVideoToLibrary } from './ReelsVideoPicker'
import { RightsForm } from './MediaProjectStudio'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { StoryTabV2 } from '@/components/media-studio/views/reels/StoryTabV2'
import type { MediaRights, MediaShareFormat, MediaSharePlatform } from '@/lib/media/mediaProject'
import {
  allowsAiImages,
  cardWord,
  estimateSeconds,
  FRAMES,
  hasHeadline,
  MAX_SCENES,
  MAX_SECONDS,
  missingImages,
  MUSIC_LABEL,
  renderKeyFor,
  renderProblem,
  shotList,
  STORY_MUSIC,
  STORY_STYLES,
  STYLE_THEME,
  TARGET_MINUTES,
  type SceneVisual,
  type StoryAsset,
  type StoryFormat,
  type StoryMusic,
  type StoryProject,
  type StoryScene,
  type StoryStyle,
  type StoryVoice,
  type TargetMin,
  type ImageMode,
  validAnim,
} from '@/lib/story/storyProject'

const API = '/api/admin/social/story-projects'
type Usage = { month: string; usd: number; images: number; budget: number; price: number; charPrice?: number } | null
type ShareAccount = { accountId: string; platform: MediaSharePlatform; displayName: string; username: string | null; selectable: boolean; reason: string | null }
type ShareRow = { accountId: string; label: string; state: 'sending' | 'ok' | 'failed' | 'uncertain'; text: string }
type Draft = { title: string; topic: string; script: string; caption: string; style: StoryStyle; seriesLabel: string; rights: MediaRights; format: StoryFormat; targetMin: TargetMin; voice: StoryVoice; music: StoryMusic; /** MÜZİK DEPOSU: seçilen parça (stok yatağın yerine çalar) */ musicTrackId: string | null; sfx: boolean; characterIds: string[]; imageMode: ImageMode; motion: MotionPack }
type CastRow = { id: string; name: string; role: string; image: { url: string } | null; voice: { name: string | null } }
/** ?characters=ch…,ch… (Karakter Stüdyosu → «Bu karakterle video») */
function urlCharacters(): string[] {
  if (typeof window === 'undefined') return []
  try {
    return (new URLSearchParams(window.location.search).get('characters') ?? '').split(',').filter((x) => /^ch[a-f0-9]{16}$/.test(x)).slice(0, 4)
  } catch {
    return []
  }
}
type VoiceRow = { name: string; gender: string; tier: string }
type LeftTab = 'media' | 'shots' | 'settings'

const emptyRights: MediaRights = { kind: 'owned', sourceName: null, note: null }
const emptyDraft: Draft = { title: '', topic: '', script: '', caption: '', style: 'animasyon', seriesLabel: 'NaHaber', rights: emptyRights, format: 'vertical', targetMin: 1, voice: { name: 'tr-TR-Chirp3-HD-Algieba', rate: 1.0 }, music: 'modern', musicTrackId: null, sfx: true, characterIds: [], imageMode: 'ucretsiz', motion: 'otomatik' }
/** Professional (HD) voices first; the names stay Google's. */
const voiceLabel = (v: VoiceRow) => `${v.tier === 'chirp' ? '★ Profesyonel HD · ' : v.tier === 'wavenet' || v.tier === 'neural2' ? 'Doğal · ' : 'Standart · '}${v.name.replace('tr-TR-', '').replace('Chirp3-HD-', '')} (${v.gender === 'MALE' ? 'erkek' : v.gender === 'FEMALE' ? 'kadın' : '—'})`
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => b.toString(16).padStart(2, '0')).join('')
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const sceneLen = (s: Pick<StoryScene, 'text'>) => Math.max(1.6, [...s.text].length / 14.5 + 0.4)

const panel = 'rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] text-[rgb(var(--color-text))]'
const field = 'w-full rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-2.5 py-1.5 text-sm text-[rgb(var(--color-text))] placeholder:text-[rgb(var(--color-muted))] focus:border-red-500 focus:outline-none'
const btn = 'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40'
const chip = (on: boolean) => cn('rounded-md px-2.5 py-1 text-xs font-bold transition', on ? 'bg-red-600 text-white shadow' : 'text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))] hover:text-[rgb(var(--color-text))]')

/** How many visuals to prepare for a length (assets may be reused across scenes). */
export const VISUAL_GUIDE: Record<TargetMin, { scenes: string; visuals: string; videos: string }> = {
  1: { scenes: '6–12', visuals: '4–8', videos: '1–3 kısa video (5–10 sn)' },
  3: { scenes: '18–30', visuals: '12–20', videos: '4–8 video (8–20 sn)' },
  5: { scenes: '30–50', visuals: '20–30', videos: '6–12 video (10–30 sn)' },
  10: { scenes: '60–100', visuals: '40–60', videos: '12–25 video (10–40 sn)' },
}

function Label({ children }: { children: React.ReactNode }) {
  return <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]">{children}</span>
}

type NewsHit = { newsId: string; title: string; category: string; city: string | null; imageUrl: string | null; hasVideo: boolean }

/** Onay sorusu: `prompt` tarayıcı penceresinin tam metnidir; diğer alanlar uygulama içi onay için. */
export interface StoryAsk { prompt: string; title: string; text: string; action: string; danger?: boolean }

/** VIDEO-MERKEZI: all state + actions of the «Metinden Video» studio, shared by the old and the new (CapCut-style) layout. */
export function useStoryStudio({ initialNewsId = null, initialStyle = null, onNewsConsumed, ask = (q) => askConfirm(q.prompt) }: { initialNewsId?: string | null; initialStyle?: StoryStyle | null; onNewsConsumed?: () => void; /** Verilmezse tarayıcının onay penceresi kullanılır. */ ask?: (q: StoryAsk) => Promise<boolean> } = {}) {
  const [list, setList] = useState<StoryProject[] | null>(null)
  const [ai, setAi] = useState<{ text: boolean; images: boolean } | null>(null)
  const [usage, setUsage] = useState<Usage>(null)
  const [animUsage, setAnimUsage] = useState<AnimUsage>(null)
  const [p, setP] = useState<StoryProject | null>(null)
  const [draft, setDraft] = useState<Draft>(() => ({ ...emptyDraft, characterIds: urlCharacters() }))
  // KARAKTER STÜDYOSU: onaylı karakterler (videoda oynatılır; konuşan karakterin sesi kullanılır)
  const [cast, setCast] = useState<CastRow[]>([])
  useEffect(() => {
    void reelsCall<{ characters: CastRow[] }>('GET', '/api/admin/characters?status=onayli').then((r) => {
      if (r.ok) setCast(r.data.characters)
    })
  }, [])
  const [metaDirty, setMetaDirty] = useState(false)
  const [scenes, setScenes] = useState<StoryScene[]>([])
  const [dirty, setDirty] = useState(false)
  const [sel, setSel] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [progress, setProgress] = useState<{ text: string; pct: number | null } | null>(null)
  const [uploads, setUploads] = useState<Record<string, number>>({})
  const [left, setLeft] = useState<LeftTab>('settings')
  const [dropHot, setDropHot] = useState(false)
  const [drag, setDrag] = useState<{ kind: 'scene'; id: string } | { kind: 'asset'; id: string } | null>(null)
  const [zoom, setZoom] = useState(1)
  const fileRef = useRef<HTMLInputElement>(null)

  const loadList = useCallback(async () => {
    const r = await reelsCall<{ projects: StoryProject[]; ai: { text: boolean; images: boolean }; usage: Usage; anim?: AnimUsage }>('GET', API)
    if (!r.ok) {
      toast.error(r.error)
      setList([])
      return
    }
    setList(r.data.projects)
    setAi(r.data.ai)
    setUsage(r.data.usage)
    setAnimUsage(r.data.anim ?? null)
  }, [])
  useEffect(() => {
    void loadList()
  }, [loadList])

  // GÖREV 45: narrator voices (Google catalogue; listing is free) + a short sample
  const [voices, setVoices] = useState<VoiceRow[]>([])
  const [studioVoice, setStudioVoice] = useState<string | null>(null)
  useEffect(() => {
    void reelsCall<{ voices: VoiceRow[]; effective?: { voice: string } }>('GET', '/api/admin/social/reels/voices').then((r) => {
      if (!r.ok) return
      const order = (v: VoiceRow) => (v.tier === 'chirp' ? 0 : v.tier === 'neural2' || v.tier === 'wavenet' ? 1 : 2)
      setVoices([...r.data.voices].sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name)))
      setStudioVoice(r.data.effective?.voice ?? null)
    })
  }, [])
  const [sampling, setSampling] = useState(false)
  const playSample = async () => {
    const voice = draft.voice.name ?? studioVoice
    if (!voice) return toast.error('Önce bir ses seçin')
    setSampling(true)
    const r = await reelsCall<{ audio?: string }>('POST', '/api/admin/social/reels/preview', { voice, rate: draft.voice.rate ?? undefined, text: (scenes[0]?.text || draft.title || '').slice(0, 200) || undefined })
    setSampling(false)
    if (!r.ok) return toast.error(r.error)
    if (!r.data.audio) return toast.error('Ses örneği alınamadı')
    void audioFromData(r.data.audio).audio.play().catch(() => toast.error('Tarayıcı sesi çalamadı'))
  }

  const open = useCallback((proj: StoryProject | null) => {
    setP(proj)
    setDraft(proj ? { title: proj.title, topic: proj.topic, script: proj.script, caption: proj.caption, style: proj.style, seriesLabel: proj.seriesLabel, rights: proj.rights, format: proj.format ?? 'vertical', targetMin: proj.targetMin ?? 1, voice: proj.voice ?? { name: null, rate: null }, music: proj.music ?? 'none', musicTrackId: proj.musicTrackId ?? null, sfx: proj.sfx ?? false, characterIds: proj.characterIds ?? [], imageMode: proj.imageMode ?? 'ucretsiz', motion: proj.motion ?? 'otomatik' } : { ...emptyDraft, characterIds: urlCharacters() })
    setScenes(proj?.scenes ?? [])
    setSel(proj?.scenes[0]?.id ?? null)
    setDirty(false)
    setMetaDirty(false)
    setConflict(false)
    setLeft(proj ? (proj.scenes.length ? 'media' : 'media') : 'settings')
  }, [])

  const apply = useCallback((proj: StoryProject | null | undefined, keepScenes = false) => {
    if (!proj) return
    setP(proj)
    if (!keepScenes) {
      setScenes(proj.scenes)
      setDirty(false)
      setSel((s) => (s && proj.scenes.some((x) => x.id === s) ? s : (proj.scenes[0]?.id ?? null)))
    }
    setList((l) => (l ? [proj, ...l.filter((x) => x.id !== proj.id)] : [proj]))
  }, [])

  const reload = useCallback(
    async (id: string, keepScenes = false) => {
      const r = await reelsCall<{ project: StoryProject }>('GET', `${API}/${id}`)
      if (r.ok) apply(r.data.project, keepScenes)
    },
    [apply],
  )

  const setD = (patch: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...patch }))
    setMetaDirty(true)
  }
  /** GÖREV 46: a video type brings its own narrator, music and effects (all still changeable). */
  const changeStyle = (style: StoryStyle) => {
    const d = STYLE_THEME[style].defaults
    // HASSAS-VIDEO: ağır haberde (ölüm / ağır şiddet) müzik ve efekt kapalı, tempo sakin kalır
    const grave = p?.gravity === 'agir'
    // depo parçası seçiliyse tür değişince de kalır; ağır haberde müzikle birlikte düşer
    setD(d ? { style, music: grave ? 'none' : d.music, ...(grave ? { musicTrackId: null } : {}), sfx: grave ? false : d.sfx, voice: { name: d.voice, rate: grave ? 1.0 : d.rate } } : { style })
    if (d) toast.success(grave ? `${STYLE_THEME[style].label}: ses bu türe göre ayarlandı; ağır haber olduğu için müzik ve efekt kapalı kaldı` : `${STYLE_THEME[style].label}: ses, müzik ve efektler bu türe göre ayarlandı`)
  }

  // ── save ───────────────────────────────────────────────────────────────────
  const session = useRef('')
  const seq = useRef(0)
  /** Kayıt, açık projenin görülen sürümünü taşır; başka pencere araya girdiyse sunucu 409 döner. */
  const guard = (proj: StoryProject) => ({ baseRev: revOf(proj), editSession: (session.current ||= newEditSession()), editSeq: ++seq.current })
  const [conflict, setConflict] = useState(false)
  const saveMeta = async (): Promise<StoryProject | null> => {
    setBusy('meta')
    const r = p ? await reelsCall<{ project: StoryProject }>('POST', `${API}/${p.id}`, { ...draft, ...guard(p) }) : await reelsCall<{ project: StoryProject }>('POST', API, draft)
    setBusy(null)
    if (!r.ok) {
      if (r.status === 409) setConflict(true)
      toast.error(r.error)
      return null
    }
    apply(r.data.project, dirty)
    setDraft((d) => ({ ...d, title: r.data.project.title, seriesLabel: r.data.project.seriesLabel }))
    setMetaDirty(false)
    if (!p) {
      toast.success('Proje oluşturuldu — şimdi görüntülerinizi ekleyin, sonra «AI ile planla»')
      setLeft('media')
    }
    return r.data.project
  }

  const saveScenes = async (at: StoryProject | null = p): Promise<boolean> => {
    if (!p || !at) return false
    setBusy('scenes')
    const r = await reelsCall<{ project: StoryProject }>('POST', `${API}/${p.id}`, { scenes, ...guard(at) })
    setBusy(null)
    if (!r.ok) {
      if (r.status === 409) setConflict(true)
      toast.error(r.error)
      return false
    }
    apply(r.data.project)
    return true
  }

  /** Çakışmada: sunucudaki güncel proje açılır, buradaki kaydedilmemiş değişiklikler bırakılır. */
  const reopen = async () => {
    if (!p) return
    const r = await reelsCall<{ project: StoryProject }>('GET', `${API}/${p.id}`)
    if (r.ok) open(r.data.project)
    else toast.error(r.error)
  }

  const saveAll = async (): Promise<boolean> => {
    if (metaDirty || !p) {
      const saved = await saveMeta()
      if (!saved) return false
      if (dirty) return saveScenes(saved)
      return true
    }
    if (dirty) return saveScenes()
    return true
  }

  // ── media ──────────────────────────────────────────────────────────────────
  const watchDescribe = async (id: string, job: { jobId: string } | null | undefined) => {
    if (!job?.jobId) return
    for (let i = 0; i < 40; i++) {
      await new Promise((res) => setTimeout(res, i < 5 ? 3000 : 8000))
      const r = await reelsCall<{ job: { status: string } }>('GET', `${API}/${id}/assets?job=${encodeURIComponent(job.jobId)}`)
      if (!r.ok || r.data.job.status !== 'running') break
    }
    await reload(id, true)
  }

  const uploadImages = async (files: FileList | File[] | null) => {
    if (!files || !('length' in files) || !files.length) return
    let proj = p
    if (!proj) {
      proj = await saveMeta()
      if (!proj) return
    }
    const uid = auth.currentUser?.uid
    if (!uid) return toast.error('Oturum bulunamadı; sayfayı yenileyin')
    const arr = Array.from(files)
    const vids = arr.filter((f) => f.type.startsWith('video/') || /\.(mp4|mov|m4v|webm)$/i.test(f.name))
    // HABERDEN-VIDEO: device videos go to the Video Kütüphanesi first, then into the project
    for (const file of vids) {
      if (file.size > 200 * 1024 * 1024) {
        toast.error(`${file.name}: 200 MB sınırını aşıyor`)
        continue
      }
      setUploads((u) => ({ ...u, [file.name]: 0 }))
      try {
        const v = await uploadVideoToLibrary(file)
        if (!v) toast(`${file.name} kütüphanede zaten var — «Video ekle» listesinden seçin`, { icon: 'ℹ️' })
        else {
          const r = await reelsCall<{ project: StoryProject; job: { jobId: string } }>('POST', `${API}/${proj!.id}/assets`, { action: 'add', kind: 'video', videoItemId: v.id })
          if (!r.ok) toast.error(`${file.name}: ${r.error}`)
          else {
            apply(r.data.project, true)
            void watchDescribe(proj!.id, r.data.job)
          }
        }
      } catch (e) {
        toast.error(`${file.name}: ${e instanceof Error ? e.message.slice(0, 100) : 'yüklenemedi'}`)
      } finally {
        setUploads((u) => {
          const n = { ...u }
          delete n[file.name]
          return n
        })
      }
    }
    const imgs = arr.filter((f) => f.type.startsWith('image/'))
    // two at a time: quick, without saturating the editor's connection
    let next = 0
    const worker = async () => {
      while (next < imgs.length) {
        const file = imgs[next++]
        if (file.size > 50 * 1024 * 1024) {
          toast.error(`${file.name}: 50 MB sınırını aşıyor`)
          continue
        }
        const name = `${Date.now()}_${file.name.replace(/[^A-Za-z0-9._-]/g, '_')}`.slice(0, 120)
        const path = `news-images/${uid}/story/${proj!.id}/${name}`
        try {
          const task = uploadBytesResumable(storageRef(storage, path), file, { contentType: file.type })
          await new Promise<void>((resolve, reject) =>
            task.on('state_changed', (s) => setUploads((u) => ({ ...u, [file.name]: Math.round((s.bytesTransferred / s.totalBytes) * 100) })), reject, () => resolve()),
          )
          const previewUrl = await getDownloadURL(task.snapshot.ref)
          const r = await reelsCall<{ project: StoryProject; job: { jobId: string } }>('POST', `${API}/${proj!.id}/assets`, { action: 'add', kind: 'image', storagePath: path, previewUrl, name: file.name })
          if (!r.ok) toast.error(`${file.name}: ${r.error}`)
          else {
            apply(r.data.project, true)
            void watchDescribe(proj!.id, r.data.job)
          }
        } catch (e) {
          toast.error(`${file.name}: yüklenemedi (${e instanceof Error ? e.message.slice(0, 80) : 'hata'})`)
        } finally {
          setUploads((u) => {
            const n = { ...u }
            delete n[file.name]
            return n
          })
        }
      }
    }
    await Promise.all([worker(), worker()])
  }

  const addVideo = async (v: { id: string; title: string } | null) => {
    if (!v) return
    let proj = p
    if (!proj) {
      proj = await saveMeta()
      if (!proj) return
    }
    const r = await reelsCall<{ project: StoryProject; job: { jobId: string } }>('POST', `${API}/${proj.id}/assets`, { action: 'add', kind: 'video', videoItemId: v.id })
    if (!r.ok) return toast.error(r.error)
    apply(r.data.project, true)
    toast.success('Video eklendi; AI izliyor…')
    void watchDescribe(proj.id, r.data.job)
  }

  // ── HABERDEN-VIDEO: any news item → a project ready to render ──────────────
  const [newsQ, setNewsQ] = useState('')
  const [newsHits, setNewsHits] = useState<NewsHit[] | null>(null)
  const searchNews = async (q: string) => {
    const r = await reelsCall<{ items: NewsHit[] }>('GET', `/api/admin/social/reels/news?q=${encodeURIComponent(q)}`)
    setNewsHits(r.ok ? r.data.items.slice(0, 20) : [])
    if (!r.ok) toast.error(r.error)
  }
  const fromNews = async (newsId: string, styleOverride?: StoryStyle | null, shape?: { format?: StoryFormat; targetMin?: TargetMin }) => {
    if ((dirty || metaDirty) && !(await ask({
      prompt: 'Kaydedilmemiş değişiklikler var. Haberden yeni proje açılsın mı?',
      title: 'Haberden yeni proje açılsın mı?',
      text: 'Bu projedeki kaydedilmemiş değişiklikler kaybolur.',
      action: 'Yeni proje aç',
      danger: true,
    }))) return
    setBusy('news')
    setProgress({ text: 'Haber alınıyor (metin, fotoğraflar, video)…', pct: null })
    try {
      const st = styleOverride ?? draft.style
      const def = styleOverride ? STYLE_THEME[styleOverride].defaults : null
      const r = await reelsCall<{ project: StoryProject }>('POST', API, {
        fromNewsId: newsId,
        style: st,
        format: shape?.format ?? draft.format,
        targetMin: shape?.targetMin ?? draft.targetMin,
        voice: def ? { name: def.voice, rate: def.rate } : draft.voice,
        music: def ? def.music : draft.music,
        sfx: def ? def.sfx : draft.sfx,
        seriesLabel: draft.seriesLabel,
      })
      if (!r.ok) return toast.error(r.error)
      const proj = r.data.project
      open(proj)
      apply(proj)
      if (proj.gravity === 'agir') toast('Hassas haber: video kurallara göre hazırlanıyor — nötr dil, yöntem ve olay yeri anlatılmaz, müzik ve efekt kapalı, sakin tempo, «SON DAKİKA» etiketi yok', { icon: 'ℹ️', duration: 8000 })
      // AI looks at every photo / the video, then writes the narration and matches the visuals
      setProgress({ text: `AI haberin ${proj.assets.length} görüntüsünü inceliyor…`, pct: null })
      const jobs = await Promise.all(
        proj.assets.map((a) => reelsCall<{ job: { jobId: string } }>('POST', `${API}/${proj.id}/assets`, { action: 'describe', assetId: a.id }).then((x) => (x.ok ? x.data.job : null))),
      )
      for (let i = 0; i < 30 && jobs.some(Boolean); i++) {
        await new Promise((res) => setTimeout(res, i < 4 ? 3000 : 6000))
        const st = await Promise.all(jobs.map((j) => (j ? reelsCall<{ job: { status: string } }>('GET', `${API}/${proj.id}/assets?job=${encodeURIComponent(j.jobId)}`).then((x) => (x.ok ? x.data.job.status : 'failed')) : Promise.resolve('done'))))
        if (st.every((x) => x !== 'running')) break
      }
      setProgress({ text: 'AI editör anlatımı ve sahneleri hazırlıyor…', pct: null })
      const pl = await runReelJob(`${API}/${proj.id}/plan`, {}, (ms) => setProgress({ text: `AI editör çalışıyor… ${Math.round(ms / 1000)} sn`, pct: null }))
      if (!pl.ok) {
        await reload(proj.id)
        return toast.error(`Haber yüklendi; plan hazırlanamadı: ${pl.error}. «AI ile planla» ile tekrar deneyin.`)
      }
      const res = pl.job.result as { project?: StoryProject; note?: string | null }
      if (res.project) {
        open(res.project)
        apply(res.project)
      }
      setLeft('media')
      toast.success('Haberden video hazır — sahneleri kontrol edip «Videoyu üret»e basın', { duration: 6000 })
    } finally {
      setBusy(null)
      setProgress(null)
    }
  }
  const consumedNews = useRef<string | null>(null)
  useEffect(() => {
    if (!initialNewsId || consumedNews.current === initialNewsId || list === null) return
    consumedNews.current = initialNewsId
    onNewsConsumed?.()
    void fromNews(initialNewsId, initialStyle)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialNewsId, list])

  const removeAsset = async (assetId: string) => {
    if (!p) return
    const back = `Kullanan sahneler ${allowsAiImages(draft) ? 'AI çizimine' : 'metin kartına'} döner.`
    if (!(await ask({ prompt: `Bu görüntü projeden çıkarılsın mı? ${back}`, title: 'Görüntü projeden çıkarılsın mı?', text: back, action: 'Çıkar', danger: true }))) return
    const r = await reelsCall<{ project: StoryProject }>('POST', `${API}/${p.id}/assets`, { action: 'remove', assetId })
    if (!r.ok) return toast.error(r.error)
    apply(r.data.project)
  }

  const redescribe = async (assetId: string) => {
    if (!p) return
    const r = await reelsCall<{ job: { jobId: string } }>('POST', `${API}/${p.id}/assets`, { action: 'describe', assetId })
    if (!r.ok) return toast.error(r.error)
    void watchDescribe(p.id, r.data.job)
  }

  // ── scenes ─────────────────────────────────────────────────────────────────
  const plan = async () => {
    if (!p) return
    if (scenes.length && !(await ask({
      prompt: 'AI sahneleri yeniden planlayacak; mevcut sahne listesi değişir. Devam edilsin mi?',
      title: 'Sahneler yeniden planlansın mı?',
      text: 'AI anlatımı ve sahneleri baştan kurar; mevcut sahne listesi değişir.',
      action: 'Yeniden planla',
    }))) return
    if (!(await saveAll())) return
    setBusy('plan')
    setProgress({ text: 'AI editör sahneleri hazırlıyor…', pct: null })
    const r = await runReelJob(`${API}/${p.id}/plan`, {}, (ms) => setProgress({ text: `AI editör çalışıyor… ${Math.round(ms / 1000)} sn${draft.targetMin > 1 ? ' (uzun anlatım 1–3 dk sürebilir)' : ''}`, pct: null }))
    setBusy(null)
    setProgress(null)
    if (!r.ok) return toast.error(r.error)
    const res = r.job.result as { project?: StoryProject; note?: string | null }
    apply(res.project ?? null)
    // long videos: the AI-written script is now visible / editable in «Proje»
    if (res.project) setDraft((d) => ({ ...d, script: res.project!.script, title: res.project!.title, caption: res.project!.caption }))
    if (res.note) toast(res.note, { icon: 'ℹ️' })
    else toast.success(draft.targetMin > 1 ? 'Sahneler hazır — «Çekim listesi»nde hangi görüntülerin eksik olduğunu görün' : 'Sahneler hazır — kontrol edin, istediğinizi değiştirin')
    if (draft.targetMin > 1) setLeft('shots')
  }

  const patchScene = (id: string, fn: (s: StoryScene) => StoryScene) => {
    setScenes((xs) => xs.map((s) => (s.id === id ? fn(s) : s)))
    setDirty(true)
  }
  const assignAsset = (sceneId: string, assetId: string) => patchScene(sceneId, (x) => ({ ...x, visual: { kind: 'asset', assetId, offsetMs: 0 } }))
  const setVisualKind = (s: StoryScene, value: string) => {
    if (value === 'ai') patchScene(s.id, (x) => ({ ...x, keepAudio: false, visual: x.visual.kind === 'ai' ? x.visual : { kind: 'ai', prompt: x.text, imagePath: null, imageUrl: null, imageKey: null, error: null } }))
    else if (value === 'card') patchScene(s.id, (x) => ({ ...x, keepAudio: false, visual: { kind: 'card' } }))
    else assignAsset(s.id, value)
  }
  const moveScene = (fromId: string, toId: string) => {
    if (fromId === toId) return
    setScenes((xs) => {
      const a = xs.findIndex((x) => x.id === fromId)
      const b = xs.findIndex((x) => x.id === toId)
      if (a < 0 || b < 0) return xs
      const n = [...xs]
      const [m] = n.splice(a, 1)
      n.splice(b, 0, m)
      return n
    })
    setDirty(true)
  }
  const nudge = (id: string, d: -1 | 1) => {
    setScenes((xs) => {
      const i = xs.findIndex((x) => x.id === id)
      const j = i + d
      if (i < 0 || j < 0 || j >= xs.length) return xs
      const n = [...xs]
      ;[n[i], n[j]] = [n[j], n[i]]
      return n
    })
    setDirty(true)
  }
  const addScene = () => {
    const after = scenes.findIndex((x) => x.id === sel)
    const s: StoryScene = {
      id: newId(),
      text: 'Yeni sahne metni.',
      highlights: [],
      label: null,
      keepAudio: false,
      reason: null,
      need: allowsAiImages(draft) ? null : 'Bu cümleyi anlatan bir fotoğraf ya da kısa video ekleyin',
      visual: allowsAiImages(draft) ? { kind: 'ai', prompt: '', imagePath: null, imageUrl: null, imageKey: null, error: null } : { kind: 'card' },
    }
    setScenes((xs) => {
      const n = [...xs]
      n.splice(after < 0 ? n.length : after + 1, 0, s)
      return n
    })
    setSel(s.id)
    setDirty(true)
  }
  const deleteScene = (id: string) => {
    const i = scenes.findIndex((x) => x.id === id)
    setScenes((xs) => xs.filter((x) => x.id !== id))
    setSel(scenes[i + 1]?.id ?? scenes[i - 1]?.id ?? null)
    setDirty(true)
  }

  // ── production ─────────────────────────────────────────────────────────────
  const live: StoryProject | null = p ? { ...p, scenes, format: draft.format, targetMin: draft.targetMin, style: draft.style } : null
  const missing = live ? missingImages(live) : []
  const problem = live ? renderProblem(live) : null
  const fresh = !!(p && !dirty && !metaDirty && p.render.status === 'ready' && p.render.key === renderKeyFor({ ...p, scenes }))

  const makeImages = async (sceneId?: string) => {
    if (!p) return
    if (!(await saveAll())) return
    const n = sceneId ? 1 : missing.length
    if (usage) {
      const est = `tahmini ${(n * usage.price).toFixed(2)} $; bu ay ${usage.usd.toFixed(2)} / ${usage.budget} $`
      if (!(await ask({ prompt: `${n} çizim üretilecek (${est}). Devam?`, title: `${n} çizim üretilsin mi?`, text: `Ücretli olabilir: ${est}.`, action: 'Çizimleri üret' }))) return
    }
    setBusy('images')
    setProgress({ text: 'Çizimler üretiliyor…', pct: null })
    const r = await runReelJob(`${API}/${p.id}/images`, sceneId ? { sceneId } : {}, (ms) => setProgress({ text: `Çizimler üretiliyor… ${Math.round(ms / 1000)} sn`, pct: null }))
    setBusy(null)
    setProgress(null)
    await loadList()
    if (!r.ok) {
      await reload(p.id)
      return toast.error(r.error)
    }
    const res = r.job.result as { made?: number; failed?: number; errors?: string[]; project?: StoryProject; note?: string } | null
    if (res?.project) apply(res.project)
    else await reload(p.id)
    if (res?.failed) toast.error(`${res.made ?? 0} çizim üretildi, ${res.failed} başarısız: ${res.errors?.[0] ?? ''}`)
    else toast.success(res?.note ?? `${res?.made ?? 0} çizim üretildi`)
  }

  /** HAREKETLENDİR: sahnenin görselinden (dudak senkronlu) klip — ücretli, onaylı. */
  const [animating, setAnimating] = useState<string | null>(null)
  const animate = async (sceneId: string, draftMode: boolean) => {
    if (!p) return
    const sc = scenes.find((x) => x.id === sceneId)
    if (!sc) return
    const sec = Math.min(20, Math.max(1, Math.ceil([...sc.text].length / 14.5)))
    const per = draftMode ? animUsage?.draftPerSec ?? 0.005 : animUsage?.perSec ?? 0.02
    const est = `~${sec} sn, tahmini ${(sec * per).toFixed(3)} $ (Cloudflare kredisinden)`
    const quality = draftMode ? 'taslak kalitede' : '720p'
    if (!(await ask({ prompt: `Bu sahne ${quality} hareketlendirilecek: ${est}. Devam?`, title: 'Sahne hareketlendirilsin mi?', text: `Ücretlidir. Sahne ${quality} hareketlendirilir: ${est}.`, action: 'Hareketlendir' }))) return
    if (!(await saveAll())) return
    setAnimating(sceneId)
    setProgress({ text: 'Sahne hareketlendiriliyor… (1–3 dk)', pct: null })
    const r = await runReelJob(`${API}/${p.id}/animate`, { sceneId, draft: draftMode }, (ms) => setProgress({ text: `Sahne hareketlendiriliyor… ${Math.round(ms / 1000)} sn`, pct: null }))
    setAnimating(null)
    setProgress(null)
    void loadList()
    if (!r.ok) return toast.error(r.error, { duration: 8000 })
    const res = r.job.result as { project?: StoryProject; saved?: boolean } | null
    if (res?.project) apply(res.project)
    toast.success(res?.saved === false ? 'Klip üretildi ama sahne bu arada değiştiği için bağlanmadı' : 'Sahne hareketlendirildi; videoyu yeniden üretin')
  }
  const pack = resolvePack({ motion: draft.motion, style: draft.style, gravity: p?.gravity ?? null })
  const autoMove = (i: number) => stillMoveFor(pack, i)
  const animValid = (s: StoryScene) => !!(p && validAnim({ ...p, style: draft.style, format: draft.format, characterIds: draft.characterIds, imageMode: draft.imageMode, voice: draft.voice }, s))

  /**
   * 1 min: one job. Longer: prepare (narration) → parts, two at a time (each its own server
   * function) → finish (join). The server keeps the progress, so pressing again resumes.
   */
  const render = async () => {
    if (!p) return
    if (!(await saveAll())) return
    // GÖREV 45: sections without a photo / video get their AI illustration first (monthly budget guarded);
    // anything the budget does not cover is rendered as a text card.
    if (missing.length && ai?.images) {
      setBusy('images')
      setProgress({ text: `Görüntüsü olmayan ${missing.length} bölüm için AI görsel üretiliyor…`, pct: null })
      const ir = await runReelJob(`${API}/${p.id}/images`, {}, (ms) => setProgress({ text: `AI görseller üretiliyor… ${Math.round(ms / 1000)} sn`, pct: null }))
      setBusy(null)
      if (!ir.ok) toast.error(`AI görsel: ${ir.error} — eksik bölümler metin kartı olacak`, { duration: 7000 })
      else {
        const res = ir.job.result as { made?: number; failed?: number; budgetStop?: boolean; errors?: string[]; project?: StoryProject } | null
        if (res?.project) apply(res.project)
        if (res?.failed) toast.error(`${res.failed} görsel üretilemedi${res.budgetStop ? ' (aylık bütçe doldu)' : ''}; o bölümler metin kartı olacak`, { duration: 7000 })
      }
    }
    const url = `${API}/${p.id}/render`
    setBusy('render')
    const t0 = Date.now()
    const el = () => fmt((Date.now() - t0) / 1000)
    try {
      if (draft.targetMin === 1) {
        setProgress({ text: 'Video hazırlanıyor (seslendirme, sahneler, altyazı)…', pct: null })
        const r = await runReelJob(url, {}, () => setProgress({ text: `Video hazırlanıyor… ${el()} (genelde 2–5 dk)`, pct: null }))
        if (!r.ok) throw new Error(r.error)
        const res = r.job.result as { project?: StoryProject; stored?: boolean } | null
        if (res?.project) apply(res.project)
        else await reload(p.id)
        toast.success(res?.stored === false ? 'Video üretildi ama bu sırada proje değişti; yeniden üretin' : 'Video hazır')
        return
      }
      for (let round = 0; round < 12; round++) {
        setProgress({ text: `Durum kontrol ediliyor… ${el()}`, pct: null })
        const r = await runReelJob(url, {}, () => setProgress({ text: round === 0 ? `Seslendirme hazırlanıyor (bütün sahneler)… ${el()}` : `Parçalar birleştiriliyor… ${el()}`, pct: round === 0 ? 4 : 96 }))
        if (!r.ok) throw new Error(r.error)
        const res = r.job.result as { project?: StoryProject; phase?: string; missing?: number[]; total?: number; done?: number; stored?: boolean; reused?: boolean } | null
        if (res?.project && (res.reused || res.project.render.status === 'ready')) {
          apply(res.project)
          toast.success(res.stored === false ? 'Video üretildi ama bu sırada proje değişti; yeniden üretin' : 'Video hazır')
          return
        }
        if (res?.phase === 'parts' && res.missing?.length) {
          const total = res.total ?? res.missing.length
          let done = res.done ?? 0
          const queue = [...res.missing]
          const errors: string[] = []
          const tick = () => setProgress({ text: `Parçalar üretiliyor: ${done} / ${total} hazır · ${el()} (aynı anda 2 parça)`, pct: 6 + (88 * done) / total })
          tick()
          const worker = async () => {
            while (queue.length) {
              const k = queue.shift()!
              const pr = await runReelJob(url, { part: k }, tick)
              if (!pr.ok) errors.push(`Parça ${k + 1}: ${pr.error}`)
              else done++
              tick()
            }
          }
          await Promise.all([worker(), worker()])
          if (errors.length) throw new Error(`${errors.length} parça üretilemedi — «Videoyu üret» ile kaldığı yerden devam edin. ${errors[0]}`)
        }
      }
      throw new Error('Video tamamlanamadı; «Videoyu üret» ile kaldığı yerden devam edin')
    } catch (e) {
      await reload(p.id)
      toast.error(e instanceof Error ? e.message : 'Video üretilemedi', { duration: 8000 })
    } finally {
      setBusy(null)
      setProgress(null)
    }
  }

  // ── share ──────────────────────────────────────────────────────────────────
  const [shareFmt, setShareFmt] = useState<MediaShareFormat>('reel')
  const [accounts, setAccounts] = useState<ShareAccount[] | null>(null)
  const [caption, setCaption] = useState('')
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [rows, setRows] = useState<ShareRow[]>([])
  useEffect(() => {
    if (!p || !fresh) {
      setAccounts(null)
      return
    }
    void reelsCall<{ accounts: ShareAccount[]; caption: string }>('GET', `${API}/${p.id}/share?format=${shareFmt}`).then((r) => {
      if (r.ok) {
        setAccounts(r.data.accounts)
        setCaption(r.data.caption)
      } else setAccounts([])
    })
  }, [p, fresh, shareFmt])

  const share = async () => {
    if (!p || !accounts) return
    const targets = accounts.filter((a) => picked.has(a.accountId) && a.selectable)
    if (!targets.length) return toast.error('Hesap seçin')
    const names = targets.slice(0, 8).map((a) => a.displayName).join(', ') + (targets.length > 8 ? ` ve ${targets.length - 8} hesap daha` : '')
    if (!(await ask({ prompt: `${targets.length} hesapta yayımlanacak. Onaylıyor musunuz?`, title: `${targets.length} hesapta yayımlansın mı?`, text: `Bu gerçek bir paylaşımdır: ${names}.`, action: 'Onayla ve paylaş' }))) return
    setRows(targets.map((a) => ({ accountId: a.accountId, label: `${a.displayName} (${a.platform})`, state: 'sending', text: 'Gönderiliyor…' })))
    for (const a of targets) {
      const r = await runReelJob(`${API}/${p.id}/share`, { accountId: a.accountId, format: shareFmt })
      const res = r.ok ? ((r.job.result as { result?: { success?: boolean; code?: string; error?: string; ledgerStatus?: string; platformId?: string } } | null)?.result ?? null) : null
      const state: ShareRow['state'] = !r.ok ? 'failed' : res?.success ? 'ok' : res?.ledgerStatus === 'uncertain' ? 'uncertain' : 'failed'
      const text = !r.ok
        ? r.error
        : res?.success
          ? `yayımlandı${res.platformId ? ` · ${res.platformId}` : ''}`
          : res?.code === 'already_published'
            ? 'zaten paylaşılmış — tekrar gönderilmedi'
            : res?.ledgerStatus === 'uncertain'
              ? 'sonuç belirsiz — platformda kontrol edin; otomatik tekrar yok'
              : (r.job.error ?? res?.error ?? 'başarısız')
      setRows((xs) => xs.map((x) => (x.accountId === a.accountId ? { ...x, state, text } : x)))
    }
  }

  // ── derived view data ──────────────────────────────────────────────────────
  const timing = useMemo(() => {
    let t = 0
    return scenes.map((s) => {
      const len = sceneLen(s)
      const start = t
      t += len
      return { start, len }
    })
  }, [scenes])
  const total = estimateSeconds(scenes)
  const maxSec = MAX_SECONDS[draft.targetMin]
  const selIdx = scenes.findIndex((s) => s.id === sel)
  const cur = selIdx >= 0 ? scenes[selIdx] : null
  const assetOf = (v: SceneVisual): StoryAsset | undefined => (v.kind === 'asset' ? p?.assets.find((a) => a.id === v.assetId) : undefined)
  const thumbOf = (v: SceneVisual): string | null => (v.kind === 'ai' ? v.imageUrl : v.kind === 'asset' ? (assetOf(v)?.previewUrl ?? null) : null)
  const useCount = useMemo(() => {
    const m = new Map<string, number>()
    for (const s of scenes) if (s.visual.kind === 'asset') m.set(s.visual.assetId, (m.get(s.visual.assetId) ?? 0) + 1)
    return m
  }, [scenes])
  const shots = shotList({ scenes })
  const covered = scenes.length ? scenes.filter((s) => s.visual.kind === 'asset').length / scenes.length : 0
  const F = FRAMES[draft.format]
  const vertical = draft.format === 'vertical'
  const th = STYLE_THEME[draft.style]
  const pxPerSec = (draft.targetMin === 1 ? 22 : draft.targetMin === 3 ? 12 : draft.targetMin === 5 ? 8 : 5) * zoom

  const changeTarget = async (t: TargetMin) => {
    if (t > 1 && scenes.some((s) => s.visual.kind === 'ai')) {
      if (!(await ask({
        prompt: `${t} dakikalık videoda AI çizimi kullanılmaz (maliyet yok). Çizimli sahneler metin kartına dönsün mü? (Sonra kendi görüntünüzü atayabilirsiniz.)`,
        title: `Hedef süre ${t} dakika olsun mu?`,
        text: 'Bu sürede AI çizimi kullanılmaz. Çizimli sahneler metin kartına döner; sonra kendi görüntünüzü atayabilirsiniz.',
        action: 'Süreyi değiştir',
      }))) return
      setScenes((xs) => xs.map((s) => (s.visual.kind === 'ai' ? { ...s, visual: { kind: 'card' }, need: s.need || 'Bu cümleyi anlatan bir fotoğraf ya da kısa video ekleyin' } : s)))
      setDirty(true)
    }
    setD({ targetMin: t })
  }

  return { conflict, reopen, animUsage, animate, animating, pack, autoMove, animValid, cast, list, setList, ai, setAi, usage, setUsage, p, setP, draft, setDraft, metaDirty, setMetaDirty, scenes, setScenes, dirty, setDirty, sel, setSel, busy, setBusy, progress, setProgress, uploads, setUploads, left, setLeft, dropHot, setDropHot, drag, setDrag, zoom, setZoom, fileRef, loadList, voices, setVoices, studioVoice, setStudioVoice, sampling, setSampling, playSample, open, apply, reload, setD, changeStyle, saveMeta, saveScenes, saveAll, watchDescribe, uploadImages, addVideo, newsQ, setNewsQ, newsHits, setNewsHits, searchNews, fromNews, consumedNews, removeAsset, redescribe, plan, patchScene, assignAsset, setVisualKind, moveScene, nudge, addScene, deleteScene, live, missing, problem, fresh, makeImages, render, shareFmt, setShareFmt, accounts, setAccounts, caption, setCaption, picked, setPicked, rows, setRows, share, timing, total, maxSec, selIdx, cur, assetOf, thumbOf, useCount, shots, covered, F, vertical, th, pxPerSec, changeTarget }
}

export type StoryStudio = ReturnType<typeof useStoryStudio>

type StoryStudioProps = { initialNewsId?: string | null; initialStyle?: StoryStyle | null; onNewsConsumed?: () => void }

/** V2 kabuğunda projeler listelenir ve düzenleme yeni «Metinden video» ekranında açılır; haber projesi burada kendiliğinden üretilmez. */
export function StoryStudioPro(props: StoryStudioProps = {}) {
  const { active: shell } = useStudioShell()
  return shell ? <StoryTabV2 newsId={props.initialNewsId ?? null} style={props.initialStyle ?? null} onClearNews={() => props.onNewsConsumed?.()} /> : <StoryStudioClassic {...props} />
}

function StoryStudioClassic(props: StoryStudioProps) {
  const { animUsage, animate, animating, pack, autoMove, animValid, cast, list, setList, ai, setAi, usage, setUsage, p, setP, draft, setDraft, metaDirty, setMetaDirty, scenes, setScenes, dirty, setDirty, sel, setSel, busy, setBusy, progress, setProgress, uploads, setUploads, left, setLeft, dropHot, setDropHot, drag, setDrag, zoom, setZoom, fileRef, loadList, voices, setVoices, studioVoice, setStudioVoice, sampling, setSampling, playSample, open, apply, reload, setD, changeStyle, saveMeta, saveScenes, saveAll, watchDescribe, uploadImages, addVideo, newsQ, setNewsQ, newsHits, setNewsHits, searchNews, fromNews, consumedNews, removeAsset, redescribe, plan, patchScene, assignAsset, setVisualKind, moveScene, nudge, addScene, deleteScene, live, missing, problem, fresh, makeImages, render, shareFmt, setShareFmt, accounts, setAccounts, caption, setCaption, picked, setPicked, rows, setRows, share, timing, total, maxSec, selIdx, cur, assetOf, thumbOf, useCount, shots, covered, F, vertical, th, pxPerSec, changeTarget } = useStoryStudio(props)
  // ── render ─────────────────────────────────────────────────────────────────
  return (
    <div className="flex w-full min-w-0 flex-col gap-3 rounded-3xl bg-[rgb(var(--color-bg))] p-3 text-[rgb(var(--color-text))]">
      {/* ── top bar ── */}
      <header className={cn(panel, 'flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5')}>
        <div className="flex items-center gap-2">
          <Clapperboard className="h-5 w-5 text-red-500" />
          <span className="text-sm font-black tracking-tight">Video Stüdyosu</span>
        </div>
        <select
          value={p?.id ?? ''}
          onChange={(e) => open((list ?? []).find((x) => x.id === e.target.value) ?? null)}
          className="max-w-[220px] rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-2 py-1.5 text-xs"
          aria-label="Proje"
        >
          <option value="">＋ Yeni proje</option>
          {(list ?? []).map((x) => (
            <option key={x.id} value={x.id}>
              {x.title.slice(0, 40)} · {x.targetMin ?? 1} dk {x.format === 'horizontal' ? 'yatay' : 'dikey'}
            </option>
          ))}
        </select>
        <input value={draft.title} onChange={(e) => setD({ title: e.target.value })} maxLength={120} placeholder="Video başlığı" className="min-w-[180px] flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm font-bold hover:border-white/10 focus:border-red-500 focus:outline-none" />

        <div className="flex items-center gap-1 rounded-lg bg-[rgb(var(--color-bg))] p-1" role="group" aria-label="Biçim">
          <button type="button" className={chip(vertical)} onClick={() => setD({ format: 'vertical' })} title="Reels, TikTok, Shorts">
            <Smartphone className="mr-1 inline h-3.5 w-3.5" />
            Dikey 9:16
          </button>
          <button type="button" className={chip(!vertical)} onClick={() => setD({ format: 'horizontal' })} title="YouTube">
            <Monitor className="mr-1 inline h-3.5 w-3.5" />
            Yatay 16:9
          </button>
        </div>
        <div className="flex items-center gap-1 rounded-lg bg-[rgb(var(--color-bg))] p-1" role="group" aria-label="Süre">
          {TARGET_MINUTES.map((t) => (
            <button key={t} type="button" className={chip(draft.targetMin === t)} onClick={() => void changeTarget(t)}>
              {t} dk
            </button>
          ))}
        </div>
        <select value={draft.style} onChange={(e) => changeStyle(e.target.value as StoryStyle)} className="rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-2 py-1.5 text-xs font-bold" aria-label="Video türü" title={th.hint}>
          <optgroup label="Video türü (hareketli başlık, ses, müzik)">
            {STORY_STYLES.filter((s) => STYLE_THEME[s].genre).map((s) => (
              <option key={s} value={s}>
                🎬 {STYLE_THEME[s].label}
              </option>
            ))}
          </optgroup>
          <optgroup label="Sade çizim görünümü">
            {STORY_STYLES.filter((s) => !STYLE_THEME[s].genre).map((s) => (
              <option key={s} value={s}>
                {STYLE_THEME[s].label}
              </option>
            ))}
          </optgroup>
        </select>
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1" role="group" aria-label="Seslendirme">
          <select
            value={draft.voice.name ?? ''}
            onChange={(e) => setD({ voice: { ...draft.voice, name: e.target.value || null } })}
            className="max-w-[230px] rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-2 py-1.5 text-xs"
            aria-label="Spiker sesi"
            title="Seslendirme sesi (★ = profesyonel HD)"
          >
            <option value="">Stüdyo varsayılanı{studioVoice ? ` (${studioVoice.replace('tr-TR-', '')})` : ''}</option>
            {voices.map((v) => (
              <option key={v.name} value={v.name}>
                {voiceLabel(v)}
              </option>
            ))}
          </select>
          <select value={String(draft.voice.rate ?? '')} onChange={(e) => setD({ voice: { ...draft.voice, rate: e.target.value ? Number(e.target.value) : null } })} className="rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-1 py-1.5 text-xs" aria-label="Konuşma hızı">
            <option value="">Hız</option>
            {[0.9, 1, 1.05, 1.1, 1.15, 1.2].map((r) => (
              <option key={r} value={r}>
                {r.toFixed(2)}×
              </option>
            ))}
          </select>
          <button type="button" onClick={() => void playSample()} disabled={sampling} className="rounded-lg bg-[rgb(var(--color-surface))] px-2 py-1.5 text-xs hover:bg-[rgb(var(--color-surface))]" title="Sesi dinle">
            {sampling ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : '▶'}
          </button>
        </div>
        <select value={draft.music} onChange={(e) => setD({ music: e.target.value as StoryMusic })} className="rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-2 py-1.5 text-xs" aria-label="Müzik">
          {STORY_MUSIC.map((m) => (
            <option key={m} value={m}>
              ♫ {MUSIC_LABEL[m]}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1 text-xs" title="Sahne geçişlerinde ve başlık çıkışında ses efekti">
          <input type="checkbox" checked={draft.sfx} onChange={(e) => setD({ sfx: e.target.checked })} />
          Efektler
        </label>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {metaDirty || dirty || !p ? (
            <button type="button" onClick={() => void saveAll()} disabled={busy !== null} className={cn(btn, 'bg-[rgb(var(--color-surface))] hover:bg-[rgb(var(--color-surface))]')}>
              {busy === 'meta' || busy === 'scenes' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              {p ? 'Kaydet' : 'Projeyi oluştur'}
            </button>
          ) : (
            <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
              <Check className="mr-0.5 inline h-3 w-3" />
              kaydedildi
            </span>
          )}
          <button type="button" onClick={() => void plan()} disabled={busy !== null || !p} className={cn(btn, 'bg-violet-600 hover:bg-violet-500')}>
            {busy === 'plan' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />} AI ile planla
          </button>
          {allowsAiImages(draft) && missing.length ? (
            <button type="button" onClick={() => void makeImages()} disabled={busy !== null || !ai?.images} className={cn(btn, 'bg-fuchsia-700 hover:bg-fuchsia-600')}>
              {busy === 'images' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              {missing.length} çizim{usage ? ` (~${(missing.length * usage.price).toFixed(2)} $)` : ''}
            </button>
          ) : null}
          <button type="button" onClick={() => void render()} disabled={busy !== null || !p || !!problem} title={problem ?? undefined} className={cn(btn, 'bg-red-600 px-4 hover:bg-red-500')}>
            {busy === 'render' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Film className="h-3.5 w-3.5" />}
            {fresh ? 'Video güncel' : 'Videoyu üret'}
          </button>
        </div>
        {progress || problem ? (
          <div className="flex w-full items-center gap-3 text-[11px]">
            {progress ? (
              <>
                <div className="h-1.5 w-48 overflow-hidden rounded bg-[rgb(var(--color-surface))]">
                  <div className={cn('h-full bg-red-500 transition-all', progress.pct === null && 'w-1/3 animate-pulse')} style={progress.pct !== null ? { width: `${progress.pct}%` } : undefined} />
                </div>
                <span className="text-[rgb(var(--color-muted))]">{progress.text}</span>
              </>
            ) : null}
            {problem && !progress ? <span className="text-amber-700 dark:text-amber-400">⚠ {problem}</span> : null}
          </div>
        ) : null}
      </header>

      {/* ── main area ── */}
      <div className="grid min-h-0 grid-cols-1 gap-3 xl:grid-cols-[300px_minmax(0,1fr)_330px]">
        {/* LEFT: media bin / shot list / settings */}
        <aside className={cn(panel, 'flex min-h-[420px] flex-col overflow-hidden')}>
          <div className="flex border-b border-[rgb(var(--color-border))] text-xs font-bold">
            {(
              [
                ['media', 'Medya', Images],
                ['shots', `Çekim listesi${shots.length ? ` (${shots.length})` : ''}`, ClipboardList],
                ['settings', 'Proje', Settings2],
              ] as const
            ).map(([k, l, Icon]) => (
              <button key={k} type="button" onClick={() => setLeft(k)} className={cn('flex flex-1 items-center justify-center gap-1 px-2 py-2.5', left === k ? 'border-b-2 border-red-500 text-[rgb(var(--color-text))]' : 'text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]')}>
                <Icon className="h-3.5 w-3.5" />
                {l}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {left === 'media' ? (
              <div className="space-y-3">
                <input ref={fileRef} type="file" accept="image/*,video/mp4,video/quicktime,video/webm,video/x-m4v,.mp4,.mov,.webm,.m4v" multiple hidden onChange={(e) => void uploadImages(e.target.files).finally(() => { if (fileRef.current) fileRef.current.value = '' })} />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  onDragOver={(e) => {
                    if (e.dataTransfer.types.includes('Files')) {
                      e.preventDefault()
                      setDropHot(true)
                    }
                  }}
                  onDragLeave={() => setDropHot(false)}
                  onDrop={(e) => {
                    e.preventDefault()
                    setDropHot(false)
                    void uploadImages(e.dataTransfer.files)
                  }}
                  className={cn('flex w-full flex-col items-center gap-1 rounded-xl border-2 border-dashed px-3 py-5 text-center text-xs transition', dropHot ? 'border-red-500 bg-red-500/10' : 'border-[rgb(var(--color-border))] hover:border-zinc-400')}
                >
                  <Upload className="h-5 w-5 text-[rgb(var(--color-muted))]" />
                  <span className="font-bold">Fotoğraf veya video sürükleyin / bilgisayardan seçin</span>
                  <span className="text-[10px] text-[rgb(var(--color-muted))]">çoklu seçim · fotoğraf ≤ 50 MB · video ≤ 200 MB · AI her birini inceler</span>
                </button>
                {Object.entries(uploads).map(([n, v]) => (
                  <div key={n} className="text-[11px]">
                    <div className="flex justify-between">
                      <span className="truncate">{n}</span>
                      <span>%{v}</span>
                    </div>
                    <div className="h-1 overflow-hidden rounded bg-[rgb(var(--color-surface))]">
                      <div className="h-full bg-red-500" style={{ width: `${v}%` }} />
                    </div>
                  </div>
                ))}
                <details className="rounded-xl border border-[rgb(var(--color-border))] p-2 text-xs [&_*]:text-zinc-100">
                  <summary className="cursor-pointer font-bold">🎬 Video ekle — bilgisayardan yükle veya kütüphaneden seç</summary>
                  <div className="mt-2 rounded-lg bg-white p-1 text-zinc-900 [&_*]:!text-zinc-900">
                    <ReelsVideoPicker value={null} onChange={(v) => void addVideo(v)} />
                  </div>
                </details>
                <p className="text-[10px] text-[rgb(var(--color-muted))]">Bir görüntüyü zaman çizelgesindeki sahneye sürükleyip bırakın. Aynı görüntü birden çok sahnede kullanılabilir.</p>
                <div className="grid grid-cols-2 gap-2">
                  {(p?.assets ?? []).map((a) => (
                    <div
                      key={a.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', a.id)
                        setDrag({ kind: 'asset', id: a.id })
                      }}
                      onDragEnd={() => setDrag(null)}
                      className="group relative cursor-grab overflow-hidden rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] active:cursor-grabbing"
                      title={a.description ?? a.name}
                    >
                      {a.previewUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={a.previewUrl} alt="" className="h-20 w-full object-cover" draggable={false} />
                      ) : (
                        <div className="flex h-20 items-center justify-center text-[10px] text-[rgb(var(--color-muted))]">{a.kind === 'video' ? 'Video' : 'Fotoğraf'}</div>
                      )}
                      <span className="absolute left-1 top-1 rounded bg-black/70 px-1 text-[9px] font-bold">{a.kind === 'video' ? `🎬 ${a.durationMs ? Math.round(a.durationMs / 1000) + ' sn' : ''}` : '🖼'}</span>
                      {useCount.get(a.id) ? <span className="absolute right-1 top-1 rounded bg-red-600 px-1 text-[9px] font-bold">×{useCount.get(a.id)}</span> : null}
                      <p className="line-clamp-2 px-1.5 py-1 text-[10px] leading-tight text-[rgb(var(--color-muted))]">{a.description ?? (a.describeError ? `Okunamadı: ${a.describeError}` : 'AI inceliyor…')}</p>
                      <div className="absolute bottom-1 right-1 hidden gap-1 group-hover:flex">
                        <button type="button" onClick={() => void redescribe(a.id)} className="rounded bg-black/80 p-1" title="Yeniden incele">
                          <RefreshCw className="h-3 w-3" />
                        </button>
                        <button type="button" onClick={() => void removeAsset(a.id)} className="rounded bg-black/80 p-1 text-red-400" title="Çıkar">
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                {p && !p.assets.length ? <p className="text-center text-[11px] text-[rgb(var(--color-muted))]">Henüz görüntü yok.</p> : null}
              </div>
            ) : left === 'shots' ? (
              <div className="space-y-3 text-xs">
                <div className="rounded-xl bg-[rgb(var(--color-bg))] p-3">
                  <p className="font-bold">
                    {draft.targetMin} dakikalık {vertical ? 'dikey' : 'yatay'} video için
                  </p>
                  <ul className="mt-1 space-y-0.5 text-[11px] text-[rgb(var(--color-muted))]">
                    <li>• ~{VISUAL_GUIDE[draft.targetMin].scenes} sahne, {VISUAL_GUIDE[draft.targetMin].visuals} farklı görüntü yeterli (tekrar kullanılabilir)</li>
                    <li>• {VISUAL_GUIDE[draft.targetMin].videos}</li>
                    <li>• {vertical ? 'Telefonu dik tutun; konu ekranın üst-orta kısmında olsun (alt üçte bir altyazıya ayrılır).' : 'Telefonu yatay tutun; konu ortada, alt kısımda altyazı için boşluk bırakın.'}</li>
                    <li>• Geniş açı (yer, bina) + yakın çekim (ayrıntı, belge, nesne) karışık olsun; aynı açıdan çok kare gerekmez.</li>
                    <li>• Gündüz, net, sabit çekim; videoda 5 sn sakin başlangıç bırakın. Yazı / tabela varsa okunur çekin.</li>
                    <li>• Kişi yüzleri için izin alın; çocuk ve mağdur yüzü kullanmayın.</li>
                    <li className="text-amber-700 dark:text-amber-300">• Görüntü eklemediğiniz bölümlere «Videoyu üret» sırasında AI görsel üretilir (aylık bütçe içinde; aynı bölümdeki sahneler aynı görseli paylaşır).</li>
                  </ul>
                  {scenes.length ? (
                    <div className="mt-2">
                      <div className="flex justify-between text-[10px] text-[rgb(var(--color-muted))]">
                        <span>Kendi görüntüsü olan sahneler</span>
                        <span>%{Math.round(covered * 100)}</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded bg-[rgb(var(--color-surface))]">
                        <div className="h-full bg-emerald-500" style={{ width: `${covered * 100}%` }} />
                      </div>
                    </div>
                  ) : null}
                </div>
                {!scenes.length ? <p className="text-[rgb(var(--color-muted))]">Önce «AI ile planla»: AI her sahne için hangi fotoğraf / videoyu çekmeniz gerektiğini buraya yazar.</p> : null}
                {scenes.length && !shots.length ? <p className="text-emerald-700 dark:text-emerald-400">Bütün sahnelerin görüntüsü var.</p> : null}
                <ol className="space-y-1.5">
                  {shots.map((s) => (
                    <li key={s.sceneId}>
                      <button
                        type="button"
                        onClick={() => setSel(s.sceneId)}
                        onDragOver={(e) => drag?.kind === 'asset' && e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault()
                          if (drag?.kind === 'asset') assignAsset(s.sceneId, drag.id)
                        }}
                        className={cn('w-full rounded-lg border px-2 py-1.5 text-left', sel === s.sceneId ? 'border-red-500 bg-red-500/10' : 'border-[rgb(var(--color-border))] hover:border-white/25')}
                      >
                        <span className="font-mono text-[10px] text-[rgb(var(--color-muted))]">
                          #{s.index + 1} · {fmt(timing[s.index]?.start ?? 0)}
                        </span>
                        <span className="block font-bold text-amber-700 dark:text-amber-200">📷 {s.need}</span>
                        <span className="line-clamp-1 text-[10px] text-[rgb(var(--color-muted))]">«{s.text}»</span>
                      </button>
                    </li>
                  ))}
                </ol>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="rounded-xl border border-red-500/40 bg-red-500/5 p-2">
                  <Label>Haberden video</Label>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      void searchNews(newsQ)
                    }}
                    className="flex gap-1"
                  >
                    <input value={newsQ} onChange={(e) => setNewsQ(e.target.value)} className={field} placeholder="Haber başlığında ara (boş = son haberler)" />
                    <button type="submit" className={cn(btn, 'bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]')}>Ara</button>
                  </form>
                  <span className="mt-1 block text-[10px] text-[rgb(var(--color-muted))]">Seçtiğiniz haberin metni, fotoğrafları ve videosu yukarıdaki tür / ses / müzik ayarıyla projeye alınır; AI anlatımı yazar ve sahneleri dizer.</span>
                  {newsHits ? (
                    newsHits.length ? (
                      <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto pr-1">
                        {newsHits.map((n) => (
                          <li key={n.newsId}>
                            <button type="button" disabled={!!busy} onClick={() => void fromNews(n.newsId)} className="flex w-full items-center gap-2 rounded-lg border border-[rgb(var(--color-border))] p-1.5 text-left hover:border-red-500 disabled:opacity-50">
                              {n.imageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={n.imageUrl} alt="" className="h-9 w-12 shrink-0 rounded object-cover" />
                              ) : (
                                <span className="h-9 w-12 shrink-0 rounded bg-[rgb(var(--color-surface))]" />
                              )}
                              <span className="min-w-0 flex-1">
                                <span className="line-clamp-2 text-[11px] font-bold">{n.title}</span>
                                <span className="block text-[10px] text-[rgb(var(--color-muted))]">{[n.category, n.city, n.hasVideo ? 'videolu' : null].filter(Boolean).join(' · ')}</span>
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-[11px] text-[rgb(var(--color-muted))]">Haber bulunamadı.</p>
                    )
                  ) : null}
                </div>
                <label className="block">
                  <Label>Konu</Label>
                  <textarea value={draft.topic} onChange={(e) => setD({ topic: e.target.value })} rows={3} maxLength={1200} className={field} placeholder="ör. Truva Atı gerçek miydi? Troya kazıları ve efsane" />
                  <span className="text-[10px] text-[rgb(var(--color-muted))]">AI bu konudan {draft.targetMin} dakikalık anlatımı yazar.</span>
                </label>
                <label className="block">
                  <Label>Anlatım metni (isteğe bağlı)</Label>
                  <textarea value={draft.script} onChange={(e) => setD({ script: e.target.value })} rows={draft.targetMin > 1 ? 8 : 5} maxLength={12000} className={field} />
                  <span className="text-[10px] text-[rgb(var(--color-muted))]">Yazarsanız AI metni değiştirmez, yalnız sahnelere böler. {draft.targetMin} dk ≈ {(draft.targetMin * 60 * 13).toLocaleString('tr-TR')} karakter.</span>
                </label>
                <label className="block">
                  <Label>Seri etiketi</Label>
                  <input value={draft.seriesLabel} onChange={(e) => setD({ seriesLabel: e.target.value })} maxLength={32} className={field} />
                </label>
                <div className="block">
                  <Label>Karakterler (Karakter Stüdyosu)</Label>
                  {cast.length ? (
                    <div className="flex flex-wrap gap-1.5">
                      {cast.map((c) => {
                        const on = draft.characterIds.includes(c.id)
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setD({ characterIds: on ? draft.characterIds.filter((x) => x !== c.id) : [...draft.characterIds, c.id].slice(0, 4) })}
                            className={cn('flex items-center gap-1.5 rounded-full border py-0.5 pl-0.5 pr-2.5 text-xs font-bold', on ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand))] text-white' : 'border-[rgb(var(--color-border))]')}
                          >
                            {c.image ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={c.image.url} alt="" className="h-6 w-6 rounded-full object-cover" />
                            ) : null}
                            {c.name}
                          </button>
                        )
                      })}
                    </div>
                  ) : (
                    <span className="text-[10px] text-[rgb(var(--color-muted))]">Onaylı karakter yok — <a href="/admin/karakter-studyosu" className="underline">Karakter Stüdyosu</a>ndan oluşturun.</span>
                  )}
                  {draft.characterIds.length ? <span className="mt-1 block text-[10px] text-[rgb(var(--color-muted))]">AI bu karakterlerle diyalog yazar; her sahnede konuşan karakterin sesi kullanılır (en fazla 4).</span> : null}
                  {draft.characterIds.length ? (
                    <div className="mt-2">
                      <CharacterModePicker value={draft.imageMode} onChange={(imageMode) => setD({ imageMode })} price={usage?.charPrice ?? null} />
                    </div>
                  ) : null}
                </div>
                <MotionPackPicker value={draft.motion} resolved={pack} onChange={(motion) => setD({ motion })} />
                <label className="block">
                  <Label>Paylaşım açıklaması</Label>
                  <textarea value={draft.caption} onChange={(e) => setD({ caption: e.target.value })} rows={3} maxLength={2000} className={field} placeholder="Boş bırakılırsa AI önerisi" />
                </label>
                <div className="rounded-xl bg-[rgb(var(--color-card))] p-2 text-[rgb(var(--color-text))]">
                  <RightsForm value={draft.rights} onChange={(rights) => setD({ rights })} />
                </div>
                {usage && allowsAiImages(draft) ? (
                  <p className="text-[10px] text-[rgb(var(--color-muted))]">
                    AI çizim bütçesi {usage.month}: {usage.usd.toFixed(2)} $ / {usage.budget} $ · ~{usage.price} $/çizim
                  </p>
                ) : null}
                {ai && !ai.text ? <p className="rounded bg-amber-500/15 p-2 text-[11px] text-amber-700 dark:text-amber-200">AI editör kapalı; metin cümlelere bölünür.</p> : null}
                <button type="button" onClick={() => void saveMeta()} disabled={busy !== null} className={cn(btn, 'w-full justify-center bg-red-600 py-2 hover:bg-red-500')}>
                  {busy === 'meta' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  {p ? 'Ayarları kaydet' : 'Projeyi oluştur'}
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* CENTER: frame preview, rendered video, share */}
        <section className={cn(panel, 'flex min-w-0 flex-col items-center gap-3 p-4')}>
          <div className="flex w-full items-center justify-between text-[11px] text-[rgb(var(--color-muted))]">
            <span>
              Önizleme · {F.w}×{F.h} {cur ? `· sahne ${selIdx + 1} / ${scenes.length}` : ''}
            </span>
            <span className={cn('font-mono', total > maxSec ? 'text-red-700 dark:text-red-400' : 'text-[rgb(var(--color-muted))]')}>
              ~{fmt(total)} / hedef {draft.targetMin}:00 (en fazla {fmt(maxSec)})
            </span>
          </div>
          <FramePreview scene={cur} asset={cur ? assetOf(cur.visual) : undefined} thumb={cur ? thumbOf(cur.visual) : null} format={draft.format} style={draft.style} series={draft.seriesLabel} title={draft.title} />
          {cur ? (
            <div className="flex items-center gap-2">
              <button type="button" disabled={selIdx <= 0} onClick={() => setSel(scenes[selIdx - 1].id)} className={cn(btn, 'bg-[rgb(var(--color-surface))]')}>
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <span className="text-[11px] text-[rgb(var(--color-muted))]">
                {fmt(timing[selIdx]?.start ?? 0)} – {fmt((timing[selIdx]?.start ?? 0) + (timing[selIdx]?.len ?? 0))}
              </span>
              <button type="button" disabled={selIdx >= scenes.length - 1} onClick={() => setSel(scenes[selIdx + 1].id)} className={cn(btn, 'bg-[rgb(var(--color-surface))]')}>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          {p?.render.status === 'failed' && p.render.error ? <p className="text-xs text-red-700 dark:text-red-400">Son üretim başarısız: {p.render.error}</p> : null}
          {p?.render.outputUrl ? (
            <div className="w-full rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] p-3">
              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                <Film className="h-4 w-4 text-red-500" />
                <b>Üretilen video</b>
                <span className="text-[rgb(var(--color-muted))]">
                  {p.render.seconds ? fmt(p.render.seconds) : ''} {fresh ? '· güncel' : '· eski sürüm (değişiklik var)'}
                </span>
                <a href={p.render.outputUrl} target="_blank" rel="noreferrer" className="ml-auto font-bold text-sky-700 dark:text-sky-400 underline">
                  MP4 indir
                </a>
              </div>
              <video key={p.render.outputUrl} src={p.render.outputUrl} poster={p.render.coverUrl ?? undefined} controls playsInline className={cn('mx-auto rounded-lg bg-black', (p.format ?? 'vertical') === 'vertical' ? 'aspect-[9/16] max-h-[520px]' : 'aspect-video w-full max-w-[720px]')} />
            </div>
          ) : null}

          {p && fresh ? (
            <div className="w-full rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] p-3 text-xs">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Send className="h-4 w-4 text-sky-700 dark:text-sky-400" />
                <b>Paylaş</b>
                {(['reel', 'video_story'] as const).map((f) => (
                  <button key={f} type="button" onClick={() => setShareFmt(f)} className={chip(shareFmt === f)}>
                    {f === 'reel' ? (vertical && (p.render.seconds ?? 0) <= 180 ? 'Reels / Shorts' : 'Video (YouTube)') : 'Video hikâye'}
                  </button>
                ))}
              </div>
              {!vertical || (p.render.seconds ?? 0) > 180 ? <p className="mb-2 text-[11px] text-[rgb(var(--color-muted))]">Bu video YouTube’a normal (uzun) video olarak yüklenir; Instagram / Facebook / Threads dikey ve kısa video ister.</p> : null}
              {caption ? <p className="mb-2 max-h-24 overflow-y-auto whitespace-pre-line rounded-lg bg-[rgb(var(--color-surface))] p-2 text-[11px] text-[rgb(var(--color-muted))]">{caption}</p> : null}
              {accounts === null ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <ul className="grid gap-1 sm:grid-cols-2">
                {(accounts ?? []).map((a) => (
                  <li key={a.accountId}>
                    <label className={cn('flex items-center gap-2 rounded-lg border border-[rgb(var(--color-border))] px-2 py-1.5', !a.selectable && 'opacity-40')}>
                      <input
                        type="checkbox"
                        disabled={!a.selectable}
                        checked={picked.has(a.accountId)}
                        onChange={(e) =>
                          setPicked((s) => {
                            const n = new Set(s)
                            if (e.target.checked) n.add(a.accountId)
                            else n.delete(a.accountId)
                            return n
                          })
                        }
                      />
                      <span className="font-bold">{a.displayName}</span>
                      <span className="text-[rgb(var(--color-muted))]">{a.platform}</span>
                      {a.reason ? <span className="ml-auto text-[10px] text-amber-700 dark:text-amber-300">{a.reason}</span> : null}
                    </label>
                  </li>
                ))}
              </ul>
              <button type="button" onClick={() => void share()} disabled={!picked.size || rows.some((r) => r.state === 'sending')} className={cn(btn, 'mt-2 bg-sky-600 hover:bg-sky-500')}>
                <Send className="h-3.5 w-3.5" /> Seçili hesaplarda yayımla
              </button>
              <ul className="mt-2 space-y-1">
                {rows.map((r) => (
                  <li key={r.accountId} className={r.state === 'ok' ? 'text-emerald-700 dark:text-emerald-400' : r.state === 'failed' ? 'text-red-700 dark:text-red-400' : r.state === 'uncertain' ? 'text-amber-700 dark:text-amber-300' : ''}>
                    {r.state === 'sending' ? <Loader2 className="mr-1 inline h-3 w-3 animate-spin" /> : null}
                    {r.label}: {r.text}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>

        {/* RIGHT: scene inspector */}
        <aside className={cn(panel, 'space-y-3 self-start p-3 text-xs')}>
          <div className="flex items-center gap-2">
            <Type className="h-4 w-4 text-red-500" />
            <b className="text-sm">Sahne {cur ? selIdx + 1 : ''}</b>
            {cur ? (
              <div className="ml-auto flex gap-1">
                <button type="button" onClick={() => nudge(cur.id, -1)} disabled={selIdx === 0} className="rounded bg-[rgb(var(--color-surface))] p-1 disabled:opacity-30" title="Öne al">
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => nudge(cur.id, 1)} disabled={selIdx === scenes.length - 1} className="rounded bg-[rgb(var(--color-surface))] p-1 disabled:opacity-30" title="Arkaya al">
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => deleteScene(cur.id)} className="rounded bg-[rgb(var(--color-surface))] p-1 text-red-700 dark:text-red-400" title="Sahneyi sil">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}
          </div>
          {!cur ? <p className="text-[rgb(var(--color-muted))]">{scenes.length ? 'Zaman çizelgesinden bir sahne seçin.' : p ? '«AI ile planla» ile sahneleri oluşturun.' : 'Önce «Proje» sekmesinde konuyu yazıp projeyi oluşturun.'}</p> : null}
          {cur ? (
            <>
              <label className="block">
                <Label>Anlatım (seslendirilir ve altyazı olur)</Label>
                <textarea value={cur.text} onChange={(e) => patchScene(cur.id, (x) => ({ ...x, text: e.target.value }))} rows={4} maxLength={260} className={field} />
                <span className="text-[10px] text-[rgb(var(--color-muted))]">
                  ≈ {sceneLen(cur).toFixed(1)} sn · {[...cur.text].length} karakter
                </span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <Label>Vurgu</Label>
                  <input value={cur.highlights.join(', ')} onChange={(e) => patchScene(cur.id, (x) => ({ ...x, highlights: e.target.value.split(',').map((w) => w.trim()).filter(Boolean) }))} className={field} placeholder="kelime, kelime" />
                </label>
                <label className="block">
                  <Label>Etiket</Label>
                  <input value={cur.label ?? ''} onChange={(e) => patchScene(cur.id, (x) => ({ ...x, label: e.target.value || null }))} maxLength={28} className={field} placeholder="ör. 1871" />
                </label>
              </div>
              {draft.characterIds.length ? (
                <label className="block">
                  <Label>Konuşan</Label>
                  <select
                    value={cur.speaker ?? ''}
                    onChange={(e) => patchScene(cur.id, (x) => ({ ...x, speaker: e.target.value || null }))}
                    className={field}
                  >
                    <option value="">Anlatıcı</option>
                    {cast.filter((c) => draft.characterIds.includes(c.id)).map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </label>
              ) : null}
              {hasHeadline(draft.style) ? (
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <Label>Hareketli başlık</Label>
                    <input value={cur.headline ?? ''} onChange={(e) => patchScene(cur.id, (x) => ({ ...x, headline: e.target.value || null }))} maxLength={40} className={field} placeholder="ör. SAKIN KOŞMAYIN!" />
                  </label>
                  <label className="block">
                    <Label>Alt satır</Label>
                    <input value={cur.sub ?? ''} onChange={(e) => patchScene(cur.id, (x) => ({ ...x, sub: e.target.value || null }))} maxLength={48} className={field} placeholder="ör. KAÇARSANIZ AV GİBİ GÖRÜNÜRSÜNÜZ" />
                  </label>
                </div>
              ) : null}
              <label className="block">
                <Label>Görüntü</Label>
                <select value={cur.visual.kind === 'asset' ? cur.visual.assetId : cur.visual.kind} onChange={(e) => setVisualKind(cur, e.target.value)} className={field}>
                  <option value="card">▦ Metin kartı (ücretsiz)</option>
                  {allowsAiImages(draft) || cur.visual.kind === 'ai' ? <option value="ai">✨ AI çizimi{allowsAiImages(draft) ? '' : ' (uzun videoda kullanılamaz)'}</option> : null}
                  {(p?.assets ?? []).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.kind === 'video' ? '🎬' : '🖼'} {a.name}
                    </option>
                  ))}
                </select>
              </label>
              {cur.visual.kind === 'asset' && assetOf(cur.visual)?.description ? <p className="rounded bg-[rgb(var(--color-surface))] p-2 text-[11px] text-[rgb(var(--color-muted))]">AI: {assetOf(cur.visual)?.description}</p> : null}
              {cur.visual.kind === 'asset' && assetOf(cur.visual)?.kind === 'video' ? (
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-1">
                    Başlangıç
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={(cur.visual.offsetMs / 1000).toString()}
                      onChange={(e) => patchScene(cur.id, (x) => (x.visual.kind === 'asset' ? { ...x, visual: { ...x.visual, offsetMs: Math.max(0, Math.round(Number(e.target.value) * 1000) || 0) } } : x))}
                      className="w-16 rounded border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] px-1 py-0.5"
                    />
                    sn
                  </label>
                  <label className="flex items-center gap-1">
                    <input type="checkbox" checked={cur.keepAudio} onChange={(e) => patchScene(cur.id, (x) => ({ ...x, keepAudio: e.target.checked }))} /> Ortam sesi (kısık)
                  </label>
                </div>
              ) : null}
              {cur.visual.kind === 'ai' ? (
                <div className="space-y-1">
                  <textarea value={cur.visual.prompt} onChange={(e) => patchScene(cur.id, (x) => (x.visual.kind === 'ai' ? { ...x, visual: { ...x.visual, prompt: e.target.value } } : x))} rows={3} maxLength={600} className={cn(field, 'text-xs')} placeholder="Çizim tarifi (İngilizce daha iyi sonuç verir)" />
                  {cur.visual.error ? <p className="text-[11px] text-red-700 dark:text-red-400">{cur.visual.error}</p> : null}
                  {allowsAiImages(draft) ? (
                    <button type="button" onClick={() => void makeImages(cur.id)} disabled={busy !== null || !ai?.images} className="text-[11px] font-bold text-fuchsia-700 dark:text-fuchsia-300 disabled:opacity-40">
                      <Sparkles className="mr-1 inline h-3 w-3" />
                      {cur.visual.imagePath ? 'Bu çizimi yenile' : 'Bu çizimi üret'}
                    </button>
                  ) : null}
                </div>
              ) : null}
              <SceneTools
                scene={cur}
                patch={(fn) => patchScene(cur.id, fn)}
                style={draft.style}
                format={draft.format}
                imageUrl={cur.visual.kind === 'ai' ? cur.visual.imageUrl : cur.visual.kind === 'asset' && assetOf(cur.visual)?.kind === 'image' ? (assetOf(cur.visual)?.previewUrl ?? null) : null}
                isVideo={cur.visual.kind === 'asset' && assetOf(cur.visual)?.kind === 'video'}
                autoMove={autoMove(selIdx)}
                animValid={animValid(cur)}
                animUsage={animUsage}
                animBusy={animating === cur.id}
                speakerName={cur.speaker ? (cast.find((c) => c.id === cur.speaker)?.name ?? null) : null}
                onAnimate={(d) => void animate(cur.id, d)}
              />
              <label className="block">
                <Label>Çekim notu (eklenecek görüntü)</Label>
                <input value={cur.need ?? ''} onChange={(e) => patchScene(cur.id, (x) => ({ ...x, need: e.target.value || null }))} maxLength={200} className={field} placeholder="ör. Kazı alanının geniş açı fotoğrafı" />
              </label>
              {cur.reason ? <p className="text-[10px] text-[rgb(var(--color-muted))]">AI gerekçesi: {cur.reason}</p> : null}
            </>
          ) : null}
          {p ? (
            <button type="button" onClick={addScene} disabled={scenes.length >= MAX_SCENES} className={cn(btn, 'w-full justify-center border border-dashed border-[rgb(var(--color-border))] hover:border-zinc-400')}>
              <Plus className="h-3.5 w-3.5" /> Sahne ekle {cur ? '(bundan sonra)' : ''}
            </button>
          ) : null}
        </aside>
      </div>

      {/* ── timeline ── */}
      <section className={cn(panel, 'p-3')}>
        <div className="mb-2 flex flex-wrap items-center gap-3 text-[11px] text-[rgb(var(--color-muted))]">
          <b className="text-xs text-[rgb(var(--color-text))]">Zaman çizelgesi</b>
          <span>{scenes.length} sahne</span>
          <span className={cn('font-mono', total > maxSec && 'text-red-700 dark:text-red-400')}>~{fmt(total)}</span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-sm bg-emerald-500" /> kendi görüntü
            <span className="ml-2 h-2 w-2 rounded-sm bg-amber-500" /> metin kartı
            {allowsAiImages(draft) ? (
              <>
                <span className="ml-2 h-2 w-2 rounded-sm bg-fuchsia-500" /> AI çizimi
              </>
            ) : null}
          </span>
          <span className="ml-auto flex items-center gap-1">
            Yakınlık
            <input type="range" min={0.5} max={3} step={0.25} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-24" />
          </span>
          {dirty ? (
            <button type="button" onClick={() => void saveScenes()} disabled={busy !== null} className={cn(btn, 'bg-[rgb(var(--color-surface))]')}>
              <Save className="h-3.5 w-3.5" /> Sahneleri kaydet
            </button>
          ) : null}
        </div>
        {!scenes.length ? (
          <div className="flex h-24 items-center justify-center rounded-xl border border-dashed border-[rgb(var(--color-border))] text-xs text-[rgb(var(--color-muted))]">
            <ImagePlus className="mr-2 h-4 w-4" /> Görüntüleri ekleyin, sonra «AI ile planla» — sahneler burada dizilir.
          </div>
        ) : (
          <div className="overflow-x-auto pb-2">
            <div className="relative" style={{ width: Math.max(600, total * pxPerSec + 40) }}>
              {/* ruler */}
              <div className="relative mb-1 h-4 border-b border-[rgb(var(--color-border))]">
                {Array.from({ length: Math.ceil(total / (draft.targetMin === 1 ? 5 : draft.targetMin === 3 ? 15 : 30)) + 1 }, (_, k) => {
                  const step = draft.targetMin === 1 ? 5 : draft.targetMin === 3 ? 15 : 30
                  return (
                    <span key={k} className="absolute top-0 font-mono text-[9px] text-[rgb(var(--color-muted))]" style={{ left: k * step * pxPerSec }}>
                      {fmt(k * step)}
                    </span>
                  )
                })}
              </div>
              <div className="flex gap-0.5">
                {scenes.map((s, i) => {
                  const w = Math.max(34, timing[i].len * pxPerSec - 2)
                  const thumb = thumbOf(s.visual)
                  const color = s.visual.kind === 'asset' ? 'border-emerald-500/70' : s.visual.kind === 'card' ? 'border-amber-500/70' : 'border-fuchsia-500/70'
                  return (
                    <button
                      key={s.id}
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', s.id)
                        setDrag({ kind: 'scene', id: s.id })
                      }}
                      onDragEnd={() => setDrag(null)}
                      onDragOver={(e) => drag && e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault()
                        if (drag?.kind === 'asset') {
                          assignAsset(s.id, drag.id)
                          setSel(s.id)
                        } else if (drag?.kind === 'scene') moveScene(drag.id, s.id)
                        setDrag(null)
                      }}
                      onClick={() => setSel(s.id)}
                      className={cn('relative h-20 shrink-0 overflow-hidden rounded-md border-2 bg-black/50 text-left', color, sel === s.id && 'ring-2 ring-white')}
                      style={{ width: w }}
                      title={s.text}
                    >
                      {thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={thumb} alt="" className="absolute inset-0 h-full w-full object-cover opacity-70" draggable={false} />
                      ) : s.visual.kind === 'card' ? (
                        <span className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-zinc-800 to-zinc-950 px-1 text-center text-[9px] font-black uppercase text-amber-700 dark:text-amber-300">{cardWord(s).slice(0, 14)}</span>
                      ) : null}
                      <span className="absolute left-0.5 top-0.5 rounded bg-black/75 px-1 font-mono text-[9px] font-bold">{i + 1}</span>
                      {s.visual.kind !== 'asset' && s.need ? <span className="absolute right-0.5 top-0.5 rounded bg-amber-500 px-0.5 text-[9px] text-black" title={s.need}>📷</span> : null}
                      {w > 70 ? <span className="absolute inset-x-0 bottom-0 line-clamp-2 bg-black/70 px-1 py-0.5 text-[9px] leading-tight">{s.text}</span> : null}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}

/**
 * The selected scene in the real frame: picture placement (cover / blurred fill like the
 * renderer), the safe area, series pill, label, caption band and the watermark's size.
 */
export function FramePreview(props: { scene: StoryScene | null; asset: StoryAsset | undefined; thumb: string | null; format: StoryFormat; style: StoryStyle; series: string; title: string; width?: number }) {
  const F = FRAMES[props.format]
  const vertical = props.format === 'vertical'
  const th = STYLE_THEME[props.style]
  const W = props.width ?? (vertical ? 300 : 560)
  const k = W / F.w
  const H = F.h * k
  const s = props.scene
  const pct = (v: number, of: number) => `${(v / of) * 100}%`
  return (
    <div className="relative overflow-hidden rounded-xl bg-black shadow-2xl ring-1 ring-white/10" style={{ width: W, height: H }}>
      {s?.graphic ? (
        <div className="absolute inset-0">
          <GraphicPreview graphic={s.graphic} style={props.style} format={props.format} width={W} animate />
        </div>
      ) : props.thumb ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={props.thumb} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-lg" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={props.thumb} alt="" className={cn('absolute inset-0 h-full w-full', props.asset?.kind === 'video' ? 'object-contain' : 'object-cover')} />
        </>
      ) : s?.visual.kind === 'card' ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-[#3a2a1c] to-[#0e0b08]" style={{ paddingBottom: vertical ? '20%' : '12%' }}>
          <span className="px-4 text-center font-black uppercase" style={{ color: th.highlight, fontSize: (vertical ? 132 : 150) * k }}>
            {cardWord(s).slice(0, 40)}
          </span>
          <span className="mt-1 h-1 w-10 rounded" style={{ background: th.labelBg }} />
          <span className="mt-1 text-white/70" style={{ fontSize: 40 * k }}>
            {props.title.slice(0, 70)}
          </span>
        </div>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-[11px] text-[rgb(var(--color-muted))]">{s ? (s.visual.kind === 'ai' ? 'çizim henüz yok' : '') : 'sahne seçilmedi'}</div>
      )}
      {/* safe area */}
      <div className="pointer-events-none absolute border border-dashed border-white/25" style={{ left: pct(F.safe.left, F.w), right: pct(F.w - F.safe.right, F.w), top: pct(F.safe.top, F.h), bottom: pct(F.h - F.safe.bottom, F.h) }} />
      {/* series pill */}
      <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded font-black uppercase" style={{ top: F.pillY * k, background: th.pill, color: th.pillText, fontSize: 30 * k, padding: `${8 * k}px ${24 * k}px` }}>
        {props.series.slice(0, 32)}
      </span>
      {/* label */}
      {s?.label ? (
        <span className="absolute -rotate-[4deg] rounded font-black" style={{ left: (F.safe.left + 30) * k, top: (F.labelY - 42) * k, background: th.labelBg, color: th.labelText, fontSize: F.labelSize * k, padding: `${14 * k}px ${28 * k}px` }}>
          {s.label}
        </span>
      ) : null}
      {/* caption */}
      {s ? (
        <span className="absolute -translate-x-1/2 -translate-y-1/2 rounded-lg text-center font-black leading-tight" style={{ left: `${((F.safe.left + F.safe.right) / 2 / F.w) * 100}%`, top: F.captionY * k, maxWidth: (F.safe.right - F.safe.left - 70) * k, background: th.box, color: th.text, fontSize: F.capSize * k, padding: `${18 * k}px ${32 * k}px` }}>
          {s.text.split(/\s+/).slice(0, Math.round(F.capChars / 5.5)).map((w, i) => (
            <span key={i} style={{ color: s.highlights.some((h) => h.toLocaleLowerCase('tr-TR') === w.replace(/[.,!?;:«»"]/g, '').toLocaleLowerCase('tr-TR')) ? th.highlight : undefined }}>
              {w}{' '}
            </span>
          ))}
        </span>
      ) : null}
    </div>
  )
}
