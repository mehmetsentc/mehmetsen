/** Çizelgede katman bazında sustur / tek dinle. Susturma projeye yazılır (dışa aktarmada da geçerli, geri alınabilir); tek dinle yalnız önizlemededir. */
import { SFX_VOLUME, type AudioItem, type AudioKind } from '@/lib/edit/editProject'

export const DEFAULT_VOLUME: Record<AudioKind, number> = { voice: 1, music: 0.25, sfx: SFX_VOLUME }

export const isMuted = (audio: readonly AudioItem[], kind: AudioKind): boolean => {
  const own = audio.filter((a) => a.kind === kind)
  return own.length > 0 && own.every((a) => a.volume === 0)
}
/** Açarken önceki düzey bilinmiyorsa (sayfa yenilendi) türün olağan düzeyi kullanılır. */
export function muteTrack(audio: readonly AudioItem[], kind: AudioKind, mute: boolean, before: ReadonlyMap<string, number>): AudioItem[] {
  return audio.map((a) => (a.kind !== kind ? a : { ...a, volume: mute ? 0 : a.volume || before.get(a.id) || DEFAULT_VOLUME[kind] }))
}
/** Örneklerin tepe değeri, dBFS. Sessizse −Infinity. */
export function peakDb(channels: readonly Float32Array[], gain: number): number {
  let max = 0
  for (const c of channels) for (let i = 0; i < c.length; i++) { const v = Math.abs(c[i]!); if (v > max) max = v }
  return 20 * Math.log10(max * gain)
}
