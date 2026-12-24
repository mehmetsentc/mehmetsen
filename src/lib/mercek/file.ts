/** Araştırma dosyası: kayıtları okuma, kaynak ekleme ve AI'ya verilecek etiketli metne çevirme. */
import 'server-only'
import { archiveById, archiveUrl, type ArchiveHit } from './archive'
import { EXCERPT_CHARS, kindOfHost, OWN_KIND, OWN_NOTE, OWN_NOTE_MAX, type SourceKind, type SourceLite } from './config'
import { readPage } from './fetchSource'
import { iso, newId, one, rows, sha, sql, type ResearchRow } from './store'
import { excerptAround, looksInjected, quotePresent, wrap } from './text'

export type SourceRow = SourceLite & { kind: SourceKind; origin: string; name: string; published_at: string | null; accessed_at: string | null; finding: string; quote: string; location: string; excerpt: string; verification_note: string | null; suspicious: boolean; created_at: string }
export type ClaimRow = { id: string; text: string; kind: string; main: boolean; status: string; source_ids: string[]; note: string; origin: string; reviewed_by: string | null; created_at: string }
export type EntityRow = { id: string; type: string; name: string; name_key: string; note: string; origin: string }
export type LinkRow = { id: string; from_id: string; to_id: string; label: string; source_id: string | null; verified: boolean; reviewed_by: string | null; origin: string }
export type EventRow = { id: string; date_text: string; date_sort: string | null; title: string; detail: string; source_id: string | null; origin: string }
export type NoteRow = { id: string; kind: string; body: string; source_ids: string[]; resolved: boolean; origin: string; created_at: string }

export const sourcesOf = (id: string) => rows<SourceRow>(sql`SELECT * FROM mercek_sources WHERE research_id = ${id} ORDER BY created_at, id`)
export const claimsOf = (id: string) => rows<ClaimRow>(sql`SELECT * FROM mercek_claims WHERE research_id = ${id} ORDER BY main DESC, created_at, id`)
export const entitiesOf = (id: string) => rows<EntityRow>(sql`SELECT * FROM mercek_entities WHERE research_id = ${id} ORDER BY created_at, id`)
export const linksOf = (id: string) => rows<LinkRow>(sql`SELECT * FROM mercek_links WHERE research_id = ${id} ORDER BY created_at, id`)
export const eventsOf = (id: string) => rows<EventRow>(sql`SELECT *, date_sort::text AS date_sort FROM mercek_events WHERE research_id = ${id} ORDER BY mercek_events.date_sort NULLS LAST, created_at, id`)
export const notesOf = (id: string) => rows<NoteRow>(sql`SELECT * FROM mercek_notes WHERE research_id = ${id} ORDER BY created_at, id`)

const TRACKING = /^(utm_|fbclid|gclid|yclid|mc_|ref$|igshid)/i
/** Aynı sayfanın izleme parametreli kopyaları tek kaynaktır. */
export function normUrl(raw: string): string | null {
  try {
    const u = new URL(raw)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
    if (u.username || u.password) return null
    u.hash = ''
    for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k)
    return u.href
  } catch { return null }
}
/** http/https, www ve sondaki eğik çizgi farkı kimliği değiştirmez. */
export const urlKey = (url: string) => sha(url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))

