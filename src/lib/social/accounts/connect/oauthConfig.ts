/**
 * Central Meta app configuration for social account connections.
 *
 * Three SEPARATE credential pairs (Meta issues them separately):
 *   - Facebook Login (Pages):  SOCIAL_FB_APP_ID / SOCIAL_FB_APP_SECRET
 *       = Meta App ID / App Secret (App settings → Basic)
 *   - Instagram Login:         SOCIAL_IG_APP_ID / SOCIAL_IG_APP_SECRET
 *       = Instagram App ID / Instagram App Secret
 *         (Instagram → API setup with Instagram login → Business login settings)
 *         — NOT the Meta App ID.
 *   - Threads:                 SOCIAL_THREADS_APP_ID / SOCIAL_THREADS_APP_SECRET
 *       = Threads App ID / Threads App Secret (Threads use case)
 *   - YouTube (Google OAuth):  SOCIAL_YT_CLIENT_ID / SOCIAL_YT_CLIENT_SECRET
 *       = Google Cloud OAuth client (Web application) of the «NaHaber SMM» project
 *
 * Callback base: SOCIAL_OAUTH_BASE_URL (optional) → else NEXT_PUBLIC_APP_URL via
 * getSiteUrl(). Never derived from the request Host header. Must be https
 * (http allowed only for localhost outside production).
 *
 * Also required: SECRET_ENCRYPTION_KEY (token encryption) and
 * CMS_SESSION_SECRET (callback ↔ NaHaber session binding).
 *
 * Secrets never leave the server; status reports list env var NAMES only.
 */
import { isSocialTestMode, socialTestEnvStatus, testOAuthBaseUrl } from '../../testEnvironment'
import 'server-only'
import { CANONICAL_PRODUCTION_URL, getSiteUrl } from '@/lib/seo'
import { hasSecretEncryptionKey } from '@/lib/crypto/secretCrypto'
import type { SocialAccountPlatform } from '../types'

export type ConnectPlatform = SocialAccountPlatform

export const CALLBACK_PATHS: Record<ConnectPlatform, string> = {
  facebook: '/api/admin/social/oauth/facebook/callback',
  instagram: '/api/admin/social/oauth/instagram/callback',
  threads: '/api/admin/social/oauth/threads/callback',
  youtube: '/api/admin/social/oauth/youtube/callback',
  tiktok: '/api/admin/social/oauth/tiktok/callback',
}

const ENV_NAMES: Record<ConnectPlatform, { id: string; secret: string }> = {
  facebook: { id: 'SOCIAL_FB_APP_ID', secret: 'SOCIAL_FB_APP_SECRET' },
  instagram: { id: 'SOCIAL_IG_APP_ID', secret: 'SOCIAL_IG_APP_SECRET' },
  threads: { id: 'SOCIAL_THREADS_APP_ID', secret: 'SOCIAL_THREADS_APP_SECRET' },
  youtube: { id: 'SOCIAL_YT_CLIENT_ID', secret: 'SOCIAL_YT_CLIENT_SECRET' },
  tiktok: { id: 'SOCIAL_TIKTOK_CLIENT_KEY', secret: 'SOCIAL_TIKTOK_CLIENT_SECRET' },
}

export interface PlatformOAuthConfig {
  platform: ConnectPlatform
  appId: string
  appSecret: string
  redirectUri: string
  /**
   * Facebook only — Facebook Login for Business configuration id
   * (SOCIAL_FB_LOGIN_CONFIG_ID). When set, the login dialog uses `config_id`
   * instead of `scope` (Meta: config_id replaces scope for Business-type apps).
   * When unset, classic scope-based Facebook Login is used. Never guessed.
   */
  facebookLoginConfigId?: string | null
}

export interface PlatformConfigStatus {
  ready: boolean
  /** Missing / invalid env var names (never values). */
  missing: string[]
  redirectUri: string | null
  /** Public OAuth client id (visible in every authorize URL) — never the secret. */
  appId?: string | null
}

const APP_ID_RE = /^[0-9]{5,25}$/
/** Google OAuth client id (`<digits>-<id>.apps.googleusercontent.com`). */
const GOOGLE_CLIENT_ID_RE = /^[0-9]{5,25}-[0-9a-z]{8,64}\.apps\.googleusercontent\.com$/

/** TikTok client key (production `aw…`, sandbox `sbaw…`): short alphanumeric. */
const TIKTOK_CLIENT_KEY_RE = /^[0-9A-Za-z]{8,64}$/

function clientIdValid(platform: ConnectPlatform, id: string): boolean {
  if (platform === 'youtube') return GOOGLE_CLIENT_ID_RE.test(id)
  if (platform === 'tiktok') return TIKTOK_CLIENT_KEY_RE.test(id)
  return APP_ID_RE.test(id)
}

/** TikTok client credentials alone — used at publish time to refresh the access token. */
export function tiktokClientCredentials(env: NodeJS.ProcessEnv = process.env): { appId: string; appSecret: string } | null {
  const appId = env.SOCIAL_TIKTOK_CLIENT_KEY?.trim() || ''
  const appSecret = env.SOCIAL_TIKTOK_CLIENT_SECRET?.trim() || ''
  return TIKTOK_CLIENT_KEY_RE.test(appId) && appSecret ? { appId, appSecret } : null
}

/**
 * Google client credentials alone (no callback URL) — used at PUBLISH time to
 * turn a stored refresh token into an access token. null when not configured.
 */
