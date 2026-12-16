/**
 * Ham (AI yazmadan kalmış) taslak koruması — 16 Ara 2026.
 *
 * AI yanıt veremeyince yazar kaynağın ham metnini döndürür ve bu metin taslak olur.
 * «Onayla» o metni olduğu gibi yayımlıyordu. Artık onay anında önce AI yazar;
 * yazamazsa haber yayımlanmaz, sırada kalır.
 *
 * Yalnız metin alanları değişir: il/ilçe, kategori, görsel, editör ve öne çıkarma
 * seçimleri (insan düzeltmiş olabilir) korunur.
 */
import { buildBodyBlocksFromAi } from '@/lib/articleBlocksFromAi'
import { articleBlocksToPlainText } from '@/lib/articleBlocks'
import { isUgcDraft } from '@/lib/editorial/ugcPublicationBoundary'

export const RAW_DRAFT_AI_FAILED_TR =
  'Bu haber henüz ham metin; AI şu an yazamadı, bu yüzden yayımlanmadı. Birazdan yeniden onaylayın veya «AI hazırla» ile yazdırın.'

/** Yazarın ham yedeği en çok 800 karakterdir; spot ve görsel yazısı da gövdeye eklenir. */
const LEGACY_RAW_MAX_CHARS = 1500

type Doc = Record<string, unknown>

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const norm = (v: unknown): string => str(v).replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR')

