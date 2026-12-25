/**
 * Multi-Stage Editor Orchestrator
 *
 * 4 aşamalı AI editör zinciri:
 *   Stage 1: Content Writer  — ham RSS → profesyonel Türkçe haber
 *   Stage 2: Fact Checker    — kalite + tutarlılık kontrolü
 *   Stage 3: Category Editor — kategori + isBreaking + konum
 *   Stage 4: Gate Keeper     — yayınla / taslağa al / atla kararı
 *
 * Pipeline'ın beklediği AiRewriteResult formatına dönüştürür.
 */

import { finalRead } from '@/lib/ai/editorial/finalRead'
import { finalReadAsk } from '@/lib/ai/editorial/finalReadAsk'
import { writeArticle } from './stage1_contentWriter'
import { describeGoalFixes, guardGoalFields } from '@/lib/ai/editorial/goalTally'
import { fixHeadlineFocus } from '@/lib/ai/editorial/headlineFocus'
import { quickFactCheck } from './stage2_factChecker'
import { classifyArticle, type CategoryResult } from './stage3_categoryEditor'
import { gateKeep } from './stage4_gateKeeper'
import { describeRoleFixes, guardArticleRoles } from '@/lib/ai/editorial/roleGuard'
import type { AiRewriteResult } from '@/services/aiNewsEditor'
import type { GenerationReason } from '@/lib/ai/usage/generationReason'
import { recordAiRequestUsage } from '@/lib/ai/usage/telemetry'
import { combinedSourceText, countPlainWords, newsBodyFloor } from '@/lib/contentQuality'
import {
  attachStage1RetryOptimizationContext,
  normalizeQualityRetryTriggers,
} from '@/lib/ai/stage1RetryOptimization'
import { getAiUsageContext } from '@/lib/ai/usage/context'
import {
  cloneStage3Classification,
  recordStage3Reuse,
  shouldReuseStage3OnQualityRetry,
} from '@/lib/ai/stage3QualityRetryReuse'
import {
  evaluateArticleCompleteness,
  type CompletenessDiscardReason,
} from '@/services/newsroom/pipelineQualityDiscard'
import {
  isStage1FailFastEnabled,
  recordStage1FailFastTelemetry,
} from '@/services/newsroom/stage1FailFast'

export interface MultiStageInput {
  sourceLabel: string
  originalTitle: string
  originalSummary: string
  originalContent: string
  sourceUrl: string
  forcedCategoryId?: string
  /** V2 persona context — optional */
  systemPromptOverride?: string
  userPromptOverride?: string
  /** From buildEditorPrompt.includesSource — Stage1 must not duplicate RSS. */
  sourceAlreadyIncluded?: boolean
  writerModel?: string
  aiEditorId?: string
  /** Yeniden yazım: gate nedenleri */
  revisionHints?: string[]
  previousDraft?: { title: string; spot: string; content: string }
  generationReason?: GenerationReason
  retryTriggers?: string[]
  /** Persona temperature forwarded to Stage 1. */
  temperature?: number
  /** First successful DeepSeek Stage3 — reused only on quality_retry. */
  previousStage3?: CategoryResult
  /** AI-FOLLOWUP-1: tarih + takip talimatı (Stage 1 sistem talimatına eklenir). */
  editorialContext?: string
  /** AI-FOLLOWUP-1: takip haberinde daha önce yayımlanan aynı olay manşetleri (Stage 4 tekrar denetimi). */
  previousTitles?: string[]
  /** Gelişme haberi mi (takip işareti ya da önceki haberimiz var) */
  developing?: boolean
}

export interface MultiStageResult extends AiRewriteResult {
  /**
   * Gate keeper kararı.
   * 'publish' → pipeline otomatik yayınlar
   * 'draft'   → pipeline taslağa alır
   * 'skip'    → pipeline atlar (teknik içerik vs.)
   */
  gateDecision: 'publish' | 'draft' | 'skip'
  gateReasons: string[]
  publishScore: number
  aiEditorId?: string
  promptVersions?: Record<string, number>
  /** Pre-gateKeep Stage3 result. Heuristic fallback is not reused. */
  stage3Classification?: CategoryResult
  stage1FailFastTriggered?: boolean
  stage1FailFastReason?: 'body_too_short' | 'incomplete_text'
  stage3Suppressed?: boolean
}

