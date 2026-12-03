/** AI Newsroom — shared types for the multi-editor autonomous pipeline. */

export type EditorId =
  | 'local-news'
  | 'national-news'
  | 'breaking-news'
  | 'world-news'
  | 'tech-news'
  | 'sports-news'
  | 'health-news'
  | 'politics-news'
  | 'magazine-news'
  | 'trend'
  | 'influencer'
  | 'event'
  | 'fact-checker'
  | 'category-engine'
  | 'geo-engine'
  | 'chief-editor'
  | 'archive'
  | 'afad-deprem'
  | 'finans'
  | 'kripto'
  | 'video-queue'
  | 'video-process'
  | 'entertainment'
  | 'seo-maintenance'
  | 'weather'
  | 'recategorize'
  | 'gastronomi-news'
  | 'otomobil-news'
  | 'aa-content'
  | 'anka-breaking'
  | 'anka-local'
  | 'world-cup-2026'
  | 'voleybol'
  | 'basketbol'
  | 'futbol-sozcu'
  | 'borsa'
  | 'bilim-teknoloji'
  | 'saglik-sozcu'
  | 'sozcu-breaking'
  | 'gundem'
  | 'hackernews'
  | 'freenews'
  | 'kibris-haberleri'
  | 'thin-content-backfill'
  | 'turizm-news'
  | 'gezi-news'
  | 'sinema-news'

export type EditorSchedule = '1m' | '2m' | '5m' | '10m' | '15m' | '30m' | '1h' | '4h' | '6h' | 'weekly' | 'daily' | 'pipeline' | 'off'

export interface EditorMetadata {
  id: EditorId
  name: string
  nameTr: string
  schedule: EditorSchedule
  description: string
  /** Cron path when scheduled (pipeline editors omit). */
  cronPath?: string
}

export type NewsroomEditorType = 'local' | 'national' | 'breaking' | 'trend' | 'influencer' | 'event'

/** Raw article payload produced by an editor before pipeline enrichment. */
export interface NewsroomArticleInput {
  editorId: EditorId
  editorType: NewsroomEditorType
  sourceLabel: string
  sourceUrl: string
  /** Auditable sources returned by live Google Search grounding. */
  researchSources?: Array<{ title: string; url: string }>
  originalTitle: string
  originalSummary: string
  originalContent: string
  imageUrl?: string
  /** Kaynaktan ek görseller (kaynak ayarı: görsel sayısı) — habere galeri olarak eklenir */
  extraImageUrls?: string[]
  /** Kaynak ayarı: görseller yazılı hazır haber kartı (video yerleşiminde kırpılmaz) */
  imagesAreTextCards?: boolean
  /** Kaynak sayfadaki haber videosu bağlantısı (kaynak ayarı açıksa) */
  videoUrl?: string
  rssFingerprint?: string
  rssGuid?: string
  ingestionSourceId?: string
  sourcePublishedAt?: number | null
  /** Editor-specific overrides applied after AI rewrite. */
  forcedCategoryId?: string
  /**
   * When true with forcedCategoryId, skip AI category reclassification
   * and keep the forced category (e.g. belediye duyuru → yerel-duyuru).
   */
  lockForcedCategory?: boolean
  /** Skip geo inference — pin to province slug from local worker. */
  forcedCity?: string
  forcedCitySlug?: string
  forcedDistrict?: string
  /** Optional belde/locality display (e.g. Side) — not a district. */
  forcedLocality?: string
  /**
   * When true, forcedCity/forcedDistrict/forcedLocality outrank geoEngine results
   * (human queue/admin editorial selection).
   */
  lockForcedGeo?: boolean
  extraTags?: string[]
  isBreaking?: boolean
  priorityScore?: number
  /** Full article HTML extracted from source page */
  htmlContent?: string
  /** Estimated reading time in minutes */
  readingTimeMinutes?: number
  /** Author extracted from article page */
  extractedAuthor?: string
  /**
   * When true, skip the AI rewrite step — content is already AI-generated
   * (e.g. trend editor, influencer editor). Preserves originalTitle/Summary/Content as-is.
   */
  skipAiRewrite?: boolean
  /** V2 persona override (stable aiEditors id) */
  preferredAiEditorId?: string
  /** standard | column | analysis */
  articleFormat?: 'standard' | 'column' | 'analysis'
}

/** Enriched article after fact-check, category, and geo engines. */
export interface NewsroomArticle extends NewsroomArticleInput {
  title: string
  description: string
  categoryId: string
  city: string | null
  district: string | null
  country: string
  tags: string[]
  /** 0–100 — fact-checker confidence; low values flagged for admin. */
  confidenceScore: number
  /** 1–100 — breaking urgency for feed pin. */
  priorityScore: number
  /** 0–100 composite breaking score (AI + heuristics). */
  breakingScore?: number
  isPinned?: boolean
  isBreaking: boolean
  factCheckFlags: string[]
  moderationReasons: string[]
  aiGenerated: boolean
}

export interface NewsroomRunResult {
  editorId: EditorId
  sourcesChecked: number
  itemsFetched: number
  itemsNew: number
  itemsSkipped: number
  itemsFailed: number
  draftsCreated: number
  autoPublished: number
  lowConfidence: number
  errors: string[]
  durationMs: number
  /** Phase 3.7 observable cron routing. */
  mode?: 'crawler_ingestion' | 'legacy_disabled' | 'legacy_ai'
  discovered?: number
  inserted?: number
  aiRequests?: number
  unmappedSources?: string[]
}

export function emptyNewsroomResult(editorId: EditorId): NewsroomRunResult {
  return {
    editorId,
    sourcesChecked: 0,
    itemsFetched: 0,
    itemsNew: 0,
    itemsSkipped: 0,
    itemsFailed: 0,
    draftsCreated: 0,
    autoPublished: 0,
    lowConfidence: 0,
    errors: [],
    durationMs: 0,
  }
}
