import { describe, expect, it } from 'vitest'
import { REEL_STEPS, aiJobSteps, emptySteps, enterStep, finishSteps, overallProgress, parseSteps, updateStep } from './jobSteps'

const states = (s: ReturnType<typeof emptySteps>) => s.steps.map((x) => x.state).join(',')

describe('Görev Merkezi — adımlar', () => {
  it('adıma geçince önceki biter, atlanan «skip» olur', () => {
    let s = emptySteps(REEL_STEPS, 1)
    s = enterStep(s, 'oku', undefined, 2)
    expect(states(s)).toBe('run,wait,wait,wait,wait,wait')
    s = enterStep(s, 'ses', undefined, 3)
    expect(states(s)).toBe('done,skip,run,wait,wait,wait')
    expect(s.steps[0]!.finishedAt).toBe(3)
  })

  it('yüzde ve not yalnız çalışan adıma yazılır; genel ilerleme artar', () => {
    let s = enterStep(emptySteps(REEL_STEPS), 'cizim')
    const before = overallProgress(s)
    s = updateStep(s, { pct: 0.5, note: 'Kare 300 / 600' })
    expect(s.steps.find((x) => x.id === 'cizim')!.pct).toBe(0.5)
    expect(s.steps.find((x) => x.id === 'oku')!.note).toBeUndefined()
    expect(overallProgress(s)).toBeGreaterThan(before)
    expect(updateStep(s, { pct: 7 }).steps.find((x) => x.id === 'cizim')!.pct).toBe(1)
  })

  it('iş biterse kalan adımlar atlanır; hata çalışan adımı kırmızı yapar', () => {
    const s = enterStep(emptySteps(REEL_STEPS), 'medya')
    expect(states(finishSteps(s, true))).toBe('skip,skip,skip,done,skip,skip')
    const f = finishSteps(s, false, 9, 'video indirilemedi')
    expect(f.steps.find((x) => x.id === 'medya')).toMatchObject({ state: 'fail', note: 'video indirilemedi' })
    expect(overallProgress(finishSteps(s, true))).toBe(1)
  })

  it('listede olmayan adım sona eklenir; JSON gidip gelir', () => {
    const s = enterStep(emptySteps(REEL_STEPS), 'paylas', 'Instagram’a gönderiliyor')
    expect(s.steps.at(-1)).toMatchObject({ id: 'paylas', state: 'run', label: 'Instagram’a gönderiliyor' })
    expect(parseSteps(JSON.stringify(s))).toEqual(s)
    expect(parseSteps('{bozuk')).toBeNull()
    expect(parseSteps(JSON.stringify({ steps: [{ id: 1 }] }))).toBeNull()
  })

  it('AI Stüdyo işi: sırada → GPU açılıyor → üretiliyor → hazır', () => {
    const base = { progress: 0, message: null, error: null, createdAt: 1, startedAt: null, finishedAt: null }
    expect(aiJobSteps({ ...base, status: 'sirada', gpuStatus: 'aciliyor' }).steps.map((x) => x.state)).toEqual(['done', 'run', 'wait', 'wait'])
    expect(aiJobSteps({ ...base, status: 'sirada', gpuStatus: 'kapali' }).steps[0]!.state).toBe('run')
    const run = aiJobSteps({ ...base, status: 'calisiyor', progress: 0.4, message: 'Kare üretiliyor', startedAt: 2 })
    expect(run.steps[2]).toMatchObject({ state: 'run', pct: 0.4, note: 'Kare üretiliyor' })
    expect(aiJobSteps({ ...base, status: 'hazir', startedAt: 2, finishedAt: 5 }).steps.every((x) => x.state === 'done')).toBe(true)
    expect(aiJobSteps({ ...base, status: 'hata', error: 'GPU yok', finishedAt: 5 }).steps[2]).toMatchObject({ state: 'fail', note: 'GPU yok' })
  })
})