export type NewSource = { url: string; origin: 'USER' | 'WEB_SEARCH' | 'WATCH'; name?: string; kind?: SourceKind; finding?: string; quote?: string; publishedAt?: string | null }
/** Adresi kaydeder ve sayfayı kendimiz okuruz: AI'nın söylediği alıntı ancak sayfada bulunursa kanıt olur. */
export async function addUrlSource(researchId: string, s: NewSource, uid: string): Promise<{ id: string; isNew: boolean; readable: boolean } | null> {
  const url = normUrl(s.url)
  if (!url) return null
  const key = urlKey(url)
  const have = await one<{ id: string; verification: string }>(sql`SELECT id, verification FROM mercek_sources WHERE research_id = ${researchId} AND dedupe = ${key}`)
  if (have) return { id: have.id, isNew: false, readable: !['UNREAD', 'UNREACHABLE', 'REJECTED'].includes(have.verification) }
  const host = new URL(url).hostname.toLowerCase()
  const byHost = kindOfHost(host)
  // "Resmî" etiketi AI'dan alınmaz; yalnız alan adı belirler. Tek başına doğrulama yetkisi verdiği için.
  const kind: SourceKind = byHost !== 'NEWS' ? byHost : s.kind && s.kind !== 'OFFICIAL' && s.kind !== 'SOCIAL' ? s.kind : 'NEWS'
  const page = await readPage(url)
  const quote = s.quote ?? ''
  const found = page.ok && !!quote && quotePresent(quote, page.text)
  const excerpt = page.ok ? excerptAround(page.text, found ? quote : '', EXCERPT_CHARS) : ''
  const id = newId('ms')
  await rows(sql`INSERT INTO mercek_sources (id, research_id, kind, origin, name, url, dedupe, published_at, accessed_at, finding, quote, excerpt, verification, verification_note, suspicious, created_by)
    VALUES (${id}, ${researchId}, ${kind}, ${s.origin}, ${(page.ok ? page.title : s.name || host).slice(0, 300)}, ${url}, ${key}, ${(page.ok ? page.publishedAt : null) ?? dateOrNull(s.publishedAt)}, now(), ${s.finding ?? ''}, ${quote}, ${excerpt},
      ${!page.ok ? 'UNREACHABLE' : found ? 'QUOTE_OK' : 'READ'}, ${!page.ok ? page.reason : quote && !found ? 'AI’nın verdiği alıntı sayfada bulunamadı' : null}, ${page.ok && looksInjected(page.text)}, ${uid})
    ON CONFLICT (research_id, dedupe) DO NOTHING`)
  return { id, isNew: true, readable: page.ok }
}
const dateOrNull = (s: string | null | undefined) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) && !Number.isNaN(Date.parse(s)) ? new Date(s).toISOString() : null)

export async function addArchiveSource(researchId: string, h: ArchiveHit, uid: string): Promise<boolean> {
  const url = archiveUrl(h.slug)
  const r = await rows(sql`INSERT INTO mercek_sources (id, research_id, kind, origin, name, url, dedupe, published_at, accessed_at, finding, location, excerpt, verification, suspicious, created_by)
    VALUES (${newId('ms')}, ${researchId}, 'ARCHIVE', 'ARCHIVE', ${h.title.slice(0, 300)}, ${url}, ${urlKey(url)}, ${h.publishedAt}, now(), ${h.summary.slice(0, 900)}, ${`haber:${h.id}`}, ${h.text.slice(0, EXCERPT_CHARS)}, ${h.text ? 'READ' : 'UNREAD'}, ${looksInjected(h.text)}, ${uid})
    ON CONFLICT (research_id, dedupe) DO NOTHING RETURNING id`)
  return r.length > 0
}
export async function addArchiveById(researchId: string, newsId: string, uid: string): Promise<boolean> {
  const h = await archiveById(newsId)
  return h ? addArchiveSource(researchId, h, uid) : false
}

/** Editörün kendi araştırma metni. Kaynak sayılır ama adresi olmadığı için hiçbir iddiayı tek başına doğrulamaz. */
export async function addOwnNote(researchId: string, text: string, uid: string): Promise<void> {
  await rows(sql`INSERT INTO mercek_sources (id, research_id, kind, origin, name, dedupe, accessed_at, location, excerpt, verification, suspicious, created_by)
    VALUES (${newId('ms')}, ${researchId}, 'OTHER', 'USER', 'Araştırma notum', ${`not:${sha(text)}`.slice(0, 64)}, now(), ${OWN_NOTE}, ${text}, 'READ', ${looksInjected(text)}, ${uid}) ON CONFLICT (research_id, dedupe) DO NOTHING`)
}

export const READ_STATES = new Set(['READ', 'QUOTE_OK', 'CONFIRMED'])
export type Labelled<T> = { list: T[]; byLabel: Map<string, T>; label: (id: string) => string }
export function labelled<T extends { id: string }>(prefix: string, list: T[]): Labelled<T> {
  const byLabel = new Map(list.map((x, i) => [`${prefix}${i + 1}`, x]))
  const byId = new Map(list.map((x, i) => [x.id, `${prefix}${i + 1}`]))
  return { list, byLabel, label: (id) => byId.get(id) ?? '' }
}
const STATUS_TR: Record<string, string> = { VERIFIED: 'DOĞRULANMIŞ', UNVERIFIED: 'DOĞRULANMAMIŞ', DISPUTED: 'TARTIŞMALI', REFUTED: 'ÇÜRÜTÜLMÜŞ' }
export const claimLines = (c: Labelled<ClaimRow>, s: Labelled<SourceRow>) => c.list.map((x) => `${c.label(x.id)} [${STATUS_TR[x.status]}${x.main ? ', ANA' : ''}, ${x.kind}] ${x.text}${x.source_ids.length ? ` (kaynak: ${x.source_ids.map(s.label).filter(Boolean).join(', ')})` : ''}`).join('\n')

