/** MERCEK sekmesinin akışı: sunucudaki dosyaya bakıp sıradaki tek adımı söyler. */
import type { Detail } from '@/components/admin/mercek/client'
import { CONTENT_TYPES } from '@/lib/mercek/config'

export type Stage =
  | { step: 'wait'; title: string }
  | { step: 'plan' | 'approve' | 'write' | 'empty' }
  | { step: 'ready'; contentId: string; title: string }
  | { step: 'place'; contentId: string }

/** `writing`: bu sekmeden yazım başlatılırken var olan içerikler; yeni gelen video senaryosu doğrudan yerleşir. */
export function startStage(d: Pick<Detail, 'research' | 'sources' | 'contents'>, writing: string[] | null, again: boolean): Stage {
  const r = d.research
  if (r.busy) return { step: 'wait', title: r.job?.kind === 'PLAN' ? 'Araştırma planlanıyor' : r.job?.kind === 'CONTENT' ? 'Senaryo yazılıyor' : 'Araştırılıyor' }
  const videos = d.contents.filter((c) => CONTENT_TYPES[c.type].group === 'VIDEO' && !['REJECTED', 'ARCHIVED'].includes(c.state))
  const made = writing ? videos.find((c) => !writing.includes(c.id)) : undefined
  if (made) return { step: 'place', contentId: made.id }
  if (videos[0] && !again && !writing) return { step: 'ready', contentId: videos[0].id, title: videos[0].title }
  if (r.own) return { step: d.sources.length ? 'write' : 'empty' }
  if (r.state === 'RESEARCH_COMPLETE') return { step: 'write' }
  return { step: r.plan ? 'approve' : 'plan' }
}
