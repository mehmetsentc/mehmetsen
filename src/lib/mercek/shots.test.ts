import { existsSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { VIDEO_EFFECTS } from '@/lib/edit/videoEffects'
import { clock, editNotes, mergeScenes, pieces, placements, shotProgress, SCENE_EFFECTS, SCENE_SOUNDS, SHOT_KINDS, SHOT_LABEL, shotListText, shotsOf, SOUND_LABEL, timeScenes, type Media, type Scene, type Shot } from './shots'

const shot = (add: string, at = ''): Shot => ({ kind: 'PHOTO', add, find: '', source: null, at })
const scene = (text: string, shots = [shot('x')], o: Partial<Scene> = {}): Scene => ({ part: 'EXPLAIN', text, shots, ...o })

describe('çekim listesi', () => {
  it('önerilen her efekt ve ses gerçekten vardır', () => {
    for (const e of SCENE_EFFECTS) if (e !== 'none') expect(VIDEO_EFFECTS.some((x) => x.id === e), e).toBe(true)
    for (const s of SCENE_SOUNDS) if (s !== 'none') expect(existsSync(path.resolve(`src/lib/reels/assets/audio/broadcast/${s}.wav`)), s).toBe(true)
    expect(SHOT_KINDS.every((k) => SHOT_LABEL[k]) && SCENE_SOUNDS.every((k) => SOUND_LABEL[k])).toBe(true)
  })
  it('sahneler süreyi boşluksuz doldurur; görüntü, sözcüğü söylenirken girer', () => {
    const t = timeScenes([scene('a'.repeat(50)), scene(`${'b'.repeat(25)}İhale günü ${'c'.repeat(14)}`, [shot('1'), shot('2', 'ihale günü')])], 10_000)
    expect([t[0]!.startMs, t[0]!.endMs, t[1]!.startMs, t[1]!.endMs]).toEqual([0, 5000, 5000, 10_000])
    expect(t[1]!.shots.map((s) => [s.startMs, s.endMs])).toEqual([[5000, 7500], [7500, 10_000]])
  })
  it('sözcüğü metinde bulunmayan görüntüler arayı eşit böler; sıra hiç bozulmaz', () => {
    const t = timeScenes([scene('x'.repeat(100), [shot('1'), shot('2', 'yok'), shot('3'), shot('4', 'bulunmaz')])], 8000)
    expect(t[0]!.shots.map((s) => s.startMs)).toEqual([0, 2000, 4000, 6000])
    const back = timeScenes([scene('önce bu sonra şu geldi', [shot('1'), shot('2', 'şu geldi'), shot('3', 'bu sonra')])], 9000)[0]!.shots
    expect(back[2]!.startMs).toBeGreaterThan(back[1]!.startMs)
    expect(back[2]!.endMs).toBe(9000)
  })
  it('eski senaryolar da okunur', () => {
    expect(shotsOf({ part: 'HOOK', text: 'x', visual: 'Rapor', visualKind: 'DOCUMENT' })).toMatchObject([{ kind: 'DOCUMENT', add: 'Rapor' }])
    expect(shotsOf({ part: 'HOOK', text: 'x' })).toEqual([])
  })
  it('elle düzenlemede değişmeyen paragraf kendi planını korur', () => {
    const old = [scene('bir', [shot('A')]), scene('iki', [shot('B')]), scene('üç', [shot('C')])]
    const add = (l: Scene[]) => l.map((s) => shotsOf(s)[0]?.add ?? null)
    expect(add(mergeScenes(old, ['bir', 'yeni', 'iki', 'üç']))).toEqual(['A', null, 'B', 'C'])
    expect(add(mergeScenes(old, ['bir', 'iki değişti', 'üç']))).toEqual(['A', 'B', 'C'])
    expect(add(mergeScenes(old, ['üç', 'bir']))).toEqual(['C', 'A'])
  })
  it('eklenen görüntüler bölümü doldurur; eksik olanın süresi öncekine geçer, kısa kalan eşitlenir', () => {
    const m = (id: string): Media => ({ id, kind: 'image', url: id, name: id, durationMs: null })
    const pool = new Map(['a', 'b'].map((x) => [x, m(x)]))
    const at = (ids: Array<string | undefined>, ms = 9000) => placements(timeScenes([scene('x'.repeat(90), ids.map((media) => ({ ...shot('g'), media })))], ms)[0]!, pool).map((p) => [p.shot, p.media.id, Math.round(p.ms)])
    expect(at([undefined, 'a', 'b'])).toEqual([[1, 'a', 6000], [2, 'b', 3000]])
    expect(at(['a', undefined, undefined])).toEqual([[0, 'a', 9000]])
    expect(at(['a', 'silinmiş', 'b'])).toEqual([[0, 'a', 6000], [2, 'b', 3000]])
    expect(at([undefined])).toEqual([])
    expect(at(['a', 'b', 'a'], 1500)).toEqual([[0, 'a', 500], [1, 'b', 500], [2, 'a', 500]])
    expect(shotProgress([scene('x', [{ ...shot('1'), media: 'a' }, { ...shot('2'), media: 'yok' }, shot('3')])], [m('a')])).toEqual({ total: 3, ready: 1 })
  })
  it('kısa video tekrarlanır; toplam süre korunur, kırpıntı kalmaz', () => {
    for (const [ms, max] of [[9000, 4000], [8100, 4000], [500, 4000], [4300, 4000], [1100, 960], [180_400, 59_000]] as const) {
      const p = pieces(ms, max)
      expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(ms)
      expect(Math.max(...p)).toBeLessThanOrEqual(max)
      if (ms >= 1200) expect(Math.min(...p)).toBeGreaterThanOrEqual(600)
    }
    expect(pieces(3000, 4000)).toEqual([3000])
  })
  it('indirilen liste ve kurgu önerisi okunur; «yok» yazılmaz', () => {
    const s = scene('Metin', [{ ...shot('İlanı ekle'), source: 's1', find: 'ilan.gov.tr' }], { title: 'İhale', transition: 'none', effect: 'yavas-zoom', sound: 'none', music: 'sakin' })
    expect(editNotes(s)).toEqual([['Görüntü efekti', 'Yavaş yakınlaşma'], ['Müzik', 'Sakin']])
    expect(shotListText('Başlık', timeScenes([s], 65_000), (p) => p, () => 'tutanak.pdf')).toContain('1. İhale (0:00–1:05)\nMetin\n[ ] 0:00 Fotoğraf: İlanı ekle Nereden: ilan.gov.tr Kaynak: tutanak.pdf')
    expect(clock(59_700)).toBe('1:00')
  })
})
