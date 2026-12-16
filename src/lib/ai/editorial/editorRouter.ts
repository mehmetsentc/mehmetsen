import type { AiEditorDocument, AiPersonaType } from '@/types/aiEditor'
import { getAiEditorById, listAiEditors } from './aiEditorService'
import { hintForEditorRouting } from './categoryHint'
import { normalizeCitySlug } from '@/constants/cities'
import { slugifyCity } from '@/lib/location'
import { isYerelCategoryTree, isKibrisCategoryTree } from '@/constants/config'
import { resolveManagedCategories, resolveEditorCitySlug } from './editorPastNews'
import {
  countryEditorSlug,
  districtEditorSlug,
  filterEditorsForCurrentHierarchy,
  inferEditorLayer,
  isExpandedEditorHierarchyEnabled,
} from './editorHierarchy'
import { isScalePublishLocked } from './scaleHardening'

/** Default category → seed editor slug (Admin can override via editor.categoryIds). */
export const FALLBACK_CATEGORY_EDITOR_SLUG: Record<string, string> = {
  gundem: 'ece-yalin',
  trend: 'selin-aras',
  'son-dakika': 'arda-sahin',
  asayis: 'arda-sahin',
  siyaset: 'mert-karaca',
  dunya: 'defne-aksoy',
  'kibris-haberleri': 'defne-aksoy',
  ekonomi: 'kerem-aydin',
  'finans-piyasa': 'kerem-aydin',
  borsa: 'kerem-aydin',
  kripto: 'kerem-aydin',
  'emlak-konut': 'kerem-aydin',
  enerji: 'kerem-aydin',
  'is-kariyer': 'kerem-aydin',
  teknoloji: 'can-tunc',
  bilim: 'leyla-arin',
  'oyun-espor': 'can-tunc',
  spor: 'deniz-erdem',
  futbol: 'deniz-erdem',
  basketbol: 'deniz-erdem',
  voleybol: 'deniz-erdem',
  hentbol: 'deniz-erdem',
  atletizm: 'deniz-erdem',
  gures: 'deniz-erdem',
  'dunya-kupasi-2026': 'deniz-erdem',
  saglik: 'ipek-demir',
  yasam: 'su-eren',
  astroloji: 'su-eren',
  moda: 'su-eren',
  'anne-cocuk': 'su-eren',
  dekorasyon: 'su-eren',
  iliskiler: 'su-eren',
  gastronomi: 'nil-ozkan',
  kultur: 'asli-tan',
  sinema: 'asli-tan',
  tiyatro: 'asli-tan',
  konser: 'asli-tan',
  festival: 'asli-tan',
  tarih: 'asli-tan',
  turizm: 'derya-akin',
  gezi: 'derya-akin',
  otomobil: 'emre-sancar',
  egitim: 'zeynep-er',
  'cevre-iklim': 'baran-eren',
  meteoroloji: 'baran-eren',
  magazin: 'melis-kaya',
  'yerel-haber': 'burak-celik',
  'din-inanc': 'yunus-kara',
  etkinlikler: 'ceren-yildiz',
}

/** Secondary desk suggestions by primary category / event. */
export const SECONDARY_DESK_SLUG: Record<string, string> = {
  'cevre-iklim': 'baran-eren',
  meteoroloji: 'baran-eren',
  'yerel-haber+yangin': 'baran-eren',
  'yerel-haber+turizm': 'derya-akin',
}

const NON_ASSIGNABLE: Set<AiPersonaType> = new Set([
  'seo_editor',
  'verification_editor',
  'copy_editor',
  'columnist',
])

const FALLBACK_CATEGORY_SLUG = FALLBACK_CATEGORY_EDITOR_SLUG

let cache: { at: number; editors: AiEditorDocument[] } | null = null
const CACHE_MS = 60_000

async function activeEditors(): Promise<AiEditorDocument[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.editors
  const { loadExpandedHierarchyCircuitFromStore } = await import('./scaleCircuitBreakerStore')
  await loadExpandedHierarchyCircuitFromStore().catch(() => undefined)
  const editors = await listAiEditors({ status: 'active', limit: 4000 })
  cache = { at: Date.now(), editors }
  return editors
}

export function invalidateEditorRouterCache(): void {
  cache = null
}

