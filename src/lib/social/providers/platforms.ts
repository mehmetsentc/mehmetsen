/** Müşteri panelinden yayın yapılabilen platformlar (tarayıcıda da kullanılır). */
export const CUSTOMER_PUBLISH_PLATFORMS = ['facebook', 'instagram', 'threads'] as const
export type CustomerPublishPlatform = (typeof CUSTOMER_PUBLISH_PLATFORMS)[number]
