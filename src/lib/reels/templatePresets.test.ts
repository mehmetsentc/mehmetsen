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
  it('turizm ve asayiş haberine birden çok tasarım önerilir', () => {
    expect(presetsForCategory(BUILTIN_PRESETS, 'turizm').map((p) => p.base)).toEqual(['kesif', 'kartpostal', 'rota', 'sektor_panosu', 'doluluk', 'yatirim', 'kalkis_panosu', 'binis_karti', 'turistik_tabela', 'polaroid', 'gezi_rehberi', 'retro_afis'])
    expect(presetsForCategory(BUILTIN_PRESETS, 'yerel-turizm').length).toBe(12)
    // turizmin her alt türünde (iş / güncel / gezi) üç farklı ses
    const tv = presetsForCategory(BUILTIN_PRESETS, 'turizm').map((p) => p.voice)
    for (const k of [3, 6, 9]) expect(new Set(tv.slice(k, k + 3)).size).toBe(3)
    expect(presetsForCategory(BUILTIN_PRESETS, 'yerel-asayis').map((p) => p.id)).toEqual(['asayis-dosya', 'asayis-ajans', 'asayis-saha', 'asayis-ozet', 'asayis-olayyeri', 'asayis-akis', 'asayis-harita', 'asayis-operasyon', 'asayis-mahkeme', 'asayis-uyari'])
    expect(new Set(presetsForCategory(BUILTIN_PRESETS, 'asayis').map((p) => p.voice)).size).toBe(6)
    expect(presetsForCategory(BUILTIN_PRESETS, 'spor').map((p) => p.base)).toEqual(['mac_sonucu', 'futbol_analiz', 'spor_flas'])
    expect(presetsForCategory(BUILTIN_PRESETS, 'ekonomi')).toEqual([])
    expect(presetsForCategory(BUILTIN_PRESETS, 'dunya').map((p) => p.base)).toEqual(['kure', 'canli_baglanti', 'zirve', 'neler_biliyoruz', 'turkiye_etkisi', 'kriz_masasi'])
    expect(new Set(presetsForCategory(BUILTIN_PRESETS, 'dunya').map((p) => p.voice)).size).toBe(6)
  })
  it('kaydedilen hazır tasarım onun yerine geçer; şablon ayarı kategori listesinde çıkmaz', () => {
    const edited = sanitizePreset({ id: 'turizm-rota', base: 'rota', voice: 'tr-TR-Standard-A', rate: 1.1, music: 'sakin' })!
    const tplDefault = sanitizePreset({ id: templateDefaultId('skor'), base: 'skor', voice: 'tr-TR-Wavenet-B', looks: ['spor'] })!
    expect(edited.edited).toBe(true)
    expect(tplDefault.looks).toEqual([])
    const all = mergePresets([edited, tplDefault])
    expect(all.find((p) => p.id === 'turizm-rota')?.voice).toBe('tr-TR-Standard-A')
    expect(all.length).toBe(BUILTIN_PRESETS.length + 1)
    expect(presetsForCategory(all, 'spor').map((p) => p.id)).toEqual(['spor-macsonucu', 'spor-analiz', 'spor-flas'])
  })
  it('geçersiz veri reddedilir / temizlenir', () => {
    expect(sanitizePreset({ id: 'x', base: 'kesif' })).toBeNull()
    expect(sanitizePreset({ id: 'p_abcdef12', base: 'yok' })).toBeNull()
    expect(sanitizePreset({ id: templateDefaultId('kesif'), base: 'rota' })).toBeNull()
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
  it('turizm → Keşif, asayiş → Dosya; hassas asayiş kart kalır', () => {
    expect(lookIdFor('turizm')).toBe('turizm')
    expect(lookIdFor('Yerel Turizm')).toBe('turizm')
    expect(defaultTemplateFor({ videos: 0, photos: 2, categoryId: 'turizm' }).template).toBe('kesif')
    expect(defaultTemplateFor({ videos: 1, photos: 2, categoryId: 'yerel-turizm' }).template).toBe('kesif')
    expect(defaultTemplateFor({ videos: 0, photos: 1, categoryId: 'asayis' }).template).toBe('dosya')
    expect(defaultTemplateFor({ videos: 0, photos: 1, categoryId: 'yerel-asayis' }).template).toBe('dosya')
    expect(defaultTemplateFor({ videos: 1, photos: 1, sensitive: true, categoryId: 'asayis' }).template).toBe('kart')
  })
  it('yeni tarzlar çizim listesinde ve alt yazı bölme kuralı var', () => {
    for (const s of ['kesif', 'kartpostal', 'rota', 'dosya'] as const) {
      expect(EXTRA_STYLES).toContain(s)
      expect(extraChunking(s)[0]).toBeGreaterThan(0)
    }
  })
})
