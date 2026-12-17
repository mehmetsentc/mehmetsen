import { describe, expect, it } from 'vitest'
import { BUILTIN_PRESETS, fillFromPreset, isPresetId, mergePresets, presetsForCategory, sanitizePreset, templateDefaultId } from './templatePresets'
import { defaultTemplateFor, REEL_TEMPLATES } from './reelTemplates'
import { lookIdFor } from './categoryLook'
import { EXTRA_STYLES, extraChunking } from './newsStyles2'

describe('ŞABLON AYARLARI', () => {
  it('hazır tasarımlar geçerli şablona kurulu, yalnız Standard / WaveNet ses kullanır', () => {
    for (const p of BUILTIN_PRESETS) {
      expect(REEL_TEMPLATES.some((t) => t.id === p.base)).toBe(true)
      expect(isPresetId(p.id)).toBe(true)
      expect(p.voice).toMatch(/^tr-TR-(Standard|Wavenet)-[A-E]$/)
    }
  })
  it('her hazır tasarım ayrı bir görünüm; kategorisine önerilir', () => {
    expect(new Set(BUILTIN_PRESETS.map((p) => p.base)).size).toBe(BUILTIN_PRESETS.length)
    expect(presetsForCategory(BUILTIN_PRESETS, 'yerel-turizm').map((p) => p.base)).toEqual(['d_turizm'])
    expect(presetsForCategory(BUILTIN_PRESETS, 'yerel-asayis').map((p) => p.id)).toEqual(['asayis-dosya'])
    expect(presetsForCategory(BUILTIN_PRESETS, 'spor').map((p) => p.base)).toEqual(['d_futbol', 'd_spor'])
    expect(presetsForCategory(BUILTIN_PRESETS, 'ekonomi')).toEqual([])
  })
  it('kaydedilen hazır tasarım onun yerine geçer; şablon ayarı kategori listesinde çıkmaz', () => {
    const edited = sanitizePreset({ id: 'turizm-kesif', base: 'kesif', voice: 'tr-TR-Standard-A', rate: 1.1, music: 'sakin' })!
    const tplDefault = sanitizePreset({ id: 'tpl_skor', base: 'skor', voice: 'tr-TR-Wavenet-B', looks: ['spor'] })!
    // eski kayıt yeni şablona taşınarak okunur (veritabanı değişmez)
    expect(edited.base).toBe('d_turizm')
    expect(tplDefault).toMatchObject({ id: templateDefaultId('d_spor'), base: 'd_spor', looks: [] })
    const all = mergePresets([edited, tplDefault])
    expect(all.find((p) => p.id === 'turizm-kesif')?.voice).toBe('tr-TR-Standard-A')
    expect(all.length).toBe(BUILTIN_PRESETS.length + 1)
    expect(presetsForCategory(all, 'spor').map((p) => p.id)).toEqual(['spor-macsonucu', 'spor-flas'])
  })
  it('aynı şablona yönlenen iki eski ayardan en son kaydedilen kalır', () => {
    const a = sanitizePreset({ id: 'tpl_kesif', base: 'kesif', voice: 'tr-TR-Standard-A', updatedAt: 5 })!
    const b = sanitizePreset({ id: 'tpl_rota', base: 'rota', voice: 'tr-TR-Standard-B', updatedAt: 9 })!
    for (const list of [[a, b], [b, a]]) expect(mergePresets(list).filter((p) => p.id === 'tpl_d_turizm').map((p) => p.voice)).toEqual(['tr-TR-Standard-B'])
  })
  it('geçersiz veri reddedilir / temizlenir', () => {
    expect(sanitizePreset({ id: 'x', base: 'kesif' })).toBeNull()
    expect(sanitizePreset({ id: 'p_abcdef12', base: 'yok' })).toBeNull()
    expect(sanitizePreset({ id: templateDefaultId('d_spor'), base: 'rota' })).toBeNull()
    const p = sanitizePreset({ id: 'p_abcdef12', base: 'kesif', voice: 'kötü', rate: 9, music: 'xx', looks: ['turizm', 'yok'] })!
    expect(p.voice).toBeNull()
    expect(p.music).toBeNull()
    expect(p.rate).toBeLessThanOrEqual(2)
    expect(p.looks).toEqual(['turizm'])
  })
  it('ön ayar yalnız boş alanları doldurur (elle seçilen önce gelir)', () => {
    const p = BUILTIN_PRESETS.find((x) => x.id === 'asayis-dosya')!
    expect(fillFromPreset({ voice: null, music: 'auto' }, p)).toMatchObject({ voice: 'tr-TR-Wavenet-E', music: 'sakin', rate: 0.95, intro: 'minimal' })
    expect(fillFromPreset({ voice: 'tr-TR-Standard-A', music: 'none' }, p)).toMatchObject({ voice: 'tr-TR-Standard-A', music: 'none' })
  })
})

describe('KATEGORİ TASARIMLARI', () => {
  it('turizm ve asayiş kendi tasarımıyla; videolu Sosyal Haber; hassas asayiş kart kalır', () => {
    expect(lookIdFor('turizm')).toBe('turizm')
    expect(lookIdFor('Yerel Turizm')).toBe('turizm')
    expect(defaultTemplateFor({ videos: 0, photos: 2, categoryId: 'turizm' }).template).toBe('d_turizm_sektor')
    expect(defaultTemplateFor({ videos: 1, photos: 2, categoryId: 'yerel-turizm' }).template).toBe('sosyal_haber')
    expect(defaultTemplateFor({ videos: 0, photos: 1, categoryId: 'asayis' }).template).toBe('d_asayis')
    expect(defaultTemplateFor({ videos: 0, photos: 1, categoryId: 'yerel-asayis' }).template).toBe('d_asayis')
    expect(defaultTemplateFor({ videos: 1, photos: 1, sensitive: true, categoryId: 'asayis' }).template).toBe('kart')
  })
  it('yeni tarzlar çizim listesinde ve alt yazı bölme kuralı var', () => {
    for (const s of ['kesif', 'kartpostal', 'rota', 'dosya'] as const) {
      expect(EXTRA_STYLES).toContain(s)
      expect(extraChunking(s)[0]).toBeGreaterThan(0)
    }
  })
})