export interface EditorRouteInput {
  categoryId?: string | null
  isBreaking?: boolean
  preferredAiEditorId?: string | null
  articleFormat?: 'standard' | 'column' | 'analysis'
  /** Raw headline/body for auto-routing when category unknown. */
  text?: string | null
  citySlug?: string | null
  districtSlug?: string | null
  countrySlug?: string | null
  /** Below this confidence, fall back to Selin. */
  minConfidence?: number
}

export interface EditorialRouteResult {
  editor: AiEditorDocument | null
  secondaryEditorSlug: string | null
  categoryId: string | null
  citySlug: string | null
  districtSlug: string | null
  countrySlug: string | null
  confidence: number
  reason: string
  autoRouted: boolean
}

function isAssignableNewsEditor(e: AiEditorDocument): boolean {
  if (e.assignableForNews === false) return false
  if (e.personaType && NON_ASSIGNABLE.has(e.personaType)) return false
  if (e.capabilities?.newsEnabled === false) return false
  return true
}

function findBySlug(editors: AiEditorDocument[], slug: string): AiEditorDocument | undefined {
  return editors.find((e) => e.slug === slug && e.status === 'active')
}

/** DRAFT_ONLY never auto-publishes. AUTO_PUBLISH and REQUIRES_APPROVAL both allow publish
 * (quality gates still apply). REQUIRES_APPROVAL is legacy — prefer AUTO_PUBLISH. */
export function aiEditorForcesDraft(
  policy: AiEditorDocument['publishPolicy'] | null | undefined
): boolean {
  return policy === 'DRAFT_ONLY'
}

/** SCALE P2: locked desks stay in the onay kuyruğu until consecutive PASS unlock. */
export function aiEditorBlocksAutoPublish(editor: AiEditorDocument | null | undefined): boolean {
  if (!editor) return false
  if (aiEditorForcesDraft(editor.publishPolicy)) return true
  return isScalePublishLocked(editor)
}

function editorManagesCategory(editor: AiEditorDocument, categoryId: string): boolean {
  const managed = resolveManagedCategories(editor)
  if (managed.includes(categoryId)) return true
  return editor.categoryIds?.includes(categoryId) ?? false
}

function boundCity(editor: AiEditorDocument): string | null {
  const direct = editor.citySlug?.trim().toLowerCase()
  if (direct) return direct
  const slug = editor.slug
  if (slug.startsWith('yerel-')) return slug.slice('yerel-'.length) || null
  if (slug.startsWith('ilce-') || slug.startsWith('il-')) return slug.split('-')[1] || null
  return null
}

function boundCountry(editor: AiEditorDocument): string | null {
  const direct = editor.countrySlug?.trim().toLowerCase()
  if (direct) return direct
  if (editor.slug.startsWith('ulke-')) return editor.slug.slice('ulke-'.length).split('-')[0] || null
  return null
}

/** A desk bound to a different city or country cannot satisfy this request. */
function editorGeoConflicts(editor: AiEditorDocument, city: string, country: string): boolean {
  const editorCity = boundCity(editor)
  const editorCountry = boundCountry(editor)
  if (city) {
    if (editorCity && editorCity !== city) return true
  } else if (editorCity) {
    return true
  }
  if (country) {
    if (editorCountry && editorCountry !== country) return true
  } else if (editorCountry) {
    return true
  }
  return false
}

function pickLocalEditor(
  assignable: AiEditorDocument[],
  citySlug: string | null | undefined
): AiEditorDocument | undefined {
  const city = citySlug?.trim().toLowerCase()
  if (city) {
    const byCity = assignable.find(
      (e) =>
        e.personaType === 'local_editor' &&
        (resolveEditorCitySlug(e) === city || e.slug === `yerel-${city}`)
    )
    if (byCity) return byCity
  }
  return (
    assignable.find(
      (e) => e.personaType === 'local_editor' && !resolveEditorCitySlug(e) && e.slug === 'burak-celik'
    ) ||
    assignable.find((e) => e.personaType === 'local_editor' && !resolveEditorCitySlug(e)) ||
    findBySlug(assignable, 'burak-celik')
  )
}

/**
 * Pure assignment over an in-memory editor list (unit-testable).
 */
