import { describe, expect, it } from 'vitest'
import { allowedTemplates, applyDirector, canReuseDecision, RULE_DECISION_TTL_MS, directorPrompt, hardRule, type DirectorInput } from './aiDirectorRules'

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
    expect(hardRule(n({ breaking: true }))).toMatchObject({ template: 'd_son_dakika', source: 'kural' })
    expect(hardRule(n({ categoryId: 'siyaset' }))).toMatchObject({ template: 'd_siyaset', music: 'off' })
    expect(hardRule(n({ categoryId: 'yerel-haber' }))).toBeNull()
    expect(hardRule(n({ photos: 0 }))).toMatchObject({ template: 'kart' })
    expect(hardRule(n())).toBeNull()
  })
})

describe('AI yönetmen — yanıt doğrulama', () => {
  it('geçerli seçim kabul edilir', () => {
    expect(applyDirector(n({ categoryId: 'ekonomi' }), { template: 'd_ekonomi', music: 'on', tone: 'ciddi', reason: 'Rakam ağırlıklı haber' })).toMatchObject({ template: 'd_ekonomi', music: 'on', source: 'ai', tone: 'ciddi', reason: 'Rakam ağırlıklı haber' })
  })
  it('videosuz haberde video isteyen şablon ve uydurma şablon reddedilir', () => {
    expect(allowedTemplates({ videos: 0, photos: 2 })).not.toContain('altyazili_orijinal')
    expect(applyDirector(n(), { template: 'altyazili_orijinal' })).toMatchObject({ source: 'kural', template: 'd_gundem' })
    expect(applyDirector(n(), { template: 'd_son_dakika' }).source).toBe('kural')
    expect(applyDirector(n(), 'bozuk').source).toBe('kural')
    expect(applyDirector(n({ videos: 1 }), { template: 'altyazili_orijinal' }).source).toBe('ai')
  })
  it('hüzünlü tonda müzik kapanır; AI kuralın kapattığı müziği açamaz', () => {
    expect(applyDirector(n(), { template: 'd_kultur', music: 'on', tone: 'huzunlu' }).music).toBe('off')
    expect(applyDirector(n({ categoryId: 'yerel-haber' }), { template: 'd_yerel', music: 'on' }).music).toBe('on')
  })
  it('istem yalnız uygun şablonları listeler', () => {
    const p = directorPrompt(n({ videos: 0 }))
    expect(p.user).not.toContain('- sosyal_haber:')
    expect(directorPrompt(n({ videos: 2 })).user).toContain('- sosyal_haber:')
    expect(p.system).toContain('JSON')
  })
})

describe('VARSAYILAN GÖNDERİM: kategori tasarımları', () => {
  const base = { headline: 'Kartalspor, Demirgücü deplasmanda 3-1 yendi', summary: 'Liderlik yarışında kritik galibiyet.', category: 'Spor', categoryId: 'spor', place: null, videos: 0, photos: 2, breaking: false, sensitive: false }
  it('AI yönetmene kuralın önerisi verilir; son dakika dışındaki tasarımlar seçilebilir', () => {
    const p = directorPrompt(base)
    expect(p.user).toContain('Önerilen (kategori kuralı): d_spor')
    for (const id of ['d_futbol', 'd_ekonomi', 'd_turizm', 'altyazili', 'kart']) expect(allowedTemplates(base)).toContain(id)
    expect(allowedTemplates(base)).not.toContain('d_son_dakika')
  })
  it('AI tasarım seçerse kabul edilir; geçersizse kurala düşer', () => {
    expect(applyDirector(base, { template: 'd_futbol', music: 'on', tone: 'canli', reason: 'x' }).template).toBe('d_futbol')
    expect(applyDirector(base, { template: 'yok_boyle', music: 'on' }).template).toBe('d_spor')
  })
})

describe('AI yönetmen — kayıtlı karar', () => {
  const now = 1_800_000_000_000
  it('AI kararı kalıcı; kural kararı kısa süre korunur, yeniden üretimde AI’a sorulur', () => {
    expect(canReuseDecision({ source: 'ai', key: 'k', at: 1 }, 'k', { now, force: true })).toBe(true)
    expect(canReuseDecision({ source: 'ai', key: 'eski' }, 'k', { now })).toBe(false)
    expect(canReuseDecision({ source: 'kural', key: 'k', at: now - 60_000 }, 'k', { now })).toBe(true)
    expect(canReuseDecision({ source: 'kural', key: 'k', at: now - 60_000 }, 'k', { now, force: true })).toBe(false)
    expect(canReuseDecision({ source: 'kural', key: 'k', at: now - RULE_DECISION_TTL_MS }, 'k', { now })).toBe(false)
    expect(canReuseDecision({ source: 'kural', key: 'k' }, 'k', { now })).toBe(false)
  })
})
