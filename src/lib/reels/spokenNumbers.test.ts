import { describe, expect, it } from 'vitest'
import { attachSuffix } from './spokenNumbers'
import { toSpokenTurkish } from './ttsNormalize'

const CASES: Record<string, Array<[string, string]>> = {
  'buçuk / yarım': [
    ['1,5 yıl önce başlamıştır.', 'bir buçuk yıl önce başlamıştır.'],
    ['1.5 yıl önce başladı.', 'bir buçuk yıl önce başladı.'],
    ['2,5 milyar dolarlık yatırım', 'iki buçuk milyar dolarlık yatırım.'],
    ['0,5 milyon kişi', 'yarım milyon kişi.'],
    ["1,5'i 2,5'e çıkardı", 'bir buçuğu iki buçuğa çıkardı.'],
    ['1,5-2 saat', 'bir buçuk ila iki saat.'],
    ['Yüzde 20 zamla 2,5 milyon lira', 'Yüzde yirmi zamla iki buçuk milyon lira.'],
  ],
  'ölçüm değeri «virgül» ile kalır': [
    ['Enflasyon %3,5 arttı.', 'Enflasyon yüzde üç virgül beş arttı.'],
    ['Yüzde 2.5 arttı.', 'Yüzde iki virgül beş arttı.'],
    ['5.5 büyüklüğünde deprem', 'beş virgül beş büyüklüğünde deprem.'],
    ['2,75 puan', 'iki virgül yetmiş beş puan.'],
  ],
  'para ve ek uyumu': [
    ["Benzin 54,05 TL'den satılıyor.", 'Benzin elli dört lira beş kuruştan satılıyor.'],
    ["99,90 TL'ye satılıyor", 'doksan dokuz lira doksan kuruşa satılıyor.'],
    ["1.500 TL'ye", 'bin beş yüz liraya.'],
    ["5 milyon TL'lik", 'beş milyon liralık.'],
    ['$15 milyon', 'on beş milyon dolar.'],
    ['100 bin $', 'yüz bin dolar.'],
  ],
  'birim, hız, eksi': [
    ['2.30 metre derinlik', 'iki virgül otuz metre derinlik.'],
    ['120 km/sa hızla', 'saatte yüz yirmi kilometre hızla.'],
    ['5 bin m² alan', 'beş bin metrekare alan.'],
    ['100 m koşu', 'yüz metre koşu.'],
    ['Hava -12°C olacak.', 'Hava eksi on iki derece olacak.'],
  ],
  'saat, aralık, kesir': [
    ["Saat 10.30'da başladı.", 'Sabah saat on otuzda başladı.'],
    ['Saat 10.30-12.00 arasında', 'Saat on otuz ile on iki arasında.'],
    ["Saat 00.30'da", 'Gece saat on iki otuzda.'],
    ['2025-2026 sezonu', 'iki bin yirmi beş iki bin yirmi altı sezonu.'],
    ['%5-10', 'yüzde beş ila on.'],
    ["3/4'ü tamamlandı", 'dörtte üçü tamamlandı.'],
    ['24/7 hizmet', 'yedi yirmi dört hizmet.'],
    ['Galatasaray 3-2 kazandı.', 'Galatasaray üç iki kazandı.'],
    ['15-20 kişi geldi.', 'on beş yirmi kişi geldi.'],
  ],
  'sıra sayısı ve kod': [
    ['12. Ağır Ceza Mahkemesi', 'on ikinci Ağır Ceza Mahkemesi.'],
    ['II. Abdülhamid', 'ikinci Abdülhamid.'],
    ['XX. yüzyıl', 'yirminci yüzyıl.'],
    ['Sayı 5. Ardından devam etti.', 'Sayı beş. Ardından devam etti.'],
    ['F-16 uçağı', 'ef on altı uçağı.'],
    ['4.5G', 'dört buçuk ge.'],
    ['3+1 daire', 'üç artı bir daire.'],
    ["4'ü ağır, 4'e yükseldi, 4'er kişi", 'dördü ağır, dörde yükseldi, dörder kişi.'],
  ],
}

describe('SAYI OKUNUŞLARI (17 Ara 2026)', () => {
  for (const [name, list] of Object.entries(CASES)) {
    it(name, () => {
      for (const [src, want] of list) expect(toSpokenTurkish(src), src).toBe(want)
    })
  }
  it('ek okunan sözcüğe uyar', () => {
    expect(attachSuffix('lira', 'den')).toBe('liradan')
    expect(attachSuffix('kuruş', 'ya')).toBe('kuruşa')
    expect(attachSuffix('iki bin yirmi altı', 'daki')).toBe('iki bin yirmi altıdaki')
    expect(attachSuffix('dolar', undefined)).toBe('dolar')
  })
})
