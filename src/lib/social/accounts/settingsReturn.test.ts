import { beforeEach, describe, expect, it } from 'vitest'
import { rememberSettingsReturn, takeSettingsReturn } from './settingsReturn'

const ID = 'instagram_17841400000000001'
const HOME = `/admin/sosyal/hesap/${ID}/ayarlar`
let data: Record<string, string>
const store = {
  getItem: (k: string) => data[k] ?? null,
  setItem: (k: string, v: string) => void (data[k] = v),
  removeItem: (k: string) => void delete data[k],
}

describe('platform girişinden «Hesap Ayarları» sekmesine dönüş', () => {
  beforeEach(() => {
    data = {}
  })
  it('sekmeden başlatılan giriş, sonucuyla aynı sekmeye döner; kayıt tek kullanımlıktır', () => {
    rememberSettingsReturn(ID, 1000, store)
    expect(takeSettingsReturn(`?social=connected&account=${ID}`, 2000, store)).toBe(`${HOME}?social=connected`)
    expect(takeSettingsReturn(`?social=connected&account=${ID}`, 2000, store)).toBeNull()
  })
  it('hesap kimliği taşımayan hata sonucu da sekmede gösterilir', () => {
    rememberSettingsReturn(ID, 1000, store)
    expect(takeSettingsReturn('?social=permission_declined', 2000, store)).toBe(`${HOME}?social=permission_declined`)
  })
  it('Facebook sayfa seçimi bitmeden dönülmez, seçimden sonra dönülür', () => {
    rememberSettingsReturn(ID, 1000, store)
    expect(takeSettingsReturn('?social=facebook_select&fbSelect=abc', 2000, store)).toBeNull()
    expect(takeSettingsReturn(`?social=connected&account=${ID}`, 3000, store)).toBe(`${HOME}?social=connected`)
  })
  it('başka hesap döndüyse, süre geçtiyse, ekran elle açıldıysa ya da kayıt bozuksa eski ekran işine devam eder', () => {
    rememberSettingsReturn(ID, 1000, store)
    expect(takeSettingsReturn('?social=connected&account=instagram_2', 2000, store)).toBeNull()
    rememberSettingsReturn(ID, 1000, store)
    expect(takeSettingsReturn('?social=connected', 1000 + 31 * 60_000, store)).toBeNull()
    rememberSettingsReturn(ID, 1000, store)
    expect(takeSettingsReturn('', 2000, store)).toBeNull()
    expect(takeSettingsReturn('?social=connected', 2000, store)).toBeNull()
    data['sosyal.ayarDonusu'] = JSON.stringify({ id: '../../kotu', at: 1000 })
    expect(takeSettingsReturn('?social=connected', 2000, store)).toBeNull()
  })
})
