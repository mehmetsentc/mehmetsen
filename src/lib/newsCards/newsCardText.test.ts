import { describe, expect, it } from 'vitest'
import { cardTextWarnings } from './newsCardText'

describe('cardTextWarnings — kart metni bütünlüğü', () => {
  it('tam cümleli kartta uyarı yoktur', () => {
    expect(cardTextWarnings({ headline: 'Kışın bağışıklığı güçlendiren 5 alışkanlık', sub: 'Uzmanlar düzenli uykuyu öneriyor.', items: [{ title: 'Uyku', text: 'Her gece en az yedi saat uyumak bağışıklığı destekler.' }] })).toEqual([])
  })
  it('«…» ile biten başlık, alt metin ve madde ayrı ayrı bildirilir', () => {
    const w = cardTextWarnings({ headline: 'Yargıtay 1…', sub: 'Karar, tarafların itirazı üzerine yeniden…', items: [{ title: 'A', text: 'Bakanlık açıklamasında günlük su tüketiminin…' }] })
    expect(w).toHaveLength(3)
    expect(w[0]).toContain('Başlık kesilmiş')
    expect(w[1]).toContain('Alt metin kesilmiş')
    expect(w[2]).toContain('1. madde kesilmiş')
  })
  it('üç nokta (...) da kesik sayılır', () => {
    expect(cardTextWarnings({ headline: 'Sağlık Bakanlığı yeni genelgeyi...' })[0]).toContain('Başlık kesilmiş')
  })
  it('cümlenin ortasından başlayan madde bildirilir', () => {
    expect(cardTextWarnings({ items: [{ title: 'B', text: 've bu nedenle uzmanlar günde en az iki litre su içilmesini öneriyor.' }] })[0]).toContain('cümlenin ortasından başlıyor')
  })
  it('cümlesi bitmeyen uzun madde bildirilir; kısa etiketler bildirilmez', () => {
    expect(cardTextWarnings({ items: [{ title: 'C', text: 'Uzmanlar günde en az iki litre su içilmesini ve düzenli' }] })[0]).toContain('yarım kalmış')
    expect(cardTextWarnings({ items: [{ title: 'D', text: 'Bol su' }, { title: 'E', text: 'düzenli uyku' }] })).toEqual([])
  })
  it('tırnak ya da parantezle kapanan cümle tamdır; sayı ile başlayan madde parça sayılmaz', () => {
    expect(cardTextWarnings({ items: [{ title: 'F', text: 'Bakan, «Çalışmalar yıl sonuna kadar tamamlanacak.» dedi ve ekledi: "Süre uzamayacak."' }, { title: 'G', text: '1.200 kişinin katıldığı araştırma geçen ay yayımlandı.' }] })).toEqual([])
  })
  it('boş girdi ve üst sınır', () => {
    expect(cardTextWarnings(null)).toEqual([])
    const many = Array.from({ length: 8 }, (_, i) => ({ title: String(i), text: 'Bu madde özellikle uzun tutuldu ve sonu kesildi…' }))
    expect(cardTextWarnings({ items: many })).toHaveLength(4)
  })
})
