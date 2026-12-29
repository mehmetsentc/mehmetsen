/** MERCEK ekranlarının ortak yolu (saf): Malzeme → Senaryo → Stüdyo. Bir dosyada sıradaki tek iş nedir? */
import { MERCEK_ROOT } from './nav'
import type { ResearchState } from './config'

export const STUDIO = (projectId: string) => `/admin/video?e=${projectId}`
type R = { id: string; own: boolean; state: ResearchState; sources: number }
type C = { id: string; group: string; state: string; projectId: string | null }
/** `done`: tamamlanan adım sayısı (0–3). `step` sıradaki işin adımıdır. */
export type NextStep = { done: 0 | 1 | 2 | 3; label: string; href: string }

const file = (id: string, q = '') => `${MERCEK_ROOT}/arastirma/${id}${q}`
/** `contents` en yenisi başta gelir. Reddedilen ve arşivlenen içerik yolu belirlemez. */
export function nextStep(r: R, contents: C[]): NextStep {
  const live = contents.filter((c) => !['REJECTED', 'ARCHIVED'].includes(c.state))
  const video = live.find((c) => c.group === 'VIDEO')
  if (r.state === 'RESEARCHING') return { done: 0, label: 'Araştırmayı izle', href: file(r.id) }
  if (video?.projectId) return { done: 2, label: 'Stüdyoda aç', href: STUDIO(video.projectId) }
  if (video) return { done: 2, label: 'Senaryoyu aç', href: file(r.id, `?icerik=${video.id}`) }
  if (live[0]) return { done: 2, label: 'Yazıyı aç', href: file(r.id, `?icerik=${live[0].id}`) }
  const ready = r.own ? r.sources > 0 : r.state === 'RESEARCH_COMPLETE'
  if (ready) return { done: 1, label: 'Senaryo yazdır', href: file(r.id, '?bolum=yaz') }
  return { done: 0, label: r.own ? 'Malzeme ekle' : r.state === 'DRAFT' ? 'Planı gör' : 'Araştırmayı sürdür', href: file(r.id) }
}
