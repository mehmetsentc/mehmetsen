/**
 * GET /api/admin/social/facebook-app/callback
 * Facebook OAuth redirect — exchanges code, stores Page token for custom app.
 */
import { testModeLegacyRouteBlock } from '@/lib/social/testEnvironment'
import { NextResponse } from 'next/server'
import { safeErrorText } from '@/lib/social/safeLog'
import {
  PRIMARY_FACEBOOK_SITE_ID,
  getDecryptedAppSecret,
  getSiteFacebookApp,
  upsertSiteFacebookApp,
} from '@/lib/social/facebookAppStore'
import {
  exchangeCodeForUserToken,
  exchangeForLongLivedUserToken,
  fetchPageAccessToken,
} from '@/lib/social/facebookOAuth'
import {
  consumeLegacyFacebookAppOAuthState,
  LEGACY_FB_APP_COOKIE_DEV,
  LEGACY_FB_APP_COOKIE_SECURE,
  readLegacyFacebookAppBindingCookie,
} from '@/lib/social/legacyFacebookAppOAuthState'
import { clearCookie, CMS_SESSION_COOKIE } from '@/lib/social/accounts/connect/flows'
import { verifyCmsSessionToken } from '@/lib/cmsSession'
import { resolveCmsAuthForUid } from '@/lib/cmsAuthServer'
import { getSiteUrl } from '@/lib/seo'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function redirectAdmin(query: Record<string, string>): NextResponse {
  const base = getSiteUrl()
  const q = new URLSearchParams(query)
  const res = NextResponse.redirect(`${base}/admin/social?${q.toString()}`)
  // The binding cookie is single use: always cleared, whatever the outcome.
  for (const c of [clearCookie(LEGACY_FB_APP_COOKIE_SECURE), clearCookie(LEGACY_FB_APP_COOKIE_DEV)]) {
    res.cookies.set(c.name, c.value, c.options)
  }
  return res
}

function readCookie(header: string | null, name: string): string | undefined {
  if (!header) return undefined
  for (const part of header.split(';')) {
    const i = part.indexOf('=')
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim())
  }
  return undefined
}

export async function GET(request: Request) {
  const testBlock = testModeLegacyRouteBlock()
  if (testBlock) return testBlock
  const url = new URL(request.url)
  const code = url.searchParams.get('code')?.trim() || ''
  const state = url.searchParams.get('state')?.trim() || ''
  const oauthError = url.searchParams.get('error')?.trim()
  const oauthErrorDesc = url.searchParams.get('error_description')?.trim()

  // Faz 00.1: state is browser-bound (HttpOnly cookie), single use, 10 min, and
  // must belong to the signed cms_session user. It is burnt even when the user
  // cancelled on Facebook.
  const cookieHeader = request.headers.get('cookie')
  const session = await verifyCmsSessionToken(readCookie(cookieHeader, CMS_SESSION_COOKIE))
  const consumed = state
    ? await consumeLegacyFacebookAppOAuthState({
        state,
        bindingCookie: readLegacyFacebookAppBindingCookie(cookieHeader),
        sessionUid: session?.uid ?? null,
      })
    : ({ ok: false, code: 'invalid' } as const)

  if (oauthError) {
    return redirectAdmin({
      fbApp: 'error',
      message: oauthErrorDesc || oauthError,
    })
  }

  if (!code || !state) {
    return redirectAdmin({ fbApp: 'error', message: 'OAuth code/state eksik' })
  }

  if (!consumed.ok) {
    const message =
      consumed.code === 'expired'
        ? 'OAuth oturumunun süresi doldu, yeniden deneyin'
        : consumed.code === 'user_mismatch'
          ? 'CMS oturumu bağlantıyı başlatan kullanıcıya ait değil'
          : 'OAuth state geçersiz veya daha önce kullanılmış'
    return redirectAdmin({ fbApp: 'error', message })
  }

  // CURRENT rights of the initiator (role may have changed since the start).
  const actor = await resolveCmsAuthForUid(consumed.uid, 'system:settings')
  if (!actor) {
    return redirectAdmin({ fbApp: 'error', message: 'Bu işlem için yetkiniz yok' })
  }
  const parsed = { siteId: consumed.siteId, uid: consumed.uid }

  const siteId = parsed.siteId || PRIMARY_FACEBOOK_SITE_ID
  const stored = await getSiteFacebookApp(siteId)
  const appId = stored?.fbAppId?.trim()
  const appSecret = await getDecryptedAppSecret(siteId)

  if (!appId || !appSecret) {
    return redirectAdmin({
      fbApp: 'error',
      message: 'Site App ID/Secret bulunamadı',
      siteId,
    })
  }

  try {
    const shortLived = await exchangeCodeForUserToken({
      appId,
      appSecret,
      code,
    })
    const longLived = await exchangeForLongLivedUserToken({
      appId,
      appSecret,
      shortLivedToken: shortLived,
    })

    const preferredPageId =
      stored?.fbPageId?.trim() || process.env.FACEBOOK_PAGE_ID?.trim() || null

    const page = await fetchPageAccessToken({
      userToken: longLived,
      preferredPageId,
    })

    await upsertSiteFacebookApp({
      siteId,
      fbPageId: page.pageId,
      fbPageAccessToken: page.accessToken,
      updatedBy: parsed.uid,
    })

    console.log(
      `[facebook-app/callback] page token saved site=${siteId} page=${page.pageName} id=${page.pageId}`,
    )

    return redirectAdmin({
      fbApp: 'ok',
      siteId,
      pageName: page.pageName,
      pageId: page.pageId,
    })
  } catch (err) {
    // Meta error text is untrusted — only the sanitized form is logged / redirected.
    const msg = safeErrorText(err)
    console.error('[facebook-app/callback] failed:', msg)
    return redirectAdmin({ fbApp: 'error', message: msg, siteId })
  }
}
