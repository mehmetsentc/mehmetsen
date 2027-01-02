/** Reels / Günün bülteni / Kendi videon ekranlarının V2 görünümüne verilen durum ve işlevler. Mantık ReelsStudio'dadır. */
import type { Dispatch, ReactNode, SetStateAction } from 'react'
import type { Digest, Mode, NewsPick, PersonasView, ReelResult, Tab, Usage } from '@/components/admin/social/ReelsStudio'
import type { PickedVideo } from '@/components/admin/social/ReelsVideoPicker'
import type { VoicesResponse } from '@/components/admin/social/reelsApi'
import type { CustomTemplate } from '@/lib/reels/customTemplate'
import type { DevelopmentPlan, DevelopmentSegment } from '@/lib/reels/developmentStory'
import type { MontageExtras } from '@/lib/reels/montageExtras'
import type { ReelTemplateId } from '@/lib/reels/reelTemplates'
import type { TemplatePreset } from '@/lib/reels/templatePresets'
import type { StoryStyle } from '@/lib/story/storyProject'

export type Labels = Record<string, [string, string]>
export type TemplateValue = 'auto' | 'none' | ReelTemplateId
export type NewsFilter = 'all' | 'video' | 'media' | 'canakkale' | 'featured'
export type Track = { id: string; name: string; active: boolean; categories: string[]; isDefault?: boolean; url?: string }
export type Signature = { mode: 'nahaber' | 'none' | 'custom'; name: string; handle: string }
type Set<T> = Dispatch<SetStateAction<T>>

export interface ReelsCtl {
  lockedMode?: 'upload' | 'digest'
  mode: Mode
  setMode: (m: Mode) => void
  tab: Tab
  setTab: (t: Tab) => void
  ready: boolean
  usage: Usage | null
  pv: PersonasView | null
  voices: VoicesResponse | null
  text: { intro: Labels; outro: Labels; music: Labels; cover: Labels; layout: Labels; transition: Record<string, string>; digestTitles: string[] }

  // haber seçici
  news: NewsPick[]
  newsLoading: boolean
  newsError: string | null
  newsMore: boolean
  loadMore: () => void
  q: string
  setQ: (v: string) => void
  searchNow: () => void
  filter: NewsFilter
  pickFilter: (f: NewsFilter) => void
  picked: NewsPick | null
  pickSingle: (n: NewsPick) => void
  selected: NewsPick[]
  toggleDigest: (n: NewsPick) => void
  move: (i: number, d: -1 | 1) => void
  ownVideo: PickedVideo | null
  setOwnVideo: (v: PickedVideo | null) => void

  // içerik ve tasarım
  template: TemplateValue
  chooseTemplate: (v: TemplateValue) => void
  /** AI'ın bu habere önerdiği şablon; 'kart' = kategori kartı */
  suggested: ReelTemplateId | 'kart'
  effectiveTpl: ReelTemplateId | null
  /** «Otomatik» üretimde gerçekten kullanılan şablon (üretimden önce null) */
  usedTpl: ReelTemplateId | null
  lookId: string | null
  /** seçili kayıtlı tasarım */
  lookPresetId: string
  lookLabel: string | null
  voiced: boolean
  presets: TemplatePreset[]
  presetPanel: (part: 'designs' | 'save', after?: () => void) => ReactNode
  customList: CustomTemplate[]
  customTpl: CustomTemplate | null
  setCustomTpl: (t: CustomTemplate | null) => void
  openBuilder: () => void
  builder: ReactNode
  effect: string
  effectDefault: string | null
  setEffect: (v: string) => void
  sticker: string
  stickerAuto: string | null
  setSticker: (v: string) => void
  /** halka yeri, konuşanın adı, gönderi metni */
  extras: MontageExtras
  setExtras: (v: MontageExtras) => void
  personaId: string
  pickPersona: (id: string) => void
  presenterChar: string
  setPresenterChar: (v: string) => void
  videoLang: 'tr' | 'en' | 'ru' | 'de'
  setVideoLang: (v: 'tr' | 'en' | 'ru' | 'de') => void
  voiceOverride: string
  setVoiceOverride: (v: string) => void
  rate: number
  setRate: (v: number) => void
  script: string
  scriptSource: 'ai' | 'rules' | 'studio' | null
  writeScript: (v: string) => void
  scriptLimit: number
  /** NaHaber Voice Editor: anlatım seçenekleri, metin işlemleri, kalite denetimi */
  voicePanel: ReactNode
  plan: () => void
  intro: string
  setIntro: (v: string) => void
  outro: string
  setOutro: (v: string) => void
  music: string
  setMusic: (v: string) => void
  musicTrackId: string
  setMusicTrackId: (v: string) => void
  tracks: Track[]
  loadTracks: () => void
  cover: string
  setCover: (v: string) => void
  layout: string
  setLayout: (v: string) => void
  setPostTheme: (nahaber: boolean) => void
  setAlwaysUseMedia: (v: boolean) => void
  saveDefaults: () => Promise<boolean>
  bindVideo: ReactNode
  broll: ReactNode
  approveMedia: (approve: boolean) => void
  storyStyle: StoryStyle
  setStoryStyle: (s: StoryStyle) => void
  openStory: () => void

  // bülten
  dTitle: string
  setDTitle: (v: string) => void
  dTransition: string
  setDTransition: Set<string>
  dOutro: string
  setDOutro: Set<string>
  dMusic: string
  dCover: string
  setDCover: (v: string) => void
  setDMusic: Set<string>
  dPersonaMode: 'single' | 'perStyle'
  setDPersonaMode: Set<'single' | 'perStyle'>
  dSig: Signature
  setDSig: (s: Signature) => void

  /** GELİŞME HABERİ: seçilen haberler tek olayın gelişmeleri olarak saat saat anlatılır */
  dev: {
    on: boolean
    set: (on: boolean) => void
    max: number
    segments: Record<string, DevelopmentSegment>
    source: DevelopmentPlan['source'] | null
    clockOf: (n: NewsPick) => { day: string; time: string }
    edit: (newsId: string, patch: Partial<DevelopmentSegment>) => void
    write: () => void
    sort: () => void
  }

  // üretim ve paylaşım
  busy: null | 'plan' | 'render' | 'approve' | 'digest' | 'write'
  error: string | null
  result: ReelResult | null
  digest: Digest | null
  /** Üretime giden seçimlerin özeti: sonuçtan sonra ayar değişti mi diye bakılır. */
  optsKey: string
  render: (force: boolean) => void
  buildDigest: () => void
  shareFmt: 'reel' | 'video_story' | 'carousel' | 'tiktok'
  setShareFmt: (f: 'reel' | 'video_story' | 'carousel' | 'tiktok') => void
  share: ReactNode
  library: ReactNode
  mediaProject: ReactNode
  story: ReactNode
}
