import { describe, expect, it } from 'vitest'
import { storyToFront } from './director'

// 25 Ara 2026 canlı deneme: ölümü söyleyen doğru girişin önüne ayrıntı cümlesi konuyordu
// («Bazayı tamir etmeye çalıştığı değerlendiriliyor. Fethiye'de … hayatını kaybetti.»)
describe('ölüm haberinde giriş ayrıntı cümlesiyle yer değiştirmez', () => {
  it.each([
    [
      'acı ölümü',
      'Erva öğretmenin acı ölümü: Bazayı tamir etmek isterken üzerine düşmüş',
      "Olay, Fethiye'de Pazaryeri Mahallesi'nde meydana geldi. Okula gelmemesi üzerine arkadaşları saat 14.00 sıralarında adrese gitti. İhbar üzerine adrese sevk edilen polis ekibi kapıyı çilingire açtırdı. Ekipler, Özdemir'in cansız bedenini yatak odasında buldu. Cenazesi memleketi Adana'ya gönderildi. Özdemir'in elinde pense olduğu ve bazayı tamir etmeye çalıştığı sırada bazanın üst kısmının üzerine düştüğü değerlendiriliyor.",
      'Evinde bazanın altında kalan İngilizce öğretmeni hayatını kaybetti. Olay Fethiye ilçesinde yaşandı. Ekipler Özdemir’i yatak odasında buldu. Bazayı tamir etmeye çalışırken üzerine düştüğü değerlendiriliyor.',
    ],
    [
      'kahreden ölümü',
      "İngilizce öğretmeni Erva'nın kahreden ölümü: Eve giren ekipler acı manzara ile karşılaştı",
      "Muğla'nın Fethiye ilçesinde 32 yaşındaki İngilizce öğretmeni Erva Özdemir, arkadaşlarının ihbarı üzerine evinde hayatını kaybetmiş halde bulundu. Vefat nedeni otopsiyle belirlenecek. Muğla'nın Fethiye ilçesinde 32 yaşındaki İngilizce öğretmeni Erva Özdemir, evinde hayatını kaybetmiş halde bulundu. Yalnız yaşayan Özdemir'in bugün okula gitmemesi üzerine arkadaşları adrese gitti. Kapı açılmayınca durum 112'ye bildirildi. İhbar üzerine adrese sevk edilen polis ekipleri, kapıyı çilingire açtırarak eve girdi.",
      "Okula gelmeyen öğretmen, arkadaşlarının ihbarıyla evinde bulundu. 32 yaşındaki İngilizce öğretmeni Erva Özdemir hayatını kaybetmiş halde bulundu. Durum 112'ye bildirildi. Adrese sevk edilen polis ekipleri kapıyı çilingire açtırarak eve girdi.",
    ],
    [
      'cenazesi gönderildi',
      "İngilizce Öğretmeni Erva Özdemir'in Cenazesi Adana'ya Gönderildi",
      "Olay, Fethiye ilçesi Pazaryeri Mahallesi'nde yaşandı. Karaçulha Şehit Mustafa Göksel İlkokulu'nda İngilizce öğretmeni olarak görev yapan Erva Özdemir'den (34) haber alamayan yakınları durumu 112 Acil Çağrı Merkezi'ne bildirdi. Eve giren ekipler Özdemir'i hayatını kaybetmiş halde buldu. Cenaze yakınları tarafından teslim alındı ve Adana'ya götürüldü.",
      "Haber alınamayan öğretmen evinde hayatını kaybetmiş halde bulundu. Olay, Fethiye ilçesinde yaşandı. Karaçulha Şehit Mustafa Göksel İlkokulu'nda İngilizce öğretmeni olarak görev yapan Erva Özdemir'den haber alamayan yakınları durumu 112'ye bildirdi. Cenaze Adana'ya götürüldü.",
    ],
  ])('%s', (_, title, body, script) => expect(storyToFront(script, title, body)).toBe(script))
})
