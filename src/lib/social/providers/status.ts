/**
 * Platform durumları — on ayrı alan (Faz 03 §11). «Yayında» ile «onaylı», «izin
 * tanımlı» ile «izin onaylı» birbirine karıştırılmaz.
 *
 * API'den okunamayan bilgiler (App Review, Advanced Access, uygulama ortamı) elle
 * doğrulanır: her değer kaynağını ve son kontrol tarihini taşır. Canlı durum gibi
 * gösterilmez. Değer değişince bu dosya güncellenir.
 */
import type { ProviderId } from './registry'

export type StatusTone = 'ok' | 'warn' | 'off' | 'unknown'
export interface StatusField {
  value: string
  tone: StatusTone
  /** 'live' = bu istek sırasında sunucudan okundu; diğerleri elle doğrulanmış kaynak. */
  source: string
  /** YYYY-MM-DD; canlı değerde null. */
  checkedAt: string | null
}

export const STATUS_FIELDS = ['environment', 'requested_permissions', 'advanced_access', 'app_review', 'public_onboarding', 'webhook', 'publishing', 'api'] as const
export type StatusFieldId = (typeof STATUS_FIELDS)[number]

export const STATUS_FIELD_LABEL: Record<StatusFieldId, string> = {
  environment: 'Ortam',
  requested_permissions: 'İstenen izinler',
  advanced_access: 'Advanced Access',
  app_review: 'App Review',
  public_onboarding: 'Herkese açık bağlantı',
  webhook: 'Webhook doğrulaması',
  publishing: 'Yayın doğrulaması',
  api: 'API desteği',
}

const D = '2026-12-14'
const META = 'Meta Developer paneli'
const f = (value: string, tone: StatusTone, source: string, checkedAt: string | null = D): StatusField => ({ value, tone, source, checkedAt })

const metaCommon = {
  environment: f('Canlı uygulama', 'ok', META),
  advanced_access: f('Yok — yalnız uygulamada rolü olan hesaplar', 'warn', META),
  app_review: f('Gönderilmedi', 'warn', META),
}

const MANUAL: Record<ProviderId, Omit<Record<StatusFieldId, StatusField>, 'public_onboarding'>> = {
  facebook: {
    ...metaCommon,
    requested_permissions: f('pages_show_list, pages_read_engagement, pages_manage_posts', 'ok', 'Kod + Meta paneli'),
    webhook: f('Doğrulandı', 'ok', 'Meta webhook testi'),
    publishing: f('Mevcut sayfalarda doğrulandı', 'ok', 'Yayın defteri'),
    api: f('Sayfa gönderisi, hikâye', 'ok', 'Meta Pages API'),
  },
  instagram: {
    ...metaCommon,
    requested_permissions: f('instagram_business_basic, instagram_business_content_publish', 'ok', 'Kod + Meta paneli'),
    webhook: f('Doğrulandı', 'ok', 'Meta webhook testi'),
    publishing: f('Mevcut hesaplarda doğrulandı', 'ok', 'Yayın defteri'),
    api: f('Gönderi, hikâye, Reels', 'ok', 'Instagram API'),
  },
  threads: {
    ...metaCommon,
    requested_permissions: f('threads_basic, threads_content_publish', 'ok', 'Kod + Meta paneli'),
    webhook: f('Doğrulanmadı', 'unknown', META),
    publishing: f('Mevcut hesaplarda doğrulandı', 'ok', 'Yayın defteri'),
    api: f('Metin, görsel, video', 'ok', 'Threads API'),
  },
  whatsapp: {
    environment: f('Kullanım durumu eklenmedi', 'off', META),
    requested_permissions: f('Yok', 'off', META),
    advanced_access: f('Yok', 'off', META),
    app_review: f('Gönderilmedi', 'off', META),
    webhook: f('Kurulmadı', 'off', 'Kod'),
    publishing: f('Uygulanamaz', 'off', 'Platform'),
    api: f('NaHaber’de henüz yok (Faz 08)', 'off', 'Kod'),
  },
  tiktok: {
    environment: f('Sandbox', 'warn', 'TikTok Developer paneli'),
    requested_permissions: f('user.info.basic, video.publish', 'ok', 'Kod'),
    advanced_access: f('Uygulanamaz', 'off', 'Meta’ya özgü kavram'),
    app_review: f('Gönderilmedi', 'warn', 'TikTok Developer paneli'),
    webhook: f('Uç nokta var; canlı olay doğrulanmadı', 'unknown', 'Kod'),
    publishing: f('Sandbox ile sınırlı', 'warn', 'TikTok Developer paneli'),
    api: f('Video', 'ok', 'Content Posting API'),
  },
  x: {
    environment: f('Uygulama yok', 'off', 'Kod'),
    requested_permissions: f('Yok', 'off', 'Kod'),
    advanced_access: f('Uygulanamaz', 'off', 'Meta’ya özgü kavram'),
    app_review: f('Uygulanamaz', 'off', 'Platform'),
    webhook: f('Kurulmadı', 'off', 'Kod'),
    publishing: f('Doğrulanmadı', 'off', 'Kod'),
    api: f('NaHaber’de müşteri bağlantısı yok (Faz 10)', 'off', 'Kod'),
  },
  youtube: {
    environment: f('Google Cloud projesi yapılandırılmış', 'ok', 'Kod'),
    requested_permissions: f('youtube.upload, youtube.readonly', 'ok', 'Kod'),
    advanced_access: f('Uygulanamaz', 'off', 'Meta’ya özgü kavram'),
    app_review: f('Google doğrulama durumu doğrulanmadı', 'unknown', 'Google Cloud'),
    webhook: f('Kullanılmıyor', 'off', 'Kod'),
    publishing: f('Mevcut kanalda korunuyor', 'ok', 'Yayın defteri'),
    api: f('Video yükleme', 'ok', 'YouTube Data API'),
  },
}

/** `onboardingOpen` / `configured` sunucuda bu istek sırasında okunur. */
export function platformStatus(id: ProviderId, live: { onboardingOpen: boolean; configured: boolean; connectable: boolean }): Record<StatusFieldId, StatusField> {
  const gate: StatusField = !live.connectable
    ? f('Yok', 'off', 'live', null)
    : live.onboardingOpen && live.configured
      ? f('Açık — platform onayı ayrıca gerekir', 'warn', 'live', null)
      : f('Kapalı', 'off', 'live', null)
  return { ...MANUAL[id], public_onboarding: gate }
}
