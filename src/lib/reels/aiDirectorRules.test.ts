import { describe, expect, it } from 'vitest'
import { allowedTemplates, applyDirector, directorPrompt, hardRule, type DirectorInput } from './aiDirectorRules'

const n = (p: Partial<DirectorInput> = {}): DirectorInput => ({
  headline: 'Başlık',
  summary: 'Özet',
  category: 'Gündem',
  categoryId: 'gundem',
  place: null,
  videos: 0,
  photos: 3,
  breaking: false,
  sensitive: false,
  ...p,
})

describe('AI yönetmen — sert kurallar AI’a bırakılmaz', () => {
  it('hassas, son dakika, siyaset, yerel, malzemesiz', () => {
    expect(hardRule(n({ sensitive: true }))).toMatchObject({ template: 'kart', music: 'off', source: 'kural' })
    expect(hardRule(n({ breaking: true }))).toMatchObject({ template: 'sondakika', source: 'kural' })
    expect(hardRule(n({ categoryId: 'siyaset' }))).toMatchObject({ template: 'klasik', music: 'off' })
    // 9 Ara 2026: yerel haber sabit Konum (81 İl) değil; AI seçer
    expect(hardRule(n({ categoryId: 'yerel-haber' }))).toBeNull()
    expect(hardRule(n({ photos: 0 }))).toMatchObject({ template: 'kart' })
    expect(hardRule(n())).toBeNull()
  })
})

describe('AI yönetmen — yanıt doğrulama', () => {
  it('geçerli seçim kabul edilir', () => {
    expect(applyDirector(n({ categoryId: 'ekonomi' }), { template: 'analiz', music: 'on', tone: 'ciddi', reason: 'Rakam ağırlıklı haber' })).toMatchObject({ template: 'analiz', music: 'on', source: 'ai', tone: 'ciddi', reason: 'Rakam ağırlıklı haber' })
  })
  it('videosuz haberde video isteyen şablon ve uydurma şablon reddedilir', () => {
    expect(allowedTemplates({ videos: 0, photos: 2 })).not.toContain('altyazili_orijinal')
    expect(applyDirector(n(), { template: 'altyazili_orijinal' })).toMatchObject({ source: 'kural', template: 'standart' })
    expect(applyDirector(n(), { template: 'sondakika' }).source).toBe('kural')
    expect(applyDirector(n(), 'bozuk').source).toBe('kural')
    expect(applyDirector(n({ videos: 1 }), { template: 'altyazili_orijinal' }).source).toBe('ai')
  })
  it('hüzünlü tonda müzik kapanır; AI kuralın kapattığı müziği açamaz', () => {
    expect(applyDirector(n(), { template: 'gazete', music: 'on', tone: 'huzunlu' }).music).toBe('off')
    expect(applyDirector(n({ categoryId: 'yerel-haber' }), { template: 'standart', music: 'on' }).music).toBe('on')
  })
  it('istem yalnız uygun şablonları listeler', () => {
    const p = directorPrompt(n({ videos: 0 }))
    expect(p.user).not.toContain('- spor:')
    expect(directorPrompt(n({ videos: 2 })).user).toContain('- spor:')
    expect(p.system).toContain('JSON')
  })
})

describe('VARSAYILAN GÖNDERİM: global tasarımlar (9 Ara 2026)', () => {
  const base = { headline: 'Kartalspor, Demirgücü deplasmanda 3-1 yendi', summary: 'Liderlik yarışında kritik galibiyet.', category: 'Spor', categoryId: 'spor', place: null, videos: 0, photos: 2, breaking: false, sensitive: false }
  it('AI yönetmene kuralın global önerisi verilir ve global tasarımlar seçilebilir', () => {
    const p = directorPrompt(base)
    expect(p.user).toContain('Önerilen (global haber kanalı tasarımı, kategori kuralı): mac_sonucu')
    for (const id of ['mac_sonucu', 'futbol_analiz', 'kutulu', 'dosya', 'kesif', 'teknoloji']) expect(allowedTemplates(base)).toContain(id)
  })
  it('AI global tasarım seçerse kabul edilir; geçersizse global kurala düşer', () => {
    expect(applyDirector(base, { template: 'futbol_analiz', music: 'on', tone: 'canli', reason: 'x' }).template).toBe('futbol_analiz')
    expect(applyDirector(base, { template: 'yok_boyle', music: 'on' }).template).toBe('mac_sonucu')
  })
})
