import { describe, expect, it, vi } from 'vitest'

vi.mock('./aiEditorService', () => ({ getActivePrompt: vi.fn(async () => null) }))
vi.mock('./editorPastNews', () => ({ fetchEditorPastNews: vi.fn(async () => []), formatPastNewsForPrompt: () => '' }))

import { DEFAULT_CATEGORIES } from '@/constants/config'
import { TURKISH_PROVINCES } from '@/constants/cities'
import { MIN_NEWS_BODY_WORDS, newsBodyFloor } from '@/lib/contentQuality'
import { buildEditorPrompt } from './promptBuilder'
import { CATEGORY_RULES, categoryRuleBlock, categoryRuleFor, TOPIC_GUIDE } from './categoryRules'
import { deskKind, signatureFor } from './editorCharacter'
import { locationRuleBlock, METROPOLITAN_PROVINCES, PROVINCE_WATCH } from './locationRules'
import { withoutOldLensLine } from './newsPresentation'
import { SEED_AI_EDITORS } from './seedEditors'
import { SEED_CITY_AI_EDITORS } from './seedCityEditors'
import { allWave3CountrySpecs } from './seedCountryEditors'

const ed = (s: object) => ({ id: 'x', version: 1, ...s }) as never
const words = (n: number) => Array.from({ length: n }, (_, i) => `kelime${i}`).join(' ')

describe('her kategorinin kendi talimatı var', () => {
  it('sitedeki bütün kategoriler (yerel ve Kıbrıs dalları dahil)', () => {
    const missing = DEFAULT_CATEGORIES.map((c) => c.id).filter((id) => !categoryRuleFor(id))
    expect(missing).toEqual([])
  })
  it('talimatlar birbirinin kopyası değil', () => {
    const all = Object.values(CATEGORY_RULES)
    expect(new Set(all.map((r) => r.once)).size).toBe(all.length)
    expect(new Set(all.map((r) => r.yapma)).size).toBe(all.length)
  })
  it('yerel dal ulusal konunun talimatını alır; genel ve boş kategoride konu rehberi gelir', () => {
    expect(categoryRuleFor('yerel-karate')).toBe(CATEGORY_RULES.karate)
    expect(categoryRuleFor('kibris-emlak')).toBe(CATEGORY_RULES['emlak-konut'])
    expect(categoryRuleBlock('saglik')).not.toContain(TOPIC_GUIDE)
    for (const id of ['gundem', 'yerel-haber', 'yerel-gundem', undefined]) expect(categoryRuleBlock(id)).toContain(TOPIC_GUIDE)
  })
})

describe('her konumun kendi talimatı var', () => {
  it('81 ilin hepsi ve yalnız onlar; metinler farklı', () => {
    expect(Object.keys(PROVINCE_WATCH).sort()).toEqual(TURKISH_PROVINCES.map((p) => p.slug).sort())
    expect(new Set(Object.values(PROVINCE_WATCH)).size).toBe(81)
    expect(METROPOLITAN_PROVINCES.size).toBe(30)
    for (const m of METROPOLITAN_PROVINCES) expect(PROVINCE_WATCH[m], m).toBeTruthy()
  })
  it('ilçe adı slug gelse de düzgün yazılır; başka ilin ilçesi yazılmaz', () => {
    expect(locationRuleBlock({ citySlug: 'antalya', district: 'muratpasa' })).toContain('Haber Muratpaşa ilçesinindir')
    expect(locationRuleBlock({ citySlug: 'antalya', district: 'biga' })).not.toContain('ilçesinindir')
  })
  it('Kıbrıs ve ülke masaları', () => {
    expect(locationRuleBlock({ categoryId: 'kibris-spor' })).toContain('Lefkoşa')
    for (const s of allWave3CountrySpecs()) {
      const b = locationRuleBlock({ countrySlug: s.countrySlug })
      expect(b, s.slug).toContain('ÜLKE MASASI')
      expect(b.split('\n').length, s.slug).toBe(5)
    }
  })
})

