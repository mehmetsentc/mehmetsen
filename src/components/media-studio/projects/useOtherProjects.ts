'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { reelsCall } from '@/components/admin/social/reelsApi'
import type { LibraryItem } from '@/components/admin/social/ReelLibraryPanel'
import type { AdProject } from '@/lib/adStudio/adModel'
import type { ListProject } from '@/lib/listStudio/listModel'
import type { MediaProject } from '@/lib/media/mediaProject'
import { fromAd, fromCut, fromList, fromReel, type IndexRow } from './projectIndex'

type Got = { rows: IndexRow[] } | { error: string } | { denied: true }
async function read<T>(url: string, pick: (d: T) => IndexRow[]): Promise<Got> {
  const r = await reelsCall<T>('GET', url)
  if (r.ok) return { rows: pick(r.data) }
  return r.status === 401 || r.status === 403 ? { denied: true } : { error: r.error }
}
const SOURCES: ReadonlyArray<readonly [string, () => Promise<Got>]> = [
  ['Kaydedilen Reels', () => read<{ items: LibraryItem[] }>('/api/admin/social/reels/library?limit=120&toplu=1', (d) => (d.items ?? []).map(fromReel))],
  ['Liste videoları', () => read<{ lists: ListProject[] }>('/api/admin/list-studio?studio=muzik', (d) => (d.lists ?? []).map(fromList))],
  ['Teknoloji videoları', () => read<{ lists: ListProject[] }>('/api/admin/list-studio?studio=teknoloji', (d) => (d.lists ?? []).map(fromList))],
  ['Etkinlik videoları', () => read<{ lists: ListProject[] }>('/api/admin/list-studio?studio=etkinlik', (d) => (d.lists ?? []).map(fromList))],
  ['Reklam videoları', () => read<{ ads: AdProject[] }>('/api/admin/ad-studio', (d) => (d.ads ?? []).map(fromAd))],
  ['Kes ve böl', () => read<{ projects: MediaProject[] }>('/api/admin/social/media-projects', (d) => (d.projects ?? []).map(fromCut))],
]
const KEEP_MS = 5 * 60_000
/** Sayfalar arasında 5 dk tutulur: bölüm değiştikçe bütün kaynaklar yeniden okunmaz (okuma maliyeti). */
let kept: { at: number; rows: IndexRow[] } | null = null

/** Diğer stüdyoların kayıtları: yalnız Projeler bölümü açılınca okunur. Okunamayan kaynak adıyla söylenir. */
export function useOtherProjects(enabled: boolean) {
  const [rows, setRows] = useState<IndexRow[] | null>(() => (kept && Date.now() - kept.at < KEEP_MS ? kept.rows : null))
  const [failed, setFailed] = useState<string[]>([])
  const asked = useRef(false)
  const load = useCallback(async () => {
    const got = await Promise.all(SOURCES.map(async ([name, run]) => [name, await run()] as const))
    const all = got.flatMap(([, g]) => ('rows' in g ? g.rows : []))
    const bad = got.filter(([, g]) => 'error' in g).map(([name]) => name)
    kept = bad.length ? null : { at: Date.now(), rows: all }
    setFailed(bad)
    setRows(all)
  }, [])
  useEffect(() => {
    if (!enabled || asked.current || rows) return
    asked.current = true
    void load()
  }, [enabled, rows, load])
  return { rows, failed, reload: load }
}
