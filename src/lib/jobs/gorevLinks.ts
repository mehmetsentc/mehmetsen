/**
 * GÖREV MERKEZİ — iş satırından ilgili habere / hesaba bağlantı (saf modül; istemci + test).
 *
 * İş kaydındaki `newsId` her zaman haber değildir: liste, hikâye, kart, medya, reklam ve düzenleme
 * işleri kendi anahtarını yazar (`list_…`, `story_…`, `card_…`, `media_…`, `ad_…`, `edit_…`,
 * `digest_…`, `listc_…`), toplu işler sabit bir sözcük (`approve`, `aiwrite`). Bunlara haber
 * bağlantısı verilmez; yalnız gerçek haber kimliğine benzeyen değer bağlanır.
 */
const NEWS_ID = /^[A-Za-z0-9_-]{6,128}$/
/** Haber olmayan iş anahtarı: küçük harfli önek + alt çizgi (`list_`, `story_`, `card_`, `digest_`…). */
const KEY_PREFIX = /^[a-z]+_/
/** Toplu işlerin `newsId` alanına yazdığı sabit sözcükler. */
const NOT_NEWS = new Set(['approve', 'aiwrite'])
const ACCOUNT_ID = /^[a-z]+_[A-Za-z0-9_-]{1,64}$/

/** Haber düzenleme sayfası; değer gerçek haber kimliğine benzemiyorsa null. */
export function gorevNewsHref(newsId: unknown): string | null {
  if (typeof newsId !== 'string' || !NEWS_ID.test(newsId)) return null
  if (KEY_PREFIX.test(newsId) || NOT_NEWS.has(newsId)) return null
  return `/admin/news/${newsId}/edit`
}

/** Sosyal Medya hesap sayfası (`platform_dışKimlik`); biçim tutmuyorsa null. */
export function gorevAccountHref(accountId: unknown): string | null {
  if (typeof accountId !== 'string' || !ACCOUNT_ID.test(accountId)) return null
  return `/admin/sosyal/hesap/${accountId}`
}

/** Süren iş bu süredir adım bildirmediyse satırda «ilerleme yok» denir (yalnız bilgi; işi durdurmaz). */
export const GOREV_QUIET_MS = 15 * 60_000

/** Süren işin son ilerleme anı eskiyse o an; biten ya da yeni ilerleyen işte null. */
export function gorevQuietSince(t: { status: string; startedAt: number; steps: { updatedAt: number } }, now: number): number | null {
  if (t.status !== 'running') return null
  const last = Math.max(t.startedAt, t.steps.updatedAt || 0)
  return now - last > GOREV_QUIET_MS ? last : null
}
