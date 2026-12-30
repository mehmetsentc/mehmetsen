import { expect, it } from 'vitest'
import { withCredits } from './credits'

const photo = (id: string, attribution: string) => ({ id, url: '', name: '', credit: { kind: 'arsiv' as const, source: 'Wikimedia Commons https://x', attribution } })
it('kullanılan fotoğrafların adları açıklamaya bir kez yazılır', () => {
  const assets = [photo('a', 'Ali: X, CC BY 4.0, Wikimedia Commons • Veli: Y, CC0, Wikimedia Commons'), photo('b', 'Can: Z, CC0, Wikimedia Commons'), { id: 'c', url: '', name: '' }, { id: 's', url: 'https://x/sahne-0123456789abcdef.png', name: 'Temsilî: sahne' }]
  const once = withCredits('Açıklamam', [{ assetId: 'a' }, { assetId: 'c' }], assets)
  expect(once).toBe('Açıklamam\n\nFotoğraflar (Wikimedia Commons): Ali: X, CC BY 4.0; Veli: Y, CC0')
  expect(withCredits(once, [{ assetId: 'a' }], assets)).toBe(once)
  expect(withCredits(once, [{ assetId: 'c' }], assets)).toBe('Açıklamam')
  expect(withCredits('', [{ assetId: 's' }], assets)).toBe('Bazı görseller temsilîdir.')
})
