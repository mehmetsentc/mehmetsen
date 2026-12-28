'use client'

import Link from 'next/link'
import { bulkRemoveSummary } from '@/lib/cms/bulkRemoveSummary'
import { askConfirm } from '@/components/admin/ui/confirm'
import { TikTokPostDialog } from '@/components/admin/social/TikTokPostDialog'
import { useCallback, useEffect, useMemo, useState, useRef, Suspense } from 'react'
import { createPortal } from 'react-dom'
import { useRouter, useSearchParams } from 'next/navigation'
import { RawArticlesPanel } from '@/components/admin/crawler/RawArticlesPanel'
import toast from 'react-hot-toast'
import { logEditorialAction } from '@/lib/editorialAuditClient'
import {
  Search, RefreshCw, CheckCircle2, XCircle, Trash2, AlertTriangle,
  ExternalLink, Wand2, Loader2,
  Newspaper, BarChart3, Clock, Tag, Globe, Pencil, X,
  ChevronLeft, ChevronRight, Eye, Share2, Smartphone, Star, Zap, MapPin,
  Facebook, Instagram, ChevronDown, ArrowDownWideNarrow, Clapperboard,
  LayoutTemplate, MoreHorizontal,
} from 'lucide-react'
import { CMSHeader } from '@/components/admin/CMSHeader'
import { AnchoredMenu } from '@/components/admin/ui/AnchoredMenu'
import { ADMIN_FIELD, AdminSubTabs, AdminTabs } from '@/components/admin/ui/AdminTabs'
import { SearchMenu, type SearchOption } from '@/components/admin/ui/SearchMenu'
import { publishedRowPatch } from '@/lib/news/publishedRowPatch'
import { AdminNewsEditor } from '@/components/admin/AdminNewsEditor'
import { MobileContent } from '@/components/admin/mobile/MobileContent'
import { packListMemory, restoreListMemory, recallPage, type PageMemory } from '@/lib/admin/listMemory'
import { adminNewsService, type AdminNewsFilter, type AdminNewsItem, type AdminNewsSort } from '@/services/adminNewsService'
import { auth } from '@/lib/firebase/auth'
import { shareLines, type ShareStatus } from '@/lib/social/shareStatus'
import { sharedFormatsLabel } from '@/components/admin/news/shareFormatsLabel'
import { cn } from '@/lib/utils'
import { formatCount } from '@/lib/postUtils'
import { formatDistanceToNow } from 'date-fns'
import { tr } from 'date-fns/locale'
import type { QueryDocumentSnapshot } from 'firebase/firestore'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { useIsMobileAdminViewport } from '@/hooks/useIsMobileAdminViewport'
import { ROUTES } from '@/constants/routes'
import { getCityCategoryName, normalizeCitySlug, TURKISH_PROVINCES } from '@/constants/cities'
import { PROVINCE_DISTRICTS } from '@/constants/turkishDistricts'
import {
  getAdminCategoryGroups,
  getYerelSubcategories,
  getYerelSubcategoryShortLabel,
  getYerelSporSubcategories,
  isYerelCategoryTree,
  isYerelSporCategory,
  isNationalSporCategory,
  getSporSubcategories,
  getNationalSporFamilyIds,
  mapNationalCategoryToYerelSubcategory,
  resolveYerelCategoryParts,
  composeYerelCategoryId,
  YEREL_HABER_CATEGORY_ID,
  SPOR_CATEGORY_ID,
  getKibrisSubcategories,
  getKibrisSubcategoryShortLabel,
  isKibrisCategoryTree,
  resolveKibrisCategoryParts,
  composeKibrisCategoryId,
  KIBRIS_HABERLERI_CATEGORY_ID,
} from '@/constants/config'
import { getCategoryLabel } from '@/lib/newsMapper'
import { CategoryFilterPicker } from '@/components/admin/news/CategoryFilterPicker'
import { adminCategoryFilterGroups, categoryFamily, categoryRootOf, hasSubcategories } from '@/lib/news/adminCategoryTree'
import { isAdminLocalFeatured, isNationalFeaturedEligible } from '@/lib/featuredScope'
import { parseApiResponse } from '@/lib/parseApiResponse'
import { ManualShareFlow } from '@/components/admin/social/ManualShareFlow'
import { ReelTemplateGallery, type GalleryNews } from '@/components/admin/social/ReelTemplateGallery'
import { NewsCardPanel } from '@/components/admin/news/NewsCardPanel'
import { NewsImageStrip } from '@/components/admin/news/NewsImageStrip'
import { BulkAssign, DeskSettingsButton, DeskViewChips, SuggestionBox, lockSuggestion, sendGeoFeedback, useDeskSettings, useDeskShortcuts, useIgnoredSuggestions, type DeskSuggestion, type DeskView } from '@/components/admin/news/NewsDeskTools'
import { newsProblems } from '@/lib/news/newsProblems'
import { recommendTemplate, reelTemplate } from '@/lib/reels/reelTemplates'
import { jobAffectsNewsCounts, notifyNewsCountsChanged } from '@/lib/admin/newsCountsEvents'
import { partialCountLabel, patchQuery, pickOption } from '@/lib/admin/urlFilters'

// ── Types ──────────────────────────────────────────────────────────────────
type AiMode = 'rewrite' | 'seo' | 'tags' | 'headline'

interface AiResult {
  title?: string
  seoTitle?: string
  seoDescription?: string
  tags?: string[]
  headlines?: string[]
  content?: string
  summary?: string
  spot?: string
}

// ── Helpers ────────────────────────────────────────────────────────────────
function normalizeTag(raw: string): string {
  return raw.trim().toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-')
}

/** "NATO, CHP, Sezgin" → ['nato', 'chp', 'sezgin'] */
function parseTagInput(raw: string): string[] {
  return raw
    .split(/[,;]+/)
    .map(normalizeTag)
    .filter(Boolean)
}

function mergeTags(existing: string[], incoming: string[]): string[] {
  const set = new Set(existing.map(normalizeTag).filter(Boolean))
  for (const tag of incoming) set.add(tag)
  return [...set]
}

/** Ana sekmeler; alt sekmesi olan seçilince alt sekmeleri açılır. */
type NewsTabGroup = 'all' | 'yayin' | 'onay' | 'draft' | 'removed' | 'raw'
const NEWS_TAB_GROUPS: { id: NewsTabGroup; label: string; subs?: AdminNewsFilter[]; title?: string }[] = [
  { id: 'all', label: 'Tümü', subs: ['all'] },
  { id: 'yayin', label: 'Yayında', subs: ['published', 'featured', 'local-featured'] },
  { id: 'onay', label: 'Onay', subs: ['pending', 'review', 'duplicate'], title: 'Onay bekleyen, incelemedeki ve tekrar haberler' },
  { id: 'draft', label: 'Taslak', subs: ['draft'] },
  { id: 'removed', label: 'Kaldırıldı', subs: ['removed'] },
  { id: 'raw', label: 'Ham Haberler', title: 'Kaynak sitelerden gelen, henüz yazılmamış haberler' },
]
const SUB_LABEL: Partial<Record<AdminNewsFilter, string>> = {
  published: 'Tümü',
  featured: 'Genelde öne çıkan',
  'local-featured': 'Yerelde öne çıkan',
  pending: 'Onay bekliyor',
  review: 'İnceleme',
  duplicate: 'Tekrar haber',
}

// Liste durumu URL'de tutulur: `q` (arama), `il` (Yerel il filtresi), `gorunum` (masa görünümü).
// Varsayılan değerin karşılığı boştur → parametre yazılmaz. URL'den okunan değer bu listelerle doğrulanır.
const DESK_VIEW_PARAM: Record<DeskView, string> = { all: '', fix: 'duzeltilecek', same: 'ayni' }
const PROVINCE_SLUGS: readonly string[] = TURKISH_PROVINCES.map((p) => p.slug)
const URL_STATUS_FILTERS: readonly string[] = ['published', 'pending', 'review', 'duplicate', 'draft', 'removed', 'featured', 'local-featured']
const LIST_MEMORY_KEY = 'nahaber:admin-haber-listesi'
/** Listeden ayrılıp dönünce kalınan sayfa (yalnız bu sekmenin belleğinde). */
let lastNewsPage: PageMemory<QueryDocumentSnapshot | null> | null = null

