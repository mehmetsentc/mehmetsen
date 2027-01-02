import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/firebase/auth', () => ({ auth: { currentUser: null } }))

import { rawFilterPatch } from './MobileRawFilter'
import { searchScreens } from './searchScreens'
import { shareSummary } from './shareSummary'

const DIR = __dirname
const src = (f: string) => readFileSync(join(DIR, f), 'utf8')
const EMPTY = { queue: 'active', city: '', category: '', source: '', when: '', hasImage: '', qualityStatus: '' }

describe('ham haber filtresi', () => {
  it('boş filtre bütün parametreleri kaldırır', () => {
    expect(Object.values(rawFilterPatch(EMPTY)).every((v) => v === null)).toBe(true)
  })
  it('zaman seçimi başlangıç tarihine çevrilir', () => {
    const now = new Date('2027-01-01T12:00:00Z')
    expect(rawFilterPatch({ ...EMPTY, when: 'hour' }, now).dateFrom).toBe('2027-01-01T11:00:00.000Z')
    expect(rawFilterPatch({ ...EMPTY, when: 'day' }, now).dateFrom).toBe('2026-12-31T12:00:00.000Z')
    expect(rawFilterPatch({ ...EMPTY, city: 'Çanakkale', queue: 'archived' }, now)).toMatchObject({ city: 'Çanakkale', queue: 'archived', dateFrom: null })
  })
})

describe('paylaşım özeti', () => {
  const e = (format: string) => ({ platform: 'instagram', format, account: 'a', at: 1 })
  it('kayıt yoksa bir şey söylemez, varsa biçim başına sayar', () => {
    expect(shareSummary(undefined)).toBeNull()
    expect(shareSummary({ shared: [], videos: 0 } as never)).toBeNull()
    expect(shareSummary({ shared: [e('reel'), e('reel'), e('post')], videos: 0 } as never)).toMatch(/^Paylaşıldı: \S.* 2, \S.* 1$/)
  })
})

describe('ekran araması', () => {
  const tree = [{ workspace: { label: 'Haber Masası' }, tabs: [{ label: 'İş İlanları', href: '/a' }, { label: 'Arşiv', href: '/b' }] }]
  it('Türkçe büyük/küçük harfle bulur, iki harften kısa sözde susar', () => {
    expect(searchScreens(tree, 'iş i')).toEqual([{ label: 'İş İlanları', href: '/a', area: 'Haber Masası' }])
    expect(searchScreens(tree, 'a')).toEqual([])
    expect(searchScreens(tree, 'yok')).toEqual([])
  })
})

describe('mobil panel sözleşmesi', () => {
  it('telefon paylaşımında son onay atlanamaz', () => {
    expect(src('MobileShareFlow.tsx')).toMatch(/<ReelTemplateGallery[^>]*templateFirst/)
    expect(src('../social/ReelTemplateGallery.tsx')).toMatch(/templateFirst \? \{ requireConfirm: true, previewFirst: true \}/)
    // post ve hikâyede gönderen tek düğme son onay adımındadır
    const still = src('MobileStillShare.tsx')
    expect(still.match(/onClick=\{\(\) => void publish\(\)\}/g)).toHaveLength(1)
    expect(still.indexOf('void publish()')).toBeGreaterThan(still.indexOf("step === 'onay'"))
  })
  it('kullanıcı «masaüstünde aç» çıkmazına gönderilmez', () => {
    for (const f of readdirSync(DIR).filter((n) => n.endsWith('.tsx'))) expect(src(f), f).not.toMatch(/masaüstünde aç|bilgisayardan aç/i)
  })
})
