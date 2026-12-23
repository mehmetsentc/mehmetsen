/**
 * «Sonucu belirsiz» yayınların görünümü ve DOĞRULAMA akışı için saf yardımcılar (Sosyal Medya › Paylaşımlar).
 * Doğrulama = platformu OKUMAK (`POST …/publish-records/:id/check`); platforma hiçbir şey göndermez.
 * Burada yeniden gönderme YOKTUR: belirsiz yayın hiçbir yoldan kendiliğinden yeniden gönderilmez
 * (docs/social-studio/PUBLISH_LEDGER_CONTRACT.md). Yeniden gönderme yalnız insan onaylı eski ekranda kalır.
 */
export interface UncertainRecord {
  id: string
  newsId: string
  accountId: string | null
  accountLabel: string | null
  isLegacyAccount?: boolean
  platform: string
  format: string
  state: 'uncertain' | 'lease_expired'
  attemptId: string | null
  errorCode: string | null
  attempts: number
  updatedAt: number
  newsTitle: string | null
}

const REASON: Record<string, string> = {
  transport_error: 'Platform yanıtı alınamadı (ağ / zaman aşımı)',
  platform_server_error: 'Platform sunucu hatası döndü; gönderi yine de yayımlanmış olabilir',
  exception: 'Yayın sırasında beklenmeyen hata',
  no_platform_id: 'Platform başarı döndü ama gönderi kimliği vermedi',
  lease_expired: 'Yayın işlemi yarıda kaldı',
}

/** Neden metni; bilinmeyen kod uydurulmaz, olduğu gibi gösterilir. */
export function uncertainReason(r: Pick<UncertainRecord, 'state' | 'errorCode'>): string {
  const code = r.state === 'lease_expired' ? 'lease_expired' : r.errorCode
  if (!code) return 'Neden kaydedilmemiş'
  return REASON[code] ?? `Kod: ${code}`
}

/** Kart ve reels paylaşımlarında haber kimliği sarmalanır (card_<haber>_<anahtar>); haber sayfası için çıplak kimlik. */
export function uncertainNewsId(newsId: string): string | null {
  const id = newsId.startsWith('card_') ? newsId.slice(5).replace(/_[^_]*$/, '') : newsId
  return id && !id.includes('/') ? id : null
}

export interface UncertainFilter {
  platform?: string
  accountId?: string
}

/** En yeni üstte; süzgeç boşsa tümü. Kayıt sayısı değiştirilmez, yalnız görünüm süzülür. */
export function filterUncertain<T extends Pick<UncertainRecord, 'platform' | 'accountId' | 'updatedAt'>>(rows: T[], f: UncertainFilter): T[] {
  return rows
    .filter((r) => (!f.platform || r.platform === f.platform) && (!f.accountId || r.accountId === f.accountId))
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

/**
 * Sayaç metni: liste en yeni N kaydı taşır; toplam biliniyorsa «N / toplam», toplam üst sınıra
 * dayanmışsa «+» ile, toplam okunamadıysa uydurma sayı yerine yalnız gösterilen adet yazılır.
 */
export function uncertainCountLabel(shown: number, total: number | null | undefined, capped: boolean | undefined): string {
  if (typeof total !== 'number') return `${shown} kayıt gösteriliyor (toplam okunamadı)`
  if (total <= shown) return `${shown} kayıt`
  return `En yeni ${shown} kayıt gösteriliyor · toplam ${total}${capped ? '+' : ''}`
}

/**
 * Bu kayıt platformdan okunarak doğrulanabilir mi? Sunucudaki kuralın (`reconcileVideo.checkVideoRecord`)
 * aynasıdır; karar yine sunucudadır — burası yalnız düğmeyi göstermek / nedenini yazmak içindir.
 */
export function uncertainCheckSupport(r: Pick<UncertainRecord, 'platform' | 'format' | 'attemptId'>): { ok: true } | { ok: false; reason: string } {
  if (r.format !== 'reel' && r.format !== 'video_story') return { ok: false, reason: 'Bu tür için platformdan otomatik doğrulama yok; hesabı platformda elle kontrol edin' }
  if (r.platform !== 'instagram' && r.platform !== 'facebook' && r.platform !== 'threads') return { ok: false, reason: 'Bu platformda otomatik doğrulama yok; hesabı platformda elle kontrol edin' }
  if (!r.attemptId) return { ok: false, reason: 'Deneme kimliği kayıtlı değil; hesabı platformda elle kontrol edin' }
  return { ok: true }
}

export type UncertainCheckState = 'published' | 'not_published' | 'unknown'
export interface UncertainCheckResult {
  tone: 'ok' | 'warn' | 'error'
  /** Kayıt netleşti mi? (liste yenilenir, satır düşer) */
  settled: boolean
  text: string
  permalink: string | null
}

/**
 * Doğrulama yanıtını satırda gösterilecek sonuca çevirir. Hiçbir sonuç «yeniden gönder» demez:
 *  - published      → kayıt «yayınlandı» diye kapandı,
 *  - not_published  → yayınlanmadığı doğrulandı; yeniden paylaşım kullanıcının haberden vereceği AYRI karardır,
 *  - unknown        → hâlâ belirsiz; kayıt açık kalır, hiçbir şey gönderilmez.
 */
export function uncertainCheckResult(res: { ok: boolean; status?: number; state?: string; message?: string; error?: string; permalink?: string | null }): UncertainCheckResult {
  if (!res.ok) {
    const text = res.status === 401 || res.status === 403 ? 'Doğrulama yetkiniz yok (merkez yönetici gerekli). Hiçbir şey gönderilmedi.' : `${res.error || 'Doğrulanamadı'}. Hiçbir şey gönderilmedi.`
    return { tone: 'error', settled: res.status === 409, text, permalink: null }
  }
  if (res.state === 'published') return { tone: 'ok', settled: true, text: res.message || 'Gönderi platformda bulundu; kayıt «yayınlandı» olarak kapatıldı', permalink: res.permalink ?? null }
  if (res.state === 'not_published') return { tone: 'ok', settled: true, text: res.message || 'Yayınlanmadığı doğrulandı', permalink: null }
  return { tone: 'warn', settled: false, text: `${res.message || 'Sonuç hâlâ belirsiz'}. Kayıt açık kaldı; hiçbir şey gönderilmedi.`, permalink: null }
}
