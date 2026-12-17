/** KONU TASARIMLARI örnek haberleri (18 Ara 2026): kişi, kulüp ve rakamlar kurgudur; fotoğraf yerine çizilmiş sahneler (ornek/konu). */
import type { TopicId } from '@/lib/reels/topicFacts'

export type KonuOrnek = { haber: [string, string, string, string | null]; metin?: string; foto: string }
const TAKIM = ['Boğaz FK', 'Anadolu SK', 'Karadeniz SK', 'Ege FK', 'Başkent SK', 'Liman SK', 'Toros FK', 'Kıyı Spor', 'Ova FK', 'Kale SK']
export const KONU_ORNEK: Record<TopicId, KonuOrnek> = {
  vefat: { foto: 'portre', haber: ['Gündem', 'Emekli öğretmen Hasan Yılmazer hayatını kaybetti', 'Cenazesi yarın öğle namazının ardından kaldırılacak.', null], metin: 'Hasan Yılmazer (1941 – 2026) uzun süredir tedavi görüyordu.' },
  sanatci_vefat: { foto: 'sahne', haber: ['Kültür Sanat', 'Usta sanatçı Nermin Aydoğan hayata veda etti', 'Ses sanatçısı Nermin Aydoğan kırk yılı aşkın süre sahnede kaldı.', null], metin: 'Nermin Aydoğan (1948 – 2026) üç albüm yayımladı.' },
  transfer: { foto: 'oyuncu', haber: ['Futbol', 'Kerem Arslan 4 yıllığına Boğaz FK’da', 'Genç orta saha imzayı bu sabah attı.', null], metin: '24 yaşındaki futbolcu için 12 milyon euro bonservis ödenecek.' },
  teknik_direktor: { foto: 'basin', haber: ['Futbol', 'Yılmaz: Bu galibiyet çok önemli, ama daha hiçbir şey bitmedi', 'Boğaz FK Teknik Direktörü Ahmet Yılmaz maçın ardından konuştu.', null] },
  mac_analizi: { foto: 'stad', haber: ['Futbol', 'Boğaz FK - Karadeniz SK maçının analizi: fark orta sahada', 'Ev sahibi ikinci yarıda topa daha çok sahip oldu.', null], metin: 'Maç analizi.\nTopla oynama: 58-42\nİsabetli şut: 9-4\nKöşe vuruşu: 7-3' },
  mac_sonucu: { foto: 'stad2', haber: ['Futbol', 'Boğaz FK, Karadeniz SK’yi 3-1 yendi', 'Ev sahibi liderlik koltuğuna oturdu.', null], metin: 'Süper Lig 16. hafta maçı oynandı.\nGoller: Arslan 12, Er 47, Tan 89 (Boğaz FK), Demir 55 (Karadeniz SK)' },
  haftanin_maclari: { foto: 'stad', haber: ['Futbol', 'Süper Lig’de 16. haftanın maçları', 'Hafta cuma günü açılıyor.', null], metin: 'Süper Lig’de 16. hafta programı:\nCuma\n20.00 Ege FK - Başkent SK\nCumartesi\n17.00 Anadolu SK - Liman SK\n20.30 Boğaz FK - Karadeniz SK\nPazar\n14.00 Toros FK - Yayla SK\n17.00 Kıyı Spor - Ova FK\n20.00 Kale SK - Göl Spor' },
  puan_durumu: { foto: 'stad', haber: ['Futbol', 'Süper Lig’de puan durumu', 'Boğaz FK 3 puan farkla lider.', null], metin: `Süper Lig 15. hafta sonunda puan durumu\nTakım O AV P\n${[[21, 37], [17, 34], [12, 31], [8, 28], [5, 25], [2, 23], [0, 21], [-3, 19]].map(([a, p], i) => `${i + 1}. ${TAKIM[i]} 15 ${a! > 0 ? `+${a}` : a} ${p}`).join('\n')}` },
  toplu_sonuclar: { foto: 'stad2', haber: ['Futbol', 'Süper Lig’de 16. haftanın toplu sonuçları', 'Haftanın en gollü maçı 4-3 bitti.', null], metin: 'Süper Lig 16. hafta\nEge FK 2-0 Başkent SK\nAnadolu SK 1-1 Liman SK\nBoğaz FK 3-1 Karadeniz SK\nToros FK 0-2 Yayla SK\nKıyı Spor 4-3 Ova FK\nKale SK 0-0 Göl Spor\nDeniz FK 1-2 Vadi SK\nÇınar SK 2-1 Köprü FK' },
  yorumcu: { foto: 'studyo', haber: ['Futbol', 'Futbol yorumcusu Murat Şahin: Maçı çeviren 60. dakikadaki oyuncu değişikliği oldu', 'Yorumcular derbinin kırılma anını değerlendirdi.', null] },
  dizi: { foto: 'dizi', haber: ['Dizi', 'Kıyıdaki Ev dizisi sezon finalinde büyük yüzleşmeyle ekranda', 'Yeni bölüm pazartesi akşamı yayınlanacak.', null], metin: 'Dizinin 2. sezon finali Pazartesi saat 20.00’de. Finale iki bölüm kaldı.' },
  burc: { foto: 'gok', haber: ['Astroloji', 'Akrep burcunda bugün: eski bir konu yeniden gündeme geliyor', 'Duygusal konularda acele etmeyin.', null] },
  cerceve_galeri: { foto: 'doga', haber: ['Yaşam', 'Göl kıyısındaki yürüyüş yolu yeniden açıldı', '12 kilometrelik rota yıl boyunca ücretsiz.', null] },
  cerceve_kose: { foto: 'dizi', haber: ['Gündem', 'Kentte gece ulaşımı yeni yılda 24 saate çıkıyor', 'Seferler 30 dakikada bir yapılacak.', null] },
  cerceve_baski: { foto: 'doga', haber: ['Gezi', 'Dört köy, tek patika: Göller yolu yürüyüşçüleri bekliyor', 'Parkur iki günde tamamlanıyor.', null] },
  bilim: { foto: 'uzay', haber: ['Bilim', 'Gökbilimciler 124 ışık yılı uzakta dev bir gezegen keşfetti', 'Gezegen yıldızının çevresini 33 günde dolanıyor.', null] },
  festival: { foto: 'konser', haber: ['Etkinlik', 'Bağbozumu şenliği başlıyor', 'Dört gün boyunca 30 konser verilecek.', null], metin: 'Şenlik 24-27 Eylül tarihlerinde düzenlenecek. Giriş ücretsiz olacak.' },
}