export async function runMultiStageEditor(input: MultiStageInput): Promise<MultiStageResult> {
  const startMs = Date.now()
  console.log(`[multiStage] başlıyor: "${input.originalTitle.slice(0, 60)}"`)

  // ── Stage 1: Content Writer ──────────────────────────────────────────────────
  const written = await writeArticle({
    sourceLabel: input.sourceLabel,
    originalTitle: input.originalTitle,
    originalSummary: input.originalSummary,
    originalContent: input.originalContent,
    sourceUrl: input.sourceUrl,
    systemPromptOverride: input.systemPromptOverride,
    userPromptOverride: input.userPromptOverride,
    sourceAlreadyIncluded: input.sourceAlreadyIncluded,
    model: input.writerModel,
    revisionHints: input.revisionHints,
    previousDraft: input.previousDraft,
    generationReason: input.generationReason,
    retryTriggers: input.retryTriggers,
    temperature: input.temperature,
    editorialContext: input.editorialContext,
  })

  // ── MANŞET ODAĞI (24 Ara 2026): her kategoride, editör onaylı haberde de ─────
  // Başlık kaynağın manşetindeki haberi söylemiyorsa yalnız başlık ve giriş bir kez düzelttirilir.
  // Düzelmezse haber eskisi gibi sürer; yalnız günlüğe yazılır (yayın akışı değişmez).
  if (written.aiWritten && process.env.DEEPSEEK_API_KEY?.trim()) {
    const sourceBody = combinedSourceText(input.originalContent, input.originalSummary)
    const focus = await fixHeadlineFocus(
      written,
      { sourceTitle: input.originalTitle, sourceBody, previousTitles: input.previousTitles, developing: !!input.developing, facts: `${input.originalTitle}\n${sourceBody}` },
      askHeadlineEditor
    )
    if (focus.changed) {
      console.log(`[multiStage] manşet kaynağın konusuna çekildi: "${written.title.slice(0, 60)}" → "${focus.fields.title.slice(0, 60)}"`)
      Object.assign(written, focus.fields)
    } else if (focus.issue) {
      console.warn(`[multiStage] manşet odağı düzelmedi: "${written.title.slice(0, 60)}" (kaynak: "${input.originalTitle.slice(0, 60)}")`)
    }
  }

  // ── AI-ROLE-1: kişi unvanları kaynağa göre (model eski unvan ekleyebiliyor) ──
  if (written.aiWritten) {
    const roleSource = [input.originalTitle, input.originalSummary, input.originalContent].join('\n')
    const guarded = guardArticleRoles(
      {
        title: written.title,
        spot: written.spot,
        summary: written.summary,
        content: written.content,
        seoTitle: written.seoTitle,
        seoDescription: written.seoDescription,
      },
      roleSource
    )
    if (guarded.fixes.length > 0) {
      Object.assign(written, guarded.fields)
      console.warn(`[multiStage] unvan düzeltildi (${guarded.fixes.length}): ${describeRoleFixes(guarded.fixes)}`)
    }
    // Golcülerin gol sayısı kaynağın listesine göre (yalnız liste skorla tutuyorsa)
    const goals = guardGoalFields({ title: written.title, spot: written.spot, summary: written.summary, content: written.content, seoTitle: written.seoTitle, seoDescription: written.seoDescription }, roleSource)
    if (goals.fixes.length > 0) {
      Object.assign(written, goals.fields)
      console.warn(`[multiStage] gol sayısı düzeltildi: ${describeGoalFixes(goals.fixes)}`)
    }
  }

  // ── SON OKUMA (25 Ara 2026): bitmiş metin kaynakla karşılaştırılır; kim kime, kimin sözü, ne zaman ──
  if (written.aiWritten && process.env.DEEPSEEK_API_KEY?.trim()) {
    const sourceText = combinedSourceText(input.originalContent, input.originalSummary)
    const read = await finalRead(
      { title: written.title, spot: written.spot, summary: written.summary, content: written.content, seoTitle: written.seoTitle, seoDescription: written.seoDescription },
      [input.originalTitle, sourceText, input.editorialContext].filter((x) => typeof x === 'string' && x.trim()).join('\n\n'),
      finalReadAsk('stage1_final_read'),
      { minWords: newsBodyFloor(sourceText) }
    )
    if (read.applied.length) Object.assign(written, read.fields)
  }

  // ── Stage 2: Fact Checker ────────────────────────────────────────────────────
  const factCheck = quickFactCheck({
    original: {
      title: input.originalTitle,
      summary: input.originalSummary,
      content: input.originalContent,
    },
    written,
  })

  const minWords = newsBodyFloor(combinedSourceText(input.originalContent, input.originalSummary))
  const completeness = evaluateArticleCompleteness({
    minWords,
    title: written.title,
    spot: written.spot,
    summary: written.summary,
    description: written.content,
  })
  const suppressStage3 =
    isStage1FailFastEnabled() &&
    (completeness.reason === 'body_too_short' || completeness.reason === 'incomplete_text')

  // ── Stage 3: Category Editor ─────────────────────────────────────────────────
  // quality_retry reuses the first successful DeepSeek classification.
  // Clone before gateKeep — gateKeep may mutate categoryId / isBreaking.
  let category: CategoryResult
  let stage3Classification: CategoryResult
  let stage3Suppressed = false
  const previous = input.previousStage3
  if (suppressStage3) {
    stage3Suppressed = true
    category = failFastStage3Placeholder(input.forcedCategoryId)
    stage3Classification = cloneStage3Classification(category)
    recordStage1FailFastTelemetry({
      reason: completeness.reason as CompletenessDiscardReason,
      completeness,
      downstreamAiSuppressed: true,
      estimatedRequestsAvoided: 1,
      operation: 'stage3_suppressed',
    })
    console.warn(
      `[multiStage] Stage1 fail-fast — Stage3 skipped (${completeness.reason}, words=${completeness.wordCount})`
    )
  } else if (
    shouldReuseStage3OnQualityRetry({
      generationReason: input.generationReason,
      previousStage3: previous,
    }) &&
    previous
  ) {
    stage3Classification = cloneStage3Classification(previous)
    category = cloneStage3Classification(stage3Classification)
    recordStage3Reuse({ category: stage3Classification, generationReason: input.generationReason })
    console.log(
      `[multiStage] Stage3 reuse (quality_retry): ${stage3Classification.categoryId}`
    )
  } else {
    category = await classifyArticle(written, input.sourceLabel, input.forcedCategoryId)
    stage3Classification = cloneStage3Classification(category)
  }

  // ── Stage 4: Gate Keeper ─────────────────────────────────────────────────────
  const gate = gateKeep({ written, factCheck, category, previousTitles: input.previousTitles, sourceTitle: input.originalTitle, developing: input.developing })

  const durationMs = Date.now() - startMs
  console.log(
    `[multiStage] tamamlandı ${durationMs}ms: "${written.title.slice(0, 50)}" → ` +
    `${category.categoryId} | ${gate.decision} (skor: ${gate.publishScore}) | ` +
    `AI: ${written.aiWritten ? 'evet' : 'hayır'}`
  )

  if (gate.reasons.length > 0) {
    console.log(`[multiStage] gate notları: ${gate.reasons.join('; ')}`)
  }

  const cohort = attachStage1RetryOptimizationContext()
  const ctx = getAiUsageContext()
  recordAiRequestUsage({
    success: true,
    agentName: 'stage4_gate',
    operation: 'gate_keep',
    provider: 'heuristic',
    promptVariant: cohort === 'off' ? undefined : cohort,
    canaryBucket: ctx?.retryOptBucket,
    outputChars: written.content.length,
    outputWordCount: countPlainWords(written.content),
    gateDecision: gate.decision,
    publishScore: gate.publishScore,
    categoryConfidence: written.aiWritten ? category.confidence : 0,
    requiredFieldsPresent: Boolean(written.title && written.spot && written.summary && written.content),
    schemaValid: written.aiWritten,
    retryTriggers: normalizeQualityRetryTriggers({
      minWords,
      gateDecision: gate.decision,
      gateReasons: gate.reasons,
      publishScore: gate.publishScore,
      categoryConfidence: written.aiWritten ? category.confidence : 0,
      title: written.title,
      spot: written.spot,
      summary: written.summary,
      description: written.content,
      aiWritten: written.aiWritten,
      shortContent: factCheck.shortContent,
    }),
  })

  // ── AiRewriteResult'a dönüştür ───────────────────────────────────────────────
  const tags = [...category.tags]
  if (category.city) {
    const cityTag = category.city.toLocaleLowerCase('tr-TR').replace(/\s+/g, '-')
    if (!tags.includes(cityTag)) tags.unshift(cityTag)
  }

  return {
    // AiRewriteResult alanları
    title: written.title,
    spot: written.spot || written.summary,
    summary: written.summary,
    description: written.content,
    seoTitle: written.seoTitle,
    seoDescription: written.seoDescription,
    categoryId: category.categoryId,
    // categoryConfidence: 0 = ham fallback sinyali (pipeline bunu kontrol eder)
    categoryConfidence: written.aiWritten ? category.confidence : 0,
    isBreaking: category.isBreaking,
    city: category.city,
    district: category.district,
    country: category.country,
    tags,
    // Ekstra alanlar
    gateDecision: gate.decision,
    gateReasons: gate.reasons,
    publishScore: gate.publishScore,
    aiEditorId: input.aiEditorId,
    stage3Classification,
    stage1FailFastTriggered: suppressStage3,
    stage1FailFastReason: suppressStage3 ? completeness.reason ?? undefined : undefined,
    stage3Suppressed,
  }
}

/** Manşet editörü: tek, kısa çağrı. */
async function askHeadlineEditor(system: string, user: string): Promise<Record<string, unknown>> {
  const { deepseekChatCompletion } = await import('@/lib/ai/deepseekClient')
  const raw = await deepseekChatCompletion({
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    temperature: 0.4,
    maxTokens: 1100,
    timeoutMs: 20_000,
    disableThinking: true,
    jsonMode: true,
    telemetry: { agentName: 'stage1_headline', operation: 'headline_focus_fix', attempt: 1, promptVersion: 'headline-focus:v2' },
  })
  return JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0] ?? raw) as Record<string, unknown>
}

function failFastStage3Placeholder(forcedCategoryId?: string): CategoryResult {
  return {
    categoryId: forcedCategoryId || 'gundem',
    isBreaking: false,
    confidence: 50,
    city: null,
    district: null,
    country: 'Türkiye',
    tags: [],
    reason: 'stage1_fail_fast_stage3_skipped',
    source: 'heuristic',
  }
}