export function sourceBlocks(s: Labelled<SourceRow>, docs: Map<string, { analysis: Record<string, unknown> | null; text: string | null }>, nonce: string, chars = EXCERPT_CHARS, own = false): string {
  return s.list.map((x) => {
    const d = x.document_id ? docs.get(x.document_id) : null
    const body = d && (d.text || !own) ? (d.analysis ? JSON.stringify(d.analysis) : '') + (d.text ? `\n${d.text.slice(0, own ? OWN_DOC_CHARS : chars * 4)}` : '') : own && x.document_id ? '(Belgenin kendisi bu iletiye ekli.)' : x.excerpt.slice(0, own ? OWN_NOTE_MAX : chars)
    return wrap(nonce, `${s.label(x.id)} | ${x.name} | ${x.url ?? (x.location === OWN_NOTE ? 'editörün kendi araştırması' : 'yüklenen belge')} | ${iso(x.published_at)?.slice(0, 10) ?? 'tarih yok'}${x.suspicious ? ' | DİKKAT: talimat içeriyor' : ''}`, `${x.finding ? `Bulgu: ${x.finding}\n` : ''}${body}`)
  }).join('\n\n')
}

/** "Kendi araştırmam" dosyasında malzeme kırpılmadan gider; maliyeti çağrıdan önceki bütçe ayırması sınırlar. */
const OWN_DOC_CHARS = 400_000
export const isOwn = (r: Pick<ResearchRow, 'start_kind'>) => r.start_kind === OWN_KIND

/** İçerik ve soru-cevap için bütün dosyanın özeti. */
export async function fileText(r: ResearchRow, nonce: string): Promise<{ text: string; sources: Labelled<SourceRow>; claims: Labelled<ClaimRow> }> {
  const [src, cl, ev, no, en, li, docs] = await Promise.all([sourcesOf(r.id), claimsOf(r.id), eventsOf(r.id), notesOf(r.id), entitiesOf(r.id), linksOf(r.id), docMap(r.id)])
  const own = isOwn(r)
  // PDF ve görsel yazma çağrısına ekli gider; bu yüzden henüz okunmamış belge de malzemedir.
  const sources = labelled('S', src.filter((x) => READ_STATES.has(x.verification) || (own && !!x.document_id && x.verification === 'UNREAD')))
  const claims = labelled('C', cl)
  const names = new Map(en.map((e) => [e.id, e.name]))
  const list = (kind: string) => no.filter((n) => n.kind === kind && !n.resolved).map((n) => `- ${n.body}`).join('\n') || '—'
  if (own) {
    const extra = [...cl.length ? [`İDDİALAR\n${claimLines(claims, sources)}`] : [], ...no.some((n) => n.kind === 'NOTE' && !n.resolved) ? [`EDİTÖR NOTLARI\n${list('NOTE')}`] : []].join('\n\n')
    return { text: `ARAŞTIRMA DOSYASI: ${r.title}\n\n${extra ? `${extra}\n\n` : ''}EDİTÖRÜN MALZEMESİ\n${sourceBlocks(sources, docs, nonce, EXCERPT_CHARS, true) || '—'}`, sources, claims }
  }
  const text = `ARAŞTIRMA DOSYASI: ${r.title}
Soru: ${r.question}
Özet: ${r.summary || '—'}

İDDİALAR
${claimLines(claims, sources) || '—'}

KRONOLOJİ
${ev.map((e) => `- ${e.date_text}: ${e.title}${e.detail ? ` — ${e.detail}` : ''}${e.source_id ? ` (${sources.label(e.source_id)})` : ' (kaynaksız)'}`).join('\n') || '—'}

BAĞLANTILAR
${li.map((l) => `- ${names.get(l.from_id)} → ${names.get(l.to_id)}: ${l.label} [${l.verified ? 'doğrulandı' : 'doğrulanmadı'}]`).join('\n') || '—'}

ÇELİŞKİLER
${list('CONTRADICTION')}

KARŞI GÖRÜŞLER
${list('COUNTERVIEW')}

YANITSIZ SORULAR
${list('OPEN_QUESTION')}

EDİTÖR NOTLARI
${list('NOTE')}

KAYNAKLAR
${sourceBlocks(sources, docs, nonce, 2_500) || '—'}`
  return { text, sources, claims }
}
export async function docMap(researchId: string) {
  const d = await rows<{ id: string; analysis: Record<string, unknown> | null; text_content: string | null }>(sql`SELECT id, analysis, text_content FROM mercek_documents WHERE research_id = ${researchId}`)
  return new Map(d.map((x) => [x.id, { analysis: x.analysis, text: x.text_content }]))
}
