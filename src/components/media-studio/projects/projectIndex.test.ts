import { describe, expect, it } from 'vitest'
import { filterIndex, fromCut, fromList, fromReel, type IndexFilter, type IndexRow } from './projectIndex'

const NOW = new Date(2026, 11, 29, 15).getTime()
const row = (key: string, o: Partial<IndexRow> = {}): IndexRow => ({ key, kind: 'edit', id: key, title: key, cover: null, ms: null, status: 'draft', updatedAt: NOW, href: null, project: null, ...o })
const all: IndexFilter = { q: '', kind: 'all', status: 'all', range: 'all', sort: 'recent' }

describe('tek proje indeksi', () => {
  it('aynı kaydı iki kez listelemez; arama Türkçe büyük harfi ve türü bilir', () => {
    const rows = [row('a', { title: 'IŞIK Festivali' }), row('a'), row('b', { kind: 'kes', title: 'Deniz' })]
    expect(filterIndex(rows, all, NOW)).toHaveLength(2)
    expect(filterIndex(rows, { ...all, q: 'ışık' }, NOW).map((r) => r.key)).toEqual(['a'])
    expect(filterIndex(rows, { ...all, q: 'kes ve' }, NOW).map((r) => r.key)).toEqual(['b'])
  })
  it('tarih, durum ve sıralama', () => {
    const rows = [row('eski', { updatedAt: NOW - 8 * 86_400_000, ms: 9_000 }), row('dun', { updatedAt: NOW - 86_400_000, status: 'ready' }), row('bugun', { ms: 1_000 })]
    expect(filterIndex(rows, { ...all, range: 'today' }, NOW).map((r) => r.key)).toEqual(['bugun'])
    expect(filterIndex(rows, { ...all, range: 'week' }, NOW).map((r) => r.key)).toEqual(['bugun', 'dun'])
    expect(filterIndex(rows, { ...all, status: 'ready' }, NOW).map((r) => r.key)).toEqual(['dun'])
    expect(filterIndex(rows, { ...all, sort: 'length' }, NOW).map((r) => r.key)).toEqual(['eski', 'bugun', 'dun'])
  })
  it('kaynak kayıtlar kendi ekranına bağlanır', () => {
    expect(fromReel({ newsId: 'digest_1', headline: 'Gün & özet', seconds: 30, updatedAt: '2026-12-29T10:00:00Z' } as never)).toMatchObject({ kind: 'bulten', ms: 30_000, project: null, href: expect.stringContaining('ara=G%C3%BCn%20%26') })
    expect(fromList({ id: 'x 1', title: 't', studio: 'etkinlik', updatedAt: 1, render: { status: 'failed' } } as never)).toMatchObject({ kind: 'etkinlik', status: 'error', href: '/admin/etkinlik-studyosu?liste=x%201' })
    expect(fromCut({ id: 'c', title: 't', posterUrl: null, durationMs: 5, updatedAt: 1, clips: [{ status: 'failed' }, { status: 'ready' }] } as never).status).toBe('ready')
  })
})
