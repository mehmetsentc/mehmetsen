'use client'

import { useEffect, useState } from 'react'
import { BookOpen, Clock } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardBody } from '@/components/ui/Card'
import { fetchReadingStats, type ReadingStatsSummary } from '@/lib/profile/readingStatsClient'

interface ProfileReadingStatsProps {
  userId: string
  /** Yalnız kendi profilde gösterilir; çağıran taraf kontrol eder. */
  isOwnProfile: boolean
}

/**
 * Kendi profilde okuma özeti. Veri `readingStats/{uid}` içinde, haber detayında
 * `ArticleReadTracker` tarafından yazılır.
 */
export function ProfileReadingStats({ userId, isOwnProfile }: ProfileReadingStatsProps) {
  const [stats, setStats] = useState<ReadingStatsSummary | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!isOwnProfile) return
    let live = true
    void fetchReadingStats().then((s) => {
      if (!live) return
      if (s) setStats(s)
      else setFailed(true)
    })
    return () => {
      live = false
    }
  }, [userId, isOwnProfile])

  if (!isOwnProfile) return null

  const empty = stats !== null && stats.articlesRead === 0 && stats.minutesRead === 0

  return (
    <Card surface="elevated" radius="2xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-brand-500" />
          Okuma özetin
        </CardTitle>
      </CardHeader>
      <CardBody>
        {failed ? (
          <p className="text-sm text-text-tertiary">Okuma özeti şu an yüklenemedi.</p>
        ) : !stats ? (
          <p className="text-sm text-text-tertiary">Yükleniyor…</p>
        ) : empty ? (
          <p className="text-sm text-text-tertiary">
            Henüz okuma kaydın yok. Haber okudukça burada görünecek.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col items-center gap-1.5 rounded-xl bg-bg-subtle/60 px-2 py-3 text-center">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500/10 text-brand-500">
                <BookOpen className="h-4 w-4" />
              </span>
              <span className="text-lg font-black tabular-nums text-text-primary">
                {stats.articlesRead.toLocaleString('tr-TR')}
              </span>
              <span className="text-2xs font-medium text-text-tertiary">Okunan haber</span>
            </div>
            <div className="flex flex-col items-center gap-1.5 rounded-xl bg-bg-subtle/60 px-2 py-3 text-center">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-info/10 text-info">
                <Clock className="h-4 w-4" />
              </span>
              <span className="text-lg font-black tabular-nums text-text-primary">
                {stats.minutesRead.toLocaleString('tr-TR')}
              </span>
              <span className="text-2xs font-medium text-text-tertiary">Okuma dakikası</span>
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  )
}
