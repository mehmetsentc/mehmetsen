import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import ffmpegPath from 'ffmpeg-static'
import { afterAll, describe, expect, it } from 'vitest'
import { editFfmpegArgs, type BuildInput } from './editFfmpeg'
import { defaultClip, timeline, type VideoClip } from './editProject'

const dir = mkdtempSync(path.join(os.tmpdir(), 'kesme-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
const F = ffmpegPath as unknown as string
const W = 192
const H = 108

/** Gerçek ffmpeg: düz kesmeden sonraki klip donuyordu (kareleri tek ana yığılıyordu). */
describe('düz kesme: gerçek üretim', () => {
  const src = path.join(dir, 'src.mp4')
  execFileSync(F, ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `testsrc2=s=${W}x${H}:r=30:d=4`, '-pix_fmt', 'yuv420p', src])
  const frames = (ms: number, segment: boolean, soft?: Pick<VideoClip, 'transition' | 'transitionMs'>) => {
    const clips = ['aaaa', 'bbbb', 'cccc'].map((id) => ({ clip: { ...defaultClip({ id, kind: 'video', durationMs: 4000 } as never, id), inMs: 0, outMs: ms, transition: 'none', ...soft } as VideoClip, kind: 'video' as const, path: src, hasAudio: false }))
    const total = timeline(clips.map((c) => c.clip)).total
    const out = path.join(dir, segment ? 'o.mov' : 'o.mp4')
    const input: BuildInput = { W, H, clips, texts: [], audio: [], outro: null, output: out, preset: 'ultrafast', crf: 1, ...(segment ? { segment: { skipMs: 0, frames: Math.round((total * 30) / 1000) } } : {}) }
    execFileSync(F, editFfmpegArgs(input))
    const raw = execFileSync(F, ['-loglevel', 'error', '-i', out, '-map', '0:v', '-vf', 'format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 1e8 })
    const size = W * H
    const n = raw.length / size
    let still = 0
    for (let i = 1; i < n; i++) {
      let d = 0
      for (let j = 0; j < size; j++) d += Math.abs(raw[i * size + j]! - raw[(i - 1) * size + j]!)
      if (d / size < 0.05) still++
    }
    return { n, still, want: (total * 30) / 1000 }
  }
  for (const segment of [false, true])
    it.each([1000, 1020, 1084, 1460])(`${segment ? 'bölümlü' : 'tek parça'}, %i ms: hiçbir klip donmaz, süre tam`, (ms) => {
      const r = frames(ms, segment)
      expect(Math.abs(r.n - r.want)).toBeLessThanOrEqual(1.01)
      expect(r.still).toBeLessThanOrEqual(3)
    })
  it.each([200, 900, 1500])('geçiş süresi %i ms: üretilen kare sayısı çizelgeyle aynı', (transitionMs) => {
    const r = frames(1460, false, { transition: 'smoothleft', transitionMs })
    expect(Math.abs(r.n - r.want)).toBeLessThanOrEqual(1.01)
  })
})
