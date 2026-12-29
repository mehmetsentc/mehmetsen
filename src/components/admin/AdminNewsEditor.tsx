'use client'

import { NewsDepthHint } from '@/components/admin/news/NewsDepthHint'
import { publishedRowPatch } from '@/lib/news/publishedRowPatch'
import { newsImagesOf } from '@/lib/news/newsImageEdit'
import { buildEditorMediaItems, uniqueVideoUrls } from '@/lib/adminNewsMedia'
import type { MediaLinkPatch } from '@/lib/adminMediaLink'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import toast from 'react-hot-toast'
import {
  ArrowLeft, Pencil, X, Save, Loader2, Zap, Hash, Wand2, Plus, Eye, Star, Sparkles, MapPin, Share2, Bell, Clock,
} from 'lucide-react'
import { AdminSearchSelect } from '@/components/admin/AdminSearchSelect'
import { EditMediaSection, type AdditionalImageItem } from '@/components/admin/EditMediaSection'
import { RelatedNewsPicker } from '@/components/admin/RelatedNewsPicker'
import { sanitizeRelatedNews } from '@/lib/news/relatedNews'
import type { StoryLink } from '@/lib/news/storyLinks'
import { ArticleBlockEditor } from '@/components/admin/ArticleBlockEditor'
import { ArticleBlocksRenderer } from '@/components/news/ArticleBlocksRenderer'
import { filterBodyBlocksForArticleDisplay } from '@/lib/articleBlocksFromAi'
import { articleBlocksToPlainText } from '@/lib/articleBlocks'
import { deriveSeoKeywords, extractSeoKeywordsFromAiPayload } from '@/lib/seoKeywords'
import {
  getAdminCategoryGroups,
  getWorldTopicGroups,
  formatWorldTopicName,
  getYerelSubcategories,
  getYerelSubcategoryShortLabel,
  YEREL_HABER_CATEGORY_ID,
  isYerelCategoryTree,
  resolveYerelCategoryParts,
  composeYerelCategoryId,
  getKibrisSubcategories,
  getKibrisSubcategoryShortLabel,
  KIBRIS_HABERLERI_CATEGORY_ID,
  isKibrisCategoryTree,
  resolveKibrisCategoryParts,
  composeKibrisCategoryId,
} from '@/constants/config'
import { ROUTES } from '@/constants/routes'
import { TURKISH_PROVINCES, getDistrictsForProvince } from '@/constants/cities'
import { WORLD_COUNTRIES, findCountryBySlug, resolveCountrySlug } from '@/constants/countries'
import { auth } from '@/lib/firebase/auth'
import type { Post } from '@/types/post'
import type { ArticleBlock } from '@/lib/articleBlocks'
import type { AdminNewsItem } from '@/services/adminNewsService'
import { stripHtmlToNewsPlainText } from '@/lib/stripHtmlToNewsPlainText'
import { parseApiResponse } from '@/lib/parseApiResponse'
import { sanitizeVideoTrim, type VideoTrim } from '@/lib/media/videoTrim'
import { getCachedStaffScope } from '@/lib/cms/staffScopeClient'
import {
  SOCIAL_HEADLINE_MAX,
  SOCIAL_SUMMARY_MAX,
  SOCIAL_CAPTION_MAX,
  PUSH_TITLE_MAX,
  PUSH_TEXT_MAX,
  MEDIA_ALT_MAX,
  MEDIA_FILENAME_MAX,
  estimateReadingTimeMinutes,
} from '@/lib/news/distributionMeta'

/** {"caption":"..."} formatındaki bozuk değerleri temizler */
function sanitizeCaptionValue(v: string | undefined | null): string {
  const s = v?.trim() ?? ''
  if (!s.startsWith('{')) return s
  try {
    const obj = JSON.parse(s) as Record<string, unknown>
    if (typeof obj.caption === 'string' && obj.caption.trim()) return obj.caption.trim()
  } catch {
    const m = s.match(/"caption"\s*:\s*"((?:[^"\\]|\\.)*?)(?:"|$)/)
    if (m?.[1]?.trim()) return m[1].trim()
  }
  return s
}

/** yayımlanmış haberin yayın anı (öneride yalnız ondan önceki haberler aranır) */
function storyPublishedMs(post: Post | undefined): number | null {
  const raw = (post as { publishedAt?: unknown } | undefined)?.publishedAt
  if (typeof raw === 'number') return raw
  if (typeof raw === 'string') {
    const t = Date.parse(raw)
    return Number.isFinite(t) ? t : null
  }
  if (raw instanceof Date) return raw.getTime()
  return null
}

interface ProfessionalAiResult {
  /** OLAYIN GEÇMİŞİ: AI'ın yazarken kullandığı önceki haberler (elle seçilen ya da bulduğu) */
  storyLinks?: StoryLink[]
  title?: string
  spot?: string
  summary?: string
  content?: string
  bodyBlocks?: ArticleBlock[]
  seoTitle?: string
  seoDescription?: string
  categoryId?: string
  tags?: string[]
  seoKeywords?: string[]
  imageOrder?: string[]
  imageCaption?: string
  additionalImages?: AdditionalImageItem[]
  socialHeadline?: string
  socialStorySummary?: string
  socialCaption?: string
  pushTitle?: string
  pushText?: string
  imageAlt?: string
  imageFilename?: string
  videoAlt?: string
  videoFilename?: string
  readingTimeMinutes?: number
  mediaMeta?: Array<{ url: string; kind?: string; alt?: string; filename?: string }>
  qualityScore?: number
  gateDecision?: 'publish' | 'review'
  /** Manşet kaynağın yeni bilgisinden uzaksa nedeni */
  headlineIssue?: string | null
  researchSources?: Array<{ title: string; url: string }>
  liveResearchUsed?: boolean
  editorName?: string | null
  editorSlug?: string | null
  aiEditorId?: string | null
  routeConfidence?: number | null
  routeReason?: string | null
  secondaryEditorSlug?: string | null
  suggestedCitySlug?: string | null
  suggestedDistrictSlug?: string | null
  geoConfidence?: 'high' | 'medium' | 'low' | null
  geoLikelyNational?: boolean
  geoReplacedFormCity?: string | null
  suggestedCountrySlug?: string | null
  error?: string
}

const AI_EDITOR_AUTO = '__auto__'

type AiEditorOption = {
  id: string
  name: string
  slug: string
  title: string
  desk?: string
  personaType?: string
  assignableForNews?: boolean
  primarySpecialization?: string
  categoryIds?: string[]
  managedCategories?: string[]
  citySlug?: string | null
  districtSlug?: string | null
}

function cityDisplayName(citySlug: string): string {
  return TURKISH_PROVINCES.find((p) => p.slug === citySlug)?.name ?? citySlug
}

function aiEditorGroupLabel(editor: AiEditorOption): string {
  if (editor.personaType === 'columnist') return 'AI KÖŞE YAZARLARI'
  if (editor.personaType === 'local_editor') {
    if (editor.citySlug) {
      return `YEREL · ${cityDisplayName(editor.citySlug).toLocaleUpperCase('tr-TR')}`
    }
    return 'YEREL'
  }
  if (editor.personaType === 'breaking_editor') return 'SON DAKİKA'
  if (editor.personaType === 'senior_editor') return 'GENEL'
  if (
    editor.personaType === 'seo_editor' ||
    editor.personaType === 'copy_editor' ||
    editor.personaType === 'verification_editor'
  ) {
    return 'İÇ AJANLAR'
  }
  return (editor.desk || editor.primarySpecialization || 'MASA').toLocaleUpperCase('tr-TR')
}

/** Dropdown sort key: category/desk or city name — not editor personal name. */
function aiEditorLabelSortKey(editor: AiEditorOption): string {
  if (editor.personaType === 'local_editor') {
    if (editor.citySlug) return cityDisplayName(editor.citySlug)
    return 'Yerel'
  }
  return (editor.desk || editor.primarySpecialization || aiEditorGroupLabel(editor)).trim()
}

function compareAiEditorsByLabel(a: AiEditorOption, b: AiEditorOption): number {
  const byLabel = aiEditorLabelSortKey(a).localeCompare(aiEditorLabelSortKey(b), 'tr')
  if (byLabel !== 0) return byLabel
  return a.name.localeCompare(b.name, 'tr')
}

function editorMatchesContext(
  editor: AiEditorOption,
  categoryId: string,
  citySlug: string
): boolean {
  const city = citySlug.trim().toLowerCase()
  if (city && (editor.citySlug === city || editor.slug === `yerel-${city}`)) return true
  const cat = categoryId.trim()
  if (!cat) return false
  const managed = editor.managedCategories?.length
    ? editor.managedCategories
    : editor.categoryIds ?? []
  if (managed.includes(cat)) return true
  if (cat.startsWith('yerel-') && editor.personaType === 'local_editor' && !editor.citySlug) {
    return true
  }
  return false
}

export type AdminNewsEditorMode = 'create' | 'edit'
export type AdminNewsEditorVariant = 'drawer' | 'page'

export interface AdminNewsEditorProps {
  mode: AdminNewsEditorMode
  variant: AdminNewsEditorVariant
  post?: Post | AdminNewsItem
  userId: string
  username: string
  onClose?: () => void
  onSaved?: (updated: Partial<AdminNewsItem>) => void
}

function clampSeoTitle(text: string, max = 65): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const sp = cut.lastIndexOf(' ')
  return sp > max * 0.6 ? cut.slice(0, sp) : cut
}

function clampSeoDescription(text: string, max = 165): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const ends = [cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! ')]
  const best = Math.max(...ends)
  if (best > max * 0.55) return cut.slice(0, best + 1)
  const sp = cut.lastIndexOf(' ')
  return sp > max * 0.6 ? cut.slice(0, sp) : cut
}

function normalizeTag(raw: string): string {
  return raw.trim().toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-')
}

function parseTagInput(raw: string): string[] {
  return raw.split(/[,;]+/).map(normalizeTag).filter(Boolean)
}

function mergeTags(existing: string[], incoming: string[]): string[] {
  const set = new Set(existing.map(normalizeTag).filter(Boolean))
  for (const tag of incoming) set.add(tag)
  return [...set]
}

const fieldInputCls =
  'w-full rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-3 py-2.5 text-sm text-[rgb(var(--color-text))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--color-brand))]'
const fieldCardInputCls =
  'w-full rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-2.5 text-sm text-[rgb(var(--color-text))] placeholder:text-[rgb(var(--color-muted))] focus:outline-none focus:ring-2 focus:ring-emerald-500'