function deskViewFromParam(raw: string | null): DeskView {
  return (Object.keys(DESK_VIEW_PARAM) as DeskView[]).find((k) => DESK_VIEW_PARAM[k] !== '' && DESK_VIEW_PARAM[k] === raw) ?? 'all'
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  published: { label: 'Yayında', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' },
  pending: { label: 'Bekliyor', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300' },
  review: { label: 'İnceleme', cls: 'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300' },
  draft: { label: 'Taslak', cls: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' },
  archived: { label: 'Arşiv', cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' },
  removed: { label: 'Kaldırıldı', cls: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300' },
}

// ── AI Toolbar Drawer ──────────────────────────────────────────────────────
/** satırlar arası: «şu satırın araçları açıldı» (detail = haber kimliği) */
const ROW_TOOLS_EVENT = 'nahaber:row-tools-open'

function AiToolbar({
  post,
  onClose,
}: {
  post: AdminNewsItem
  onClose: () => void
}) {
  const [mode, setMode] = useState<AiMode>('rewrite')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<AiResult | null>(null)

  const MODES: { id: AiMode; label: string }[] = [
    { id: 'rewrite', label: 'Yeniden Yaz' },
    { id: 'headline', label: 'Başlık Üret' },
    { id: 'seo', label: 'SEO Üret' },
    { id: 'tags', label: 'Etiket Üret' },
  ]

  const run = async () => {
    setLoading(true)
    setResult(null)
    try {
      const token = await auth.currentUser?.getIdToken() ?? ''
      const res = await fetch('/api/admin/ai-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ mode, input: post.title + '\n\n' + (post.summary ?? '') }),
      })
      const data = await parseApiResponse<AiResult & { error?: string }>(res)
      if (!res.ok) throw new Error(data.error || 'AI servisi kullanılamıyor')
      setResult(data)
    } catch {
      toast.error('AI servisi kullanılamıyor')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex gap-1">
          {MODES.map(m => (
            <button key={m.id} onClick={() => { setMode(m.id); setResult(null) }}
              className={cn('rounded-lg px-3 py-1.5 text-xs font-bold transition-all',
                mode === m.id ? 'bg-[rgb(var(--color-brand))] text-white' : 'bg-[rgb(var(--color-card))] text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]')}>
              {m.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button onClick={run} disabled={loading}
            className="flex items-center gap-1.5 rounded-lg bg-[rgb(var(--color-brand))] px-3 py-1.5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60">
            {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
            Oluştur
          </button>
          <button onClick={onClose} className="rounded-lg border border-[rgb(var(--color-border))] px-3 py-1.5 text-xs font-bold text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]">
            Kapat
          </button>
        </div>
      </div>

      {result && (
        <div className="space-y-2">
          {result.title && (
            <div className="rounded-lg bg-[rgb(var(--color-card))] p-3">
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-[rgb(var(--color-text))]">Yeni Başlık</p>
              <p className="text-sm font-semibold text-[rgb(var(--color-text))]">{result.title}</p>
            </div>
          )}
          {result.headlines && (
            <div className="rounded-lg bg-[rgb(var(--color-card))] p-3 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[rgb(var(--color-text))]">Başlık Alternatifleri</p>
              {result.headlines.map((h, i) => (
                <p key={i} className="text-sm text-[rgb(var(--color-text))]">{i + 1}. {h}</p>
              ))}
            </div>
          )}
          {(result.seoTitle || result.seoDescription) && (
            <div className="rounded-lg bg-[rgb(var(--color-card))] p-3 space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[rgb(var(--color-text))]">SEO</p>
              {result.seoTitle && <p className="text-xs font-bold text-[rgb(var(--color-text))]">{result.seoTitle}</p>}
              {result.seoDescription && <p className="text-xs text-[rgb(var(--color-muted))]">{result.seoDescription}</p>}
            </div>
          )}
          {result.tags && (
            <div className="flex flex-wrap gap-1">
              {result.tags.map(t => (
                <span key={t} className="rounded-full bg-[rgb(var(--color-surface))] px-2 py-0.5 text-[10px] font-bold text-[rgb(var(--color-text))]">#{t}</span>
              ))}
            </div>
          )}
          {result.spot && (
            <div className="rounded-lg bg-[rgb(var(--color-card))] p-3">
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-[rgb(var(--color-text))]">Spot / Lider Paragraf</p>
              <p className="text-sm text-[rgb(var(--color-text))]">{result.spot}</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── SEO Preview Panel ──────────────────────────────────────────────────────
function SeoPreview({ post }: { post: AdminNewsItem }) {
  const title = post.seoTitle || post.title
  const desc = post.seoDescription || post.summary || ''
  const url = `nahaber.com${ROUTES.NEWS_DETAIL(post.slug || post.id)}`

  return (
    <div className="border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4">
      <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]">Google Önizlemesi</p>
      <div className="rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4">
        <p className="text-xs text-green-700 dark:text-green-400">{url}</p>
        <p className="mt-0.5 line-clamp-1 text-lg font-medium text-[rgb(var(--color-text))]">{title}</p>
        <p className="mt-1 line-clamp-2 text-sm text-[rgb(var(--color-muted))]">{desc || 'Meta açıklama eksik.'}</p>
      </div>
      <div className="mt-2 flex gap-3 text-[10px]">
        <span className={cn('font-semibold', title.length >= 50 && title.length <= 65 ? 'text-emerald-600' : 'text-amber-600')}>
          Başlık: {title.length}/65 karakter
        </span>
        <span className={cn('font-semibold', desc.length >= 145 && desc.length <= 160 ? 'text-emerald-600' : 'text-amber-600')}>
          Açıklama: {desc.length}/160 karakter
        </span>
      </div>
    </div>
  )
}

// ── Inline category changer ────────────────────────────────────────────────
function InlineCategoryChanger({
  postId,
  categoryId,
  onCategoryChange,
  disabled,
  variant = 'metadata',
}: {
  postId: string
  categoryId: string
  citySlug?: string | null
  onCategoryChange: (postId: string, categoryId: string) => Promise<void>
  disabled?: boolean
  variant?: 'metadata' | 'action'
}) {
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [localCategoryId, setLocalCategoryId] = useState(categoryId)
  const buttonRef = useRef<HTMLButtonElement>(null)

  const categoryGroups = useMemo(() => getAdminCategoryGroups(), [])
  const yerelSubcategories = useMemo(() => getYerelSubcategories(), [])
  const kibrisSubcategories = useMemo(() => getKibrisSubcategories(), [])
  const yerelParts = useMemo(() => resolveYerelCategoryParts(localCategoryId), [localCategoryId])
  const kibrisParts = useMemo(() => resolveKibrisCategoryParts(localCategoryId), [localCategoryId])
  const isYerel = isYerelCategoryTree(localCategoryId)
  const isKibris = isKibrisCategoryTree(localCategoryId)
  const mainCategoryId = isYerel
    ? YEREL_HABER_CATEGORY_ID
    : isKibris
      ? KIBRIS_HABERLERI_CATEGORY_ID
      : localCategoryId

  useEffect(() => {
    setLocalCategoryId(categoryId)
  }, [categoryId, postId])

  const label = useMemo(() => {
    if (isYerel && yerelParts.subcategoryId) {
      const sub = yerelSubcategories.find((c) => c.id === yerelParts.subcategoryId)
      return sub ? `Yerel · ${getYerelSubcategoryShortLabel(sub)}` : 'Yerel Haber'
    }
    if (isKibris && kibrisParts.subcategoryId) {
      const sub = kibrisSubcategories.find((c) => c.id === kibrisParts.subcategoryId)
      return sub ? `Kıbrıs · ${getKibrisSubcategoryShortLabel(sub)}` : 'Kıbrıs Haberleri'
    }
    return getCategoryLabel(localCategoryId) || localCategoryId || 'Kategori'
  }, [isYerel, isKibris, yerelParts.subcategoryId, kibrisParts.subcategoryId, yerelSubcategories, kibrisSubcategories, localCategoryId])

  const applyCategory = async (next: string) => {
    if (!next || next === localCategoryId || saving) return
    const prev = localCategoryId
    setLocalCategoryId(next)
    setSaving(true)
    try {
      await onCategoryChange(postId, next)
    } catch {
      setLocalCategoryId(prev)
    } finally {
      setSaving(false)
    }
  }

  const handleMainSelect = async (next: string) => {
    setOpen(false)
    if (next === YEREL_HABER_CATEGORY_ID) {
      await applyCategory(composeYerelCategoryId(yerelParts.subcategoryId))
    } else if (next === KIBRIS_HABERLERI_CATEGORY_ID) {
      await applyCategory(composeKibrisCategoryId(kibrisParts.subcategoryId))
    } else {
      await applyCategory(next)
    }
  }

  // Aranabilir liste: ana kategoriler + yerel / Kıbrıs alt kategorileri («asayiş» → Asayiş ve Yerel · Asayiş)
  const categoryOptions = useMemo<SearchOption[]>(() => {
    const out: SearchOption[] = []
    for (const g of categoryGroups) for (const c of g.categories) out.push({ value: `main:${c.id}`, label: c.parentId ? `↳ ${c.name}` : c.name, group: g.label, indent: !!c.parentId })
    for (const c of yerelSubcategories) out.push({ value: `cat:${composeYerelCategoryId(c.id)}`, label: `Yerel · ${getYerelSubcategoryShortLabel(c)}`, group: 'Yerel alt kategori', keywords: 'yerel' })
    for (const c of kibrisSubcategories) out.push({ value: `cat:${composeKibrisCategoryId(c.id)}`, label: `Kıbrıs · ${getKibrisSubcategoryShortLabel(c)}`, group: 'Kıbrıs alt kategori', keywords: 'kibris kktc' })
    return out
  }, [categoryGroups, yerelSubcategories, kibrisSubcategories])
  const yerelSubOptions = useMemo<SearchOption[]>(() => [{ value: '', label: 'Genel yerel' }, ...yerelSubcategories.map((c) => ({ value: c.id, label: getYerelSubcategoryShortLabel(c) }))], [yerelSubcategories])
  const kibrisSubOptions = useMemo<SearchOption[]>(() => [{ value: '', label: 'Genel Kıbrıs' }, ...kibrisSubcategories.map((c) => ({ value: c.id, label: getKibrisSubcategoryShortLabel(c) }))], [kibrisSubcategories])
  const [subOpen, setSubOpen] = useState<null | 'yerel' | 'kibris'>(null)
  const subRef = useRef<HTMLButtonElement>(null)

  const handleYerelSubSelect = async (subId: string) => {
    await applyCategory(composeYerelCategoryId(subId || null))
  }

  const handleKibrisSubSelect = async (subId: string) => {
    await applyCategory(composeKibrisCategoryId(subId || null))
  }

  const isAction = variant === 'action'
  const selectCls = cn(
    'rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] text-[10px] font-medium text-[rgb(var(--color-text))] focus:outline-none focus:ring-1 focus:ring-[rgb(var(--color-brand))] disabled:opacity-50',
    isAction ? 'px-2 py-1.5' : 'px-1.5 py-0.5'
  )

  return (
    <div className="inline-flex flex-wrap items-center gap-1">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => !disabled && !saving && setOpen((v) => !v)}
        disabled={disabled || saving}
        title={isAction ? `Kategori: ${label}` : 'Kategori değiştir'}
        className={cn(
          isAction
            ? 'flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-40 border-[rgb(var(--color-border))] text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]'
            : 'inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-[10px] font-medium text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))] hover:text-[rgb(var(--color-text))] disabled:opacity-50'
        )}
      >
        <Tag className={isAction ? 'h-3 w-3' : 'h-2.5 w-2.5'} />
        <span>{isAction ? 'Kategori' : label}</span>
        {saving ? (
          <Loader2 className={cn('animate-spin', isAction ? 'h-3 w-3' : 'h-2.5 w-2.5')} />
        ) : (
          <ChevronDown className={cn(
            'opacity-60 transition-transform',
            isAction ? 'h-2.5 w-2.5 opacity-50' : 'h-2.5 w-2.5',
            open && 'rotate-180'
          )} />
        )}
      </button>

      {(isYerel || isKibris) && (
        <button
          ref={subRef}
          type="button"
          disabled={disabled || saving}
          onClick={() => setSubOpen((v) => (v ? null : isYerel ? 'yerel' : 'kibris'))}
          className={cn(selectCls, 'inline-flex items-center gap-1')}
          title={isYerel ? 'Yerel alt kategori' : 'Kıbrıs alt kategori'}
        >
          {isYerel
            ? yerelSubOptions.find((o) => o.value === (yerelParts.subcategoryId ?? ''))?.label ?? 'Genel yerel'
            : kibrisSubOptions.find((o) => o.value === (kibrisParts.subcategoryId ?? ''))?.label ?? 'Genel Kıbrıs'}
          <ChevronDown className="h-2.5 w-2.5 opacity-60" />
        </button>
      )}
      <SearchMenu
        anchorRef={subRef}
        open={subOpen !== null}
        onClose={() => setSubOpen(null)}
        options={subOpen === 'kibris' ? kibrisSubOptions : yerelSubOptions}
        value={subOpen === 'kibris' ? (kibrisParts.subcategoryId ?? '') : (yerelParts.subcategoryId ?? '')}
        onSelect={(o) => void (subOpen === 'kibris' ? handleKibrisSubSelect(o.value) : handleYerelSubSelect(o.value))}
        placeholder="Alt kategori ara…"
        title="Alt kategori"
      />

      <SearchMenu
        anchorRef={buttonRef}
        open={open}
        onClose={() => setOpen(false)}
        align={isAction ? 'right' : 'left'}
        options={categoryOptions}
        value={isYerel || isKibris ? `cat:${localCategoryId}` : `main:${mainCategoryId}`}
        onSelect={(o) => void (o.value.startsWith('main:') ? handleMainSelect(o.value.slice(5)) : (setOpen(false), applyCategory(o.value.slice(4))))}
        placeholder="Kategori ara… (ör. asayiş, futbol)"
        title="Kategori"
        width={260}
        maxHeight={380}
      />
    </div>
  )
}

function cityDisplayLabel(slug: string): string {
  const normalized = normalizeCitySlug(slug)
  if (!normalized) return ''
  return (
    TURKISH_PROVINCES.find((p) => p.slug === normalized)?.name
    || getCityCategoryName(normalized)
    || slug
  )
}

/** KONUM: il + isteğe bağlı ilçe; ya da Dünya (yurt dışı). */
type CityExtra = { districtSlug: string; district: string; countrySlug: string; country: string }
const WORLD_VALUE = '@dunya'

function InlineCityChanger({
  postId,
  citySlug,
  districtSlug,
  countrySlug,
  onCityChange,
  disabled,
  variant = 'metadata',
}: {
  postId: string
  citySlug?: string | null
  districtSlug?: string | null
  countrySlug?: string | null
  onCityChange: (postId: string, citySlug: string, cityName: string, extra?: CityExtra) => Promise<void>
  disabled?: boolean
  variant?: 'metadata' | 'action'
}) {
  const [saving, setSaving] = useState(false)
  const valueOf = (c?: string | null, d?: string | null, k?: string | null) => {
    const city = normalizeCitySlug(c?.trim() || '') || ''
    if (city && d?.trim()) return `${city}/${d.trim()}`
    if (!city && k?.trim() === 'dunya') return WORLD_VALUE
    return city
  }
  const [localSlug, setLocalSlug] = useState(() => valueOf(citySlug, districtSlug, countrySlug))

  useEffect(() => {
    setLocalSlug(valueOf(citySlug, districtSlug, countrySlug))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [citySlug, districtSlug, countrySlug, postId])

  const applyCity = async (next: string) => {
    if (next === localSlug || saving) return
    const prev = localSlug
    setLocalSlug(next)
    setSaving(true)
    try {
      if (next === WORLD_VALUE) await onCityChange(postId, '', '', { districtSlug: '', district: '', countrySlug: 'dunya', country: 'Dünya' })
      else {
        const [city, dist] = next.split('/')
        const dName = dist ? PROVINCE_DISTRICTS[city!]?.find((x) => x.slug === dist)?.name ?? dist : ''
        await onCityChange(postId, city ?? '', city ? cityDisplayLabel(city) : '', { districtSlug: dist ?? '', district: dName, countrySlug: '', country: '' })
      }
    } catch {
      setLocalSlug(prev)
    } finally {
      setSaving(false)
    }
  }

  const isAction = variant === 'action'
  const label = localSlug === WORLD_VALUE
    ? 'Dünya'
    : localSlug.includes('/')
      ? `${cityDisplayLabel(localSlug.split('/')[0]!)} · ${PROVINCE_DISTRICTS[localSlug.split('/')[0]!]?.find((x) => x.slug === localSlug.split('/')[1])?.name ?? localSlug.split('/')[1]}`
      : localSlug ? cityDisplayLabel(localSlug) : 'Ulusal / yok'
  const [cityOpen, setCityOpen] = useState(false)
  const cityRef = useRef<HTMLButtonElement>(null)
  const cityOptions = useMemo<SearchOption[]>(() => {
    const out: SearchOption[] = [
      { value: '', label: 'Ulusal / yok', keywords: 'ulusal yok genel turkiye' },
      { value: WORLD_VALUE, label: 'Dünya (yurt dışı)', keywords: 'dunya yurt disi world global' },
    ]
    const base = localSlug.split('/')[0] ?? ''
    if (base && base !== WORLD_VALUE && !TURKISH_PROVINCES.some((p) => p.slug === base)) out.push({ value: localSlug, label: cityDisplayLabel(base) })
    for (const p of TURKISH_PROVINCES) {
      out.push({ value: p.slug, label: p.name, keywords: p.slug })
      // ilçeler: «biga», «çanakkale biga» diye aranır
      for (const d of PROVINCE_DISTRICTS[p.slug] ?? []) out.push({ value: `${p.slug}/${d.slug}`, label: `${p.name} · ${d.name}`, keywords: `${d.slug} ${p.slug} ilce`, indent: true })
    }
    return out
  }, [localSlug])

  return (
    <div
      className={cn(
        'inline-flex items-center gap-1',
        isAction
          ? 'rounded-lg border border-[rgb(var(--color-border))] px-2 py-1.5 hover:bg-[rgb(var(--color-surface))]'
          : 'rounded-md px-1 py-0.5 hover:bg-[rgb(var(--color-surface))]'
      )}
      title="İl / konum değiştir"
    >
      <Globe className={cn(
        'shrink-0 text-[rgb(var(--color-muted))]',
        isAction ? 'h-3 w-3' : 'h-2.5 w-2.5'
      )} />
      {isAction && (
        <span className="text-[11px] font-bold text-[rgb(var(--color-text))]">İl</span>
      )}
      <button
        ref={cityRef}
        type="button"
        disabled={disabled || saving}
        onClick={() => setCityOpen((v) => !v)}
        aria-label="İl / konum"
        className={cn(
          'max-w-[9.5rem] truncate text-left disabled:opacity-50',
          isAction
            ? 'text-[11px] font-bold text-[rgb(var(--color-text))]'
            : 'text-[10px] font-medium text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]'
        )}
        title={label}
      >
        {label}
      </button>
      <SearchMenu
        anchorRef={cityRef}
        open={cityOpen}
        onClose={() => setCityOpen(false)}
        options={cityOptions}
        value={localSlug}
        onSelect={(o) => void applyCity(o.value)}
        placeholder="İl / ilçe ara… (ör. izmir, biga, dünya)"
        title="Konum: il, ilçe ya da Dünya"
      />
      {saving ? (
        <Loader2 className={cn('animate-spin text-[rgb(var(--color-muted))]', isAction ? 'h-3 w-3' : 'h-2.5 w-2.5')} />
      ) : (
        <ChevronDown className={cn('shrink-0 opacity-50', isAction ? 'h-2.5 w-2.5' : 'h-2.5 w-2.5')} />
      )}
    </div>
  )
}

function InlineFlagToggle({
  active,
  label,
  title,
  icon: Icon,
  activeClass,
  onToggle,
  disabled,
  variant = 'metadata',
}: {
  active: boolean
  label: string
  title: string
  icon: typeof Star
  activeClass: string
  onToggle: () => Promise<void>
  disabled?: boolean
  variant?: 'metadata' | 'action'
}) {
  const [saving, setSaving] = useState(false)

  const handleClick = async () => {
    if (disabled || saving) return
    setSaving(true)
    try {
      await onToggle()
    } finally {
      setSaving(false)
    }
  }

  const isAction = variant === 'action'

  return (
    <button
      type="button"
      onClick={() => void handleClick()}
      disabled={disabled || saving}
      title={title}
      aria-pressed={active}
      className={cn(
        'inline-flex items-center gap-1 font-bold transition-colors disabled:opacity-50',
        isAction
          ? 'rounded-lg border px-2.5 py-1.5 text-[11px]'
          : 'rounded-md border px-1.5 py-0.5 text-[10px]',
        active
          ? activeClass
          : 'border-transparent text-[rgb(var(--color-muted))] hover:border-[rgb(var(--color-border))] hover:bg-[rgb(var(--color-surface))] hover:text-[rgb(var(--color-text))]'
      )}
    >
      {saving ? (
        <Loader2 className={cn('animate-spin', isAction ? 'h-3 w-3' : 'h-2.5 w-2.5')} />
      ) : (
        <Icon className={cn(isAction ? 'h-3 w-3' : 'h-2.5 w-2.5', active && 'fill-current')} />
      )}
      {label}
    </button>
  )
}

// ── Paylaşım durumu rozeti ───────────────────────────────────────────────────
// Yayındaki haberin satırında her zaman görünür: «Paylaşıldı: Reels · Gönderi» / «Video var · paylaşılmadı» /
// «Paylaşılmadı». Üzerine gelince (ya da klavyeyle odaklanınca) hangi hesapta, hangi biçimde paylaşıldığı listelenir.
function ShareBadge({ share, fallbackShared }: { share?: ShareStatus; fallbackShared: boolean }) {
  const count = share ? share.shared.length : fallbackShared ? 1 : 0
  const videos = share?.videos ?? 0
  const lines = share ? shareLines(share) : fallbackShared ? ['Paylaşıldı (ayrıntı yükleniyor)'] : []
  const formats = share ? sharedFormatsLabel(share) : ''
  const label =
    count > 0
      ? share
        ? `Paylaşıldı: ${formats || 'Sosyal medya'}${count > 1 ? ` (${count})` : ''}`
        : 'Paylaşıldı …'
      : videos > 0
        ? 'Video var · paylaşılmadı'
        : 'Paylaşılmadı'
  return (
    <span className="group relative inline-flex" tabIndex={0} aria-label={[label, ...lines].join('. ')}>
      <span
        className={cn(
          'inline-flex cursor-default items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10.5px] font-bold',
          count > 0
            ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300'
            : videos > 0
              ? 'border-amber-300 text-amber-700 dark:border-amber-500/40 dark:text-amber-300'
              : 'border-[rgb(var(--color-border))] text-[rgb(var(--color-muted))]'
        )}
      >
        {count > 0 ? <CheckCircle2 className="h-3 w-3" /> : <Share2 className="h-3 w-3" />}
        {label}
      </span>
      {lines.length ? (
        <span className="pointer-events-none absolute left-0 top-full z-40 mt-1 hidden w-max max-w-[320px] rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-2 text-left text-[11px] font-medium text-[rgb(var(--color-text))] shadow-xl group-hover:block group-focus:block">
          {lines.map((l) => (
            <span key={l} className="block py-0.5">{l}</span>
          ))}
        </span>
      ) : null}
    </span>
  )
}

// ── News Row ───────────────────────────────────────────────────────────────
function newsHasShareImage(post: AdminNewsItem): boolean {
  if (post.coverImageUrl?.trim()) return true
  return (post.mediaItems ?? []).some((m) => m.type === 'image' && !!m.url?.trim())
}

type SocialShareMode = 'story' | 'post' | 'reel' | 'video_story'

/** Platform bazında çok satırlı paylaşım sonucu için. */
const SHARE_TOAST_STYLE = { whiteSpace: 'pre-line' as const, maxWidth: 560, textAlign: 'left' as const }

interface PlatformFlags {
  facebook: boolean
  instagram: boolean
  twitter: boolean
  threads: boolean
}

const ThreadsIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
    <path d="M12.186 24h-.007C5.461 23.956.057 18.51 0 11.735c.057-6.775 5.461-12.22 12.179-12.264h.007C18.539.015 23.943 5.46 24 12.235c-.057 6.776-5.461 12.221-12.179 12.265h-.007zm0-22.53h-.006C6.566 1.513 1.988 6.127 1.942 12.008v.019c.046 5.881 4.624 10.495 10.238 10.538h.006c5.614-.043 10.192-4.657 10.238-10.538v-.019c-.046-5.881-4.624-10.495-10.238-10.538zm3.234 14.588a3.82 3.82 0 0 1-1.12 1.605c-1.468 1.2-3.568 1.452-5.282.576a4.26 4.26 0 0 1-2.028-2.424 6.26 6.26 0 0 1-.378-2.112c-.024-.792.06-1.584.252-2.352.36-1.44 1.2-2.592 2.472-3.168 1.344-.612 2.832-.54 4.104.168.564.312 1.032.768 1.38 1.308l-1.284.876a2.64 2.64 0 0 0-.84-.888c-.78-.48-1.74-.468-2.508.036-.792.516-1.272 1.404-1.476 2.436a5.3 5.3 0 0 0-.096 1.668c.048.564.18 1.116.42 1.62.36.768 1.008 1.272 1.824 1.404.816.132 1.596-.108 2.124-.672.336-.36.54-.816.6-1.308h-2.172v-1.344h3.636v.612c.024.72-.108 1.404-.384 2.04l-.264.108z" />
  </svg>
)

const XIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
)

const STORY_PLATFORMS: { key: keyof PlatformFlags; label: string; Icon: React.FC<{ className?: string }> }[] = [
  { key: 'facebook', label: 'Facebook', Icon: Facebook },
  { key: 'instagram', label: 'Instagram', Icon: Instagram },
]

const POST_PLATFORMS: { key: keyof PlatformFlags; label: string; Icon: React.FC<{ className?: string }> }[] = [
  { key: 'facebook', label: 'Facebook', Icon: Facebook },
  { key: 'instagram', label: 'Instagram', Icon: Instagram },
  { key: 'twitter', label: 'X (Twitter)', Icon: XIcon },
  { key: 'threads', label: 'Threads', Icon: ThreadsIcon },
]

/** ŞABLON GALERİSİ: haberden galerinin ihtiyacı olan özet (fotoğraf, kategori, medya sayıları). */
function galleryNewsOf(post: AdminNewsItem): GalleryNews {
  const media = post.mediaItems ?? []
  const firstImage = media.find((m) => m.type === 'image' && m.url?.trim())?.url ?? null
  return {
    id: post.id,
    title: post.title ?? '',
    imageUrl: post.coverImageUrl || firstImage || media.find((m) => m.type === 'video')?.thumbnailUrl || null,
    category: post.categoryId ? getCategoryLabel(post.categoryId) : null,
    videos: media.filter((m) => m.type === 'video').length,
    photos: media.filter((m) => m.type === 'image').length,
    categoryId: post.categoryId ?? null,
    breaking: !!post.isBreaking,
    summary: post.summary ?? null,
    city: post.city ?? null,
  }
}

/** REELS-3: news video as Reels or video story — pick the format, then the accounts. */
function ReelsPopoverBody({ newsId, newsTitle, categoryId, onClose }: { newsId: string; newsTitle: string; categoryId?: string; onClose: () => void }) {
  const [fmt, setFmt] = useState<'reel' | 'video_story' | 'tiktok'>('reel')
  // otomatik şablon (sunucu da aynı kuralı kullanır; son dakika / hassas haber sunucuda ayrıca değerlendirilir)
  const autoTpl = reelTemplate(recommendTemplate({ categoryId: categoryId ? `${categoryId} ${getCategoryLabel(categoryId)}` : null }))
  const label = { reel: 'Reels', video_story: 'Video hikâye', tiktok: 'TikTok' } as const
  return (
    <div className="space-y-1.5 px-1">
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]">Haber videosu — biçim ve hesaplar</p>
        <span className="flex gap-2">
          <Link href={`/admin/media-studio/reels?newsId=${encodeURIComponent(newsId)}`} className="text-[11px] font-semibold text-[rgb(var(--color-text))] underline">
            Stüdyoda önizle
          </Link>
          <Link href={`/admin/video?news=${encodeURIComponent(newsId)}`} className="text-[11px] font-semibold text-[rgb(var(--color-text))] underline">
            Metinden video
          </Link>
        </span>
      </div>
      <p className="text-[10px] text-[rgb(var(--color-muted))]" title={autoTpl.description}>
        Video tarzı aşağıdan seçilir; «Otomatik»te AI medya editörü haberin video ve fotoğraflarına göre karar verir.
      </p>
      <div className="flex gap-1 text-[11px]">
        {(['reel', 'video_story', 'tiktok'] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFmt(f)}
            className={cn(
              'rounded-full border px-2.5 py-0.5 font-bold',
              fmt === f
                ? f === 'tiktok'
                  ? 'border-black bg-black text-white'
                  : 'border-red-600 bg-red-600 text-white'
                : 'border-[rgb(var(--color-border))] text-[rgb(var(--color-text))]'
            )}
          >
            {label[f]}
          </button>
        ))}
      </div>
      {fmt === 'tiktok' ? (
        // TIKTOK-1 kuralları diyalogun içinde: hesap bilgisi her seçimde, gizlilik varsayılansız, onaysız gönderim yok.
        <div className="pt-1">
          <TikTokPostDialog key={newsId} newsId={newsId} onClose={onClose} />
        </div>
      ) : (
        <ManualShareFlow key={fmt} newsId={newsId} newsTitle={newsTitle} mode={fmt} onClose={onClose} compact />
      )}
    </div>
  )
}

function SocialSharePopover({
  anchorRef,
  newsId,
  newsTitle,
  categoryId,
  mode,
  onClose,
}: {
  anchorRef: React.RefObject<HTMLElement | null>
  newsId: string
  newsTitle: string
  categoryId?: string
  mode: SocialShareMode
  onClose: () => void
}) {
  // Görev 18 EK: ortak çoklu hesap akışı (seç → onayla → gönder → hedef bazlı sonuç).
  // Eski «Onyeditivi (mevcut bağlantı)» seçeneği yok; hiçbir hesap önceden seçili gelmez.
  // ADMIN-UX-1: AnchoredMenu — son satırda da kesilmez, gerekirse yukarı açılır; telefonda alt sayfa.
  const title = mode === 'reel' || mode === 'video_story' ? 'Reels' : mode === 'story' ? 'Hikâye — hedef hesapları seçin' : 'Post — hedef hesapları seçin'
  return (
    <AnchoredMenu anchorRef={anchorRef} open onClose={onClose} align="right" width={384} maxHeight={520} role="dialog" title={title} className="p-2">
      {mode === 'reel' || mode === 'video_story' ? (
        <ReelsPopoverBody newsId={newsId} newsTitle={newsTitle} categoryId={categoryId} onClose={onClose} />
      ) : (
        <>
          <p className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))] max-md:hidden">
            {title}
          </p>
          <div className="px-1">
            <ManualShareFlow newsId={newsId} newsTitle={newsTitle} mode={mode} onClose={onClose} compact />
          </div>
        </>
      )}
    </AnchoredMenu>
  )
}

// ── Aynı haber (Neon ham haber penceresi, 48 sa) ─────────────────────────
type SameStoryRowInfo = { sources: string[]; published: Array<{ newsId: string; title: string; source: string }> }

// ── Cluster Bilgisi (Tekrar Haber paneli için) ────────────────────────────
interface ClusterInfo {
  found: boolean
  cluster?: {
    id: string
    canonicalTitle: string | null
    articleCount: number
    sourceCount: number
    uniqueSourceCount: number
    importanceScore: number
    nationalImportance: number
  }
  titleMatches: { id: string; title: string | null; sourceName: string; publishedAt: string | null }[]
  totalMatches: number
}

function NewsRow({
  post,
  selected,
  onToggleSelect,
  onApprove,
  onReject,
  onRemove,
  onMarkDuplicate,
  onEdit,
  onCategoryChange,
  onCityChange,
  onFeaturedChange,
  onLocalFeaturedChange,
  onBreakingChange,
  actionLoading,
  same,
  tabFilter,
  share,
  onImagesSaved,
}: {
  post: AdminNewsItem
  selected: boolean
  onToggleSelect: () => void
  onApprove: (p: AdminNewsItem) => void
  onReject: (p: AdminNewsItem) => void
  onRemove: (id: string) => void
  onMarkDuplicate: (p: AdminNewsItem) => void
  onEdit: (p: AdminNewsItem) => void
  onCategoryChange: (postId: string, categoryId: string) => Promise<void>
  onCityChange: (postId: string, citySlug: string, cityName: string, extra?: CityExtra) => Promise<void>
  onFeaturedChange: (postId: string, featured: boolean) => Promise<void>
  onLocalFeaturedChange: (postId: string, localFeatured: boolean) => Promise<void>
  onBreakingChange: (postId: string, isBreaking: boolean) => Promise<void>
  actionLoading: string | null
  same?: SameStoryRowInfo
  /** Aktif sekme — satırdaki durum rozeti sekmeyle aynıysa gizlenir (tekrar bilgi). */
  tabFilter?: AdminNewsFilter
  /** Paylaşım özeti (hesaplar, biçimler, üretilen video) — yalnız yayındaki haberler */
  share?: ShareStatus
  /** Satırdaki görsel düzenlemesi kaydedilince listeyi günceller */
  onImagesSaved?: (postId: string, patch: Partial<AdminNewsItem>) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [showAi, setShowAi] = useState(false)
  const [showSeo, setShowSeo] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [clusterData, setClusterData] = useState<ClusterInfo | null>(null)
  const [clusterLoading, setClusterLoading] = useState(false)
  const viewStartedAtRef = useRef(Date.now())
  const [sharingMode, setSharingMode] = useState<SocialShareMode | null>(null)
  const [socialPublished, setSocialPublished] = useState(!!post.socialPublished)
  const [storyPublished, setStoryPublished] = useState(!!post.storyPublished)
  const [popoverMode, setPopoverMode] = useState<SocialShareMode | null>(null)
  const [showCards, setShowCards] = useState(false)
  const [showReelGallery, setShowReelGallery] = useState(false)
  // ADMIN-UX-2: paylaşım ve araç butonları varsayılan gizli; satırda yalnız ana işler görünür.
  const [toolsOpen, setToolsOpen] = useState(false)
  const storyBtnRef = useRef<HTMLButtonElement>(null)
  const postBtnRef = useRef<HTMLButtonElement>(null)
  const reelBtnRef = useRef<HTMLButtonElement>(null)
  const busy = actionLoading === post.id || sharingMode !== null
  // TEK AÇIK SATIR: başka bir satırın «Paylaş ve araçlar»ı açılınca bu satırınki kapanır
  // (süren paylaşım — sharingMode — kesilmez)
  useEffect(() => {
    const onOther = (e: Event) => {
      if ((e as CustomEvent<string>).detail === post.id) return
      setToolsOpen(false)
      setPopoverMode(null)
      setShowAi(false)
      setShowSeo(false)
      setShowCards(false)
      setShowReelGallery(false)
      setShowDeleteConfirm(false)
    }
    window.addEventListener(ROW_TOOLS_EVENT, onOther)
    return () => window.removeEventListener(ROW_TOOLS_EVENT, onOther)
  }, [post.id])
  const showTools =
    toolsOpen || popoverMode !== null || sharingMode !== null || showAi || showSeo || showCards || showReelGallery || showDeleteConfirm
  // Tekrar haber: yalnızca TEKRAR rozeti — Bekliyor/Arşiv yanıltıcı
  const rowStatus = post.needsReview ? 'review' : (post.status ?? 'draft')
  const badge = post.isDuplicate || tabFilter === rowStatus
    ? null
    : post.needsReview
      ? STATUS_BADGE.review
      : (STATUS_BADGE[post.status ?? 'draft'] ?? STATUS_BADGE.draft)
  const canShare = newsHasShareImage(post)
  const nationalFeaturedOn =
    post.featured === true &&
    isNationalFeaturedEligible({ categoryId: post.categoryId, citySlug: post.citySlug })
  const localFeaturedOn = isAdminLocalFeatured({
    categoryId: post.categoryId,
    citySlug: post.citySlug,
    featured: post.featured,
    localFeatured: post.localFeatured,
  })

  useEffect(() => {
    setSocialPublished(!!post.socialPublished)
    setStoryPublished(!!post.storyPublished)
  }, [post.id, post.socialPublished, post.storyPublished])

  const publishedAtStr = post.publishedAt ?? post.createdAt
  const publishedAt = publishedAtStr
    ? formatDistanceToNow(new Date(publishedAtStr), { locale: tr, addSuffix: true })
    : '—'

  const canApprove = !!(post.isDuplicate || post.status === 'pending' || post.status === 'draft' || post.needsReview)
  const canReject = !!(post.isDuplicate || (post.status === 'pending' && !post.needsReview))
  const toggleTools = () => {
    if (showTools) {
      setToolsOpen(false)
      setPopoverMode(null)
      setShowAi(false)
      setShowSeo(false)
      setShowReelGallery(false)
      setShowDeleteConfirm(false)
    } else {
      setToolsOpen(true)
      window.dispatchEvent(new CustomEvent(ROW_TOOLS_EVENT, { detail: post.id }))
    }
  }
  const iconBtn =
    'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[rgb(var(--color-border))] text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]'

  return (
    <div className={cn('border-b border-[rgb(var(--color-border))] transition-colors', selected && 'bg-[rgb(var(--color-brand)/0.05)]', showTools && 'bg-[rgb(var(--color-surface)/0.6)]')}>
      {/* UI-OS-1 kompakt satır: seçim · görsel · başlık + meta · durum · ana eylemler · ⋯ */}
      <div className="group/row flex items-center gap-3 px-4 py-2.5 hover:bg-[rgb(var(--color-surface))]">
        <input type="checkbox" checked={selected} onChange={onToggleSelect} aria-label="Haberi seç"
          className="h-3.5 w-3.5 shrink-0 accent-[rgb(var(--color-brand))]" />

        {/* tüm görseller kendi sırasında, kaydırmalı; kalemle sil / değiştir / ekle */}
        <NewsImageStrip
          post={post}
          editable={post.adminSource !== 'newsQueue'}
          onSaved={(patch) => onImagesSaved?.(post.id, patch as Partial<AdminNewsItem>)}
          className="h-12 w-[72px]"
        />

        {/* Geniş ekranda (2xl) kategori-konum ve zaman ayrı sütundur; dar ekranda başlığın altındaki satırda kalır */}
        <div className="min-w-0 flex-1 2xl:grid 2xl:grid-cols-[minmax(0,1fr)_190px] 2xl:gap-x-4">
          <div className="flex min-w-0 items-start gap-1.5 2xl:col-start-1">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              title={expanded ? 'Ayrıntıyı kapat' : 'Ayrıntıyı aç'}
              className="line-clamp-2 min-w-0 flex-1 text-left text-[13.5px] font-semibold leading-snug text-[rgb(var(--color-text))] hover:underline"
            >
              {post.title}
            </button>
            {nationalFeaturedOn && (
              <span title="Genelde öne çıkan" className="flex shrink-0 items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
                <Star className="h-2.5 w-2.5 fill-current" /><span className="max-xl:sr-only">Genelde öne çıkan</span>
              </span>
            )}
            {localFeaturedOn && (
              <span title="Yerelde öne çıkan" className="flex shrink-0 items-center gap-0.5 rounded-full bg-[rgb(var(--color-surface))] px-1.5 py-0.5 text-[10px] font-bold text-[rgb(var(--color-text))]">
                <MapPin className="h-2.5 w-2.5 fill-current" /><span className="max-xl:sr-only">Yerelde öne çıkan</span>
              </span>
            )}
            {post.isBreaking && (
              <span className="flex shrink-0 items-center gap-0.5 rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700 dark:bg-red-900/30 dark:text-red-300">
                <Zap className="h-2.5 w-2.5 fill-current" />Son Dakika
              </span>
            )}
            {post.isDuplicate && (
              <span className="shrink-0 rounded-full bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-orange-700 dark:bg-orange-900/30 dark:text-orange-300">
                🔁 TEKRAR
              </span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[rgb(var(--color-muted))] 2xl:contents">
            <div className="contents 2xl:col-start-2 2xl:row-span-4 2xl:row-start-1 2xl:flex 2xl:min-w-0 2xl:flex-col 2xl:items-start 2xl:justify-center 2xl:gap-1">
            <InlineCategoryChanger
              postId={post.id}
              categoryId={post.categoryId ?? ''}
              citySlug={post.citySlug}
              onCategoryChange={onCategoryChange}
              disabled={busy}
            />
            <InlineCityChanger
              postId={post.id}
              citySlug={post.citySlug ?? post.city}
              districtSlug={(post as { districtSlug?: string | null }).districtSlug ?? null}
              countrySlug={(post as { countrySlug?: string | null }).countrySlug ?? null}
              onCityChange={onCityChange}
              disabled={busy}
            />
            </div>
            <div className="contents 2xl:col-start-1 2xl:mt-0.5 2xl:flex 2xl:flex-wrap 2xl:items-center 2xl:gap-x-1.5 2xl:gap-y-0.5">
            <span aria-hidden className="h-3 w-px bg-[rgb(var(--color-border))] 2xl:hidden" />
            <InlineFlagToggle
              active={nationalFeaturedOn}
              label="Genelde"
              title={nationalFeaturedOn ? 'Ana sayfa öne çıkanından kaldır' : 'Ana sayfada öne çıkan yap (otomatik Yayında)'}
              icon={Star}
              activeClass="border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-800 dark:bg-amber-900/40 dark:text-amber-200"
              onToggle={() => onFeaturedChange(post.id, !nationalFeaturedOn)}
              disabled={busy}
            />
            <InlineFlagToggle
              active={localFeaturedOn}
              label="Yerelde"
              title={localFeaturedOn ? 'Yerel sayfa öne çıkanından kaldır' : 'Bu ilin yerel sayfasında öne çıkan yap (il gerekli)'}
              icon={MapPin}
              activeClass="border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text))]"
              onToggle={() => onLocalFeaturedChange(post.id, !localFeaturedOn)}
              disabled={busy}
            />
            <InlineFlagToggle
              active={!!post.isBreaking}
              label="Son Dakika"
              title={post.isBreaking ? 'Son dakikayı kaldır' : 'Son dakika yap (ulusal: ana sayfa + /kategori/son-dakika; yerel/kıbrıs kendi sayfasında kalır)'}
              icon={Zap}
              activeClass="border-red-300 bg-red-100 text-red-800 dark:border-red-800 dark:bg-red-900/40 dark:text-red-200"
              onToggle={() => onBreakingChange(post.id, !post.isBreaking)}
              disabled={busy}
            />
            <span aria-hidden className="h-3 w-px bg-[rgb(var(--color-border))]" />
            {post.readingTimeMinutes && <span className="flex items-center gap-1" title="Okuma süresi"><Clock className="h-2.5 w-2.5" />{post.readingTimeMinutes} dk</span>}
            <span className="flex items-center gap-1 font-semibold tabular-nums text-[rgb(var(--color-text))]" title={`${formatCount(post.viewsCount ?? 0)} görüntülenme · oturum başına en fazla 1 sayım`}>
              <Eye className="h-2.5 w-2.5" />
              {formatCount(post.viewsCount ?? 0)}
              <span className="sr-only">görüntülenme</span>
            </span>
            <span className="whitespace-nowrap 2xl:hidden">{publishedAt}</span>
            {post.status === 'published' ? <ShareBadge share={share} fallbackShared={socialPublished || storyPublished} /> : null}
            </div>
          </div>
          {same && (
            <div className="2xl:col-start-1 mt-1 flex flex-wrap gap-1.5 text-[11px]">
              {same.sources.length > 1 && (
                <span title={same.sources.join(', ')} className="rounded-full bg-[rgb(var(--color-surface))] px-2 py-0.5 font-semibold text-[rgb(var(--color-text))]">
                  🔗 Aynı haber · {same.sources.length} kaynak
                </span>
              )}
              {same.published.length > 0 && (
                <a
                  href={`/admin/news/${same.published[0]!.newsId}/edit`}
                  target="_blank"
                  rel="noreferrer"
                  title={same.published.map((p) => `${p.source}: ${p.title}`).join('\n')}
                  className="rounded-full bg-orange-50 px-2 py-0.5 font-semibold text-orange-700 hover:underline dark:bg-orange-500/15 dark:text-orange-300"
                >
                  ⚠️ Yayında {same.published.length} kopya daha
                </a>
              )}
            </div>
          )}
          {post.isDuplicate && post.duplicateReason && (
            <p className="2xl:col-start-1 mt-0.5 line-clamp-1 text-[11px] text-orange-600 dark:text-orange-400">
              ⚠️ {post.duplicateReason}
            </p>
          )}
          {!post.isDuplicate && post.spot && (
            <p className="2xl:col-start-1 news-row-spot mt-0.5 line-clamp-1 text-[11px] italic text-[rgb(var(--color-muted))]">{post.spot}</p>
          )}
        </div>

        <span className="hidden w-[104px] shrink-0 text-right text-[11px] text-[rgb(var(--color-muted))] 2xl:block" title={publishedAtStr ? new Date(publishedAtStr).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' }) : undefined}>{publishedAt}</span>

        {/* Durum rozeti — sabit sütun, satırlar hizalı kalır */}
        <div className="hidden w-[84px] shrink-0 justify-end xl:flex">
          {badge ? (
            <span className={cn('whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold', badge.cls)}>{badge.label}</span>
          ) : null}
        </div>

        {/* Ana eylemler: bekleyende Onayla/Reddet, diğerlerinde Düzenle (+ Görüntüle); ikinciller ⋯ içinde */}
        <div className="flex shrink-0 flex-col items-end gap-1 xl:w-[248px] xl:flex-row xl:items-center xl:justify-end">
          {badge ? (
            <span className={cn('whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold xl:hidden', badge.cls)}>{badge.label}</span>
          ) : null}
          <div className="flex items-center gap-1">
            {canApprove && (
              <button onClick={() => onApprove(post)} disabled={busy}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[12px] font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
                {busy && !sharingMode ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                {post.needsReview ? 'İnceledim' : 'Onayla'}
              </button>
            )}
            {canReject && (
              <button onClick={() => onReject(post)} disabled={busy}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-300 px-2.5 text-[12px] font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-500/40 dark:text-red-300 dark:hover:bg-red-500/10">
                <XCircle className="h-3.5 w-3.5" />Reddet
              </button>
            )}
            {canApprove ? (
              <button onClick={() => onEdit(post)} className={iconBtn} title="Düzenle" aria-label="Düzenle">
                <Pencil className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button onClick={() => onEdit(post)}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[rgb(var(--color-border))] px-2.5 text-[12px] font-bold text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]"
                title="Düzenle">
                <Pencil className="h-3.5 w-3.5" />Düzenle
              </button>
            )}
            {post.status === 'published' && (
              <a href={ROUTES.NEWS_DETAIL(post.slug || post.id)} target="_blank" rel="noopener noreferrer"
                className={iconBtn} title="Sitede görüntüle" aria-label="Görüntüle">
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={toggleTools}
              aria-expanded={showTools}
              aria-label="Paylaş ve araçlar"
              title="Paylaş ve araçlar — Hikâye, Post, Reels, Kart, AI, SEO, Sil"
              className={cn(
                'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
                showTools
                  ? 'border-[rgb(var(--admin-sidebar))] bg-[rgb(var(--admin-sidebar))] text-white dark:border-[rgb(var(--color-text))] dark:bg-[rgb(var(--color-text))] dark:text-[rgb(var(--color-card))]'
                  : 'border-[rgb(var(--color-border))] text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]'
              )}
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Satır içi ayrıntı — listede zaten okunmuş alanlar; açılması ek veri okumaz */}
      {expanded ? (
        <div data-news-detail className="grid gap-x-8 gap-y-2 px-4 pb-3 pl-[126px] text-[12px] max-md:pl-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-1.5">
            <p className="leading-relaxed text-[rgb(var(--color-text))]">{post.spot || post.summary || 'Bu haberin özeti yok.'}</p>
            {post.tags?.length ? <p className="text-[rgb(var(--color-muted))]">Etiketler: {post.tags.slice(0, 12).join(', ')}</p> : null}
          </div>
          <dl className="grid grid-cols-[90px_minmax(0,1fr)] gap-x-3 gap-y-1 self-start">
            {([
              ['Kaynak', post.sourceLabel || post.source || 'Belirtilmemiş'],
              ['Yayın', post.publishedAt ? new Date(post.publishedAt).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' }) : 'Yayınlanmadı'],
              ['Kayıt', post.createdAt ? new Date(post.createdAt).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' }) : '—'],
              ['Kimlik', post.id],
            ] as const).map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-[rgb(var(--color-muted))]">{k}</dt>
                <dd className="min-w-0 break-words font-medium text-[rgb(var(--color-text))]">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}

      {/* ⋯ Paylaş ve araçlar — satırın altında açılan panel (popover'lar düğmelerine bağlı kalır) */}
      {showTools ? (
        <div className="flex flex-wrap items-center gap-1 px-4 pb-2.5 pl-[126px]">
          <span className="mr-1 text-[10px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]">Paylaş ve araçlar</span>
            {/* Hikâye — popover ile platform seçimi */}
          <div className="relative">
            <button
              type="button"
              ref={storyBtnRef}
              onClick={() => setPopoverMode(popoverMode === 'story' ? null : 'story')}
              disabled={!canShare || busy}
              title={canShare ? (storyPublished ? 'Hikâye yeniden paylaş (IG/FB)' : 'Hikâye paylaş (IG/FB)') : 'Görsel yok — paylaşım için kapak gerekli'}
              className={cn(
                'flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-40',
                storyPublished
                  ? 'border-[rgb(var(--color-border))] text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]'
                  : 'border-[rgb(var(--color-border))] text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]'
              )}
            >
              {sharingMode === 'story' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Smartphone className="h-3 w-3" />}
              Hikâye
              <ChevronDown className="h-2.5 w-2.5 opacity-50" />
            </button>
            {popoverMode === 'story' && (
              <SocialSharePopover
                anchorRef={storyBtnRef}
                newsId={post.id}
                newsTitle={post.title ?? ''}
                mode="story"
                onClose={() => setPopoverMode(null)}
              />
            )}
          </div>

          {/* Post — popover ile platform seçimi */}
          <div className="relative">
            <button
              type="button"
              ref={postBtnRef}
              onClick={() => setPopoverMode(popoverMode === 'post' ? null : 'post')}
              disabled={!canShare || busy}
              title={canShare ? (socialPublished ? 'Post yeniden paylaş (FB/IG/Th/X)' : 'Post paylaş (FB/IG/Th/X)') : 'Görsel yok — paylaşım için kapak gerekli'}
              className={cn(
                'flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-40',
                socialPublished
                  ? 'border-[rgb(var(--color-border))] text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]'
                  : 'border-[rgb(var(--color-border))] text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]'
              )}
            >
              {sharingMode === 'post' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Share2 className="h-3 w-3" />}
              Post
              <ChevronDown className="h-2.5 w-2.5 opacity-50" />
            </button>
            {popoverMode === 'post' && (
              <SocialSharePopover
                anchorRef={postBtnRef}
                newsId={post.id}
                newsTitle={post.title ?? ''}
                mode="post"
                onClose={() => setPopoverMode(null)}
              />
            )}
          </div>

          {/* Reels / video hikâye — haber videosu (görsel şart değil; hak yoksa marka arka planı) */}
          {post.status === 'published' && (
            <div className="relative">
              <button
                type="button"
                ref={reelBtnRef}
                onClick={() => {
                  setPopoverMode(null)
                  setShowReelGallery(true)
                }}
                disabled={busy}
                title="Şablon seç, haberden Reels / video hikâye üret ve paylaş"
                className="flex items-center gap-1 rounded-lg border border-[rgb(var(--color-border))] px-2.5 py-1.5 text-[11px] font-bold text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))] disabled:opacity-40"
              >
                <Clapperboard className="h-3 w-3" />
                Reels
              </button>
              {showReelGallery && <ReelTemplateGallery news={galleryNewsOf(post)} onClose={() => setShowReelGallery(false)} />}
            </div>
          )}

          {/* Şablona gönder — haberden kart (sağlık seti, doğru-yanlış, skor, hava, vefat, rakam, manşet…) */}
          <button
            type="button"
            onClick={() => setShowCards(true)}
            disabled={busy}
            title="Haberi kart şablonuna gönder (önizle, düzelt, paylaş)"
            className="flex items-center gap-1 rounded-lg border border-[rgb(var(--color-border))] px-2.5 py-1.5 text-[11px] font-bold text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))] disabled:opacity-40"
          >
            <LayoutTemplate className="h-3 w-3" />
            Kart
          </button>
          {showCards ? <NewsCardPanel newsId={post.id} onClose={() => setShowCards(false)} /> : null}

          <button onClick={() => { setShowAi(v => !v); setShowSeo(false); setExpanded(false) }}
            className={cn('flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-all',
              showAi ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand))] text-white' : 'border-[rgb(var(--color-border))] text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]')}>
            <Wand2 className="h-3 w-3" />AI
          </button>
          <button onClick={() => { setShowSeo(v => !v); setShowAi(false); setExpanded(false) }}
            className={cn('flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold',
              showSeo ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand))] text-white' : 'border-[rgb(var(--color-border))] text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]')}>
            <BarChart3 className="h-3 w-3" />SEO
          </button>
          <button
            onClick={() => { setShowDeleteConfirm(v => !v); setClusterData(null) }}
            disabled={busy}
            className={cn(
              'flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors',
              showDeleteConfirm
                ? 'border-red-400 bg-red-600 text-white'
                : 'border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950/20'
            )}
            title="Sil / Tekrar Haber">
            <Trash2 className="h-3 w-3" />Sil
          </button>
        </div>
      ) : null}

      {/* AI Toolbar */}
      {showAi && <AiToolbar post={post} onClose={() => setShowAi(false)} />}
      {/* SEO Preview */}
      {showSeo && <SeoPreview post={post} />}

      {/* ── Sil / Tekrar Haber Onay Paneli ── */}
      {showDeleteConfirm && (
        <div className="border-t border-red-100 bg-red-50/60 px-4 py-3 dark:border-red-900/40 dark:bg-red-950/20">
          {!clusterData ? (
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold text-red-700 dark:text-red-300">
                Bu haberi ne yapalım?
              </p>
              <button
                onClick={() => { setShowDeleteConfirm(false); onRemove(post.id) }}
                className="flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-red-700"
              >
                <Trash2 className="h-3 w-3" /> Sil
              </button>
              <button
                onClick={async () => {
                  setClusterLoading(true)
                  try {
                    const token = (await auth.currentUser?.getIdToken()) ?? ''
                    const res = await fetch(
                      `/api/admin/crawler/articles/cluster?title=${encodeURIComponent(post.title ?? '')}`,
                      { headers: { Authorization: `Bearer ${token}` } }
                    )
                    if (!res.ok) throw new Error('cluster')
                    const data = await res.json() as ClusterInfo
                    setClusterData(data)
                  } catch {
                    // Okunamadı ≠ «benzer haber yok»: silme kararı yanlış bilgiyle verilmesin.
                    toast.error('Benzer haberler okunamadı, tekrar deneyin')
                  } finally {
                    setClusterLoading(false)
                  }
                }}
                disabled={clusterLoading}
                className="flex items-center gap-1 rounded-lg border border-orange-300 bg-orange-50 px-3 py-1.5 text-[11px] font-bold text-orange-700 hover:bg-orange-100 dark:border-orange-800 dark:bg-orange-950/30 dark:text-orange-300 disabled:opacity-60"
              >
                {clusterLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <span>🔁</span>}
                Tekrar Haber — Kaç kaynak var?
              </button>
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="rounded-lg border border-[rgb(var(--color-border))] px-2.5 py-1.5 text-[11px] font-bold text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))]"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            /* Cluster Bilgi Paneli */
            <div className="space-y-2">
              <div className="flex flex-wrap items-start gap-3">
                {/* Önem skoru */}
                <div className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 dark:border-orange-800 dark:bg-orange-950/30">
                  <p className="text-[9px] font-bold uppercase tracking-wide text-orange-500">Kaynak Sayısı</p>
                  <p className="text-xl font-black text-orange-700 dark:text-orange-300">
                    {clusterData.cluster?.uniqueSourceCount ?? clusterData.totalMatches}
                  </p>
                </div>
                <div className="rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-3 py-2">
                  <p className="text-[9px] font-bold uppercase tracking-wide text-[rgb(var(--color-text))]">Önem Skoru</p>
                  <p className="text-xl font-black text-[rgb(var(--color-text))]">
                    {clusterData.cluster?.importanceScore ?? '—'}
                  </p>
                </div>
                <div className="rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-3 py-2">
                  <p className="text-[9px] font-bold uppercase tracking-wide text-[rgb(var(--color-text))]">Ulusal Önem</p>
                  <p className="text-xl font-black text-[rgb(var(--color-text))]">
                    {clusterData.cluster?.nationalImportance ?? '—'}
                  </p>
                </div>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 dark:border-emerald-800 dark:bg-emerald-950/30">
                  <p className="text-[9px] font-bold uppercase tracking-wide text-emerald-500">Toplam Makale</p>
                  <p className="text-xl font-black text-emerald-700 dark:text-emerald-300">
                    {clusterData.cluster?.articleCount ?? clusterData.totalMatches}
                  </p>
                </div>
              </div>

              {/* Kaynak listesi */}
              {clusterData.titleMatches.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {clusterData.titleMatches.slice(0, 8).map(m => (
                    <span key={m.id} className="rounded-full bg-[rgb(var(--color-surface))] border border-[rgb(var(--color-border))] px-2 py-0.5 text-[10px] font-medium text-[rgb(var(--color-muted))]">
                      {m.sourceName}
                    </span>
                  ))}
                  {clusterData.titleMatches.length > 8 && (
                    <span className="text-[10px] text-[rgb(var(--color-muted))]">+{clusterData.titleMatches.length - 8} daha</span>
                  )}
                </div>
              )}

              {clusterData.totalMatches === 0 && !clusterData.found && (
                <p className="text-[11px] text-[rgb(var(--color-muted))]">Son 72 saatte ham makale bulunamadı — bu haber tek kaynak olabilir.</p>
              )}

              {/* Eylem butonları */}
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  onClick={() => { setShowDeleteConfirm(false); onMarkDuplicate(post) }}
                  className="flex items-center gap-1 rounded-lg bg-[rgb(var(--color-brand))] px-3 py-1.5 text-[11px] font-bold text-white hover:brightness-110"
                >
                  🔁 Tekrar Haber Olarak İşaretle
                </button>
                <button
                  onClick={() => { setShowDeleteConfirm(false); onRemove(post.id) }}
                  className="flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-red-700"
                >
                  <Trash2 className="h-3 w-3" /> Yine de Sil
                </button>
                <button
                  onClick={() => { setShowDeleteConfirm(false); setClusterData(null) }}
                  className="rounded-lg border border-[rgb(var(--color-border))] px-2.5 py-1.5 text-[11px] font-bold text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))]"
                >
                  Vazgeç
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── Pagination Bar ─────────────────────────────────────────────────────────
function PaginationBar({
  currentPage,
  knownPages,
  hasNext,
  loading,
  onPage,
}: {
  currentPage: number
  knownPages: number
  hasNext: boolean
  loading: boolean
  onPage: (p: number) => void
}) {
  const totalKnown = knownPages
  // Build visible page numbers around currentPage
  const pages: (number | '…')[] = []
  if (totalKnown <= 7) {
    for (let i = 0; i < totalKnown; i++) pages.push(i)
  } else {
    pages.push(0)
    if (currentPage > 2) pages.push('…')
    for (let i = Math.max(1, currentPage - 1); i <= Math.min(totalKnown - 2, currentPage + 1); i++) {
      pages.push(i)
    }
    if (currentPage < totalKnown - 3) pages.push('…')
    pages.push(totalKnown - 1)
  }
  if (hasNext) pages.push('…')

  return (
    <div className="flex items-center justify-center gap-1 py-2">
      <button
        onClick={() => onPage(currentPage - 1)}
        disabled={currentPage === 0 || loading}
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))] disabled:opacity-40"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>

      {pages.map((p, i) =>
        p === '…' ? (
          <span key={`ellipsis-${i}`} className="flex h-8 w-8 items-center justify-center text-sm text-[rgb(var(--color-muted))]">…</span>
        ) : (
          <button
            key={p}
            onClick={() => onPage(p as number)}
            disabled={loading}
            className={cn(
              'flex h-8 w-8 items-center justify-center rounded-lg text-sm font-semibold transition-all',
              p === currentPage
                ? 'bg-[rgb(var(--color-brand))] text-white shadow'
                : 'border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))]'
            )}
          >
            {(p as number) + 1}
          </button>
        )
      )}

      <button
        onClick={() => onPage(currentPage + 1)}
        disabled={!hasNext || loading}
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] text-[rgb(var(--color-muted))] hover:bg-[rgb(var(--color-surface))] disabled:opacity-40"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  )
}

// ── Main Page ──────────────────────────────────────────────────────────────

export default function AdminNewsPage() {
  const isMobile = useIsMobileAdminViewport()

  if (isMobile === null) {
    return <div className="p-4 text-sm text-[rgb(var(--color-muted))]">Yükleniyor…</div>
  }

  if (isMobile) {
    return (
      <Suspense fallback={<div className="p-4 text-sm text-[rgb(var(--color-muted))]">Yükleniyor…</div>}>
        <MobileContent />
      </Suspense>
    )
  }

  return (
    <Suspense fallback={<div className="p-4 text-sm text-[rgb(var(--color-muted))]">Yükleniyor…</div>}>
      <AdminNewsDesktopPage />
    </Suspense>
  )
}

const YEREL_CATEGORY_ID = 'yerel-haber'

/** Kategori filtresi: bütün ana ve alt kategoriler, gruplu ve girintili (bir kez hesaplanır). */
const CATEGORY_FILTER_GROUPS = adminCategoryFilterGroups()

function hydrateAdminNewsCategory(param: string): { parent: string; sub: string } {
  if (!param) return { parent: '', sub: '' }
  if (param.startsWith('yerel-') && param !== YEREL_CATEGORY_ID) {
    return { parent: YEREL_CATEGORY_ID, sub: param }
  }
  if (isNationalSporCategory(param) && param !== SPOR_CATEGORY_ID) {
    return { parent: SPOR_CATEGORY_ID, sub: param }
  }
  // Diğer alt kategoriler (ör. yasam → astroloji, kibris-haberleri → kibris-asayis): kök + alt
  const root = categoryRootOf(param)
  if (root !== param) return { parent: root, sub: param }
  return { parent: param, sub: '' }
}

/** Resolve a post's city/citySlug to a canonical province slug (ilçe → il). */
function postProvinceSlug(post: AdminNewsItem): string | null {
  const raw = post.citySlug?.trim() || post.city?.trim() || ''
  if (!raw) return null
  const slug = normalizeCitySlug(raw)
  return slug || null
}

/** Yerel spor chip id — ulusal branş + il haberleri ilgili yerel branşa düşer. */
function postYerelSportChipId(post: AdminNewsItem): string | null {
  const id = post.categoryId?.trim().toLowerCase() ?? ''
  if (isYerelSporCategory(id)) return id
  if (!postProvinceSlug(post) || !isNationalSporCategory(id)) return null
  if (id === SPOR_CATEGORY_ID) return 'yerel-spor'
  return mapNationalCategoryToYerelSubcategory(id) ?? 'yerel-spor'
}

function AdminNewsDesktopPage() {
  const { can, user, loading: authLoading } = useCmsAuth()
  const router = useRouter()
  const searchParams = useSearchParams()
  // HAM HABERLER sekmesi: ayrı bölüme gitmeden kaynaklardan gelen haberler bu sayfada
  const rawTab = searchParams.get('filter') === 'raw'
  const rawTabRef = useRef(rawTab)
  rawTabRef.current = rawTab
  const categoryParam = searchParams.get('category') ?? ''
  const filterParam = searchParams.get('filter') ?? ''
  const qParam = searchParams.get('q') ?? ''
  const initialFilter: AdminNewsFilter =
    filterParam === 'published' ||
    filterParam === 'pending' ||
    filterParam === 'review' ||
    filterParam === 'duplicate' ||
    filterParam === 'draft' ||
    filterParam === 'removed' ||
    filterParam === 'featured' ||
    filterParam === 'local-featured'
      ? filterParam
      : 'all'
  const [filter, setFilter] = useState<AdminNewsFilter>(initialFilter)
  // Local category state — Link soft-nav was freezing pills after the first click.
  // Drive the UI like status filters; keep the URL in sync via replace.
  const [categoryFilter, setCategoryFilter] = useState(
    hydrateAdminNewsCategory(categoryParam).parent,
  )
  const [subcategoryFilter, setSubcategoryFilter] = useState(
    hydrateAdminNewsCategory(categoryParam).sub,
  )
  const [cityFilter, setCityFilter] = useState(() => pickOption(searchParams.get('il'), PROVINCE_SLUGS, ''))
  const pendingCategoryRef = useRef<string | null>(null)
  const cachedCitiesRef = useRef<{ slug: string; name: string; count: number }[]>([])
  const cachedSubCountsRef = useRef<{ parent: string; counts: Map<string, number> } | null>(null)

  useEffect(() => {
    // Ignore out-of-order URL updates while a user-driven category change is in flight.
    if (pendingCategoryRef.current !== null) {
      if (categoryParam === pendingCategoryRef.current) {
        pendingCategoryRef.current = null
      }
      return
    }
    const hydrated = hydrateAdminNewsCategory(categoryParam)
    setCategoryFilter(hydrated.parent)
    setSubcategoryFilter(hydrated.sub)
  }, [categoryParam])

  // İl filtresi yalnızca Yerel kategorisinde anlamlı; çıkınca temizle.
  // Spor alt branş filtresi (futbol, basketbol, …) korunur.
  useEffect(() => {
    if (categoryFilter !== YEREL_CATEGORY_ID) {
      if (cityFilter) setCityFilter('')
      cachedCitiesRef.current = []
    }
    // Alt kategori yalnız seçili ana kategorinin ağacında değilse temizlenir
    if (subcategoryFilter && categoryFilter && categoryRootOf(subcategoryFilter) !== categoryFilter && categoryFilter !== YEREL_CATEGORY_ID) {
      setSubcategoryFilter('')
    }
  }, [categoryFilter, cityFilter, subcategoryFilter])

  useEffect(() => {
    const fp = searchParams.get('filter') ?? ''
    if (fp === 'published' || fp === 'pending' || fp === 'review' || fp === 'duplicate' || fp === 'draft' || fp === 'removed' || fp === 'featured' || fp === 'local-featured') {
      setFilter(fp)
    } else if (!fp) {
      setFilter('all')
    }
  }, [searchParams])
  const [search, setSearch] = useState(qParam)
  // URL'ye yazılacak arama metni (yazarken gecikmeli güncellenir) ve en son yazdığımız değer:
  // kendi yazdığımız `q` geri okunup o sırada yazılmakta olan metni ezmesin.
  const [urlSearch, setUrlSearch] = useState(qParam.trim())
  const writtenQRef = useRef(qParam.trim())
  // Yazımımız URL'ye oturana dek eski `q`: bu arada eski URL'den kurulan bir yönlendirme onu geri getirirse yok sayılır.
  const staleQRef = useRef<string | null>(null)
  const sortParam = searchParams.get('sort')
  const [sortBy, setSortBy] = useState<AdminNewsSort>(sortParam === 'views' ? 'views' : 'date')

  useEffect(() => {
    const q = searchParams.get('q') ?? ''
    if (q.trim() === writtenQRef.current) {
      staleQRef.current = null
    } else if (q && q.trim() !== staleQRef.current) {
      // dışarıdan gelen arama (bağlantı, komut paleti): metin kutusu ve URL durumu ona uyar
      writtenQRef.current = q.trim()
      setUrlSearch(q.trim())
      if (q !== search) setSearch(q)
    }
    const s = searchParams.get('sort')
    if (s === 'views' || s === 'date') setSortBy(s)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hydrate from URL only when params change
  }, [searchParams])
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [posts, setPosts] = useState<AdminNewsItem[]>([])
  const [sameStory, setSameStory] = useState<Record<string, SameStoryRowInfo>>({})
  const [shareStatus, setShareStatus] = useState<Record<string, ShareStatus>>({})
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [bulkLoading, setBulkLoading] = useState(false)
  const [confirmBulkRemove, setConfirmBulkRemove] = useState(false)
  const [editingPost, setEditingPost] = useState<AdminNewsItem | null>(null)
  // E1: görünüm (düzeltilecekler / aynı haber), öneriler, ayarlar, kısayol odağı
  const [deskView, setDeskView] = useState<DeskView>(() => deskViewFromParam(searchParams.get('gorunum')))
  const [deskSettings, setDeskSettings] = useDeskSettings()
  const [ignoredSug, ignoreSug] = useIgnoredSuggestions()
  const [suggestions, setSuggestions] = useState<Record<string, DeskSuggestion>>({})
  const [focusIdx, setFocusIdx] = useState(-1)
  const searchInputRef = useRef<HTMLInputElement>(null)

  // Arama, il ve görünüm → URL (`q`, `il`, `gorunum`); yenilemede ve paylaşılan bağlantıda aynı liste açılır.
  // Sekme / kategori / sıralama değişimi yoldayken (URL henüz durumu yansıtmıyorken) yazılmaz: araya giren
  // yazım bekleyen yönlendirmeyi iptal ederdi. URL yerine oturunca bu etki yeniden çalışır.
  useEffect(() => {
    if (rawTab) return
    const urlFilter = searchParams.get('filter') ?? ''
    const settled =
      pendingCategoryRef.current === null &&
      (URL_STATUS_FILTERS.includes(urlFilter) ? urlFilter : 'all') === filter &&
      (searchParams.get('sort') === 'views' ? 'views' : 'date') === sortBy
    if (!settled) return
    const current = searchParams.toString()
    const next = patchQuery(current, { q: urlSearch, il: cityFilter, gorunum: DESK_VIEW_PARAM[deskView] })
    if (next === current) return
    staleQRef.current = (searchParams.get('q') ?? '').trim()
    writtenQRef.current = urlSearch
    try {
      window.history.replaceState(null, '', next ? `${ROUTES.ADMIN.NEWS}?${next}` : ROUTES.ADMIN.NEWS)
    } catch {
      // adres çubuğu güncellenemedi; liste yine çalışır
    }
  }, [urlSearch, cityFilter, deskView, searchParams, filter, sortBy, rawTab])

  // Pagination — cursor per page stored in a ref (no re-render on update)
  const pageCursorsRef = useRef<(QueryDocumentSnapshot | null)[]>([null])
  const [currentPage, setCurrentPage] = useState(0)
  const [knownPages, setKnownPages] = useState(1)
  const [hasNext, setHasNext] = useState(false)

  // Keep a ref so `load` always reads the latest category without being recreated
  const categoryFilterRef = useRef(categoryFilter)
  categoryFilterRef.current = categoryFilter

  const cityFilterRef = useRef(cityFilter)
  cityFilterRef.current = cityFilter

  const subcategoryFilterRef = useRef(subcategoryFilter)
  subcategoryFilterRef.current = subcategoryFilter

  const sortByRef = useRef(sortBy)
  sortByRef.current = sortBy

  const pageKeyRef = useRef('')
  pageKeyRef.current = [filter, categoryFilter, cityFilter, subcategoryFilter, sortBy].join('|')
  const firstPageRef = useRef(true)

  // Generation counter — discard stale in-flight loads when category/filter changes mid-fetch
  const loadGenRef = useRef(0)
  // UI-OS-1: liste okunamadıysa (hata ya da sunucuya ulaşılamadı) «haber bulunamadı» denmez
  const [listIssue, setListIssue] = useState<null | 'error' | 'offline'>(null)
  // UI-OS-1: yapışık sekme çubuğunun yüksekliği → filtre satırı onun hemen altına yapışır
  const newsTabsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = newsTabsRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const root = document.documentElement
    const apply = () => root.style.setProperty('--news-tabs-h', `${Math.round(el.getBoundingClientRect().height)}px`)
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(el)
    return () => {
      ro.disconnect()
      root.style.removeProperty('--news-tabs-h')
    }
  }, [])

  const syncCategoryToUrl = useCallback((nextCategory: string) => {
    const params = new URLSearchParams(searchParams.toString())
    if (nextCategory) params.set('category', nextCategory)
    else params.delete('category')
    const qs = params.toString()
    router.replace(qs ? `${ROUTES.ADMIN.NEWS}?${qs}` : ROUTES.ADMIN.NEWS, { scroll: false })
  }, [router, searchParams])

  const selectCategory = useCallback((nextCategory: string) => {
    const sameMain = nextCategory === categoryFilterRef.current
    if (sameMain && !subcategoryFilterRef.current && nextCategory !== YEREL_CATEGORY_ID) return
    if (sameMain && !subcategoryFilterRef.current && nextCategory === YEREL_CATEGORY_ID) return
    pendingCategoryRef.current = nextCategory
    if (nextCategory !== YEREL_CATEGORY_ID) {
      setCityFilter('')
    }
    setSubcategoryFilter('')
    setCategoryFilter(nextCategory)
    syncCategoryToUrl(nextCategory)
  }, [syncCategoryToUrl])

  /** Açılır listeden herhangi bir kategori: ana kategori → ağacıyla, alt kategori → yalnız o kategori. */
  const selectAnyCategory = useCallback((id: string) => {
    if (!id) return selectCategory('')
    const root = categoryRootOf(id)
    if (root === id) return selectCategory(id)
    pendingCategoryRef.current = id
    if (root !== YEREL_CATEGORY_ID) setCityFilter('')
    setCategoryFilter(root)
    setSubcategoryFilter(id)
    syncCategoryToUrl(id)
  }, [selectCategory, syncCategoryToUrl])

  const selectSubcategory = useCallback((subId: string) => {
    const parent = categoryFilterRef.current || YEREL_CATEGORY_ID
    const next = subId === subcategoryFilterRef.current ? '' : subId
    setSubcategoryFilter(next)
    pendingCategoryRef.current = next || parent
    syncCategoryToUrl(next || parent)
  }, [syncCategoryToUrl])

  const load = useCallback(async (page: number, searchOverride?: string) => {
    if (rawTabRef.current) return
    const myGen = ++loadGenRef.current
    setLoading(true)
    const searchTerm = searchOverride !== undefined ? searchOverride : search
    try {
      const cursor = pageCursorsRef.current[page] ?? undefined
      // İl chip seçiliyken citySlug otoriterdir — Yerel (veya başka) kategori
      // Enerji / Çevre gibi citySlug'lı ulusal konuları gizlemesin.
      // Arama da kategori filtresini kaldırır (tüm arşivde arar).
      const citySlugFilter = searchTerm.trim() ? undefined : cityFilterRef.current || undefined
      const subFilter = subcategoryFilterRef.current || undefined
      const rawCat = categoryFilterRef.current || undefined
      const yerelSportSub = Boolean(subFilter && isYerelSporCategory(subFilter))
      // Yerel parent → geniş ağaç (yerel-*); spor branşı seçiliyse dual-feed (il + ulusal) dahil.
      const expandYerelTree =
        rawCat === YEREL_CATEGORY_ID && !citySlugFilter && (!subFilter || yerelSportSub)
      const expandSporTree = rawCat === SPOR_CATEGORY_ID && !subFilter
      // Alt kategorisi olan diğer kategoriler (ana kategori ya da alt kategorisi olan alt kategori seçiliyse) → ağaç
      const treeRoot = subFilter && !yerelSportSub ? subFilter : !subFilter ? rawCat : undefined
      const expandGenericTree =
        !!treeRoot && !citySlugFilter && treeRoot !== YEREL_CATEGORY_ID && treeRoot !== SPOR_CATEGORY_ID && !treeRoot.startsWith('yerel-') && hasSubcategories(treeRoot)
      const catFilter =
        searchTerm.trim() || citySlugFilter
          ? undefined
          : expandGenericTree
            ? undefined
            : subFilter && !yerelSportSub
              ? subFilter
              : expandYerelTree || expandSporTree
                ? undefined
                : rawCat
      const sort = sortByRef.current
      const bulkLimit =
        filter === 'duplicate' ||
        filter === 'featured' ||
        filter === 'local-featured' ||
        searchTerm.trim() ||
        citySlugFilter ||
        sort === 'views' ||
        expandYerelTree ||
        expandSporTree ||
        expandGenericTree
          ? 500
          : undefined
      const tagTerm =
        searchTerm.trim() ||
        (citySlugFilter && page === 0 ? getCityCategoryName(citySlugFilter) : '')
      const [result, tagResults] = await Promise.all([
        adminNewsService.list(filter, cursor, catFilter, bulkLimit, citySlugFilter, sort),
        tagTerm && filter !== 'duplicate'
          ? adminNewsService.searchByTag(tagTerm)
          : Promise.resolve([]),
      ])
      if (myGen !== loadGenRef.current) return
      setListIssue(result.fromCache && result.posts.length === 0 ? 'offline' : null)
      // Tag sorgusu sonuçlarını merge et — 500 limitinin dışındaki eski haberler de görünsün
      const seen = new Set(result.posts.map(p => p.id))
      const merged = [...result.posts]
      for (const p of tagResults) {
        if (!seen.has(p.id)) { seen.add(p.id); merged.push(p) }
      }
      // Tekrar → isDuplicate/tekrarlayan; Onay Bekliyor → tekrarları dışla
      let filtered =
        filter === 'duplicate'
          ? merged.filter((p) => p.isDuplicate === true || p.categoryId === 'tekrarlayan')
          : filter === 'pending'
            ? merged.filter((p) => p.isDuplicate !== true && p.categoryId !== 'tekrarlayan')
            : merged
      if (expandYerelTree) {
        filtered = filtered.filter(
          (p) => isYerelCategoryTree(p.categoryId) || Boolean(p.citySlug?.trim() || p.city?.trim()),
        )
      }
      if (expandSporTree) {
        const family = new Set(getNationalSporFamilyIds())
        filtered = filtered.filter((p) => family.has(p.categoryId))
      }
      if (expandGenericTree && treeRoot && !searchTerm.trim()) {
        const family = new Set(categoryFamily(treeRoot))
        filtered = filtered.filter((p) => family.has(p.categoryId))
      }
      if (yerelSportSub && subFilter) {
        filtered = filtered.filter((p) => postYerelSportChipId(p) === subFilter)
      }
      if (sort === 'views') {
        filtered = [...filtered].sort((a, b) => (b.viewsCount ?? 0) - (a.viewsCount ?? 0))
      }
      setPosts(filtered)
      setCurrentPage(page)
      // Bulk (arama / il / görüntülenme / yerel ağaç) tek sayfada toplanır
      const effectiveHasMore =
        !searchTerm.trim() &&
        !citySlugFilter &&
        !expandYerelTree &&
        !expandSporTree &&
        !expandGenericTree &&
        sort !== 'views' &&
        result.hasMore &&
        filtered.length > 0
      setHasNext(effectiveHasMore)
      if (effectiveHasMore && result.lastDoc && !pageCursorsRef.current[page + 1]) {
        pageCursorsRef.current[page + 1] = result.lastDoc
        setKnownPages(prev => Math.max(prev, page + 2))
      }
      if (filtered.length === 0) {
        setKnownPages(page + 1)
      }
      setSelected(new Set())
      lastNewsPage = searchTerm.trim() ? null : { key: pageKeyRef.current, page, cursors: pageCursorsRef.current, at: Date.now() }
    } catch (err) {
      if (myGen !== loadGenRef.current) return
      console.error('[admin/news] load error:', err)
      setListIssue('error')
      toast.error('Haberler yüklenemedi')
    } finally {
      if (myGen === loadGenRef.current) setLoading(false)
    }
  }, [filter, search])

  useEffect(() => {
    if (authLoading) return
    // Reset pagination on filter, category, city, or sort change. Listeye geri dönüldüyse kalınan sayfa açılır.
    const back = firstPageRef.current && !search.trim() ? recallPage(lastNewsPage, pageKeyRef.current, Date.now()) : null
    pageCursorsRef.current = back ? [...back.cursors] : [null]
    setCurrentPage(back?.page ?? 0)
    setKnownPages(back?.cursors.length ?? 1)
    setHasNext(false)
    const tid = setTimeout(() => {
      firstPageRef.current = false
      void load(back?.page ?? 0)
    }, 0)
    return () => clearTimeout(tid)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, categoryFilter, cityFilter, subcategoryFilter, sortBy, authLoading])

  const handleApprove = async (post: AdminNewsItem) => {
    setActionLoading(post.id)
    try {
      await adminNewsService.approve(post.id, post.adminSource)
      toast.success('Haber onaylandı')
      setPosts(prev => prev.filter(p => p.id !== post.id))
      notifyNewsCountsChanged()
      logEditorialAction({
        action: 'approve',
        entityId: post.id,
        entityTitle: post.title,
        entityType: post.adminSource === 'newsDrafts' ? 'firestore_draft' : 'firestore_news',
        previousState: post.status,
        newState: 'published',
      })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Onaylama başarısız')
    } finally {
      setActionLoading(null)
    }
  }

  const handleReject = async (post: AdminNewsItem) => {
    setActionLoading(post.id)
    try {
      await adminNewsService.reject(post.id, post.adminSource)
      toast.success('Haber reddedildi')
      setPosts(prev => prev.filter(p => p.id !== post.id))
      notifyNewsCountsChanged()
      logEditorialAction({
        action: 'reject',
        entityId: post.id,
        entityTitle: post.title,
        entityType: post.adminSource === 'newsDrafts' ? 'firestore_draft' : 'firestore_news',
        previousState: post.status,
        newState: 'draft',
      })
    } catch { toast.error('Reddetme başarısız') }
    finally { setActionLoading(null) }
  }

  const handleRemove = async (id: string) => {
    setActionLoading(id)
    const post = posts.find(p => p.id === id)
    try {
      const source = post?.adminSource
      if (source === 'newsQueue') {
        await adminNewsService.remove(id, undefined, 'newsQueue')
        toast.success('Kuyruktan kaldırıldı')
      } else if (post?.status === 'draft' || post?.status === 'archived') {
        await adminNewsService.permanentDelete(id)
        toast.success('Kalıcı olarak silindi')
      } else {
        await adminNewsService.remove(id)
        toast.success('Haber kaldırıldı')
      }
      setPosts(prev => prev.filter(p => p.id !== id))
      notifyNewsCountsChanged()
      if (post) {
        logEditorialAction({
          action: 'delete',
          entityId: id,
          entityTitle: post.title,
          entityType: post.adminSource === 'newsDrafts' ? 'firestore_draft' : 'firestore_news',
          previousState: post.status,
          newState: 'deleted',
        })
      }
    } catch { toast.error('Kaldırma başarısız') }
    finally { setActionLoading(null) }
  }

  const handlePurgeAllArchived = async () => {
    const archived = posts.filter(p => p.status === 'archived' || p.status === 'banned')
    if (!archived.length) { toast('Silinecek arşiv yok'); return }
    if (!confirmBulkRemove) {
      setSelected(new Set(archived.map(p => p.id)))
      setConfirmBulkRemove(true)
      return
    }
    setConfirmBulkRemove(false)
    setBulkLoading(true)
    await Promise.allSettled(archived.map(p => adminNewsService.permanentDelete(p.id)))
    toast.success(`${archived.length} arşiv kalıcı olarak silindi`)
    setPosts(prev => prev.filter(p => p.status !== 'archived' && p.status !== 'banned'))
    setSelected(new Set())
    setBulkLoading(false)
  }

  const handleBulkApprove = async () => {
    // Taslak + onay bekleyen: tekil "Onayla" ile aynı sunucu uç noktası — ARKA PLANDA (Üretimler paneli bildirir)
    const eligible = posts.filter(
      p => selected.has(p.id) && (p.status === 'pending' || p.status === 'draft' || p.needsReview)
    )
    if (!eligible.length) { toast('Seçili onaylanacak haber yok'); return }
    setBulkLoading(true)
    try {
      const token = (await auth.currentUser?.getIdToken()) ?? ''
      const res = await fetch('/api/admin/news/bulk-approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ items: eligible.map((p) => ({ id: p.id, source: p.adminSource ?? 'news', title: p.title })) }),
      })
      const j = (await res.json().catch(() => ({}))) as { job?: { jobId: string }; error?: string }
      if (!res.ok || !j.job?.jobId) throw new Error(j.error ?? 'Toplu onay başlatılamadı')
      window.dispatchEvent(new CustomEvent('nahaber:job-started', { detail: { jobId: j.job.jobId } }))
      toast.success(`${eligible.length} haber arka planda onaylanıyor — bittikçe bildirim gelecek`)
      const ids = new Set(eligible.map((p) => p.id))
      setPosts(prev => prev.filter(p => !ids.has(p.id)))
      setSelected(new Set())
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Toplu onay başlatılamadı')
    } finally {
      setBulkLoading(false)
    }
  }

  const handleBulkRemove = async () => {
    if (!selected.size) return
    if (!confirmBulkRemove) { setConfirmBulkRemove(true); return }
    setConfirmBulkRemove(false)
    setBulkLoading(true)
    const ids = [...selected]
    const selectedPosts = posts.filter(p => selected.has(p.id))
    // Taslak ve arşivler kalıcı silinir; yayındaki/bekleyenler arşivlenir
    await Promise.allSettled(selectedPosts.map(p =>
      (p.status === 'draft' || p.status === 'archived')
        ? adminNewsService.permanentDelete(p.id)
        : adminNewsService.remove(p.id)
    ))
    toast.success(`${ids.length} haber silindi`)
    setPosts(prev => prev.filter(p => !selected.has(p.id)))
    setSelected(new Set())
    setBulkLoading(false)
  }

  const handleBulkRemoveAllDrafts = async () => {
    const drafts = posts.filter(p => p.status === 'draft')
    if (!drafts.length) { toast('Silinecek taslak yok'); return }
    if (!confirmBulkRemove) {
      setSelected(new Set(drafts.map(p => p.id)))
      setConfirmBulkRemove(true)
      return
    }
    setConfirmBulkRemove(false)
    setBulkLoading(true)
    // Taslaklar kalıcı olarak silinir (arşivlenmez)
    await Promise.allSettled(drafts.map(p => adminNewsService.permanentDelete(p.id)))
    toast.success(`${drafts.length} taslak kalıcı olarak silindi`)
    setPosts(prev => prev.filter(p => p.status !== 'draft'))
    setSelected(new Set())
    setBulkLoading(false)
  }

  const [editorialLoading, setEditorialLoading] = useState(false)
  const [purgeLoading, setPurgeLoading] = useState(false)
  const [requeueLoading, setRequeueLoading] = useState(false)

  const handleRunEditorialReview = async () => {
    if (!(await askConfirm('AI Genel Yayın Editörü tüm pending haberleri inceleyecek. Benzersiz olanlar otomatik yayınlanacak. Devam edilsin mi?', { ok: 'Başlat', danger: true }))) return
    setEditorialLoading(true)
    try {
      const token = await auth.currentUser?.getIdToken()
      const res = await fetch('/api/admin/editorial-review/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ limit: 500 }),
      })
      const data = await res.json() as { processed?: number; published?: number; duplicate?: number; errors?: number }
      if (!res.ok) throw new Error('API hatası')
      toast.success(`✅ ${data.processed ?? 0} haber incelendi — ${data.published ?? 0} yayınlandı, ${data.duplicate ?? 0} tekrar olarak işaretlendi`)
      void load(0)
    } catch {
      toast.error('AI editör incelemesi başarısız')
    } finally {
      setEditorialLoading(false)
    }
  }

  const handlePurgeQueue = async () => {
    if (!(await askConfirm('Kuyruktaki 24 saatten eski bekleyen haberleri silmek istediğinize emin misiniz? (Bugünkü haberler korunur)', { ok: 'Sil', danger: true }))) return
    setPurgeLoading(true)
    try {
      const token = await auth.currentUser?.getIdToken()
      const res = await fetch('/api/admin/newsroom/purge-queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ olderThanHours: 24, keepToday: true }),
      })
      const result = await res.json() as { deleted?: number; message?: string }
      if (!res.ok) throw new Error('API hatası')
      toast.success(`🗑️ ${result.deleted ?? 0} eski kuyruk öğesi silindi`)
    } catch {
      toast.error('Kuyruk temizleme başarısız')
    } finally {
      setPurgeLoading(false)
    }
  }

  const handleRequeueSkipped = async () => {
    if (!(await askConfirm('Atlanan (skipped) kuyruk öğelerini yeniden kuyruğa almak istiyor musunuz? Cron bir sonraki çalışmada bunları işleyecek.', { ok: 'Kuyruğa al' }))) return
    setRequeueLoading(true)
    try {
      const token = await auth.currentUser?.getIdToken()
      const res = await fetch('/api/admin/newsroom/requeue-skipped', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ resetCreatedAt: true, includeDeadLetter: true }),
      })
      const result = await res.json() as { requeued?: number; message?: string }
      if (!res.ok) throw new Error('API hatası')
      toast.success(`♻️ ${result.requeued ?? 0} öğe yeniden kuyruğa alındı`)
      void load(0)
    } catch {
      toast.error('Yeniden kuyruğa alma başarısız')
    } finally {
      setRequeueLoading(false)
    }
  }

  const handleMarkDuplicate = async (post: AdminNewsItem) => {
    setActionLoading(post.id)
    try {
      await adminNewsService.markAsDuplicate(post.id, post.adminSource)
      toast.success('🔁 Tekrar haber olarak işaretlendi')
      setPosts(prev => prev.filter(p => p.id !== post.id))
      logEditorialAction({
        action: 'mark_duplicate',
        entityId: post.id,
        entityTitle: post.title,
        entityType: post.adminSource === 'newsDrafts' ? 'firestore_draft' : 'firestore_news',
        previousState: post.status,
        newState: 'archived',
        reason: 'tekrar_haber',
      })
    } catch {
      toast.error('İşaretleme başarısız')
    } finally {
      setActionLoading(null)
    }
  }

  const handleEdit = (post: AdminNewsItem) => setEditingPost(post)

  const handleSaved = (id: string, updated: Partial<AdminNewsItem>) => {
    setPosts(prev => prev.map(p => p.id === id ? { ...p, ...updated } : p))
  }

  const handleCategoryChange = useCallback(async (postId: string, categoryId: string) => {
    const prevPost = posts.find((p) => p.id === postId)
    if (!prevPost) return

    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, categoryId, isBreaking: categoryId === 'son-dakika' }
          : p
      )
    )

    try {
      const token = (await auth.currentUser?.getIdToken()) ?? ''
      const res = await fetch(`/api/admin/news/${postId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          categoryId,
          isBreaking: categoryId === 'son-dakika',
        }),
      })
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(err.error ?? 'Kategori güncellenemedi')
      }
      toast.success('Kategori güncellendi')
    } catch (e) {
      setPosts((prev) => prev.map((p) => (p.id === postId ? prevPost : p)))
      toast.error(e instanceof Error ? e.message : 'Kategori güncellenemedi')
      throw e
    }
  }, [posts])

  const handleCityChange = useCallback(async (postId: string, citySlug: string, cityName: string, extra?: CityExtra) => {
    const prevPost = posts.find((p) => p.id === postId)
    if (!prevPost) return

    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              citySlug: citySlug || null,
              city: cityName || null,
              districtSlug: extra?.districtSlug || null,
              district: extra?.district || null,
              countrySlug: extra?.countrySlug || null,
              country: extra?.country || null,
            }
          : p
      )
    )

    try {
      const token = (await auth.currentUser?.getIdToken()) ?? ''
      const res = await fetch(`/api/admin/news/${postId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          citySlug: citySlug || '',
          city: cityName || '',
          districtSlug: extra?.districtSlug ?? '',
          district: extra?.district ?? '',
          countrySlug: extra?.countrySlug ?? '',
          country: extra?.country ?? '',
        }),
      })
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(err.error ?? 'İl güncellenemedi')
      }
      toast.success(extra?.countrySlug === 'dunya' ? 'Konum: Dünya' : citySlug ? `Konum: ${cityName}${extra?.district ? ` · ${extra.district}` : ''}` : 'İl kaldırıldı (ulusal)')
    } catch (e) {
      setPosts((prev) => prev.map((p) => (p.id === postId ? prevPost : p)))
      toast.error(e instanceof Error ? e.message : 'İl güncellenemedi')
      throw e
    }
  }, [posts])

  const handleFeaturedChange = useCallback(async (postId: string, featured: boolean) => {
    const prevPost = posts.find((p) => p.id === postId)
    if (!prevPost) return

    if (
      featured &&
      !isNationalFeaturedEligible({ categoryId: prevPost.categoryId, citySlug: prevPost.citySlug })
    ) {
      toast.error('Bu kategori ana sayfa öne çıkanına girmez. Yerelde öne çıkan kullanın.')
      return
    }

    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              featured,
              isEditorPick: featured,
              ...(featured && p.status !== 'archived' && p.status !== 'banned'
                ? { status: 'published' as const }
                : {}),
            }
          : p
      )
    )

    try {
      const token = (await auth.currentUser?.getIdToken()) ?? ''
      const res = await fetch(`/api/admin/news/${postId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ featured }),
      })
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(err.error ?? 'Öne çıkan güncellenemedi')
      }
      const moved = publishedRowPatch(await res.json().catch(() => null))
      if (moved.id) setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, ...moved } : p)))
      toast.success(
        featured
          ? prevPost.status !== 'published'
            ? 'Ana sayfada öne çıkan yapıldı · durum Yayında'
            : 'Ana sayfada öne çıkan yapıldı'
          : 'Ana sayfa öne çıkanı kaldırıldı'
      )
    } catch (e) {
      setPosts((prev) => prev.map((p) => (p.id === postId ? prevPost : p)))
      toast.error(e instanceof Error ? e.message : 'Öne çıkan güncellenemedi')
      throw e
    }
  }, [posts])

  const handleLocalFeaturedChange = useCallback(async (postId: string, localFeatured: boolean) => {
    const prevPost = posts.find((p) => p.id === postId)
    if (!prevPost) return

    if (localFeatured && !String(prevPost.citySlug ?? '').trim()) {
      toast.error('Yerelde öne çıkan için önce il seçin')
      return
    }

    const clearLegacyCityPin =
      !localFeatured &&
      prevPost.featured === true &&
      isAdminLocalFeatured({
        categoryId: prevPost.categoryId,
        citySlug: prevPost.citySlug,
        featured: true,
        localFeatured: false,
      }) &&
      !isNationalFeaturedEligible({
        categoryId: prevPost.categoryId,
        citySlug: prevPost.citySlug,
      })

    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              localFeatured,
              ...(clearLegacyCityPin ? { featured: false, isEditorPick: false } : {}),
              ...(localFeatured && p.status !== 'archived' && p.status !== 'banned'
                ? { status: 'published' as const }
                : {}),
            }
          : p
      )
    )

    try {
      const token = (await auth.currentUser?.getIdToken()) ?? ''
      const res = await fetch(`/api/admin/news/${postId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          localFeatured,
          ...(clearLegacyCityPin ? { featured: false } : {}),
        }),
      })
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(err.error ?? 'Yerelde öne çıkan güncellenemedi')
      }
      const moved = publishedRowPatch(await res.json().catch(() => null))
      if (moved.id) setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, ...moved } : p)))
      toast.success(
        localFeatured
          ? prevPost.status !== 'published'
            ? 'Yerelde öne çıkan yapıldı · durum Yayında'
            : 'Yerelde öne çıkan yapıldı'
          : 'Yerelde öne çıkan kaldırıldı'
      )
    } catch (e) {
      setPosts((prev) => prev.map((p) => (p.id === postId ? prevPost : p)))
      toast.error(e instanceof Error ? e.message : 'Yerelde öne çıkan güncellenemedi')
      throw e
    }
  }, [posts])

  const handleBreakingChange = useCallback(async (postId: string, isBreaking: boolean) => {
    const prevPost = posts.find((p) => p.id === postId)
    if (!prevPost) return

    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, isBreaking }
          : p
      )
    )

    try {
      const token = (await auth.currentUser?.getIdToken()) ?? ''
      const res = await fetch(`/api/admin/news/${postId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isBreaking }),
      })
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(err.error ?? 'Son dakika güncellenemedi')
      }
      toast.success(
        isBreaking
          ? prevPost.status === 'published'
            ? 'Son dakika yapıldı · ana sayfa + son dakika sayfası'
            : 'Son dakika işaretlendi · Yayında olunca görünür'
          : 'Son dakika kaldırıldı'
      )
    } catch (e) {
      setPosts((prev) => prev.map((p) => (p.id === postId ? prevPost : p)))
      toast.error(e instanceof Error ? e.message : 'Son dakika güncellenemedi')
      throw e
    }
  }, [posts])

  const toggleSelect = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }

  const toggleAll = () => {
    if (selected.size === posts.length) setSelected(new Set())
    else setSelected(new Set(posts.map(p => p.id)))
  }

  // Geri dönüş: listeden ayrılıp (haber düzenleme, başka ekran) dönünce aynı süzgeçte kaydırma ve seçim geri gelir.
  const memoryRef = useRef({ scroll: 0, selected, query: '', ready: false })
  memoryRef.current.selected = selected
  if (memoryRef.current.ready) memoryRef.current.query = searchParams.toString()
  useEffect(() => {
    const m = memoryRef.current
    if (m.ready || loading || rawTab || !posts.length) return
    m.ready = true
    m.query = searchParams.toString()
    const main = document.querySelector<HTMLElement>('main.st-scroll')
    let back: ReturnType<typeof restoreListMemory> = null
    try {
      back = restoreListMemory(window.sessionStorage.getItem(LIST_MEMORY_KEY), m.query, posts.map((p) => p.id), Date.now())
    } catch {
      // depolama kapalı
    }
    if (!back) return
    if (back.selected.length) setSelected(new Set(back.selected))
    const top = back.scroll
    if (top && main) requestAnimationFrame(() => requestAnimationFrame(() => main.scrollTo({ top })))
  }, [loading, posts, rawTab, searchParams])
  useEffect(() => {
    const m = memoryRef.current
    const main = document.querySelector<HTMLElement>('main.st-scroll')
    const onScroll = () => { m.scroll = main?.scrollTop ?? 0 }
    main?.addEventListener('scroll', onScroll, { passive: true })
    const save = () => {
      if (!m.ready) return
      try {
        window.sessionStorage.setItem(LIST_MEMORY_KEY, packListMemory(m.query, m.scroll, m.selected, Date.now()))
      } catch {
        // depolama kapalı
      }
    }
    window.addEventListener('pagehide', save)
    return () => {
      main?.removeEventListener('scroll', onScroll)
      window.removeEventListener('pagehide', save)
      save()
    }
  }, [])

  // Yerel listesindeki iller — il filtresi yokken mevcut sayfadaki haberlerden hesaplanır.
  // Bir il seçildiğinde sunucu yalnızca o ilin haberlerini döner, bu yüzden listeyi cache'leriz.
  const availableCities = useMemo(() => {
    if (cityFilter) {
      if (cachedCitiesRef.current.some((c) => c.slug === cityFilter)) return cachedCitiesRef.current
      // İl URL'den geldiyse il listesi henüz hesaplanmamıştır: seçili il yine de görünür (sayı = yüklenen haberler)
      const count = posts.filter((p) => postProvinceSlug(p) === cityFilter).length
      return [...cachedCitiesRef.current, { slug: cityFilter, name: getCityCategoryName(cityFilter), count }]
    }
    const counts = new Map<string, number>()
    for (const p of posts) {
      const slug = postProvinceSlug(p)
      if (!slug) continue
      counts.set(slug, (counts.get(slug) ?? 0) + 1)
    }
    const list = [...counts.entries()]
      .map(([slug, count]) => ({ slug, name: getCityCategoryName(slug), count }))
      .sort((a, b) => a.name.localeCompare(b.name, 'tr'))
    if (list.length > 0) cachedCitiesRef.current = list
    return list
  }, [posts, cityFilter])

  const filtered = posts.filter(p => {
    if (cityFilter) {
      const slug = postProvinceSlug(p)
      if (slug !== cityFilter) return false
    }
    if (!search.trim()) return true
    const term = search.toLowerCase()
    const haystack = [
      p.title,
      p.content,
      p.summary,
      p.city ?? '',
      p.citySlug ?? '',
      p.categoryId ?? '',
      ...(p.tags ?? []),
    ].join(' ').toLowerCase()
    return haystack.includes(term)
  })

  // E1 — kayıt hataları (yüklü sayfa) + öneriler + görünüm süzgeci
  const problemsById = useMemo(() => {
    const m: Record<string, ReturnType<typeof newsProblems>> = {}
    for (const p of posts) {
      const pr = newsProblems({ categoryId: p.categoryId, citySlug: p.citySlug, districtSlug: (p as { districtSlug?: string | null }).districtSlug, title: p.title, summary: p.summary, content: p.content })
      if (pr.length) m[p.id] = pr
    }
    return m
  }, [posts])
  const needsFix = (id: string) => !!problemsById[id] || (!!suggestions[id] && !ignoredSug.has(id))
  const fixCount = filtered.filter((p) => needsFix(p.id)).length
  const sameCount = filtered.filter((p) => !!sameStory[p.id]).length
  const shown = deskView === 'fix' ? filtered.filter((p) => needsFix(p.id)) : deskView === 'same' ? filtered.filter((p) => !!sameStory[p.id]) : filtered
  const sugKey = posts.map((p) => `${p.id}:${p.categoryId}:${p.citySlug ?? ''}:${p.suggestLock?.category ? 1 : 0}${p.suggestLock?.geo ? 1 : 0}`).join(',')
  useEffect(() => {
    if (!deskSettings.suggestions || !posts.length) return
    let cancelled = false
    const t = setTimeout(async () => {
      try {
        const token = (await auth.currentUser?.getIdToken()) ?? ''
        const res = await fetch('/api/admin/news/suggest', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            items: posts.slice(0, 60).map((p) => ({
              id: p.id,
              title: p.title,
              summary: p.summary ?? '',
              content: (p.content ?? '').slice(0, 3000),
              categoryId: p.categoryId,
              citySlug: p.citySlug ?? '',
              districtSlug: (p as { districtSlug?: string | null }).districtSlug ?? '',
              // elle düzeltilen / yoksayılan alan için öneri yapılmaz
              lock: p.suggestLock ?? null,
            })),
          }),
        })
        const j = (await res.json().catch(() => ({}))) as { suggestions?: Record<string, DeskSuggestion> }
        if (!cancelled) setSuggestions(j.suggestions ?? {})
      } catch {
        // öneri bilgi amaçlı; hata listeyi etkilemez
      }
    }, 600)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sugKey, deskSettings.suggestions])

  const putNews = async (id: string, body: Record<string, unknown>) => {
    const token = (await auth.currentUser?.getIdToken()) ?? ''
    const res = await fetch(`/api/admin/news/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) })
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string }
      throw new Error(err.error ?? 'Güncellenemedi')
    }
  }
  const patchLocal = (id: string, body: Record<string, unknown>) =>
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p
        // sunucu da aynı kilidi yazar (PUT): elle değiştirilen alan için bir daha öneri gösterilmez
        const lock = {
          category: !!p.suggestLock?.category || (typeof body.categoryId === 'string' && body.categoryId !== p.categoryId),
          geo: !!p.suggestLock?.geo || 'citySlug' in body || 'districtSlug' in body,
        }
        return { ...p, ...Object.fromEntries(Object.entries(body).map(([k, v]) => [k, v === '' ? null : v])), suggestLock: lock } as AdminNewsItem
      }),
    )
  const applySuggestion = async (id: string, sug: DeskSuggestion) => {
    const body: Record<string, unknown> = {}
    if (sug.citySlug) Object.assign(body, { citySlug: sug.citySlug, city: sug.city ?? sug.citySlug, districtSlug: sug.districtSlug ?? '', district: sug.district ?? '' })
    else if (sug.districtSlug) Object.assign(body, { districtSlug: sug.districtSlug, district: sug.district ?? sug.districtSlug })
    if (sug.categoryId) Object.assign(body, { categoryId: sug.categoryId, isBreaking: sug.categoryId === 'son-dakika' })
    try {
      await putNews(id, body)
      patchLocal(id, body)
      setSuggestions((cur) => {
        const n = { ...cur }
        delete n[id]
        return n
      })
      toast.success('Öneri uygulandı')
      void auth.currentUser?.getIdToken().then((t) => sendGeoFeedback(sug, 'accept', t)).catch(() => undefined)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Öneri uygulanamadı')
    }
  }
  const bulkAssign = async (body: Record<string, unknown>) => {
    const ids = Array.from(selected)
    let ok = 0
    for (const id of ids) {
      const b = { ...body, ...(typeof body.categoryId === 'string' ? { isBreaking: body.categoryId === 'son-dakika' } : {}) }
      try {
        await putNews(id, b)
        patchLocal(id, b)
        ok++
      } catch {
        // tek haberin hatası diğerlerini etkilemez
      }
    }
    if (ok === ids.length) toast.success(`${ok} haber güncellendi`)
    else toast.error(`${ok}/${ids.length} haber güncellendi`)
  }
  const commonCitySlug = (() => {
    const slugs = new Set(posts.filter((p) => selected.has(p.id)).map((p) => p.citySlug ?? ''))
    return slugs.size === 1 ? Array.from(slugs)[0] || null : null
  })()
  const focused = focusIdx >= 0 ? shown[focusIdx] ?? null : null
  useEffect(() => {
    if (!focused) return
    document.querySelector(`[data-desk-row="${focused.id}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [focused])
  useDeskShortcuts(deskSettings.shortcuts, {
    next: () => setFocusIdx((i) => Math.min(shown.length - 1, i + 1)),
    prev: () => setFocusIdx((i) => Math.max(0, i - 1)),
    toggle: () => focused && toggleSelect(focused.id),
    approve: () => {
      if (focused && focused.status !== 'published') void handleApprove(focused)
    },
    edit: () => focused && setEditingPost(focused),
    apply: () => {
      if (focused && suggestions[focused.id]) void applySuggestion(focused.id, suggestions[focused.id]!)
    },
    search: () => searchInputRef.current?.focus(),
    fixView: () => setDeskView((v) => (v === 'fix' ? 'all' : 'fix')),
    clear: () => {
      setSelected(new Set())
      setDeskView('all')
      setFocusIdx(-1)
    },
  })

  // «Aynı haber · N kaynak» / «Yayında kopya» — liste değişince tek istek (Neon, Firestore okuması yok)
  const sameKey = posts.map((p) => p.id).join(',')
  useEffect(() => {
    if (!posts.length) return
    let cancelled = false
    const t = setTimeout(async () => {
      try {
        const token = (await auth.currentUser?.getIdToken()) ?? ''
        const res = await fetch('/api/admin/news/same-story', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ items: posts.slice(0, 80).map((p) => ({ id: p.id, title: p.title, source: p.sourceLabel || p.source || null })) }),
        })
        const j = (await res.json().catch(() => ({}))) as { info?: Record<string, SameStoryRowInfo> }
        if (!cancelled) setSameStory(j.info ?? {})
      } catch {
        // bilgi amaçlı; hata listeyi etkilemez
      }
    }, 400)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sameKey])

  // Paylaşım durumu: yayındaki haberler için tek istek (defter + üretilen videolar); liste değişince yenilenir
  const publishedKey = posts.filter((p) => p.status === 'published').map((p) => p.id).slice(0, 100).join(',')
  useEffect(() => {
    if (!publishedKey) return
    let cancelled = false
    const t = setTimeout(async () => {
      try {
        const token = (await auth.currentUser?.getIdToken()) ?? ''
        const res = await fetch('/api/admin/news/share-status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ ids: publishedKey.split(',') }),
        })
        const j = (await res.json().catch(() => ({}))) as { status?: Record<string, ShareStatus> }
        if (!cancelled && j.status) setShareStatus((prev) => ({ ...prev, ...j.status }))
      } catch {
        // bilgi amaçlı; hata listeyi etkilemez
      }
    }, 500)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [publishedKey])

  const pendingCount = posts.filter(
    (p) => p.status === 'pending' && !p.isDuplicate && p.categoryId !== 'tekrarlayan'
  ).length
  // Sayı yalnız yüklenen sayfadan gelir (ek sorgu yok). Başka sayfa varken toplam değildir → «N+».
  // Sekme bileşeninin rozeti yalnız sayı aldığı için kısmi sayı etikete yazılır.
  const pendingPartial = pendingCount > 0 && (hasNext || currentPage > 0)
  const pendingTab = (label: string, title?: string) =>
    pendingPartial
      ? { label: `${label} · ${partialCountLabel(pendingCount, true)}`, count: null, title: 'Yalnız yüklenen sayfadaki onay bekleyenler sayıldı; başka sayfalarda daha fazlası olabilir' }
      : { label, count: pendingCount, title }
  const isYerel = categoryFilter === YEREL_CATEGORY_ID
  const isSpor = categoryFilter === SPOR_CATEGORY_ID
  const sporSubcategoryChips = useMemo(() => getSporSubcategories(), [])
  const yerelSportChips = useMemo(() => getYerelSporSubcategories(), [])
  const yerelOtherChips = useMemo(() => {
    const sportIds = new Set(yerelSportChips.map((c) => c.id))
    return getYerelSubcategories().filter((c) => !sportIds.has(c.id))
  }, [yerelSportChips])

  const subcategoryCounts = useMemo(() => {
    const parent = isYerel ? YEREL_CATEGORY_ID : isSpor ? SPOR_CATEGORY_ID : ''
    if (!parent) return new Map<string, number>()
    if (!cityFilter && subcategoryFilter && cachedSubCountsRef.current?.parent === parent) {
      return cachedSubCountsRef.current.counts
    }
    const counts = new Map<string, number>()
    for (const p of posts) {
      if (isSpor) {
        const id = p.categoryId?.trim().toLowerCase() ?? ''
        if (id && id !== SPOR_CATEGORY_ID && isNationalSporCategory(id)) {
          counts.set(id, (counts.get(id) ?? 0) + 1)
        }
        continue
      }
      const sportId = postYerelSportChipId(p)
      if (sportId) counts.set(sportId, (counts.get(sportId) ?? 0) + 1)
      const catId = p.categoryId?.trim().toLowerCase() ?? ''
      if (
        catId &&
        isYerelCategoryTree(catId) &&
        catId !== YEREL_CATEGORY_ID &&
        catId !== sportId
      ) {
        counts.set(catId, (counts.get(catId) ?? 0) + 1)
      }
    }
    if (!cityFilter && !subcategoryFilter) {
      cachedSubCountsRef.current = { parent, counts }
    }
    return counts
  }, [posts, cityFilter, subcategoryFilter, isYerel, isSpor])

  const visibleSporChips = useMemo(
    () =>
      sporSubcategoryChips.filter(
        (sub) => (subcategoryCounts.get(sub.id) ?? 0) > 0 || subcategoryFilter === sub.id,
      ),
    [sporSubcategoryChips, subcategoryCounts, subcategoryFilter],
  )
  const visibleYerelSportChips = useMemo(
    () =>
      yerelSportChips.filter(
        (sub) => (subcategoryCounts.get(sub.id) ?? 0) > 0 || subcategoryFilter === sub.id,
      ),
    [yerelSportChips, subcategoryCounts, subcategoryFilter],
  )
  const visibleYerelOtherChips = useMemo(
    () =>
      yerelOtherChips.filter(
        (sub) => (subcategoryCounts.get(sub.id) ?? 0) > 0 || subcategoryFilter === sub.id,
      ),
    [yerelOtherChips, subcategoryCounts, subcategoryFilter],
  )

  // toplu onay arka planda bitince liste tazelenir (onaylanamayan geri görünür).
  // UI-OS-1: dinleyici bir kez kurulur; `load` ise filtreye bağlı yeniden oluşur. Eskiden
  // ilk render'daki `load` (filtre «Tümü») çağrılıyordu → «Onay» sekmesinde iş bitince
  // 50 yayındaki haber görünüyordu. Her zaman güncel `load` çağrılır.
  const loadRef = useRef(load)
  loadRef.current = load
  useEffect(() => {
    const onDone = (e: Event) => {
      const id = (e as CustomEvent<{ jobId?: string }>).detail?.jobId ?? ''
      if (jobAffectsNewsCounts(id)) void loadRef.current(0)
    }
    window.addEventListener('nahaber:job-finished', onDone)
    return () => window.removeEventListener('nahaber:job-finished', onDone)
  }, [])

  // Ham Haberler sekmesinden haber sekmelerine dönünce listeyi tazele (sekmedeyken yüklenmedi)
  const wasRawRef = useRef(rawTab)
  useEffect(() => {
    if (wasRawRef.current && !rawTab) void load(0)
    wasRawRef.current = rawTab
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawTab])

  const activeGroup: NewsTabGroup = rawTab ? 'raw' : NEWS_TAB_GROUPS.find((g) => g.subs?.includes(filter))?.id ?? 'all'
  const activeSubs = NEWS_TAB_GROUPS.find((g) => g.id === activeGroup)?.subs ?? []
  const goFilter = (id: AdminNewsFilter) => {
    setFilter(id)
    // ham haber sekmesinden dönerken onun filtreleri (kaynak, kuyruk…) taşınmasın
    const params = new URLSearchParams(rawTab ? '' : searchParams.toString())
    if (id === 'all') params.delete('filter')
    else params.set('filter', id)
    // kategori / alt kategori sekme değişince korunur (ham haber sekmesinden dönüş hariç: orada URL sıfırdan kurulur)
    const qs = params.toString()
    router.replace(qs ? `${ROUTES.ADMIN.NEWS}?${qs}` : ROUTES.ADMIN.NEWS, { scroll: false })
  }

  return (
    <div className="flex flex-col">
      <CMSHeader
        title={
          rawTab
            ? 'Haberler — Ham Haberler'
            : cityFilter
            ? `Haberler — ${getCityCategoryName(cityFilter)}`
            : subcategoryFilter
              ? `Haberler — ${getCategoryLabel(subcategoryFilter) || subcategoryFilter}`
              : categoryFilter
                ? `Haberler — ${getCategoryLabel(categoryFilter) || categoryFilter}`
                : 'Haberler'
        }
        subtitle={
          rawTab
            ? 'Kaynak sitelerden toplanan haberler — seçip «AI ile yaz»; yazılanlar Onay Bekliyor sekmesine düşer'
            : cityFilter
            ? `${getCityCategoryName(cityFilter)} il filtresi (tüm kategoriler, citySlug)`
            : subcategoryFilter
              ? `${getCategoryLabel(subcategoryFilter) || subcategoryFilter} alt kategori filtresi aktif`
              : categoryFilter === SPOR_CATEGORY_ID
                ? 'spor kategorisi filtresi aktif — branşlar aşağıda'
                : categoryFilter
                  ? `${categoryFilter} kategorisi filtresi aktif`
                  : 'İçerik editörü ve onay merkezi'
        }
      />
      <div className="p-6 space-y-4">
        {/* UI-OS-1: sekmeler kaydırınca kaybolmasın — başlığın altına yapışık araç çubuğu */}
        <div ref={newsTabsRef} className="sticky top-[var(--cms-header-h,0px)] z-20 -mx-6 -mt-6 bg-[rgb(var(--color-bg))]/95 px-6 pt-4 backdrop-blur-md">
        {/* YÖNETİM SEKMELERİ (Aralık 2026): ana sekme → varsa alt sekmeleri açılır; kategori araç çubuğunda seçilir */}
        <AdminTabs
          items={NEWS_TAB_GROUPS.map((g) => (g.id === 'onay' ? { id: g.id, attention: true, ...pendingTab(g.label, g.title) } : { id: g.id, label: g.label, count: null, title: g.title }))}
          value={activeGroup}
          onChange={(id) => {
            if (id === 'raw') return router.replace(`${ROUTES.ADMIN.NEWS}?filter=raw`, { scroll: false })
            const g = NEWS_TAB_GROUPS.find((x) => x.id === id)
            if (g?.subs?.length) goFilter(g.subs[0])
          }}
        />
        </div>
        {rawTab ? null : (<>
        {/* UI-OS-1: kategori/sıralama/arama satırı da sekmelerin hemen altına yapışır */}
        <div className="sticky top-[calc(var(--cms-header-h,0px)+var(--news-tabs-h,0px))] z-[19] -mx-6 flex flex-wrap items-center gap-2 border-b border-[rgb(var(--color-border))]/60 bg-[rgb(var(--color-bg))]/95 px-6 py-2 backdrop-blur-md">
          {activeSubs.length > 1 ? (
            <AdminSubTabs
              items={activeSubs.map((id) => (id === 'pending' ? { id, attention: true, ...pendingTab(SUB_LABEL[id] ?? id) } : { id, label: SUB_LABEL[id] ?? id, count: null }))}
              value={filter}
              onChange={(id) => goFilter(id)}
            />
          ) : null}
          <DeskViewChips view={deskView} onView={(v) => { setDeskView(v); setFocusIdx(-1) }} fixCount={fixCount} sameCount={sameCount} />
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <CategoryFilterPicker
              value={subcategoryFilter || categoryFilter}
              onChange={selectAnyCategory}
              groups={CATEGORY_FILTER_GROUPS}
              hasChildren={hasSubcategories}
            />
            <label className="sr-only" htmlFor="admin-news-sort">Sıralama</label>
            <div className="relative">
              <ArrowDownWideNarrow className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[rgb(var(--color-muted))]" />
              <select
                id="admin-news-sort"
                value={sortBy}
                onChange={(e) => {
                  const next = e.target.value as AdminNewsSort
                  setSortBy(next)
                  const params = new URLSearchParams(searchParams.toString())
                  if (next === 'views') params.set('sort', 'views')
                  else params.delete('sort')
                  const qs = params.toString()
                  router.replace(qs ? `${ROUTES.ADMIN.NEWS}?${qs}` : ROUTES.ADMIN.NEWS, { scroll: false })
                }}
                className={cn(ADMIN_FIELD, 'appearance-none pl-8 pr-8 font-medium')}
                title="Sıralama"
              >
                <option value="date">En yeni</option>
                <option value="views">En çok görüntülenen</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[rgb(var(--color-muted))]" />
            </div>
            {sortBy === 'views' && (
              <a
                href={ROUTES.ADMIN.MOST_READ}
                className="hidden h-9 items-center gap-1 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 text-xs font-semibold text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))] sm:inline-flex"
                title="Kategori kırılımlı okunurluk panosu"
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Pano
              </a>
            )}
            <div className="relative w-56">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[rgb(var(--color-muted))]" />
              <input ref={searchInputRef} type="text" value={search} onChange={e => {
                const val = e.target.value
                setSearch(val)
                // Debounce — arama değişince kategori filtresi olmadan yeniden yükle
                if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
                searchDebounceRef.current = setTimeout(() => {
                  pageCursorsRef.current = [null]
                  setCurrentPage(0)
                  setKnownPages(1)
                  setHasNext(false)
                  setUrlSearch(val.trim())
                  void load(0, val)
                }, 350)
              }}
                onBlur={() => setUrlSearch(search.trim())}
                placeholder="Başlıkta ara..."
                className={cn(ADMIN_FIELD, 'w-full pl-8')} />
            </div>
            <button onClick={() => load(currentPage)} title="Yenile"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]">
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            </button>
            <DeskSettingsButton settings={deskSettings} onChange={setDeskSettings} />
          </div>
        </div>

        {/* Spor → ulusal branşlar + Yerel kısayolu (haberi olmayan branş gizlenir) */}
        {isSpor && (
          <div className="relative z-10 flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
            <button
              type="button"
              onClick={() => selectSubcategory('')}
              className={cn(
                'flex-shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold whitespace-nowrap transition-all',
                !subcategoryFilter
                  ? 'bg-slate-500/15 text-[rgb(var(--color-text))]'
                  : 'border border-[rgb(var(--color-border))] text-[rgb(var(--color-muted))]',
              )}
            >
              Tüm spor
            </button>
            {visibleSporChips.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => selectSubcategory(sub.id)}
                className={cn(
                  'flex-shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold whitespace-nowrap transition-all',
                  subcategoryFilter === sub.id
                    ? 'bg-slate-500/15 text-[rgb(var(--color-text))]'
                    : 'border border-[rgb(var(--color-border))] text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]',
                )}
                title={`${subcategoryCounts.get(sub.id) ?? 0} haber`}
              >
                {sub.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() => selectCategory(YEREL_CATEGORY_ID)}
              className={cn(
                'flex-shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold whitespace-nowrap transition-all',
                'border border-[rgb(var(--color-border))] text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]',
              )}
            >
              Yerel
            </button>
          </div>
        )}

        {/* Yerel → aynı spor branşları (haberi yoksa gizlenir) */}
        {isYerel && (
          <div className="relative z-10 flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
            <button
              type="button"
              onClick={() => selectSubcategory('')}
              className={cn(
                'flex-shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold whitespace-nowrap transition-all',
                !subcategoryFilter
                  ? 'bg-slate-500/15 text-[rgb(var(--color-text))]'
                  : 'border border-[rgb(var(--color-border))] text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]',
              )}
            >
              Tüm yerel
            </button>
            {visibleYerelSportChips.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => selectSubcategory(sub.id)}
                className={cn(
                  'flex-shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold whitespace-nowrap transition-all',
                  subcategoryFilter === sub.id
                    ? 'bg-slate-500/15 text-[rgb(var(--color-text))]'
                    : 'border border-[rgb(var(--color-border))] text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]',
                )}
                title={`${subcategoryCounts.get(sub.id) ?? 0} haber`}
              >
                {getYerelSubcategoryShortLabel(sub)}
              </button>
            ))}
            {visibleYerelOtherChips.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => selectSubcategory(sub.id)}
                className={cn(
                  'flex-shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold whitespace-nowrap transition-all',
                  subcategoryFilter === sub.id
                    ? 'bg-slate-500/15 text-[rgb(var(--color-text))]'
                    : 'border border-[rgb(var(--color-border))] text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]',
                )}
                title={`${subcategoryCounts.get(sub.id) ?? 0} haber`}
              >
                {getYerelSubcategoryShortLabel(sub)}
              </button>
            ))}
          </div>
        )}

        {/* Yerel → il (province) filter chips */}
        {isYerel && (
          <div className="relative z-10 flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
            <button
              type="button"
              onClick={() => setCityFilter('')}
              className={cn(
                'flex-shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-all',
                !cityFilter
                  ? 'bg-slate-500/15 text-[rgb(var(--color-text))]'
                  : 'border border-[rgb(var(--color-border))] text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]'
              )}
            >
              Tüm iller
            </button>
            {availableCities.map(city => (
              <button
                key={city.slug}
                type="button"
                onClick={() => setCityFilter(city.slug === cityFilter ? '' : city.slug)}
                className={cn(
                  'flex-shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-all',
                  cityFilter === city.slug
                    ? 'bg-slate-500/15 text-[rgb(var(--color-text))]'
                    : 'border border-[rgb(var(--color-border))] text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]'
                )}
                title={`${city.count} haber`}
              >
                {city.name}
              </button>
            ))}
          </div>
        )}

        </>)}
        {rawTab ? <RawArticlesPanel embedded /> : (<>

        {/* Bulk actions */}
        {(selected.size > 0 || filter === 'draft' || filter === 'pending' || filter === 'review') && (
          <div className={`flex flex-wrap items-center gap-3 rounded-xl border px-4 py-2.5 ${confirmBulkRemove ? 'border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-950/30' : 'border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))]'}`}>
            {selected.size > 0 && <span className="text-sm font-bold text-[rgb(var(--color-text))]">{selected.size} seçili</span>}
            {selected.size > 0 && (
              <button onClick={handleBulkApprove} disabled={bulkLoading}
                className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
                {bulkLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />}Toplu Onayla
              </button>
            )}
            {selected.size > 0 && !confirmBulkRemove && <BulkAssign count={selected.size} commonCitySlug={commonCitySlug} onAssign={bulkAssign} />}
            {selected.size >= 2 && !confirmBulkRemove && (
              <Link
                href={`/admin/media-studio/reels?mode=digest&newsIds=${encodeURIComponent(Array.from(selected).slice(0, 7).join(','))}`}
                title="Seçilen haberleri tek videoda göster (Günün Öne Çıkanları · en fazla 7)"
                className="flex items-center gap-1 rounded-lg bg-[rgb(var(--color-brand))] px-3 py-1.5 text-xs font-bold text-white hover:brightness-110"
              >
                <Clapperboard className="h-3 w-3" />Tek videoda{selected.size > 7 ? ' (ilk 7)' : ''}
              </Link>
            )}
            {selected.size > 0 && !confirmBulkRemove && (
              <button onClick={handleBulkRemove} disabled={bulkLoading}
                className="flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50">
                <Trash2 className="h-3 w-3" />Toplu Kaldır
              </button>
            )}
            {confirmBulkRemove && (
              <>
                <span className="text-sm font-bold text-red-700 dark:text-red-300">{bulkRemoveSummary(posts.filter(p => selected.has(p.id)).map(p => p.status))}</span>
                <button onClick={handleBulkRemove} disabled={bulkLoading}
                  className="flex items-center gap-1 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-800 disabled:opacity-50">
                  {bulkLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}Evet, Sil
                </button>
                <button onClick={() => setConfirmBulkRemove(false)} className="text-xs text-slate-600 hover:underline dark:text-slate-400">
                  Vazgeç
                </button>
              </>
            )}
            {filter === 'draft' && !confirmBulkRemove && (
              <button onClick={handleBulkRemoveAllDrafts} disabled={bulkLoading}
                className="flex items-center gap-1 rounded-lg bg-[rgb(var(--color-brand))] px-3 py-1.5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50">
                <Trash2 className="h-3 w-3" />Tüm Taslakları Sil
              </button>
            )}
            {filter === 'pending' && !confirmBulkRemove && (
              <button onClick={handleRunEditorialReview} disabled={editorialLoading || bulkLoading}
                className="flex items-center gap-1.5 rounded-lg border border-[rgb(var(--color-border))] px-3 py-1.5 text-xs font-bold text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))] disabled:opacity-50 ml-auto">
                {editorialLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
                AI Editör İncele
              </button>
            )}
            {filter === 'pending' && !confirmBulkRemove && (
              <button onClick={handleRequeueSkipped} disabled={requeueLoading || bulkLoading}
                className="flex items-center gap-1.5 rounded-lg border border-[rgb(var(--color-border))] px-3 py-1.5 text-xs font-bold text-[rgb(var(--color-text))] hover:bg-[rgb(var(--color-surface))] disabled:opacity-50">
                {requeueLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                Kuyruğu Yeniden İşle
              </button>
            )}
            {filter === 'pending' && !confirmBulkRemove && (
              <button onClick={handlePurgeQueue} disabled={purgeLoading || bulkLoading}
                className="flex items-center gap-1.5 rounded-lg border border-red-300 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-500/40 dark:text-red-300 dark:hover:bg-red-500/10">
                {purgeLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
                Eski Kuyruğu Temizle
              </button>
            )}
            {filter === 'removed' && !confirmBulkRemove && (
              <button onClick={handlePurgeAllArchived} disabled={bulkLoading}
                className="flex items-center gap-1 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-800 disabled:opacity-50">
                <Trash2 className="h-3 w-3" />Tümünü Kalıcı Sil
              </button>
            )}
            {selected.size > 0 && !confirmBulkRemove && (
              <button onClick={() => setSelected(new Set())} className="ml-auto text-xs text-[rgb(var(--text-link))] hover:underline">
                Seçimi temizle
              </button>
            )}
          </div>
        )}

        {/* Table */}
        <div className="overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
          {/* Header */}
          <div className="flex items-center gap-3 border-b border-[rgb(var(--color-border))] px-4 py-2.5">
            <input type="checkbox" checked={selected.size === posts.length && posts.length > 0}
              onChange={toggleAll} aria-label="Sayfadaki bütün haberleri seç" className="h-3.5 w-3.5 accent-[rgb(var(--color-brand))]" />
            <span className="text-xs font-bold text-[rgb(var(--color-muted))]">
              {loading ? 'Yükleniyor…' : `${filtered.length} haber · Sayfa ${currentPage + 1}`}
            </span>
            <Newspaper className="ml-auto h-4 w-4 text-[rgb(var(--color-muted))] 2xl:hidden" />
            <div aria-hidden className="ml-auto hidden items-center gap-3 text-[11px] font-semibold text-[rgb(var(--color-muted))] 2xl:flex">
              <span className="w-[190px]">Kategori ve konum</span>
              <span className="w-[104px] text-right">Zaman</span>
              <span className="w-[84px] text-right">Durum</span>
              <span className="w-[248px] text-right">İşlem</span>
            </div>
          </div>

          {loading ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-16 animate-pulse rounded-xl bg-[rgb(var(--color-surface))]" />
              ))}
            </div>
          ) : shown.length === 0 && listIssue ? (
            <div role="alert" className="py-16 text-center">
              <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
              <p className="mt-2 text-sm font-semibold text-[rgb(var(--color-text))]">
                {listIssue === 'offline' ? 'Sunucuya ulaşılamadı — liste doğrulanamadı' : 'Haberler yüklenemedi'}
              </p>
              <p className="mt-1 text-xs text-[rgb(var(--color-muted))]">Boş görünmesi haber olmadığı anlamına gelmez.</p>
              <button type="button" onClick={() => void load(0)} className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[rgb(var(--color-border))] px-3 py-1.5 text-xs font-semibold hover:bg-[rgb(var(--color-surface))]">
                <RefreshCw className="h-3.5 w-3.5" /> Yeniden dene
              </button>
            </div>
          ) : shown.length === 0 ? (
            <div className="py-16 text-center">
              <Newspaper className="mx-auto h-10 w-10 text-[rgb(var(--color-muted))]" />
              <p className="mt-2 text-sm text-[rgb(var(--color-muted))]">Bu filtrede haber bulunamadı</p>
            </div>
          ) : (
            shown.map((post, idx) => (
              <div
                key={post.id}
                data-desk-row={post.id}
                onMouseDown={() => setFocusIdx(idx)}
                className={cn(focused?.id === post.id && 'ring-2 ring-inset ring-[rgb(var(--color-brand))]', deskSettings.compact && '[&_.news-row-spot]:hidden')}
              >
              <NewsRow
                post={post}
                selected={selected.has(post.id)}
                onToggleSelect={() => toggleSelect(post.id)}
                onApprove={handleApprove}
                onReject={handleReject}
                onRemove={handleRemove}
                onMarkDuplicate={handleMarkDuplicate}
                onEdit={handleEdit}
                onCategoryChange={handleCategoryChange}
                onCityChange={handleCityChange}
                onFeaturedChange={handleFeaturedChange}
                onLocalFeaturedChange={handleLocalFeaturedChange}
                onBreakingChange={handleBreakingChange}
                onImagesSaved={handleSaved}
                actionLoading={actionLoading}
                same={sameStory[post.id]}
                tabFilter={filter}
                share={shareStatus[post.id]}
              />
              {deskSettings.suggestions && (problemsById[post.id] || (suggestions[post.id] && !ignoredSug.has(post.id))) ? (
                <SuggestionBox
                  problems={problemsById[post.id] ?? []}
                  suggestion={ignoredSug.has(post.id) ? null : suggestions[post.id] ?? null}
                  onApply={(sg) => applySuggestion(post.id, sg)}
                  onIgnore={() => {
                    const sg = suggestions[post.id]
                    ignoreSug(post.id)
                    void auth.currentUser?.getIdToken().then((t) => (sendGeoFeedback(sg, 'reject', t), lockSuggestion(post.id, sg, t))).catch(() => undefined)
                  }}
                />
              ) : null}
              </div>
            ))
          )}
        </div>

        {!search.trim() && !cityFilter && sortBy !== 'views' && filtered.length > 0 && (hasNext || knownPages > 1 || currentPage > 0) && (
          <PaginationBar
            currentPage={currentPage}
            knownPages={knownPages}
            hasNext={hasNext}
            loading={loading}
            onPage={(p) => { void load(p) }}
          />
        )}
        </>)}
      </div>

      {editingPost && user && (
        <AdminNewsEditor
          key={editingPost.id}
          mode="edit"
          variant="drawer"
          post={editingPost}
          userId={user.uid}
          username={user.username}
          onClose={() => setEditingPost(null)}
          onSaved={(updated) => { handleSaved(editingPost.id, updated) }}
        />
      )}
    </div>
  )
}
