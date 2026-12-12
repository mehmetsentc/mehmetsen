import { describe, expect, it } from 'vitest'
import { chunkIndexAt, wordChunks, MONTAJ_WM, SPLIT_Y } from './montageLayouts'
import { REEL_TEMPLATES, isReelTemplateId, reelTemplate } from './reelTemplates'
import { REEL_H, REEL_W } from './timeline'

describe('montaj düzenleri (Aralık 2026)', () => {
  it('cümleyi en fazla 3 kelimelik parçalara böler, sırayı korur', () => {
    expect(wordChunks('bir iki üç dört beş')).toEqual(['bir iki üç', 'dört beş'])
    expect(wordChunks('')).toEqual([''])
  })

  it('yerel ilerlemeye göre parça indeksi sınırda kalır', () => {
    expect(chunkIndexAt(3, 0)).toBe(0)
    expect(chunkIndexAt(3, 0.5)).toBe(1)
    expect(chunkIndexAt(3, 1)).toBe(2)
    expect(chunkIndexAt(1, 0.9)).toBe(0)
  })

  it('bölünmüş ekran sınırı tam ortada, filigran sağ kenarda kalır', () => {
    expect(SPLIT_Y).toBe(REEL_H / 2)
    expect(MONTAJ_WM.x).toBeLessThan(REEL_W)
    expect(MONTAJ_WM.x).toBeGreaterThan(REEL_W - 120)
  })

  it('üç montaj şablonu kayıtlı ve kimlikleri geçerli', () => {
    for (const id of ['montaj_hizli', 'montaj_bolunmus', 'montaj_kaynak'] as const) {
      expect(isReelTemplateId(id)).toBe(true)
      const t = REEL_TEMPLATES.find((x) => x.id === id)
      expect(t?.textStyle).toBe('scenes')
      expect(t?.montaj).toBeTruthy()
      expect(reelTemplate(id).id).toBe(id)
    }
  })
})
