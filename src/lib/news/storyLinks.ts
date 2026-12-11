/**
 * OLAYIN GELİŞMELERİ (Aralık 2026) — aynı olayın haberlerini birbirine bağlar (saf, I/O yok).
 *
 * Pipeline yeni bir haberi daha önce yayımlanmış bir olayın GELİŞMESİ olarak tanırsa
 * (`followUp.ts`), yeni habere önceki haberler `relatedNews` olarak, yayımlanınca eski
 * habere de yeni gelişme `storyDevelopments` olarak yazılır. Haber sayfası ikisini
 * «Olayın gelişmeleri» kutusunda gösterir; sosyal medya editörü ve Reels seslendirmesi
 * aynı listeden olayın geçmişini bilir ve eski haberi yeniden anlatmaz.
 */

// followUp.ts il/ilçe listelerini yükler; bu modül haber sayfasında da kullanıldığı için hafif kalır.
const TZ = 'Europe/Istanbul'

/** «1 Kasım 2026» */
export function formatTrDate(ms: number): string {
  return new Intl.DateTimeFormat('tr-TR', { timeZone: TZ, day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(ms))
}

function toMillis(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  if (typeof raw === 'string' && raw.trim()) {
    const t = Date.parse(raw)
    return Number.isFinite(t) ? t : null
  }
  if (raw instanceof Date) return raw.getTime()
  if (raw && typeof raw === 'object') {
    const o = raw as { toMillis?: () => number; _seconds?: number; seconds?: number }
    if (typeof o.toMillis === 'function') return o.toMillis()
    const sec = o._seconds ?? o.seconds
    if (typeof sec === 'number') return sec * 1000
  }
  return null
}

export interface StoryLink {
  id: string
  title: string
  slug?: string | null
  /** epoch ms */
  publishedAt: number | null
  summary?: string
}

/** Bir haberde tutulan en fazla bağlantı (sayfa kutusu ve istem kısa kalsın). */
export const STORY_LINKS_MAX = 5

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

/** Firestore'daki ham diziyi güvenli bağlantı listesine çevirir (bozuk satırlar atılır). */
export function parseStoryLinks(raw: unknown): StoryLink[] {
  if (!Array.isArray(raw)) return []
  const out: StoryLink[] = []
  const seen = new Set<string>()
  for (const r of raw.slice(0, 20)) {
    if (!r || typeof r !== 'object') continue
    const o = r as Record<string, unknown>
    const id = str(o.id, 64)
    const title = str(o.title, 200)
    if (!id || !title || seen.has(id)) continue
    seen.add(id)
    const slug = str(o.slug, 200)
    const summary = str(o.summary, 240)
    out.push({
      id,
      title,
      ...(slug ? { slug } : {}),
      publishedAt: toMillis(o.publishedAt),
      ...(summary ? { summary } : {}),
    })
  }
  return out
}

/** Yeni bağlantıları ekler: aynı haber bir kez, en yeni önce, en fazla `max`. */
export function mergeStoryLinks(existing: StoryLink[], added: StoryLink[], max = STORY_LINKS_MAX): StoryLink[] {
  const byId = new Map<string, StoryLink>()
  for (const l of [...existing, ...added]) byId.set(l.id, { ...byId.get(l.id), ...l })
  return [...byId.values()].sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0)).slice(0, max)
}

/** Firestore'a yazılacak sade biçim (undefined alan yok). */
export function storyLinkForStore(l: StoryLink): Record<string, unknown> {
  return {
    id: l.id,
    title: l.title,
    slug: l.slug ?? null,
    publishedAt: l.publishedAt ?? null,
    ...(l.summary ? { summary: l.summary } : {}),
  }
}

export interface StoryTimelineItem extends StoryLink {
  kind: 'earlier' | 'current' | 'later'
}

/**
 * Haber sayfası kutusu: önceki haberler + bu haber + sonraki gelişmeler, tarih sırasıyla.
 * Bağlantı yoksa boş dizi (kutu çizilmez).
 */
export function buildStoryTimeline(
  current: { id: string; title: string; slug?: string | null; publishedAt?: unknown },
  earlier: StoryLink[],
  later: StoryLink[],
): StoryTimelineItem[] {
  const e = earlier.filter((l) => l.id !== current.id)
  const ids = new Set(e.map((l) => l.id))
  const l2 = later.filter((l) => l.id !== current.id && !ids.has(l.id))
  if (e.length === 0 && l2.length === 0) return []
  const items: StoryTimelineItem[] = [
    ...e.map((l) => ({ ...l, kind: 'earlier' as const })),
    { id: current.id, title: current.title, slug: current.slug ?? null, publishedAt: toMillis(current.publishedAt), kind: 'current' as const },
    ...l2.map((l) => ({ ...l, kind: 'later' as const })),
  ]
  const rank = { earlier: 0, current: 1, later: 2 }
  return items.sort((a, b) => {
    if (a.publishedAt != null && b.publishedAt != null && a.publishedAt !== b.publishedAt) return a.publishedAt - b.publishedAt
    return rank[a.kind] - rank[b.kind]
  })
}

/**
 * Sosyal medya editörüne ve Reels seslendirme yazarına verilen OLAYIN GEÇMİŞİ bloğu.
 * Önceki haber yoksa boş metin (istem değişmez).
 */
export function followUpHistoryBlock(earlier: StoryLink[], now = Date.now()): string {
  const rows = earlier
    .filter((l) => l.title)
    .sort((a, b) => (a.publishedAt ?? 0) - (b.publishedAt ?? 0))
    .slice(-STORY_LINKS_MAX)
    .map((l) => `- ${l.publishedAt ? formatTrDate(l.publishedAt) : 'tarih yok'}: ${l.title}${l.summary ? ` — ${l.summary.slice(0, 160)}` : ''}`)
  if (rows.length === 0) return ''
  return [
    `OLAYIN GEÇMİŞİ — bu haber daha önce yayımladığımız bir olayın YENİ GELİŞMESİDİR (bugün: ${formatTrDate(now)}). Daha önce paylaştığımız haberler:`,
    ...rows,
    'KURAL: Takipçi eski haberi zaten gördü. Paylaşımda ve seslendirmede YENİ GELİŞMEYİ anlat ve ilk cümlede olaya kısa bağla: "Döşemealtı\'ndaki kazada yaralanan motosikletli hastanede hayatını kaybetti" (olay yeni oluyormuş gibi değil). Eski olayı yeniden anlatma, eski manşeti ve eski sayıları tekrar etme; gerekiyorsa en fazla TEK cümleyle, tarihiyle ve geçmiş zamanla hatırlat ("20 Ekim\'de meydana gelen kazada…"). Bu listedeki bilgiyi yeni haberde yazmayan yeni olgu gibi sunma.',
  ].join('\n')
}

/** Haber dokümanından (Firestore) OLAYIN GEÇMİŞİ bloğu: gelişme haberi değilse boş. */
export function storyHistoryOf(doc: Record<string, unknown> | null | undefined, now = Date.now()): string {
  if (!doc) return ''
  return followUpHistoryBlock(parseStoryLinks(doc.relatedNews), now)
}
