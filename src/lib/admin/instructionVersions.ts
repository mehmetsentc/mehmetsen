/** AI TALİMATLAR — hangi sürüm gösterilir, neyle karşılaştırılır (saf modül). */
export type InstructionVersionRow = { version?: number; content?: string; changelog?: string | null }

/**
 * Gösterilen sürüm **etkin** olandır; en yeni sürüm henüz etkinleşmemiş olabilir (`newer`).
 * Etkin sürüm listede yoksa en yenisi gösterilir ve `activeMissing` ile söylenir.
 */
export function pickVersions(rows: InstructionVersionRow[], active: number | null | undefined) {
  const list = rows.filter((r) => !!r.content).sort((a, b) => (b.version ?? 0) - (a.version ?? 0))
  const found = active == null ? undefined : list.find((r) => r.version === active)
  const shown = found ?? list[0] ?? null
  return {
    shown,
    previous: shown ? (list.find((r) => (r.version ?? 0) < (shown.version ?? 0)) ?? null) : null,
    newer: found && (list[0]?.version ?? 0) > (found.version ?? 0) ? list[0] : null,
    activeMissing: active != null && !found && list.length > 0,
  }
}
