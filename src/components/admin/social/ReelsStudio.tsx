'use client'

/**
 * REELS-4 — NaHaber Reels Stüdyosu (professional 3-pane layout).
 *   Left   : news picker (search, filters; single select or 2–7 ordered for the digest)
 *   Center : sticky 9:16 preview, render / re-render / MP4 / share, media-rights banner
 *   Right  : tabs — Ayarlar (presenter, script, intro, outro, music) · Paylaş · Sesler & sunucular
 * Modes: Tek haber · Günün Öne Çıkanları · Video yükle (REELS-T1: own / library video, templates)
 *        · Medya projesi (MEDIA-1: news-independent clips, trim, segments, original / text on-off).
 * Each pane scrolls on its own; the page itself does not scroll on desktop.
 */
import { CarouselShareV2 } from '@/components/media-studio/views/reels/CarouselShareV2'
import { askConfirm } from '@/components/admin/ui/confirm'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLiveSearch } from '@/hooks/useLiveSearch'
import { MessageSquareText, ArrowDown, ArrowLeft, ArrowUp, AudioLines, AudioWaveform, Captions, ChartColumn, Check, ChevronRight, Clapperboard, Cpu, Settings2, Download, Droplet, Film, Image as ImageIcon, Loader2, MapPin, Medal, Megaphone, Mic, Music, Newspaper, Pause, Play, RefreshCw, Search, Send, Sparkles, Star, Trophy, Video, Volume2, VolumeX, WandSparkles, X, Zap, Mountain, ShieldCheck, Globe, type LucideIcon } from 'lucide-react'
import { auth } from '@/lib/firebase/auth'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { ReelsStudioV2 } from '@/components/media-studio/views/reels/ReelsStudioV2'
import { DigestShareV2, ShareFrame } from '@/components/media-studio/views/reels/SharePanels'
import { BindVideoV2 } from '@/components/media-studio/views/reels/PickersV2'
import { SHARE_SKIN } from '@/components/media-studio/views/reels/skin'
import type { ReelsCtl } from '@/components/media-studio/views/reels/types'
import { cn } from '@/lib/utils'
import { ManualShareFlow } from './ManualShareFlow'
import { isTrackId } from '@/lib/reels/musicModel'
import { VOICE_TEXT_MAX } from '@/lib/reels/voiceTextRules'
import { VOICE_OPTIONS_DEFAULT, type VoiceActionId, type VoiceEditorOptions } from '@/lib/reels/voiceEditor/options'
import type { VoiceSource } from '@/lib/reels/voiceEditor/quality'
import { VoiceEditorPanel } from './VoiceEditorPanel'
import { useFactGate } from './VoiceDirectorSection'
import { sourceGate, useNewsSource } from './voiceSource'
import { TikTokPostDialog } from './TikTokPostDialog'
import { AiBrollBox } from './AiBrollBox'
import { ReelsVideoPicker, type PickedVideo } from './ReelsVideoPicker'
import { MediaProjectStudio } from './MediaProjectStudio'
import { StoryStudioPro } from './StoryStudioPro'
import { STORY_STYLES, STYLE_THEME, type StoryStyle } from '@/lib/story/storyProject'
import { ReelLibraryPanel } from './ReelLibraryPanel'
import { GENDER_TEXT, LONG_JOB_MAX_MS, reelsCall, reelsJob, voiceLabel, type VoicesResponse } from './reelsApi'
import { PresenterCharacterPicker } from './PresenterCharacterPicker'
import { TtsUsageMeters } from './TtsUsageMeters'
import { ReelEffectPicker } from '@/components/admin/video/EffectPanel'
import { HoverClip } from '@/components/admin/video/HoverClip'
import { ReelStickerPicker } from '@/components/admin/video/StickerPanel'
import { parseExtras, type MontageExtras } from '@/lib/reels/montageExtras'
import { EXTRAS_TITLE, TemplateExtrasFields, extrasKind } from './TemplateExtrasFields'
import { ORIGINAL_OVERLAY_ID } from '@/lib/reels/originalOverlayRules'
import { REEL_TEMPLATES, defaultTemplateFor, recommendTemplate, resolveTemplateId, reelTemplate, templateHasVoice, type ReelTemplateId } from '@/lib/reels/reelTemplates'
import { parseCategoryRecipes, reelStickerFor, resolveCategoryRecipe } from '@/lib/reels/categoryRecipe'
import { avoidIncidentFootage } from '@/lib/social/sensitiveNews'
import { TemplatePresetPanel, type PresetValues } from './TemplatePresetPanel'
import { CustomTemplateBuilder } from './CustomTemplateBuilder'
import type { CustomTemplate } from '@/lib/reels/customTemplate'
import { BUILTIN_PRESETS, templateDefaultId, type TemplatePreset } from '@/lib/reels/templatePresets'
import { categoryLook, LOOK_LABEL } from '@/lib/reels/categoryLook'
import { DEVELOPMENT_MAX, DEVELOPMENT_TITLE, byTime, istanbulClock, type DevelopmentPlan, type DevelopmentSegment } from '@/lib/reels/developmentStory'
import { DIGEST_FILTER_ALL, DIGEST_FILTER_RELEVANT, digestFilterOptions, digestShareProblem, filterDigestAccounts, youtubeHiddenLabel } from '@/lib/reels/digestShare'
import { SHARE_PLATFORM_NAME, type SharePlatform } from '@/lib/listStudio/listModel'
import { SPORT_DIGEST_TITLES, suggestDigestTitle } from '@/lib/reels/digestTitles'
import { GALLERY_GROUPS, filterTemplateGroups, galleryGroupOf, templateClipUrl, templatePreviewUrl } from '@/lib/reels/templateGallery'

// ── types ────────────────────────────────────────────────────────────────────
export type NewsPick = {
  newsId: string
  title: string
  category: string
  city: string | null
  citySlug: string | null
  publishedAt: number | null
  /** Kaynağın haberi geçtiği an (gelişme sırası buna göre) */
  sourceAt?: number | null
  imageUrl: string | null
  hasVideo: boolean
  /** file → reel uses the story's video; youtube / embed → photos (YouTube is never downloaded). */
  videoKind?: 'file' | 'youtube' | 'embed' | 'none'
  /** haberin kendi video kaynağı (bağlı dosyadan önce) */
  sourceVideoKind?: 'file' | 'youtube' | 'embed' | 'none'
  /** HABER VİDEOSU YÜKLEME: habere bağlanan Video Kütüphanesi dosyasının adı */
  boundVideo?: string | null
  mediaOk: boolean
  /** media cleared by the social rights check / editor approval (without the «always use» policy) */
  rightsOk?: boolean
  approved: boolean
  featured: boolean
}
type Persona = {
  id: string
  name: string
  title: string
  styles: string[]
  voice: string
  rate: number
  writingStyle: string
  geminiStyle: string
  geminiVoice: string
  useGemini: boolean
  photoUrl: string | null
  showCard: boolean
}
export type PersonasView = {
  personas: Persona[]
  defaults: { intro: string; outro: string; music: string; cover?: string; layout?: string; postTheme?: string; alwaysUseMedia?: boolean }
  gemini: { enabled: boolean; monthlyUsd: number; usedUsd: number; month: string }
  options: { intros: string[]; outros: string[]; music: string[]; transitions: string[]; covers?: Array<{ id: string; label: string }> }
}
export type ReelResult = {
  newsId: string
  url: string
  reused: boolean
  seconds?: number
  media: 'image' | 'video' | 'none'
  mediaBasis: string
  voiceText?: string
  voiceSource?: VoiceSource
  voice?: string
  rate?: number
  style?: string
  persona?: { id: string; name: string; title: string }
  engine?: 'gemini' | 'google' | 'api'
  editor?: 'ai' | 'rules' | 'studio'
  intro?: string
  outro?: string
  music?: string
  musicTrack?: { id: string; name: string }
  note?: string
  coverUrl?: string | null
  template?: string
}
export type Digest = { id: string; newsIds: string[]; title: string; url: string; caption: string; seconds: number; createdAt: number; lines: string[]; coverUrl?: string }
export type Usage = { month: string; overageApproved: boolean; tiers: Array<{ tier: string; used: number; cap: number }> }
export type Mode = 'single' | 'digest' | 'library' | 'upload' | 'media' | 'story'
export type Tab = 'settings' | 'share'

const INTRO_TEXT: Record<string, [string, string]> = {
  list: ['Liste kartı', 'haberler sırayla'],
  soft: ['Yumuşak', 'logo belirir'],
  slide: ['Kayan', 'çizgi + panel'],
  perde: ['Perde', 'lacivert açılır'],
  zoom: ['Yakınlaşma', 'logo zoom'],
  minimal: ['Minimal', 'girişsiz'],
}
const OUTRO_TEXT: Record<string, [string, string]> = {
  mini: ['Küçük logo (önerilen)', 'kaybolur · 1,4 sn'],
  logo: ['Logo + nahaber.com', '2 sn'],
  follow: ['Takip et çağrısı', '@nahaber_com'],
  short: ['Kısa kapanış', '1 sn'],
}
const MUSIC_TEXT: Record<string, [string, string]> = {
  auto: ['Türe göre', 'otomatik'],
  sakin: ['Sakin', 'piyano'],
  modern: ['Modern', 'hafif ritim'],
  akustik: ['Akustik', 'gitar'],
  kurumsal: ['Kurumsal', 'bülten'],
  enerjik: ['Enerjik', 'spor'],
  sondakika: ['Son dakika', 'gergin'],
  lofi: ['Lo-fi', 'akşam'],
  none: ['Müziksiz', ''],
}
const COVER_TEXT: Record<string, [string, string]> = {
  kategori: ['Videoyla aynı', 'videonun kategori tasarımı'],
  manset: ['Manşet', 'foto + büyük başlık'],
  panel: ['Panel', 'foto kartı + lacivert'],
  bulten: ['Bülten', 'foto + beyaz panel'],
}
const LAYOUT_TEXT: Record<string, [string, string]> = {
  dinamik: ['Dinamik', 'tam ekran, ortada yazı'],
  bulten: ['Bülten', 'foto üstte, beyaz panel'],
  kart: ['Kart', 'foto kartı, lacivert'],
}
const TRANSITION_TEXT: Record<string, string> = { fade: 'Yumuşak geçiş', slide: 'Kaydır', number: 'Numara kartı' }
const STYLE_COLOR: Record<string, string> = { haber: '#e31b23', spor: '#0B7A3B', magazin: '#B0306A', analiz: '#B45309' }
const DIGEST_TITLES = ['Günün Öne Çıkanları', 'Sabah Bülteni', 'Akşam Bülteni', 'Haftanın Özeti', "Çanakkale'de Bugün", ...SPORT_DIGEST_TITLES]

function fold(s: string): string {
  return s.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i')
}

/** Accepts a raw id or a CMS edit URL (/admin/news/{id}/edit). */
export function parseNewsId(input: string): string {
  const s = input.trim()
  const m = s.match(/\/admin\/news\/([A-Za-z0-9_-]{4,64})/)
  return m ? m[1]! : s
}

