import { describe, expect, it } from 'vitest'
import { moodForMany, moodForNews } from './newsMood'

const m = (title: string, categoryId = 'gundem', extra: Partial<Parameters<typeof moodForNews>[0]> = {}) => moodForNews({ title, categoryId, ...extra }).music

describe('newsMood', () => {
  it('hüzün: vefat, şehit, cenaze; sınıflandırıcı ölüm dedi', () => {
    expect(m('Usta sanatçı 84 yaşında hayatını kaybetti')).toBe('huzunlu')
    expect(m('Şehit polis memleketinde son yolculuğuna uğurlandı')).toBe('huzunlu')
    expect(m('Köy yolunda feci olay', 'gundem', { sensitivity: { level: 2, reasons: ['ölüm'] } })).toBe('huzunlu')
  })
  it('son dakika ve gerilim', () => {
    expect(m('Bakanlıktan açıklama', 'gundem', { breaking: true })).toBe('sondakika')
    expect(m('Otoyolda zincirleme kaza: 5 yaralı')).toBe('gergin')
    expect(m('Fabrikada yangın çıktı')).toBe('gergin')
    expect(m('Uyuşturucu operasyonu: 12 gözaltı', 'yerel-asayis')).toBe('gergin')
  })
  it('kelime çakışmaları yanlış his vermez', () => {
    expect(m('Takım derbiyi kazandı, kupa yolunda', 'spor')).toBe('neseli')
    expect(m('Akaryakıt fiyatları düştü', 'ekonomi')).toBe('kurumsal')
    expect(m('Yaş sınırı 65 oldu', 'gundem')).toBe('modern')
    expect(m('Savaş Yılmaz yeni albümünü tanıttı', 'magazin')).toBe('akustik')
  })
  it('neşe, umut, merak, teknoloji', () => {
    expect(m('Kiraz festivali renkli görüntülere sahne oldu')).toBe('neseli')
    expect(m('Köy okuluna bağış: öğrencilere burs verildi')).toBe('umut')
    expect(m('Arkeologlar 3 bin yıllık mozaiği keşfetti, kazı sürüyor')).toBe('gizem')
    expect(m('Yapay zekâ destekli robot üretime başladı')).toBe('teknoloji')
  })
  it('kategori varsayılanları', () => {
    expect(m('Maç sonucu', 'spor')).toBe('enerjik')
    expect(m('Merkez bankası faiz kararını açıkladı', 'ekonomi')).toBe('kurumsal')
    expect(m('Yarın hava parçalı bulutlu', 'meteoroloji')).toBe('sakin')
    expect(moodForNews({ title: 'Meclis toplandı', categoryId: 'gundem' }).specific).toBe(false)
  })
  it('çok haberli video', () => {
    expect(moodForMany([{ title: 'Kiraz festivali başladı' }, { title: 'Bahar şenliği coşkulu geçti' }, { title: 'Meclis toplandı' }]).music).toBe('neseli')
    expect(moodForMany([{ title: 'Kiraz festivali başladı' }, { title: 'Usta sanatçı hayatını kaybetti' }]).music).toBe('sakin')
    expect(moodForMany([]).music).toBe('modern')
  })
})
