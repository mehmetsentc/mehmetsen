import { describe, expect, it } from 'vitest'
import { estimateSeconds, parseJobRequest } from './model'
import { PRESENTATION_LIMITS, SKEC_CAST_PRESETS, parseCast, parseSkecPlan, parseSunumPlan, skecSpriteCount, sunumPresenterChars } from './presentation'
import { withSpokenText } from './spoken'

const beat = (layout: string, extra: Record<string, unknown> = {}) => ({ text: `Bu bir ${layout} cümlesidir.`, layout, prompt: 'city street at night', ...extra })

describe('parseSunumPlan', () => {
  it('ilk ve son cümleyi spiker yapar', () => {
    const p = parseSunumPlan({ beats: [beat('gorsel'), beat('bolunmus'), beat('gorsel')] }, 2)!
    expect(p.beats.map((b) => b.layout)).toEqual(['spiker', 'bolunmus', 'spiker'])
    expect(p.beats[0].prompt).toBe('')
  })
  it('fotoğraf sırası haberdeki fotoğraf sayısını aşarsa AI görsele düşer', () => {
    const p = parseSunumPlan({ beats: [beat('spiker'), beat('gorsel', { image: 5 }), beat('gorsel', { image: 1 }), beat('spiker')] }, 2)!
    expect(p.beats[1].image).toBeNull()
    expect(p.beats[1].prompt).toBe('city street at night')
    expect(p.beats[2].image).toBe(1)
  })
  it('görseli ve tarifi olmayan görsel cümlesi spikere döner', () => {
    const p = parseSunumPlan({ beats: [beat('spiker'), { text: 'Görselsiz cümle burada.', layout: 'gorsel' }, beat('spiker')] }, 0)!
    expect(p.beats[1].layout).toBe('spiker')
  })
  it('toplam konuşma sınırını aşan cümleleri atar', () => {
    const long = 'a'.repeat(200) + '.'
    const p = parseSunumPlan({ beats: Array.from({ length: 12 }, () => ({ text: long, layout: 'gorsel', prompt: 'x scene' })) }, 0)!
    expect(p.beats.reduce((n, b) => n + b.text.length, 0)).toBeLessThanOrEqual(PRESENTATION_LIMITS.sunumChars)
    expect(p.beats.at(-1)!.layout).toBe('spiker')
  })
  it('renk ve boş plan', () => {
    expect(parseSunumPlan({ beats: [] })).toBeNull()
    expect(parseSunumPlan({ beats: [beat('spiker')], accent: 'red' })!.accent).toBe('#e31b23')
    expect(parseSunumPlan({ beats: [beat('spiker')], accent: '#0B7A3B' })!.accent).toBe('#0B7A3B')
  })
  it('avatar maliyeti yalnız spikerin göründüğü cümlelerden', () => {
    const p = parseSunumPlan({ beats: [beat('spiker'), beat('gorsel'), beat('spiker')] }, 0)!
    expect(sunumPresenterChars(p)).toBe(p.beats[0].text.length + p.beats[2].text.length)
  })
})

describe('skeç', () => {
  it('en az 2 karakter ister, en çok 3 alır', () => {
    expect(parseCast([SKEC_CAST_PRESETS[0]])).toBeNull()
    expect(parseCast(SKEC_CAST_PRESETS)!.length).toBe(3)
  })
  it('hazır karakterler geçerli ve tohumları farklı', () => {
    const seeds = new Set(SKEC_CAST_PRESETS.map((c) => c.seed))
    expect(seeds.size).toBe(SKEC_CAST_PRESETS.length)
    expect(parseCast(SKEC_CAST_PRESETS.slice(0, 2))!.map((c) => c.seed)).toEqual([SKEC_CAST_PRESETS[0].seed, SKEC_CAST_PRESETS[1].seed])
  })
  it('geçersiz konuşanı ve ifadeyi düzeltir', () => {
    const p = parseSkecPlan({ title: 'T', lines: [{ speaker: 0, text: 'Merhaba!', expression: 'mutlu' }, { speaker: 5, text: 'Yok', expression: 'x' }, { speaker: 1, text: 'Selam.', expression: 'bilinmez' }] }, 2)!
    expect(p.lines).toHaveLength(2)
    expect(p.lines[1].expression).toBe('normal')
  })
  it('çizim sayısı: karakter başına kullanılan ifade × 2', () => {
    const p = parseSkecPlan({ lines: [{ speaker: 0, text: 'Bir.', expression: 'kizgin' }, { speaker: 1, text: 'İki.', expression: 'normal' }] }, 2)!
    expect(skecSpriteCount(p, 2)).toBe(2 * 2 + 1 * 2)
  })
})

describe('parseJobRequest / tahmin / okunuş', () => {
  it('sunum: haber ya da metin gerekir', () => {
    expect(parseJobRequest({ type: 'sunum', text: 'kısa' }).ok).toBe(false)
    const r = parseJobRequest({ type: 'sunum', newsId: 'abc12345', presetId: 'selin' })
    expect(r.ok && r.input.newsId).toBe('abc12345')
    expect(r.ok && r.input.presetId).toBe('selin')
  })
  it('skec: karakter ve fikir gerekir', () => {
    expect(parseJobRequest({ type: 'skec', text: 'Otobüs durağında iki kişi', cast: [SKEC_CAST_PRESETS[0]] }).ok).toBe(false)
    const r = parseJobRequest({ type: 'skec', text: 'Otobüs durağında iki kişi konuşur', cast: SKEC_CAST_PRESETS.slice(0, 2) })
    expect(r.ok).toBe(true)
  })
  it('avatar ayrıştırması değişmedi', () => {
    const r = parseJobRequest({ type: 'avatar', text: 'Merhaba', presetId: 'kerem' })
    expect(r.ok && r.input).toMatchObject({ text: 'Merhaba', presetId: 'kerem', quality: 'hizli', voiceId: null, imagePath: null })
  })
  it('tahminler makul', () => {
    const plan = parseSunumPlan({ beats: [beat('spiker'), beat('gorsel'), beat('spiker')] }, 0)!
    const s = estimateSeconds('sunum', { text: 'x', sunumPlan: plan })
    expect(s).toBeGreaterThan(240)
    expect(s).toBeLessThan(1200)
    expect(estimateSeconds('skec', { text: 'x', cast: SKEC_CAST_PRESETS.slice(0, 2) })).toBeGreaterThan(90)
  })
  it('seslendirme için okunuş alanı eklenir, metin değişmez', () => {
    const plan = parseSunumPlan({ beats: [{ text: 'Saat 19.30 itibarıyla %15 arttı.', layout: 'spiker' }] }, 0)!
    const out = withSpokenText('sunum', { text: 'x', sunumPlan: plan })
    expect(out.sunumPlan!.beats[0].text).toBe(plan.beats[0].text)
    expect(out.sunumPlan!.beats[0].spoken).toBeTruthy()
    const sk = parseSkecPlan({ lines: [{ speaker: 0, text: 'Dr. Ali geldi.' }, { speaker: 1, text: 'Tamam.' }] }, 2)!
    expect(withSpokenText('skec', { text: 'x', skecPlan: sk }).skecPlan!.lines[0].spoken).toBeTruthy()
  })
})
