import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ call: vi.fn() }))
vi.mock('./reelsApi', () => ({ reelsCall: h.call }))
import { gateBlock, loadNewsSource, resetNewsSources, sourceGate, withNotes } from './voiceSource'

const source = { title: 'Yangın', summary: '40 kişi tahliye edildi.', body: '' }

describe('elle yazılan metnin haber kaynağı', () => {
  beforeEach(() => {
    h.call.mockReset()
    resetNewsSources()
  })
  it('aynı haber bir kez istenir', async () => {
    h.call.mockResolvedValue({ ok: true, data: { source } })
    expect(await Promise.all([loadNewsSource('n1'), loadNewsSource('n1')])).toEqual([source, source])
    await loadNewsSource('n1')
    expect(h.call).toHaveBeenCalledTimes(1)
  })
  it('hata saklanmaz, sonraki denemede yeniden istenir', async () => {
    h.call.mockResolvedValueOnce({ ok: false, error: 'x' }).mockResolvedValue({ ok: true, data: { source } })
    expect(await loadNewsSource('n1')).toBeNull()
    expect(await loadNewsSource('n1')).toEqual(source)
  })
  it('kaynak gelmeden üretim beklenir; alınamazsa iş durmaz', () => {
    expect(sourceGate('loading')).toMatch(/denetleniyor/)
    expect(sourceGate('failed')).toBeNull()
    expect(sourceGate('ready')).toBeNull()
  })
  it('denetim sonucu ekrandaki metne ve kaynağa ait değilse metin kullanılamaz', () => {
    const done = { text: 'a', source, problem: null }
    expect(gateBlock(done, 'a', source, null)).toBeNull()
    expect(gateBlock(done, 'a b', source, null)).toMatch(/denetleniyor/)
    expect(gateBlock({ ...done, source: null }, 'a', source, null)).toMatch(/denetleniyor/)
    expect(gateBlock(done, 'a b', null, null)).toBeNull()
    expect(gateBlock({ ...done, problem: 'Haber yazmıyor.' }, 'a', source, null)).toMatch(/^Haber yazmıyor\. Metni düzeltin/)
    expect(gateBlock({ ...done, problem: 'Haber yazmıyor.' }, 'a', source, 'Haber yazmıyor.')).toBeNull()
  })
  it('editörün ek bilgisi haberde var sayılır', () => {
    expect(withNotes(source, 'Can kaybı yok.')?.facts).toContain('Can kaybı yok.')
    expect(withNotes(source, ' ')).toBe(source)
    expect(withNotes(null, 'x')).toBeNull()
  })
})