export function pickAiEditorFromList(
  editors: AiEditorDocument[],
  input: EditorRouteInput
): AiEditorDocument | null {
  const allAssignable = filterEditorsForCurrentHierarchy(
    editors.filter((e) => e.status === 'active' && isAssignableNewsEditor(e))
  )
  if (allAssignable.length === 0) return null

  if (input.preferredAiEditorId) {
    const forced = editors.find((e) => e.id === input.preferredAiEditorId && e.status === 'active')
    if (forced) return forced
  }

  let categoryId = (input.categoryId || '').trim()
  const hint =
    !categoryId && input.text
      ? hintForEditorRouting(input.text)
      : input.text
        ? hintForEditorRouting(input.text)
        : null

  if (!categoryId && hint) categoryId = hint.categoryId

  const explicitCity = (input.citySlug ?? '').trim()
  const explicitDistrict = (input.districtSlug ?? '').trim()
  const explicitCountry = (input.countrySlug ?? '').trim()
  const hasExplicitGeo = Boolean(explicitCity || explicitDistrict || explicitCountry)

  const citySlug =
    explicitCity ||
    (!hasExplicitGeo && hint?.citySlug ? normalizeCitySlug(hint.citySlug) : '') ||
    ''

  const city = citySlug.trim().toLowerCase()
  const district = (
    explicitDistrict || (!hasExplicitGeo && hint?.districtSlug ? hint.districtSlug : '')
  )
    .trim()
    .toLowerCase()
  const country = (
    explicitCountry || (!hasExplicitGeo && hint?.countrySlug ? hint.countrySlug : '')
  )
    .trim()
    .toLowerCase()

  // İlçe masası yalnız haberde kendi ilçesi geçiyorsa aday olur; ilçesi bilinmeyen
  // Rize haberi Hemşin editörüne değil, il masasına gider.
  const assignable = allAssignable.filter((e) => {
    if (inferEditorLayer(e) !== 'district') return true
    const own = (e.districtSlug || e.slug.split('-')[2] || '').toLowerCase()
    return Boolean(district) && own === district
  })

  // SCALE P1.1: ilçe → il zinciri. Flag default false — existing city desks unchanged.
  if (isExpandedEditorHierarchyEnabled() && city && district) {
    if (categoryId) {
      const districtDesks = assignable.filter(
        (e) =>
          inferEditorLayer(e) === 'district' &&
          resolveEditorCitySlug(e) === city &&
          e.districtSlug === district &&
          editorManagesCategory(e, categoryId)
      )
      const specific = districtDesks.find(
        (e) => e.slug !== districtEditorSlug(city, district)
      )
      if (specific) return specific
    }
    const districtGeneral =
      findBySlug(assignable, districtEditorSlug(city, district)) ||
      assignable.find(
        (e) =>
          inferEditorLayer(e) === 'district' &&
          resolveEditorCitySlug(e) === city &&
          e.districtSlug === district &&
          e.slug === districtEditorSlug(city, district)
      )
    if (districtGeneral) return districtGeneral
  }

  // City category desks beat national desks (Çanakkale Spor ≠ Deniz Erdem).
  if (city && categoryId) {
    const cityDesks = assignable.filter(
      (e) =>
        e.personaType === 'local_editor' &&
        resolveEditorCitySlug(e) === city &&
        editorManagesCategory(e, categoryId)
    )
    const specific = cityDesks.find((e) => e.slug !== `yerel-${city}`)
    if (specific) return specific
    if (cityDesks[0]) return cityDesks[0]
  }

  if (input.articleFormat === 'column') {
    const withColumn = editors.filter(
      (e) =>
        e.status === 'active' &&
        (e.personaType === 'columnist' || (e.capabilities.columnEnabled && e.columnName))
    )
    const byCat = categoryId
      ? withColumn.find((e) => editorManagesCategory(e, categoryId))
      : undefined
    if (byCat) return byCat
    if (withColumn[0]) return withColumn[0]
  }

  if (input.isBreaking || categoryId === 'son-dakika') {
    const breaking =
      assignable.find(
        (e) => e.capabilities.breakingEnabled && editorManagesCategory(e, 'son-dakika')
      ) || findBySlug(assignable, 'arda-sahin')
    if (breaking) return breaking
  }

  const isYerel = categoryId ? isYerelCategoryTree(categoryId) : false
  const isKibris = categoryId ? isKibrisCategoryTree(categoryId) : false
  if (isYerel || (citySlug && categoryId === 'yerel-haber')) {
    const local = pickLocalEditor(assignable, citySlug)
    if (local) return local
  }

  // City present + local signal → prefer city desk
  if (citySlug && (!categoryId || categoryId === 'gundem')) {
    const localSignal = hint?.categoryId === 'yerel-haber' || isYerel
    if (localSignal) {
      const local = pickLocalEditor(assignable, citySlug)
      if (local) return local
    }
  }

  if (isExpandedEditorHierarchyEnabled() && country) {
    if (categoryId) {
      const countryDesks = assignable.filter(
        (e) =>
          inferEditorLayer(e) === 'country' &&
          (e.countrySlug || '').toLowerCase() === country &&
          editorManagesCategory(e, categoryId)
      )
      const specific = countryDesks.find((e) => e.slug !== countryEditorSlug(country))
      if (specific) return specific
    }
    const countryGeneral = findBySlug(assignable, countryEditorSlug(country))
    if (countryGeneral) return countryGeneral
  }

  if (categoryId) {
    const slug =
      FALLBACK_CATEGORY_SLUG[categoryId] ??
      (isKibrisCategoryTree(categoryId) ? 'defne-aksoy' : undefined)
    if (slug) {
      const bySlug = findBySlug(assignable, slug)
      if (bySlug && !editorGeoConflicts(bySlug, city, country)) return bySlug
    }
    const national = assignable.find(
      (e) => editorManagesCategory(e, categoryId) && !editorGeoConflicts(e, city, country)
    )
    if (national) return national
  }

  const selin = findBySlug(assignable, 'selin-aras')
  if (selin && !editorGeoConflicts(selin, city, country)) return selin
  return assignable.find((e) => !editorGeoConflicts(e, city, country)) ?? null
}

