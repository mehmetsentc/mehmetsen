/**
 * HABERLER ARASI GEÇİŞ (25 Ara 2026): ses ve görüntü tek hareket olarak kurulur (saf).
 *   rüzgâr yükselir (eski haber çıkar) → sahne değişir → yumuşak vuruş ve çan (yeni haber yerleşir).
 * Sesler iki anlatımın arasındaki boşluğa sığar; konuşmanın üstüne binmez.
 */
import type { Pcm } from './audio'

/** Sahne değişiminden önce / sonra anlatımın sustuğu süre (saniye). */
export const STORY_TAIL = 0.8
export const STORY_LEAD = 0.6

export type FxCue = { clip: 'rise' | 'fall' | 'chime'; at: number; gain: number }
/** `change` = sahnenin değiştiği an. Her geçiş türünün sesi kendi görüntüsüne uyar. */
export function storyTransitionFx(kind: 'fade' | 'slide' | 'number', change: number): FxCue[] {
  const rise = { clip: 'rise' as const, at: change - 0.6 }
  if (kind === 'slide') return [{ ...rise, gain: 0.5 }, { clip: 'fall', at: change - 0.1, gain: 0.35 }, { clip: 'chime', at: change + 0.02, gain: 0.3 }]
  if (kind === 'number') return [{ ...rise, gain: 0.35 }, { clip: 'chime', at: change - 0.05, gain: 0.6 }]
  return [{ ...rise, gain: 0.3 }, { clip: 'chime', at: change - 0.05, gain: 0.4 }]
}

/** Yumuşak vuruş + çan (0,6 sn). Her haberde nota bir basamak yükselir: geçişler birbirinin devamı gibi duyulur. */
export function chimeClip(sampleRate: number, step: number): Pcm {
  const root = 523.25 * 2 ** ([0, 2, 4, 7, 9, 12, 14][step % 7]! / 12)
  const data = new Float32Array(Math.round(sampleRate * 0.6))
  for (let i = 0; i < data.length; i++) {
    const t = i / sampleRate
    const s = (f: number) => Math.sin(2 * Math.PI * f * t)
    const attack = Math.min(1, t / 0.006)
    const end = Math.min(1, (0.6 - t) / 0.08)
    data[i] = attack * end * (0.45 * s(70) * Math.exp(-t * 16) + 0.3 * s(root) * Math.exp(-t * 7) + 0.18 * s(root * 1.5) * Math.exp(-t * 9))
  }
  return { sampleRate, data }
}
