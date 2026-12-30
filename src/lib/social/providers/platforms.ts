/** Müşteri panelinden yayın yapılabilen platformlar (tarayıcıda da kullanılır). */
export const CUSTOMER_PUBLISH_PLATFORMS = ['facebook', 'instagram', 'threads'] as const
export type CustomerPublishPlatform = (typeof CUSTOMER_PUBLISH_PLATFORMS)[number]

/** TikTok kendi bayrağına bağlıdır (SOCIAL_TIKTOK_CUSTOMER_PUBLISHING); kapalıyken listede yoktur. */
export type CustomerTextPlatform = CustomerPublishPlatform | 'tiktok'
export const customerPublishPlatforms = (tiktokOpen: boolean): readonly CustomerTextPlatform[] => (tiktokOpen ? [...CUSTOMER_PUBLISH_PLATFORMS, 'tiktok'] : CUSTOMER_PUBLISH_PLATFORMS)