/**
 * CMS dropdown: editors relevant to category/city first, then the rest.
 */
export function partitionEditorsForSelection(
  editors: AiEditorDocument[],
  opts: { categoryId?: string | null; citySlug?: string | null }
): { recommended: AiEditorDocument[]; others: AiEditorDocument[] } {
  const assignable = filterEditorsForCurrentHierarchy(
    editors.filter((e) => e.status === 'active' && isAssignableNewsEditor(e))
  )
  const categoryId = opts.categoryId?.trim() || ''
  const city = opts.citySlug?.trim().toLowerCase() || ''
  const recommended: AiEditorDocument[] = []
  const others: AiEditorDocument[] = []

  for (const editor of assignable) {
    const cityMatch =
      Boolean(city) &&
      (resolveEditorCitySlug(editor) === city || editor.slug === `yerel-${city}`)
    const categoryMatch = categoryId
      ? editorManagesCategory(editor, categoryId) ||
        (isYerelCategoryTree(categoryId) && editor.personaType === 'local_editor' && !resolveEditorCitySlug(editor))
      : false
    if (cityMatch || categoryMatch) recommended.push(editor)
    else others.push(editor)
  }

  // City-specific first within recommended
  recommended.sort((a, b) => {
    const aCity = city && resolveEditorCitySlug(a) === city ? 0 : 1
    const bCity = city && resolveEditorCitySlug(b) === city ? 0 : 1
    if (aCity !== bCity) return aCity - bCity
    return a.name.localeCompare(b.name, 'tr')
  })

  return { recommended, others }
}

/**
 * Full editorial routing with confidence + secondary desk.
 */