// ── small UI pieces ─────────────────────────────────────────────────────────
function OptionGrid({ items, value, onChange, labels, cols = 3 }: { items: string[]; value: string; onChange: (v: string) => void; labels: Record<string, [string, string]>; cols?: number }) {
  return (
    <div className={cn('grid gap-1.5', cols === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
      {items.map((k) => (
        <button
          key={k}
          type="button"
          onClick={() => onChange(k)}
          className={cn(
            'rounded-lg border px-2 py-1.5 text-center text-[11px] font-bold transition',
            value === k ? 'border-red-600 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300' : 'border-[rgb(var(--color-border))] hover:bg-[rgb(var(--color-surface))]',
          )}
        >
          {labels[k]?.[0] ?? k}
          {labels[k]?.[1] ? <span className="block text-[10px] font-medium text-[rgb(var(--color-muted))]">{labels[k][1]}</span> : null}
        </button>
      ))}
    </div>
  )
}

/**
 * Ayar satırı (Aralık 2026 yeni düzen): kapalıyken başlık + o anki seçim görünür, tıklayınca açılır.
 * `open` yalnız ilk açılış durumudur; editör açıp kapattıkça değişmez.
 */
function Section({ title, value, hint, open = false, children }: { title: string; value?: string; hint?: React.ReactNode; open?: boolean; children: React.ReactNode }) {
  return (
    <details open={open} className="group border-b border-[rgb(var(--color-border))]">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-[rgb(var(--color-surface))] [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[13px] font-extrabold">{title}</span>
          {value ? <span className="truncate text-xs text-[rgb(var(--color-muted))]">{value}</span> : null}
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-[rgb(var(--color-muted))] transition-transform group-open:rotate-90" aria-hidden="true" />
      </summary>
      <div className="space-y-2 px-4 pb-4">
        {hint ? <div className="flex justify-end text-[10px] font-semibold text-[rgb(var(--color-muted))]">{hint}</div> : null}
        {children}
      </div>
    </details>
  )
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-2 text-xs">
      <span>{label}</span>
      <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className={cn('relative h-5 w-9 shrink-0 rounded-full transition', on ? 'bg-red-600' : 'bg-slate-300 dark:bg-slate-600')}>
        <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all', on ? 'left-[18px]' : 'left-0.5')} />
      </button>
    </label>
  )
}

function MusicPreview({ name }: { name: string }) {
  const [playing, setPlaying] = useState(false)
  const ref = useRef<HTMLAudioElement | null>(null)
  if (name === 'auto' || name === 'none') return null
  return (
    <button
      type="button"
      onClick={() => {
        if (playing) {
          ref.current?.pause()
          setPlaying(false)
          return
        }
        const a = new Audio(`/api/reels/music/${name}`)
        a.volume = 0.7
        a.onended = () => setPlaying(false)
        ref.current = a
        void a.play().then(() => setPlaying(true)).catch(() => setPlaying(false))
      }}
      className="inline-flex items-center gap-1 rounded-md border border-[rgb(var(--color-border))] px-2 py-0.5 text-[10px] font-bold"
    >
      {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />} {MUSIC_TEXT[name]?.[0] ?? name} dinle
    </button>
  )
}

// ── REELS-T1: template picker ───────────────────────────────────────────────
/** Şablon simgeleri: tek renk, aynı çizgi kalınlığı (emoji yok). */
const TEMPLATE_ICON: Partial<Record<ReelTemplateId, LucideIcon>> = {
  montaj_cizgili: Newspaper, montaj_konusan: Mic, montaj_halka: Search, montaj_gonderi: MessageSquareText, sosyal_haber: AudioWaveform, sahadan: Volume2, standart: Megaphone, orijinal: Volume2, temiz: Droplet, temiz_orijinal: Film, orijinal_filigran: Video, altyazili: Captions, altyazili_orijinal: AudioLines,
  d_son_dakika: Zap, d_spor: Medal, d_futbol: Trophy, d_ekonomi: ChartColumn, d_yerel: MapPin, d_asayis: ShieldCheck, d_dunya: Globe, d_magazin: Star, d_teknoloji: Cpu, d_turizm: Mountain, d_muzik: Music,
}

/**
 * HABER VİDEOSU YÜKLEME: haberin videosu YouTube / dış oynatıcıdaysa indirilmez; editör videonun
 * dosyasını (haklarına sahip olduğu) Video Kütüphanesi'ne yükler ya da oradan seçer ve habere bağlar.
 * Bundan sonra stüdyo ve otomatik paylaşım bu haberi o dosyayla hazırlar.
 */
function BindVideoBox({ pick, onBound }: { pick: NewsPick; onBound: (title: string | null) => void }) {
  const { active: shell } = useStudioShell()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const bind = async (v: PickedVideo | null) => {
    setBusy(true)
    setErr(null)
    const r = await reelsCall<{ title?: string }>('POST', `/api/admin/news/${pick.newsId}/reel-video`, { videoItemId: v ? v.id : null })
    setBusy(false)
    if (!r.ok) return setErr(r.error)
    onBound(v ? r.data.title ?? v.title : null)
    setOpen(false)
  }
  if (shell) return <BindVideoV2 bound={pick.boundVideo ?? null} youtube={pick.sourceVideoKind === 'youtube'} open={open} setOpen={setOpen} busy={busy} error={err} unbind={() => void bind(null)} picker={<ReelsVideoPicker value={null} onChange={(v) => v && void bind(v)} />} />
  return (
    <div className="mx-4 mt-3 space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-[11px] text-amber-900 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-100">
      {pick.boundVideo ? (
        <>
          <p><b>Bu haber yüklenen videoyla hazırlanıyor:</b> {pick.boundVideo}. Otomatik paylaşımlar da bu videoyu kullanır.</p>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => setOpen((o) => !o)} className="rounded-lg border border-amber-400 px-2 py-1 font-bold">Başka video seç</button>
            <button type="button" disabled={busy} onClick={() => void bind(null)} className="rounded-lg border border-amber-400 px-2 py-1 font-bold">Bağlantıyı kaldır</button>
          </div>
        </>
      ) : (
        <>
          <p><b>Bu haberin videosu {pick.sourceVideoKind === 'youtube' ? 'YouTube' : 'dış bir oynatıcıda'}.</b> YouTube videoları indirilmez; video şu an fotoğraflarla hazırlanır. Videonun dosyası sizdeyse (kendi çekiminiz, kendi kanalınızdan indirdiğiniz ya da izinli) yükleyin: bu haber bundan sonra hep o videoyla hazırlanır, otomatik paylaşım dahil.</p>
          <button type="button" disabled={busy} onClick={() => setOpen((o) => !o)} className="rounded-lg bg-amber-600 px-3 py-1.5 font-extrabold text-white">{open ? 'Kapat' : 'Videonun dosyasını yükle / seç'}</button>
        </>
      )}
      {open ? (
        <div className="rounded-lg bg-white p-2 text-[rgb(var(--color-fg))] dark:bg-slate-900">
          <ReelsVideoPicker value={null} onChange={(v) => v && void bind(v)} />
        </div>
      ) : null}
      {busy ? <p className="flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> Bağlanıyor…</p> : null}
      {err ? <p className="text-red-700">{err}</p> : null}
    </div>
  )
}

function TemplatePicker({ value, onChange, suggested, lookLabel }: { value: 'auto' | 'none' | ReelTemplateId; onChange: (v: 'auto' | 'none' | ReelTemplateId) => void; suggested: ReelTemplateId | 'kart'; lookLabel: string | null }) {
  const suggestedLabel = suggested === 'kart' ? 'Kategori Kartı' : reelTemplate(suggested).label
  const allGroups = useMemo(() => GALLERY_GROUPS.map((g) => ({ g, items: REEL_TEMPLATES.filter((t) => galleryGroupOf(t.id) === g.id) })).filter((x) => x.items.length > 0), [])
  // ŞABLON SÜZGECİ: başlık (grup) + arama; seçim tarayıcıda hatırlanır
  const [tq, setTq] = useState('')
  const [tg, setTg] = useState<string>('tum')
  useEffect(() => {
    try {
      const v = window.localStorage.getItem('reels.templateGroup')
      if (v && (v === 'tum' || allGroups.some((x) => x.g.id === v))) setTg(v)
    } catch {
      /* depolama kapalı */
    }
  }, [allGroups])
  const pickGroup = (id: string) => {
    setTg(id)
    try {
      window.localStorage.setItem('reels.templateGroup', id)
    } catch {
      /* depolama kapalı */
    }
  }
  const groups = useMemo(() => filterTemplateGroups(allGroups, { group: tg, q: tq }), [allGroups, tg, tq])
  const shownCount = groups.reduce((n, x) => n + x.items.length, 0)
  const totalCount = allGroups.reduce((n, x) => n + x.items.length, 0)
  // Arama yokken her grupta ilk PREVIEW_PER_GROUP şablon (seçili ve AI önerisi her zaman) gösterilir; «Tümünü göster» açar.
  const PREVIEW_PER_GROUP = 9
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const visibleItems = (gid: string, items: typeof REEL_TEMPLATES) => {
    if (tq.trim() || expanded.has(gid) || items.length <= PREVIEW_PER_GROUP) return items
    const head = items.slice(0, PREVIEW_PER_GROUP)
    const extra = items.filter((t, i) => i >= PREVIEW_PER_GROUP && (t.id === value || t.id === suggested))
    return [...head, ...extra]
  }
  return (
    <Section title="Şablon" open value={value === 'auto' ? `AI önerisi · ${suggestedLabel}` : value === 'none' ? 'Şablonsuz (eski düzen)' : reelTemplate(value).label}>
      <div className="space-y-3" role="radiogroup" aria-label="Reels şablonu">
        <button
          type="button"
          role="radio"
          aria-checked={value === 'auto'}
          onClick={() => onChange('auto')}
          title="AI medya editörü: haberde video varsa «Orijinal Ses + Altyazı» (videoların kendi sesi, cümleler ekranda), 3+ fotoğraf / video varsa «Altyazılı Haber» (müzikli montaj), daha az malzemede seslendirmeli kategori kartı. Bütün videolar ve fotoğraflar kullanılır."
          className={cn('flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition', value === 'auto' ? 'border-red-500/70 bg-red-500/[0.06]' : 'border-[rgb(var(--color-border))] hover:border-slate-400/60')}
        >
          <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', value === 'auto' ? 'bg-red-600 text-white' : 'bg-slate-500/10 text-[rgb(var(--color-fg))]')}><WandSparkles className="h-[18px] w-[18px]" strokeWidth={1.75} /></span>
          <span className="min-w-0 flex-1 text-xs">
            <b className="block text-[13px]">AI önerisi (varsayılan): {suggestedLabel}</b>
            <span className="block truncate text-[11px] text-[rgb(var(--color-muted))]">Haberin kategorisine göre seçilir · istersen aşağıdan başka şablon seç{lookLabel ? ` · kart: ${lookLabel}` : ''}</span>
          </span>
          {value === 'auto' ? <Check className="h-4 w-4 shrink-0 text-red-500" /> : null}
        </button>
        {/* ŞABLON ARAMA + BAŞLIK SÜZGECİ */}
        <div className="sticky top-0 z-10 -mx-1 space-y-1.5 bg-[rgb(var(--color-card))] px-1 pb-1.5 pt-0.5">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[rgb(var(--color-muted))]" aria-hidden="true" />
            <input
              type="search"
              value={tq}
              onChange={(e) => setTq(e.target.value)}
              placeholder={`Şablon ara (${totalCount}) — ör. deprem, asayiş, müzikli`}
              aria-label="Şablon ara"
              className="w-full rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg))] py-1.5 pl-8 pr-7 text-[12px]"
            />
            {tq ? (
              <button type="button" aria-label="Aramayı temizle" onClick={() => setTq('')} className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-fg))]">
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </label>
          <div className="flex gap-1 overflow-x-auto pb-0.5 [scrollbar-width:thin]" role="tablist" aria-label="Şablon başlıkları">
            {[{ id: 'tum', label: 'Tümü', n: totalCount }, ...allGroups.map((x) => ({ id: x.g.id, label: x.g.label.replace(/ şablonları$/, ''), n: x.items.length }))].map((c) => (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={tg === c.id}
                onClick={() => pickGroup(c.id)}
                className={cn('shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold transition', tg === c.id ? 'border-red-500/70 bg-red-500/10 text-red-600' : 'border-[rgb(var(--color-border))] text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-fg))]')}
              >
                {c.label} <span className="opacity-60">{c.n}</span>
              </button>
            ))}
          </div>
          {tq || tg !== 'tum' ? (
            <p className="text-[10px] text-[rgb(var(--color-muted))]">
              {shownCount} şablon gösteriliyor
              {value !== 'auto' && value !== 'none' && !groups.some((x) => x.items.some((t) => t.id === value)) ? ' · seçili şablon bu süzgecin dışında' : ''}
            </p>
          ) : null}
        </div>
        {!groups.length ? (
          <p className="rounded-lg border border-dashed border-[rgb(var(--color-border))] p-4 text-center text-[12px] text-[rgb(var(--color-muted))]">
            Eşleşen şablon yok.{' '}
            <button type="button" className="font-semibold underline" onClick={() => (setTq(''), pickGroup('tum'))}>Süzgeci temizle</button>
          </p>
        ) : null}
        {groups.map(({ g, items }) => (
          <div key={g.id} className="space-y-1.5">
            <p className="flex items-baseline gap-2 text-[10px] font-bold uppercase tracking-wider text-[rgb(var(--color-muted))]">
              {g.label}
              <span className="truncate font-medium normal-case tracking-normal opacity-70">{g.hint}</span>
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {visibleItems(g.id, items).map((t) => {
                // kategori şablonlarının (k_…) kendi simgesi yok: ortak simge (yoksa sayfa çöküyordu)
                const Icon = TEMPLATE_ICON[t.id] ?? Sparkles
                const on = value === t.id
                const silent = !templateHasVoice(t)
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    title={`${t.label}${silent ? ' · seslendirme yok' : ''}\n${t.description}`}
                    onClick={() => onChange(t.id)}
                    className={cn('group relative flex flex-col overflow-hidden rounded-xl border text-left transition', on ? 'border-red-500 ring-2 ring-red-500/60' : 'border-[rgb(var(--color-border))] hover:border-slate-400/70')}
                  >
                    <span className="relative block aspect-[9/16] w-full overflow-hidden bg-slate-800">
                      {/* gerçek render motorundan örnek kare; yüklenemezse simge kalır */}
                      <span className="absolute inset-0 flex items-center justify-center text-white/70"><Icon className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" /></span>
                      <HoverClip poster={templatePreviewUrl(t.id)} clip={templateClipUrl(t.id)} alt="" className="absolute inset-0" />
                      {silent ? <span className="absolute right-1 top-1 rounded-full bg-black/55 p-0.5"><VolumeX className="h-3 w-3 text-white" aria-label="Seslendirme yok" /></span> : null}
                      {t.id === suggested && !on ? <span className="absolute left-1 top-1 rounded bg-red-600 px-1 text-[9px] font-bold text-white">AI önerisi</span> : null}
                      {on ? <span className="absolute left-1 top-1 rounded-full bg-red-600 p-0.5"><Check className="h-3 w-3 text-white" /></span> : null}
                    </span>
                    <span className={cn('line-clamp-2 block px-1.5 py-1 text-[11px] font-semibold leading-tight', on && 'text-red-600')}>{t.label}</span>
                  </button>
                )
              })}
            </div>
            {!tq.trim() && items.length > PREVIEW_PER_GROUP ? (
              <button
                type="button"
                onClick={() => setExpanded((cur) => { const n = new Set(cur); if (n.has(g.id)) n.delete(g.id); else n.add(g.id); return n })}
                className="w-full rounded-lg py-1 text-[11px] font-semibold text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-fg))]"
                aria-expanded={expanded.has(g.id)}
              >
                {expanded.has(g.id) ? 'Daha az göster' : `Tümünü göster (${items.length})`}
              </button>
            ) : null}
          </div>
        ))}
        <button
          type="button"
          role="radio"
          aria-checked={value === 'none'}
          onClick={() => onChange('none')}
          className={cn('w-full rounded-lg border border-dashed px-2 py-1.5 text-[11px] font-medium', value === 'none' ? 'border-red-500/70 text-red-500' : 'border-[rgb(var(--color-border))] text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-fg))]')}
        >
          Şablonsuz — eski düzen (Dinamik / Bülten / Kart)
        </button>
      </div>
      <p className="flex items-center gap-1 text-[10px] text-[rgb(var(--color-muted))]">
        <VolumeX className="h-3 w-3" /> seslendirme yok · «Öneri» bu habere önerilen · görüntüler aynı örnek haberden gerçek şablon çıktısıdır (temsilî AI görseli)
      </p>
    </Section>
  )
}

// ── main ────────────────────────────────────────────────────────────────────
/**
 * VIDEO-MERKEZI: `lockedMode` shows one flow (Video Merkezi «Kendi videonu yükle» / «Günün bülteni»)
 * without the old tab bar; `onBack` returns to Video Merkezi.
 */
