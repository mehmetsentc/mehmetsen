import { describe, expect, it } from 'vitest'
import { claimCode, contradictionBody, evidenceOf, independentCount, openChecks, paragraphDiff, rootsOf, sourceCode, staleSince, tierOf } from './evidence'
import { applySections, keepEditorFields, shotsOf, type Scene } from './shots'

const src = (id: string, url: string | null, o = {}) => ({ id, kind: 'NEWS', name: id, url, ...o })
const claim = (o = {}) => ({ id: 'c1', text: 'Köprü tamamlandı.', kind: 'FACT', main: true, status: 'UNVERIFIED', source_ids: [] as string[], ...o })
const note = (o = {}) => ({ id: 'n1', kind: 'CONTRADICTION', body: 'x', source_ids: [] as string[], resolved: false, ...o })

describe('kanıt okuması', () => {
  it('kodlar listedeki sıradan gelir', () => {
    expect(sourceCode([{ id: 'a' }, { id: 'b' }], 'b')).toBe('K2')
    expect(claimCode([{ id: 'a' }], 'a')).toBe('C-01')
    expect(sourceCode([], 'yok')).toBe('K?')
    expect([tierOf('OFFICIAL'), tierOf('NEWS'), tierOf('OTHER')]).toEqual(['Birincil', 'İkincil', 'Türü belirsiz'])
  })
  it('aynı site ve birebir aynı alıntı tek köktür; belge kendi köküdür', () => {
    const quote = 'Belediye, köprünün mart ayında açılacağını yazılı olarak duyurdu.'
    const list = [src('a', 'https://www.a.com.tr/1'), src('b', 'https://a.com.tr/2'), src('c', 'https://c.com/1', { quote }), src('d', 'https://d.com/1', { quote }), src('e', null, { documentId: 'x' })]
    const r = rootsOf(list)
    expect([...r.values()]).toEqual(['a', 'a', 'c', 'c', 'e'])
    expect(independentCount(['a', 'b', 'c', 'd', 'e'], r)).toBe(3)
  })
  it('çelişki, iddianın kendi cümlesiyle bağlanır; çözülen çelişki kanıt sayılmaz', () => {
    const c = claim({ source_ids: ['a'] })
    const list = [src('a', 'https://a.com'), src('b', 'https://b.com')]
    const n = note({ body: contradictionBody(c.text, 'Rapor inşaat sürüyor diyor'), source_ids: ['b'] })
    expect(evidenceOf(c, list, [n]).map((e) => [e.sourceId, e.relation])).toEqual([['a', 'SUPPORTS'], ['b', 'CONTRADICTS']])
    expect(evidenceOf(c, list, [{ ...n, resolved: true }])).toHaveLength(1)
    expect(evidenceOf(claim({ text: 'Başka' }), list, [n])).toEqual([])
  })
  it('açık kontroller: çelişki, karar bekleyen ana iddia ve cevapsız soru', () => {
    const l = openChecks([claim(), claim({ id: 'c2', status: 'VERIFIED' }), claim({ id: 'c3', main: false }), claim({ id: 'c4', kind: 'OPINION' })], [note(), note({ id: 'n2', kind: 'OPEN_QUESTION' }), note({ id: 'n3', resolved: true })])
    expect(l.map((x) => x.id)).toEqual(['n1', 'c1', 'n2'])
  })
  it('yalnız metinden SONRA değişen ve metinde kullanılan kayıtlar metni eskitir', () => {
    const h = [{ action: 'source.review', resource_id: 's1', created_at: '2026-12-02' }, { action: 'source.review', resource_id: 's9', created_at: '2026-12-02' }, { action: 'claim.review', resource_id: 'c1', created_at: '2026-11-01' }, { action: 'document.add', resource_id: 'd', created_at: '2026-12-03' }]
    expect(staleSince('2026-12-01', { sources: ['s1'], claims: ['c1'] }, h)).toEqual(['Metnin dayandığı 1 kaynağın durumu değişti', 'Dosyaya 1 yeni kaynak ya da belge eklendi; metinde yok'])
    expect(staleSince(null, {}, h)).toEqual([])
  })
  it('fark: değişmeyen paragraf aynı, değişen yan yana, eklenen ve silinen ayrı', () => {
    expect(paragraphDiff('bir\n\niki\n\nüç', 'bir\n\niki yeni\n\nüç\n\ndört').map((r) => r.type)).toEqual(['same', 'changed', 'same', 'added'])
    expect(paragraphDiff('bir\n\niki', 'iki').map((r) => [r.type, r.before])).toEqual([['removed', 'bir'], ['same', 'iki']])
  })
})

describe('bölüm düzenleme', () => {
  const old: Scene[] = ['bir', 'iki', 'üç'].map((text, i) => ({ part: 'EXPLAIN', text, title: `T${i}`, screen: 'eski', shots: [{ kind: 'PHOTO', add: text, find: '', source: null, at: '' }] }))
  const s = (from: number | null, title = '', screen = '') => ({ title, screen, from })
  it('sırası değişen ve metni yenilenen bölüm kendi çekim listesini taşır; yeni bölüm boş başlar', () => {
    const r = applySections(old, ['üç yeni', 'ek', 'bir'], [s(2, 'Son'), s(null), s(0, 'T0', 'Ekranda')])
    expect(r.map((x) => shotsOf(x)[0]?.add ?? null)).toEqual(['üç', null, 'bir'])
    expect(r.map((x) => [x.title, x.screen])).toEqual([['Son', undefined], [undefined, undefined], ['T0', 'Ekranda']])
  })
  it('aynı bölüm iki kez gösterilirse çekim listesi kopyalanmaz', () => {
    expect(applySections(old, ['a', 'b'], [s(0), s(0)]).map((x) => shotsOf(x).length)).toEqual([1, 0])
  })
  it('AI yeni sürüm yazınca editörün ekran metni ve notu korunur', () => {
    const was: Scene[] = [{ part: 'HOOK', text: 'bir', screen: 'Ekran', note: 'Not' }, { part: 'CLOSING', text: 'iki' }]
    expect(keepEditorFields(was, [{ part: 'HOOK', text: 'bir yeni' }, { part: 'CLOSING', text: 'iki' }])[0]).toMatchObject({ text: 'bir yeni', screen: 'Ekran', note: 'Not' })
    expect(keepEditorFields(was, [{ part: 'HOOK', text: 'ek' }, { part: 'EXPLAIN', text: 'bir' }, { part: 'CLOSING', text: 'iki' }]).map((s) => s.note)).toEqual([undefined, 'Not', undefined])
  })
})
