/**
 * FİLİGRANSIZ PAYLAŞIM (1 Oca 2027, kullanıcı kararı): hikâye, reels ve gönderilerin hiçbirine NaHaber ya da
 * hesap adı basılmaz; dosya nasıl çizildiyse öyle paylaşılır.
 *
 * `accountmark` bilgisi yalnız dosyanın markasız çizildiğini gösterir: bu bilgi yoksa kapak eski (NaHaber
 * yazılı) sayılır ve yeniden çizilir (reelService coverFor).
 */
import { isPublicSiteClosed } from '@/lib/siteMode'

export const ACCOUNT_MARK_KEY = 'accountmark'

/** Dosyanın türü: dikey video / kapak · gönderi kartı · hikâye kartı · haber kartı */
export type MarkSpot = 'dikey' | 'gonderi' | 'hikaye' | 'kart'

/** Markasız çizilen dosyanın depo bilgisi; site açıkken (NaHaber markalı dönem) boş. */
export function accountMarkMeta(spot: MarkSpot): Record<string, string> {
  return isPublicSiteClosed() ? { [ACCOUNT_MARK_KEY]: spot } : {}
}
