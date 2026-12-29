/**
 * KANIT OKUMASI (saf) — kaynak kodu, birincil/ikincil ayrımı, tek kök, iddia ilişkisi ve güncelliğini yitirme.
 * Yalnız kayıtlı veriden hesaplar; karar vermez. Kaydı olmayan bilgi (yayın hakkı gibi) burada üretilmez.
 */
import { siteOf } from './config'
import { fold } from './text'

type Src = { id: string; kind: string; name: string; url: string | null; documentId?: string | null; quote?: string }
type Clm = { id: string; text: string; kind: string; main: boolean; status: string; source_ids: string[] }
type Nte = { id: string; kind: string; body: string; source_ids: string[]; resolved: boolean }

const code = (p: string, i: number) => (i < 0 ? `${p}?` : p === 'K' ? `K${i + 1}` : `C-${String(i + 1).padStart(2, '0')}`)
export const sourceCode = (sources: ReadonlyArray<{ id: string }>, id: string) => code('K', sources.findIndex((s) => s.id === id))
export const claimCode = (claims: ReadonlyArray<{ id: string }>, id: string) => code('C', claims.findIndex((c) => c.id === id))

/** Olayın kendi kaydı mı (belge, kurum açıklaması), yoksa aktarımı mı? */
const PRIMARY = new Set(['OFFICIAL', 'DOCUMENT', 'ACADEMIC', 'COMPANY', 'PRESS_RELEASE'])
export const tierOf = (kind: string): string => (PRIMARY.has(kind) ? 'Birincil' : kind === 'OTHER' ? 'Türü belirsiz' : 'İkincil')

/** Aynı site ya da birebir aynı uzun alıntı: tek kök sayılır. Değer, kökün kaynak kimliğidir (kendisiyse bağımsız). */
export function rootsOf(sources: readonly Src[]): Map<string, string> {
  const root = new Map<string, string>()
  const bySite = new Map<string, string>()
  const byQuote = new Map<string, string>()
  for (const s of sources) {
    const site = s.documentId ? null : siteOf(s.url)
    const q = fold(s.quote ?? '')
    const quote = q.length >= 40 ? q : null
    const r = (quote && byQuote.get(quote)) || (site && bySite.get(site)) || s.id
    root.set(s.id, r)
    if (site && !bySite.has(site)) bySite.set(site, r)
    if (quote && !byQuote.has(quote)) byQuote.set(quote, r)
  }
  return root
}
export const independentCount = (ids: readonly string[], roots: Map<string, string>) => new Set(ids.map((i) => roots.get(i)).filter(Boolean)).size

/** Çelişki kaydı iddiaya, not metninin başındaki iddia cümlesiyle bağlanır (ayrı tablo sütunu yoktur). */
export const contradictionBody = (claim: string, note: string) => `«${claim.trim()}» ile çelişiyor: ${note.trim()}`
export const contradicts = (n: Nte, claim: { text: string }) => n.kind === 'CONTRADICTION' && n.body.startsWith(`«${claim.text.trim()}» ile çelişiyor:`)

export type Evidence = { sourceId: string; relation: 'SUPPORTS' | 'CONTRADICTS'; root: string; independent: boolean; noteId?: string }
export function evidenceOf(c: Clm, sources: readonly Src[], notes: readonly Nte[]): Evidence[] {
  const roots = rootsOf(sources)
  const seen = new Set<string>()
  const add = (sourceId: string, relation: Evidence['relation'], noteId?: string): Evidence[] => {
    const root = roots.get(sourceId)
    if (!root) return []
    const independent = !seen.has(root)
    seen.add(root)
    return [{ sourceId, relation, root, independent, ...(noteId ? { noteId } : {}) }]
  }
  return [...c.source_ids.flatMap((s) => add(s, 'SUPPORTS')), ...notes.filter((n) => !n.resolved && contradicts(n, c)).flatMap((n) => n.source_ids.flatMap((s) => add(s, 'CONTRADICTS', n.id)))]
}

/** Dosyada kapanmamış kontroller. Metnin onaylanmış olması bu listeyi kısaltmaz. */
export function openChecks(claims: readonly Clm[], notes: readonly Nte[]): Array<{ id: string; kind: 'CLAIM' | 'CONTRADICTION' | 'OPEN_QUESTION'; text: string }> {
  return [
    ...notes.filter((n) => n.kind === 'CONTRADICTION' && !n.resolved).map((n) => ({ id: n.id, kind: 'CONTRADICTION' as const, text: n.body })),
    ...claims.filter((c) => c.main && c.kind !== 'OPINION' && ['UNVERIFIED', 'DISPUTED'].includes(c.status)).map((c) => ({ id: c.id, kind: 'CLAIM' as const, text: c.text })),
    ...notes.filter((n) => n.kind === 'OPEN_QUESTION' && !n.resolved).map((n) => ({ id: n.id, kind: 'OPEN_QUESTION' as const, text: n.body })),
  ]
}

type Event = { action: string; created_at: string; resource_id?: string }
/** Metnin son sürümünden sonra dayandığı kaynak ya da iddia değiştiyse metin GÜNCEL DEĞİLDİR. Dosyaya eklenen yeni malzeme ayrı söylenir. */
export function staleSince(at: string | null | undefined, uses: { sources?: string[]; claims?: string[] }, history: readonly Event[]): string[] {
  if (!at) return []
  const from = Date.parse(at)
  const after = history.filter((h) => Date.parse(h.created_at) > from)
  const n = (f: (h: Event) => boolean) => new Set(after.filter(f).map((h) => h.resource_id)).size
  const src = n((h) => h.action === 'source.review' && !!uses.sources?.includes(h.resource_id ?? ''))
  const clm = n((h) => h.action === 'claim.review' && !!uses.claims?.includes(h.resource_id ?? ''))
  const fresh = after.filter((h) => h.action === 'source.add' || h.action === 'document.add').length
  return [...(src ? [`Metnin dayandığı ${src} kaynağın durumu değişti`] : []), ...(clm ? [`Metinde kullanılan ${clm} iddianın kaydı değişti`] : []), ...(fresh ? [`Dosyaya ${fresh} yeni kaynak ya da belge eklendi; metinde yok`] : [])]
}

/** Paragraf paragraf fark: değişen bölümlerin eski ve yeni metni yan yana gösterilir. */
export type DiffRow = { type: 'same' | 'changed' | 'added' | 'removed'; before: string; after: string }
export function paragraphDiff(before: string, after: string): DiffRow[] {
  const split = (t: string) => t.split(/\n{2,}/).map((x) => x.trim()).filter(Boolean)
  const a = split(before)
  const b = split(after)
  const len = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) len[i]![j] = a[i] === b[j] ? len[i + 1]![j + 1]! + 1 : Math.max(len[i + 1]![j]!, len[i]![j + 1]!)
  const out: DiffRow[] = []
  let gone: string[] = []
  let came: string[] = []
  const flush = () => {
    for (let k = 0; k < Math.max(gone.length, came.length); k++) out.push({ type: gone[k] === undefined ? 'added' : came[k] === undefined ? 'removed' : 'changed', before: gone[k] ?? '', after: came[k] ?? '' })
    gone = []
    came = []
  }
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { flush(); out.push({ type: 'same', before: a[i]!, after: b[j]! }); i++; j++ }
    else if (j >= b.length || (i < a.length && len[i + 1]![j]! >= len[i]![j + 1]!)) gone.push(a[i++]!)
    else came.push(b[j++]!)
  }
  flush()
  return out
}
