/**
 * Faz 01 (§5) — platform başına AYRI durum kavramları. Hiçbiri diğerinin kanıtı sayılmaz:
 * bağlantı ≠ token sağlığı ≠ sağlayıcı ortamı ≠ App Review ≠ Advanced Access ≠ public onboarding
 * ≠ yayın doğrulaması ≠ webhook doğrulaması.
 *
 * Ortam / onay değerleri API ile okunamaz; kaynakları belgedir (META_APPROVAL_STATUS.md,
 * PLATFORM_CAPABILITIES.md, 15 Ara 2026). Bilinmeyen UNKNOWN kalır, asla iyimser varsayılmaz.
 * Sırları döndürmez: yalnız "tanımlı mı" ve türetilmiş ortam.
 */
import type { SocialAccountPlatform } from '@/lib/social/accounts/types'

export type ProviderEnvironment = 'PRODUCTION' | 'SANDBOX' | 'DEVELOPMENT' | 'UNKNOWN'
export type ReviewStatus = 'APPROVED' | 'NOT_SUBMITTED' | 'NOT_REQUIRED' | 'UNKNOWN'
export type AccessLevel = 'ADVANCED' | 'STANDARD_ONLY' | 'NOT_APPLICABLE' | 'UNKNOWN'
export type Availability = 'AVAILABLE' | 'NOT_AVAILABLE'
export type Verification = 'PASS' | 'FAIL' | 'NOT_TESTED' | 'NOT_CONFIGURED' | 'NOT_APPLICABLE'

export interface PlatformStatus {
  platform: SocialAccountPlatform
  label: string
  oauthConfigured: boolean
  environment: ProviderEnvironment
  appReview: ReviewStatus
  advancedAccess: AccessLevel
  publicOnboarding: Availability
  productionApproval: 'APPROVED' | 'REQUIRED' | 'NOT_REQUIRED' | 'UNKNOWN'
  publishingVerification: Verification
  webhookVerification: Verification
  source: string
  note: string
}

const META_DOC = 'META_APPROVAL_STATUS.md (15 Ara 2026)'

/** TikTok Sandbox istemci anahtarları "sb" ile başlar (TikTok geliştirici portalı). Anahtarın kendisi döndürülmez. */
export function tiktokEnvironment(clientKey: string | undefined): ProviderEnvironment {
  const k = clientKey?.trim() ?? ''
  if (!k) return 'UNKNOWN'
  return k.startsWith('sb') ? 'SANDBOX' : 'PRODUCTION'
}

export function publicAccessSet(env: NodeJS.ProcessEnv = process.env): Set<string> {
  return new Set((env.SOCIAL_PUBLIC_ACCESS ?? '').split(',').map((x) => x.trim()).filter(Boolean))
}

export function buildPlatformStatuses(
  input: { oauthReady: Partial<Record<SocialAccountPlatform, boolean>>; webhookVerifyConfigured: boolean },
  env: NodeJS.ProcessEnv = process.env,
): PlatformStatus[] {
  const pub = publicAccessSet(env)
  const onboarding = (p: string): Availability => (pub.has(p) ? 'AVAILABLE' : 'NOT_AVAILABLE')
  const meta = (platform: 'facebook' | 'instagram' | 'threads', label: string): PlatformStatus => ({
    platform,
    label,
    oauthConfigured: input.oauthReady[platform] === true,
    environment: 'PRODUCTION', // uygulama "Live"; bu tek başına public erişim değildir
    appReview: 'NOT_SUBMITTED',
    advancedAccess: 'STANDARD_ONLY',
    publicOnboarding: onboarding(platform),
    productionApproval: 'REQUIRED',
    // Haber otomasyonu bu hesaplarda yayın yapıyor; Social Studio'dan uçtan uca yayın testi production hesapta yapılmaz.
    publishingVerification: 'NOT_TESTED',
    webhookVerification: platform === 'instagram' ? (input.webhookVerifyConfigured ? 'PASS' : 'NOT_CONFIGURED') : 'NOT_TESTED',
    source: META_DOC,
    note: 'Uygulama Live, ama izinler yalnız Standard Access: yalnız uygulamada rolü (tester) olan kişilerin hesapları çalışır.',
  })
  return [
    meta('instagram', 'Instagram'),
    meta('facebook', 'Facebook'),
    meta('threads', 'Threads'),
    {
      platform: 'tiktok',
      label: 'TikTok',
      oauthConfigured: input.oauthReady.tiktok === true,
      environment: tiktokEnvironment(env.SOCIAL_TIKTOK_CLIENT_KEY),
      appReview: 'NOT_SUBMITTED',
      advancedAccess: 'NOT_APPLICABLE',
      publicOnboarding: onboarding('tiktok'),
      productionApproval: tiktokEnvironment(env.SOCIAL_TIKTOK_CLIENT_KEY) === 'PRODUCTION' ? 'UNKNOWN' : 'REQUIRED',
      publishingVerification: 'NOT_TESTED',
      webhookVerification: 'NOT_APPLICABLE',
      source: 'KNOWN_ISSUES K46 (15 Ara 2026)',
      note: 'Sandbox anahtarı: yalnız Sandbox hedef kullanıcıları bağlanabilir; production uygulaması onaylı değil.',
    },
    {
      platform: 'youtube',
      label: 'YouTube',
      oauthConfigured: input.oauthReady.youtube === true,
      environment: 'UNKNOWN',
      appReview: 'UNKNOWN',
      advancedAccess: 'NOT_APPLICABLE',
      publicOnboarding: onboarding('youtube'),
      productionApproval: 'UNKNOWN',
      publishingVerification: 'NOT_TESTED',
      webhookVerification: 'NOT_APPLICABLE',
      source: 'PLATFORM_CAPABILITIES.md',
      note: 'Google OAuth doğrulama durumu ve API kotası izlenmiyor.',
    },
  ]
}
