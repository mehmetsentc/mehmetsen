/** AI üretim planı taslağı: yalnız bu tarayıcıda durur, sunucuya ya da AI sağlayıcısına gitmez. */
import type { FilmScene, LongPlan } from '@/lib/aiStudio/model'

export interface PlanDraft { text: string; scenes: FilmScene[] | null; longPlan: LongPlan | null; character: string; lyrics: string; at: number }
const key = (tool: string) => `nh_studio_ai_plan_${tool}`

export function parseDraft(raw: string | null): PlanDraft | null {
  try {
    const v = JSON.parse(raw ?? 'null') as Partial<PlanDraft> | null
    if (!v || typeof v.text !== 'string' || typeof v.at !== 'number') return null
    return { text: v.text, at: v.at, scenes: Array.isArray(v.scenes) ? v.scenes : null, longPlan: v.longPlan && Array.isArray(v.longPlan.chapters) ? v.longPlan : null, character: typeof v.character === 'string' ? v.character : '', lyrics: typeof v.lyrics === 'string' ? v.lyrics : '' }
  } catch {
    return null
  }
}
export const readDraft = (tool: string): PlanDraft | null => {
  try {
    return parseDraft(localStorage.getItem(key(tool)))
  } catch {
    return null
  }
}
export function writeDraft(tool: string, d: PlanDraft | null): boolean {
  try {
    if (d) localStorage.setItem(key(tool), JSON.stringify(d))
    else localStorage.removeItem(key(tool))
    return true
  } catch {
    return false
  }
}
