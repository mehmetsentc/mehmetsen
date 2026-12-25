import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { VIDEO_EFFECTS, VIDEO_EFFECT_CATEGORIES, autoEffects, effectFilter, effectPreviewUrl, isVideoEffectId, reelEffectGraph } from './videoEffects'
import { defaultClip, parseClip } from './editProject'
import { editFfmpegArgs } from './editFfmpeg'
import { REEL_TEMPLATES, templateEffect } from '@/lib/reels/reelTemplates'

describe('video efektleri', () => {
  it('kimlikler tekil, her kategoride efekt ve galeri önizlemesi var', () => {
    expect(new Set(VIDEO_EFFECTS.map((e) => e.id)).size).toBe(VIDEO_EFFECTS.length)
    for (const c of VIDEO_EFFECT_CATEGORIES) expect(VIDEO_EFFECTS.some((e) => e.category === c.id)).toBe(true)
    for (const e of VIDEO_EFFECTS) {
      for (const ext of ['mp4', 'jpg'] as const) {
        const f = path.join(process.cwd(), 'public', effectPreviewUrl(e.id, ext))
        expect(fs.existsSync(f), f).toBe(true)
        expect(fs.statSync(f).size).toBeLessThan(200_000)
      }
    }
  })
  it('iç etiketler önekle ayrışır (aynı grafikte iki kez kullanılabilir)', () => {
    const a = effectFilter('parlama', 'o0', 'e0', 1080, 1920, 'fx0')!
    const b = effectFilter('parlama', 'o1', 'e1', 1080, 1920, 'fx1')!
    expect(a).toMatch(/^\[o0\].*\[e0\]$/)
    expect(a).toContain('[fx0a]')
    expect(b).toContain('[fx1a]')
    expect(effectFilter('yok', 'a', 'b', 1, 1, 'p')).toBeNull()
  })
  it('Kurgu: klip efekti saklanır ve ffmpeg grafiğine girer', () => {
    const c = { ...defaultClip({ id: 'v1', kind: 'video', durationMs: 3000 }, 'c0001'), effect: 'glitch' }
    const ok = parseClip(c, [{ id: 'v1', kind: 'video', durationMs: 3000 } as never])
    expect(ok.ok && ok.value.effect).toBe('glitch')
    const bad = parseClip({ ...c, effect: 'uydurma' }, [{ id: 'v1', kind: 'video', durationMs: 3000 } as never])
    expect(bad.ok && 'effect' in bad.value).toBe(false)
    const args = editFfmpegArgs({ W: 1080, H: 1920, clips: [{ clip: c, kind: 'video', path: '/tmp/v.mp4', hasAudio: false }], texts: [], audio: [], outro: null, output: '/tmp/o.mp4' })
    const g = args[args.indexOf('-filter_complex') + 1]!
    expect(g).toContain('trim=duration=3.000,setpts=PTS-STARTPTS[o0]')
    expect(g).toContain('[o0]rgbashift')
    expect(g).toMatch(/\[e0\]format=yuv420p,setsar=1,fps=30,[^;]*\[v0\]/)
  })
  it('Reels: açılış efekti yalnız ilk parçaya, sürekli efekt tüm videoya', () => {
    const v = reelEffectGraph('zoom-vurus', '0:v', 'vfx', 1080, 1920)!
    expect(v).toContain('trim=end=0.6')
    expect(v).toContain('concat=n=2:v=1:a=0[vfx]')
    const s = reelEffectGraph('film-greni', '0:v', 'vfx', 1080, 1920)!
    expect(s).not.toContain('concat')
    for (const t of REEL_TEMPLATES) {
      const e = templateEffect(t.id)
      if (e) expect(isVideoEffectId(e), `${t.id}: ${e}`).toBe(true)
    }
  })
  it('otomatik efekt: ilk klip vuruş, hassas haberde hiç', () => {
    const clips = [{ transition: 'none', kind: 'video' as const }, { transition: 'none', kind: 'video' as const }, { transition: 'fade', kind: 'image' as const }]
    expect(autoEffects(clips)).toEqual(['zoom-vurus', 'zoom-vurus', 'yavas-zoom'])
    expect(autoEffects(clips, { breaking: true })[0]).toBe('flas-giris')
    expect(autoEffects(clips, { sensitive: true })).toEqual([null, null, null])
  })
})
