/** Bağlantı durumu ve anahtar sağlığı — iki ayrı alan, yalnız kayıttaki gerçek veriden. Saf. */
import type { SocialAccount } from '../accounts/types'

export type ConnectionState = 'connected' | 'paused' | 'reauth_required' | 'disconnected'
export type TokenHealth = 'valid' | 'expiring' | 'expired' | 'rejected' | 'no_expiry' | 'unknown' | 'removed'

export const CONNECTION_LABEL: Record<ConnectionState, string> = {
  connected: 'Bağlı',
  paused: 'Duraklatıldı',
  reauth_required: 'Yeniden bağlantı gerekli',
  disconnected: 'Bağlantı kaldırıldı',
}
export const TOKEN_LABEL: Record<TokenHealth, string> = {
  valid: 'Geçerli',
  expiring: 'Süresi doluyor',
  expired: 'Süresi doldu',
  rejected: 'Platform reddetti ya da izin eksik',
  no_expiry: 'Süresiz',
  unknown: 'Süre bildirilmedi',
  removed: 'Anahtar silindi',
}

type Row = Pick<SocialAccount, 'status' | 'tokenExpiresAt' | 'tokenExpiryVerified'>

export function connectionState(a: Row): ConnectionState {
  if (a.status === 'disabled') return 'disconnected'
  if (a.status === 'needs_reauth') return 'reauth_required'
  return a.status === 'paused' ? 'paused' : 'connected'
}

export function tokenHealth(a: Row, now: number): TokenHealth {
  if (a.status === 'disabled') return 'removed'
  if (a.tokenExpiresAt !== null && a.tokenExpiresAt <= now) return 'expired'
  if (a.status === 'needs_reauth') return 'rejected'
  if (a.tokenExpiresAt === null) return a.tokenExpiryVerified ? 'no_expiry' : 'unknown'
  return a.tokenExpiresAt - now < 7 * 86_400_000 ? 'expiring' : 'valid'
}
