import { describe, expect, it } from 'vitest'
import { suggestDigestTitle } from './digestTitles'

describe('bülten başlığı önerisi', () => {
  it('hepsi futbol → Günün Futbol Özeti', () => expect(suggestDigestTitle(['Futbol', 'Yerel Futbol', 'Süper Lig'])).toBe('Günün Futbol Özeti'))
  it('karışık spor → Spor Bülteni', () => expect(suggestDigestTitle(['Futbol', 'Basketbol'])).toBe('Spor Bülteni'))
  it('spor dışı varsa öneri yok', () => expect(suggestDigestTitle(['Futbol', 'Siyaset'])).toBeNull())
  it('kategorisi bilinmeyen haber varsa öneri yok', () => expect(suggestDigestTitle(['Futbol', ''])).toBeNull())
})
