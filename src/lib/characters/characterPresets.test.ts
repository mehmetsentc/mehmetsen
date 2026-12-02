import { describe, expect, it } from 'vitest'
import { CHARACTER_PRESETS, PRESET_GROUPS } from './characterPresets'
import { parseCharacterPatch } from './characterModel'

describe('HAZIR KARAKTERLER', () => {
  it('her grup dolu, kimlikler tekil, hepsi forma geçerli', () => {
    for (const g of PRESET_GROUPS) expect(CHARACTER_PRESETS.filter((p) => p.group === g).length, g).toBeGreaterThan(0)
    expect(new Set(CHARACTER_PRESETS.map((p) => p.id)).size).toBe(CHARACTER_PRESETS.length)
    for (const p of CHARACTER_PRESETS) expect(parseCharacterPatch({ name: p.name, description: p.description, personality: p.personality, style: p.style, role: p.role }).ok, p.id).toBe(true)
  })
  it('süper kahramanlar özgün tarifli', () => {
    for (const p of CHARACTER_PRESETS.filter((x) => x.group === 'Süper kahraman')) expect(p.description).toMatch(/özgün tasarım/)
    expect(CHARACTER_PRESETS.filter((p) => p.group === 'Hayvanlar').length).toBeGreaterThanOrEqual(10)
  })
})