export function youtubeClientCredentials(env: NodeJS.ProcessEnv = process.env): { appId: string; appSecret: string } | null {
  const appId = env.SOCIAL_YT_CLIENT_ID?.trim() || ''
  const appSecret = env.SOCIAL_YT_CLIENT_SECRET?.trim() || ''
  return GOOGLE_CLIENT_ID_RE.test(appId) && appSecret ? { appId, appSecret } : null
}

/** Trusted origin for callbacks. Returns null when not safe to use. */
export function oauthBaseUrl(env: NodeJS.ProcessEnv = process.env): string | null {
  // Test (preview) ortamı: yalnızca açık SOCIAL_OAUTH_BASE_URL; site/production URL'sine düşülmez.
  if (isSocialTestMode(env)) return testOAuthBaseUrl(env)
  // Production: callback kökü Meta'ya kayıtlı adresle birebir aynı olmalı. Açık
  // SOCIAL_OAUTH_BASE_URL yoksa NEXT_PUBLIC_APP_URL'nin biçimine (www'siz, sonda
  // eğik çizgi vb.) bağlı kalmadan kanonik production kökü kullanılır.
  const fallback = env.VERCEL_ENV === 'production' ? CANONICAL_PRODUCTION_URL : getSiteUrl()
  const raw = env.SOCIAL_OAUTH_BASE_URL?.trim() || fallback
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    return null
  }
  if (u.username || u.password || u.search || u.hash || (u.pathname && u.pathname !== '/')) return null
  const isLocal = u.hostname === 'localhost' || u.hostname === '127.0.0.1'
  if (u.protocol === 'https:') return u.origin
  if (u.protocol === 'http:' && isLocal && env.NODE_ENV !== 'production') return u.origin
  return null
}

export function getPlatformConfigStatus(
  platform: ConnectPlatform,
  env: NodeJS.ProcessEnv = process.env,
): PlatformConfigStatus {
  const names = ENV_NAMES[platform]
  const missing: string[] = []
  if (platform === 'facebook') {
    const cfgId = env.SOCIAL_FB_LOGIN_CONFIG_ID?.trim()
    if (cfgId && !APP_ID_RE.test(cfgId)) missing.push('SOCIAL_FB_LOGIN_CONFIG_ID')
  }
  const id = env[names.id]?.trim() || ''
  if (!clientIdValid(platform, id)) missing.push(names.id)
  if (!env[names.secret]?.trim()) missing.push(names.secret)
  const base = oauthBaseUrl(env)
  if (!base) missing.push('SOCIAL_OAUTH_BASE_URL')
  if (!hasSecretEncryptionKey()) missing.push('SECRET_ENCRYPTION_KEY')
  if (!env.CMS_SESSION_SECRET?.trim()) missing.push('CMS_SESSION_SECRET')
  for (const name of socialTestEnvStatus(env).problems) if (!missing.includes(name)) missing.push(name)
  // appId is the PUBLIC OAuth client id (it is part of every authorize URL); never the secret.
  return { ready: missing.length === 0, missing, redirectUri: base ? `${base}${CALLBACK_PATHS[platform]}` : null, appId: clientIdValid(platform, id) ? id : null }
}

/** Full config for server-side use. Throws when not ready (callers check status first). */
export function getPlatformOAuthConfig(
  platform: ConnectPlatform,
  env: NodeJS.ProcessEnv = process.env,
): PlatformOAuthConfig {
  const status = getPlatformConfigStatus(platform, env)
  if (!status.ready || !status.redirectUri) throw new Error(`oauth_not_configured:${platform}`)
  const names = ENV_NAMES[platform]
  return {
    platform,
    appId: env[names.id]!.trim(),
    appSecret: env[names.secret]!.trim(),
    redirectUri: status.redirectUri,
    // Feature flag (Faz 04A): the configuration ID may be stored ahead of time;
    // the login dialog switches from `scope` to `config_id` only when
    // SOCIAL_FB_LOGIN_USE_CONFIG=1, so the working scope flow stays the default.
    facebookLoginConfigId:
      platform === 'facebook' && env.SOCIAL_FB_LOGIN_USE_CONFIG?.trim() === '1'
        ? env.SOCIAL_FB_LOGIN_CONFIG_ID?.trim() || null
        : null,
  }
}

/** Fixed panel return URL — no caller-provided return URLs are accepted. */
export function panelReturnUrl(params: Record<string, string>, returnTo: 'admin' | 'profile' | 'publisher' | 'studio' = 'admin'): string {
  // Test ortamında güvenilir kök yoksa production sitesine değil, göreli panele dönülür.
  const base = oauthBaseUrl() ?? (isSocialTestMode() ? '' : getSiteUrl())
  if (returnTo === 'studio') {
    // Faz 03: CMS'den bağımsız müşteri paneli (çalışma alanı hesapları).
    return `${base}/social-studio/accounts?${new URLSearchParams(params).toString()}`
  }
  if (returnTo !== 'admin') {
    // Kişisel / yayıncı hesapları: kullanıcı ayarlarındaki «Sosyal hesaplarım».
    return `${base}/settings/social?${new URLSearchParams(params).toString()}`
  }
  // Merkez / il hesapları: yönetim panelindeki «Hesaplar» sekmesi.
  return `${base}/admin/social/accounts?${new URLSearchParams(params).toString()}`
}
