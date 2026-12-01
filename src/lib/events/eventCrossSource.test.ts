import { describe, expect, it } from 'vitest'
import type { NaEvent } from '@/types/event'
import { collapseDisplayDuplicates, sameEventAcrossSources, titlesLikelySame } from '@/lib/eventDedupe'
import { buildDesk } from './eventDesk'

const NOW = Date.parse('2026-11-24T21:10:00Z')
const ev = (over: Partial<NaEvent>): NaEvent => ({
  id: 'x', title: 'Etkinlik', description: '', category: 'concert', city: 'Antalya', citySlug: 'antalya', venue: 'Açıkhava Tiyatrosu',
  startsAt: '2026-12-11T18:00:00.000Z', createdAt: '', status: 'published', source: 'biletix', provider: 'Biletix', ...over,
})

describe('farklı platformlarda aynı etkinlik', () => {
  it('başlık yazımları: konser eki, büyük harf, alt başlık', () => {
    expect(titlesLikelySame('Sezen Aksu Konseri', 'SEZEN AKSU')).toBe(true)
    expect(titlesLikelySame('Duman - Akustik Turne', 'Duman')).toBe(true)
    expect(titlesLikelySame('Duman', 'Mor ve Ötesi')).toBe(false)
    expect(titlesLikelySame('Hamlet', 'Hamlet Makinesi')).toBe(true)
  })
  it('aynı gün, saat farkı ≤ 90 dk, farklı kaynak → aynı; aynı kaynak → ayrı seans', () => {
    const a = ev({ id: 'a', title: 'Sezen Aksu Konseri' })
    const b = ev({ id: 'b', title: 'SEZEN AKSU', source: 'biletinial', provider: 'Biletinial', startsAt: '2026-12-11T17:00:00.000Z', venue: 'Antalya Açıkhava' })
    expect(sameEventAcrossSources(a, b)).toBe(true)
    expect(sameEventAcrossSources(a, { ...b, source: 'biletix' })).toBe(false)
    expect(sameEventAcrossSources(a, { ...b, startsAt: '2026-12-12T17:00:00.000Z' })).toBe(false)
    expect(sameEventAcrossSources(a, { ...b, citySlug: 'ankara' })).toBe(false)
  })
  it('liste: görselli + güvenilir kaynak yayınlanır, diğerleri bilet seçeneği olur', () => {
    const list = collapseDisplayDuplicates([
      ev({ id: 'io', title: 'Mabel Matiz', source: 'etkinlikio', provider: 'etkinlik.io', ticketUrl: 'https://etkinlik.io/e/1', coverImageUrl: 'https://img/1.jpg' }),
      ev({ id: 'bx', title: 'MABEL MATIZ KONSERİ', source: 'biletix', ticketUrl: 'https://biletix.com/etkinlik/AB1' }),
      ev({ id: 'bn', title: 'Mabel Matiz', source: 'biletinial', provider: 'Biletinial', ticketUrl: 'https://biletinial.com/m/1', coverImageUrl: 'https://img/2.jpg', startsAt: '2026-12-11T17:30:00.000Z' }),
      ev({ id: 'other', title: 'Teoman', ticketUrl: 'https://biletix.com/etkinlik/T1' }),
    ])
    expect(list).toHaveLength(2)
    const m = list.find((x) => x.title.toLowerCase().includes('mabel'))!
    expect(m.id).toBe('bn') // görselli olanlar arasında en güvenilir kaynak
    expect(m.offers!.map((o) => o.source)).toEqual(['biletinial', 'biletix', 'etkinlikio'])
    expect(m.offers![0]!.url).toBe('https://biletinial.com/m/1')
  })
  it('aynı kaynağın aynı günkü iki seansı başka platform üzerinden birleşmez', () => {
    const list = collapseDisplayDuplicates([
      ev({ id: 's1', title: 'Cem Yılmaz', startsAt: '2026-12-11T16:00:00.000Z', ticketUrl: 'https://biletix.com/etkinlik/C1' }),
      ev({ id: 's2', title: 'Cem Yılmaz', startsAt: '2026-12-11T19:00:00.000Z', ticketUrl: 'https://biletix.com/etkinlik/C2' }),
      ev({ id: 'p1', title: 'Cem Yılmaz', source: 'biletinial', startsAt: '2026-12-11T17:00:00.000Z', ticketUrl: 'https://biletinial.com/c' }),
    ])
    expect(list.filter((x) => x.title === 'Cem Yılmaz')).toHaveLength(2)
  })
  it('Etkinlik Masası: tek kayıt, kaynaklar ve bilet seçenekleri birleşik', () => {
    const { items } = buildDesk([
      ev({ id: 'io', title: 'Mabel Matiz', source: 'etkinlikio', provider: 'etkinlik.io', ticketUrl: 'https://etkinlik.io/e/1' }),
      ev({ id: 'bx', title: 'MABEL MATIZ KONSERİ', source: 'biletix', ticketUrl: 'https://biletix.com/etkinlik/AB1', coverImageUrl: 'https://img/x.jpg', venue: 'Antalya Açıkhava Tiyatrosu' }),
    ], new Map(), NOW)
    expect(items).toHaveLength(1)
    expect(items[0]!.id).toBe('bx')
    expect(items[0]!.ids.sort()).toEqual(['bx', 'io'])
    expect(items[0]!.offers.map((o) => o.source)).toEqual(['biletix', 'etkinlikio'])
    expect(items[0]!.sources).toEqual(expect.arrayContaining(['Biletix', 'etkinlik.io']))
  })
})
