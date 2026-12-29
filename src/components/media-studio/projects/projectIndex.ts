/**
 * TEK PROJE İNDEKSİ — kaynak kayıtlar taşınmaz ya da kopyalanmaz; her kaynağın kendi ucundan okunan satır ortak
 * biçime çevrilir. Kaynak sistem ve kimlik satırda durur, proje kendi ekranında açılır.
 */
import type { ProjectRow } from '@/components/admin/video/ProjectLibrary'
import type { LibraryItem } from '@/components/admin/social/ReelLibraryPanel'
import type { AdProject } from '@/lib/adStudio/adModel'
import type { ListProject } from '@/lib/listStudio/listModel'
import type { MediaProject } from '@/lib/media/mediaProject'
import { STUDIO_SAVED_REELS_HREF } from '@/media-studio/studioNav'
import type { KindColor } from '../ui/kind'

export type IndexKind = 'edit' | 'story' | 'reel' | 'bulten' | 'muzik' | 'teknoloji' | 'etkinlik' | 'reklam' | 'kes'
export interface IndexRow {
  key: string
  kind: IndexKind
  id: string
  title: string
  cover: string | null
  ms: number | null
  status: ProjectRow['status']
  updatedAt: number
  /** Kaynak ekranın adresi; kurgu ve AI video projeleri `project` ile açılır. */
  href: string | null
  /** Klasör, ad ve silme işlemleri yalnız bu iki kaynakta vardır. */
  project: ProjectRow | null
}
export const KIND_META: Record<IndexKind, { label: string; color: KindColor }> = {
  edit: { label: 'Video kurgu', color: 'blue' },
  story: { label: 'AI video', color: 'purple' },
  reel: { label: 'Reels', color: 'green' },
  bulten: { label: 'Bülten', color: 'indigo' },
  muzik: { label: 'Liste videosu', color: 'brick' },
  teknoloji: { label: 'Teknoloji', color: 'indigo' },
  etkinlik: { label: 'Etkinlik', color: 'olive' },
  reklam: { label: 'Reklam', color: 'brick' },
  kes: { label: 'Kes ve böl', color: 'slate' },
}
const LIST_HREF = { muzik: '/admin/liste-studyosu', teknoloji: '/admin/teknoloji-studyosu', etkinlik: '/admin/etkinlik-studyosu' } as const
const time = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' ? Date.parse(v) || 0 : 0)
const ms = (seconds: number | null | undefined) => (seconds ? seconds * 1000 : null)
const renderStatus = (r: { status: string } | null | undefined): IndexRow['status'] => (r?.status === 'ready' ? 'ready' : r?.status === 'failed' ? 'error' : 'draft')

export const fromProject = (r: ProjectRow): IndexRow => ({ key: r.key, kind: r.kind, id: r.id, title: r.title, cover: r.cover, ms: r.ms, status: r.status, updatedAt: r.updatedAt, href: null, project: r })
export const fromReel = (r: LibraryItem): IndexRow => {
  const digest = r.newsId.startsWith('digest_')
  return { key: `reel:${r.newsId}`, kind: digest ? 'bulten' : 'reel', id: r.newsId, title: r.headline, cover: r.coverUrl ?? null, ms: ms(r.seconds), status: 'ready', updatedAt: time(r.updatedAt), href: `${STUDIO_SAVED_REELS_HREF}&ara=${encodeURIComponent(r.headline.slice(0, 80))}`, project: null }
}
export const fromList = (r: ListProject): IndexRow => {
  const kind = r.studio === 'teknoloji' || r.studio === 'etkinlik' ? r.studio : 'muzik'
  return { key: `list:${r.id}`, kind, id: r.id, title: r.title, cover: r.render?.coverUrl ?? r.items?.find((i) => i.coverUrl)?.coverUrl ?? null, ms: ms(r.render?.seconds), status: renderStatus(r.render), updatedAt: r.updatedAt, href: `${LIST_HREF[kind]}?liste=${encodeURIComponent(r.id)}`, project: null }
}
export const fromAd = (r: AdProject): IndexRow => ({ key: `ad:${r.id}`, kind: 'reklam', id: r.id, title: r.title, cover: r.render?.coverUrl ?? r.media?.find((m) => m.kind === 'image')?.url ?? null, ms: ms(r.render?.seconds), status: renderStatus(r.render), updatedAt: r.updatedAt, href: `/admin/reklam-studyosu?reklam=${encodeURIComponent(r.id)}`, project: null })
export const fromCut = (r: MediaProject): IndexRow => {
  const clips = r.clips ?? []
  const status = clips.some((c) => c.status === 'ready') ? 'ready' : clips.some((c) => c.status === 'failed') ? 'error' : 'draft'
  return { key: `cut:${r.id}`, kind: 'kes', id: r.id, title: r.title, cover: r.posterUrl, ms: r.durationMs, status, updatedAt: r.updatedAt, href: `/admin/video?start=cut&proje=${encodeURIComponent(r.id)}`, project: null }
}

export type DateRange = 'all' | 'today' | 'week' | 'month'
export interface IndexFilter { q: string; kind: 'all' | IndexKind; status: 'all' | IndexRow['status']; range: DateRange; sort: 'recent' | 'name' | 'length' }
const DAY = 86_400_000
/** Arama ada, türe ve kimliğe bakar; aynı anahtar iki kez listelenmez. */
export function filterIndex(rows: readonly IndexRow[], f: IndexFilter, now: number): IndexRow[] {
  const needle = f.q.trim().toLocaleLowerCase('tr-TR')
  const midnight = new Date(now).setHours(0, 0, 0, 0)
  const from = f.range === 'today' ? midnight : f.range === 'week' ? now - 7 * DAY : f.range === 'month' ? now - 30 * DAY : 0
  const by: Record<IndexFilter['sort'], (a: IndexRow, b: IndexRow) => number> = { recent: (a, b) => b.updatedAt - a.updatedAt, name: (a, b) => a.title.localeCompare(b.title, 'tr-TR'), length: (a, b) => (b.ms ?? -1) - (a.ms ?? -1) }
  const seen = new Set<string>()
  return rows
    .filter((r) => {
      if (seen.has(r.key)) return false
      seen.add(r.key)
      return (f.kind === 'all' || r.kind === f.kind) && (f.status === 'all' || r.status === f.status) && r.updatedAt >= from && (!needle || `${r.title} ${KIND_META[r.kind].label} ${r.id}`.toLocaleLowerCase('tr-TR').includes(needle))
    })
    .sort(by[f.sort])
}
