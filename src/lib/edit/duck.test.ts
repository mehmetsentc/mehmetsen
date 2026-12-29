import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { joinSegmentsArgs } from './editFfmpeg'
import type { AudioItem } from './editProject'

const item = (id: string, kind: 'music' | 'voice', v: Partial<AudioItem> = {}): AudioItem => ({ id, kind, assetId: null, music: null, text: null, startMs: 0, endMs: null, volume: 1, fade: false, ...v })
const graph = (audio: AudioItem[]) => {
  const a = joinSegmentsArgs({ list: '/tmp/l.txt', totalMs: 6000, closing: false, output: '/tmp/o.mp4', audio: audio.map((x) => ({ item: x, path: `/tmp/${x.id}.wav`, loop: false })) })
  return a[a.indexOf('-filter_complex') + 1]!
}
const hasFfmpeg = (() => { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true } catch { return false } })()

describe('konuşurken müziği kısma', () => {
  it('kapalıyken karışım değişmez', () => {
    expect(graph([item('m1', 'music'), item('v1', 'voice')])).not.toContain('sidechaincompress')
  })
  it('seslendirme yoksa kısma kurulmaz', () => {
    expect(graph([item('m1', 'music', { duck: true })])).not.toContain('sidechaincompress')
  })
  it('birden fazla seslendirme tek denetim sesinde toplanır', () => {
    const g = graph([item('m1', 'music', { duck: true }), item('v1', 'voice'), item('v2', 'voice', { startMs: 3000 })])
    expect(g).toContain('[sv1][sv2]amix=inputs=2')
    expect(g).toContain('[mu0][key0]sidechaincompress')
  })
  it.runIf(hasFfmpeg)('gerçek ffmpeg: müzik konuşma sırasında kısılır, sonra geri gelir', () => {
    // seslendirme çıkıştan ayrılır (volume≈0 karışım), yalnız 440 Hz müzik ölçülür
    const g = graph([item('m1', 'music', { duck: true, volume: 0.5 }), item('v1', 'voice', { startMs: 2000, endMs: 4000 })])
    const run = (from: number) => {
      const err = execFileSync('bash', ['-c', `ffmpeg -hide_banner -f lavfi -i anullsrc=r=48000:cl=stereo:d=6 -f lavfi -i "sine=f=440:r=48000:d=6" -f lavfi -i "sine=f=6000:r=48000:d=2" -filter_complex "$G" -map "[z]" -f null - 2>&1`], { env: { ...process.env, G: `${g};[mix]lowpass=f=600,lowpass=f=600,lowpass=f=600,atrim=${from}:${from + 0.8},volumedetect[z]` } }).toString()
      return Number(/mean_volume: (-?[\d.]+)/.exec(err)![1])
    }
    expect(run(0.8) - run(2.8)).toBeGreaterThan(6)
    expect(Math.abs(run(0.8) - run(5.1))).toBeLessThan(2)
  })
})
