'use client'

import { useEffect } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { sendReadingEvent } from '@/lib/profile/readingStatsClient'

const MAX_MINUTES = 30

/** Haber detayında giriş yapmış kullanıcının okuma sayacını artırır (yalnız sekme görünürken geçen süre). */
export function ArticleReadTracker({ postId }: { postId: string }) {
  const { user } = useAuth()
  const uid = user?.uid ?? null

  useEffect(() => {
    if (!uid) return
    sendReadingEvent({ articlesRead: 1 })

    let activeMs = 0
    let visibleSince: number | null = document.visibilityState === 'visible' ? Date.now() : null
    let sent = false

    const pause = () => {
      if (visibleSince !== null) {
        activeMs += Date.now() - visibleSince
        visibleSince = null
      }
    }
    const resume = () => {
      if (visibleSince === null && document.visibilityState === 'visible') visibleSince = Date.now()
    }
    const flush = () => {
      if (sent) return
      pause()
      const minutes = Math.min(Math.floor(activeMs / 60000), MAX_MINUTES)
      if (minutes >= 1) {
        sent = true
        sendReadingEvent({ minutesRead: minutes })
      }
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flush()
        sent = false
        activeMs = 0
      } else resume()
    }

    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [uid, postId])

  return null
}
