/**
 * KATEGORİ SESİ (3 Ara 2026) — editörün dinleyip kategoriye atadığı sabit ses.
 *
 * Kural: atanmış kategori sesi; il sesi, sunucu karakter sesi, Gemini ve seslendirme kartının
 * sesinden ÖNCE gelir. Yalnız Reels stüdyosunda o video için elle seçilen ses onu geçer.
 * Böylece bir kez atanan ses, sonraki kod/ayar değişikliklerinde kendiliğinden değişmez.
 *
 * Arama sırası (ilk atanmış ses kazanır):
 *   1. haberin kendi kategorisi            (yerel-futbol)
 *   2. bölge kökü (yerel / kıbrıs)          (yerel-haber)
 *   3. konu kategorisi                      (futbol)
 *   4. konu kategorisinin üst kategorisi    (spor)
 * Saf modül (I/O yok).
 */
import { DEFAULT_CATEGORIES } from '@/constants/config'
import { isValidVoiceName } from './voiceRules'
import type { VoiceTuning } from './voiceTuning'

const IDS = new Set(DEFAULT_CATEGORIES.map((c) => c.id))
const PARENT = new Map(DEFAULT_CATEGORIES.map((c) => [c.id, c.parentId ?? null]))
/** yerel-/kıbrıs- alt kategorisinin ulusal karşılığı (adı farklı olanlar) */
const BASE_ALIAS: Record<string, string> = { finans: 'finans-piyasa', emlak: 'emlak-konut', kariyer: 'is-kariyer', 'motor-sporlari': 'spor', duyuru: 'gundem' }
const REGIONS: Array<[prefix: string, root: string]> = [['yerel-', 'yerel-haber'], ['kibris-', 'kibris-haberleri']]

/** Haberin kategorisi için bakılacak kategori kimlikleri, öncelik sırasıyla. */
export function categoryVoiceChain(categoryId: string | null | undefined): string[] {
  const id = String(categoryId ?? '').trim().toLowerCase()
  if (!id) return []
  const out: string[] = [id]
  let topic = id
  for (const [prefix, root] of REGIONS) {
    if (id !== root && id.startsWith(prefix)) {
      out.push(root)
      const base = id.slice(prefix.length)
      topic = BASE_ALIAS[base] ?? base
      break
    }
  }
  let cur: string | null = IDS.has(topic) ? topic : null
  for (let guard = 0; cur && guard < 4; guard++) {
    out.push(cur)
    cur = PARENT.get(cur) ?? null
  }
  return [...new Set(out)]
}

/** Atanmış kategori sesi; yoksa null. `from` hangi kategoriden geldiğini söyler. */
export function fixedCategoryVoice(categoryId: string | null | undefined, map: Record<string, string> | null | undefined): { voice: string; from: string } | null {
  if (!map) return null
  for (const id of categoryVoiceChain(categoryId)) {
    const v = map[id]
    if (isValidVoiceName(v)) return { voice: v, from: id }
  }
  return null
}

/** Kategorinin ses ayarı (hız, ton, düzey…); yoksa sesle aynı zincirde üst kategorininki. */
export function categoryVoiceTuning(categoryId: string | null | undefined, map: Record<string, VoiceTuning> | null | undefined): VoiceTuning | null {
  if (!map) return null
  for (const id of categoryVoiceChain(categoryId)) if (map[id]) return map[id]!
  return null
}
