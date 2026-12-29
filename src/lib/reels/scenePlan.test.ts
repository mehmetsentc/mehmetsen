import { describe, expect, it } from 'vitest'
import { mediaOrder, planScenes, sceneSeconds, sceneSentences } from './scenePlan'

describe('altyazılı haber sahne planı', () => {
  it('cümlelere böler, kısa cümleyi birleştirir, en çok 7 sahne', () => {
    const t = 'MİT ile Suriye istihbaratının ortak operasyonuyla örgüt elebaşı yakalandı. Türkiye’ye getirildi. Güvenlik kaynaklarına göre firari, Suriye’den Türkiye’deki ortakları aracılığıyla suç faaliyetlerini sürdürüyordu. Hakkında 13 ayrı suçtan arama kaydı bulunuyordu.'
    const s = sceneSentences(t)
    expect(s.length).toBe(3)
    expect(s[0]).toContain('Türkiye’ye getirildi')
    expect(sceneSentences(Array.from({ length: 12 }, (_, i) => `Bu ${i + 1}. uzun haber cümlesi okunacak kadar uzun yazıldı.`).join(' ')).length).toBe(7)
  })
  it('okuma süresi 3,2–7,5 sn', () => {
    expect(sceneSeconds('Kısa.')).toBe(3.2)
    expect(sceneSeconds('x'.repeat(400))).toBe(7.5)
  })
  it('bütün malzeme kullanılır: video ile açılır, video ve foto dönüşümlü', () => {
    const media = [{ kind: 'image' as const }, { kind: 'video' as const, duration: 30 }, { kind: 'image' as const }, { kind: 'video' as const, duration: 8 }]
    expect(mediaOrder(media)).toEqual([1, 0, 3, 2])
    const plan = planScenes(['a'.repeat(60), 'b'.repeat(60), 'c'.repeat(60), 'd'.repeat(60), 'e'.repeat(60), 'f'.repeat(60)], media)
    expect(new Set(plan.map((p) => p.media))).toEqual(new Set([0, 1, 2, 3]))
    // malzeme bitince en uzun videonun SONRAKİ bölümü (aynı kare tekrar edilmez)
    const extra = plan.slice(4)
    expect(extra[0]!.media).toBe(1)
    expect(extra[0]!.offset).toBeGreaterThan(0)
    expect(plan[1]!.start).toBeCloseTo(plan[0]!.dur, 5)
  })
  it('yalnız fotoğraf varsa döner', () => {
    const plan = planScenes(['a', 'b', 'c'], [{ kind: 'image' }, { kind: 'image' }])
    expect(plan.map((p) => p.media)).toEqual([0, 1, 0])
  })
})

import { chooseVideoStyle } from './reelTemplates'
describe('AI medya editörü — otomatik video tarzı', () => {
  it('videolu haber → Sosyal Haber, yalnız fotoğraf → kategori tasarımı; medyasız / hassas → mevcut kural', () => {
    expect(chooseVideoStyle({ videos: 1, photos: 0 })).toBe('sosyal_haber')
    expect(chooseVideoStyle({ videos: 0, photos: 4 })).toBe('d_gundem')
    expect(chooseVideoStyle({ videos: 0, photos: 0 })).toBeNull()
    expect(chooseVideoStyle({ videos: 2, photos: 5, sensitive: true })).toBeNull()
  })
  it('ÇOKLU VİDEO: video ile başlayan karışık liste verilen sırayla kalır (V I I V I)', () => {
    const media = [{ kind: 'video' as const, duration: 10 }, { kind: 'image' as const }, { kind: 'image' as const }, { kind: 'video' as const, duration: 6 }, { kind: 'image' as const }]
    expect(mediaOrder(media)).toEqual([0, 1, 2, 3, 4])
  })
  it('ÇOKLU VİDEO: cümle sayısı azsa fotoğraflar düşer, bütün videolar görünür', () => {
    const media = [{ kind: 'video' as const, duration: 10 }, { kind: 'image' as const }, { kind: 'video' as const, duration: 6 }, { kind: 'image' as const }, { kind: 'video' as const, duration: 6 }, { kind: 'image' as const }, { kind: 'video' as const, duration: 6 }, { kind: 'image' as const }]
    const plan = planScenes(['a', 'b', 'c', 'd', 'e'], media)
    expect(plan.map((p) => p.media)).toEqual([0, 1, 2, 4, 6])
  })
})
