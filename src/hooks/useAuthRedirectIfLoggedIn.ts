'use client'

import { useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'
import { ROUTES } from '@/constants/routes'
import {
  consumeReturnPath,
  rememberReturnPath,
  sanitizeReturnPath,
} from '@/lib/auth/returnTo'

/** Sends authenticated users away from login/register pages. */
export function useAuthRedirectIfLoggedIn() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const searchParams = useSearchParams()

  useEffect(() => {
    const next = sanitizeReturnPath(searchParams.get('next'))
    if (next) rememberReturnPath(next)
  }, [searchParams])

  useEffect(() => {
    if (loading || !user) return
    const hasEssentials =
      user.onboardingCompleted ||
      (!!user.displayName && user.displayName.length >= 2 && !!user.email && user.email.includes('@'))
    if (!hasEssentials) {
      router.replace(ROUTES.ONBOARDING)
      return
    }
    // Giriş formu da aynı anda yönlendirir; hangisi önce tüketirse tüketsin ikisi aynı adrese gider.
    router.replace(consumeReturnPath() ?? sanitizeReturnPath(searchParams.get('next')) ?? ROUTES.FEED)
  }, [user, loading, router, searchParams, user?.onboardingCompleted])
}
