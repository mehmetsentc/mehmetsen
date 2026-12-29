'use client'

import { useEffect, useState } from 'react'
import { reelsCall } from '@/components/admin/social/reelsApi'
import type { EditProject } from '@/lib/edit/editProject'

export type RenderState = [string, 'ok' | 'bad' | 'warn' | 'mute']
type Status = EditProject['render']['status']
const TEXT: Record<string, RenderState> = { ready: ['Çıktı hazır', 'ok'], failed: ['Çıktı başarısız', 'bad'], none: ['Çıktı yok', 'mute'] }
/** Çıktı durumu Kurgu projelerinden okunur; senaryo onayından ve yayından ayrıdır. */
export function useRenders(on: boolean): (projectId: string | null) => RenderState {
  const [v, setV] = useState<Map<string, Status> | 'error' | null>(null)
  useEffect(() => {
    if (!on) return
    let live = true
    void reelsCall<{ projects: EditProject[] }>('GET', '/api/admin/video/projects').then((r) => { if (live) setV(r.ok ? new Map((r.data.projects ?? []).map((p) => [p.id, p.render?.status ?? 'none'])) : 'error') })
    return () => { live = false }
  }, [on])
  return (id) => {
    if (!id) return ['Medya projesi yok', 'mute']
    if (v === 'error') return ['Çıktı durumu okunamadı', 'warn']
    const r = v?.get(id)
    return !v ? ['Çıktı durumu okunuyor', 'mute'] : !r ? ['Çıktı durumu stüdyoda', 'mute'] : (TEXT[r] ?? ['Çıktı üretiliyor', 'warn'])
  }
}
