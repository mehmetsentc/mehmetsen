/**
 * HABER GÖVDESİ → SESLENDİRME KAYNAĞI (18 Ara 2026). Saf modül; I/O yok.
 *
 * Haberlerin «content» alanı düz metindir: ara başlıklar işaretsiz, noktasız satırlar olarak durur
 * («Araçlara el konuldu»). Satırlar boşlukla birleştirilince başlık sonraki cümleye yapışıyor,
 * aynı bilgi iki kez okunuyordu. Burada ara başlıklar atılır, kalan her satır noktayla biter.
 */
import { stripHtmlToNewsPlainText } from '@/lib/stripHtmlToNewsPlainText'

/** HTML ara başlıklarını (h1–h6) ve markdown başlık satırlarını metinden çıkarır. */
export function dropHeadings(html: string): string {
  return html.replace(/<h[1-6]\b[^>]*>[\s\S]*?<\/h[1-6]>/gi, '\n').replace(/(^|\n)[ \t]*#{1,6}[ \t][^\n]*/g, '$1')
}

type LooseBlock = { type?: unknown; text?: unknown; items?: unknown }

const norm = (s: string) =>
  s.replace(/[*_#]+/g, '').replace(/[’`]/g, "'").replace(/[.!?:…\s]+$/u, '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('tr-TR')

const CLOSED = /[.!?…]["'”’»)\]]*$/u
/** Ara başlık en çok bu kadar uzundur; daha uzunu noktası unutulmuş cümledir. */
const HEADING_MAX_WORDS = 12

/** Noktasız satırı cümle yapar: «şunları söyledi:» → «şunları söyledi.» */
function closeSentence(line: string): string {
  return CLOSED.test(line) ? line : `${line.replace(/[\s,;:–-]+$/u, '')}.`
}

/**
 * Düz metin satırlarından ara başlıkları ayıklar. `blocks` verilirse başlık ve liste satırları
 * kesin bilinir; verilmezse ya da eşleşmezse biçimden anlaşılır: kısa, noktasız (ya da tek
 * başına kısa soru olan) ve ardından tam cümleli bir satır gelen satır başlıktır.
 */
export function newsLinesWithoutHeadings(text: string, blocks?: unknown): string[] {
  const list = Array.isArray(blocks) ? (blocks as LooseBlock[]) : []
  const known = new Set(list.filter((b) => b?.type === 'heading' && typeof b.text === 'string').map((b) => norm(b.text as string)))
  const items = new Set(list.filter((b) => b?.type === 'list' && Array.isArray(b.items)).flatMap((b) => (b.items as unknown[]).filter((x): x is string => typeof x === 'string').map(norm)))
  const lines = text
    .split(/\n+/)
    .map((raw) => ({ bullet: /^\s*(?:[-*•–]|\d{1,2}[.)])\s+/u.test(raw), t: raw.replace(/^\s*(?:[-*•–]|\d{1,2}[.)])\s+/u, '').replace(/\*\*|__/g, '').replace(/\s+/g, ' ').trim() }))
    .filter((l) => l.t)
  const out: string[] = []
  lines.forEach(({ t, bullet }, i) => {
    const key = norm(t)
    const isItem = bullet || items.has(key)
    if (!isItem) {
      if (known.has(key)) return
      const short = t.split(' ').length <= HEADING_MAX_WORDS
      const next = lines[i + 1]
      const question = /\?["'”’»)]*$/u.test(t) && !/[.!?…].*\?/u.test(t)
      if (short && next && !/:$/.test(t) && (question || (!CLOSED.test(t) && (next.bullet || CLOSED.test(next.t) || known.has(norm(next.t)))))) return
    }
    out.push(closeSentence(t))
  })
  return out
}

/** Haber gövdesi → satırları korunmuş düz metin (tablo satırı = bir satır); fikstür, puan durumu ve skor listesi buradan okunur. */
export function newsSourceLines(raw: string, max = 6000): string {
  if (!raw) return ''
  const flat = raw.replace(/<\/t[dh]>\s*/gi, ' ').replace(/<\/tr>/gi, '<br>')
  return stripHtmlToNewsPlainText(flat).replace(/(^|\n)#{1,6} ?/g, '$1').replace(/\*\*|__/g, '').replace(/[ \t]+/g, ' ').slice(0, max)
}

/** Haber gövdesi (HTML, markdown ya da düz metin) → ara başlıksız, cümle cümle düz metin. */
export function spokenSourceText(raw: string, blocks?: unknown): string {
  if (!raw) return ''
  return newsLinesWithoutHeadings(stripHtmlToNewsPlainText(dropHeadings(raw)).replace(/(^|\n)#{1,6}[^\n]*/g, '$1'), blocks).join(' ')
}
