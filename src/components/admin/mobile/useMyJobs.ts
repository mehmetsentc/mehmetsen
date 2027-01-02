'use client'

import { useCallback, useEffect, useState } from 'react'
import { reelsCall } from '@/components/admin/social/reelsApi'
import type { TrackedJob } from '@/lib/reels/jobTracker'

const POLL_MS = 10_000

/** Kullanıcının süren / biten işleri. Yalnız süren iş varken yeniden sorar; okunamazsa null kalır (0 uydurulmaz). */
export function useMyJobs(): { jobs: TrackedJob[] | null; failed: boolean; reload: () => void } {
  const [jobs, setJobs] = useState<TrackedJob[] | null>(null)
  const [failed, setFailed] = useState(false)
  const load = useCallback(async () => {
    const r = await reelsCall<{ jobs: TrackedJob[] }>('GET', '/api/admin/jobs/mine')
    setFailed(!r.ok)
    if (r.ok) setJobs(r.data.jobs ?? [])
  }, [])
  useEffect(() => {
    void load()
    const refresh = () => void load()
    window.addEventListener('nahaber:job-started', refresh)
    window.addEventListener('nahaber:job-finished', refresh)
    return () => {
      window.removeEventListener('nahaber:job-started', refresh)
      window.removeEventListener('nahaber:job-finished', refresh)
    }
  }, [load])
  const running = Boolean(jobs?.some((j) => j.status === 'running'))
  useEffect(() => {
    if (!running) return
    const t = window.setInterval(() => { if (!document.hidden) void load() }, POLL_MS)
    return () => window.clearInterval(t)
  }, [running, load])
  return { jobs, failed, reload: () => void load() }
}
