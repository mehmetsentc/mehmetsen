/**
 * TikTok gönderi seçimleri: müşterinin HER içerikte, her TikTok hesabı için elle yaptığı
 * seçim (TikTok içerik paylaşım kuralları). Hiçbirinin varsayılanı yoktur: seçilmemiş
 * gizlilik null, işaretlenmemiş kutu false kalır ve eksik seçimle yayın yapılamaz.
 *
 * Tarayıcıda da kullanılır: sır, env adı ya da sunucu kodu içermez.
 */
import type { TikTokCreatorInfo, TikTokPrivacyLevel } from '../accounts/connect/tiktokOAuth'

export const TIKTOK_PRIVACY_LABEL: Record<TikTokPrivacyLevel, string> = {
  PUBLIC_TO_EVERYONE: 'Herkes',
  MUTUAL_FOLLOW_FRIENDS: 'Arkadaşlar (karşılıklı takip)',
  FOLLOWER_OF_CREATOR: 'Takipçiler',
  SELF_ONLY: 'Yalnızca ben',
}
export const TIKTOK_MUSIC_URL = 'https://www.tiktok.com/legal/page/global/music-usage-confirmation/en'
export const TIKTOK_BRANDED_URL = 'https://www.tiktok.com/legal/page/global/bc-policy/en'

export interface TikTokChoices {
  privacyLevel: TikTokPrivacyLevel | null
  allowComment: boolean
  allowDuet: boolean
  allowStitch: boolean
  /** Ticari içerik bildirimi. Açıkken alttaki iki seçenekten en az biri gerekir. */
  commercial: boolean
  yourBrand: boolean
  brandedContent: boolean
  aiGenerated: boolean
  /** Müzik Kullanım Onayı (markalı içerikte Markalı İçerik Politikası da). */
  consent: boolean
}
export type { TikTokCreatorInfo, TikTokPrivacyLevel }

export const EMPTY_TIKTOK_CHOICES: TikTokChoices = { privacyLevel: null, allowComment: false, allowDuet: false, allowStitch: false, commercial: false, yourBrand: false, brandedContent: false, aiGenerated: false, consent: false }

/** Bilinmeyen alan atılır; eksik alan seçilmemiş sayılır. */
export function parseTikTokChoices(raw: unknown): TikTokChoices | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const commercial = r.commercial === true
  return {
    privacyLevel: typeof r.privacyLevel === 'string' && Object.hasOwn(TIKTOK_PRIVACY_LABEL, r.privacyLevel) ? (r.privacyLevel as TikTokPrivacyLevel) : null,
    allowComment: r.allowComment === true,
    allowDuet: r.allowDuet === true,
    allowStitch: r.allowStitch === true,
    commercial,
    // Bildirim kapalıyken alt seçenek saklanmaz: görünmeyen bir seçim onaya karışmaz.
    yourBrand: commercial && r.yourBrand === true,
    brandedContent: commercial && r.brandedContent === true,
    aiGenerated: r.aiGenerated === true,
    consent: r.consent === true,
  }
}

/** Hesaba bakmadan görülebilen eksik. Hesabın güncel sınırları yayın anında ayrıca denetlenir. */
export function tiktokChoicesProblem(c: TikTokChoices | null | undefined): string | null {
  if (!c) return 'TikTok paylaşım ayarlarını seçin'
  if (!c.privacyLevel) return 'TikTok için videoyu kimlerin göreceğini seçin'
  if (c.commercial && !c.yourBrand && !c.brandedContent) return 'Ticari içerik için «Kendi markanız» ya da «Markalı içerik» seçin'
  if (c.brandedContent && c.privacyLevel === 'SELF_ONLY') return 'Markalı içerik «Yalnızca ben» olarak paylaşılamaz'
  if (!c.consent) return 'TikTok müzik kullanım onayını işaretleyin'
  return null
}

/** Onay özetine giren sabit sıralı biçim. */
export const tiktokChoicesKey = (c: TikTokChoices): unknown[] => [c.privacyLevel, c.allowComment, c.allowDuet, c.allowStitch, c.commercial, c.yourBrand, c.brandedContent, c.aiGenerated, c.consent]

/** Onaylayanın ve yayınlayanın gördüğü tek satırlık özet. */
export function describeTikTokChoices(c: TikTokChoices): string {
  const allowed = [c.allowComment && 'yorum', c.allowDuet && 'Duet', c.allowStitch && 'Stitch'].filter(Boolean)
  return [
    `Kim görebilir: ${c.privacyLevel ? TIKTOK_PRIVACY_LABEL[c.privacyLevel] : 'seçilmedi'}`,
    allowed.length ? `Açık: ${allowed.join(', ')}` : 'Yorum, Duet ve Stitch kapalı',
    ...(c.yourBrand ? ['Tanıtım içeriği'] : []),
    ...(c.brandedContent ? ['Ücretli iş birliği'] : []),
    ...(c.aiGenerated ? ['Yapay zekâ içeriği'] : []),
    c.consent ? 'Müzik kullanımı onaylandı' : 'Müzik kullanım onayı eksik',
  ].join(' · ')
}
