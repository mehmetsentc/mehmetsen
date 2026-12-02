import { describe, expect, it } from 'vitest'
import { resolvePack, stillMoveFor, transitionFor, TRANSITIONS } from './storyMotion'
import { graphicFitsText, numberOf, parseGraphic } from './storyGraphic'
import { joinArgs, stillSegmentArgs, zoomExpr } from './storyFfmpeg'
import { animKeyFor, parseBlur, parsePlan, parseScene, renderKeyFor, type StoryProject, type StoryScene } from './storyProject'

describe('HAREKET DİLİ', () => {
  it('otomatik paket: ağır haber › tür', () => {
    expect(resolvePack({ style: 'haber', gravity: 'agir' })).toBe('agir')
    expect(resolvePack({ style: 'spor' })).toBe('spor')
    expect(resolvePack({ style: 'dosya' })).toBe('dosya')
    expect(resolvePack({ style: 'belgesel' })).toBe('sakin')
    expect(resolvePack({ style: 'haber' })).toBe('canli')
    expect(resolvePack({ style: 'haber', motion: 'sert' })).toBe('sert')
    expect(resolvePack({ style: 'haber', motion: 'sert', gravity: 'agir' })).toBe('agir')
  })
  it('sakin paket eski davranış: kayma + yumuşak geçiş', () => {
    for (let i = 0; i < 6; i++) expect(stillMoveFor('sakin', i)).toBe('drift')
    for (let i = 1; i < 6; i++) expect(transitionFor('sakin', i)).toBe('fade')
  })
  it('sahne seçimi paketi ezer, ağır haberde ezmez', () => {
    expect(stillMoveFor('canli', 0, 'panR')).toBe('panR')
    expect(stillMoveFor('agir', 0, 'punch')).toBe('slowZoom')
  })
  it('ffmpeg: zoompan tek görüntüden, geçiş beyaz listeden', () => {
    const a = stillSegmentArgs({ image: 'i.jpg', output: 'o.mp4', seconds: 3, index: 0, move: 'punch' }).join(' ')
    expect(a).toContain('zoompan=')
    expect(a).not.toContain('-loop')
    expect(zoomExpr('zoomIn', 90).z).toContain('on/90')
    expect(stillSegmentArgs({ image: 'i.jpg', output: 'o.mp4', seconds: 3, index: 0 }).join(' ')).toContain('-loop')
    expect(joinArgs({ prev: 'a', prevLen: 3, cur: 'b', curLen: 3, last: false, output: 'o', transition: 'slideleft' }).join(' ')).toContain('xfade=transition=slideleft')
    expect(joinArgs({ prev: 'a', prevLen: 3, cur: 'b', curLen: 3, last: false, output: 'o', transition: 'x;rm' as never }).join(' ')).toContain('xfade=transition=fade')
    expect(TRANSITIONS).toContain('fadewhite')
  })
})

describe('BİLGİ GRAFİĞİ', () => {
  it('Türkçe sayı', () => {
    expect(numberOf('₺3,8 MN')).toBe(3.8)
    expect(numberOf('1.209 kişi')).toBe(1209)
    expect(numberOf('%42')).toBe(42)
  })
  it('ayrıştırma ve sınırlar', () => {
    expect(parseGraphic({ type: 'sutun', items: [{ label: 'A', value: 1 }] })).toBeNull()
    const g = parseGraphic({ type: 'akis', steps: [{ icon: 'yok', label: 'Kişi' }, { icon: 'kart', label: 'Kart' }, {}, {}, {}, {}] })
    expect(g?.type === 'akis' && g.steps.map((s) => s.icon)).toEqual(['kisi', 'kart'])
    expect(parseGraphic({ type: 'zararli' })).toBeNull()
  })
  it('uydurma sayı içeren AI grafiği atılır', () => {
    const g = parseGraphic({ type: 'sutun', items: [{ label: 'Maliyet', value: 1.2, text: '₺1,2 MN' }, { label: 'Bedel', value: 3.8, text: '₺3,8 MN' }] })!
    expect(graphicFitsText(g, 'İşlerin maliyetini 1,2 milyondan 3,8 milyona şişirdi.')).toBe(true)
    expect(graphicFitsText(g, 'İşlerin maliyetini şişirdi.')).toBe(false)
    const plan = parsePlan(JSON.stringify({ scenes: [{ text: 'Maliyet 1,2 milyondan 3,8 milyona çıktı.', graphic: { type: 'sutun', items: [{ label: 'A', value: 1.2, text: '1,2' }, { label: 'B', value: 9, text: '9' }] } }] }), { script: '', topic: 'x', assets: [] }, () => 'abcd1234')
    expect(plan.scenes[0]!.graphic).toBeUndefined()
  })
})

describe('YÜZ GİZLEME ve HAREKETLENDİR', () => {
  const base: StoryScene = { id: 'abcd1234', text: 'Merhaba dünya.', highlights: [], label: null, visual: { kind: 'card' }, keepAudio: false, reason: null, need: null }
  it('kutular 0–1 aralığına kırpılır, en fazla 6', () => {
    expect(parseBlur([{ x: 0.9, y: -1, w: 0.5, h: 0.2 }])).toEqual([{ x: 0.9, y: 0, w: 0.1, h: 0.2 }])
    expect(parseBlur(Array.from({ length: 9 }, () => ({ x: 0, y: 0, w: 0.1, h: 0.1 })))).toHaveLength(6)
    expect(parseBlur([{ x: 0, y: 0, w: 0.001, h: 0.5 }])).toEqual([])
  })
  it('klip istemciden yazılamaz; yalnız kaldırılabilir', () => {
    const prev = { ...base, anim: { key: 'k', path: 'p', url: 'u', seconds: 3, usd: 0.06, error: null, at: 1, draft: false } }
    const forged = parseScene({ ...base, anim: { key: 'x', path: 'evil' } }, [], prev)
    expect(forged.ok && forged.value.anim?.path).toBe('p')
    const removed = parseScene({ ...base, anim: null }, [], prev)
    expect(removed.ok && removed.value.anim).toBeNull()
  })
  it('anahtar cümle ve sesle değişir; render anahtarı paket ve grafikle değişir', () => {
    expect(animKeyFor({}, base, 'img:x')).not.toBe(animKeyFor({}, { ...base, text: 'Başka.' }, 'img:x'))
    const p = { scenes: [base], style: 'haber', seriesLabel: 'N', rights: { kind: 'owned', sourceName: null, note: null }, assets: [] } as unknown as StoryProject
    const k1 = renderKeyFor(p)
    expect(renderKeyFor({ ...p, motion: 'sert' })).not.toBe(k1)
    expect(renderKeyFor({ ...p, scenes: [{ ...base, graphic: { type: 'soru', title: null } }] })).not.toBe(k1)
    expect(renderKeyFor({ ...p, scenes: [{ ...base, blur: [{ x: 0, y: 0, w: 0.2, h: 0.2 }] }] })).not.toBe(k1)
  })
})
