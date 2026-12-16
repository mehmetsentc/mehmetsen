'use client'

import { Suspense } from 'react'
import { VideoCenter } from '@/components/admin/video/VideoCenter'
import { StudioSuspenseFallback } from '@/components/media-studio/shell/StudioStates'

export default function VideoCenterPage() {
  return (
    <Suspense fallback={<StudioSuspenseFallback />}>
      <VideoCenter />
    </Suspense>
  )
}
