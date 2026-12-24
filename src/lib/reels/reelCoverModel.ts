/** Kapak görünümleri — saf model; hem sunucu (reelCover) hem stüdyo ekranları kullanır. */
export type ReelCoverVariant = 'foto' | 'manset' | 'panel' | 'bulten'
export const REEL_COVER_VARIANTS: ReadonlyArray<{ id: ReelCoverVariant; label: string }> = [
  { id: 'foto', label: 'Foto' },
  { id: 'manset', label: 'Manşet' },
  { id: 'panel', label: 'Panel' },
  { id: 'bulten', label: 'Bülten' },
]
export function isReelCoverVariant(v: unknown): v is ReelCoverVariant {
  return v === 'foto' || v === 'manset' || v === 'panel' || v === 'bulten'
}
/** Toplu video (bülten, skor) kapağı: «Kapak yok» platformun kendi seçtiği kareyi bırakır. */
export const DIGEST_COVERS: Array<[string, string]> = [['manset', 'Manşet'], ['panel', 'Panel'], ['bulten', 'Bülten'], ['foto', 'Foto'], ['yok', 'Kapak yok']]