/** Metin AI'dan mı geçti? `aiFallback` yeni kayıtlarda açıkça yazılır; eskiler izlerinden tanınır. */
export function isRawFallbackDoc(doc: Doc | null | undefined): boolean {
  if (!doc || isUgcDraft(doc)) return false
  if (doc.aiFallback === true) return true
  if (doc.aiFallback === false) return false

  // Eski kayıt: ham yedek, kaynak başlığını aynen taşır ve ara başlığı yoktur.
  if (doc.aiGenerated !== true || !str(doc.sourceUrl)) return false
  // Trend / influencer masaları metni kendisi üretir, kaynak başlığı zaten aynıdır.
  if (doc.editorType === 'trend' || doc.editorType === 'influencer') return false
  const title = norm(doc.title)
  if (!title || title !== norm(doc.originalTitle)) return false
  const body = str(doc.content) || str(doc.description)
  if (body.length > LEGACY_RAW_MAX_CHARS || /^#{2,3}\s/m.test(body)) return false
  const blocks = Array.isArray(doc.bodyBlocks) ? (doc.bodyBlocks as Array<{ type?: string }>) : []
  return !blocks.some((b) => b?.type === 'heading')
}

/** İnsan metni değiştirdiyse artık ham sayılmaz (onayda üzerine yazılmasın). */
export function humanEditClearsRawFallback(prev: Doc | undefined, update: Doc): boolean {
  const next = norm(update.content) || norm(update.description)
  if (!next) return false
  return next !== (norm(prev?.content) || norm(prev?.description))
}

/** Ham belgeyi AI ile yazar ve güncellenecek alanları döndürür. AI yazamazsa hata fırlatır. */
export async function writeRawFallbackDoc(doc: Doc): Promise<Doc> {
  const { runWithAiUsageContext } = await import('@/lib/ai/usage/context')
  const { isManualEditorAiEnabled } = await import('@/services/crawler/automatedAiPolicy')
  if (!isManualEditorAiEnabled()) throw new Error(RAW_DRAFT_AI_FAILED_TR)

  const originalTitle = str(doc.originalTitle) || str(doc.title)
  const stored = str(doc.content) || str(doc.description)
  const sourceUrl = str(doc.sourceUrl)

  // Taslaktaki ham metin 800 karakterde kesilmiştir; tam kaynak varsa o kullanılır.
  let originalContent = stored
  if (/^https?:/i.test(sourceUrl)) {
    try {
      const { fetchArticleEnrichment } = await import('@/services/rss/articleFetcher')
      const fetched = (await fetchArticleEnrichment(sourceUrl, 15_000, { title: originalTitle }))?.bodyText?.trim() ?? ''
      if (fetched.length > stored.length) originalContent = fetched
    } catch {
      /* kaynak açılmadı: eldeki metinle yazılır */
    }
  }

  const written = await runWithAiUsageContext({ ingestionLane: 'manual_editor' }, async () => {
    const { writeArticle } = await import('@/services/newsroom/editors/stage1_contentWriter')
    const persona = await personaPrompt(doc, { originalTitle, originalContent, sourceUrl })
    return writeArticle({
      sourceLabel: str(doc.sourceLabel) || str(doc.source) || 'NaHaber',
      originalTitle,
      originalSummary: str(doc.summary) || str(doc.spot),
      originalContent,
      sourceUrl,
      ...persona,
    })
  })
  if (!written.aiWritten) throw new Error(RAW_DRAFT_AI_FAILED_TR)

  const { guardPartyTitles } = await import('@/services/newsroom/partyTitleGuard')
  const { fields } = guardPartyTitles(`${originalTitle}\n${originalContent}`, {
    title: written.title,
    spot: written.spot,
    summary: written.summary,
    content: written.content,
    seoTitle: written.seoTitle,
    seoDescription: written.seoDescription,
  })

  const imageUrl = str(doc.coverImageUrl) || str(doc.thumbnail)
  const bodyBlocks = buildBodyBlocksFromAi({
    title: fields.title,
    spot: fields.spot || fields.summary,
    summary: fields.summary,
    content: fields.content,
    imageUrl: imageUrl || undefined,
    imageCaption: fields.title,
  })
  const body = articleBlocksToPlainText(bodyBlocks) || fields.content
  const words = fields.content.split(/\s+/).filter(Boolean).length
  return {
    title: fields.title,
    spot: fields.spot || fields.summary,
    summary: fields.summary,
    description: body,
    content: body,
    bodyBlocks,
    htmlContent: '',
    articleLayout: bodyBlocks.some((b) => b.type === 'heading') ? 'longform' : 'standard',
    seoTitle: fields.seoTitle || fields.title,
    seoDescription: fields.seoDescription || fields.summary,
    readingTimeMinutes: Math.max(1, Math.ceil(words / 200)),
    seoWordCount: words,
    aiFallback: false,
    updatedAt: Date.now(),
  }
}

/** Haberin kendi editörünün üslubu; kurulamazsa varsayılan talimatla yazılır. */
async function personaPrompt(
  doc: Doc,
  src: { originalTitle: string; originalContent: string; sourceUrl: string }
) {
  try {
    const { routeAiEditor } = await import('@/lib/ai/editorial/editorRouter')
    const { buildEditorPrompt } = await import('@/lib/ai/editorial/promptBuilder')
    const { resolveModelForEditor } = await import('@/lib/ai/editorial/modelRouter')
    const categoryId = str(doc.categoryId) || str(doc.category) || undefined
    const editor = await routeAiEditor({
      categoryId,
      isBreaking: doc.isBreaking === true,
      preferredAiEditorId: str(doc.aiEditorId) || undefined,
      articleFormat: 'standard',
      text: `${src.originalTitle}\n${src.originalContent}`.slice(0, 4000),
      citySlug: str(doc.citySlug) || null,
    })
    if (!editor) return {}
    const built = await buildEditorPrompt({
      editor,
      task: 'news',
      sourceTitle: src.originalTitle,
      sourceBody: src.originalContent,
      sourceUrl: src.sourceUrl,
      categoryId,
      province: str(doc.city) || undefined,
      district: str(doc.district) || undefined,
      includePastNews: false,
    })
    return {
      systemPromptOverride: built.system,
      userPromptOverride: built.user,
      sourceAlreadyIncluded: built.includesSource || undefined,
      model: resolveModelForEditor(editor, 'news').model,
      temperature: editor.temperature,
    }
  } catch (err) {
    console.warn('[rawFallbackDraft] persona kurulamadı:', err instanceof Error ? err.message : err)
    return {}
  }
}