/** Bugünse saat, değilse gün + saat («1 Ara 22:03»). */
function pickerTime(ms: number): string {
  const d = new Date(ms)
  const sameDay = d.toDateString() === new Date().toDateString()
  return sameDay
    ? d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export function ReelsStudio({ lockedMode, onBack }: { lockedMode?: 'upload' | 'digest'; onBack?: () => void } = {}) {
  // V2 kabuğunda ekran adı ve geri düğmesi üst çubuktadır; ikinci kez yazılmaz
  const { active: shell } = useStudioShell()
  const [mode, setMode] = useState<Mode>(lockedMode ?? 'single')
  const [tab, setTab] = useState<Tab>('settings')
  const [ready, setReady] = useState(false)

  // data
  const [news, setNews] = useState<NewsPick[]>([])
  const [newsLoading, setNewsLoading] = useState(false)
  const [newsError, setNewsError] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<'all' | 'video' | 'media' | 'canakkale' | 'featured'>('all')
  const [pv, setPv] = useState<PersonasView | null>(null)
  const [voices, setVoices] = useState<VoicesResponse | null>(null)
  const [usage, setUsage] = useState<Usage | null>(null)

  // single
  const [picked, setPicked] = useState<NewsPick | null>(null)
  const [personaId, setPersonaId] = useState<string>('') // '' = AI editor picks
  const [presenterChar, setPresenterChar] = useState<string>('') // '' = ayarlardaki varsayılan
  const [videoLang, setVideoLang] = useState<'tr' | 'en' | 'ru' | 'de'>('tr')
  const [voiceOverride, setVoiceOverride] = useState('')
  const [script, setScript] = useState('')
  const [scriptSource, setScriptSource] = useState<'ai' | 'rules' | 'studio' | null>(null)
  // NAHABER VOICE EDITOR: anlatım seçenekleri, kalite denetiminin haber metni ve işlemden önceki metin
  const [voiceOpts, setVoiceOpts] = useState<VoiceEditorOptions>(VOICE_OPTIONS_DEFAULT)
  const [voiceRef, setVoiceRef] = useState<{ source: VoiceSource; voice: string | null; opts: string } | null>(null)
  const typed = useNewsSource(picked?.newsId ?? null, !voiceRef && !!script.trim(), voiceOpts.notes)
  const voiceSource = voiceRef?.source ?? typed.source
  const factGate = useFactGate(script, voiceSource)
  const [scriptUndo, setScriptUndo] = useState<{ text: string; source: 'ai' | 'rules' | 'studio' | null } | null>(null)
  const [intro, setIntro] = useState('soft')
  const [outro, setOutro] = useState('mini')
  const [music, setMusic] = useState('auto')
  // MÜZİK DEPOSU: '' = haberin kategorisinin müziği (otomatik)
  const [musicTrackId, setMusicTrackId] = useState('')
  const [libTracks, setLibTracks] = useState<Array<{ id: string; name: string; active: boolean; categories: string[]; isDefault?: boolean; url?: string }>>([])
  const [cover, setCover] = useState('kategori')
  const [layout, setLayout] = useState('dinamik')
  // REELS-T1: reel template ('auto' = suggested by the story)
  const [template, setTemplate] = useState<'auto' | 'none' | ReelTemplateId>('auto')
  /** VİDEO EFEKTİ: '' = şablonun varsayılanı · 'none' = efektsiz */
  const [effect, setEffect] = useState('')
  const [sticker, setSticker] = useState('')
  const [extras, setExtras] = useState<MontageExtras>({})
  // ŞABLON AYARLARI: hazır / kayıtlı tasarımlar, seçili olan ve konuşma hızı
  const [presets, setPresets] = useState<TemplatePreset[]>(BUILTIN_PRESETS)
  const [presetId, setPresetId] = useState('')
  const [rate, setRate] = useState(1)
  // KENDİ ŞABLONUN: sürükle-bırak ile kurulan şablonlar; seçili olan şablon seçiminin yerine geçer
  const [customList, setCustomList] = useState<CustomTemplate[]>([])
  const [customTpl, setCustomTpl] = useState<CustomTemplate | null>(null)
  const [builderOpen, setBuilderOpen] = useState(false)
  useEffect(() => {
    void reelsCall<{ templates: CustomTemplate[] }>('GET', '/api/admin/social/reels/custom-templates').then((r) => {
      if (r.ok) setCustomList(r.data.templates)
    })
  }, [])
  useEffect(() => {
    void reelsCall<{ presets: TemplatePreset[] }>('GET', '/api/admin/social/reels/presets').then((r) => {
      if (r.ok) setPresets(r.data.presets)
    })
  }, [])
  const applyPreset = useCallback((p: TemplatePreset) => {
    setTemplate(p.base)
    setPresetId(p.id)
    setVoiceOverride(p.voice ?? '')
    setRate(p.rate ?? 1)
    setMusic(p.music ?? 'auto')
    setMusicTrackId(p.musicTrackId ?? '')
    if (p.intro) setIntro(p.intro)
    if (p.outro) setOutro(p.outro)
  }, [])
  /** Şablon elle seçilince: o şablonun kayıtlı ayarı varsa onunla gelir. */
  const chooseTemplate = (v: 'auto' | 'none' | ReelTemplateId) => {
    const saved = v !== 'auto' && v !== 'none' ? presets.find((p) => p.id === templateDefaultId(v)) : null
    // giriş yazısı ile okuma metni ayrı şeyler: editörün yazmadığı metin tarz değişince taşınmaz
    if ((v === ORIGINAL_OVERLAY_ID) !== (template === ORIGINAL_OVERLAY_ID) && scriptSource !== 'studio') (setScript(''), setScriptSource(null))
    if (saved) return applyPreset(saved)
    setTemplate(v)
    setPresetId('')
  }
  // ŞABLON GALERİSİ «Stüdyoda önizle»: ?template=<id>
  useEffect(() => {
    try {
      const t = new URLSearchParams(window.location.search).get('template')
      const id = resolveTemplateId(t)
      if (id) setTemplate(id)
    } catch {
      // ignore
    }
  }, [])
  // REELS-T1 «Video yükle»: the user's own / library video as the reel media
  const [ownVideo, setOwnVideo] = useState<PickedVideo | null>(null)
  // HABERDEN-VIDEO: «Tek haber» → «Metinden Video» with the chosen video type
  const [storyStyle, setStoryStyle] = useState<StoryStyle>('haber')
  const [storyNews, setStoryNews] = useState<{ newsId: string; style: StoryStyle } | null>(null)
  const single = mode === 'single' || mode === 'upload'
  /** telefon: haber seçilince önizleme/üretim alanına kaydır (Instagram'daki «ileri» adımı gibi) */
  const previewRef = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (!picked?.newsId || typeof window === 'undefined' || !window.matchMedia('(max-width: 767px)').matches) return
    previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [picked?.newsId])
  const [result, setResult] = useState<ReelResult | null>(null)
  /** «Otomatik» üretimde sunucunun (AI yönetmenin) gerçekten kullandığı şablon */
  const [autoUsed, setAutoUsed] = useState<{ newsId: string; tpl: ReelTemplateId } | null>(null)
  const [busy, setBusy] = useState<null | 'plan' | 'render' | 'approve' | 'digest' | 'write'>(null)
  const [error, setError] = useState<string | null>(null)
  const [shareFmt, setShareFmt] = useState<'reel' | 'video_story' | 'carousel' | 'tiktok'>('reel')

  // digest
  const [selected, setSelected] = useState<NewsPick[]>([])
  const [dTitle, setDTitle] = useState(DIGEST_TITLES[0]!)
  const [dIntro, setDIntro] = useState('list')
  const [dTransition, setDTransition] = useState('fade')
  const [dOutro, setDOutro] = useState('mini')
  const [dMusic, setDMusic] = useState('modern')
  const [dCover, setDCover] = useState('manset')
  const [dPersonaMode, setDPersonaMode] = useState<'single' | 'perStyle'>('single')
  // İmza: NaHaber / imzasız / özel (ad, @kullanıcı)
  const [dSig, setDSig] = useState<{ mode: 'nahaber' | 'none' | 'custom'; name: string; handle: string }>({ mode: 'nahaber', name: '', handle: '' })
  const [digest, setDigest] = useState<Digest | null>(null)
  // GELİŞME HABERİ: aynı olayın haberleri saat saat anlatılır; metin haber kimliğiyle tutulur ki sıra değişince kaybolmasın
  const [dev, setDev] = useState(false)
  const [segs, setSegs] = useState<Record<string, DevelopmentSegment>>({})
  const [segSource, setSegSource] = useState<DevelopmentPlan['source'] | null>(null)
  const digestMax = dev ? DEVELOPMENT_MAX : 7

  // Haber seçici: arama + süzgeç sunucuda (yalnız son 80 haberde değil); «Daha fazla» imleçle devam eder.
  const [newsNext, setNewsNext] = useState<number | null>(null)
  const filterRef = useRef(filter)
  filterRef.current = filter
  const newsSeq = useRef(0)
  const loadNews = useCallback(async (query: string, opts: { filter?: typeof filter; before?: number | null } = {}) => {
    const f = opts.filter ?? filterRef.current
    const seq = ++newsSeq.current
    setNewsLoading(true)
    setNewsError(null)
    const qs = new URLSearchParams({ q: query, filter: f })
    if (opts.before) qs.set('before', String(opts.before))
    const r = await reelsCall<{ items: NewsPick[]; nextBefore: number | null }>('GET', `/api/admin/social/reels/news?${qs.toString()}`)
    if (seq !== newsSeq.current) return
    setNewsLoading(false)
    if (!r.ok) return setNewsError(r.error)
    setNews((cur) => {
      if (!opts.before) return r.data.items
      const seen = new Set(cur.map((n) => n.newsId))
      return [...cur, ...r.data.items.filter((n) => !seen.has(n.newsId))]
    })
    setNewsNext(r.data.nextBefore ?? null)
  }, [])
  // CANLI ARAMA: 2 harften itibaren yazdıkça aranır (Enter beklenmez)
  const searchNow = useLiveSearch(q, (v) => loadNews(v))
  const loadPersonas = useCallback(async () => {
    const r = await reelsCall<PersonasView>('GET', '/api/admin/social/reels/personas')
    if (r.ok) {
      setPv(r.data)
      setIntro((v) => (v === 'soft' ? r.data.defaults.intro : v))
      setOutro((v) => (v === 'mini' ? r.data.defaults.outro : v))
      setMusic((v) => (v === 'auto' ? r.data.defaults.music : v))
      setCover((v) => (v === 'kategori' ? r.data.defaults.cover ?? 'kategori' : v))
      setLayout((v) => (v === 'dinamik' ? r.data.defaults.layout ?? 'dinamik' : v))
    }
  }, [])
  const loadUsage = useCallback(async () => {
    const r = await reelsCall<{ usage: Usage }>('GET', '/api/admin/social/reels/tts-usage')
    if (r.ok) setUsage(r.data.usage)
  }, [])
  const loadVoices = useCallback(async () => {
    const r = await reelsCall<VoicesResponse>('GET', '/api/admin/social/reels/voices')
    if (r.ok) setVoices(r.data)
  }, [])

  useEffect(() => {
    const unsub = auth.onAuthStateChanged((u) => {
      if (!u) return
      setReady(true)
      void loadNews('')
      void loadPersonas()
      void loadUsage()
      void loadVoices()
    })
    return () => unsub()
  }, [loadNews, loadPersonas, loadUsage, loadVoices])

  // HABERDEN-VIDEO: ?storyNewsId=…&style=… from the news list «Metinden video»
  // VIDEO-MERKEZI: ?mode=upload|digest|library|media|story opens that tab (Video Merkezi kartları)
  useEffect(() => {
    try {
      const m = new URLSearchParams(window.location.search).get('mode')
      if (lockedMode) return
      if (m === 'upload' || m === 'digest' || m === 'library' || m === 'media' || m === 'story' || m === 'single') setMode(m)
    } catch {
      // ignore
    }
  }, [])
  // KAYDEDİLEN REELS (18 Ara 2026): sekme adrese yazılır; menüdeki «Kaydedilen Reels» doğru yanar, adres paylaşılabilir/yenilenebilir
  const lastMode = useRef<Mode | null>(null)
  useEffect(() => {
    // Yalnız sekme gerçekten değişince yazılır (ilk çizimde adres okunur, yukarıdaki etki)
    const prev = lastMode.current
    lastMode.current = mode
    if (prev === null || prev === mode || lockedMode) return
    try {
      const u = new URL(window.location.href)
      if (!u.pathname.startsWith('/admin/media-studio/reels') || u.pathname.startsWith('/admin/media-studio/reels/')) return
      const cur = u.searchParams.get('mode') ?? 'single'
      if (cur === mode) return
      if (mode === 'single') u.searchParams.delete('mode')
      else u.searchParams.set('mode', mode)
      // Next.js yalnız kendi işareti olmayan çağrıyı useSearchParams'a yansıtır: durum null verilir
      window.history.replaceState(null, '', `${u.pathname}${u.search}${u.hash}`)
    } catch {
      // ignore
    }
  }, [mode, lockedMode])
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search)
      const id = q.get('storyNewsId')
      if (!id || lockedMode) return
      const st = q.get('style')
      setStoryNews({ newsId: id, style: st && (STORY_STYLES as readonly string[]).includes(st) ? (st as StoryStyle) : 'haber' })
      setMode('story')
    } catch {
      // ignore
    }
  }, [])

  // ?mode=digest&newsIds=a,b,c — Haberler listesinde seçilen haberler «Tek videoda»
  const digestPreset = useRef(false)
  useEffect(() => {
    try {
      if (digestPreset.current || !news.length) return
      const ids = (new URLSearchParams(window.location.search).get('newsIds') ?? '').split(',').map((x) => x.trim()).filter(Boolean)
      const story = new URLSearchParams(window.location.search).get('gelisme') === '1'
      ids.splice(story ? DEVELOPMENT_MAX : 7)
      if (!ids.length) return
      digestPreset.current = true
      if (story) {
        setDev(true)
        setDTitle(DEVELOPMENT_TITLE)
        // «Gelişme haberi hazırla»ya basıldı: metin beklemeden yazılır
        if (ids.length >= 2) void writeDevelopment(ids)
      }
      setSelected(ids.map((id) => news.find((x) => x.newsId === id) ?? { newsId: id, title: id, category: '', city: null, citySlug: null, publishedAt: null, imageUrl: null, hasVideo: false, mediaOk: false, approved: false, featured: false }))
      setMode('digest')
    } catch {
      // ignore
    }
  }, [news])

  // SPOR BÜLTENİ: seçilenlerin hepsi futbol/spor ise başlık kendiliğinden spor başlığı olur (elle seçilen başlığa dokunulmaz)
  const titleTouched = useRef(false)
  useEffect(() => {
    if (dev || titleTouched.current || !selected.length) return
    const sug = suggestDigestTitle(selected.map((x) => x.category))
    setDTitle((cur) => (sug && (cur === DIGEST_TITLES[0] || SPORT_DIGEST_TITLES.includes(cur as never)) ? sug : !sug && SPORT_DIGEST_TITLES.includes(cur as never) ? DIGEST_TITLES[0]! : cur))
  }, [selected, dev])

  // BAŞLIK TAMAMLAMA: listede olmayan haber (ör. Haberler'den «Tek videoda» ile gelen) önce kimliğiyle eklenir;
  // başlık, kategori ve görsel sunucudan alınıp yerine konur (önizlemede ve bültende kimlik yazmasın).
  const titleFetched = useRef(new Set<string>())
  useEffect(() => {
    const missing = [...selected, ...(picked ? [picked] : [])].filter((x) => x.title === x.newsId && !titleFetched.current.has(x.newsId)).map((x) => x.newsId)
    if (!missing.length) return
    missing.forEach((id) => titleFetched.current.add(id))
    void reelsCall<{ items: NewsPick[] }>('GET', `/api/admin/social/reels/news?ids=${encodeURIComponent(missing.join(','))}`).then((r) => {
      if (!r.ok || !r.data.items.length) return
      const by = new Map(r.data.items.map((x) => [x.newsId, x]))
      setSelected((cur) => cur.map((x) => by.get(x.newsId) ?? x))
      setPicked((cur) => (cur && by.has(cur.newsId) && cur.title === cur.newsId ? by.get(cur.newsId)! : cur))
    })
  }, [selected, picked])

  // ?newsId= from the news list «Stüdyoda önizle»
  useEffect(() => {
    try {
      const id = new URLSearchParams(window.location.search).get('newsId')
      if (id && news.length && !picked) {
        const n = news.find((x) => x.newsId === id)
        if (n) setPicked(n)
        else setPicked({ newsId: id, title: id, category: '', city: null, citySlug: null, publishedAt: null, imageUrl: null, hasVideo: false, mediaOk: false, approved: false, featured: false })
      }
    } catch {
      // ignore
    }
  }, [news, picked])

  const shown = useMemo(() => {
    return news.filter((n) => {
      if (filter === 'video') return n.hasVideo
      if (filter === 'media') return n.mediaOk
      if (filter === 'canakkale') return n.citySlug === 'canakkale' || fold(n.city ?? '') === 'canakkale'
      if (filter === 'featured') return n.featured
      return true
    })
  }, [news, filter])

  // AI'ın önerdiği sunucu yalnız o haber içindir; editörün elle seçtiği sunucu korunur
  const autoPersona = useRef(false)
  // halka / ad / gönderi bir habere aittir: başka haber seçilince taşınmaz
  const extrasFor = picked?.newsId
  useEffect(() => setExtras({}), [extrasFor])
  const pickSingle = (n: NewsPick) => {
    if (autoPersona.current) {
      autoPersona.current = false
      setPersonaId('')
    }
    setPicked(n)
    setResult(null)
    setScript('')
    setScriptSource(null)
    setVoiceRef(null)
    // ek bilgi bir habere aittir: başka haber seçilince taşınmaz
    setVoiceOpts(({ notes: _notes, ...rest }) => rest)
    setScriptUndo(null)
    setError(null)
  }
  const toggleDigest = (n: NewsPick) => {
    setDigest(null)
    setSelected((cur) => (cur.some((x) => x.newsId === n.newsId) ? cur.filter((x) => x.newsId !== n.newsId) : cur.length >= digestMax ? cur : [...cur, n]))
  }
  const move = (i: number, d: -1 | 1) =>
    setSelected((cur) => {
      const j = i + d
      if (j < 0 || j >= cur.length) return cur
      const next = [...cur]
      ;[next[i], next[j]] = [next[j]!, next[i]!]
      return next
    })

  // REELS-T1: the template the studio will use (Otomatik = suggested by the story)
  const suggestedTpl: ReelTemplateId = mode === 'upload' && ownVideo ? 'sosyal_haber' : recommendTemplate({ hasVideo: picked?.videoKind === 'file' || (!!picked?.hasVideo && picked?.videoKind == null), categoryId: picked?.category ?? null, headline: picked?.title ?? null })
  // «Otomatik» sunucudaki AI medya editörüyle aynı karar: haberin kullanılabilir fotoğraf/videosu varsa
  // Standart Haber, yoksa kategori kartı (hassas haberde sunucu yine karta düşebilir). Önceden burada
  // hep «kategori kartı» gösteriliyordu ama sunucu Standart Haber üretiyordu.
  // KATEGORİ KURALI (Aralık 2026): düğmedeki şablon adı sunucunun otomatik seçimiyle aynı (defaultTemplateFor)
  // KATEGORİ ÖNERİSİ (8 Ara): Ayarlar › Kategori önerileri — sunucudaki sırayla aynı (hassas haber öneriyi geçer)
  const recipe = picked ? resolveCategoryRecipe(picked.category || null, parseCategoryRecipes(voices?.settings.categoryRecipes)) : null
  // AI ÖNERİSİ (varsayılan gönderim): editör başka şablon seçse de öneri ızgarada işaretli kalır
  const aiPick = !(mode === 'upload' && ownVideo) && !!picked && picked.mediaOk
    ? (() => {
        const m = { videos: picked.hasVideo && picked.videoKind !== 'youtube' && picked.videoKind !== 'embed' ? 1 : 0, photos: picked.imageUrl ? 1 : 0, sensitive: avoidIncidentFootage({ title: picked.title }), categoryId: picked.category || null, headline: picked.title }
        if (!m.sensitive && recipe && recipe.from.template !== 'sistem' && recipe.template !== 'auto') return recipe.template !== 'd_teknoloji' && m.videos + m.photos < 1 ? 'kart' : recipe.template
        return defaultTemplateFor(m).template
      })()
    : null
  const autoRule = template === 'auto' ? aiPick : null
  const recipeEffect = template === 'auto' && recipe && recipe.from.effect !== 'sistem' && recipe.effect !== 'template' ? (recipe.effect === 'none' ? null : recipe.effect) : undefined
  const autoStandard = !!autoRule && autoRule !== 'kart'
  const categoryCard = template === 'auto' && !(mode === 'upload' && ownVideo) && !autoStandard
  const effectiveTpl: ReelTemplateId | null = categoryCard ? null : autoStandard ? (autoRule as ReelTemplateId) : template === 'auto' ? suggestedTpl : template === 'none' ? null : template
  const tplVoice = !effectiveTpl || templateHasVoice(reelTemplate(effectiveTpl))

  const opts = () => ({
    personaId: personaId || null,
    presenterCharacterId: presenterChar || null,
    lang: videoLang === 'tr' ? null : videoLang,
    voice: voiceOverride || null,
    intro,
    outro,
    music,
    cover,
    layout,
    template: template === 'none' ? null : template,
    effect: effect || null,
    sticker: sticker || null,
    extras: customTpl ? null : parseExtras(extras, effectiveTpl),
    videoItemId: mode === 'upload' && ownVideo ? ownVideo.id : null,
    musicTrackId: musicTrackId || null,
    rate: rate !== 1 ? rate : null,
    presetId: presetId || null,
    customTemplateId: customTpl?.id ?? null,
    // önizlenen metin (AI editörün ya da editörün yazdığı) aynen okunur; sunucu metni yeniden yazdırmaz
    // Orijinal Video + Giriş Yazısı: yalnız editörün yazdığı giriş yazısı gider (AI'ın okuma metni ekrana basılmaz)
    voiceText: script.trim() && (effectiveTpl !== ORIGINAL_OVERLAY_ID || scriptSource === 'studio') ? script.trim() : null,
    // metin boşsa üretim sırasında AI bu seçeneklerle yazar
    voiceOptions: voiceOpts,
  })

  const plan = async (action: VoiceActionId = 'yeniden') => {
    if (!picked) return
    const before = script.trim() ? { text: script, source: scriptSource } : null
    setBusy('plan')
    setError(null)
    const r = await reelsCall<{ result: ReelResult }>('POST', '/api/admin/social/reels/render', { newsId: picked.newsId, dryRun: true, personaId: personaId || null, intro, outro, music, voiceOptions: voiceOpts, ...(action !== 'yeniden' ? { voiceAction: action, actionText: script } : {}), ...(effectiveTpl === ORIGINAL_OVERLAY_ID ? { template: ORIGINAL_OVERLAY_ID } : {}) })
    setBusy(null)
    if (!r.ok) return setError(r.error)
    setScriptUndo(before)
    setVoiceRef(r.data.result.voiceSource ? { source: r.data.result.voiceSource, voice: r.data.result.voice ?? null, opts: JSON.stringify(voiceOpts) } : null)
    setScript(r.data.result.voiceText ?? '')
    setScriptSource(r.data.result.editor ?? 'rules')
    if (!personaId && r.data.result.persona) {
      autoPersona.current = true
      setPersonaId(r.data.result.persona.id)
    }
  }

  const render = async (force: boolean) => {
    if (!picked) return
    if (mode === 'upload' && !ownVideo) return setError('Önce bir video yükleyin veya kütüphaneden seçin.')
    if (script.trim().length > scriptLimit) return setError(`Seslendirme metni ${script.trim().length} karakter; seçtiğiniz sınır ${scriptLimit}. «Daha kısa» ile kısaltın ya da sınırı yükseltin.`)
    const unchecked = !introText && script.trim() ? sourceGate(typed.state) ?? factGate.blocked : null
    if (unchecked) return setError(unchecked)
    setBusy('render')
    setError(null)
    // REELS-12: background job + polling (a video reel can take several minutes)
    const r = await reelsJob<{ result: ReelResult }>('/api/admin/social/reels/render', { newsId: picked.newsId, force, ...opts(), async: true })
    setBusy(null)
    void loadUsage()
    if (!r.ok) return setError(r.error)
    setResult(r.data.result)
    const used = template === 'auto' && !customTpl ? resolveTemplateId(r.data.result.template) : null
    if (used) setAutoUsed({ newsId: picked.newsId, tpl: used })
    if (r.data.result.voiceText && scriptSource !== 'studio') {
      setScript(r.data.result.voiceText)
      setScriptSource(r.data.result.editor ?? null)
    }
  }

  /** V2'de onay, düğmenin yanında açılan ikinci adımla alınır (`confirmed`); pencere açılmaz. */
  const approveMedia = async (approve: boolean, confirmed = false) => {
    if (!picked) return
    if (approve && !confirmed && !(await askConfirm('Bu haberin görselini/videosunu Reels\'te kullanma hakkımız olduğunu onaylıyor musunuz? Onay sizin adınıza kaydedilir.', { ok: 'Hakkımız var, onayla' }))) return
    setBusy('approve')
    const r = await reelsCall<{ approved: boolean }>('POST', '/api/admin/social/reels/media-approval', { newsId: picked.newsId, approve })
    setBusy(null)
    if (!r.ok) return setError(r.error)
    const upd = { ...picked, approved: approve, mediaOk: approve || picked.mediaOk }
    setPicked(upd)
    setNews((cur) => cur.map((n) => (n.newsId === upd.newsId ? upd : n)))
  }

  const toggleDev = (on: boolean) => {
    setDev(on)
    setDigest(null)
    if (!titleTouched.current) setDTitle(on ? DEVELOPMENT_TITLE : DIGEST_TITLES[0]!)
    if (!on) setSelected((cur) => cur.slice(0, 7))
  }
  const clockOf = (n: NewsPick) => segs[n.newsId] ?? istanbulClock(n.sourceAt)
  const writeDevelopment = async (ids: string[]) => {
    setBusy('write')
    setError(null)
    setDigest(null)
    const r = await reelsJob<{ plan: DevelopmentPlan }>('/api/admin/social/reels/digest', { action: 'write', newsIds: ids, development: true })
    setBusy(null)
    if (!r.ok) return setError(r.error)
    setSegs(Object.fromEntries(r.data.plan.segments.map((s) => [s.newsId, s])))
    setSegSource(r.data.plan.source)
    if (!titleTouched.current) setDTitle(r.data.plan.title)
  }

  const buildDigest = async () => {
    if (selected.length < 2) return
    setBusy('digest')
    setError(null)
    // arka plan işi: uzun toplu video 100 s'lik istek sınırına takılmaz
    const r = await reelsJob<{ digest: Digest }>('/api/admin/social/reels/digest', {
      newsIds: selected.map((s) => s.newsId),
      title: dTitle,
      ...(dev ? { development: true, ...(selected.every((s) => segs[s.newsId]) ? { segments: selected.map((s) => segs[s.newsId]) } : {}) } : {}),
      intro: dIntro,
      transition: dTransition,
      outro: dOutro,
      music: dMusic,
      cover: dCover,
      personaMode: dPersonaMode,
      personaId: personaId || null,
      signature: dSig,
      async: true,
    }, undefined, LONG_JOB_MAX_MS)
    setBusy(null)
    void loadUsage()
    if (!r.ok) return setError(r.error)
    setDigest(r.data.digest)
    if (!shell) setTab('share') // V2'de önce sonuç görülür
  }

  const personas = pv?.personas ?? []
  const introText = effectiveTpl === ORIGINAL_OVERLAY_ID
  /** Yazarken metin kesilmez; seçilen sınırı aşan metin üretime gönderilmez. */
  const scriptLimit = introText ? VOICE_TEXT_MAX : voiceOpts.limit
  const voicePanel = introText || !picked ? null : (
    <VoiceEditorPanel
      studio={!!shell}
      value={voiceOpts}
      onChange={setVoiceOpts}
      text={script}
      busy={busy === 'plan'}
      onAction={(id) => void plan(id)}
      onUndo={scriptUndo ? () => (setScript(scriptUndo.text), setScriptSource(scriptUndo.source), setScriptUndo(null)) : null}
      undoLabel={scriptUndo?.source === 'studio' ? 'Benim metnime dön' : 'Önceki metne dön'}
      stale={!!voiceRef && voiceRef.opts !== JSON.stringify(voiceOpts)}
      source={voiceSource}
      sourceFailed={typed.state === 'failed'}
      voice={voiceOverride || voiceRef?.voice || null}
      rate={rate}
      spoken={tplVoice}
      gate={factGate}
      canApplyPauses
    />
  )
  const activePersona = personas.find((p) => p.id === personaId) ?? null
  const videoUrl = mode === 'digest' ? digest?.url : result?.url

  const videoBound = (title: string | null) => {
    if (!picked) return
    const upd = { ...picked, boundVideo: title, videoKind: title ? ('file' as const) : picked.sourceVideoKind, hasVideo: !!title || picked.sourceVideoKind !== 'none' }
    setPicked(upd)
    setNews((cur) => cur.map((n) => (n.newsId === upd.newsId ? upd : n)))
    setResult(null)
  }
  const setPostTheme = async (v: boolean) => {
    const r = await reelsCall<PersonasView>('POST', '/api/admin/social/reels/personas', { postTheme: v ? 'nahaber' : 'onyeditivi' })
    if (r.ok) setPv(r.data)
  }
  const setAlwaysUseMedia = async (v: boolean) => {
    const r = await reelsCall<PersonasView>('POST', '/api/admin/social/reels/personas', { alwaysUseMedia: v })
    if (r.ok) {
      setPv(r.data)
      void loadNews(q)
    }
  }
  const saveDefaults = async () => {
    const r = await reelsCall<PersonasView>('POST', '/api/admin/social/reels/personas', single ? { intro, outro, music, cover, layout } : isTrackId(dMusic) ? {} : { music: dMusic })
    if (r.ok) setPv(r.data)
    return r.ok
  }
  const loadTracks = () => {
    if (!libTracks.length) void reelsCall<{ tracks: typeof libTracks }>('GET', '/api/admin/social/reels/music').then((r) => r.ok && setLibTracks(r.data.tracks))
  }
  const builder = (
    <CustomTemplateBuilder
      sample={{
        headline: picked?.title || 'Sağanak yağış caddeleri göle çevirdi',
        caption: script.trim().split(/(?<=[.!?])\s+/)[0]?.slice(0, 90) || 'Ekipler sabahtan bu yana bölgede çalışıyor.',
        category: (picked?.category || 'Gündem').toLocaleUpperCase('tr-TR'),
        place: picked?.city ?? null,
        dateLabel: new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }),
        imageUrl: picked?.imageUrl ?? null,
      }}
      activeId={customTpl?.id ?? null}
      onUse={(t) => (setCustomTpl(t), setResult(null))}
      onSaved={(l) => {
        setCustomList(l)
        setCustomTpl((c) => (c ? l.find((x) => x.id === c.id) ?? null : c))
      }}
      onClose={() => setBuilderOpen(false)}
    />
  )
  /** V2: 'designs' şablon penceresinde, 'save' sağ panelde; boşsa eski tek panel. */
  const presetPanel = (part?: 'designs' | 'save', after?: () => void) => (
    <TemplatePresetPanel
      presets={presets}
      onPresets={setPresets}
      categoryId={picked?.category ?? null}
      template={template}
      activeId={presetId}
      onApply={(p) => (after && setCustomTpl(null), applyPreset(p), after?.())}
      values={{ voice: voiceOverride, rate, music, musicTrackId, intro, outro } satisfies PresetValues}
      onChange={(p) => {
        if (p.voice !== undefined) setVoiceOverride(p.voice)
        if (p.rate !== undefined) setRate(p.rate)
        if (p.music !== undefined) setMusic(p.music)
        if (p.musicTrackId !== undefined) setMusicTrackId(p.musicTrackId)
        if (p.intro !== undefined) setIntro(p.intro)
        if (p.outro !== undefined) setOutro(p.outro)
      }}
      voices={voices}
      tracks={libTracks}
      introText={INTRO_TEXT}
      outroText={OUTRO_TEXT}
      musicText={MUSIC_TEXT}
      part={part}
    />
  )

  if (shell) {
    const look = categoryCard && picked ? categoryLook({ categoryId: picked.category, breaking: false, place: picked.city }).id : null
    const c: ReelsCtl = {
      lockedMode, mode, setMode, tab, setTab, ready, usage, pv, voices,
      text: { intro: INTRO_TEXT, outro: OUTRO_TEXT, music: MUSIC_TEXT, cover: COVER_TEXT, layout: LAYOUT_TEXT, transition: TRANSITION_TEXT, digestTitles: DIGEST_TITLES },
      news: shown, newsLoading, newsError, newsMore: !!newsNext, loadMore: () => void loadNews(q, { before: newsNext }), q, setQ, searchNow: () => searchNow(q),
      filter, pickFilter: (f) => (setFilter(f), void loadNews(q, { filter: f })),
      picked, pickSingle, selected, toggleDigest, move, ownVideo, setOwnVideo,
      template, chooseTemplate, suggested: aiPick ?? (picked ? 'kart' : suggestedTpl), effectiveTpl, usedTpl: template === 'auto' && mode === 'single' && autoUsed?.newsId === picked?.newsId ? autoUsed?.tpl ?? null : null, lookId: look, lookPresetId: presetId, lookLabel: look ? LOOK_LABEL[look] : null, voiced: tplVoice,
      presets, presetPanel, customList, customTpl, setCustomTpl: (t) => (setCustomTpl(t), setResult(null)), openBuilder: () => setBuilderOpen(true), builder: builderOpen ? builder : null,
      effect, effectDefault: recipeEffect ?? null, setEffect: (v) => (setEffect(v), setResult(null)),
      sticker, stickerAuto: picked ? reelStickerFor({ recipe: recipe?.sticker, categoryId: picked.category || null, sensitive: avoidIncidentFootage({ title: picked.title }) }) : null, setSticker: (v) => (setSticker(v), setResult(null)),
      extras, setExtras,
      personaId, pickPersona: (id) => ((autoPersona.current = false), setPersonaId(id)), presenterChar, setPresenterChar, videoLang, setVideoLang, voiceOverride, setVoiceOverride, rate, setRate,
      script, scriptSource, writeScript: (v) => (setScript(v), setScriptSource('studio')), plan: () => void plan(), scriptLimit, voicePanel,
      intro, setIntro, outro, setOutro, music, setMusic, musicTrackId, setMusicTrackId, tracks: libTracks, loadTracks, cover, setCover, layout, setLayout,
      setPostTheme: (v) => void setPostTheme(v), setAlwaysUseMedia: (v) => void setAlwaysUseMedia(v), saveDefaults,
      bindVideo: mode !== 'upload' && picked && (picked.boundVideo || picked.sourceVideoKind === 'youtube' || picked.sourceVideoKind === 'embed') ? <BindVideoBox key={picked.newsId} pick={picked} onBound={videoBound} /> : null,
      broll: mode !== 'upload' && picked ? <AiBrollBox key={picked.newsId} newsId={picked.newsId} hasOwnVideo={picked.videoKind === 'file'} onChange={() => setResult(null)} /> : null,
      approveMedia: (v) => void approveMedia(v, true),
      storyStyle, setStoryStyle, openStory: () => picked && (setStoryNews({ newsId: picked.newsId, style: storyStyle }), setMode('story')),
      dTitle, setDTitle: (v) => ((titleTouched.current = true), setDTitle(v.slice(0, 40))), dTransition, setDTransition, dOutro, setDOutro, dMusic, setDMusic, dCover, setDCover, dPersonaMode, setDPersonaMode, dSig, setDSig: (v) => (setDSig(v), setDigest(null)),
      dev: {
        on: dev, set: toggleDev, max: digestMax, segments: segs, source: segSource, clockOf,
        edit: (id, patch) => (setDigest(null), setSegs((cur) => (cur[id] ? { ...cur, [id]: { ...cur[id]!, ...patch } } : cur))),
        write: () => void writeDevelopment(selected.map((s) => s.newsId)),
        sort: () => setSelected((cur) => byTime(cur, clockOf)),
      },
      busy, error, result, digest,
      optsKey: JSON.stringify(single ? [picked?.newsId, opts()] : [selected.map((x) => x.newsId), dTitle, dIntro, dTransition, dOutro, dMusic, dCover, dPersonaMode, personaId, dSig, ...(dev ? ['gelisme', selected.map((x) => segs[x.newsId] ?? null)] : [])]),
      render: (force) => void render(force), buildDigest: () => void buildDigest(), shareFmt, setShareFmt,
      share:
        mode === 'digest' ? (
          digest ? <DigestShare key={digest.id} digest={digest} /> : null
        ) : result ? (
          <ShareFrame fmt={shareFmt} onFmt={setShareFmt}>
            {shareFmt === 'tiktok' ? (
              <div className={SHARE_SKIN}><TikTokPostDialog key={`${result.newsId}-${result.url}`} newsId={result.newsId} videoUrl={result.url} coverUrl={result.coverUrl ?? null} seconds={result.seconds ?? null} /></div>
            ) : shareFmt === 'carousel' ? (
              <CarouselShareV2 key={result.newsId} newsId={result.newsId} />
            ) : (
              <ManualShareFlow key={shareFmt} savedVideo={(result.template === ORIGINAL_OVERLAY_ID || !!extrasKind(result.template)) && result.url.includes(`/videos/reels/${result.newsId}`)} initialStyle={result.template === ORIGINAL_OVERLAY_ID ? ORIGINAL_OVERLAY_ID : undefined} initialVoiceText={result.voiceText ?? null} newsId={result.newsId} newsTitle={picked?.title ?? result.newsId} mode={shareFmt} onClose={() => setTab('settings')} />
            )}
          </ShareFrame>
        ) : null,
      library: <ReelLibraryPanel />,
      mediaProject: <MediaProjectStudio />,
      story: <StoryStudioPro initialNewsId={storyNews?.newsId ?? null} initialStyle={storyNews?.style ?? null} onNewsConsumed={() => setStoryNews(null)} />,
    }
    return <ReelsStudioV2 c={c} />
  }

  return (
    <div className="flex min-h-[640px] flex-col overflow-hidden rounded-2xl lg:h-[calc(100vh-7rem)] border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))]">
      {/* top bar */}
      <div className="flex flex-wrap items-center gap-3 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-4 py-2.5">
        {lockedMode ? (
          <>
            <button type="button" onClick={onBack} className={cn('items-center gap-1.5 text-sm font-semibold text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]', shell ? 'hidden' : 'flex')}>
              <ArrowLeft className="h-4 w-4" /> Video Merkezi
            </button>
            <h2 className={cn('text-base font-extrabold', shell && 'hidden')}>{lockedMode === 'upload' ? 'Kendi videonu yükle' : 'Günün bülteni'}</h2>
            <span className="text-xs text-[rgb(var(--color-muted))]">
              {lockedMode === 'upload' ? '1 Videoyu yükle · 2 Haberi seç · 3 Şablonu seç ve üret · 4 Paylaş' : '1 Haberleri seç (2–7) · 2 Sırala · 3 Üret · 4 Paylaş'}
            </span>
          </>
        ) : (
          <>
            <Clapperboard className={cn('h-5 w-5 text-red-600', shell && 'hidden')} />
            <h2 className={cn('text-base font-extrabold', shell && 'hidden')}>Reels Stüdyosu</h2>
          </>
        )}
        <div className={cn('flex max-w-full overflow-x-auto rounded-xl bg-[rgb(var(--color-surface))] p-1 text-xs font-bold [&::-webkit-scrollbar]:hidden', lockedMode && 'hidden')}>
          {([
            ['single', 'Tek haber'],
            ['digest', 'Günün Öne Çıkanları'],
            ['library', 'Kaydedilenler'],
            ['upload', 'Video yükle'],
            ['media', 'Medya projesi'],
            ['story', 'Metinden Video'],
          ] as const).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setMode(k)} className={cn('shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5', mode === k ? 'bg-[rgb(var(--color-card))] shadow' : 'text-[rgb(var(--color-muted))]')}>
              {l}
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-3 text-[11px] text-[rgb(var(--color-muted))]">
          {/* her ses türünün kalan hakkı: ücretsiz (Standard, WaveNet) ve profesyonel (Chirp 3 HD …) */}
          {/* telefonda kota çubukları kalabalık yapar: Seslendirme stüdyosunda görünür */}
          <span className="max-md:hidden"><TtsUsageMeters usage={usage} compact /></span>
          <a href="/admin/media-studio/reels/ayarlar" className="inline-flex items-center gap-1.5 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-1.5 text-xs font-extrabold text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]">
            <Settings2 className="h-3.5 w-3.5" /> Seslendirme stüdyosu
          </a>
          {pv?.gemini.enabled ? (
            <span className="rounded-md border border-[rgb(var(--color-border))] px-2 py-0.5 font-bold max-md:hidden">
              Gemini: {pv.gemini.usedUsd.toFixed(2)} $ / {pv.gemini.monthlyUsd} $
            </span>
          ) : null}
        </div>
      </div>

      {mode === 'library' ? (
        <ReelLibraryPanel />
      ) : mode === 'media' ? (
        <div className="flex min-h-0 flex-1 overflow-auto p-3">
          <MediaProjectStudio />
        </div>
      ) : mode === 'story' ? (
        <div className="flex min-h-0 flex-1 overflow-auto p-3">
          <StoryStudioPro initialNewsId={storyNews?.newsId ?? null} initialStyle={storyNews?.style ?? null} onNewsConsumed={() => setStoryNews(null)} />
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-auto p-2 sm:p-3 md:grid-cols-[minmax(260px,300px)_minmax(0,1fr)] md:[&>*:nth-child(3)]:col-span-2 lg:grid-cols-[300px_minmax(0,1fr)_360px] lg:overflow-hidden lg:[&>*:nth-child(3)]:col-span-1 2xl:grid-cols-[360px_minmax(0,1fr)_440px] 3xl:grid-cols-[420px_minmax(0,1fr)_520px]">
          {/* EKRAN YERLEŞİMİ: mobil tek sütun · tablet iki sütun (ayarlar alta yayılır) · bilgisayar üç sütun · büyük ekran geniş sütunlar */}
          {/* LEFT — news */}
          <section className="flex min-h-[320px] flex-col overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
            <div className="space-y-2 border-b border-[rgb(var(--color-border))] p-3">
              {mode === 'upload' ? (
                <div className="space-y-1.5 rounded-xl border border-red-200 bg-red-50/40 p-2 dark:border-red-900 dark:bg-red-950/20">
                  <p className="text-[11px] font-extrabold uppercase tracking-wide text-red-700 dark:text-red-300">1 · Video {ownVideo ? `· ${ownVideo.title}` : ''}</p>
                  <ReelsVideoPicker value={ownVideo} onChange={setOwnVideo} />
                </div>
              ) : null}
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-[rgb(var(--color-muted))]">
                {mode === 'digest' ? `1 · Haberleri seç (2–7) · ${selected.length} seçili` : mode === 'upload' ? '2 · Haber seç (başlık ve metin buradan gelir)' : '1 · Haber seç'}
              </p>
              <div className="flex items-center gap-2 rounded-lg border border-[rgb(var(--color-border))] px-2.5 py-1.5">
                <Search className="h-4 w-4 text-[rgb(var(--color-muted))]" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') searchNow(q)
                  }}
                  placeholder="Başlıkta ara (2 harften itibaren)"
                  className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                />
                {newsLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <button type="button" title="Listeyi yenile" aria-label="Listeyi yenile" onClick={() => searchNow(q)} className="text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-fg))]">
                    <RefreshCw className="h-4 w-4" />
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {([
                  ['all', 'Son yayınlar'],
                  ['video', 'Videolu'],
                  ['media', 'Görsel hazır'],
                  ['canakkale', 'Çanakkale'],
                  ['featured', 'Öne çıkan'],
                ] as const).map(([k, l]) => (
                  <button key={k} type="button" onClick={() => { setFilter(k); void loadNews(q, { filter: k }) }} className={cn('rounded-full border px-2.5 py-0.5 text-[11px] font-bold', filter === k ? 'border-slate-900 bg-slate-900 text-white dark:border-white/20 dark:bg-white/10 dark:text-white' : 'border-[rgb(var(--color-border))] text-[rgb(var(--color-muted))]')}>
                    {l}
                  </button>
                ))}
              </div>
            </div>
            {mode === 'digest' && selected.length > 0 ? (
              <ol className="space-y-1 border-b border-[rgb(var(--color-border))] bg-red-50/60 p-2 dark:bg-red-950/20">
                {selected.map((n, i) => (
                  <li key={n.newsId} className="flex items-center gap-2 text-xs">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-red-600 font-extrabold text-white">{i + 1}</span>
                    <span className="line-clamp-1 flex-1 font-semibold">{n.title}</span>
                    <button type="button" aria-label="Yukarı" onClick={() => move(i, -1)} className="p-0.5 disabled:opacity-30" disabled={i === 0}><ArrowUp className="h-3.5 w-3.5" /></button>
                    <button type="button" aria-label="Aşağı" onClick={() => move(i, 1)} className="p-0.5 disabled:opacity-30" disabled={i === selected.length - 1}><ArrowDown className="h-3.5 w-3.5" /></button>
                    <button type="button" aria-label="Çıkar" onClick={() => toggleDigest(n)} className="p-0.5"><X className="h-3.5 w-3.5" /></button>
                  </li>
                ))}
              </ol>
            ) : null}
            <ul className="min-h-0 flex-1 overflow-y-auto">
              {shown.map((n) => {
                const on = mode === 'digest' ? selected.some((s) => s.newsId === n.newsId) : picked?.newsId === n.newsId
                const idx = selected.findIndex((s) => s.newsId === n.newsId)
                return (
                  <li key={n.newsId}>
                    <button
                      type="button"
                      onClick={() => (mode === 'digest' ? toggleDigest(n) : pickSingle(n))}
                      className={cn('flex w-full items-center gap-2.5 border-b border-[rgb(var(--color-border))]/60 px-3 py-2 text-left hover:bg-[rgb(var(--color-surface))]', on && 'bg-red-50 shadow-[inset_3px_0_0_#e31b23] dark:bg-red-950/30')}
                    >
                      {mode === 'digest' ? (
                        <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 text-xs font-extrabold', on ? 'border-red-600 bg-red-600 text-white' : 'border-slate-300')}>{on ? idx + 1 : ''}</span>
                      ) : null}
                      {n.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={n.imageUrl} alt="" className="h-11 w-16 shrink-0 rounded-md object-cover" />
                      ) : (
                        <span className="flex h-11 w-16 shrink-0 items-center justify-center rounded-md bg-[rgb(var(--color-border))]"><ImageIcon className="h-4 w-4" /></span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-[13px] font-semibold leading-snug">{n.title}</span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[rgb(var(--color-muted))]">
                          <span>
                          {n.category}
                          {n.city ? ` · ${n.city}` : ''}
                          {n.publishedAt ? ` · ${pickerTime(n.publishedAt)}` : ''}
                          </span>
                        {n.hasVideo ? (
                          n.videoKind === 'youtube' || n.videoKind === 'embed' ? (
                            <span title="Video YouTube / dış oynatıcıda: indirilip yeniden yüklenmez. Reels haberin fotoğraflarıyla üretilir; gönderide videoya yönlendirilir." className="rounded border px-1.5 py-0.5 text-[9px] font-bold tracking-wide border-amber-500/40 text-amber-600 dark:text-amber-300">
                              {n.videoKind === 'youtube' ? 'YOUTUBE' : 'DIŞ VİDEO'}
                            </span>
                          ) : (
                            <span title="Reels haberin kendi videosuyla üretilir" className="rounded border px-1.5 py-0.5 text-[9px] font-bold tracking-wide border-red-500/40 text-red-600 dark:text-red-300">VİDEO</span>
                          )
                        ) : null}
                        {n.mediaOk ? (
                          <span className={cn('rounded border px-1.5 py-0.5 text-[9px] font-bold tracking-wide', n.rightsOk === false ? 'border-[rgb(var(--color-border))] text-[rgb(var(--color-muted))]' : 'border-emerald-500/40 text-emerald-600 dark:text-emerald-300')} title={n.rightsOk === false ? 'Başka kaynaktan — «her zaman kullan» ayarıyla kullanılıyor' : undefined}>
                            {n.rightsOk === false ? 'Görsel · kaynak' : 'Görsel ✓'}
                          </span>
                        ) : n.imageUrl ? (
                          <span className="rounded border px-1.5 py-0.5 text-[9px] font-bold tracking-wide border-amber-500/40 text-amber-600 dark:text-amber-300">HAK ONAYI</span>
                        ) : null}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
              {!newsLoading && shown.length === 0 ? <li className="p-4 text-xs text-[rgb(var(--color-muted))]">Haber bulunamadı{q.trim() ? ' — başka kelimeyle deneyin ya da «Daha fazla» ile eski haberlere bakın' : ''}.</li> : null}
              {newsNext ? (
                <li className="p-2">
                  <button type="button" disabled={newsLoading} onClick={() => void loadNews(q, { before: newsNext })} className="w-full rounded-lg border border-[rgb(var(--color-border))] py-1.5 text-xs font-bold text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))] disabled:opacity-50">
                    {newsLoading ? 'Yükleniyor…' : 'Daha fazla (daha eski haberler)'}
                  </button>
                </li>
              ) : null}
            </ul>
          </section>

          {/* CENTER — preview */}
          <section
            ref={previewRef}
            className={cn(
              'flex min-h-[560px] scroll-mt-16 flex-col items-center gap-3 overflow-y-auto rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4 max-md:min-h-0 max-md:p-3',
              // telefon: henüz haber seçilmemişken boş telefon çerçevesi yer kaplamasın
              !videoUrl && !(single && picked) && !(mode === 'digest' && selected.length > 0) && 'max-md:hidden',
            )}
          >
            <div className="relative aspect-[9/16] w-full max-w-[320px] shrink-0 max-md:max-w-[260px] overflow-hidden rounded-[2rem] border-[10px] border-black bg-black shadow-2xl">
              {videoUrl ? (
                <video key={videoUrl} src={videoUrl} controls playsInline autoPlay className="h-full w-full object-cover" />
              ) : single && picked?.imageUrl ? (
                <div className="relative h-full w-full">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={picked.imageUrl} alt="" className={cn('h-full w-full object-cover', !picked.mediaOk && 'opacity-40 grayscale')} />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#071530] to-transparent p-4 pt-16 text-white">
                    <p className="text-sm font-extrabold leading-snug">{picked.title}</p>
                    <p className="mt-1 text-[11px] opacity-80">Önizleme için «Videoyu üret»</p>
                  </div>
                </div>
              ) : mode === 'digest' && selected.length > 0 ? (
                <div className="flex h-full w-full flex-col gap-2 bg-gradient-to-b from-[#0d2147] to-[#071530] p-5 text-white">
                  <p className="mt-6 text-center text-xs font-bold text-white/70">{dTitle.toLocaleUpperCase('tr-TR')}</p>
                  <ol className="mt-2 space-y-2">
                    {selected.map((n, i) => (
                      <li key={n.newsId} className="flex items-start gap-2 text-[11px] leading-snug">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-red-600 text-[10px] font-extrabold">{i + 1}</span>
                        <span className="line-clamp-2">{n.title}</span>
                      </li>
                    ))}
                  </ol>
                  <p className="mt-auto text-center text-[11px] text-white/70">{selected.length < 2 ? 'En az 2 haber seçin' : '«Toplu videoyu üret» ile hazırlayın'}</p>
                </div>
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-b from-[#0d2147] to-[#071530] p-6 text-center text-white">
                  <Clapperboard className="h-10 w-10 text-red-500" />
                  <p className="text-sm font-bold">{mode === 'digest' ? 'Soldan 2–7 haber seçin' : 'Soldan bir haber seçin'}</p>
                </div>
              )}
              {busy === 'render' || busy === 'digest' ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 text-white">
                  <Loader2 className="h-8 w-8 animate-spin" />
                  <p className="text-xs font-semibold">{busy === 'digest' ? 'Toplu video hazırlanıyor (birkaç dakika sürer)…' : 'Video hazırlanıyor (20–60 sn)…'}</p>
                </div>
              ) : null}
            </div>

            {single && result ? (
              <div className="flex max-w-xl flex-wrap justify-center gap-1.5 text-[11px] font-bold">
                <span className="rounded-full border border-[rgb(var(--color-border))] px-2.5 py-1">{result.media === 'video' ? '🎬 Haber videosu' : result.media === 'image' ? '🖼 Haber görseli' : '🎨 Marka arka planı'}</span>
                {result.seconds ? <span className="rounded-full border border-[rgb(var(--color-border))] px-2.5 py-1">⏱ {result.seconds.toFixed(1)} sn</span> : null}
                {/* sunucu adı gösterilmez (10 Ara): ad ile sesin cinsiyeti uyuşmayabiliyordu; yalnız ses */}
                {result.voice || result.engine === 'gemini' ? <span className="rounded-full border border-[rgb(var(--color-border))] px-2.5 py-1">🎙 {result.engine === 'gemini' ? 'Gemini' : voiceLabel(result.voice ?? '')}</span> : null}
                {result.musicTrack ? <span className="rounded-full border border-[rgb(var(--color-border))] px-2.5 py-1">🎵 {result.musicTrack.name} · depo</span> : result.music ? <span className="rounded-full border border-[rgb(var(--color-border))] px-2.5 py-1">🎵 {MUSIC_TEXT[result.music]?.[0] ?? result.music}</span> : null}
                {result.intro ? <span className="rounded-full border border-[rgb(var(--color-border))] px-2.5 py-1">✨ {INTRO_TEXT[result.intro]?.[0]} · {OUTRO_TEXT[result.outro ?? 'mini']?.[0]}</span> : null}
                {result.editor ? <span className="rounded-full border border-[rgb(var(--color-border))] px-2.5 py-1">📝 {result.editor === 'ai' ? 'AI editör' : result.editor === 'studio' ? 'Sizin metniniz' : 'Kural metni'}</span> : null}
              </div>
            ) : null}
            {mode === 'digest' && digest ? (
              <p className="text-xs font-bold text-[rgb(var(--color-muted))]">
                {digest.newsIds.length} haber · {digest.seconds.toFixed(0)} sn · {digest.title}
              </p>
            ) : null}

            <div className="flex flex-wrap justify-center gap-2">
              {single ? (
                picked ? <>
                  <button type="button" disabled={!picked || !!busy} onClick={() => void render(false)} className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-extrabold text-white hover:bg-red-700 disabled:bg-slate-500/15 disabled:text-[rgb(var(--color-muted))] disabled:opacity-100">
                    <Clapperboard className="h-4 w-4" /> Videoyu üret
                  </button>
                  <button type="button" disabled={!picked || !!busy} onClick={() => void render(true)} className="inline-flex items-center gap-2 rounded-xl border border-[rgb(var(--color-border))] px-4 py-2 text-sm font-bold disabled:opacity-50">
                    <RefreshCw className="h-4 w-4" /> Yeniden üret
                  </button>
                </> : null
              ) : (
                <button type="button" disabled={selected.length < 2 || !!busy} onClick={() => void buildDigest()} className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-extrabold text-white hover:bg-red-700 disabled:bg-slate-500/15 disabled:text-[rgb(var(--color-muted))] disabled:opacity-100">
                  <Clapperboard className="h-4 w-4" /> Toplu videoyu üret ({selected.length})
                </button>
              )}
              {videoUrl ? (
                <a href={videoUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-[rgb(var(--color-border))] px-4 py-2 text-sm font-bold">
                  <Download className="h-4 w-4" /> MP4
                </a>
              ) : null}
              {single && result?.coverUrl ? (
                <a href={result.coverUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-[rgb(var(--color-border))] px-4 py-2 text-sm font-bold">
                  <ImageIcon className="h-4 w-4" /> Kapak
                </a>
              ) : null}
              {videoUrl ? (
                <button type="button" onClick={() => setTab('share')} className="inline-flex items-center gap-2 rounded-xl bg-[rgb(var(--color-brand))] px-4 py-2 text-sm font-extrabold text-white">
                  <Send className="h-4 w-4" /> Paylaş
                </button>
              ) : null}
            </div>
            {error ? <p className="max-w-xl rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600">{error}</p> : null}
            {single && result?.note ? <p className="max-w-xl rounded-lg bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200">{result.note}</p> : null}

            {mode === 'single' && picked ? (
              <div className="flex max-w-xl flex-wrap items-center gap-2 rounded-xl border border-[rgb(var(--color-border))] px-3 py-2 text-xs">
                <span className="font-bold">Metinden Video tarzında:</span>
                <select value={storyStyle} onChange={(e) => setStoryStyle(e.target.value as StoryStyle)} className="rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 py-1">
                  {STORY_STYLES.map((st) => (
                    <option key={st} value={st}>
                      {STYLE_THEME[st].label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setStoryNews({ newsId: picked.newsId, style: storyStyle })
                    setMode('story')
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[rgb(var(--color-brand))] px-3 py-1.5 font-extrabold text-white"
                >
                  <Clapperboard className="h-3.5 w-3.5" /> Bu haberden hazırla
                </button>
                <span className="w-full text-[10px] text-[rgb(var(--color-muted))]">Haberin metni, fotoğrafları ve videosu Metinden Video stüdyosuna alınır; AI anlatımı bu türde yazar, sahneleri dizer. Video nahaber.com kapanışıyla biter.</span>
              </div>
            ) : null}

            {single && picked && picked.imageUrl && !picked.mediaOk ? (
              <div className="max-w-xl rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
                <b>Görsel kullanım hakkı:</b> Bu haberin görseli başka bir kaynaktan; hak onayı yoksa videoda marka arka planı kullanılır.{' '}
                <button type="button" disabled={busy === 'approve'} onClick={() => void approveMedia(true)} className="font-bold underline">
                  Görseli kullan — hakkımız var
                </button>
              </div>
            ) : null}
            {single && picked?.approved ? (
              <p className="text-[11px] text-[rgb(var(--color-muted))]">
                Görsel kullanımı sizin onayınızla açık.{' '}
                <button type="button" onClick={() => void approveMedia(false)} className="underline">Onayı kaldır</button>
              </p>
            ) : null}
          </section>

          {/* RIGHT — tabs */}
          <section className="flex min-h-[420px] flex-col overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
            {/* YENİ DÜZEN (Aralık 2026): yalnız bu videonun adımları; ses, müzik deposu, sunucular ve rehber «Stüdyo ayarları» sayfasında */}
            <div className="flex gap-1 border-b border-[rgb(var(--color-border))] p-1.5 text-[13px] font-extrabold">
              {([
                ['settings', 2, 'Görünüm ve ses'],
                ['share', 3, 'Paylaş'],
              ] as const).map(([k, n, l]) => (
                <button key={k} type="button" onClick={() => setTab(k)} className={cn('flex flex-1 items-center justify-center gap-2 rounded-lg py-2', tab === k ? 'bg-slate-900 text-white dark:bg-white/10 dark:text-white' : 'text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))]')}>
                  <span className={cn('flex h-5 w-5 items-center justify-center rounded-full text-[11px]', tab === k ? 'bg-red-600 text-white' : 'bg-[rgb(var(--color-surface))]')}>{n}</span>
                  {l}
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {!ready ? <p className="p-4 text-xs text-[rgb(var(--color-muted))]">Giriş bekleniyor…</p> : null}

              {tab === 'settings' && single ? (
                <>
                  {mode === 'upload' ? (
                    <p className="mx-4 mt-3 rounded-lg bg-[rgb(var(--color-surface))] px-3 py-2 text-[11px] text-[rgb(var(--color-muted))]">
                      Video solda seçili{ownVideo ? `: ${ownVideo.title}` : ' değil'}. «Orijinal Ses» ve «Temiz» şablonlar seslendirmesiz, videonun kendi sesiyle üretir; hepsi nahaber.com kapanışıyla biter.
                    </p>
                  ) : null}
                  {mode !== 'upload' && picked && (picked.boundVideo || picked.sourceVideoKind === 'youtube' || picked.sourceVideoKind === 'embed') ? (
                    <BindVideoBox
                      pick={picked}
                      onBound={videoBound}
                    />
                  ) : null}
                  {mode !== 'upload' && picked && single ? (
                    <AiBrollBox key={picked.newsId} newsId={picked.newsId} hasOwnVideo={picked.videoKind === 'file'} onChange={() => setResult(null)} />
                  ) : null}
                  <TemplatePicker value={template} onChange={chooseTemplate} suggested={aiPick ?? (picked ? 'kart' : suggestedTpl)} lookLabel={categoryCard && picked ? LOOK_LABEL[categoryLook({ categoryId: picked.category, breaking: false, place: picked.city }).id] : null} />
                  <section className="rounded-xl border border-[rgb(var(--color-border))] p-3">
                    <div className="flex items-center gap-2">
                      <b className="text-[13px]">Kendi şablonun</b>
                      {customTpl ? <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-700">Seçili: {customTpl.name}</span> : null}
                      <button type="button" onClick={() => setBuilderOpen(true)} className="ml-auto rounded-lg bg-[rgb(var(--color-brand))] px-2.5 py-1 text-[12px] font-bold text-white">
                        + Kendin şablon oluştur
                      </button>
                    </div>
                    {customList.length ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {customList.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => (setCustomTpl((c) => (c?.id === t.id ? null : t)), setResult(null))}
                            className={cn('rounded-full border px-2.5 py-1 text-[12px] font-semibold', customTpl?.id === t.id ? 'border-emerald-500 bg-emerald-500/15' : 'border-[rgb(var(--color-border))]')}
                          >
                            {t.name}
                          </button>
                        ))}
                        {customTpl ? (
                          <button type="button" onClick={() => (setCustomTpl(null), setResult(null))} className="rounded-full px-2 py-1 text-[12px] text-[rgb(var(--color-muted))] underline">
                            Hazır şablona dön
                          </button>
                        ) : null}
                      </div>
                    ) : (
                      <p className="mt-1 text-[11px] text-[rgb(var(--color-muted))]">Ögeleri sürükleyip bırakarak kendi düzenini kur; kaydettiğin şablonlar burada listelenir.</p>
                    )}
                  </section>
                  {builderOpen ? builder : null}
                  <ReelEffectPicker value={effect} templateDefault={recipeEffect !== undefined ? recipeEffect : null /* 10 Ara: otomatik efekt yok; yalnız elle seçilen */} onChange={(v) => (setEffect(v), setResult(null))} />
                  <ReelStickerPicker value={sticker} autoId={picked ? reelStickerFor({ recipe: recipe?.sticker, categoryId: picked.category || null, sensitive: avoidIncidentFootage({ title: picked.title }) }) : null} onChange={(v) => (setSticker(v), setResult(null))} />
                  {presetPanel()}
                  {!tplVoice ? (
                    <p className="mx-4 my-3 rounded-lg bg-[rgb(var(--color-surface))] px-3 py-2 text-[11px] text-[rgb(var(--color-muted))]">
                      Bu şablonda seslendirme yok — sunucu ve seslendirme ayarları kullanılmaz, TTS kotası harcanmaz. Ekrandaki yazı aşağıdaki metinden (boşsa haber özetinden) gelir.
                    </p>
                  ) : null}
                  <div className={cn(!tplVoice && 'pointer-events-none opacity-40')} aria-disabled={!tplVoice}>
                  <Section title="Video dili" value={videoLang === 'tr' ? 'Türkçe' : videoLang === 'en' ? 'English · çevrilip o dilde seslendirilir' : videoLang === 'ru' ? 'Русский · çevrilir' : 'Deutsch · çevrilir'}>
                    <div className="grid grid-cols-4 gap-1.5">
                      {([['tr', 'Türkçe'], ['en', 'English'], ['ru', 'Русский'], ['de', 'Deutsch']] as const).map(([k, l]) => (
                        <button key={k} type="button" onClick={() => setVideoLang(k)} className={cn('rounded-lg border px-2 py-1.5 text-xs font-semibold', videoLang === k ? 'border-red-600 ring-2 ring-red-200' : 'border-[rgb(var(--color-border))]')}>
                          {l}
                        </button>
                      ))}
                    </div>
                    {videoLang !== 'tr' ? <p className="text-[10px] text-[rgb(var(--color-muted))]">Başlık, özet ve seslendirme yapay zekâ ile çevrilir; o dilin sesiyle okunur. Türkçe video ayrı kalır, değişmez.</p> : null}
                  </Section>
                  <Section title="Sunucu karakter" value={presenterChar ? 'Seçili karakter (canlanır)' : 'Ayarlardaki varsayılan'}>
                    <PresenterCharacterPicker value={presenterChar} onChange={setPresenterChar} />
                  </Section>
                  <Section title="Ses ve sunucu" value={(personaId ? `${personas.find((p) => p.id === personaId)?.name ?? 'Seçili sunucu'} · ` : '') + (voiceOverride ? `${voiceLabel(voiceOverride)} (bu video için)` : 'Kategori sesi (Seslendirme stüdyosu)') + ' · normal hız'}>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button type="button" onClick={() => { autoPersona.current = false; setPersonaId('') }} className={cn('flex items-center gap-2 rounded-xl border p-2 text-left', !personaId ? 'border-red-600 ring-2 ring-red-200' : 'border-[rgb(var(--color-border))]')}>
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-800 text-white"><Sparkles className="h-4 w-4" /></span>
                        <span className="text-xs"><b className="block">Otomatik</b><span className="text-[10px] text-[rgb(var(--color-muted))]">türe göre</span></span>
                      </button>
                      {personas.map((p) => (
                        <button key={p.id} type="button" onClick={() => { autoPersona.current = false; setPersonaId(p.id) }} className={cn('flex items-center gap-2 rounded-xl border p-2 text-left', personaId === p.id ? 'border-red-600 ring-2 ring-red-200' : 'border-[rgb(var(--color-border))]')}>
                          {p.photoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={p.photoUrl} alt="" className="h-8 w-8 rounded-full object-cover" />
                          ) : (
                            <span className="flex h-8 w-8 items-center justify-center rounded-full text-sm font-extrabold text-white" style={{ background: STYLE_COLOR[p.styles[0] ?? 'haber'] }}>{p.name.charAt(0)}</span>
                          )}
                          <span className="min-w-0 text-xs"><b className="block truncate">{p.name}</b><span className="block truncate text-[10px] text-[rgb(var(--color-muted))]">{p.title}</span></span>
                        </button>
                      ))}
                    </div>
                    {voices ? (
                      <select value={voiceOverride} onChange={(e) => setVoiceOverride(e.target.value)} className="w-full rounded-lg border border-[rgb(var(--color-border))] bg-transparent px-2 py-1.5 text-xs">
                        <option value="">Otomatik — kategoriye atanmış ses{activePersona ? ` (yoksa ${voiceLabel(activePersona.voice)})` : ''}</option>
                        {voices.voices.map((v) => (
                          <option key={v.name} value={v.name}>{voiceLabel(v.name)} · {GENDER_TEXT[v.gender]}</option>
                        ))}
                      </select>
                    ) : null}
                  </Section>
                  {extrasKind(effectiveTpl) && !customTpl && picked ? (
                    <Section title={EXTRAS_TITLE[extrasKind(effectiveTpl)!]} value="Yalnız bu video için">
                      <TemplateExtrasFields kind={extrasKind(effectiveTpl)!} value={extras} onChange={setExtras} imageUrl={picked.imageUrl} inputClass="w-full rounded-lg border border-[rgb(var(--color-border))] bg-transparent p-2 text-xs" />
                    </Section>
                  ) : null}
                  <Section
                    title={effectiveTpl === ORIGINAL_OVERLAY_ID ? 'Giriş yazısı' : 'Seslendirme metni'}
                    value={effectiveTpl === ORIGINAL_OVERLAY_ID && !script.trim() ? 'Boş — haber başlığı ve özeti' : script.trim() ? `${scriptSource === 'ai' ? 'AI editör yazdı' : 'Sizin metniniz'} · ${script.length} karakter` : 'Boş — AI editör yazar'}
                    hint={
                      <button type="button" disabled={!picked || busy === 'plan'} onClick={() => void plan()} className="inline-flex items-center gap-1 font-bold text-blue-700 underline disabled:opacity-40 dark:text-blue-300">
                        {busy === 'plan' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />} AI editör yazsın
                      </button>
                    }
                  >
                    <textarea
                      value={script}
                      disabled={busy === 'plan'}
                      onChange={(e) => {
                        setScript(e.target.value)
                        setScriptSource('studio')
                      }}
                      rows={4}
                      placeholder={effectiveTpl === ORIGINAL_OVERLAY_ID ? 'Boş bırakırsanız haberin başlığı ve özetinin ilk cümlesi yazılır. İlk satır başlık, kalanı açıklama olur.' : 'Boş bırakırsanız AI editör yazar. Düzenlerseniz sizin metniniz okunur.'}
                      className="w-full rounded-lg border border-[rgb(var(--color-border))] bg-transparent p-2 text-xs leading-relaxed"
                    />
                    <p className="text-[10px] text-[rgb(var(--color-muted))]">
                      {script.length}/{scriptLimit} · {scriptSource === 'ai' ? 'AI editör yazdı' : scriptSource === 'studio' ? 'sizin metniniz' : scriptSource === 'rules' ? 'haberden derlendi (AI metni kullanılamadı), okuyup denetleyin' : '—'} · haberde olmayan rakam kabul edilmez
                    </p>
                    {voicePanel}
                  </Section>
                  </div>
                  {template === 'none' ? (
                    <Section title="Video düzeni" value={LAYOUT_TEXT[layout]?.[0] ?? layout}>
                      <OptionGrid items={['dinamik', 'bulten', 'kart']} value={layout} onChange={setLayout} labels={LAYOUT_TEXT} cols={3} />
                      <p className="text-[10px] text-[rgb(var(--color-muted))]">Dinamik: haberde ses içeren video varsa seslendirmeden sonra videonun kendi sesi çalar (en fazla 25 sn).</p>
                    </Section>
                  ) : null}
                  <Section title="Kapanış" value={`${OUTRO_TEXT[outro]?.[0] ?? outro} · video doğrudan haberle başlar`}>
                    <OptionGrid items={pv?.options.outros ?? ['mini', 'logo', 'follow', 'short']} value={outro} onChange={setOutro} labels={OUTRO_TEXT} />
                  </Section>
                  <Section title="Müzik" value={musicTrackId ? `Depo: ${libTracks.find((t) => t.id === musicTrackId)?.name ?? 'seçili müzik'}` : music !== 'auto' ? `Stok: ${MUSIC_TEXT[music]?.[0] ?? music}` : 'Otomatik · kategori müziği → ★ varsayılan'} hint={<MusicPreview name={music} />}>
                    <label className="mb-2 block text-[11px]">
                      <span className="font-bold">Müzik deposu</span>
                      <select value={musicTrackId} onFocus={loadTracks} onChange={(e) => setMusicTrackId(e.target.value)} className="mt-1 w-full rounded-lg border border-[rgb(var(--color-border))] bg-transparent px-2 py-1">
                        <option value="">Otomatik (kategori müziği → varsayılan)</option>
                        {libTracks.filter((t) => t.active).map((t) => <option key={t.id} value={t.id}>{t.isDefault ? '★ ' : ''}{t.name}</option>)}
                      </select>
                      {musicTrackId ? (() => {
                        const t = libTracks.find((x) => x.id === musicTrackId)
                        return t?.url ? (
                          // eslint-disable-next-line jsx-a11y/media-has-caption
                          <audio key={t.id} src={t.url} controls preload="none" className="mt-1 h-8 w-full" />
                        ) : null
                      })() : null}
                      <span className="mt-0.5 block text-[10px] text-[rgb(var(--color-muted))]">Aşağıda «Türe göre» dışında bir stok altyapı seçerseniz o çalar. Depoyu «Müzik deposu» sekmesinden yönetin.</span>
                    </label>
                    <OptionGrid items={pv?.options.music ?? Object.keys(MUSIC_TEXT)} value={music} onChange={setMusic} labels={MUSIC_TEXT} />
                  </Section>
                  <Section title="Instagram kapağı" value={`${COVER_TEXT[cover]?.[0] ?? cover} · profil ızgarası ve Reels sekmesi`}>
                    <OptionGrid items={(pv?.options.covers ?? [{ id: 'kategori', label: '' }, { id: 'bulten', label: '' }, { id: 'manset', label: '' }, { id: 'panel', label: '' }]).map((c) => c.id)} value={cover} onChange={setCover} labels={COVER_TEXT} cols={2} />
                    {result?.coverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={result.coverUrl} alt="Reels kapağı" className="mt-2 h-40 rounded-lg border border-[rgb(var(--color-border))] object-cover" />
                    ) : null}
                  </Section>
                  <Section title="Post ve hikâye görselleri" value={pv?.defaults.postTheme !== 'onyeditivi' ? 'NaHaber Bülten teması' : 'Onyeditivi teması'}>
                    <Toggle
                      on={pv?.defaults.postTheme !== 'onyeditivi'}
                      onChange={setPostTheme}
                      label="Post / hikâye paylaşımları da NaHaber Bülten temasıyla"
                    />
                    <p className="text-[10px] text-[rgb(var(--color-muted))]">Kapalıysa eski (onyeditivi) post kartı kullanılır.</p>
                  </Section>
                  <Section title="Medya" value={pv?.defaults.alwaysUseMedia !== false ? 'Haberin kendi görsel ve videosu' : 'Hak onaylı medya'}>
                    <Toggle
                      on={pv?.defaults.alwaysUseMedia !== false}
                      onChange={setAlwaysUseMedia}
                      label="Haberin görselini / videosunu her zaman kullan"
                    />
                    <p className="text-[10px] text-[rgb(var(--color-muted))]">Video varsa video, yoksa görsel ön planda oynar. Ajans/başka kaynak görsellerinde telif sorumluluğu yayıncıdadır.</p>
                  </Section>
                </>
              ) : null}

              {tab === 'settings' && mode === 'digest' ? (
                <>
                  <Section title="Başlık" open value={dTitle}>
                    <select value={DIGEST_TITLES.includes(dTitle) ? dTitle : '__custom'} onChange={(e) => { titleTouched.current = true; setDTitle(e.target.value === '__custom' ? '' : e.target.value) }} className="w-full rounded-lg border border-[rgb(var(--color-border))] bg-transparent px-2 py-1.5 text-xs font-bold">
                      <optgroup label="Genel">{DIGEST_TITLES.filter((t) => !SPORT_DIGEST_TITLES.includes(t as never)).map((t) => <option key={t} value={t}>{t}</option>)}</optgroup>
                      <optgroup label="Futbol · spor">{SPORT_DIGEST_TITLES.map((t) => <option key={t} value={t}>{t}</option>)}</optgroup>
                      <option value="__custom">Özel başlık…</option>
                    </select>
                    {!DIGEST_TITLES.includes(dTitle) ? (
                      <input value={dTitle} onChange={(e) => { titleTouched.current = true; setDTitle(e.target.value.slice(0, 40)) }} placeholder="Özel başlık" className="w-full rounded-lg border border-[rgb(var(--color-border))] bg-transparent px-2 py-1.5 text-xs" />
                    ) : null}
                  </Section>
                  <Section title="Giriş efekti">
                    <OptionGrid items={['list']} value={dIntro} onChange={setDIntro} labels={INTRO_TEXT} />
                  </Section>
                  <Section title="Haberler arası geçiş">
                    <div className="grid grid-cols-3 gap-1.5">
                      {(pv?.options.transitions ?? ['fade', 'slide', 'number']).map((k) => (
                        <button key={k} type="button" onClick={() => setDTransition(k)} className={cn('rounded-lg border px-2 py-1.5 text-[11px] font-bold', dTransition === k ? 'border-red-600 bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300' : 'border-[rgb(var(--color-border))]')}>
                          {TRANSITION_TEXT[k] ?? k}
                        </button>
                      ))}
                    </div>
                  </Section>
                  <Section title="İmza" hint={dSig.mode === 'custom' ? 'sizin adınız' : 'filigran yok'}>
                    <div className="grid grid-cols-3 gap-1.5">
                      {([['nahaber', 'Filigransız'], ['custom', 'Özel imza']] as const).map(([k, l]) => (
                        <button key={k} type="button" onClick={() => { setDSig((c) => ({ ...c, mode: k })); setDigest(null) }} className={cn('rounded-lg border px-2 py-1.5 text-[11px] font-bold', dSig.mode === k ? 'border-red-600 bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300' : 'border-[rgb(var(--color-border))]')}>
                          {l}
                        </button>
                      ))}
                    </div>
                    {dSig.mode === 'custom' ? (
                      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                        <input value={dSig.name} maxLength={40} onChange={(e) => setDSig((c) => ({ ...c, name: e.target.value }))} placeholder="Ad (ör. Antalya Gündem)" className="rounded-lg border border-[rgb(var(--color-border))] bg-transparent px-2 py-1 text-[11px]" />
                        <input value={dSig.handle} maxLength={31} onChange={(e) => setDSig((c) => ({ ...c, handle: e.target.value }))} placeholder="@kullanici" className="rounded-lg border border-[rgb(var(--color-border))] bg-transparent px-2 py-1 text-[11px]" />
                      </div>
                    ) : null}
                  </Section>
                  <Section title="Çıkış efekti">
                    <OptionGrid items={pv?.options.outros ?? ['mini', 'logo', 'follow', 'short']} value={dOutro} onChange={setDOutro} labels={OUTRO_TEXT} />
                  </Section>
                  <Section title="Müzik" hint={<MusicPreview name={dMusic} />}>
                    <OptionGrid items={(pv?.options.music ?? Object.keys(MUSIC_TEXT)).filter((m) => m !== 'auto')} value={dMusic} onChange={setDMusic} labels={MUSIC_TEXT} />
                  </Section>
                  <Section title="Seslendirme">
                    <Toggle on={dPersonaMode === 'single'} onChange={(v) => setDPersonaMode(v ? 'single' : 'perStyle')} label={`Tek sunucu${activePersona ? ` (${activePersona.name})` : ' (Gündem sunucusu)'}`} />
                    <Toggle on={dPersonaMode === 'perStyle'} onChange={(v) => setDPersonaMode(v ? 'perStyle' : 'single')} label="Her habere kendi türünün sunucusu" />
                    <p className="text-[10px] text-[rgb(var(--color-muted))]">AI editör her haberi sırayla, ayrıntılarıyla özetler; süre sınırı yoktur. Sunucuyu «Tek haber» sekmesindeki listeden seçebilirsiniz.</p>
                  </Section>
                  {digest ? (
                    <Section title="Okunan metin">
                      <ol className="list-decimal space-y-1 pl-4 text-[11px]">
                        {digest.lines.map((l, i) => <li key={i}>{l}</li>)}
                      </ol>
                    </Section>
                  ) : null}
                </>
              ) : null}

              {tab === 'share' && single ? (
                result ? (
                  <div className="space-y-3 p-4">
                    <div className="flex gap-1.5 text-xs">
                      {(['reel', 'video_story', 'carousel', 'tiktok'] as const).map((f) => (
                        <button key={f} type="button" onClick={() => setShareFmt(f)} className={cn('rounded-full border px-3 py-1 font-bold', shareFmt === f ? (f === 'tiktok' ? 'border-black bg-black text-white' : 'border-red-600 bg-red-600 text-white') : 'border-[rgb(var(--color-border))]')}>
                          {f === 'reel' ? 'Reels' : f === 'video_story' ? 'Video hikâye' : f === 'carousel' ? 'Kaydırmalı video' : 'TikTok'}
                        </button>
                      ))}
                    </div>
                    {shareFmt === 'carousel' ? (
                      <CarouselShareV2 key={result.newsId} newsId={result.newsId} />
                    ) : shareFmt === 'tiktok' ? (
                      <div className="space-y-1">
                        <p className="text-[11px] text-[rgb(var(--color-muted))]">TikTok gönderisi kendi kurallarıyla hazırlanır: gizlilik her gönderide elle seçilir, «tek tuşla gönder»e dahil değildir.</p>
                        <TikTokPostDialog key={`${result.newsId}-${result.url}`} newsId={result.newsId} videoUrl={result.url} coverUrl={result.coverUrl ?? null} seconds={result.seconds ?? null} />
                      </div>
                    ) : (
                      <ManualShareFlow key={shareFmt} savedVideo={(result.template === ORIGINAL_OVERLAY_ID || !!extrasKind(result.template)) && result.url.includes(`/videos/reels/${result.newsId}`)} initialStyle={result.template === ORIGINAL_OVERLAY_ID ? ORIGINAL_OVERLAY_ID : undefined} initialVoiceText={result.voiceText ?? null} newsId={result.newsId} newsTitle={picked?.title ?? result.newsId} mode={shareFmt} onClose={() => setTab('settings')} />
                    )}
                  </div>
                ) : (
                  <p className="p-4 text-xs text-[rgb(var(--color-muted))]">Önce videoyu üretin.</p>
                )
              ) : null}
              {tab === 'share' && mode === 'digest' ? (
                digest ? <DigestShare digest={digest} /> : <p className="p-4 text-xs text-[rgb(var(--color-muted))]">Önce toplu videoyu üretin.</p>
              ) : null}

            </div>
            {tab === 'settings' ? (
              <div className="flex gap-2 border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-3">
                {single ? (
                  <button type="button" disabled={!picked || !!busy} title={!picked ? 'Önce soldan bir haber seçin' : undefined} onClick={() => void render(false)} className="flex-1 rounded-xl bg-red-600 py-2 text-sm font-extrabold text-white hover:bg-red-700 disabled:bg-slate-500/15 disabled:text-[rgb(var(--color-muted))] disabled:opacity-100">{!picked ? 'Önce haber seçin' : mode === 'upload' && !ownVideo ? 'Önce video seçin' : busy === 'render' ? 'Üretiliyor…' : effectiveTpl ? `Videoyu üret · ${reelTemplate(effectiveTpl).label}` : categoryCard ? 'Videoyu üret · Otomatik (AI)' : 'Videoyu üret'}</button>
                ) : (
                  <button type="button" disabled={selected.length < 2 || !!busy} onClick={() => void buildDigest()} className="flex-1 rounded-xl bg-red-600 py-2 text-sm font-extrabold text-white hover:bg-red-700 disabled:bg-slate-500/15 disabled:text-[rgb(var(--color-muted))] disabled:opacity-100">Toplu videoyu üret</button>
                )}
                <button
                  type="button"
                  onClick={() => void saveDefaults()}
                  className="rounded-xl border border-[rgb(var(--color-border))] px-3 py-2 text-xs font-bold"
                >
                  Varsayılan yap
                </button>
              </div>
            ) : null}
          </section>
        </div>
      )}
    </div>
  )
}

// ── saved reels (REELS-5) ────────────────────────────────────────────────────
// ── digest share (central accounts, one request per account) ─────────────────
export function DigestShare({ digest }: { digest: Pick<Digest, 'id' | 'caption' | 'seconds'> }) {
  const { active: shell } = useStudioShell()
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [nonce, setNonce] = useState(0)
  const [fmt, setFmt] = useState<'reel' | 'video_story'>('reel')
  const [all, setAll] = useState<Array<{ accountId: string; platform: SharePlatform; displayName: string; username: string | null; relevant?: boolean | null; categories?: Array<{ id: string; label: string }> }>>([])
  const [info, setInfo] = useState<{ storyCategories: string[]; youtubePrivacy: string | null }>({ storyCategories: [], youtubePrivacy: null })
  const [filter, setFilterId] = useState(DIGEST_FILTER_RELEVANT)
  const [sel, setSel] = useState<string[]>([])
  const [rows, setRows] = useState<Array<{ id: string; ok: boolean; text: string }>>([])
  const [busy, setBusy] = useState(false)
  const filters = useMemo(() => digestFilterOptions(all), [all])
  const accounts = useMemo(() => filterDigestAccounts(all, filter), [all, filter])
  // süzgeç değişince görünmeyen hesap seçili kalmaz: listede olmayan hesaba gönderilmez
  const setFilter = (id: string) => {
    setFilterId(id)
    const shown = new Set(filterDigestAccounts(all, id).map((a) => a.accountId))
    setSel((c) => c.filter((x) => shown.has(x)))
  }
  useEffect(() => {
    setSel([])
    setRows([])
    setState('loading')
    let live = true
    void reelsCall<{ accounts: typeof all; storyCategories?: string[]; youtubePrivacy?: string }>('GET', `/api/admin/social/reels/digest/share?format=${fmt}&digestId=${encodeURIComponent(digest.id)}`).then((r) => {
      if (!live) return
      setState(r.ok ? 'ready' : 'error')
      if (!r.ok) return
      // süresi bu platformun sınırını aşan hesap listeye girmez, nedeni yazılır
      const why = (a: { platform: SharePlatform }) => digestShareProblem(a.platform, fmt, digest.seconds)
      const usable = r.data.accounts.filter((a) => !why(a))
      setAll(usable)
      setInfo({ storyCategories: r.data.storyCategories ?? [], youtubePrivacy: r.data.youtubePrivacy ?? null })
      // ilgisiz hesap yoksa ya da hiçbir hesap uymuyorsa bütün hesaplar görünür
      const rel = filterDigestAccounts(usable, DIGEST_FILTER_RELEVANT).length
      setFilterId(rel > 0 && rel < usable.length ? DIGEST_FILTER_RELEVANT : DIGEST_FILTER_ALL)
      setRows([...new Set(r.data.accounts.map(why).filter((x): x is string => !!x))].map((text) => ({ id: text, ok: false, text })))
    })
    return () => {
      live = false
    }
  }, [fmt, nonce, digest.id, digest.seconds])
  /** `confirmed`: V2'de onay satır içi ikinci adımda verildi. */
  const send = async (confirmed = false) => {
    if (!sel.length || busy) return
    if (!confirmed && !(await askConfirm(`Toplu video ${sel.length} hesapta ${fmt === 'reel' ? 'Reels' : 'video hikâye'} olarak yayımlansın mı?`, { ok: 'Yayımla' }))) return
    setBusy(true)
    const out: typeof rows = []
    for (const id of sel) {
      const r = await reelsJob<{ result: { success: boolean; error?: string; code?: string } }>('/api/admin/social/reels/digest/share', { digestId: digest.id, accountId: id, format: fmt, async: true })
      const a = accounts.find((x) => x.accountId === id)
      const hidden = a?.platform === 'youtube' ? youtubeHiddenLabel(info.youtubePrivacy) : undefined
      out.push({ id, ok: r.ok && r.data.result.success, text: `${a ? SHARE_PLATFORM_NAME[a.platform] : 'Hesap'} · ${a?.displayName ?? id}: ${r.ok ? (r.data.result.success ? (hidden ? `yüklendi (${hidden})` : 'yayımlandı ✓') : r.data.result.error ?? r.data.result.code ?? 'başarısız') : r.error}` })
      setRows([...out])
    }
    setBusy(false)
  }
  if (shell) return <DigestShareV2 c={{ fmt, setFmt, filters, filter, setFilter, ...info, accounts, state, reload: () => setNonce((n) => n + 1), sel, setSel, rows, busy, send: () => void send(true), caption: digest.caption }} />
  return (
    <div className="space-y-3 p-4 text-xs">
      <div className="flex gap-1.5">
        {(['reel', 'video_story'] as const).map((f) => (
          <button key={f} type="button" onClick={() => setFmt(f)} className={cn('rounded-full border px-3 py-1 font-bold', fmt === f ? 'border-red-600 bg-red-600 text-white' : 'border-[rgb(var(--color-border))]')}>
            {f === 'reel' ? 'Reels' : 'Video hikâye'}
          </button>
        ))}
      </div>
      {filters.length > 1 ? (
        <select aria-label="Hesap süzgeci" value={filter} onChange={(e) => setFilter(e.target.value)} className="w-full rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-2 py-1.5">
          {filters.map((f) => <option key={f.id} value={f.id}>{f.label} ({f.count})</option>)}
        </select>
      ) : null}
      {accounts.length > 1 ? (
        <button type="button" onClick={() => setSel(sel.length === accounts.length ? [] : accounts.map((a) => a.accountId))} className="rounded-md bg-[rgb(var(--color-brand))] px-2 py-1 font-bold text-white">
          {sel.length === accounts.length ? 'Temizle' : `Hepsini seç (${accounts.length})`}
        </button>
      ) : null}
      <ul className="space-y-1">
        {accounts.map((a) => (
          <li key={a.accountId}>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={sel.includes(a.accountId)} onChange={() => setSel((c) => (c.includes(a.accountId) ? c.filter((x) => x !== a.accountId) : [...c, a.accountId]))} />
              <span className="font-semibold">{SHARE_PLATFORM_NAME[a.platform]} · {a.displayName}{a.username ? ` (@${a.username})` : ''}</span>
            </label>
          </li>
        ))}
        {accounts.length === 0 ? <li className="text-[rgb(var(--color-muted))]">Uygun merkez hesap yok.</li> : null}
      </ul>
      <button type="button" disabled={!sel.length || busy} onClick={() => void send()} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 py-2 font-extrabold text-white disabled:opacity-50">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {sel.length} hesapta paylaş
      </button>
      {rows.length ? (
        <ul className="space-y-1">
          {rows.map((r) => (
            <li key={r.id} className={cn('rounded-md px-2 py-1', r.ok ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-red-50 text-red-900 dark:bg-red-500/15 dark:text-red-300')}>{r.text}</li>
          ))}
        </ul>
      ) : null}
      <details className="text-[11px] text-[rgb(var(--color-muted))]">
        <summary className="cursor-pointer font-semibold">Açıklama metni</summary>
        <pre className="mt-1 whitespace-pre-wrap font-sans">{digest.caption}</pre>
      </details>
    </div>
  )
}

// ── persona editor ──────────────────────────────────────────────────────────
export function PersonaEditor({ view, voices, onSaved }: { view: PersonasView; voices: VoicesResponse | null; onSaved: (v: PersonasView) => void }) {
  const [list, setList] = useState<Persona[]>(view.personas)
  const [open, setOpen] = useState<string | null>(null)
  const [gemini, setGemini] = useState(view.gemini.enabled)
  const [budget, setBudget] = useState(view.gemini.monthlyUsd)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const upd = (id: string, patch: Partial<Persona>) => setList((cur) => cur.map((p) => (p.id === id ? { ...p, ...patch } : p)))
  const save = async () => {
    setSaving(true)
    const r = await reelsCall<PersonasView>('POST', '/api/admin/social/reels/personas', { personas: list, geminiEnabled: gemini, geminiMonthlyUsd: budget })
    setSaving(false)
    if (r.ok) {
      onSaved(r.data)
      setList(r.data.personas)
      setMsg('Kaydedildi')
    } else setMsg(r.error)
  }
  return (
    <div className="space-y-2 rounded-xl border border-[rgb(var(--color-border))] p-3 text-xs">
      <div className="flex items-center justify-between">
        <p className="font-extrabold">Haber sunucuları</p>
        <button type="button" disabled={saving} onClick={() => void save()} className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1 font-bold text-white disabled:opacity-50">
          {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />} Kaydet
        </button>
      </div>
      {list.map((p) => (
        <div key={p.id} className="rounded-lg border border-[rgb(var(--color-border))]">
          <button type="button" onClick={() => setOpen(open === p.id ? null : p.id)} className="flex w-full items-center gap-2 p-2 text-left">
            <span className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold text-white" style={{ background: STYLE_COLOR[p.styles[0] ?? 'haber'] }}>{p.name.charAt(0)}</span>
            <span className="flex-1"><b>{p.name}</b> <span className="text-[rgb(var(--color-muted))]">· {p.title} · {voiceLabel(p.voice)}</span></span>
            <span className="text-[10px] text-[rgb(var(--color-muted))]">{open === p.id ? 'kapat' : 'düzenle'}</span>
          </button>
          {open === p.id ? (
            <div className="space-y-1.5 border-t border-[rgb(var(--color-border))] p-2">
              <div className="grid grid-cols-2 gap-1.5">
                <input value={p.name} onChange={(e) => upd(p.id, { name: e.target.value.slice(0, 32) })} placeholder="İsim" className="rounded border border-[rgb(var(--color-border))] bg-transparent px-2 py-1" />
                <input value={p.title} onChange={(e) => upd(p.id, { title: e.target.value.slice(0, 48) })} placeholder="Ünvan (ekranda)" className="rounded border border-[rgb(var(--color-border))] bg-transparent px-2 py-1" />
              </div>
              <select value={p.voice} onChange={(e) => upd(p.id, { voice: e.target.value })} className="w-full rounded border border-[rgb(var(--color-border))] bg-transparent px-2 py-1">
                {(voices?.voices ?? [{ name: p.voice, gender: 'UNKNOWN' as const, tier: '' }]).map((v) => (
                  <option key={v.name} value={v.name}>{voiceLabel(v.name)} · {GENDER_TEXT[v.gender]}</option>
                ))}
              </select>
              <label className="flex items-center gap-2">Hız <input type="range" min={0.8} max={1.3} step={0.01} value={p.rate} onChange={(e) => upd(p.id, { rate: Number(e.target.value) })} className="flex-1" /> {p.rate.toFixed(2)}</label>
              <div className="flex flex-wrap gap-1">
                {(['haber', 'spor', 'magazin', 'analiz'] as const).map((s) => (
                  <button key={s} type="button" onClick={() => upd(p.id, { styles: p.styles.includes(s) ? p.styles.filter((x) => x !== s) : [...p.styles, s] })} className={cn('rounded-full border px-2 py-0.5 font-bold', p.styles.includes(s) ? 'text-white' : 'border-[rgb(var(--color-border))]')} style={p.styles.includes(s) ? { background: STYLE_COLOR[s], borderColor: STYLE_COLOR[s] } : undefined}>
                    {s === 'haber' ? 'Gündem' : s === 'spor' ? 'Spor' : s === 'magazin' ? 'Magazin' : 'Analiz'}
                  </button>
                ))}
              </div>
              <textarea value={p.writingStyle} onChange={(e) => upd(p.id, { writingStyle: e.target.value.slice(0, 400) })} rows={2} placeholder="Yazım tarzı (AI editöre talimat)" className="w-full rounded border border-[rgb(var(--color-border))] bg-transparent p-1.5" />
              <input value={p.photoUrl ?? ''} onChange={(e) => upd(p.id, { photoUrl: e.target.value.trim() || null })} placeholder="Fotoğraf URL (https://…, Medya Kütüphanesi'nden kopyalayın)" className="w-full rounded border border-[rgb(var(--color-border))] bg-transparent px-2 py-1" />
              <Toggle on={p.showCard} onChange={(v) => upd(p.id, { showCard: v })} label="Videoda sunucu kartı göster" />
              <Toggle on={p.useGemini} onChange={(v) => upd(p.id, { useGemini: v })} label="Gemini sesi (tarz komutu) kullan" />
              {p.useGemini ? (
                <textarea value={p.geminiStyle} onChange={(e) => upd(p.id, { geminiStyle: e.target.value.slice(0, 400) })} rows={2} placeholder="Konuşma tarzı komutu" className="w-full rounded border border-[rgb(var(--color-border))] bg-transparent p-1.5" />
              ) : null}
            </div>
          ) : null}
        </div>
      ))}
      <div className="space-y-1.5 rounded-lg bg-[rgb(var(--color-surface))] p-2">
        <Toggle on={gemini} onChange={setGemini} label="Gemini sunucu sesi (ücretli, tarz komutlu)" />
        <label className="flex items-center gap-2">
          Aylık bütçe ($)
          <input type="number" min={0} max={200} value={budget} onChange={(e) => setBudget(Number(e.target.value))} className="w-20 rounded border border-[rgb(var(--color-border))] bg-transparent px-2 py-0.5" />
          <span className="text-[rgb(var(--color-muted))]">bu ay {view.gemini.usedUsd.toFixed(2)} $ — dolunca standart ses</span>
        </label>
      </div>
      {msg ? <p className="text-[11px] text-emerald-600">{msg}</p> : null}
    </div>
  )
}
