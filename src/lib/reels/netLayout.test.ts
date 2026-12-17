import { describe, expect, it } from 'vitest'
import { kalipById, kalipsForNews } from './kalipCatalog'
import { kalipFacts } from './kalipFacts'
import { listedItems, netItems } from './netLayout'
import { kalipArea, kalipResolve } from './newsStyles9'

describe('Net Bakış (sağlık şablonu)', () => {
  it('sağlık kategorisinde; tedavi haberinde önerilir, bilgi eksikse de kendi düzeninde kalır', () => {
    const d = kalipById('k_saglik_13')!
    expect(d).toMatchObject({ cat: 'saglik', layout: 'net', name: 'Net Bakış' })
    const n = kalipsForNews({ categoryId: 'saglik', headline: 'Yeni tedavi yöntemi hastalara umut oldu' })
    expect(n[0]).toMatchObject({ subMatch: true, def: { id: 'k_saglik_13' } })
    expect(kalipResolve(d, kalipFacts({ headline: 'Kısa', body: '' }), 0)).toBe('net')
    expect(kalipArea('bant')!.h).toBeGreaterThan(kalipArea('net')!.h)
  })
  it('maddeler metindeki sıralamadan gelir', () => {
    expect(listedItems('En sık görülen sorunlar arasında miyop, astigmat, göz kuruluğu ve katarakt bulunuyor.')).toEqual(['Miyop', 'Astigmat', 'Göz kuruluğu'])
    expect(listedItems('Belirtiler: ateş, öksürük ve halsizlik gibi şikâyetler.')).toEqual(['Ateş', 'Öksürük', 'Halsizlik'])
  })
  it('sıralama ya da temiz rakam yoksa madde uydurulmaz', () => {
    expect(listedItems('Bakan, hastaneyi gezdi.')).toEqual([])
    expect(listedItems('Erken tanı, tedaviyi kolaylaştırıyor.')).toEqual([])
    expect(listedItems('Hastaneye gelen bakan, yeni açılan servisi hastalarla birlikte gezdi, ardından açıklama yaptı.')).toEqual([])
    expect(netItems(kalipFacts({ headline: 'Yeni poliklinik açıldı', body: 'Poliklinik hizmete başladı.' }))).toEqual([])
  })
})
