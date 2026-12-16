'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { reelsCall } from '@/components/admin/social/reelsApi'
import type { GorevTask } from '@/lib/jobs/gorevTypes'

/** Üretim kayıtları (Üretim Merkezi ile aynı uç). Süren iş varken 5 sn, yoksa 30 sn'de bir; sekme gizliyken sormaz. */
export function useGorevTasks(enabled: boolean) {
  const [tasks, setTasks] = useState<GorevTask[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const last = useRef<GorevTask[] | null>(null)
  const load = useCallback(async () => {
    const r = await reelsCall<{ tasks: GorevTask[] }>('GET', '/api/admin/gorev-merkezi')
    if (!r.ok) return setError(r.error)
    setError(null)
    last.current = r.data.tasks
    setTasks(r.data.tasks)
  }, [])
  useEffect(() => {
    if (!enabled) return
    let alive = true
    let timer: ReturnType<typeof setTimeout>
    const tick = async () => {
      if (!document.hidden || !last.current) await load()
      if (alive) timer = setTimeout(tick, last.current?.some((t) => t.status === 'running') ? 5_000 : 30_000)
    }
    void tick()
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [enabled, load])
  return { tasks, error, load }
}
