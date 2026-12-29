import { describe, expect, it } from 'vitest'
import type { AudioItem } from '@/lib/edit/editProject'
import { isMuted, muteTrack, peakDb } from './trackSound'

const a = (id: string, kind: AudioItem['kind'], volume: number) => ({ id, kind, volume }) as AudioItem

describe('ses katmanı', () => {
  it('yalnız kendi katmanını susturur, açınca önceki düzey gelir', () => {
    const list = [a('m', 'music', 0.4), a('v', 'voice', 1)]
    const off = muteTrack(list, 'music', true, new Map())
    expect(off.map((x) => x.volume)).toEqual([0, 1])
    expect(isMuted(off, 'music')).toBe(true)
    expect(muteTrack(off, 'music', false, new Map([['m', 0.4]])).map((x) => x.volume)).toEqual([0.4, 1])
    expect(muteTrack(off, 'music', false, new Map())[0]!.volume).toBe(0.25)
  })
  it('boş katman susturulmuş sayılmaz', () => expect(isMuted([], 'sfx')).toBe(false))
  it('tepe değeri kazançla ölçülür', () => {
    expect(peakDb([new Float32Array([0.1, -0.5])], 1)).toBeCloseTo(-6.02, 1)
    expect(peakDb([new Float32Array([0.5])], 2)).toBeCloseTo(0, 5)
    expect(peakDb([new Float32Array([0])], 1)).toBe(-Infinity)
  })
})
