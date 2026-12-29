import { describe, expect, it } from 'vitest'
import { parseDraft } from './planDraft'

describe('AI plan taslağı', () => {
  it('bozuk ya da eksik kayıt yok sayılır', () => {
    for (const raw of [null, '{', '[]', '{"text":1,"at":2}', '{"text":"a"}']) expect(parseDraft(raw)).toBeNull()
  })
  it('yanlış türdeki alanlar boşa döner, doğrular korunur', () => {
    expect(parseDraft(JSON.stringify({ text: 'plan', at: 5, scenes: 'x', longPlan: { chapters: 3 }, character: 1 }))).toEqual({ text: 'plan', at: 5, scenes: null, longPlan: null, character: '', lyrics: '' })
    expect(parseDraft(JSON.stringify({ text: 'plan', at: 5, scenes: [], longPlan: { chapters: [] } }))).toMatchObject({ scenes: [], longPlan: { chapters: [] } })
  })
})
