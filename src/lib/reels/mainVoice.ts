/** ANA SES (29 Ara 2026): Seslendirme Stüdyosu'nda tek ses alanı. Ayrı alan saklanmaz; kategori sesleri ve genel ses birlikte yazılır. Saf modül. */
import { DEFAULT_CATEGORIES } from '@/constants/config'

/** Bir sesi bütün haberlere verir: her kategori (listede olmayan eski kayıtlar dahil) ve Metinden Video'nun genel sesi. */
export function everywhere(voice: string, current: Record<string, string>): { defaultVoice: string; categoryVoices: Record<string, string> } {
  const ids = new Set([...DEFAULT_CATEGORIES.map((c) => c.id), ...Object.keys(current)])
  return { defaultVoice: voice, categoryVoices: Object.fromEntries([...ids].map((id) => [id, voice])) }
}

/** Kategorilerin çoğunu okuyan ses, ondan ayrılan kategoriler ve Metinden Video'nun sesi (farklıysa). */
export function mainVoice(ids: readonly string[], voiceOf: (id: string) => string, defaultVoice: string): { voice: string; others: string[]; textVideo: string | null } {
  const count = new Map<string, number>()
  for (const id of ids) count.set(voiceOf(id), (count.get(voiceOf(id)) ?? 0) + 1)
  const voice = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? defaultVoice
  return { voice, others: ids.filter((id) => voiceOf(id) !== voice), textVideo: defaultVoice === voice ? null : defaultVoice }
}
