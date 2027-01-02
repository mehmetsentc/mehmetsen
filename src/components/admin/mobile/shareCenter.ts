/** Paylaşım merkezi: defter kayıtlarından sayaç, gruplama ve süzme. Saf; I/O yok. */
export type LedgerRecord = { newsId: string; newsTitle?: string | null; accountId: string; platform: string; format: string; status: string; updatedAt: number; errorText?: string | null }
export type RecordState = 'yayimlandi' | 'suruyor' | 'basarisiz' | 'belirsiz'
export type ShareGroup = { key: string; newsId: string | null; title: string | null; format: string; at: number; rows: LedgerRecord[]; state: RecordState; ok: number }
export type HistoryFilter = { platform: string; format: string; account: string; state: string }
export const NO_FILTER: HistoryFilter = { platform: '', format: '', account: '', state: '' }
export const STATE_TEXT: Record<RecordState, string> = { yayimlandi: 'Yayımlandı', suruyor: 'Sürüyor', basarisiz: 'Başarısız', belirsiz: 'Sonuç belirsiz' }

/** Gönderim bu süreden uzun sonuçsuz kaldıysa «sürüyor» denmez. */
const QUIET_MS = 15 * 60_000

export function recordState(r: Pick<LedgerRecord, 'status' | 'updatedAt'>, now: number): RecordState {
  if (r.status === 'succeeded') return 'yayimlandi'
  if (r.status === 'failed') return 'basarisiz'
  if (r.status === 'publishing' && now - r.updatedAt < QUIET_MS) return 'suruyor'
  return 'belirsiz'
}

const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' })
/** Kart paylaşımı deftere `card_{haber}_{anahtar}` yazar; haberin kendi kimliği buradan okunur. */
export function newsIdOf(ledgerNewsId: string): string | null {
  const card = /^card_(.+)_[a-f0-9]{1,20}$/.exec(ledgerNewsId)
  if (card) return card[1]!
  return /^[a-z]+_/.test(ledgerNewsId) || !ledgerNewsId ? null : ledgerNewsId
}

export function todayOnly<T extends { updatedAt: number }>(rows: T[], now: number): T[] {
  const day = dayFmt.format(now)
  return rows.filter((r) => dayFmt.format(r.updatedAt) === day)
}

/** Okunan kayıtlar bugünü eksiksiz kapsıyor mu? */
export function coversToday(completeSince: number | null | undefined, now: number): boolean {
  return typeof completeSince === 'number' && (completeSince === 0 || dayFmt.format(completeSince) < dayFmt.format(now))
}

export function countStates(rows: LedgerRecord[], now: number): Record<RecordState, number> {
  const n: Record<RecordState, number> = { yayimlandi: 0, suruyor: 0, basarisiz: 0, belirsiz: 0 }
  for (const r of rows) n[recordState(r, now)]++
  return n
}

export function filterRecords(rows: LedgerRecord[], f: HistoryFilter, now: number): LedgerRecord[] {
  return rows.filter((r) => (!f.platform || r.platform === f.platform) && (!f.format || r.format === f.format) && (!f.account || r.accountId === f.account) && (!f.state || recordState(r, now) === f.state))
}

/** Aynı haber + biçim tek satır; durum en çok ilgi isteyen hesaba göredir. */
export function groupShares(rows: LedgerRecord[], now: number): ShareGroup[] {
  const by = new Map<string, LedgerRecord[]>()
  for (const r of rows) {
    const key = `${r.newsId}:${r.format}`
    by.set(key, [...(by.get(key) ?? []), r])
  }
  return [...by].map(([key, list]) => {
    const states = list.map((r) => recordState(r, now))
    const state = (['belirsiz', 'basarisiz', 'suruyor', 'yayimlandi'] as const).find((s) => states.includes(s))!
    return { key, newsId: newsIdOf(list[0]!.newsId), title: list.find((r) => r.newsTitle)?.newsTitle ?? null, format: list[0]!.format, at: Math.max(...list.map((r) => r.updatedAt)), rows: list, state, ok: states.filter((s) => s === 'yayimlandi').length }
  }).sort((a, b) => b.at - a.at)
}
