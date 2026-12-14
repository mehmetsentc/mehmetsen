/**
 * OAuth state for the legacy BYO ("Onyeditivi") Facebook app flow
 * (/api/admin/social/facebook-app/oauth → /callback).
 *
 * Faz 00.1: the old state was an encrypted `siteId:uid:ts` string — not bound
 * to the browser, reusable for 30 minutes, and the callback trusted it alone.
 * It now follows the same model as the account connection flows
 * (accounts/oauthState.ts):
 *   - `state`   = 32 random bytes sent to Facebook; Firestore keeps only sha256(state)
 *   - `binding` = 32 random bytes in an HttpOnly cookie; Firestore keeps sha256(binding)
 *   - 10 minute TTL, single use (consumed in a transaction before any other check)
 *   - the callback additionally requires the signed `cms_session` of the same uid
 *     and re-resolves that uid's CURRENT `system:settings` permission.
 *
 * Documents share the `socialOAuthStates` collection but carry
 * `platform: 'facebook_app_legacy'`, so `consumeSocialOAuthState` (which
 * requires a real social platform) can never accept them, and vice versa.
 */
import 'server-only'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { buildBindingCookie, oauthCookieIsSecure, OAUTH_STATE_TTL_MS, type OAuthBindingCookie } from './accounts/oauthState'

export const LEGACY_FB_APP_STATE_PLATFORM = 'facebook_app_legacy'
export const LEGACY_FB_APP_COOKIE_SECURE = '__Host-nh_fbapp_oauth'
export const LEGACY_FB_APP_COOKIE_DEV = 'nh_fbapp_oauth'

const sha256 = (v: string) => createHash('sha256').update(v, 'utf8').digest('hex')
const random = () => randomBytes(32).toString('base64url')
const STATE_RE = /^[A-Za-z0-9_-]{43}$/
const SITE_RE = /^[a-z0-9_-]{1,64}$/

function statesCol() {
  return getAdminFirestore().collection(Collections.SOCIAL_OAUTH_STATES)
}

function hashesEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, 'hex')
  const bb = Buffer.from(b, 'hex')
  return ab.length === bb.length && ab.length > 0 && timingSafeEqual(ab, bb)
}

export async function createLegacyFacebookAppOAuthState(input: {
  siteId: string
  uid: string
  now?: number
  secure?: boolean
}): Promise<{ state: string; cookie: OAuthBindingCookie; expiresAt: number }> {
  const uid = input.uid?.trim()
  const siteId = input.siteId?.trim().toLowerCase()
  if (!uid) throw new Error('OAuth state: uid gerekli')
  if (!siteId || !SITE_RE.test(siteId)) throw new Error('OAuth state: siteId geçersiz')

  const now = input.now ?? Date.now()
  const state = random()
  const binding = random()
  const expiresAt = now + OAUTH_STATE_TTL_MS
  await statesCol().doc(sha256(state)).create({
    uid,
    siteId,
    platform: LEGACY_FB_APP_STATE_PLATFORM,
    bindingHash: sha256(binding),
    createdAt: now,
    expiresAt,
    consumedAt: null,
    ttlDeleteAt: new Date(expiresAt + 24 * 60 * 60 * 1000),
  })
  const secure = input.secure ?? oauthCookieIsSecure()
  const base = buildBindingCookie(binding, secure)
  return {
    state,
    cookie: { ...base, name: secure ? LEGACY_FB_APP_COOKIE_SECURE : LEGACY_FB_APP_COOKIE_DEV },
    expiresAt,
  }
}

export type ConsumeLegacyFacebookAppStateResult =
  | { ok: true; uid: string; siteId: string }
  | { ok: false; code: 'invalid' | 'not_found' | 'already_used' | 'expired' | 'binding_mismatch' | 'user_mismatch' }

export async function consumeLegacyFacebookAppOAuthState(input: {
  state: string | null | undefined
  bindingCookie: string | null | undefined
  /** uid of the signed cms_session; required — this flow writes a corporate page token. */
  sessionUid: string | null | undefined
  now?: number
}): Promise<ConsumeLegacyFacebookAppStateResult> {
  const state = typeof input.state === 'string' ? input.state.trim() : ''
  if (!STATE_RE.test(state)) return { ok: false, code: 'invalid' }
  const binding = typeof input.bindingCookie === 'string' ? input.bindingCookie.trim() : ''
  const now = input.now ?? Date.now()
  const db = getAdminFirestore()
  const ref = statesCol().doc(sha256(state))

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists) return { ok: false, code: 'not_found' } as const
    const d = (snap.data() ?? {}) as Record<string, unknown>
    if (d.platform !== LEGACY_FB_APP_STATE_PLATFORM) return { ok: false, code: 'not_found' } as const
    if (d.consumedAt !== null && d.consumedAt !== undefined) return { ok: false, code: 'already_used' } as const

    // Single use: burn the state before evaluating anything else.
    tx.update(ref, { consumedAt: now })

    const expiresAt = typeof d.expiresAt === 'number' ? d.expiresAt : 0
    if (!(expiresAt > now)) return { ok: false, code: 'expired' } as const
    const storedBinding = typeof d.bindingHash === 'string' ? d.bindingHash : ''
    if (!binding || !hashesEqual(storedBinding, sha256(binding))) return { ok: false, code: 'binding_mismatch' } as const
    const uid = typeof d.uid === 'string' ? d.uid : ''
    const siteId = typeof d.siteId === 'string' ? d.siteId : ''
    if (!uid || !SITE_RE.test(siteId)) return { ok: false, code: 'invalid' } as const
    if (!input.sessionUid || input.sessionUid !== uid) return { ok: false, code: 'user_mismatch' } as const
    return { ok: true, uid, siteId } as const
  })
}

export function readLegacyFacebookAppBindingCookie(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null
  const read = (name: string) => {
    for (const part of cookieHeader.split(';')) {
      const i = part.indexOf('=')
      if (i < 0) continue
      if (part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim())
    }
    return null
  }
  return read(LEGACY_FB_APP_COOKIE_SECURE) ?? read(LEGACY_FB_APP_COOKIE_DEV)
}
