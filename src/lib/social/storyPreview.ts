/** Hikâye özetinin yayın kuralı (publishOneSocial ile aynı sıra): kaynağa göre onar, tam cümlede bitir. Saf; I/O yok. */
import { articleBlocksToPlainText, type ArticleBlock } from '@/lib/articleBlocks'
import { stripHtmlToNewsPlainText } from '@/lib/stripHtmlToNewsPlainText'
import { clampAtWordBoundary, clampCompleteSentences } from './feedCaption'
import { isGarbledSocialCopy, repairSocialCopyAgainstSource } from './socialFactualFidelity'

const asSentence = (s: string) => (/[.!?…]["'»”’)\]]*$/.test(s) ? s : `${s}.`)
const plain = (v: unknown) => (typeof v === 'string' ? stripHtmlToNewsPlainText(v).replace(/\s+/g, ' ').trim() : '')

/** publishOneSocial'ın gövde sırası */
function bodyOf(d: Record<string, unknown>): string {
  const blocks = Array.isArray(d.bodyBlocks) && d.bodyBlocks.length ? articleBlocksToPlainText(d.bodyBlocks as ArticleBlock[]) : ''
  return plain(d.content) || plain(d.body) || plain(blocks) || plain(d.htmlContent)
}

export function storyPreviewSummary(wanted: string, d: Record<string, unknown>): string {
  const title = plain(d.title)
  const spot = plain(d.spot ?? d.summary ?? d.description ?? d.feedTeaser)
  const fallback = spot ? clampCompleteSentences(asSentence(spot), 200, 232) : `${clampAtWordBoundary(title, 120)}.`
  let out = repairSocialCopyAgainstSource(wanted || fallback, title, bodyOf(d).slice(0, 2000) || spot)
  if (isGarbledSocialCopy(out)) out = fallback
  return clampCompleteSentences(out.replace(/\s+/g, ' ').trim(), 200, 232)
}
