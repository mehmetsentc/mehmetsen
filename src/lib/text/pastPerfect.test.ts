import { describe, expect, it } from 'vitest'
import { agePast, onlyTenseChanged, toPastPerfect } from './pastPerfect'

const now = new Date(2026, 11, 25, 12).getTime()

describe('geçmişte kalan olay «-mişti» ile anlatılır', () => {
  it('yüklem çevrilir, başka sözcük değişmez', () => {
    for (const [a, b] of [
      ['Saldırgan olay yerinden kaçtı.', 'Saldırgan olay yerinden kaçmıştı.'],
      ['Eşini bıçakla öldürdü.', 'Eşini bıçakla öldürmüştü.'],
      ['İşlem yapıldı.', 'İşlem yapılmıştı.'],
      ['Şüpheli tahliye edildi.', 'Şüpheli tahliye edilmişti.'],
      ['Kaza geçen yıl oldu.', 'Kaza geçen yıl olmuştu.'],
      ['Şüpheliler kaçtılar.', 'Şüpheliler kaçmışlardı.'],
      ['Mahkeme ceza verdi.', 'Mahkeme ceza vermişti.'],
      ['Şüpheli gözaltına alındı.', 'Şüpheli gözaltına alınmıştı.'],
      ['Üzücü bir kaza yaşandı.', 'Üzücü bir kaza yaşanmıştı.'],
      ['Komşular haber vermedi.', 'Komşular haber vermemişti.'],
    ]) expect(toPastPerfect(a!)).toBe(b)
  })
  it('ad cümlesi, zaten geçmişte olan ve başka kipteki cümle değişmez', () => {
    for (const s of ['Çocuk 11 yaşındaydı.', 'Evde kimse yoktu.', 'Sorun bu değildi.', 'Üç çocuğu vardı.', 'O bir öğretmendi.', 'Kaza meydana gelmişti.', 'Her gün oraya giderdi.', 'Yolda yürüyordu.', 'Yarın gelecekti.', 'Kız çocuktu.', 'Takım şampiyondu.', 'Dava sürüyor.'])
      expect(toPastPerfect(s)).toBe(s)
  })
  it('düzeltme yalnız zaman ekini değiştirebilir', () => {
    expect(onlyTenseChanged('Zanlı ateş etti ve kaçtı.', 'Zanlı ateş etmiş ve kaçmıştı.')).toBe(true)
    expect(onlyTenseChanged('Zanlı ateş etti ve kaçtı.', 'Zanlı ateş açmış ve kaçmıştı.')).toBe(false)
    expect(onlyTenseChanged('Zanlı kaçtı.', 'Zanlı kaçmış.')).toBe(false)
    expect(onlyTenseChanged('Zanlı kaçtı.', 'Zanlı hemen kaçmıştı.')).toBe(false)
    expect(onlyTenseChanged('Zanlı kaçtı.', 'Zanlı kaçtı.')).toBe(false)
  })
  it('zamanı yazılı eski olay yapay zekâsız çevrilir', () => {
    expect(agePast("Sanıklar 18 Nisan'da tahliye edildi.", now)).toBe("Sanıklar 18 Nisan'da tahliye edilmişti.")
    expect(agePast('Çift, iki yıl önce boşandı.', now)).toBe('Çift, iki yıl önce boşanmıştı.')
    expect(agePast('Zanlı üç ay önce tutuklandı.', now)).toBe('Zanlı üç ay önce tutuklanmıştı.')
  })
  it('eski tarih yalnız bir kişiyi ya da olayı niteliyorsa bugünkü haber değişmez', () => {
    for (const s of ["15 Nisan'daki saldırıda ölen Almina'nın annesi şehitlik istedi.", "5 Ekim'de meydana gelen kazada sanığa ceza verildi.", 'İki yıl önce evlenen çift boşandı.', 'Enflasyon geçen ay yüzde 2 arttı.', 'Fiyatlar geçen yıla göre arttı.', 'Satışlar geçen yıl ile aynı düzeyde kaldı.', "Kaza 23 Aralık'ta meydana geldi.", 'Üç gün önce kayboldu.', 'Duruşma 5 Ocak gününe ertelendi.', "Duruşmanın 5 Ocak'ta yapılması kararlaştırıldı.", "5 Ekim'de başlayan dava bugün sonuçlandı."])
      expect(agePast(s, now)).toBe(s)
  })
})
