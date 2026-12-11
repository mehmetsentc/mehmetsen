import { describe, expect, it } from 'vitest'
import { TEXT_PRESETS, TEXT_PRESET_CATEGORIES, isTextPresetId, presetPrimary, textPreset } from './textPresets'
import { parseText } from './editProject'

describe('yazı şablonları', () => {
  it('kimlikler tekil, her kategoride şablon var', () => {
    expect(new Set(TEXT_PRESETS.map((p) => p.id)).size).toBe(TEXT_PRESETS.length)
    for (const c of TEXT_PRESET_CATEGORIES) expect(TEXT_PRESETS.some((p) => p.category === c.id)).toBe(true)
    for (const p of TEXT_PRESETS) {
      expect(p.size).toBeGreaterThanOrEqual(20)
      expect(p.size).toBeLessThanOrEqual(200)
      expect(presetPrimary(p.spec)).toMatch(/^(#|rgba)/)
    }
  })
  it('parseText geçerli şablonu korur, bilinmeyeni atar', () => {
    const base = { id: 'abcdef12', text: 'Merhaba', startMs: 0, endMs: 2000, style: 'sade', x: 0.5, y: 0.5, size: 90, color: '#FFFFFF' }
    const ok = parseText({ ...base, preset: 'neon-pembe' })
    expect(ok.ok && ok.value.preset).toBe('neon-pembe')
    const bad = parseText({ ...base, preset: 'yok-boyle' })
    expect(bad.ok && 'preset' in bad.value).toBe(false)
    expect(isTextPresetId('3d-mavi')).toBe(true)
    expect(textPreset(null)).toBeNull()
  })
})
