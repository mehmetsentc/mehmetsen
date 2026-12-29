import { describe, expect, it } from 'vitest'
import { EMPTY_DRAFT, parseNewFileDraft } from './newFileDraft'

describe('yeni araştırma taslağı', () => {
  it('bozuk kayıt yok sayılır', () => {
    for (const raw of [null, '{', '"a"', '3']) expect(parseNewFileDraft(raw)).toBeNull()
  })
  it('yanlış türdeki alan varsayılana döner, fazlası taşınmaz', () => {
    expect(parseNewFileDraft(JSON.stringify({ title: 'Köprü', web: 'evet', own: false, fazla: 1 }))).toEqual({ ...EMPTY_DRAFT, title: 'Köprü', own: false })
  })
})
