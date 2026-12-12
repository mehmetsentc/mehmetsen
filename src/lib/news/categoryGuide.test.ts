import { describe, expect, it } from 'vitest'
import { inferYerelSubcategoryFromText as infer, suggestYerelSubcategory as suggest } from './yerelKeywordSubcategory'
import { CATEGORY_GUIDE_TR } from './categoryGuide'

describe('kategori rehberi: olay belirler, yer/kişi belirlemez', () => {
  it('öğrenci yurdunda yangın → asayiş (eğitim değil)', () => {
    const t = "Üsküdar Çengelköy'de yurt yangını: 4 katlı binadaki öğrenciler tahliye edildi"
    const b = "Üsküdar Çengelköy Mahallesi'ndeki 4 katlı özel kız öğrenci yurdunun giriş katında sabah 07.15'te yangın çıktı. Yurtta kalan öğrenciler itfaiye, polis ve sağlık ekiplerinin yardımıyla binadan tahliye edildi."
    expect(infer(t, b)).toBe('yerel-asayis')
    expect(suggest('yerel-asayis', t, b)).toBeNull()
  })
  it('kazada yaralılar hastaneye kaldırıldı → asayiş (sağlık değil)', () => {
    const t = 'Otomobil ile kamyonet çarpıştı: 3 yaralı'
    const b = 'Kazada yaralanan sürücüler olay yerine gelen sağlık ekiplerince ambulansla hastaneye kaldırıldı. Yaralıların hastanede tedavisi sürüyor. Hasta yakınları acil servise geldi.'
    expect(infer(t, b)).toBe('yerel-asayis')
    expect(suggest('yerel-asayis', t, b)).toBeNull()
  })
  it('polisten kaçan sürücü gözaltına alındı → asayiş', () => {
    expect(infer("Ünye'de polisten kaçan sürücü O.Y. gözaltına alındı", 'Polisin dur ihtarına uymayan otomobil sürücüsü kovalamaca sonucu yakalandı.')).toBe('yerel-asayis')
  })
  it('hakaret iddiasıyla tutuklama → asayiş (siyaset değil)', () => {
    expect(infer("Finike'de eski Bakan Bekir Bozdağ'ın hatırasına hakaret iddiasıyla bir tutuklama", 'Emekli öğretmen tutuklanarak cezaevine gönderildi.')).toBe('yerel-asayis')
  })
  it('gerçek sağlık ve eğitim haberleri doğru kalır', () => {
    expect(infer('Şehir hastanesinde ilk robotik ameliyat yapıldı', 'Hastanede doktorlar yeni tedavi yöntemini uyguladı.')).toBe('yerel-saglik')
    expect(infer('Kar nedeniyle okullar 1 gün tatil edildi', 'Valilik, öğrenciler için kar tatili kararı aldı.')).toBe('yerel-egitim')
    expect(infer('Okulda kavga: öğrenci bıçakla yaralandı', 'Okul bahçesinde çıkan kavgada öğrenci bıçakla yaralandı, şüpheli gözaltına alındı.')).toBe('yerel-asayis')
  })
  it('belirli alt kategorideki haber yalnız çok güçlü kanıtla değişir', () => {
    // yerel-yasam haberi; tek «okul» kelimesi öneri doğurmaz
    expect(suggest('yerel-yasam', 'Mahallede okul önünde fidan dikildi', '')).toBeNull()
    // genel yerel-haber → normal eşik
    expect(suggest('yerel-haber', 'Kar nedeniyle okullar tatil', '')).toBe('yerel-egitim')
  })
  it('rehber AI talimatında asayiş/sağlık/eğitim ayrımını içerir', () => {
    for (const w of ['ASAYİŞ', 'SAĞLIK', 'EĞİTİM', 'aneye kaldırıldı', 'yurtta']) expect(CATEGORY_GUIDE_TR).toContain(w)
  })
})