describe('iskelet haberin kategorisine göre', () => {
  it('81 il editörü asayişi asayiş, sporu spor iskeletiyle yazar', () => {
    for (const e of SEED_CITY_AI_EDITORS) {
      expect(deskKind(e as never, 'yerel-asayis'), e.slug).toBe('asayis')
      expect(deskKind(e as never, 'yerel-futbol'), e.slug).toBe('spor')
      expect(deskKind(e as never, 'yerel-haber'), e.slug).toBe('yerel')
      expect(deskKind(e as never), e.slug).toBe('yerel')
    }
  })
  it('ülke editörleri yerel iskelet ve mahalle karakteri almaz', () => {
    for (const s of allWave3CountrySpecs()) {
      expect(deskKind(s as never, s.categoryIds[0]), s.slug).not.toBe('yerel')
      expect(signatureFor(s as never), s.slug).not.toMatch(/köy|mahalle|esnaf/)
    }
  })
  it('spor masası dışında hiçbir masa kendiliğinden spor iskeleti almaz', () => {
    const sporcu = SEED_AI_EDITORS.filter((e) => deskKind(e as never) === 'spor').map((e) => e.slug)
    expect(sporcu).toContain('deniz-erdem')
    expect(sporcu).not.toContain('can-tunc')
    expect(sporcu).not.toContain('burak-celik')
  })
})

describe('tam prompt', () => {
  const can = SEED_CITY_AI_EDITORS.find((e) => e.citySlug === 'canakkale')!
  it('il editörü kategori + konum + haber türü talimatını birlikte alır', async () => {
    const p = await buildEditorPrompt({ editor: ed(can), task: 'news', sourceTitle: 'Kaza', sourceBody: words(60), categoryId: 'yerel-asayis', district: 'Biga' })
    for (const t of ['KATEGORİ TALİMATI — ASAYİŞ', 'KONUM TALİMATI — ÇANAKKALE / BİGA', 'HABERİN TÜRÜ', 'İSKELET (asayiş)']) expect(p.system).toContain(t)
    expect(p.system).not.toContain('İSKELET (spor)')
    expect(p.system).not.toContain('TARAFTAR KALEM')
    const s = await buildEditorPrompt({ editor: ed(can), task: 'news', sourceTitle: 'Maç', sourceBody: words(60), categoryId: 'yerel-futbol' })
    expect(s.system).toContain('TARAFTAR KALEM')
  })
  it('köşe ve analizde açık eleştiri serbest, haberde değil', async () => {
    for (const task of ['column', 'analysis'] as const) {
      const p = await buildEditorPrompt({ editor: ed(can), task, sourceTitle: 'x', sourceBody: words(60) })
      expect(p.system).toContain('ELEŞTİRİ AÇIK OLABİLİR')
    }
    const n = await buildEditorPrompt({ editor: ed(can), task: 'news', sourceTitle: 'x', sourceBody: words(60) })
    expect(n.system).not.toContain('ELEŞTİRİ AÇIK OLABİLİR')
    expect(n.system).toContain('HESAP SORAN HABER')
  })
})

describe('uzunluk', () => {
  it('yayın tabanı kaynağa göre; kaynak bilinmiyorsa eskisi gibi 220', () => {
    expect([newsBodyFloor(''), newsBodyFloor(words(60)), newsBodyFloor(words(250)), newsBodyFloor(words(400))]).toEqual([MIN_NEWS_BODY_WORDS, 90, 150, 220])
  })
  it('panelde kayıtlı eski uzunluk satırları habere gitmez', () => {
    const out = withoutOldLensLine('A\n- 450-650 kelime gövde hedefi, en az 400\n- Gövdede EN AZ 2 alt başlık\nB')
    expect(out).toBe('A\nB')
  })
})