export function routeEditorialFromList(
  editors: AiEditorDocument[],
  input: EditorRouteInput
): EditorialRouteResult {
  const hint = input.text ? hintForEditorRouting(input.text) : null
  const categoryId = (input.categoryId || hint?.categoryId || '').trim() || null
  const cityRaw = input.citySlug || hint?.citySlug
  const citySlug = cityRaw
    ? normalizeCitySlug(cityRaw.includes('-') || /^[a-z0-9-]+$/.test(cityRaw) ? cityRaw : slugifyCity(cityRaw))
    : null
  const districtSlug = input.districtSlug || hint?.districtSlug || null
  const countrySlug = input.countrySlug || hint?.countrySlug || null

  const editor = pickAiEditorFromList(editors, {
    ...input,
    categoryId,
    citySlug,
    districtSlug,
    countrySlug,
  })

  const minConfidence = input.minConfidence ?? 0.55
  const confidence = hint?.confidence ?? (categoryId ? 0.75 : 0.4)
  let finalEditor = editor
  let reason = hint?.reason || (categoryId ? `kategori:${categoryId}` : 'genel yedek')
  let autoRouted = !input.preferredAiEditorId

  if (autoRouted && confidence < minConfidence) {
    finalEditor = findBySlug(editors, 'selin-aras') ?? editor
    reason = `düşük güven (${confidence.toFixed(2)}) → Genel Yayın`
  }

  let secondaryEditorSlug: string | null = null
  if (hint?.secondaryCategoryId) {
    secondaryEditorSlug = FALLBACK_CATEGORY_SLUG[hint.secondaryCategoryId] ?? null
  } else if (categoryId === 'yerel-haber' && hint?.reason.includes('yangın')) {
    secondaryEditorSlug = 'baran-eren'
  } else if (categoryId && SECONDARY_DESK_SLUG[categoryId]) {
    secondaryEditorSlug = SECONDARY_DESK_SLUG[categoryId]
  }

  if (secondaryEditorSlug && finalEditor?.slug === secondaryEditorSlug) {
    secondaryEditorSlug = null
  }

  return {
    editor: finalEditor,
    secondaryEditorSlug,
    categoryId,
    citySlug,
    districtSlug,
    countrySlug,
    confidence,
    reason,
    autoRouted,
  }
}

/**
 * Assign a persistent AI editor persona for a story.
 * Does not replace worker editorId — returns persona only.
 */
export async function routeAiEditor(input: EditorRouteInput): Promise<AiEditorDocument | null> {
  if (input.preferredAiEditorId) {
    const forced = await getAiEditorById(input.preferredAiEditorId)
    if (forced && forced.status === 'active') return forced
  }

  const editors = await activeEditors()
  const picked = pickAiEditorFromList(editors, input)
  // Roster rows are a field projection (FinOps); prompts need the full document.
  return picked ? ((await getAiEditorById(picked.id)) ?? picked) : null
}

export async function routeEditorial(input: EditorRouteInput): Promise<EditorialRouteResult> {
  if (input.preferredAiEditorId) {
    const forced = await getAiEditorById(input.preferredAiEditorId)
    if (forced && forced.status === 'active') {
      return {
        editor: forced,
        secondaryEditorSlug: null,
        categoryId: input.categoryId ?? null,
        citySlug: input.citySlug ?? null,
        districtSlug: input.districtSlug ?? null,
        countrySlug: null,
        confidence: 1,
        reason: 'manuel seçim',
        autoRouted: false,
      }
    }
  }
  const editors = await activeEditors()
  const routed = routeEditorialFromList(editors, input)
  if (routed.editor) {
    const full = await getAiEditorById(routed.editor.id)
    if (full) return { ...routed, editor: full }
  }
  return routed
}

export function authorFieldsFromEditor(editor: AiEditorDocument): {
  authorId: string
  authorUsername: string
  authorDisplayName: string
  authorPhotoURL: string | null
  author: string
  aiEditorId: string
} {
  return {
    authorId: editor.authorUid,
    authorUsername: editor.slug,
    authorDisplayName: editor.name,
    authorPhotoURL: editor.avatarUrl,
    author: editor.slug,
    aiEditorId: editor.id,
  }
}

/** Admin dropdown grouping label by desk / persona. */
export function editorSelectGroup(editor: AiEditorDocument): string {
  if (editor.personaType === 'columnist') return 'AI KÖŞE YAZARLARI'
  if (editor.personaType === 'local_editor') return 'YEREL'
  if (editor.personaType === 'breaking_editor') return 'SON DAKİKA'
  if (editor.personaType === 'senior_editor') return 'GENEL'
  if (editor.personaType === 'seo_editor' || editor.personaType === 'copy_editor' || editor.personaType === 'verification_editor') {
    return 'İÇ AJANLAR'
  }
  return (editor.desk || editor.primarySpecialization || 'MASA').toLocaleUpperCase('tr-TR')
}
