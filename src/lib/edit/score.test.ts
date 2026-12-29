import { describe, expect, it } from 'vitest'
import { applyPrompt, composeScore, parseScore, readPrompt, SCORE_LEADS, planScore, scoreBlocks, scoreSamples, SCORE_MOODS, wavHeader, type Score } from './score'
import { audioLenMs, parseAudio, type AudioItem, type TextItem } from './editProject'
import { retime } from './audioEdit'

const line = (text: string, startMs: number): TextItem => ({ id: `t${startMs}`.padEnd(5, '0'), text, startMs, endMs: startMs + 3000, style: 'altyazi', x: 0.5, y: 0.8, size: 60, color: '#FFFFFF' })
const pcm = (s: Score, ms: number, rate = 16_000) => { const all: number[] = []; for (const b of scoreBlocks(s, ms, rate)) for (const v of b) all.push(v); return all }
const rms = (x: number[]) => Math.sqrt(x.reduce((a, b) => a + b * b, 0) / x.length)
const o = { texts: [], parts: [], spoken: '', totalMs: 60_000, grave: false, research: false, seed: 7 }

describe('müzik motoru', () => {
  it('ton ve bölümler projeden okunur', () => {
    expect(planScore({ ...o, grave: true, research: true }).mood).toBe('agir')
    expect(planScore({ ...o, research: true }).mood).toBe('arastirma')
    expect(planScore({ ...o, spoken: 'Şampiyon takım derbi galibiyetiyle turnuvayı kapattı.' }).mood).toBe('enerjik')
    expect(planScore({ ...o, spoken: 'Kazada bir kişi hayatını kaybetti.' }).mood).toBe('agir')
    const s = planScore({ ...o, research: true, parts: [{ startMs: 0, part: 'A' }, { startMs: 5000, part: 'A' }, { startMs: 20_000, part: 'B' }, { startMs: 40_000, part: 'C' }], texts: [line('Şüpheli tehdit iddiası soruşturuluyor', 22_000)] })
    expect(s.marks).toEqual([{ ms: 0, level: 2 }, { ms: 20_000, level: 3 }, { ms: 40_000, level: 1 }])
  })
  it('ağır konuda vurmalı hiç yoktur; yoğunluk arttıkça nota artar', () => {
    const heavy = composeScore({ mood: 'agir', seed: 1, marks: [{ ms: 0, level: 3 }] }, 60_000)
    expect(heavy.some((n) => n.voice === 'kick' || n.voice === 'hat')).toBe(false)
    const n = (level: number) => composeScore({ mood: 'haber', seed: 1, marks: [{ ms: 0, level }] }, 60_000).length
    expect(n(0)).toBeLessThan(n(1))
    expect(n(1)).toBeLessThan(n(2))
    expect(n(2)).toBeLessThan(n(3))
  })
  it('aynı tarif aynı sesi verir, blok boyu sonucu değiştirmez, süre tamdır', () => {
    const s: Score = { mood: 'arastirma', seed: 42, marks: [{ ms: 0, level: 2 }] }
    const a = pcm(s, 5000)
    expect(a.length).toBe(scoreSamples(5000, 16_000) * 2)
    expect(pcm(s, 5000)).toEqual(a)
    const b: number[] = []
    for (const x of scoreBlocks(s, 5000, 16_000, 0.7)) for (const v of x) b.push(v)
    expect(a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i]!)), 0)).toBeLessThanOrEqual(2)
    expect(pcm({ ...s, seed: 43 }, 5000)).not.toEqual(a)
  })
  it('her tonda ses duyulur düzeydedir ve patlamaz', () => {
    for (const mood of SCORE_MOODS) for (const level of [0, 3]) {
      const x = pcm({ mood, seed: 3, marks: [{ ms: 0, level }] }, 12_000)
      const peak = x.reduce((a, b) => Math.max(a, Math.abs(b)), 0)
      expect(rms(x), `${mood} ${level}`).toBeGreaterThan(900)
      expect(peak, `${mood} ${level}`).toBeLessThan(31_500)
      expect(Math.abs(x.reduce((a, b) => a + b, 0) / x.length)).toBeLessThan(200)
    }
  })
  it('tarif kayıtta korunur, bozuk tarif müziği düşürmez; hız değişince bölümler taşınır', () => {
    const score = { mood: 'haber', seed: 5, marks: [{ ms: 0, level: 1 }, { ms: 10_000, level: 3 }] } as Score
    const raw = { id: 'm0001', kind: 'music', assetId: null, music: null, score, text: null, startMs: 0, endMs: null, volume: 0.2, fade: true }
    const r = parseAudio(raw, [])
    expect(r.ok && r.value).toMatchObject({ music: null, score })
    expect(parseScore({ mood: 'yok', marks: [] })).toBeNull()
    const bad = parseAudio({ ...raw, score: { mood: 'yok' } }, [])
    expect(bad.ok && bad.value.music).toBe('modern')
    const v: AudioItem = { id: 'v0001', kind: 'voice', assetId: 'ses01', music: null, text: null, startMs: 0, endMs: 20_000, volume: 1, fade: false }
    const out = retime({ clips: [], texts: [], audio: [v, r.ok ? r.value : v] }, 'v0001', 2, [], true)
    expect(out.audio[1]!.score!.marks[1]!.ms).toBe(5000)
    expect(audioLenMs(out.audio[1]!, null)).toBeNull()
  })
  it('yazılı tarif: ton, çalgı, davul, tempo ve akış anlaşılır', () => {
    expect(readPrompt('Piyano ağırlıklı, gerilimli, davulsuz, sonda yükselsin')).toMatchObject({ mood: 'gerilim', lead: 'piyano', drums: false, end: 3, lift: 0 })
    expect(readPrompt('hüzünlü keman, yavaş tempo, davul olmasın')).toMatchObject({ mood: 'agir', lead: 'yayli', tempo: 0.8, drums: false })
    expect(readPrompt('başta sakin, sonra güçlensin, sonunda sönsün')).toMatchObject({ start: 0, end: 0 })
    expect(readPrompt('piyano olmasın, gitar olsun, davullu')).toMatchObject({ lead: 'gitar', drums: true })
    expect(readPrompt('ney ve koro olsun').missing).toEqual(['ney', 'koro'])
    expect(readPrompt('asdf qwe').understood).toEqual([])
    const s: Score = { mood: 'haber', seed: 9, marks: [{ ms: 0, level: 2 }, { ms: 9000, level: 1 }, { ms: 20_000, level: 1 }] }
    const out = applyPrompt(s, 'gerilimli gitar, sonda yükselsin')
    expect(out).toMatchObject({ mood: 'gerilim', lead: 'gitar', seed: 9, prompt: 'gerilimli gitar, sonda yükselsin' })
    expect(out.marks.map((m) => m.level)).toEqual([2, 1, 3])
    expect(parseScore(out)).toEqual(out)
  })
  it('davul isteği tonu ezer; her çalgı farklı ve duyulur; müzik son saniyeye kadar sürer', () => {
    const has = (s: Score) => composeScore(s, 30_000).some((n) => n.voice === 'kick')
    const marks = [{ ms: 0, level: 2 }]
    expect(has({ mood: 'agir', seed: 1, marks, drums: true })).toBe(true)
    expect(has({ mood: 'haber', seed: 1, marks, drums: false })).toBe(false)
    const level = SCORE_LEADS.map((lead) => Math.round(rms(pcm({ mood: 'haber', seed: 1, marks, lead }, 8000))))
    expect(new Set(level).size).toBe(SCORE_LEADS.length)
    const long = pcm({ mood: 'arastirma', seed: 1, marks: [{ ms: 0, level: 1 }] }, 95_000, 8000)
    for (let i = 0; i + 16_000 <= long.length; i += 16_000) expect(rms(long.slice(i, i + 16_000)), `${i / 16_000}. sn`).toBeGreaterThan(700)
  })
  it('WAV başlığı doğru boyutu yazar', () => {
    const v = new DataView(wavHeader(100, 32_000).buffer)
    expect([v.getUint32(24, true), v.getUint32(40, true)]).toEqual([32_000, 400])
  })
})
