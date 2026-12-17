import { describe, expect, it } from 'vitest'
import { chunkIndexAt, isFullFrame, letterErased, wordChunks, MONTAJ_WM, SPLIT_Y } from './montageLayouts'
import { REEL_TEMPLATES, fallbackTemplate, isReelTemplateId, reelTemplate, templateHasVoice } from './reelTemplates'
import { extrasKey, parseExtras, ringView } from './montageExtras'
import { planScenes } from './scenePlan'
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

  it('17 Ara şablonları kayıtlı; konuşan kişi seslendirmesizdir ve sesli video yoksa altyazılı habere düşer', () => {
    for (const id of ['montaj_cizgili', 'montaj_konusan', 'montaj_halka', 'montaj_gonderi'] as const) {
      expect(isReelTemplateId(id)).toBe(true)
      expect(reelTemplate(id).textStyle).toBe('scenes')
      expect(isFullFrame(reelTemplate(id).montaj)).toBe(true)
      expect(templateHasVoice(reelTemplate(id))).toBe(id !== 'montaj_konusan')
    }
    expect(fallbackTemplate('montaj_konusan')).toBe('altyazili')
  })

  it('başlık harfleri dağınık silinir; silinen harf geri gelmez', () => {
    const gone = (g: number) => Array.from({ length: 40 }, (_, i) => letterErased(i, g))
    expect(gone(0).some(Boolean)).toBe(false)
    expect(gone(1).every(Boolean)).toBe(true)
    const half = gone(0.5)
    expect(half.filter(Boolean).length).toBeGreaterThan(15)
    expect(half.join()).not.toMatch(/(true,){4}/)
    gone(0.8).forEach((x, i) => half[i] && expect(x).toBe(true))
  })
})

describe('şablon bilgileri', () => {
  it('yalnız seçili şablonun alanı geçer; eksik bilgi uydurulmaz', () => {
    const raw = { ring: { x: 0.3, y: 2, r: 9 }, person: { name: ' Ali  Veli ', title: '' }, post: { text: '', author: 'Belediye' } }
    expect(parseExtras(raw, 'montaj_halka')).toEqual({ ring: { x: 0.3, y: 1, r: 0.42 } })
    expect(parseExtras(raw, 'montaj_konusan')).toEqual({ person: { name: 'Ali Veli', title: '' } })
    expect(parseExtras(raw, 'montaj_gonderi')).toBeNull()
    expect(parseExtras(raw, 'akis')).toBeNull()
    for (const bad of [null, 'x', [], { ring: 'a' }, { ring: { x: NaN, y: 0 } }]) expect(parseExtras(bad, 'montaj_halka')).toBeNull()
  })

  it('bilgi değişince önbellek anahtarı değişir, yoksa boştur', () => {
    expect(extrasKey(null)).toBe('')
    expect(extrasKey({ ring: { x: 0.3, y: 0.5, r: 0.2 } })).not.toBe(extrasKey({ ring: { x: 0.31, y: 0.5, r: 0.2 } }))
  })

  it('halka kadrajı fotoğrafın dışına taşmaz ve işaretlenen nokta ekranda kalır', () => {
    for (const [w, h] of [[1600, 900], [900, 1600], [1000, 1000]] as const)
      for (const x of [0, 0.5, 1]) for (const y of [0, 0.5, 1]) {
        const v = ringView(w, h, { x, y, r: 0.2 }, 1, REEL_W, REEL_H)
        expect(v.sx).toBeGreaterThanOrEqual(0)
        expect(v.sy).toBeGreaterThanOrEqual(0)
        expect(v.sx + v.sw).toBeLessThanOrEqual(w + 0.01)
        expect(v.sy + v.sh).toBeLessThanOrEqual(h + 0.01)
        expect(v.x).toBeGreaterThanOrEqual(-0.01)
        expect(v.x).toBeLessThanOrEqual(REEL_W + 0.01)
        expect(v.y).toBeGreaterThanOrEqual(-0.01)
        expect(v.y).toBeLessThanOrEqual(REEL_H + 0.01)
      }
  })

  it('halkalı haber fotoğrafla açılır', () => {
    const media = [{ kind: 'video' as const, duration: 20 }, { kind: 'image' as const }]
    expect(planScenes(['Bir.', 'İki.'], media, undefined, true).map((s) => s.media)).toEqual([1, 0])
    expect(planScenes(['Bir.', 'İki.'], media).map((s) => s.media)).toEqual([0, 1])
  })
})

describe('kayıtlar', () => {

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