function newCreateRequestId(): string {
  const c = typeof globalThis !== 'undefined' ? (globalThis.crypto as Crypto | undefined) : undefined
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  const bytes = new Uint8Array(16)
  if (c && typeof c.getRandomValues === 'function') c.getRandomValues(bytes)
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export function AdminNewsEditor({
  mode,
  variant,
  post,
  userId,
  username: _username,
  onClose,
  onSaved,
}: AdminNewsEditorProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  // Oturum başına rastgele anahtar: yükleme klasörü + oluşturma isteğinin
  // tekrarını tanımak için. Kalıcı haber kimliği sunucuda üretilir
  // (`useId()` değerleri sayfa açılışları arasında tekrarlandığından kullanılmaz).
  const [createRequestId] = useState(newCreateRequestId)
  const mediaPostId = post?.id ?? `draft-${createRequestId}`

  const [title, setTitle] = useState(post?.title ?? '')
  const [slug, setSlug] = useState((post as (Post & { slug?: string }) | undefined)?.slug ?? '')
  const [summary, setSummary] = useState(post?.summary ?? '')
  const [content, setContent] = useState(() => stripHtmlToNewsPlainText(post?.content ?? ''))
  const [bodyBlocks, setBodyBlocks] = useState<ArticleBlock[]>(post?.bodyBlocks ?? [])
  const [articleLayout, setArticleLayout] = useState<'standard' | 'longform'>(
    post?.articleLayout === 'longform' ? 'longform' : 'standard'
  )
  const [articleFormat, setArticleFormat] = useState<'standard' | 'column' | 'analysis'>(
    post?.articleFormat === 'column' || post?.articleFormat === 'analysis'
      ? post.articleFormat
      : 'standard'
  )
  const [aiEditorId, setAiEditorId] = useState(
    post?.aiEditorId?.trim() ? post.aiEditorId.trim() : AI_EDITOR_AUTO
  )
  const [aiEditors, setAiEditors] = useState<AiEditorOption[]>([])
  const [routedEditorLabel, setRoutedEditorLabel] = useState<string | null>(null)
  const [spot, setSpot] = useState(post?.spot ?? '')
  const [categoryId, setCategoryId] = useState(post?.categoryId ?? '')
  const [countryCategoryId, setCountryCategoryId] = useState(post?.countryCategoryId?.trim() ?? '')
  const [status, setStatus] = useState<string>(post?.status ?? (mode === 'create' ? 'pending' : 'draft'))
  const [citySlug, setCitySlug] = useState((post as (Post & { citySlug?: string }) | undefined)?.citySlug?.trim() ?? '')
  const [districtSlug, setDistrictSlug] = useState(post?.districtSlug?.trim() ?? '')
  // Phase 2: a new article by an il/ilçe/kategori editor starts inside their scope
  // (the server rejects anything outside it).
  useEffect(() => {
    if (post) return
    const scope = getCachedStaffScope()
    if (!scope?.scoped) return
    if (scope.provinceSlug) setCitySlug((v) => v || scope.provinceSlug!)
    if (scope.districtSlug) setDistrictSlug((v) => v || scope.districtSlug!)
    if (scope.categoryId) setCategoryId((v) => v || scope.categoryId!)
  }, [post])
  const [countrySlug, setCountrySlug] = useState(() => {
    // Domestic articles store citySlug for location; don't resolve country from 'Türkiye'
    // — doing so makes countrySlug truthy and hides the city dropdown on re-edit.
    const existingCitySlug = (post as (Post & { citySlug?: string }) | undefined)?.citySlug?.trim()
    if (existingCitySlug) return ''
    return resolveCountrySlug(
      (post as (Post & { countrySlug?: string }) | undefined)?.countrySlug,
      (post as (Post & { country?: string; location?: { country?: string } }) | undefined)?.country
        ?? (post as (Post & { location?: { country?: string } }) | undefined)?.location?.country
    )
  })
  const isWorldCategory = categoryId === 'dunya'
  const worldTopicGroups = useMemo(() => getWorldTopicGroups(), [])
  const yerelCategoryParts = useMemo(() => resolveYerelCategoryParts(categoryId), [categoryId])
  const yerelSubcategories = useMemo(() => getYerelSubcategories(), [])
  const kibrisCategoryParts = useMemo(() => resolveKibrisCategoryParts(categoryId), [categoryId])
  const kibrisSubcategories = useMemo(() => getKibrisSubcategories(), [])
  const categorySearchGroups = useMemo(
    () => [
      { options: [{ value: '', label: '— seçin —' }] },
      ...getAdminCategoryGroups().map((group) => ({
        label: group.label,
        options: group.categories.map((cat) => ({
          value: cat.id,
          label: cat.parentId ? `↳ ${cat.name}` : cat.name,
        })),
      })),
    ],
    []
  )
  const worldTopicSearchGroups = useMemo(
    () => [
      { options: [{ value: '', label: '— Dünya alt kategori —' }] },
      ...worldTopicGroups.map((group) => ({
        label: group.label,
        options: group.categories.map((cat) => ({
          value: cat.id,
          label: formatWorldTopicName(cat.name),
        })),
      })),
    ],
    [worldTopicGroups]
  )
  const countrySearchGroups = useMemo(
    () => [
      { options: [{ value: '', label: '— Ülke seçin —' }] },
      {
        label: 'Ülkeler',
        options: WORLD_COUNTRIES.map((country) => ({
          value: country.slug,
          label: country.name,
        })),
      },
    ],
    []
  )
  const yerelSearchGroups = useMemo(
    () => [
      {
        options: [
          { value: '', label: '— Genel yerel —' },
          ...yerelSubcategories.map((cat) => ({
            value: cat.id,
            label: getYerelSubcategoryShortLabel(cat),
          })),
        ],
      },
    ],
    [yerelSubcategories]
  )
  const kibrisSearchGroups = useMemo(
    () => [
      {
        options: [
          { value: '', label: '— Genel Kıbrıs —' },
          ...kibrisSubcategories.map((cat) => ({
            value: cat.id,
            label: getKibrisSubcategoryShortLabel(cat),
          })),
        ],
      },
    ],
    [kibrisSubcategories]
  )
  const mainCategoryValue = isYerelCategoryTree(categoryId)
    ? YEREL_HABER_CATEGORY_ID
    : isKibrisCategoryTree(categoryId)
      ? KIBRIS_HABERLERI_CATEGORY_ID
      : categoryId
  const availableDistricts = useMemo(() => getDistrictsForProvince(citySlug), [citySlug])
  const [thumbnail, setThumbnail] = useState(post?.coverImageUrl ?? '')
  const [imageCaption, setImageCaption] = useState(sanitizeCaptionValue(post?.imageCaption) || '')
  // ÇOKLU VİDEO (27 Ara 2026): sıralı videolar; ilki ana video (eski `videoUrl` alanı)
  // ÇOKLU VİDEO: eski `videoUrl` alanı önde (tarayıcı kayıtlarında mediaItems'ta olmayabilir), sonra mediaItems videoları
  const [videoUrls, setVideoUrls] = useState<string[]>(() => uniqueVideoUrls([...(typeof (post as unknown as { videoUrl?: unknown } | undefined)?.videoUrl === 'string' ? [(post as unknown as { videoUrl: string }).videoUrl] : []), ...(post?.mediaItems ?? []).filter((m) => m.type === 'video').map((m) => m.url)]))
  const videoUrl = videoUrls[0] ?? ''
  // undefined = kayıttan henüz okunmadı (gönderilmez; açık ayar yanlışlıkla silinmesin)
  const postMix = (post as { reelMixPhotos?: unknown } | undefined)?.reelMixPhotos
  const [reelMixPhotos, setReelMixPhotos] = useState<boolean | undefined>(postMix !== undefined ? postMix === true : mode === 'create' ? false : undefined)
  // Taranan haberlerde bazı görseller yalnız mediaItems'tadır; listeye alınmazsa kaydedince silinirlerdi.
  const [additionalImages, setAdditionalImages] = useState<AdditionalImageItem[]>(() =>
    post ? newsImagesOf(post).filter((img) => img.url !== post.coverImageUrl?.trim()) : []
  )
  const [tags, setTags] = useState<string[]>(post?.tags ?? [])
  // OLAYIN ÖNCEKİ HABERLERİ (10 Ara): null = kayıttan henüz okunmadı (o hâlde gönderilmez, mevcut liste silinmez)
  const [relatedNews, setRelatedNews] = useState<StoryLink[] | null>(
    Array.isArray(post?.relatedNews) ? sanitizeRelatedNews(post?.relatedNews, post?.id) : mode === 'create' ? [] : null,
  )
  // HABER VİDEOSU KIRPMA: undefined = kayıttan henüz okunmadı (gönderilmez), null = kırpma yok
  const postTrim = (post as { videoTrim?: unknown } | undefined)?.videoTrim
  const [videoTrim, setVideoTrim] = useState<VideoTrim | null | undefined>(
    postTrim !== undefined ? sanitizeVideoTrim(postTrim) : mode === 'create' ? null : undefined,
  )
  const [tagInput, setTagInput] = useState('')
  useEffect(() => {
    if ((relatedNews !== null && videoTrim !== undefined && reelMixPhotos !== undefined) || !post?.id) return
    let alive = true
    void (async () => {
      try {
        const token = (await auth.currentUser?.getIdToken()) ?? ''
        const res = await fetch(`/api/admin/news/${encodeURIComponent(post.id)}`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        const doc = res.ok ? ((await res.json()) as { relatedNews?: unknown; videoTrim?: unknown; reelMixPhotos?: unknown }) : null
        // okunamazsa liste gönderilmez: kayıttaki ilgili haberler yanlışlıkla silinmesin
        if (alive && doc) {
          setRelatedNews((cur) => cur ?? sanitizeRelatedNews(doc.relatedNews, post.id))
          setVideoTrim((cur) => (cur === undefined ? sanitizeVideoTrim(doc.videoTrim) : cur))
          setReelMixPhotos((cur) => (cur === undefined ? doc.reelMixPhotos === true : cur))
        }
      } catch {
        /* liste null kalır */
      }
    })()
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post?.id])
  const storedSeoTitle = post?.seoTitle?.trim() ?? ''
  const storedSeoDescription = post?.seoDescription?.trim() ?? ''
  const [seoTitle, setSeoTitle] = useState(storedSeoTitle || post?.title?.trim() || '')
  const [seoDescription, setSeoDescription] = useState(
    storedSeoDescription || post?.summary?.trim() || post?.spot?.trim() || ''
  )
  const [seoKeywords, setSeoKeywords] = useState<string[]>(
    (post as (Post & { seoKeywords?: string[] }) | undefined)?.seoKeywords ?? []
  )
  const [seoKeywordInput, setSeoKeywordInput] = useState('')
  const [socialHeadline, setSocialHeadline] = useState(post?.socialHeadline?.trim() ?? '')
  const [socialStorySummary, setSocialStorySummary] = useState(post?.socialStorySummary?.trim() ?? '')
  const [socialCaption, setSocialCaption] = useState(post?.socialCaption?.trim() ?? '')
  const [pushTitle, setPushTitle] = useState(post?.pushTitle?.trim() ?? '')
  const [pushText, setPushText] = useState(post?.pushText?.trim() ?? '')
  const [imageAlt, setImageAlt] = useState(post?.imageAlt?.trim() || sanitizeCaptionValue(post?.imageCaption) || '')
  const [imageFilename, setImageFilename] = useState(post?.imageFilename?.trim() ?? '')
  const [videoAlt, setVideoAlt] = useState(post?.videoAlt?.trim() ?? '')
  const [videoFilename, setVideoFilename] = useState(post?.videoFilename?.trim() ?? '')
  const [readingTimeMinutes, setReadingTimeMinutes] = useState<number>(
    post?.readingTimeMinutes && post.readingTimeMinutes > 0
      ? post.readingTimeMinutes
      : estimateReadingTimeMinutes([post?.title, post?.spot, post?.content].filter(Boolean).join(' '))
  )
  const [aiKwLoading, setAiKwLoading] = useState(false)
  const autoKwAttemptedRef = useRef(false)
  const distributionRef = useRef<HTMLDivElement>(null)
  const seoTitleUsesFallback = mode === 'edit' && !storedSeoTitle
  const seoDescriptionUsesFallback = mode === 'edit' && !storedSeoDescription
  const [isBreaking, setIsBreaking] = useState<boolean>(post?.isBreaking ?? false)
  const [featured, setFeatured] = useState<boolean>(
    post?.featured === true || post?.isEditorPick === true
  )
  const [localFeatured, setLocalFeatured] = useState<boolean>(post?.localFeatured === true)
  const [isLiveBlog, setIsLiveBlog] = useState<boolean>(post?.isLiveBlog ?? false)
  const [liveUpdateDraft, setLiveUpdateDraft] = useState('')
  const [liveUpdates, setLiveUpdates] = useState(
    () =>
      (post?.liveUpdates ?? []).map((u, i) => ({
        id: u.id || `u-${i + 1}`,
        content: u.content,
        timestamp: u.timestamp || new Date().toISOString(),
        author: u.author,
      }))
  )
  const [mediaUploading, setMediaUploading] = useState(false)
  const pendingLinkRef = useRef<(() => Promise<MediaLinkPatch | null>) | null>(null)
  const [saving, setSaving] = useState(false)
  const [aiPreparing, setAiPreparing] = useState(false)
  const [aiQualityScore, setAiQualityScore] = useState<number | null>(null)
  const [aiResearchSources, setAiResearchSources] = useState<
    Array<{ title: string; url: string }>
  >(
    (post as (Post & {
      aiResearchSources?: Array<{ title: string; url: string }>
    }) | undefined)?.aiResearchSources ?? []
  )
  const [aiGateDecision, setAiGateDecision] = useState<'publish' | 'review' | null>(null)
  const [showAiPreview, setShowAiPreview] = useState(false)

  const aiPreviewBlocks = useMemo(
    () =>
      filterBodyBlocksForArticleDisplay(bodyBlocks, {
        title,
        spot,
        summary,
        coverImageUrl: thumbnail || undefined,
      }),
    [bodyBlocks, title, spot, summary, thumbnail]
  )

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const token = (await auth.currentUser?.getIdToken()) ?? ''
        if (!token) return
        const res = await fetch('/api/admin/ai-editors?status=active', {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (!res.ok) return
        const data = (await res.json()) as {
          editors?: AiEditorOption[]
        }
        if (cancelled) return
        setAiEditors(data.editors ?? [])
        // Yanlış konumdan kalan ilçe editörü (İmamoğlu haberi → Adana/İmamoğlu masası): haber o ilçede değilse seçim otomatiğe döner
        const stored = data.editors?.find((e) => e.id === post?.aiEditorId?.trim())
        if (stored?.districtSlug && stored.districtSlug !== (post?.districtSlug?.trim() ?? '')) {
          setAiEditorId((v) => (v === stored.id ? AI_EDITOR_AUTO : v))
        }
      } catch {
        /* ignore */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const headerTitle = mode === 'create' ? 'Yeni Haber' : 'Haberi Düzenle'
  const saveLabel = mode === 'create' ? 'Yayınla' : 'Kaydet'

  const addTagsFromInput = () => {
    const parsed = parseTagInput(tagInput)
    if (parsed.length === 0) return
    setTags((prev) => mergeTags(prev, parsed))
    setTagInput('')
  }

  const generateAiKeywords = async (opts?: { silent?: boolean }) => {
    if (aiKwLoading) return
    setAiKwLoading(true)
    try {
      const token = await auth.currentUser?.getIdToken() ?? ''
      if (!token) {
        toast.error('Oturum süresi doldu — sayfayı yenileyin')
        return
      }
      const bodyText =
        content.trim() ||
        articleBlocksToPlainText(bodyBlocks).trim() ||
        summary.trim() ||
        spot.trim()
      const input = [title, bodyText].filter(Boolean).join('\n\n').slice(0, 2000)
      if (!input.trim()) {
        if (!opts?.silent) toast.error('Anahtar kelime üretmek için başlık veya içerik gerekli')
        return
      }
      const res = await fetch('/api/admin/ai-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ mode: 'keywords', input }),
        signal: AbortSignal.timeout(90_000),
      })
      const data = await parseApiResponse<{
        keywords?: string[]
        seoKeywords?: string[]
        error?: string
      }>(res)
      if (!res.ok) {
        throw new Error(data.error || `AI isteği başarısız (${res.status})`)
      }
      let nextKeywords = extractSeoKeywordsFromAiPayload(data)
      if (nextKeywords.length === 0) {
        nextKeywords = deriveSeoKeywords(title, tags, spot || summary)
      }
      if (nextKeywords.length === 0) {
        if (!opts?.silent) toast.error('AI anahtar kelime üretemedi')
        return
      }
      setSeoKeywords((prev) => [...new Set([...prev, ...nextKeywords])])
      if (!opts?.silent) toast.success(`${nextKeywords.length} anahtar kelime eklendi`)
    } catch (error) {
      const fallback = deriveSeoKeywords(title, tags, spot || summary)
      if (fallback.length > 0) {
        setSeoKeywords((prev) => [...new Set([...prev, ...fallback])])
        if (!opts?.silent) toast.success(`${fallback.length} anahtar kelime (yedek) eklendi`)
      } else if (!opts?.silent) {
        toast.error(error instanceof Error ? error.message : 'AI isteği başarısız')
      }
    } finally {
      setAiKwLoading(false)
    }
  }

  const buildPayload = () => {
    const country = countrySlug ? findCountryBySlug(countrySlug) : undefined
    const payloadTags =
      country
        ? mergeTags(tags, [country.slug, normalizeTag(country.name)])
        : tags

    return {
    title,
    slug: slug.trim() || undefined,
    summary,
    content,
    bodyBlocks,
    articleLayout,
    articleFormat,
    aiEditorId: aiEditorId && aiEditorId !== AI_EDITOR_AUTO ? aiEditorId : null,
    spot,
    categoryId,
    countryCategoryId: categoryId === 'dunya' ? countryCategoryId : '',
    status,
    thumbnail,
    imageCaption,
    videoUrl,
    videoUrls,
    ...(reelMixPhotos !== undefined ? { reelMixPhotos } : {}),
    ...(videoTrim !== undefined ? { videoTrim: videoUrl.trim() ? videoTrim : null } : {}),
    additionalImages,
    tags: payloadTags,
    ...(relatedNews ? { relatedNews } : {}),
    seoTitle,
    seoDescription,
    seoKeywords,
    socialHeadline,
    socialStorySummary,
    socialCaption,
    pushTitle,
    pushText,
    imageAlt,
    imageFilename,
    videoAlt,
    videoFilename,
    readingTimeMinutes,
    aiResearchSources,
    isBreaking,
    featured,
    localFeatured,
    isLiveBlog,
    liveUpdates: isLiveBlog ? liveUpdates : [],
    sourceUrl: post?.sourceUrl,
    rssGuid: post?.rssGuid,
    sourceLabel: post?.sourceLabel,
    originalTitle: post?.originalTitle,
    ingestionSourceId: post?.ingestionSourceId,
    ...(countrySlug
      ? {
          countrySlug,
          country: country?.name ?? countrySlug,
          location: {
            country: country?.name ?? countrySlug,
            city: '',
            lat: 0,
            lng: 0,
          },
        }
      : citySlug
        ? {
            citySlug,
            city: TURKISH_PROVINCES.find((p) => p.slug === citySlug)?.name ?? citySlug,
            country: 'Türkiye',
            countrySlug: '',  // Domestic article — clear any stale countrySlug
            ...(districtSlug ? { districtSlug } : {}),
          }
        : {}),
    }
  }

  const selectedAiEditor = useMemo(
    () => aiEditors.find((editor) => editor.id === aiEditorId) ?? null,
    [aiEditors, aiEditorId]
  )
  const isAutoEditor = aiEditorId === AI_EDITOR_AUTO
  const assignableEditors = useMemo(
    () =>
      aiEditors.filter(
        (e) =>
          e.assignableForNews !== false &&
          e.personaType !== 'seo_editor' &&
          e.personaType !== 'copy_editor' &&
          e.personaType !== 'verification_editor'
      ),
    [aiEditors]
  )
  const recommendedEditors = useMemo(
    () =>
      assignableEditors
        .filter((e) => editorMatchesContext(e, categoryId, citySlug))
        .slice()
        .sort(compareAiEditorsByLabel),
    [assignableEditors, categoryId, citySlug]
  )
  const otherEditors = useMemo(() => {
    const recIds = new Set(recommendedEditors.map((e) => e.id))
    return assignableEditors.filter((e) => !recIds.has(e.id))
  }, [assignableEditors, recommendedEditors])
  const editorsByGroup = useMemo(() => {
    const map = new Map<string, AiEditorOption[]>()
    for (const editor of otherEditors) {
      const group = aiEditorGroupLabel(editor)
      const list = map.get(group) ?? []
      list.push(editor)
      map.set(group, list)
    }
    return [...map.entries()]
      .map(([group, list]) => [group, list.slice().sort(compareAiEditorsByLabel)] as const)
      .sort(([groupA], [groupB]) => groupA.localeCompare(groupB, 'tr'))
  }, [otherEditors])

  const aiPrepareButtonLabel = useMemo(() => {
    if (isAutoEditor) {
      return routedEditorLabel
        ? `${routedEditorLabel} ile haberi hazırla`
        : '✨ Uzman AI Editörle Haberi Hazırla'
    }
    if (selectedAiEditor) {
      const desk = selectedAiEditor.desk || selectedAiEditor.primarySpecialization || ''
      if (selectedAiEditor.slug === 'deniz-erdem') return 'Deniz Erdem ile spor haberini hazırla'
      if (selectedAiEditor.slug === 'burak-celik') return 'Burak Çelik ile yerel haberi hazırla'
      if (selectedAiEditor.slug === 'arda-sahin') return 'Arda Şahin ile son dakika haberi hazırla'
      if (selectedAiEditor.slug === 'kerem-aydin') return 'Kerem Aydın ile ekonomi haberini hazırla'
      return `${selectedAiEditor.name} ile ${desk ? `${desk.toLocaleLowerCase('tr-TR')} ` : ''}haberi hazırla`
    }
    return 'Editör seçip hazırla'
  }, [isAutoEditor, routedEditorLabel, selectedAiEditor])

  const runProfessionalAi = async (autoPublish: boolean, opts?: { requireEditor?: boolean }) => {
    if (opts?.requireEditor && !isAutoEditor && !aiEditorId) {
      toast.error('Önce bir AI editör / yazar seçin')
      return
    }
    const rawInput = stripHtmlToNewsPlainText(
      [title, spot, summary, content].filter(Boolean).join('\n\n').trim()
    )
    if (rawInput.length < 80) {
      toast.error('AI editör için en az 80 karakter ham haber metni girin')
      return
    }
    if (mediaUploading) {
      toast.error('Önce görsel yüklemesinin tamamlanmasını bekleyin')
      return
    }

    setAiPreparing(true)
    try {
      const currentUser = auth.currentUser
      if (!currentUser) throw new Error('Giriş gerekli')
      const token = await currentUser.getIdToken()
      const imageUrls = [thumbnail, ...additionalImages.map((image) => image.url)].filter(Boolean)
      const res = await fetch('/api/admin/ai-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          mode: 'publish-ready',
          input: rawInput,
          // formdaki başlık önceki AI başlığı olabilir; kaynağın manşeti ayrıca gider
          ...(post?.originalTitle ? { sourceTitle: post.originalTitle } : {}),
          ...(post?.id ? { newsId: post.id } : {}),
          ...(relatedNews?.length ? { storyLinks: relatedNews } : {}),
          imageUrls,
          videoUrls,
          articleFormat,
          autoRoute: isAutoEditor,
          ...(isAutoEditor
            ? {}
            : { aiEditorId }),
          ...(categoryId ? { categoryId } : {}),
          ...(citySlug ? { citySlug } : {}),
          ...(districtSlug ? { districtSlug } : {}),
          isBreaking,
        }),
        // Server answers within ~95 s (Cloudflare closes proxied requests at 100 s).
        signal: AbortSignal.timeout(100_000),
      })
      const data = await parseApiResponse<ProfessionalAiResult>(res)
      if (!res.ok) throw new Error(data.error || 'AI editör haberi hazırlayamadı')

      const nextTitle = stripHtmlToNewsPlainText(data.title?.trim() || title)
      const nextSpot = stripHtmlToNewsPlainText(data.spot?.trim() || spot)
      const nextSummary = stripHtmlToNewsPlainText(data.summary?.trim() || summary)
      const nextContent = stripHtmlToNewsPlainText(data.content?.trim() || content)
      const nextBlocks = Array.isArray(data.bodyBlocks) ? data.bodyBlocks : bodyBlocks
      const nextThumbnail = data.imageOrder?.[0] || thumbnail
      const nextAdditional = Array.isArray(data.additionalImages)
        ? data.additionalImages.map((img) => ({
            ...img,
            caption: img.caption ? sanitizeCaptionValue(img.caption) || img.caption : img.caption,
          }))
        : additionalImages
      const nextStatus = data.gateDecision === 'publish' ? 'published' : 'pending'

      setTitle(nextTitle)
      setSpot(nextSpot)
      setSummary(nextSummary)
      setContent(nextContent)
      setBodyBlocks(nextBlocks)
      setSeoTitle(clampSeoTitle(data.seoTitle?.trim() || nextTitle))
      setSeoDescription(clampSeoDescription(data.seoDescription?.trim() || nextSummary))
      if (data.categoryId?.trim()) setCategoryId(data.categoryId.trim())
      if (data.suggestedCountrySlug?.trim()) {
        setCountrySlug(data.suggestedCountrySlug.trim())
        setCitySlug('')
        setDistrictSlug('')
        if (!data.categoryId?.trim() || data.categoryId === 'gundem') {
          setCategoryId('dunya')
        }
      } else if (data.geoLikelyNational) {
        // GÖREV 43: metin birden çok ili anlatıyor → il haberi değil
        setCitySlug('')
        setDistrictSlug('')
      } else {
        if (data.suggestedCitySlug?.trim()) {
          if (data.suggestedCitySlug.trim() !== citySlug) setDistrictSlug('')
          setCitySlug(data.suggestedCitySlug.trim())
        }
        if (data.suggestedDistrictSlug?.trim()) setDistrictSlug(data.suggestedDistrictSlug.trim())
      }
      if (data.aiEditorId?.trim() && isAutoEditor) {
        // Keep AUTO selected; show who was routed
        const label = data.editorName
          ? `${data.editorName}${data.editorSlug ? '' : ''}`
          : null
        if (data.editorName) {
          const deskHint = aiEditors.find((e) => e.id === data.aiEditorId)?.desk
          setRoutedEditorLabel(
            deskHint ? `${data.editorName} — ${deskHint}` : data.editorName
          )
        }
        void label
      }
      if (Array.isArray(data.tags)) setTags(data.tags)
      // AI'ın bulduğu önceki haberler listeye eklenir (editör kaydetmeden önce çıkarabilir)
      if (Array.isArray(data.storyLinks) && data.storyLinks.length) {
        const found = sanitizeRelatedNews(data.storyLinks, post?.id)
        setRelatedNews((cur) => {
          const base = cur ?? []
          const ids = new Set(base.map((l) => l.id))
          return [...base, ...found.filter((l) => !ids.has(l.id))].slice(0, 5)
        })
        if (found.length) toast.success(`AI editör olayın ${found.length} önceki haberini dikkate aldı`)
      }
      {
        const aiKeywords =
          Array.isArray(data.seoKeywords) && data.seoKeywords.length > 0
            ? data.seoKeywords
            : deriveSeoKeywords(nextTitle, Array.isArray(data.tags) ? data.tags : tags, nextSpot)
        if (aiKeywords.length > 0) setSeoKeywords(aiKeywords)
      }
      setThumbnail(nextThumbnail)
      setImageCaption(sanitizeCaptionValue(data.imageCaption) || imageCaption || nextTitle)
      setSocialHeadline(data.socialHeadline?.trim() || nextTitle)
      setSocialStorySummary(data.socialStorySummary?.trim() || nextSpot)
      setSocialCaption(data.socialCaption?.trim() || nextSummary)
      setPushTitle(data.pushTitle?.trim() || nextTitle)
      setPushText(data.pushText?.trim() || nextSpot)
      setImageAlt(data.imageAlt?.trim() || sanitizeCaptionValue(data.imageCaption) || nextTitle)
      setImageFilename(data.imageFilename?.trim() || '')
      setVideoAlt(data.videoAlt?.trim() || (videoUrl ? `${nextTitle} videosu` : ''))
      setVideoFilename(data.videoFilename?.trim() || '')
      setReadingTimeMinutes(
        data.readingTimeMinutes && data.readingTimeMinutes > 0
          ? data.readingTimeMinutes
          : estimateReadingTimeMinutes(`${nextTitle} ${nextSpot} ${nextContent}`)
      )
      const nextAdditionalWithMeta = nextAdditional.map((img) => {
        const meta = data.mediaMeta?.find((item) => item.url === img.url)
        return {
          ...img,
          alt: meta?.alt || img.alt || '',
          filename: meta?.filename || img.filename || '',
        }
      })
      setAdditionalImages(nextAdditionalWithMeta)
      setAiQualityScore(data.qualityScore ?? null)
      setAiGateDecision(data.gateDecision ?? 'review')
      setAiResearchSources(
        Array.isArray(data.researchSources) ? data.researchSources : []
      )
      setStatus(nextStatus)
      setShowAiPreview(true)
      requestAnimationFrame(() => {
        distributionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })

      const editorLabel =
        data.editorName?.trim() ||
        routedEditorLabel ||
        selectedAiEditor?.name
      if (data.headlineIssue) toast.error('Manşeti kontrol edin: kaynağın manşetindeki haberi söylemiyor ya da bilinen sonucu tekrarlıyor')
      if (!autoPublish) {
        toast.success(
          editorLabel
            ? data.gateDecision === 'publish'
              ? `${editorLabel} ile yayıma hazırlandı`
              : `${editorLabel} ile hazırlandı; incelemeye alındı`
            : data.gateDecision === 'publish'
              ? 'Haber yayıma hazırlandı'
              : 'Haber hazırlandı; kalite kontrolü nedeniyle incelemeye alındı'
        )
        return
      }

      const payload = {
        ...buildPayload(),
        title: nextTitle,
        spot: nextSpot,
        summary: nextSummary,
        content: nextContent,
        bodyBlocks: nextBlocks,
        seoTitle: clampSeoTitle(data.seoTitle?.trim() || nextTitle),
        seoDescription: clampSeoDescription(data.seoDescription?.trim() || nextSummary),
        categoryId: data.categoryId?.trim() || categoryId,
        tags: Array.isArray(data.tags) ? data.tags : tags,
        seoKeywords: Array.isArray(data.seoKeywords) ? data.seoKeywords : seoKeywords,
        thumbnail: nextThumbnail,
        imageCaption: sanitizeCaptionValue(data.imageCaption) || imageCaption || nextTitle,
        additionalImages: nextAdditionalWithMeta,
        socialHeadline: data.socialHeadline?.trim() || nextTitle,
        socialStorySummary: data.socialStorySummary?.trim() || nextSpot,
        socialCaption: data.socialCaption?.trim() || nextSummary,
        pushTitle: data.pushTitle?.trim() || nextTitle,
        pushText: data.pushText?.trim() || nextSpot,
        imageAlt: data.imageAlt?.trim() || nextTitle,
        imageFilename: data.imageFilename?.trim() || '',
        videoAlt: data.videoAlt?.trim() || '',
        videoFilename: data.videoFilename?.trim() || '',
        readingTimeMinutes:
          data.readingTimeMinutes && data.readingTimeMinutes > 0
            ? data.readingTimeMinutes
            : estimateReadingTimeMinutes(`${nextTitle} ${nextSpot} ${nextContent}`),
        aiEditorId: data.aiEditorId || (isAutoEditor ? null : aiEditorId) || null,
        citySlug: data.geoLikelyNational ? '' : data.suggestedCitySlug?.trim() || citySlug,
        districtSlug: data.geoLikelyNational
          ? ''
          : data.suggestedDistrictSlug?.trim() ||
            (data.suggestedCitySlug?.trim() && data.suggestedCitySlug.trim() !== citySlug ? '' : districtSlug),
        countrySlug: data.suggestedCountrySlug?.trim() || countrySlug,
        aiResearchSources: Array.isArray(data.researchSources) ? data.researchSources : [],
        status: nextStatus,
      }
      const saveUrl = mode === 'create' ? '/api/admin/news' : `/api/admin/news/${post?.id}`
      const saveRes = await fetch(saveUrl, {
        method: mode === 'create' ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(
          mode === 'create' ? { ...payload, createRequestId } : payload
        ),
      })
      if (!saveRes.ok) {
        const error = await saveRes.json().catch(() => ({})) as { error?: string }
        throw new Error(error.error || `Kayıt başarısız (${saveRes.status})`)
      }
      toast.success(
        nextStatus === 'published'
          ? 'AI haberi hazırladı ve yayımladı'
          : 'Haber kalite kontrolü için taslağa kaydedildi'
      )
      if (variant === 'drawer') onClose?.()
      else router.push(ROUTES.ADMIN.NEWS)
    } catch (error) {
      const timedOut =
        (error instanceof DOMException && error.name === 'TimeoutError') ||
        (error instanceof Error && /aborted|timeout|zaman aşımı/i.test(error.message))
      toast.error(
        timedOut
          ? 'AI düzenleme zaman aşımına uğradı (DeepSeek yanıtı gelmedi). Lütfen tekrar deneyin.'
          : error instanceof Error
            ? error.message
            : 'AI editör isteği başarısız'
      )
    } finally {
      setAiPreparing(false)
    }
  }

  const handleSave = async () => {
    if (!title.trim()) {
      toast.error('Başlık boş olamaz')
      return
    }
    if (mediaUploading) {
      toast.error('Medya yüklemesi devam ediyor')
      return
    }
    if (localFeatured && !citySlug.trim()) {
      toast.error('Yerelde öne çıkan için önce il seçin')
      return
    }
    setSaving(true)
    try {
      const currentUser = auth.currentUser
      if (!currentUser) {
        toast.error('Oturumunuz sona ermiş, lütfen sayfayı yenileyip tekrar giriş yapın')
        return
      }
      // Kutuya yapıştırılıp «Ekle»ye basılmamış bağlantı sessizce atılmaz; eklenemezse kayıt durur.
      const linked = (await pendingLinkRef.current?.()) ?? {}
      const token = await currentUser.getIdToken(true)
      // bekleyen bağlantı video ise listeye eklenir (üstüne yazmaz); ilk video değişiyorsa kırpma sıfırlanır
      const linkedVideos = linked.videoUrl ? uniqueVideoUrls([...videoUrls, linked.videoUrl]) : videoUrls
      const payload = { ...buildPayload(), ...linked, videoUrls: linkedVideos, videoUrl: linkedVideos[0] ?? '', ...(linked.videoUrl && linkedVideos[0] !== videoUrl ? { videoTrim: null } : {}) }

      if (mode === 'create') {
        const res = await fetch('/api/admin/news', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ ...payload, createRequestId }),
        })
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { error?: string }
          throw new Error(err.error ?? `Kayıt başarısız (${res.status})`)
        }
        toast.success('Haber oluşturuldu')
        if (variant === 'drawer') {
          onClose?.()
        } else {
          router.push(ROUTES.ADMIN.NEWS)
        }
        return
      }

      if (!post?.id) throw new Error('Haber bulunamadı')

      const res = await fetch(`/api/admin/news/${post.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(err.error ?? `Kayıt başarısız (${res.status})`)
      }

      const published = publishedRowPatch(await res.json().catch(() => null))
      toast.success('Haber güncellendi')
      const updated = {
        ...published,
        title,
        summary,
        content,
        bodyBlocks,
        articleLayout,
        articleFormat,
        aiEditorId: aiEditorId || undefined,
        spot,
        categoryId,
        status: status as AdminNewsItem['status'],
        // Görseller de listeye yansır: yoksa pencere yeniden açılınca eski görseller gelir ve kaydedince yenisi silinir.
        coverImageUrl: payload.thumbnail || post.coverImageUrl,
        imageCaption,
        additionalImages: payload.additionalImages,
        mediaItems: buildEditorMediaItems({
          thumbnail: payload.thumbnail,
          thumbnailCaption: imageCaption,
          thumbnailAlt: imageAlt,
          videoUrls: payload.videoUrls,
          videoAlt,
          additionalImages: payload.additionalImages,
        }),
        tags,
        seoTitle,
        seoDescription,
        seoKeywords,
        isBreaking,
        featured,
        localFeatured,
        citySlug: citySlug || undefined,
        city: citySlug ? TURKISH_PROVINCES.find((p) => p.slug === citySlug)?.name ?? citySlug : undefined,
        districtSlug: districtSlug || undefined,
      }

      if (variant === 'drawer') {
        onSaved?.(updated)
        onClose?.()
      } else {
        router.push(ROUTES.ADMIN.NEWS)
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Hata oluştu')
    } finally {
      setSaving(false)
    }
  }

  const handleCancel = () => {
    if (variant === 'drawer') {
      onClose?.()
      return
    }
    const from = searchParams.get('from')
    if (from === 'approvals' && post?.id) {
      const source = searchParams.get('source') || 'newsDrafts'
      const rapid = searchParams.get('mode') === 'rapid'
      router.push(
        `/admin/approvals/${post.id}?source=${encodeURIComponent(source)}${rapid ? '&mode=rapid' : ''}`
      )
      return
    }
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back()
      return
    }
    router.push(ROUTES.ADMIN.NEWS)
  }

  // Geniş ekran (xl, sayfa görünümü): solda metin ve medya, sağda SEO / dağıtım ve yayın ayarları. Alanlar ve kayıt aynı.
  const wide = variant !== 'drawer'
  const formFields = (
  <div className="flex-1 overflow-y-auto p-4 pb-28 md:p-5 md:pb-5">
  <div className={wide ? 'space-y-4 xl:grid xl:grid-cols-[minmax(0,1fr)_400px] xl:items-start xl:gap-6 xl:space-y-0' : 'space-y-4'}>
  <div className="min-w-0 space-y-4">
    {post?.sourceUrl || post?.rssGuid ? (
      <div className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4 text-sm">
        <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--color-muted))]">
          Kaynak haber
        </div>
        <div className="font-medium">{post.originalTitle || post.sourceLabel || post.source}</div>
        <div className="mt-1 text-[rgb(var(--color-muted))]">
          {post.sourceLabel || post.source}
          {post.ingestionSourceId ? ` · ${post.ingestionSourceId}` : ''}
        </div>
        {post.sourceUrl ? (
          <a href={post.sourceUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs underline">
            Orijinal haberi aç
          </a>
        ) : null}
        {post.rssGuid ? (
          <div className="mt-1 font-mono text-[10px] text-[rgb(var(--color-muted))]">{post.rssGuid}</div>
        ) : null}
        <p className="mt-2 text-xs text-[rgb(var(--color-muted))]">
          Ham crawler kaydı değiştirilmez. AI yalnızca mevcut AI butonuna basınca çalışır.
        </p>
      </div>
    ) : null}

    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label className="block text-xs font-semibold text-[rgb(var(--color-muted))]">Başlık</label>
        <span className={`text-[10px] font-mono ${title.length > 70 ? 'text-amber-600' : 'text-[rgb(var(--color-muted))]'}`}>
          {title.length}/70
        </span>
      </div>
      <textarea
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        rows={3}
        className={`${fieldInputCls} resize-none text-[22px] font-bold leading-snug md:text-sm md:font-normal md:leading-normal`}
        placeholder="Haber başlığı..."
      />
    </div>

    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label className="text-xs font-semibold text-[rgb(var(--color-muted))]">Slug (URL)</label>
        <span className="text-[10px] text-amber-600 dark:text-amber-400">⚠ Değiştirmek mevcut URL&apos;yi bozabilir</span>
      </div>
      <div className="flex min-w-0 items-center gap-2">
        <span className="hidden shrink-0 text-[11px] text-[rgb(var(--color-muted))] sm:inline">
          nahaber.com/haber/
        </span>
        <span className="shrink-0 text-[11px] text-[rgb(var(--color-muted))] sm:hidden">/haber/</span>
        <input
          type="text"
          value={slug}
          onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, ''))}
          className="min-w-0 flex-1 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-3 py-2 text-sm font-mono text-[rgb(var(--color-text))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--color-brand))]"
          placeholder="haber-slug..."
        />
      </div>
    </div>

    <div>
      <label className="mb-1.5 block text-xs font-semibold text-[rgb(var(--color-muted))]">Spot</label>
      <textarea
        value={spot}
        onChange={(e) => setSpot(e.target.value)}
        rows={2}
        className={`${fieldInputCls} resize-none`}
        placeholder="2-4 cümlelik haber girişi..."
      />
    </div>

    <div>
      <label className="mb-1.5 block text-xs font-semibold text-[rgb(var(--color-muted))]">Özet</label>
      <textarea
        value={summary}
        onChange={(e) => setSummary(e.target.value)}
        rows={2}
        className={`${fieldInputCls} resize-none`}
        placeholder="Kısa özet..."
      />
    </div>

    <div className="rounded-2xl border border-amber-500/40 bg-gradient-to-br from-amber-500/10 via-[rgb(var(--color-card))] to-rose-500/10 p-4 shadow-sm">
      <div className="mb-2 flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-amber-500" aria-hidden />
        <label className="text-xs font-black uppercase tracking-wide text-amber-700 dark:text-amber-300">
          AI Newsroom — Editör
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[rgb(var(--color-muted))]">
            Editör
          </label>
          <select
            value={aiEditorId || AI_EDITOR_AUTO}
            onChange={(event) => {
              setAiEditorId(event.target.value)
              setRoutedEditorLabel(null)
            }}
            className={fieldInputCls}
          >
            <option value={AI_EDITOR_AUTO}>✨ Otomatik — NaHaber Akıllı Yönlendirme</option>
            <option value="">Manuel (CMS kullanıcısı)</option>
            {recommendedEditors.length > 0 && (
              <optgroup label="ÖNERİLEN (kategori / şehir)">
                {recommendedEditors.map((editor) => (
                  <option key={`rec-${editor.id}`} value={editor.id}>
                    {editor.name} — {editor.title}
                  </option>
                ))}
              </optgroup>
            )}
            {editorsByGroup.map(([group, list]) => (
              <optgroup key={group} label={group}>
                {list.map((editor) => (
                  <option key={editor.id} value={editor.id}>
                    {editor.name} — {editor.title}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          {isAutoEditor && routedEditorLabel && (
            <p className="mt-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
              Yönlendirildi: {routedEditorLabel}
            </p>
          )}
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[rgb(var(--color-muted))]">
            İçerik türü
          </label>
          <select
            value={articleFormat}
            onChange={(event) => {
              const v = event.target.value
              setArticleFormat(v === 'column' || v === 'analysis' ? v : 'standard')
            }}
            className={fieldInputCls}
          >
            <option value="standard">Haber</option>
            <option value="column">Köşe yazısı (AI Köşe Yazarı)</option>
            <option value="analysis">Analiz</option>
          </select>
        </div>
      </div>
      <button
        type="button"
        onClick={() => void runProfessionalAi(false, { requireEditor: true })}
        disabled={aiPreparing || mediaUploading || (!isAutoEditor && !aiEditorId)}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-rose-600 px-4 py-3 text-sm font-black text-white shadow-md transition hover:from-amber-400 hover:to-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {aiPreparing ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Sparkles className="h-4 w-4" />
        )}
        {aiPrepareButtonLabel}
      </button>
      <p className="mt-2 text-[11px] leading-relaxed text-[rgb(var(--color-muted))]">
        Varsayılan: otomatik masa yönlendirme (Spor→Deniz, Yerel→Burak, Ekonomi→Kerem…). AI
        editörler şeffaf biçimde AI olarak etiketlenir; insan onayı nihai karardır.{' '}
        <a href="/admin/ai-editors" className="font-semibold underline hover:text-[rgb(var(--color-text))]">
          AI Newsroom yönet
        </a>
      </p>
    </div>

    <div>
      <label className="mb-1.5 block text-xs font-semibold text-[rgb(var(--color-muted))]">İçerik</label>
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        rows={10}
        className={`${fieldInputCls} resize-y font-mono`}
        placeholder="Haber metni..."
      />
      <NewsDepthHint title={title} summary={summary} content={content} />
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void runProfessionalAi(false)}
          disabled={aiPreparing || mediaUploading}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[rgb(var(--color-brand))] px-3 py-1.5 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50"
        >
          {aiPreparing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
          {selectedAiEditor
            ? `${selectedAiEditor.name} ile hazırla`
            : isAutoEditor
              ? 'Uzman AI ile hazırla'
              : 'AI ile profesyonel hazırla'}
        </button>
        <button
          type="button"
          onClick={() => void runProfessionalAi(true)}
          disabled={aiPreparing || mediaUploading}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {aiPreparing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
          AI hazırla ve yayınla
        </button>
      </div>
      <p className="mt-1 text-[10px] text-[rgb(var(--color-muted))]">
        {selectedAiEditor
          ? `${selectedAiEditor.name} karakter/tarz promptları + manşet/SEO/H2 gövde. Talimatlar AI Editörler panelinden yönetilir.`
          : 'Genel AI hazırlık. Editör seçerseniz o yazarın talimat ve tarzıyla yazar.'}
      </p>
    </div>

    <div>
      <label className="mb-1.5 block text-xs font-semibold text-[rgb(var(--color-muted))]">Görsel / Video</label>
      <EditMediaSection
        postId={mediaPostId}
        userId={userId}
        thumbnail={thumbnail}
        thumbnailCaption={imageCaption}
        videoUrls={videoUrls}
        mixPhotos={reelMixPhotos === true}
        onMixPhotosChange={(v) => setReelMixPhotos(v)}
        additionalImages={additionalImages}
        articleTitle={title}
        articleContent={content}
        articleSummary={summary}
        onThumbnailChange={setThumbnail}
        onThumbnailCaptionChange={setImageCaption}
        onVideoUrlsChange={(urls) => {
          // ana (1.) video değişince eski kırpma geçersiz; diğer videoların sırası kırpmayı etkilemez
          if ((urls[0] ?? '') !== videoUrl) setVideoTrim(null)
          setVideoUrls(urls)
        }}
        videoTrim={videoTrim ?? null}
        onVideoTrimChange={setVideoTrim}
        onAdditionalImagesChange={setAdditionalImages}
        onUploadingChange={setMediaUploading}
        pendingLinkRef={pendingLinkRef}
      />
    </div>

    {relatedNews ? (
      <RelatedNewsPicker
        selfId={post?.id ?? ''}
        value={relatedNews}
        onChange={setRelatedNews}
        context={{
          title,
          body: spot.trim() || summary.trim() || content.trim() || articleBlocksToPlainText(bodyBlocks).trim(),
          categoryId,
          citySlug,
          publishedAt: storyPublishedMs(post),
        }}
        onRewrite={() => void runProfessionalAi(false)}
        rewriting={aiPreparing}
      />
    ) : null}

    <ArticleBlockEditor
      value={bodyBlocks}
      onChange={setBodyBlocks}
      sourceContent={content}
      articleTitle={title}
      articleSummary={summary}
      availableImages={[
        ...(thumbnail ? [{ url: thumbnail, caption: imageCaption }] : []),
        ...additionalImages,
      ]}
    />

    {showAiPreview && bodyBlocks.length > 0 && (
      <section className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-sm font-bold text-[rgb(var(--color-text))]">
              <Eye className="h-4 w-4 text-[rgb(var(--color-text))]" />
              AI yayın önizlemesi
            </p>
            {aiQualityScore !== null && (
              <p className="mt-1 text-xs text-[rgb(var(--color-muted))]">
                Kalite puanı: %{aiQualityScore} ·{' '}
                {aiGateDecision === 'publish' ? 'yayıma hazır' : 'editör incelemesi gerekli'}
                {' · '}Canlı kaynak: {aiResearchSources.length}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowAiPreview(false)}
            className="rounded-lg p-1.5 text-[rgb(var(--color-muted))] hover:bg-black/5"
            aria-label="Önizlemeyi kapat"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <article className="mx-auto max-h-[720px] max-w-3xl overflow-y-auto rounded-xl bg-[rgb(var(--color-surface))] p-5">
          <h2 className="mb-3 text-2xl font-black leading-tight text-[rgb(var(--color-text))]">
            {title}
          </h2>
          {thumbnail && (
            <figure className="mb-4 overflow-hidden rounded-xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={thumbnail}
                alt={imageAlt || imageCaption || title || 'Kapak görseli'}
                className="aspect-[16/9] w-full object-cover"
              />
              {imageCaption && (
                <figcaption className="mt-2 text-xs text-[rgb(var(--color-muted))]">
                  {imageCaption}
                </figcaption>
              )}
            </figure>
          )}
          {spot && (
            <p className="mb-5 border-l-4 border-[rgb(var(--color-border))] bg-black/[0.03] px-4 py-3 text-base font-medium leading-relaxed text-[rgb(var(--color-text))]">
              {spot}
            </p>
          )}
          <ArticleBlocksRenderer
            blocks={aiPreviewBlocks}
            title={title}
            longform={articleLayout === 'longform'}
          />
          {(socialHeadline || socialStorySummary || socialCaption || pushTitle) && (
            <div className="mt-6 space-y-2 border-t border-[rgb(var(--color-border))] pt-4 text-xs">
              <p className="font-bold text-[rgb(var(--color-text))]">Sosyal / bildirim</p>
              {socialHeadline && <p><span className="text-[rgb(var(--color-muted))]">Manşet:</span> {socialHeadline}</p>}
              {socialStorySummary && <p><span className="text-[rgb(var(--color-muted))]">Özet:</span> {socialStorySummary}</p>}
              {socialCaption && <p><span className="text-[rgb(var(--color-muted))]">Açıklama:</span> {socialCaption}</p>}
              {pushTitle && <p><span className="text-[rgb(var(--color-muted))]">Push:</span> {pushTitle} — {pushText}</p>}
              <p><span className="text-[rgb(var(--color-muted))]">Okuma:</span> {readingTimeMinutes} dakika</p>
            </div>
          )}
        </article>
      </section>
    )}
  </div>
  <div className="min-w-0 space-y-4">
    <div
      ref={distributionRef}
      id="haber-dagitim-formu"
      className="rounded-xl border-2 border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4 space-y-3"
    >
      <p className="flex items-center gap-1.5 text-xs font-bold text-[rgb(var(--color-text))]">
        <Share2 className="h-3.5 w-3.5 text-[rgb(var(--color-text))]" />
        SEO, sosyal medya, bildirim ve medya
      </p>
      <p className="text-[10px] text-[rgb(var(--color-muted))]">
        AI “Haberi hazırla” bu alanları görsel ve videoya göre doldurur. Manşet görsel/story üzerinedir; paylaşım özeti manşetin altıdır.
      </p>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label className="text-xs font-semibold text-[rgb(var(--color-muted))]">SEO Başlık</label>
          <span className={`text-[10px] font-mono ${seoTitle.length > 65 ? 'text-red-500' : 'text-[rgb(var(--color-muted))]'}`}>
            {seoTitle.length}/65
          </span>
        </div>
        <input
          type="text"
          value={seoTitle}
          onChange={(e) => setSeoTitle(e.target.value)}
          maxLength={80}
          placeholder="Arama motorları için optimize başlık (55-65 karakter)..."
          className={fieldCardInputCls}
        />
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label className="text-xs font-semibold text-[rgb(var(--color-muted))]">SEO Açıklaması</label>
          <span className={`text-[10px] font-mono ${seoDescription.length > 165 ? 'text-red-500' : 'text-[rgb(var(--color-muted))]'}`}>
            {seoDescription.length}/165
          </span>
        </div>
        <textarea
          value={seoDescription}
          onChange={(e) => setSeoDescription(e.target.value)}
          rows={3}
          maxLength={200}
          placeholder="Google SERP snippet açıklaması (145-165 karakter)..."
          className={`${fieldCardInputCls} resize-none`}
        />
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label className="text-xs font-semibold text-[rgb(var(--color-muted))]">SEO Anahtar Kelimeler</label>
          <button
            type="button"
            onClick={() => void generateAiKeywords()}
            disabled={aiKwLoading}
            className="flex items-center gap-1 rounded-lg bg-[rgb(var(--color-brand))] px-2.5 py-1 text-[11px] font-semibold text-white hover:brightness-110 disabled:opacity-50"
          >
            {aiKwLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
            {aiKwLoading ? 'Üretiliyor...' : '✨ AI Üret'}
          </button>
        </div>
        {seoKeywords.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {seoKeywords.map((kw) => (
              <span
                key={kw}
                className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400"
              >
                {kw}
                <button
                  type="button"
                  onClick={() => setSeoKeywords((prev) => prev.filter((k) => k !== kw))}
                  className="ml-0.5 text-emerald-600 hover:text-red-500"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          <input
            type="text"
            value={seoKeywordInput}
            onChange={(e) => setSeoKeywordInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ',') {
                e.preventDefault()
                const kws = seoKeywordInput.split(',').map((k) => k.trim().toLowerCase()).filter(Boolean)
                if (kws.length) {
                  setSeoKeywords((prev) => [...new Set([...prev, ...kws])])
                  setSeoKeywordInput('')
                }
              }
            }}
            placeholder="kelime1, kelime2... (virgülle ayır)"
            className="flex-1 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-2 text-sm text-[rgb(var(--color-text))] placeholder:text-[rgb(var(--color-muted))] focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <button
            type="button"
            onClick={() => {
              const kws = seoKeywordInput.split(',').map((k) => k.trim().toLowerCase()).filter(Boolean)
              if (kws.length) {
                setSeoKeywords((prev) => [...new Set([...prev, ...kws])])
                setSeoKeywordInput('')
              }
            }}
            className="rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Ekle
          </button>
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label className="text-xs font-semibold text-[rgb(var(--color-muted))]">Sosyal Medya Başlığı</label>
          <span className={`text-[10px] font-mono ${socialHeadline.length > SOCIAL_HEADLINE_MAX ? 'text-red-500' : 'text-[rgb(var(--color-muted))]'}`}>
            {socialHeadline.length}/{SOCIAL_HEADLINE_MAX}
          </span>
        </div>
        <input
          type="text"
          value={socialHeadline}
          onChange={(e) => setSocialHeadline(e.target.value)}
          maxLength={SOCIAL_HEADLINE_MAX + 20}
          placeholder="Görsel/story manşeti — merak kancası, hikâyeyi dökme"
          className={fieldCardInputCls}
        />
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label className="text-xs font-semibold text-[rgb(var(--color-muted))]">Paylaşım Özeti</label>
          <span className={`text-[10px] font-mono ${socialStorySummary.length > SOCIAL_SUMMARY_MAX ? 'text-red-500' : 'text-[rgb(var(--color-muted))]'}`}>
            {socialStorySummary.length}/{SOCIAL_SUMMARY_MAX}
          </span>
        </div>
        <textarea
          value={socialStorySummary}
          onChange={(e) => setSocialStorySummary(e.target.value)}
          rows={2}
          maxLength={SOCIAL_SUMMARY_MAX + 40}
          placeholder="Manşetin altında 1-2 tam cümle: ne oldu + etki"
          className={`${fieldCardInputCls} resize-none`}
        />
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label className="text-xs font-semibold text-[rgb(var(--color-muted))]">Sosyal Medya Açıklaması</label>
          <span className={`text-[10px] font-mono ${socialCaption.length > SOCIAL_CAPTION_MAX ? 'text-red-500' : 'text-[rgb(var(--color-muted))]'}`}>
            {socialCaption.length}/{SOCIAL_CAPTION_MAX}
          </span>
        </div>
        <textarea
          value={socialCaption}
          onChange={(e) => setSocialCaption(e.target.value)}
          rows={4}
          maxLength={SOCIAL_CAPTION_MAX + 80}
          placeholder="Feed açıklaması — başlığı tekrarlama; arka plan, detay, etki"
          className={`${fieldCardInputCls} resize-none`}
        />
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label className="flex items-center gap-1 text-xs font-semibold text-[rgb(var(--color-muted))]">
            <Bell className="h-3 w-3" />
            Push Bildirim Başlığı
          </label>
          <span className={`text-[10px] font-mono ${pushTitle.length > PUSH_TITLE_MAX ? 'text-red-500' : 'text-[rgb(var(--color-muted))]'}`}>
            {pushTitle.length}/{PUSH_TITLE_MAX}
          </span>
        </div>
        <input
          type="text"
          value={pushTitle}
          onChange={(e) => setPushTitle(e.target.value)}
          maxLength={PUSH_TITLE_MAX + 10}
          placeholder="Kısa bildirim kancası"
          className={fieldCardInputCls}
        />
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label className="text-xs font-semibold text-[rgb(var(--color-muted))]">Push Bildirim Metni</label>
          <span className={`text-[10px] font-mono ${pushText.length > PUSH_TEXT_MAX ? 'text-red-500' : 'text-[rgb(var(--color-muted))]'}`}>
            {pushText.length}/{PUSH_TEXT_MAX}
          </span>
        </div>
        <textarea
          value={pushText}
          onChange={(e) => setPushText(e.target.value)}
          rows={2}
          maxLength={PUSH_TEXT_MAX + 20}
          placeholder="Tek net cümle"
          className={`${fieldCardInputCls} resize-none`}
        />
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label className="flex items-center gap-1 text-xs font-semibold text-[rgb(var(--color-muted))]">
            <Clock className="h-3 w-3" />
            Okuma Süresi
          </label>
        </div>
        <input
          type="number"
          min={1}
          max={30}
          value={readingTimeMinutes}
          onChange={(e) => setReadingTimeMinutes(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
          className={`${fieldCardInputCls} w-28`}
        />
        <p className="mt-1 text-[10px] text-[rgb(var(--color-muted))]">dakika</p>
      </div>

      <div className="space-y-2 rounded-lg border border-[rgb(var(--color-border))] p-3">
        <p className="text-[11px] font-semibold text-[rgb(var(--color-text))]">Görsel Alt Metni (ALT)</p>
        <input
          type="text"
          value={imageAlt}
          onChange={(e) => setImageAlt(e.target.value.slice(0, MEDIA_ALT_MAX))}
          maxLength={MEDIA_ALT_MAX}
          placeholder="Kapak görseli alt metni"
          className={fieldCardInputCls}
        />
        <p className="text-[11px] font-semibold text-[rgb(var(--color-text))]">Görsel Dosya Adı</p>
        <input
          type="text"
          value={imageFilename}
          onChange={(e) => setImageFilename(e.target.value.slice(0, MEDIA_FILENAME_MAX))}
          maxLength={MEDIA_FILENAME_MAX}
          placeholder="ornek-haber.jpg"
          className={fieldCardInputCls}
        />
      </div>

      {additionalImages.filter((img) => img.url && img.url !== thumbnail).map((img, index) => (
        <div key={img.url} className="space-y-2 rounded-lg border border-[rgb(var(--color-border))] p-3">
          <p className="text-[11px] font-semibold text-[rgb(var(--color-text))]">Ek görsel {index + 1} — ALT / dosya adı</p>
          <input
            type="text"
            value={img.alt ?? ''}
            onChange={(e) => {
              const alt = e.target.value.slice(0, MEDIA_ALT_MAX)
              setAdditionalImages((prev) =>
                prev.map((item) => (item.url === img.url ? { ...item, alt } : item))
              )
            }}
            maxLength={MEDIA_ALT_MAX}
            placeholder="Görsel alt metni (ALT)"
            className={fieldCardInputCls}
          />
          <input
            type="text"
            value={img.filename ?? ''}
            onChange={(e) => {
              const filename = e.target.value.slice(0, MEDIA_FILENAME_MAX)
              setAdditionalImages((prev) =>
                prev.map((item) => (item.url === img.url ? { ...item, filename } : item))
              )
            }}
            maxLength={MEDIA_FILENAME_MAX}
            placeholder="Görsel dosya adı"
            className={fieldCardInputCls}
          />
        </div>
      ))}

      <div className="space-y-2 rounded-lg border border-[rgb(var(--color-border))] p-3">
        <p className="text-[11px] font-semibold text-[rgb(var(--color-text))]">Video Alt Metni</p>
        <input
          type="text"
          value={videoAlt}
          onChange={(e) => setVideoAlt(e.target.value.slice(0, MEDIA_ALT_MAX))}
          maxLength={MEDIA_ALT_MAX}
          placeholder="Video alt metni"
          className={fieldCardInputCls}
        />
        <p className="text-[11px] font-semibold text-[rgb(var(--color-text))]">Video Dosya Adı</p>
        <input
          type="text"
          value={videoFilename}
          onChange={(e) => setVideoFilename(e.target.value.slice(0, MEDIA_FILENAME_MAX))}
          maxLength={MEDIA_FILENAME_MAX}
          placeholder="ornek-haber.mp4"
          className={fieldCardInputCls}
        />
      </div>
    </div>

    <div>
      <label className="mb-1.5 block text-xs font-semibold text-[rgb(var(--color-muted))]">
        Makale görünümü
      </label>
      <select
        value={articleLayout}
        onChange={(event) => setArticleLayout(event.target.value === 'longform' ? 'longform' : 'standard')}
        className={fieldInputCls}
      >
        <option value="standard">Standart haber</option>
        <option value="longform">Gezi / longform (geniş ve ferah)</option>
      </select>
    </div>

    <div className="flex flex-wrap items-end gap-3">
      <div className="min-w-[140px] flex-1">
        <label className="mb-1.5 block text-xs font-semibold text-[rgb(var(--color-muted))]">Kategori</label>
        <AdminSearchSelect
          ariaLabel="Kategori"
          value={mainCategoryValue}
          groups={categorySearchGroups}
          placeholder="Kategori ara"
          emptyLabel="— seçin —"
          className={fieldInputCls}
          onChange={(next) => {
            if (next === YEREL_HABER_CATEGORY_ID) {
              if (!isYerelCategoryTree(categoryId)) {
                setCategoryId(YEREL_HABER_CATEGORY_ID)
              }
            } else if (next === KIBRIS_HABERLERI_CATEGORY_ID) {
              if (!isKibrisCategoryTree(categoryId)) {
                setCategoryId(KIBRIS_HABERLERI_CATEGORY_ID)
              }
            } else {
              setCategoryId(next)
            }
            if (next === 'dunya') {
              setCitySlug('')
              setDistrictSlug('')
            } else {
              setCountrySlug('')
              setCountryCategoryId('')
            }
          }}
        />
      </div>
      {isYerelCategoryTree(categoryId) && (
        <div className="min-w-[140px] flex-1">
          <label className="mb-1.5 block text-xs font-semibold text-[rgb(var(--color-muted))]">
            Yerel alt kategori
          </label>
          <AdminSearchSelect
            ariaLabel="Yerel alt kategori"
            value={yerelCategoryParts.subcategoryId ?? ''}
            groups={yerelSearchGroups}
            placeholder="Yerel kategori ara"
            emptyLabel="— Genel yerel —"
            className={fieldInputCls}
            onChange={(next) => setCategoryId(composeYerelCategoryId(next || null))}
          />
        </div>
      )}
      {isKibrisCategoryTree(categoryId) && (
        <div className="min-w-[140px] flex-1">
          <label className="mb-1.5 block text-xs font-semibold text-[rgb(var(--color-muted))]">
            Kıbrıs alt kategori
          </label>
          <AdminSearchSelect
            ariaLabel="Kıbrıs alt kategori"
            value={kibrisCategoryParts.subcategoryId ?? ''}
            groups={kibrisSearchGroups}
            placeholder="Kıbrıs kategori ara"
            emptyLabel="— Genel Kıbrıs —"
            className={fieldInputCls}
            onChange={(next) => setCategoryId(composeKibrisCategoryId(next || null))}
          />
        </div>
      )}
      <div className="min-w-[140px] flex-1">
        <label className="mb-1.5 block text-xs font-semibold text-[rgb(var(--color-muted))]">Durum</label>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className={fieldInputCls}
        >
          <option value="draft">Taslak</option>
          <option value="pending">Onay Bekliyor</option>
          <option value="published">Yayında</option>
          <option value="archived">Arşiv</option>
        </select>
      </div>
    </div>

    <div className="space-y-2">
      {isWorldCategory ? (
        /* Dünya kategorisi: sadece ülke seçici */
        <>
          <label className="mb-1.5 block text-xs font-semibold text-[rgb(var(--color-muted))]">
            Ülke
            <span className="ml-1 font-normal">(dünya haberleri için)</span>
          </label>
          <AdminSearchSelect
            ariaLabel="Ülke"
            value={countrySlug}
            groups={countrySearchGroups}
            placeholder="Ülke ara"
            emptyLabel="— Ülke seçin —"
            className={fieldInputCls}
            onChange={setCountrySlug}
          />
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[rgb(var(--color-muted))]">
              {findCountryBySlug(countrySlug)?.name
                ? `${findCountryBySlug(countrySlug)?.name} kategorileri`
                : 'Dünya alt kategori'}
              <span className="ml-1 font-normal">(ülkenin konusu)</span>
            </label>
            <AdminSearchSelect
              ariaLabel="Dünya alt kategori"
              value={countryCategoryId}
              groups={worldTopicSearchGroups}
              placeholder="Dünya gündem, yaşam, asayiş…"
              emptyLabel="— Dünya alt kategori —"
              className={fieldInputCls}
              onChange={setCountryCategoryId}
            />
          </div>
        </>
      ) : (
        /* Diğer kategoriler: şehir (Türkiye içi) + ülke (yurt dışı) — birbirini dışlar */
        <>
          <label className="mb-1.5 block text-xs font-semibold text-[rgb(var(--color-muted))]">
            Şehir
            <span className="ml-1 text-[rgb(var(--color-muted))] font-normal">(isteğe bağlı · yerel akışta da görünür)</span>
          </label>
          <select
            value={citySlug}
            onChange={(e) => {
              setCitySlug(e.target.value)
              setDistrictSlug('')
              if (e.target.value) setCountrySlug('')
            }}
            className={`${fieldInputCls} focus:ring-emerald-500`}
          >
            <option value="">— Şehir seçin (isteğe bağlı) —</option>
            {TURKISH_PROVINCES.map((p) => (
              <option key={p.slug} value={p.slug}>{p.name}</option>
            ))}
          </select>
          {citySlug && availableDistricts.length > 0 && (
            <select
              value={districtSlug}
              onChange={(e) => setDistrictSlug(e.target.value)}
              className={`${fieldInputCls} focus:ring-emerald-500`}
            >
              <option value="">— İlçe seçin (isteğe bağlı) —</option>
              {availableDistricts.map((d) => (
                <option key={d.slug} value={d.slug}>{d.name}</option>
              ))}
            </select>
          )}
          <div className="border-t border-[rgb(var(--color-border))] pt-2">
            <label className="mb-1.5 block text-xs font-semibold text-[rgb(var(--color-muted))]">
              Ülke
              <span className="ml-1 font-normal text-[rgb(var(--color-muted))]">(isteğe bağlı · yurt dışı haber ise şehri boş bırakıp seçin)</span>
            </label>
            <AdminSearchSelect
              ariaLabel="Ülke"
              value={countrySlug}
              groups={countrySearchGroups}
              placeholder="Ülke ara"
              emptyLabel="— Ülke seçin (isteğe bağlı) —"
              className={fieldInputCls}
              onChange={(next) => {
                setCountrySlug(next)
                if (next) {
                  setCitySlug('')
                  setDistrictSlug('')
                }
              }}
            />
          </div>
        </>
      )}
    </div>

    <div className="flex items-center justify-between rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-4 py-3">
      <div className="flex items-center gap-2">
        <Zap className={`h-4 w-4 ${isBreaking ? 'text-red-500' : 'text-[rgb(var(--color-muted))]'}`} />
        <div>
          <p className="text-sm font-semibold text-[rgb(var(--color-text))]">Son Dakika</p>
          <p className="text-[11px] text-[rgb(var(--color-muted))]">
            Ulusal haberlerde ana sayfa ve /kategori/son-dakika. Yerel veya Kıbrıs haberlerinde yalnızca o sayfada görünür.
          </p>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={isBreaking}
        aria-label="Son Dakika"
        onClick={() => setIsBreaking((v) => !v)}
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
          isBreaking ? 'bg-red-500' : 'bg-[rgb(var(--color-border))]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
            isBreaking ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>

    <div className="flex items-center justify-between rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-4 py-3">
      <div className="flex items-center gap-2">
        <Star className={`h-4 w-4 ${featured ? 'text-amber-500' : 'text-[rgb(var(--color-muted))]'}`} />
        <div>
          <p className="text-sm font-semibold text-[rgb(var(--color-text))]">Genelde öne çıkan</p>
          <p className="text-[11px] text-[rgb(var(--color-muted))]">
            nahaber.com ana sayfa öne çıkan slider&apos;ında görünür. Yerel kategori ağacı buraya girmez. Açınca haber otomatik Yayında olur.
          </p>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={featured}
        aria-label="Genelde öne çıkan"
        onClick={() => {
          setFeatured((v) => {
            const next = !v
            if (next && status !== 'published') {
              setStatus('published')
              toast.success('Öne çıkan için durum Yayında olarak ayarlandı')
            }
            return next
          })
        }}
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
          featured ? 'bg-amber-500' : 'bg-[rgb(var(--color-border))]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
            featured ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>

    <div className="flex items-center justify-between rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-4 py-3">
      <div className="flex items-center gap-2">
        <MapPin className={`h-4 w-4 ${localFeatured ? 'text-[rgb(var(--color-text))]' : 'text-[rgb(var(--color-muted))]'}`} />
        <div>
          <p className="text-sm font-semibold text-[rgb(var(--color-text))]">Yerelde öne çıkan</p>
          <p className="text-[11px] text-[rgb(var(--color-muted))]">
            Yalnızca seçili ilin yerel sayfasındaki öne çıkan carousel&apos;de görünür. İl zorunlu. Açınca haber otomatik Yayında olur.
          </p>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={localFeatured}
        aria-label="Yerelde öne çıkan"
        onClick={() => {
          setLocalFeatured((v) => {
            const next = !v
            if (next && !citySlug.trim()) {
              toast.error('Yerelde öne çıkan için önce il seçin')
              return v
            }
            if (next && status !== 'published') {
              setStatus('published')
              toast.success('Öne çıkan için durum Yayında olarak ayarlandı')
            }
            return next
          })
        }}
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
          localFeatured ? 'bg-sky-500' : 'bg-[rgb(var(--color-border))]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
            localFeatured ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>

    <div className="space-y-3 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-[rgb(var(--color-text))]">Canlı Blog</p>
          <p className="text-[11px] text-[rgb(var(--color-muted))]">
            Açıkken /canli/{'{slug}'} sayfasında güncelleme akışı gösterilir
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={isLiveBlog}
          aria-label="Canlı Blog"
          onClick={() => setIsLiveBlog((v) => !v)}
          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
            isLiveBlog ? 'bg-emerald-500' : 'bg-[rgb(var(--color-border))]'
          }`}
          aria-pressed={isLiveBlog}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
              isLiveBlog ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>
      {isLiveBlog ? (
        <div className="space-y-2">
          <div className="flex gap-2">
            <input
              value={liveUpdateDraft}
              onChange={(e) => setLiveUpdateDraft(e.target.value)}
              placeholder="Yeni canlı güncelleme ekle..."
              className={`${fieldInputCls} flex-1`}
            />
            <button
              type="button"
              onClick={() => {
                const content = liveUpdateDraft.trim()
                if (!content) return
                setLiveUpdates((prev) => [
                  {
                    id: `u-${Date.now()}`,
                    content,
                    timestamp: new Date().toISOString(),
                    author: 'Editör',
                  },
                  ...prev,
                ])
                setLiveUpdateDraft('')
              }}
              className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
            >
              Ekle
            </button>
          </div>
          {liveUpdates.length > 0 ? (
            <ul className="max-h-48 space-y-2 overflow-y-auto text-xs text-[rgb(var(--color-text))]">
              {liveUpdates.map((u) => (
                <li
                  key={u.id}
                  className="flex items-start justify-between gap-2 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-2"
                >
                  <span className="min-w-0 flex-1">{u.content}</span>
                  <button
                    type="button"
                    onClick={() => setLiveUpdates((prev) => prev.filter((x) => x.id !== u.id))}
                    className="shrink-0 text-[rgb(var(--color-muted))] hover:text-red-500"
                    aria-label="Güncellemeyi sil"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[11px] text-[rgb(var(--color-muted))]">Henüz güncelleme yok.</p>
          )}
        </div>
      ) : null}
    </div>

    <div>
      <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[rgb(var(--color-muted))]">
        <Hash className="h-3.5 w-3.5" />
        Etiketler
      </label>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {tags.map((tag, i) => (
          <span
            key={`${tag}-${i}`}
            className="flex items-center gap-1 rounded-full bg-[rgb(var(--color-surface))] px-2.5 py-1 text-xs font-semibold text-[rgb(var(--color-text))]"
          >
            #{tag}
            <button
              type="button"
              onClick={() => setTags(tags.filter((_, j) => j !== i))}
              className="ml-0.5 rounded-full transition-colors hover:text-red-500"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        {tags.length === 0 && (
          <span className="text-xs text-[rgb(var(--color-muted))]">Henüz etiket yok</span>
        )}
      </div>
      <div className="flex gap-2">
        <input
          type="text"
          value={tagInput}
          onChange={(e) => setTagInput(e.target.value)}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ',') && tagInput.trim()) {
              e.preventDefault()
              addTagsFromInput()
            }
          }}
          placeholder="Etiket yaz veya virgülle ayırarak toplu ekle (NATO, CHP, ...)"
          className="flex-1 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-3 py-2 text-sm text-[rgb(var(--color-text))] placeholder:text-[rgb(var(--color-muted))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--color-brand))]"
        />
        <button
          type="button"
          onClick={addTagsFromInput}
          disabled={!tagInput.trim()}
          className="rounded-xl bg-[rgb(var(--color-brand))] px-3 py-2 text-sm font-semibold text-white transition-colors hover:brightness-110 disabled:opacity-50"
        >
          Ekle
        </button>
      </div>
    </div>
  </div>
  </div>
  </div>
  )

  const footer = (
    <div
      className="sticky bottom-0 z-10 flex items-center justify-end gap-2 border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-4 py-3 md:px-5"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
    >
      <button
        type="button"
        onClick={handleCancel}
        className="min-h-11 rounded-xl border border-[rgb(var(--color-border))] px-4 py-2.5 text-sm font-semibold text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))]"
      >
        İptal
      </button>
      <button
        type="button"
        onClick={handleSave}
        disabled={saving}
        className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[rgb(var(--color-brand))] px-5 py-2.5 text-sm font-bold text-white hover:opacity-90 disabled:opacity-50 md:flex-none md:bg-blue-600 md:hover:bg-[rgb(var(--color-surface))]"
      >
        {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : mode === 'create' ? <Plus className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
        {saving ? 'Kaydediliyor...' : saveLabel}
      </button>
    </div>
  )

  if (variant === 'drawer') {
    return (
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center" onClick={onClose}>
        <div
          className="relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-[rgb(var(--color-card))] shadow-2xl sm:rounded-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-[rgb(var(--color-border))] px-5 py-4">
            <div className="flex items-center gap-2">
              {mode === 'create' ? <Plus className="h-4 w-4 text-[rgb(var(--color-text))]" /> : <Pencil className="h-4 w-4 text-[rgb(var(--color-text))]" />}
              <span className="text-sm font-bold text-[rgb(var(--color-text))]">{headerTitle}</span>
            </div>
            <button type="button" onClick={onClose} className="rounded-lg p-1.5 hover:bg-[rgb(var(--color-surface))]">
              <X className="h-4 w-4 text-[rgb(var(--color-muted))]" />
            </button>
          </div>
          {formFields}
          {footer}
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col overflow-clip rounded-none border-0 xl:max-w-[1280px] bg-[rgb(var(--color-card))] shadow-none md:rounded-2xl md:border md:border-[rgb(var(--color-border))] md:shadow-sm">
      <div
        className="sticky top-0 z-10 flex items-center justify-between border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]/95 px-3 py-3 backdrop-blur md:px-5 md:py-4"
        style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={handleCancel}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[rgb(var(--color-muted))] md:hidden"
            aria-label="Geri"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          {mode === 'create' ? <Plus className="hidden h-4 w-4 text-[rgb(var(--color-text))] md:block" /> : <Pencil className="hidden h-4 w-4 text-[rgb(var(--color-text))] md:block" />}
          <h1 className="truncate text-sm font-bold text-[rgb(var(--color-text))]">{headerTitle}</h1>
        </div>
      </div>
      {formFields}
      {footer}
    </div>
  )
}
