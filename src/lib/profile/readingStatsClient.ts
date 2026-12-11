'use client'

import { auth } from '@/lib/firebase/auth'

export interface ReadingStatsSummary {
  articlesRead: number
  minutesRead: number
}

async function authHeaders(): Promise<Record<string, string> | null> {
  const token = await auth.currentUser?.getIdToken().catch(() => null)
  return token ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } : null
}

export async function fetchReadingStats(): Promise<ReadingStatsSummary | null> {
  const headers = await authHeaders()
  if (!headers) return null
  const res = await fetch('/api/me/reading-stats', { headers, cache: 'no-store' }).catch(() => null)
  if (!res?.ok) return null
  return (await res.json()) as ReadingStatsSummary
}

export function sendReadingEvent(event: { articlesRead?: 0 | 1; minutesRead?: number }): void {
  void authHeaders().then((headers) => {
    if (!headers) return
    void fetch('/api/me/reading-stats', {
      method: 'POST',
      headers,
      body: JSON.stringify(event),
      keepalive: true,
    }).catch(() => undefined)
  })
}
