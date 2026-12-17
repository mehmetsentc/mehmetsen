/**
 * ŞABLON ÖNİZLEMELERİNİ ÜRETİR — her şablon ve kategori kartı, yayındaki çizim yoluyla (renderReel / renderScenes).
 * Ücretsiz ve yerel: ses `say` ile üretilir (macOS), yapay zekâ ya da ağ çağrısı yoktur. Haberler örnektir.
 *   npx vitest run --config scripts/reels-onizleme/vitest.config.ts
 *   ONLY=akis,k_spor_01  yalnız bu şablonlar · SHARD=0/4  dörde bölünmüş üretimin ilk parçası
 * Sonra templateGallery.ts içindeki PREVIEW_REV artırılır.
 */
import { it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
import { promises as fs, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import ffmpegPath from 'ffmpeg-static'
import { DEFAULT_CATEGORIES } from '@/constants/config'
import { REEL_TEMPLATES, templateEffect, templateHasVoice } from '@/lib/reels/reelTemplates'
import { KALIP_DEFS } from '@/lib/reels/kalipCatalog'
import { categoryLook, type CategoryLookId } from '@/lib/reels/categoryLook'
import { renderReel } from '@/lib/reels/renderReel'
import { renderScenes } from '@/lib/reels/renderScenes'
import { renderOriginalOverlay } from '@/lib/reels/originalOverlay'
const D = path.join(os.tmpdir(), 'nahaber-reels-onizleme')
const ORNEK = path.resolve('scripts/reels-onizleme/ornek')
const OUT = { out: path.resolve('public/reels/sablonlar'), kart: path.resolve('public/reels/kartlar') }
const FF = ffmpegPath as unknown as string
type S = { headline: string; captions: string; place?: string | null; category: string }
const S: Record<string, S> = {
  'asayis:cinayet': { category: 'Asayiş', place: 'Bağcılar, İstanbul', headline: "Bağcılar'da silahlı saldırı: 1 kişi hayatını kaybetti", captions: "Olay saat 22.10'da bir kafenin önünde meydana geldi. Ekipler 22.18'de olay yerine ulaştı. Saldırgan 23.40'ta yakalandı ve gözaltına alındı. 2 şüpheli gözaltında, soruşturma sürüyor." },
  'asayis:olum': { category: 'Asayiş', place: 'Kahramanmaraş', headline: 'İş kazasında hayatını kaybeden işçi son yolculuğuna uğurlandı', captions: '27 yaşındaki işçi memleketi Kahramanmaraş’ta toprağa verildi. Cenazede ailesi ve iş arkadaşları gözyaşı döktü.' },
  'asayis:kaza': { category: 'Asayiş', place: 'Gebze, Kocaeli', headline: 'TEM otoyolunda zincirleme kaza: 2 ölü, 5 yaralı', captions: 'Kocaeli Gebze gişeleri mevkiinde 6 aracın karıştığı zincirleme kazada 2 kişi hayatını kaybetti, 5 kişi yaralandı. Yol tek şeride düştü.' },
  'asayis:hirsizlik': { category: 'Asayiş', place: 'Osmangazi, Bursa', headline: 'Oto hırsızlığı çetesi çökertildi: 6 şüpheli gözaltında', captions: "Bursa'da düzenlenen operasyonda 6 şüpheli gözaltına alındı. Şüphelilerin 14 aracı çaldığı belirlendi. Kuyumcu soygunu saat 03.14'te kameraya yansıdı." },
  'asayis:uyusturucu': { category: 'Asayiş', place: 'Mersin', headline: 'Mersin limanında 42 kilogram skunk ele geçirildi', captions: "Mersin limanında konteynerde yapılan aramada 42 kilogram skunk ele geçirildi. 7 şüpheli gözaltına alındı, 4 tutuklama kararı çıktı. 81 ilde 1.240 şüpheli yakalandı." },
  'asayis:adliye': { category: 'Asayiş', place: 'İstanbul', headline: 'Cinayet davasında karar çıktı', captions: 'İstanbul 12. Ağır Ceza Mahkemesi, “Sanığın ağırlaştırılmış müebbet hapis cezasıyla cezalandırılmasına karar verildi” dedi. Karar duruşması 3 saat sürdü.' },
  'asayis:genel': { category: 'Asayiş', place: 'Bursa', headline: 'Yasa dışı bahis soruşturması: 1,8 milyar TL işlem hacmi', captions: "Bursa merkezli soruşturmada 1 şüpheli tutuklandı. Olay saat 11.20'de bir iş yerinde başladı. Polis bölgede güvenlik önlemi aldı. Soruşturma sürüyor." },
  'spor:basketbol': { category: 'Spor', headline: 'Anadolu Kartalları, Ege Yıldızları ile 88-81 kazandı', captions: 'Kartallar deplasmanda üçüncü çeyrekte farkı açtı. Takımın yıldızı 24 sayıyla oynadı.' },
  'spor:voleybol': { category: 'Spor', headline: 'Boğaziçi SK, Kıyı Spor ile 3-1 kazandı', captions: 'Boğaziçi 3-1 ile yarı finale yükseldi. Takım sezonun 12. galibiyetini aldı.' },
  'spor:tenis': { category: 'Spor', headline: 'Kaan Er, Rossi ile 2-1 kazandı', captions: 'Milli tenisçi tarihî galibiyetle çeyrek finale yükseldi. Maç 2 saat 41 dakika sürdü.' },
  'spor:motor': { category: 'Spor', headline: 'Abu Dabi yarışında ilk 5 belli oldu', captions: 'Yarışı Max Demir 25 puan ile kazandı. Leo Rossi 18 puan, Can Aksoy 15 puan aldı.' },
  'spor:atletizm': { category: 'Spor', headline: 'Milli atlet 30 yıllık Türkiye rekorunu kırdı', captions: 'Milli atlet 100 metrede 10,02 saniye ile yeni Türkiye rekoru kırdı. Eski rekor 10,08 saniyeydi.' },
  'spor:genel': { category: 'Spor', headline: 'Milli takım Avrupa Şampiyonası finalinde', captions: '“Bu madalya, yıllardır salonda ter döken tüm arkadaşlarıma ait” dedi Zeynep Kara. 12 Dev Adam, İspanya’yı 84-79 yenerek finale yükseldi. Saat 17.00 Kartallar - Yıldızlar, 19.00 Boğaziçi - Kıyı Spor maçları oynanacak.' },
  'spor:transfer': { category: 'Spor', headline: 'NBA tecrübeli pivot 2 yıllık imza attı', captions: 'Kulüp, pivotla 2 yıllık sözleşme imzaladığını açıkladı. Sözleşme bedeli açıklanmadı.' },
  'futbol:sonuc': { category: 'Futbol', headline: 'Boğaz FK, Karadeniz SK ile 2-1 kazandı', captions: 'Boğaz FK zirve yarışında hata yapmadı. Gollerden biri 89. dakikada geldi. Takım topla oynamada yüzde 58, pas isabetinde yüzde 86, isabetli şutta yüzde 64 oranına ulaştı.' },
  'futbol:canli': { category: 'Futbol', headline: 'Boğaz FK 1-1 Karadeniz SK: maçta son dakikalar', captions: '67. dakikada Yıldız sarı kart gördü. 55. dakikada Demir golü attı. 23. dakikada ev sahibi öne geçti. Maç canlı yayınlanıyor.' },
  'futbol:gol': { category: 'Futbol', headline: 'Kerem Arslan 89. dakikada golü attı, skor 2-1', captions: 'Son dakikada gelen gol 3 puanı getirdi. Tribünler golle birlikte ayağa kalktı.' },
  'futbol:puan': { category: 'Futbol', headline: "Süper Lig'de 15. hafta sonunda puan durumu", captions: 'Boğaz FK 37 puan ile lider. Anadolu SK 34 puan, Karadeniz SK 31 puan ile takipte. Ege FK 28 puan topladı.' },
  'futbol:kadro': { category: 'Futbol', headline: "Boğaz FK'nın derbi ilk 11'i belli oldu", captions: 'İlk 11: Mert Kaya, Can Yıldız, Ali Demir, Emre Şahin, Burak Er, Kerem Arslan, Onur Tan, Deniz Ak, Selim Güneş, Okan Ay, Tolga Kurt. Maç saat 20.00’de başlayacak.' },
  'futbol:istatistik': { category: 'Futbol', headline: 'Boğaz FK – Karadeniz SK maçının rakamları', captions: 'Boğaz FK topla oynamada yüzde 58, isabetli şutta yüzde 64, pas isabetinde yüzde 86, ikili mücadelede yüzde 52 oranına ulaştı.' },
  'futbol:transfer': { category: 'Futbol', headline: 'Boğaz FK yıldız oyuncuyla 4 yıllık sözleşme imzaladı', captions: 'Kulüp, Kerem Arslan ile 4 yıllık sözleşme imzalandığını açıkladı. Bonservis bedeli 8,5 milyon euro.' },
  'futbol:basin': { category: 'Futbol', headline: 'Teknik direktör maç sonrası konuştu', captions: 'Boğaz FK Teknik Direktörü Ahmet Yılmaz, “Bu galibiyet şampiyonluk yolunda çok önemli” dedi. Takım ligde 5 maçtır kaybetmiyor.' },
  'futbol:fikstur': { category: 'Futbol', headline: "Süper Lig'de 16. haftanın programı", captions: '20.00 Ege FK - Başkent SK maçıyla hafta açılacak. 17.00 Anadolu SK - Liman SK, 20.30 Boğaz FK - Karadeniz SK karşılaşmaları oynanacak.' },
  'futbol:maconcesi': { category: 'Futbol', headline: 'Boğaz FK - Anadolu SK derbisi bu akşam', captions: 'Zirvede dev derbi: kim kazanırsa lider olacak. Boğaz FK 37 puan, Anadolu SK 34 puanla maça çıkıyor.' },
  'futbol:var': { category: 'Futbol', headline: 'Penaltı kararı VAR sonrası iptal edildi', captions: 'Hakem 74. dakikada verdiği penaltı kararını VAR incelemesinin ardından iptal etti.' },
  'futbol:golkral': { category: 'Futbol', headline: "Süper Lig'de gol krallığı yarışı kızıştı", captions: 'Kerem Arslan 14 golle zirvede. Luis Moreira 12 gol, Burak Er 10 gol ile takipte. Tomi Okafor 9 gol attı.' },
  'ekonomi:borsa': { category: 'Ekonomi', headline: 'Borsa günü yükselişle tamamladı', captions: 'BIST 100 endeksi günü yüzde 1,84 artışla 10.482 puandan tamamladı. Bankacılık endeksi yüzde 3,8 yükseldi, havayolu hisseleri yüzde 2,4 düştü. Savunma Sanayi yüzde 9,9, Enerji Grubu yüzde 7,4 yükselişle günün kazandıranı oldu.' },
  'ekonomi:kripto': { category: 'Ekonomi', headline: 'Bitcoin 97.420 dolara geriledi', captions: 'Bitcoin son 24 saatte yüzde 3,2 düşüşle 97.420 dolara geriledi. Ethereum yüzde 8 değer kaybetti. Kripto piyasasında 1 saatte 180 milyar dolar silindi.' },
  'ekonomi:doviz': { category: 'Ekonomi', headline: 'Dolar ve euroda günün kapanışı', captions: 'Dolar 35,42 lira, euro 37,25 lira, sterlin 44,10 liradan işlem gördü. Gram altın 3.012 TL oldu.' },
  'ekonomi:altin': { category: 'Ekonomi', headline: 'Altın, Fed beklentisiyle rekor tazeledi', captions: 'Gram altın yüzde 1,4 yükselişle ₺3.012 seviyesine çıktı. Çeyrek altın 4.940 TL, ons altın 2.698 dolar oldu.' },
  'ekonomi:faiz': { category: 'Ekonomi', headline: 'Merkez Bankası faizi 250 baz puan indirdi', captions: 'Merkez Bankası politika faizini yüzde 42,50 seviyesine indirdi. Önceki faiz yüzde 45 seviyesindeydi, piyasa beklentisi yüzde 43 idi.' },
  'ekonomi:enflasyon': { category: 'Ekonomi', headline: 'Yıllık enflasyon yüzde 31,9’a geriledi', captions: 'Temmuzda yüzde 41,6 olan enflasyon ağustosta yüzde 39,2, eylülde yüzde 36,8, ekimde yüzde 34,1, kasımda yüzde 31,9 oldu.' },
  'ekonomi:genel': { category: 'Ekonomi', headline: 'Akaryakıta gece yarısı zam: benzin 47 lirayı aştı', captions: 'Benzinin litre fiyatı 47,20 liraya yükseldi. Motorine de 1,10 lira zam geldi. BIST yüzde 1,84 yükseldi. Dolar 35,45 liradan işlem görüyor.' },
  'ekonomi:kisisel': { category: 'Ekonomi', headline: "Emekli maaşınız Ocak'ta ne kadar olacak?", captions: 'Mevcut en düşük emekli maaşı 14.470 TL. 6 aylık enflasyon farkı yüzde 16,7 olarak hesaplanıyor. Zamlı maaşın 16.887 TL olması bekleniyor.' },
  'yerel:gundem': { category: 'Yerel', place: 'Gaziantep', headline: 'Tarihi çarşı restorasyon sonrası yeniden açıldı', captions: 'Gaziantep’te restorasyonu tamamlanan Bakırcılar Çarşısı yeniden açıldı. Sağanak sonrası 12 ev su bastı. Tramvayda yeni sefer saatleri başladı. Kale’de ışık gösterisi düzenlenecek.' },
  'yerel:asayis': { category: 'Yerel Asayiş', place: 'Osmangazi, Bursa', headline: 'Mahallede kablo hırsızlığı: 2 şüpheli yakalandı', captions: 'Bursa Osmangazi’de kablo çalan 2 şüpheli yakalandı. Şüpheliler adliyeye sevk edildi.' },
  'yerel:spor': { category: 'Yerel Spor', place: 'Gaziantep', headline: 'Nizip Belediyespor, Islahiye SK ile 3-2 kazandı', captions: 'BAL Ligi 10. haftada Nizip son dakikada güldü. Galibiyet golü 90. dakikada geldi.' },
  'yerel:yasam': { category: 'Yerel', place: 'Şehitkamil, Gaziantep', headline: 'Antepliler yeni otobüs hattını değerlendirdi', captions: 'Hatice Yılmaz, “Artık işe yarım saat erken varıyorum” dedi. Hat günde 4 bin yolcu taşıyor.' },
  'yerel:etkinlik': { category: 'Yerel Etkinlik', place: 'Gaziantep', headline: 'Gastronomi festivali 3 gün sürecek', captions: 'Festival 14 Aralık Pazar günü Kale çevresinde başlayacak. Etkinlikler 10.00 - 22.00 saatleri arasında sürecek.' },
  'yerel:genel': { category: 'Yerel', place: 'Gaziantep', headline: 'Planlı su kesintisi: hangi mahalleler etkilenecek?', captions: 'Karataş, Yeditepe ve Güneykent mahallelerinde 11 Aralık Perşembe günü 09.00 - 17.00 arasında su kesintisi olacak. Gar - Üniversite hattı 14 durak ve 22 dakikada tamamlanıyor.' },
  'deprem:buyukluk': { category: 'Gündem', place: 'Yeşilyurt, Malatya', headline: "Malatya'da 5,8 büyüklüğünde deprem", captions: "AFAD'a göre deprem 03.41'de 7,2 km derinlikte meydana geldi. Sarsıntı Elazığ, Adıyaman, Kahramanmaraş, Sivas ve Erzincan'da da hissedildi. Ana şoktan sonra 142 artçı deprem kaydedildi, en büyüğü 4,6 büyüklüğündeydi. 38 binada ağır hasar tespit edildi." },
  'deprem:son': { category: 'Son Dakika', place: 'Malatya', headline: "Malatya'da 5,8 büyüklüğünde deprem", captions: "Deprem saat 03.41'de meydana geldi. AFAD can kaybı ihbarı olmadığını açıkladı. Ekipler 03.50'de sahaya çıktı." },
  'deprem:neyapmali': { category: 'Gündem', place: null, headline: 'Deprem anında ve sonrasında yapılması gerekenler', captions: 'Çök, kapan, tutun hareketini uygulayın. Asansör ve merdiven kullanmayın. Sarsıntı bitince açık alana çıkın. Telefon hatlarını acil durumlar için boş bırakın.' },
  'deprem:uzman': { category: 'Gündem', place: 'Malatya', headline: 'Uzmanlardan Malatya depremi açıklaması', captions: 'Prof. Dr. Ayten Güler, “Bu deprem fay hattının beklenen bir kırılmasıdır, yakın günlerde 5’in üzerinde artçı beklenmiyor” dedi.' },
  'deprem:canli': { category: 'Gündem', place: 'Yeşilyurt, Malatya', headline: 'Vatandaşlar geceyi açık alanlarda geçirdi', captions: 'Depremden etkilenen bölgede vatandaşlar geceyi parklarda ve açık alanlarda geçirdi. AFAD ekipleri çadır dağıtıyor.' },
  'deprem:toplanma': { category: 'Gündem', place: 'Malatya', headline: "Malatya'da çadır ve toplanma noktaları", captions: 'Toplanma alanları 10 Aralık Çarşamba günü 08.00 - 20.00 arasında açık olacak. İnönü Üniversitesi kampüsü ve Belediye parkı toplanma alanı olarak belirlendi.' },
  'meteo:yerel': { category: 'Meteoroloji', place: 'Gaziantep', headline: "Gaziantep'te öğleden sonra sağanak bekleniyor", captions: 'Hava sıcaklığı 11 derece. Nem oranı %88, rüzgâr saatte 24 kilometre hızla esiyor. Yarın 12 derece, Cuma 13 derece, Cumartesi 14 derece bekleniyor.' },
  'meteo:genel': { category: 'Meteoroloji', place: null, headline: 'Yurt genelinde yağış etkili olacak', captions: "İzmir, İstanbul, Ankara ve Erzurum'da yağış bekleniyor. Pazartesi ve salı batıda sağanak, çarşamba soğuk hava dalgası etkili olacak. Hafta sonu hava ısınacak." },
  'meteo:kar': { category: 'Meteoroloji', place: 'Erzurum', headline: "Doğu Anadolu'da turuncu kod: yoğun kar ve tipi", captions: "Meteoroloji Erzurum, Kars, Ağrı ve Ardahan için turuncu uyarı verdi. Palandöken'de kar kalınlığı 85 santimetreye ulaştı. Hava sıcaklığı -14 derece." },
  'meteo:yagmur': { category: 'Meteoroloji', place: 'İstanbul', headline: "Marmara'da sarı kod: kuvvetli sağanak ve dolu", captions: "İstanbul, Kocaeli, Sakarya ve Bursa için sarı uyarı verildi. Saat 12'de 2 mm, 14'te 6 mm, 16'da 14 mm, 18'de 22 mm yağış bekleniyor." },
  'meteo:sicak': { category: 'Meteoroloji', place: 'Adana', headline: "Adana'da sıcak hava dalgası: termometreler 44 dereceyi gösterdi", captions: 'Hava sıcaklığı 44 derece, hissedilen sıcaklık 48 derece oldu. Sıcaklık mevsim normallerinin yüzde 12 üzerinde seyrediyor. UV indeksi 11.' },
  'meteo:firtina': { category: 'Meteoroloji', place: 'Samsun', headline: "Karadeniz'de fırtına: gemi seferleri iptal", captions: 'Lodos saatte 92 km/s hıza ulaştı. Samsun ve Sinop limanlarında gemi seferleri iptal edildi.' },
  'siyaset:genel': { category: 'Siyaset', place: 'Ankara', headline: "Vergi düzenlemesi Genel Kurul'da kabul edildi", captions: 'Teklif 312 kabul, 198 ret oyuyla yasalaştı. Parti Genel Başkanı, “Ekonomide kalıcı istikrar için yapısal reformlara devam edeceğiz” dedi. Görüşmeler 14 saat sürdü.' },
  'siyaset:anket': { category: 'Siyaset', place: null, headline: '"Bugün seçim olsa" anketinde son sonuçlar', captions: 'Ankete göre A Partisi yüzde 32,4, B Partisi yüzde 29,1, C Partisi yüzde 11,8 oy aldı. Kararsızların oranı yüzde 14,2 oldu.' },
  'siyaset:oylama': { category: 'Siyaset', place: 'Ankara', headline: 'Kanun teklifi 312 kabul oyuyla yasalaştı', captions: 'Teklif 312 kabul, 198 ret oyuyla yasalaştı. Oylamaya 510 milletvekili katıldı.' },
  'siyaset:yerel': { category: 'Siyaset', place: 'Çankaya, Ankara', headline: 'Belediye meclisinde imar planı oy birliğiyle kabul edildi', captions: 'Büyükşehir Belediye Başkanı, “Toplu taşımada öğrenci bileti zamlanmayacak” dedi. Yeni park alanı 12 dönüme çıkıyor. Metro hattı çalışmaları sürüyor.' },
  'siyaset:yorum': { category: 'Siyaset', place: null, headline: 'Erken seçim tartışması kimin işine yarar?', captions: 'Seçim barajı yüzde 7’den yüzde 5’e iniyor. Küçük partilerin ittifak ihtiyacı azalıyor. Seçim güvenliğinde yeni kurallar var.' },
  'siyaset:surec': { category: 'Siyaset', place: null, headline: 'Anayasa değişikliği takvimi belli oldu', captions: "Teklif 3 Kasım'da Meclis'e sunuldu. 18 Kasım'da komisyonda kabul edildi. 10 Aralık'ta Genel Kurul'da ilk tur oylaması yapıldı. 24 Aralık'ta ikinci tur oylaması bekleniyor." },
  'magazin:sanatci': { category: 'Magazin', place: null, headline: 'Ünlü şarkıcı yeni albümünün tarihini açıkladı', captions: 'Şarkıcı, yeni albümünün 20 Ocak’ta yayımlanacağını duyurdu. Albümde 12 şarkı yer alıyor.' },
  'magazin:hastalik': { category: 'Magazin', place: null, headline: 'Usta sanatçı yoğun bakımda tedavi altına alındı', captions: 'Ailesinden yapılan açıklamada sanatçının durumunun stabil olduğu belirtildi.' },
  'magazin:vefat': { category: 'Magazin', place: null, headline: 'Türk sinemasının usta oyuncusu hayatını kaybetti', captions: 'Usta oyuncu 78 yaşında hayatını kaybetti. Sanatçı yarın toprağa verilecek.' },
  'magazin:sinema': { category: 'Magazin', place: null, headline: '“Son Durak” 12 Aralık’ta vizyona giriyor', captions: 'Hafta sonu gişesinde Son Durak 214 bin izleyici, Kuzey Işığı 188 bin izleyici, Komşu Kızı 96 bin izleyici topladı. Film festivalden ödülle döndü.' },
  'magazin:dizi': { category: 'Magazin', place: null, headline: 'Sevilen dizide sezon finali öncesi sürpriz ayrılık', captions: 'Dizinin 24. bölümü 16 Aralık Salı akşamı 20.00 - 22.30 saatleri arasında yayınlanacak.' },
  'magazin:konser': { category: 'Magazin', place: 'İstanbul', headline: 'Grubun İstanbul konserinin biletleri 10 dakikada tükendi', captions: 'Konser 18 Ocak Cumartesi günü 21.00 - 23.30 arasında Harbiye Açıkhava’da yapılacak.' },
  'magazin:etkinlik': { category: 'Magazin', place: 'İstanbul', headline: 'Yılbaşı galası ünlü isimleri bir araya getirdi', captions: 'Gala 21 Aralık Pazar günü 20.00 - 23.00 arasında Zorlu PSM’de yapıldı. Davetli listesi açıklandı.' },
  'magazin:influencer': { category: 'Magazin', place: null, headline: 'Ünlü içerik üreticisi kendi markasını kurdu', captions: 'İçerik üreticisi takipçilerine “Yeni projemi sonunda sizinle paylaşabiliyorum” dedi. Paylaşım 312 bin beğeni aldı.' },
  'dunya:dunya': { category: 'Dünya', place: null, headline: 'Ateşkes görüşmelerinin ikinci turu Cenevre’de başladı', captions: 'Taraflar insani koridor konusunda uzlaştı. Sel felaketinde 148 kişi hayatını kaybetti, 32 bin kişi tahliye edildi, 1,2 milyon kişi etkilendi. Görüşmeler yarın sürecek.' },
  'dunya:sondakika': { category: 'Dünya', place: null, headline: "Fransa'da hükümet güven oylamasını kaybetti", captions: "Oylama saat 16.44'te sonuçlandı. Başbakan istifasını cumhurbaşkanına sunacak." },
  'dunya:turkiye': { category: 'Dünya', place: null, headline: "ABD'nin yeni gümrük kararı Türkiye'yi nasıl etkiler?", captions: 'Çelik ihracatına yüzde 25 ek vergi geliyor. Otomotiv yan sanayi risk altında. Tekstilde rekabet artacak. Karar ocakta yürürlüğe girecek.' },
  'dunya:diplomasi': { category: 'Dünya', place: null, headline: 'Türkiye-AB yüksek düzeyli diyaloğu yeniden başladı', captions: 'BM Genel Sekreteri, “Bölgedeki çatışmanın diplomatik yollarla sona ermesi için tüm taraflarla görüşüyoruz” dedi.' },
  'dunya:kriz': { category: 'Dünya', place: null, headline: 'Seçim krizinde son 48 saat', captions: "Sonuçlar 8 Aralık'ta açıklandı. Muhalefet 9 Aralık'ta itiraz etti. 10 Aralık'ta yeniden sayım kararı verildi. Başkentte protestolar sürüyor." },
  'dunya:bolge': { category: 'Dünya', place: 'Hatay', headline: 'Sınır hattında gerginlik: 3 köy boşaltıldı', captions: 'Gerginlik Hatay sınırına 40 kilometre mesafede yaşanıyor. Bölgede güvenlik önlemleri artırıldı.' },
  'dunya:hafif': { category: 'Dünya', place: null, headline: "Paris'te müzeler gece de açık kalacak", captions: 'Uygulama ocak ayı boyunca sürecek. Müzeler hafta sonu gece yarısına kadar açık olacak.' },
  'saglik:uzman': { category: 'Sağlık', place: null, headline: 'Grip mevsiminde uzmanlardan aşı çağrısı', captions: 'Doç. Dr. Elif Kara, “Grip mevsiminde en etkili korunma yolu aşı ve el hijyenidir” dedi.' },
  'saglik:hastalik': { category: 'Sağlık', place: null, headline: 'Grip ile soğuk algınlığı nasıl ayırt edilir?', captions: 'Ani başlayan yüksek ateş görülür. Kas ve eklem ağrısı olur. Halsizlik bir hafta sürebilir. Burun akıntısı daha hafiftir.' },
  'saglik:salgin': { category: 'Sağlık', place: null, headline: 'Haftalık grip başvurusu 48.200’e çıktı', captions: 'Grip başvuruları geçen haftaya göre yüzde 22,4 arttı. Haftalık başvuru 48.200 oldu.' },
  'saglik:ilac': { category: 'Sağlık', place: null, headline: 'Bir öksürük şurubunun iki serisi toplatılıyor', captions: 'Bakanlık şurubun iki serisi için geri çağırma kararı aldı. Ürün tüm eczanelerden toplatılıyor.' },
  'saglik:hizmet': { category: 'Sağlık', place: 'Van', headline: "Van'a 600 yataklı yeni hastane", captions: 'Akşam polikliniği 15 Aralık Pazartesi günü 17.00 - 22.00 arasında hizmete girecek. Hastane Van merkezde yapılıyor.' },
  'saglik:genel': { category: 'Sağlık', place: null, headline: 'Aile hekimlerinde ücretsiz grip aşısı başladı', captions: '65 yaş üstü ve kronik hastalar öncelikli. Uzmanlar günde 2,5 litre su, 7 saat uyku, 30 dakika yürüyüş öneriyor.' },
  'saglik:asi': { category: 'Sağlık', place: null, headline: 'Bebeklerde aşı takvimi güncellendi', captions: 'Doğumda Hepatit B aşısı yapılıyor. 2. ayda karma aşı uygulanıyor. 6. ayda Hepatit B tekrarlanıyor.' },
  'saglik:hassas': { category: 'Sağlık', place: null, headline: 'Organ bağışıyla üç kişiye umut oldu', captions: 'Ailesinin kararıyla bağışlanan organlar üç hastaya nakledildi.' },
  'egitim:sinav': { category: 'Eğitim', place: null, headline: "YKS 19 Haziran'da yapılacak", captions: 'ÖSYM sınav takvimini açıkladı. YKS 19 Haziran Cumartesi günü yapılacak. Isparta 61,4 puan, Burdur 60,9 puan, Eskişehir 60,2 puan ile başarı sıralamasında ilk üçte.' },
  'egitim:sonuc': { category: 'Eğitim', place: null, headline: 'LGS sonuçları açıklandı: 412 öğrenci tam puan aldı', captions: 'Sınava 1.032.481 öğrenci girdi. 412 öğrenci tam puan aldı. Isparta 61,4 puan, Burdur 60,9 puan, Eskişehir 60,2 puan ile ilk üçte.' },
  'egitim:tatil': { category: 'Eğitim', place: 'Van', headline: 'Kar yağışı nedeniyle 12 ilde okullar tatil edildi', captions: 'Van, Erzurum, Kars, Ağrı, Muş ve Bitlis’te okullar yarın tatil.' },
  'egitim:tercih': { category: 'Eğitim', place: null, headline: 'YKS tercih süreci adım adım', captions: "Sonuçlar 18 Temmuz'da açıklanacak. Tercihler 24 Temmuz'da başlayacak. Tercih süreci 2 Ağustos'ta sona erecek. Yerleştirme sonuçları 14 Ağustos'ta duyurulacak." },
  'egitim:burs': { category: 'Eğitim', place: null, headline: 'KYK burs ve kredi miktarları açıklandı', captions: 'Lisans öğrencileri için aylık burs ₺3.000 oldu. Yüksek lisans için ₺6.000, doktora için ₺9.000 ödenecek.' },
  'egitim:takvim': { category: 'Eğitim', place: null, headline: "Yarıyıl tatili 16 Ocak'ta başlıyor", captions: 'Karneler 16 Ocak Cuma günü verilecek. Okullar 2 Şubat’ta açılacak.' },
  'egitim:genel': { category: 'Eğitim', place: null, headline: 'Öğretmen ataması için takvim belli oldu', captions: 'Millî Eğitim Bakanı, “Yeni müfredatla ezber yerine beceri odaklı bir sisteme geçiyoruz” dedi. 20 bin sözleşmeli öğretmen Şubat’ta atanacak. Sınav tek oturuma iniyor. Yabancı dil zorunlu hale geliyor.' },
  'egitim:kayit': { category: 'Eğitim', place: null, headline: 'Okul öncesi kayıtları başladı', captions: 'Kayıtlar 12 Ocak Pazartesi günü başladı. Başvurular 09.00 - 17.00 saatleri arasında okullarda alınıyor.' },
  'trafik:yol': { category: 'Trafik', place: 'Erzurum', headline: 'Kar nedeniyle 4 kara yolu ulaşıma kapandı', captions: 'Erzurum, Kars, Ardahan ve Ağrı’da yollar kapandı. Ağır tonajlı araçlara geçiş izni yok.' },
  'trafik:akaryakit': { category: 'Trafik', place: 'İstanbul', headline: 'Benzine gece yarısı zam geldi', captions: 'Benzin 47,05 lira, motorin 45,80 lira, LPG 24,10 lira oldu. Benzinin litre fiyatı yüzde 2 arttı.' },
  'trafik:ucret': { category: 'Trafik', place: 'İstanbul', headline: '2027 köprü ve otoyol ücretleri açıklandı', captions: '15 Temmuz Şehitler Köprüsü ₺59, Fatih Sultan Mehmet ₺59, Osmangazi Köprüsü ₺995 oldu.' },
  'trafik:yogunluk': { category: 'Trafik', place: 'İstanbul', headline: "İstanbul'da akşam trafiği yüzde 78'e çıktı", captions: 'Trafik yoğunluğu yüzde 78 oldu. Bayram tatilinin ilk gününde 1,4 milyon araç İstanbul’dan çıktı.' },
  'trafik:hava': { category: 'Trafik', place: null, headline: 'Sis nedeniyle seferler iptal edildi', captions: "Saat 07.15'teki İstanbul-Erzurum seferi iptal edildi. 08.40'taki Ankara-Kars uçuşu yapılamadı. 09.05'teki İzmir-Van seferi ertelendi." },
  'trafik:rota': { category: 'Trafik', place: 'İstanbul', headline: 'Kapanan yol için alternatif güzergâh', captions: 'Sürücüler Bostancı’dan Ümraniye’ye alternatif güzergâhı kullanabilir. Tahmini süre 25 dakika.' },
  'trafik:toplu': { category: 'Trafik', place: 'İstanbul', headline: 'Yılbaşı gecesi metro sabaha kadar açık', captions: 'Metro 31 Aralık Çarşamba gecesi 20.00 - 06.00 arasında ücretsiz hizmet verecek. M1, M2, M4 ve Marmaray hatları açık olacak.' },
  'trafik:canli': { category: 'Trafik', place: 'Gebze, Kocaeli', headline: 'Bayram dönüşü trafiğinde son durum', captions: 'TEM Otoyolu Kocaeli geçişinde yoğunluk sürüyor. Muhabirimiz canlı bağlantıyla aktarıyor.' },
  'trafik:genel': { category: 'Trafik', place: 'İstanbul', headline: 'Sabah trafiğinde kaza: E-5 tek şeride düştü', captions: 'E-5 Avcılar yoğun. 15 Temmuz Köprüsü akıcı. TEM Mahmutbey yoğun. Kış lastiği takılı mı kontrol edin.' },
  'mevzuat:resmi': { category: 'Resmî Gazete', place: null, headline: 'Kira artışında yeni dönem', captions: 'Düzenleme 10 Aralık Çarşamba günü Resmî Gazete’de yayımlandı. Yeni kurallar konut ve iş yeri kiralarını kapsıyor. 1 Ocak’ta yürürlüğe girecek.' },
  'mevzuat:hesap': { category: 'Resmî Gazete', place: null, headline: "Emekli maaşınız Ocak'ta ne kadar olacak?", captions: 'Mevcut maaş ₺14.470. Zam oranı yüzde 16,7. Yeni maaş ₺16.887 olacak.' },
  'mevzuat:maas': { category: 'Resmî Gazete', place: null, headline: '2027 asgari ücreti açıklandı', captions: 'Net asgari ücret ₺26.450 oldu. 2026’da ₺22.104 idi. Artış yüzde 19,7.' },
  'mevzuat:harc': { category: 'Resmî Gazete', place: null, headline: "2027'de harç ve cezalar ne kadar?", captions: 'Pasaport harcı ₺6.235, ehliyet harcı ₺4.512, hız cezası ₺2.167 oldu.' },
  'mevzuat:yururluk': { category: 'Resmî Gazete', place: null, headline: 'Elektronik tebligat zorunlu hale geliyor', captions: "Düzenleme 1 Ocak'ta yürürlüğe girecek. Tüm şirketler e-tebligat adresi almak zorunda." },
  'mevzuat:genel': { category: 'Resmî Gazete', place: null, headline: 'Yeni yönetmelikle site aidatlarına sınır geldi', captions: 'Hazine ve Maliye Bakanı, “Düzenleme ile vergi yükü çalışanlardan büyük servete kayacak” dedi. Hız cezası yüzde 50 arttı. Ehliyete el koyma süresi uzadı. 8,2 milyon vatandaş, ₺340 milyar borç, yüzde 30 faiz indirimi kapsamda.' },
  'mevzuat:surec': { category: 'Resmî Gazete', place: null, headline: 'Vergi paketi adım adım', captions: "Teklif 4 Kasım'da Meclis'e sunuldu. 20 Kasım'da komisyonda kabul edildi. 5 Aralık'ta Genel Kurul'da kabul edildi. 10 Aralık'ta Resmî Gazete'de yayımlandı." },
  'is:genel': { category: 'İş dünyası', place: 'Kocaeli', headline: 'Otomotiv devi Kocaeli’ye yeni fabrika kuruyor', captions: 'Şirket CEO’su, “Türkiye bizim için ihracat üssü olmaya devam edecek” dedi. Yatırım tutarı 1,2 milyar dolar. Fabrikada 3 bin kişi çalışacak. Üretim 2028’de başlayacak.' },
  'is:bilanco': { category: 'İş dünyası', place: null, headline: 'Havacılık şirketi yılın ilk 9 ayında rekor kâr açıkladı', captions: 'Şirketin net kârı 48,6 milyar TL oldu. Ciro yüzde 22 arttı. Yolcu sayısı 72 milyon kişiye ulaştı.' },
  'is:ihracat': { category: 'İş dünyası', place: null, headline: 'Kasım ayında ihracat rekor kırdı', captions: 'Otomotiv ihracatı 3,4 milyar dolar, kimya ihracatı 2,9 milyar dolar, hazır giyim ihracatı 1,8 milyar dolar oldu. Toplam ihracat yüzde 8 arttı.' },
  'is:sektor': { category: 'İş dünyası', place: null, headline: 'Sektörlerde kasım tablosu', captions: 'Otomotiv sektörü yüzde 12,4 büyüdü. Tekstil sektörü yüzde 3,1 küçüldü. Enerji sektörü yüzde 6,8 büyüdü. İnşaat sektörü yüzde 1,2 küçüldü.' },
  'is:istihdam': { category: 'İş dünyası', place: null, headline: 'İşsizlik oranı yüzde 8,6’ya geriledi', captions: 'İşsizlik oranı yüzde 8,6 oldu. İstihdam edilen kişi sayısı 32 milyon kişiye ulaştı. Genç işsizliği yüzde 15,2 oldu.' },
  'is:fuar': { category: 'İş dünyası', place: 'İstanbul', headline: 'Uluslararası mobilya fuarı kapılarını açıyor', captions: 'Fuar 20 Ocak Salı günü 10.00 - 19.00 saatleri arasında Tüyap’ta ziyaret edilebilecek. 800 firma katılıyor.' },
  'gastronomi:tarif': { category: 'Gastronomi', place: null, headline: 'Kış akşamlarının vazgeçilmezi: Ezogelin çorbası tarifi', captions: 'Bir su bardağı kırmızı mercimek hazırlayın. Yarım su bardağı bulguru yıkayın. Bir soğanı tereyağında kavurun. Bir kaşık salça ve nane ekleyin. 25 dakika kısık ateşte pişirin.' },
  'gastronomi:sure': { category: 'Gastronomi', place: null, headline: 'Fırında tavuk 45 dakikada hazır', captions: 'Tavukları 200 derece fırında 45 dakika pişirin. Son 10 dakika üst ızgarayı açın.' },
  'gastronomi:beslenme': { category: 'Gastronomi', place: null, headline: 'Bir kase mercimek çorbasının besin değeri', captions: 'Bir kase çorba 180 kalori, 12 gram protein, 6 gram lif içeriyor. Demir ihtiyacının yüzde 20’sini karşılıyor.' },
  'gastronomi:yoresel': { category: 'Gastronomi', place: 'Gaziantep', headline: 'Antep baklavası dünya sofralarında', captions: 'Coğrafi işaretli baklava 40 ülkeye ihraç ediliyor. Üreticiler yılbaşı siparişlerine yetişmeye çalışıyor.' },
  'gastronomi:restoran': { category: 'Gastronomi', place: 'İzmir', headline: 'İzmir’deki balık lokantası 9,2 puan aldı', captions: 'Rehber jürisi lokantaya 9,2 puan verdi. Lokanta 30 yıldır aynı ailenin işletmesinde.' },
  'gastronomi:sef': { category: 'Gastronomi', place: null, headline: 'Ünlü şeften yerel ürün çağrısı', captions: 'Şef Murat Ay, “Mevsiminde ve yakından gelen ürün her zaman daha lezzetlidir” dedi.' },
  'gastronomi:menu': { category: 'Gastronomi', place: 'Ankara', headline: 'Esnaf lokantasında kış menüsü', captions: 'Kuru fasulye 180 TL, pilav 90 TL, cacık 70 TL, sütlaç 110 TL oldu.' },
  'gastronomi:plan': { category: 'Gastronomi', place: null, headline: 'Diyetisyenden haftalık kış menüsü', captions: 'Pazartesi mercimek çorbası ve bulgur pilavı. Salı fırında sebze. Çarşamba ızgara balık. Perşembe nohut yemeği.' },
  'astroloji:genel': { category: 'Astroloji', place: null, headline: 'Günlük burç yorumu', captions: 'Bugün iş hayatınızda yeni bir fırsat kapınızı çalabilir. Maddi konularda acele kararlardan kaçının. Akşam saatlerinde sevdiklerinizle vakit geçirmek iyi gelecek.' },
  'hizmet:eczane': { category: 'Duyuru', place: 'Eskişehir', headline: 'Eskişehir’de bugün nöbetçi eczaneler', captions: 'Nöbet 10 Aralık Çarşamba günü 19.00 - 09.00 saatleri arasında sürecek. Odunpazarı ve Tepebaşı’nda 12 eczane nöbetçi.' },
  'hizmet:kesinti': { category: 'Duyuru', place: 'Bursa', headline: 'Bursa’da yarın planlı su kesintisi', captions: 'Kesinti 11 Aralık Perşembe günü 09.00 - 17.00 saatleri arasında yapılacak. Nilüfer ve Osmangazi’de 14 mahalle etkilenecek.' },
  'hizmet:vefat': { category: 'Duyuru', place: null, headline: 'Emekli öğretmen Ayşe Demir vefat etti', captions: 'Cenazesi yarın öğle namazının ardından toprağa verilecek. Ailesine başsağlığı diliyoruz.' },
  'hizmet:hal': { category: 'Duyuru', place: 'Antalya', headline: 'Antalya halinde günün fiyatları', captions: 'Domates 28 TL, biber 35 TL, patlıcan 30 TL, salatalık 22 TL oldu.' },
  'hizmet:pazar': { category: 'Duyuru', place: 'İzmir', headline: 'Semt pazarında bu hafta fiyatlar', captions: 'Mandalina 25 TL, portakal 20 TL, ıspanak 40 TL, pırasa 30 TL oldu.' },
  'hizmet:belediye': { category: 'Duyuru', place: 'Konya', headline: 'Belediye hizmet saatleri değişti', captions: 'Vezne 08.00’de açılıyor. Zabıta 7/24 hizmet veriyor. Çağrı merkezi hafta sonu da açık. Mezarlık hizmetleri 17.00’ye kadar.' },
  'hizmet:ulasim': { category: 'Duyuru', place: 'Samsun', headline: 'Kampüs otobüslerinde yeni sefer saatleri', captions: "Saat 07.30'daki sefer Atakum'dan kalkıyor. 08.15'teki sefer merkezden kalkıyor. 09.00'daki sefer doğrudan kampüse gidiyor." },
  'hizmet:etkinlik': { category: 'Duyuru', place: 'Kayseri', headline: 'Çocuklara ücretsiz kış atölyesi', captions: 'Atölye 20 Aralık Cumartesi günü 10.00 - 13.00 arasında kültür merkezinde yapılacak.' },
  'hizmet:bilgi': { category: 'Duyuru', place: null, headline: 'Bu numaraları telefonunuza kaydedin', captions: 'Acil çağrı için 112 arayın. Doğalgaz arızası için 187 arayın. Elektrik arızası için 186 arayın. Su arızası için 185 arayın.' },
  'teknoloji:urun': { category: 'Teknoloji', place: null, headline: '“Nova X” akıllı telefon Türkiye’de satışa çıktı', captions: 'Nova X 64.999 TL, Nova X Pro 79.999 TL, Nova X Mini 49.999 TL fiyatla satılıyor. Telefon 5 bin mAh pile sahip.' },
  'teknoloji:uygulama': { category: 'Teknoloji', place: null, headline: 'Mesajlaşma uygulamasına yeni güncelleme', captions: 'Mesajlar artık düzenlenebiliyor. Sesli mesajlar yazıya çevriliyor. Grup sınırı 2 bin kişiye çıktı. Karanlık mod yenilendi.' },
  'teknoloji:gokyuzu': { category: 'Bilim', place: null, headline: 'Yılın son meteor yağmuru 14 Aralık’ta', captions: 'Meteor yağmuru 14 Aralık Pazar gecesi 22.00 - 04.00 saatleri arasında izlenebilecek. Saatte 120 meteor görülmesi bekleniyor.' },
  'teknoloji:yapayzeka': { category: 'Teknoloji', place: null, headline: 'Yapay zekâ ile hastalık teşhisi yüzde 30 hızlandı', captions: 'Prof. Dr. Selin Kaya, “Yapay zekâ doktorun yerini almıyor, ona zaman kazandırıyor” dedi. Çalışma 12 hastanede yapıldı.' },
  'teknoloji:genel': { category: 'Teknoloji', place: null, headline: 'Türkiye’de internet kullanımı rekor kırdı', captions: 'İnternet kullanıcı sayısı 74 milyon kişiye ulaştı. Mobil veri kullanımı yüzde 28 arttı. Fiber abone sayısı 6,2 milyon abone oldu.' },
  'teknoloji:guvenlik': { category: 'Teknoloji', place: null, headline: 'Sahte kargo mesajlarına dikkat', captions: 'Dolandırıcılar sahte kargo bağlantısıyla kart bilgisi topluyor. Bağlantılara tıklamayın. Şüpheli mesajları bildirin.' },
  'teknoloji:rehber': { category: 'Teknoloji', place: null, headline: 'Telefonunuzun pil ömrünü uzatmanın yolları', captions: 'Ekran parlaklığını azaltın. Arka plan yenilemeyi kapatın. Pili yüzde 20’nin altına düşürmeyin. Orijinal şarj aleti kullanın.' },
  'oyun:oyun': { category: 'Oyun', place: null, headline: '“Gölge Diyarı” bugün çıktı', captions: 'En çok oynanan oyunlarda Gölge Diyarı yüzde 18, Kale Savaşları yüzde 14, Uzay Yolu yüzde 9 pay aldı. Oyun 1.299 TL fiyatla satışta.' },
  'oyun:inceleme': { category: 'Oyun', place: null, headline: '“Gölge Diyarı” incelemesi: 9,1 puan', captions: 'Oyun eleştirmenlerden 9,1 puan aldı. Hikâye ve müzikler övgü topladı.' },
  'oyun:espor': { category: 'E-spor', place: null, headline: 'Kartal Esports, Fırtına Gaming ile 2-1 kazandı', captions: 'Final 20 Aralık’ta oynanacak. Kartal Esports 2-1 galip geldi. Ödül havuzu 2 milyon TL.' },
  'oyun:yayin': { category: 'Oyun', place: null, headline: 'Türk yayıncı izleyici rekoru kırdı', captions: 'Yayın 412 bin izleyici ile Türkiye rekoru kırdı. Yayın 9 saat sürdü.' },
  'kultur:tiyatro': { category: 'Kültür', place: 'İstanbul', headline: '“Kuyu” oyunu yeni sezonda sahnede', captions: 'Oyun 18 Aralık Perşembe günü 20.30 - 22.30 arasında Harbiye Muhsin Ertuğrul Sahnesi’nde.' },
  'kultur:sergi': { category: 'Kültür', place: 'Ankara', headline: 'Genç ressamların sergisi açıldı', captions: 'Sergi 30 Ocak’a kadar ziyaret edilebilecek. 40 eser yer alıyor.' },
  'kultur:kitap': { category: 'Kültür', place: null, headline: 'Haftanın çok satan kitapları', captions: 'Listede Uzak Kıyılar 12 bin adet, Kayıp Harita 9 bin adet, Sessiz Ev 7 bin adet ile ilk üçte. Yazar imza gününe katılacak.' },
  'kultur:muze': { category: 'Kültür', place: 'İstanbul', headline: 'Müze yılbaşında ücretsiz', captions: 'Müze 1 Ocak Perşembe günü 09.00 - 19.00 arasında ücretsiz ziyaret edilebilecek.' },
  'kultur:festival': { category: 'Kültür', place: 'Eskişehir', headline: 'Kış festivali başlıyor', captions: 'Festival 23 Ocak Cuma günü 11.00 - 22.00 arasında Odunpazarı’nda başlayacak.' },
  'kultur:soylesi': { category: 'Kültür', place: null, headline: 'Usta yazarla yeni romanı üzerine', captions: 'Yazar, “Her roman, yazılmamış bir mektubun cevabıdır” dedi.' },
  'kultur:sahne': { category: 'Kültür', place: 'Ankara', headline: 'Kuğu Gölü balesi yeniden sahnede', captions: 'Bale 27 Aralık Cumartesi günü 20.00 - 22.15 arasında Opera Sahnesi’nde.' },
  'ozelgun:ramazan': { category: 'Din', place: 'İstanbul', headline: 'Ramazan ayı 18 Şubat’ta başlıyor', captions: 'İmsak 06.21, güneş 07.48, öğle 13.21, iftar 18.45 oldu. Fitre 240 TL olarak belirlendi.' },
  'ozelgun:tatil': { category: 'Din', place: null, headline: 'Bayram tatili 9 gün oldu', captions: 'Bayram tatili 9 gün oldu. Tatil 20 Mart’ta başlıyor. 28 Mart’ta sona eriyor.' },
  'ozelgun:kandil': { category: 'Din', place: null, headline: 'Regaip Kandili idrak ediliyor', captions: 'Camilerde kandil programları düzenleniyor. Gece boyunca ibadet edilecek.' },
  'ozelgun:bayram': { category: 'Din', place: null, headline: 'Bayram mesajı yayımlandı', captions: 'Diyanet İşleri Başkanı, “Bayramın birlik ve kardeşliğe vesile olmasını diliyorum” dedi.' },
  'ozelgun:etkinlik': { category: 'Din', place: 'Konya', headline: 'Ramazan etkinlikleri başlıyor', captions: 'Etkinlikler 20 Şubat Cuma günü 20.00 - 23.00 arasında Mevlana Meydanı’nda.' },
  'otomotiv:tanitim': { category: 'Otomobil', place: null, headline: 'Yeni elektrikli SUV Türkiye’de tanıtıldı', captions: 'Aracın menzili yüzde 15 arttı. Model 2.150.000 TL’den başlıyor.' },
  'otomotiv:fiyat': { category: 'Otomobil', place: null, headline: 'Aralık ayı otomobil fiyat listesi', captions: 'Kompakt sedan 1.450.000 TL, hatchback 1.280.000 TL, SUV 1.890.000 TL oldu.' },
  'otomotiv:satis': { category: 'Otomobil', place: null, headline: 'Kasımda otomobil satışları arttı', captions: 'Binek otomobil satışı 92 bin adet, hafif ticari satışı 24 bin adet, elektrikli otomobil satışı 11 bin adet oldu. En çok satan Mavi Ok 6,2 bin adet, Kuzey 5,1 bin adet sattı.' },
  'otomotiv:vergi': { category: 'Otomobil', place: null, headline: 'Yeni ÖTV düzenlemesi araç fiyatlarını nasıl etkiler?', captions: 'Vergisiz fiyat 900.000 TL. ÖTV oranı yüzde 60. Satış fiyatı 1.620.000 TL olacak.' },
  'otomotiv:elektrikli': { category: 'Otomobil', place: null, headline: 'Elektrikli araçta şarj süresi yüzde 80’e indi', captions: 'Batarya 20 dakikada yüzde 80 doluyor. Menzil 520 km.' },
  'otomotiv:inceleme': { category: 'Otomobil', place: null, headline: 'Test sürüşü: Yeni hibrit sedan', captions: 'Yakıt tüketimi 4,2 litre. Bagaj hacmi 480 litre. 0-100 hızlanması 8,1 saniye.' },
  'emlak:kira': { category: 'Emlak', place: null, headline: 'Ocak ayı kira artışı ne kadar olacak?', captions: 'Mevcut kira 15.000 TL. Artış oranı yüzde 33,4. Yeni kira 20.010 TL olacak.' },
  'emlak:satis': { category: 'Emlak', place: 'İstanbul', headline: 'Konut satışları kasımda yüzde 12 arttı', captions: 'İstanbul’da 21 bin konut, Ankara’da 12 bin konut, İzmir’de 7 bin konut satıldı.' },
  'emlak:fiyat': { category: 'Emlak', place: null, headline: 'En pahalı metrekare fiyatları', captions: 'İstanbul 58.400 TL, Muğla 52.100 TL, Antalya 41.300 TL, İzmir 39.800 TL oldu.' },
  'emlak:kredi': { category: 'Emlak', place: null, headline: 'Konut kredisi faizi yüzde 2,89’a indi', captions: 'Kamu bankaları konut kredisi faizini yüzde 2,89’a indirdi. Vade 120 ay.' },
  'emlak:toki': { category: 'Emlak', place: 'Kayseri', headline: 'TOKİ kurası çekiliyor', captions: 'Kura 15 Ocak Perşembe günü 10.00 - 16.00 arasında noter huzurunda çekilecek.' },
  'emlak:bilgi': { category: 'Emlak', place: null, headline: 'Kiracıların bilmesi gereken haklar', captions: 'Kira artışı TÜFE’yi geçemez. Ev sahibi 10 yıl dolmadan sözleşmeyi bitiremez. Depozito üç kirayı aşamaz.' },
  'tarim:hasat': { category: 'Tarım', place: 'Rize', headline: 'Çay hasadında rekor rekolte', captions: 'Bu yıl 1,4 milyon ton yaş çay toplandı. Üretici fiyatı 27 TL oldu.' },
  'tarim:fiyat': { category: 'Tarım', place: 'Antalya', headline: 'Domates tarlada 12, markette 45 lira', captions: 'Üretici fiyatı 12 TL, market fiyatı 45 TL. Aradaki fark yüzde 275.' },
  'tarim:su': { category: 'Tarım', place: 'İzmir', headline: 'Barajlarda doluluk yüzde 24’e düştü', captions: 'Barajlarda doluluk oranı yüzde 24 oldu. Geçen yıl yüzde 41’di.' },
  'tarim:kuraklik': { category: 'Tarım', place: 'Konya', headline: 'Konya Ovası’nda kuraklık uyarısı', captions: 'Konya, Karaman ve Aksaray’da kuraklık uyarısı yapıldı.' },
  'tarim:destek': { category: 'Tarım', place: null, headline: 'Çiftçiye destek ödemeleri hesaplara yatıyor', captions: 'Ödemeler 22 Aralık Pazartesi günü hesaplara yatırılacak. Toplam 4,2 milyar TL ödenecek.' },
  'tarim:borsa': { category: 'Tarım', place: 'Konya', headline: 'Ticaret borsasında günün fiyatları', captions: 'Buğday 11,20 TL, arpa 9,80 TL, mısır 10,40 TL oldu.' },
  'tarim:uretim': { category: 'Tarım', place: null, headline: 'Fındık rekoltesi açıklandı', captions: 'Ordu’da 180 bin ton, Giresun’da 95 bin ton, Samsun’da 72 bin ton fındık üretildi.' },
  'tarim:yasam': { category: 'Tarım', place: 'Çanakkale', headline: '82 yaşındaki çiftçi hâlâ tarlada', captions: 'Hasan dede 60 yıldır zeytin topluyor.' },
  'hayvan:hikaye': { category: 'Yaşam', place: 'Trabzon', headline: 'Sokak köpeği her sabah öğrencileri okula uğurluyor', captions: 'Köpek 3 yıldır okul kapısında bekliyor. Öğrenciler ona Boncuk adını verdi.' },
  'hayvan:kayip': { category: 'Yaşam', place: 'Ankara', headline: 'Kayıp kedi aranıyor', captions: 'Kedi 8 Aralık Pazartesi günü Çankaya’da kayboldu. Bulanların aramasını rica ediyoruz.' },
  'hayvan:sahiplendirme': { category: 'Yaşam', place: 'İzmir', headline: 'Pamuk yuva arıyor', captions: '2 yaşındaki Pamuk barınakta yeni ailesini bekliyor.' },
  'hayvan:iyi': { category: 'Yaşam', place: null, headline: 'Yaralı kartal tedavi edilip doğaya salındı', captions: 'Kartal 3 ay süren tedavinin ardından özgürlüğüne kavuştu.' },
  'hayvan:bakim': { category: 'Yaşam', place: null, headline: 'Kışın evcil hayvanlar için öneriler', captions: 'Sokak çıkışlarını kısaltın. Patileri tuzdan koruyun. Su kabını donmaktan koruyun. Aşıları aksatmayın.' },
  'hayvan:barinak': { category: 'Yaşam', place: 'Bursa', headline: 'Barınakta yılın bilançosu', captions: 'Bu yıl 1.240 hayvan sahiplendirildi. 3.800 hayvan kısırlaştırıldı. 620 hayvan tedavi edildi.' },
  'hayvan:kurtarma': { category: 'Yaşam', place: 'Muğla', headline: 'Kuyuya düşen yavru köpek kurtarıldı', captions: "Saat 09.10'da ihbar geldi. 09.40'ta ekipler bölgeye ulaştı. 11.25'te yavru köpek kurtarıldı." },
  'hayvan:doga': { category: 'Yaşam', place: 'Van', headline: 'Van Gölü’nde flamingolar görüntülendi', captions: 'Göç yolundaki flamingolar göl kıyısında dinleniyor.' },
  'teyit:yanlis': { category: 'Teyit', place: null, headline: 'İddia: Okullar ocakta 1 ay kapanacak', captions: 'Sosyal medyada yayılan iddia gerçeği yansıtmıyor. Bakanlıktan böyle bir karar açıklanmadı.' },
  'teyit:dogru': { category: 'Teyit', place: null, headline: 'İddia: Köprü geçişleri ocakta zamlanıyor', captions: 'İddia doğru. Yeni ücretler Resmî Gazete’de yayımlandı.' },
  'teyit:yaniltici': { category: 'Teyit', place: null, headline: 'Selin görüntüsü bu yıla ait değil', captions: 'Paylaşılan video 2019’da çekildi. Görüntü bağlamından koparılarak yayıldı.' },
  'teyit:yontem': { category: 'Teyit', place: null, headline: 'İddiayı nasıl doğruladık?', captions: 'Görseli tersine arama ile taradık. Resmî kurumun açıklamasına baktık. Yerel muhabirimize sorduk. Video meta verisini inceledik.' },
  'teyit:ozet': { category: 'Teyit', place: null, headline: 'Haftanın iddiaları', captions: 'Okulların kapanacağı iddiası yanlış. Köprü zammı iddiası doğru. Sel videosu iddiası yanıltıcı.' },
  'ortak:genel': { category: 'Gündem', place: null, headline: 'Günün özeti: 10 Aralık', captions: 'Asgari ücret açıklandı. Kar yağışı 12 ilde okulları tatil ettirdi. Borsa günü yükselişle tamamladı. Milli takım finale yükseldi.' },
  'ortak:olay': { category: 'Gündem', place: null, headline: 'Köprü projesinde süreç', captions: "Proje 3 Mart'ta açıklandı. 12 Haziran'da ihale yapıldı. 1 Eylül'de temel atıldı. 10 Aralık'ta ilk ayak tamamlandı." },
  'ortak:tarih': { category: 'Gündem', place: null, headline: 'Tarihte bugün: 10 Aralık 1948', captions: 'İnsan Hakları Evrensel Beyannamesi kabul edildi.' },
  'ortak:okuyucu': { category: 'Gündem', place: 'Rize', headline: 'Okuyucumuz sel anını görüntüledi', captions: 'Okuyucumuz Ali Yılmaz, “Su bir anda yolu kapladı” dedi.' },
  'ortak:secim': { category: 'Gündem', place: 'Ankara', headline: 'Seçim gecesi: sandıkların yüzde 60’ı açıldı', captions: 'A Partisi yüzde 34,2, B Partisi yüzde 31,8, C Partisi yüzde 12,1 oy aldı. Ankara, İzmir ve Antalya’da yarış başa baş.' },
  'ortak:anket': { category: 'Gündem', place: null, headline: 'Okurlarımıza sorduk: Kış tatili uzatılmalı mı?', captions: 'Evet diyenler yüzde 54, hayır diyenler yüzde 31, kararsızlar yüzde 15 oldu.' },
  'cevre:iklim': { category: 'Çevre', place: 'Antalya', headline: 'Aralık ayında sıcaklık rekoru: 29 derece', captions: 'Antalya’da sıcaklık 29 dereceye ulaştı. Mevsim normallerinin 11 derece üzerinde. Uzman Doç. Dr. Ece Yıldız, “İklim değişikliği artık kapımızda” dedi.' },
  'cevre:yangin': { category: 'Çevre', place: 'Muğla', headline: 'Muğla’da orman yangını: 320 hektar alan yandı', captions: 'Yangında 320 hektar alan zarar gördü. Muğla, Aydın ve Denizli’den ekipler destek verdi.' },
  'cevre:su': { category: 'Çevre', place: 'İstanbul', headline: 'İstanbul barajlarında doluluk yüzde 31', captions: 'Baraj doluluk oranı yüzde 31 oldu. Uzmanlar su tasarrufu çağrısı yaptı.' },
  'cevre:hava': { category: 'Çevre', place: 'Iğdır', headline: 'Iğdır’da hava kirliliği alarmı', captions: 'Iğdır, Kars ve Erzurum’da hava kalitesi düştü. Kronik hastaların dışarı çıkmaması önerildi.' },
  'cevre:emisyon': { category: 'Çevre', place: null, headline: 'Sektörlere göre karbon salımı', captions: 'Enerji 210 milyon ton, sanayi 95 milyon ton, ulaşım 88 milyon ton karbon saldı.' },
  'cevre:atik': { category: 'Çevre', place: null, headline: 'Geri dönüşümde yılın rakamları', captions: 'Bu yıl 4,2 milyon ton atık geri dönüştürüldü. Ambalaj geri dönüşümü yüzde 38 arttı. 1.200 okulda kutu dağıtıldı.' },
  'cevre:diplomasi': { category: 'Çevre', place: null, headline: 'İklim zirvesinde anlaşma sağlandı', captions: 'Gelişmiş ülkeler fon desteğini artıracak. Kömürden çıkış takvimi netleşti.' },
  'cevre:bilgi': { category: 'Çevre', place: null, headline: 'İklim için neler yapabilirsiniz?', captions: 'Kısa mesafelerde yürüyün. Musluğu açık bırakmayın. Atıklarınızı ayırın. Gereksiz ışıkları kapatın.' },
}

function sampleFor(cat: string, sub: string): S {
  return S[`${cat}:${sub}`] ?? S[`${cat}:genel`] ?? S[`${cat}:gundem`] ?? S[`${cat}:sonuc`] ?? S[`${cat}:buyukluk`] ?? S[`${cat}:yerel`] ?? S[`${cat}:dunya`] ?? S[`${cat}:sanatci`] ?? Object.entries(S).find(([k]) => k.startsWith(`${cat}:`))?.[1] ?? Object.values(S)[0]!
}


const sport: Record<string, object> = {
      mac_sonucu: { headline: 'Kartalspor, Demirgücü deplasmanda 3-1 yendi', summary: 'Liderlik yarışında kritik galibiyet.', category: 'Spor', captions: 'İlk yarıyı bir sıfır önde kapatan ekip, ikinci yarıda iki gol daha buldu.' },
      futbol_analiz: { headline: 'Derbinin taktik analizi: orta saha neden çöktü?', summary: 'Pres hattı geride kaldı, kanatlar boş bırakıldı.', category: 'Spor', captions: 'Pres hattı geride kaldı. Kanatlar boş bırakıldı. Duran toplarda savunma geç kaldı.' },
      spor_flas: { headline: 'Yıldız forvet sakatlandı, sezonu kapattı', summary: 'Kulüp açıklama yaptı.', category: 'Spor', captions: 'Kulüpten yapılan açıklamaya göre oyuncu sezonu kapattı.' },
      olay_yeri: { headline: 'Sanayi sitesinde silahlı kavga: 2 yaralı', summary: 'Yaralılar hastaneye kaldırıldı, 2 şüpheli gözaltına alındı.', category: 'Asayiş', place: 'Sanayi Sitesi', captions: 'Sanayi sitesinde iki grup arasında çıkan kavgada iki kişi yaralandı. Yaralılar hastaneye kaldırıldı, 2 şüpheli gözaltına alındı.' },
      olay_akisi: { headline: 'Kuyumcu soygunu 90 dakikada çözüldü', summary: 'İki şüpheli yakalandı.', category: 'Asayiş', captions: "Kuyumcuya saat 14.05'te ihbar yapıldı. Ekipler 14.20'de kamera kayıtlarını inceledi. İki şüpheli 15.35'te yakalandı." },
      olay_haritasi: { headline: 'Kaza sonrası yol 2 saat trafiğe kapalı kaldı', summary: 'Sürücülerin Hastane Bulvarı’nı kullanması öneriliyor.', category: 'Asayiş', place: 'Yeni Mahalle', captions: 'Yeni Mahalle Çarşı Caddesi üzerinde meydana gelen kazanın ardından yol iki saat trafiğe kapatıldı. Sürücülerin Hastane Bulvarı’nı kullanması öneriliyor.' },
      operasyon: { headline: 'Kaçakçılık operasyonu: 8 gözaltı', summary: 'Şüpheliler adliyeye sevk edildi.', category: 'Asayiş', captions: 'Jandarmanın düzenlediği operasyonda 12 adreste arama yapıldı. 8 şüpheli gözaltına alındı, 3.400 paket kaçak sigara ele geçirildi.' },
      mahkeme: { headline: 'Dolandırıcılık davasında karar çıktı', summary: 'Dava 14 Ocak tarihine ertelendi.', category: 'Asayiş', captions: 'Ağır Ceza Mahkemesi, “Sanığın tutukluluk hâlinin devamına karar verildi” dedi. Dava 14 Ocak tarihine ertelendi.' },
      kure: { headline: "İran'da 5,8 büyüklüğünde deprem", summary: 'Can kaybı ya da hasar bildirilmedi.', category: 'Dünya', place: null, captions: "İran'ın başkenti Tahran'da 5,8 büyüklüğünde deprem meydana geldi. Can kaybı ya da hasar bildirilmedi." },
      canli_baglanti: { headline: "Almanya'da hükümet krizi: güven oylaması yarın", summary: 'Meclis yarın sabah toplanacak.', category: 'Dünya', place: null, captions: "Berlin'de koalisyon ortakları arasındaki anlaşmazlık derinleşti. Meclis yarın sabah toplanacak." },
      zirve: { headline: 'İki ülke arasında ticaret anlaşması imzalandı', summary: 'Anlaşma gelecek yıl yürürlüğe girecek.', category: 'Dünya', place: null, captions: "Japonya ve Güney Kore, 10 Aralık'ta Tokyo'da bir araya geldi. Anlaşma gelecek yıl yürürlüğe girecek." },
      neler_biliyoruz: { headline: "Avrupa'da fırtına uçuşları durdurdu", summary: 'Fırtına yarın zayıflayacak.', category: 'Dünya', place: null, captions: "400'den fazla uçuş iptal edildi. Üç ülkede okullar tatil edildi. Fırtınanın yarın zayıflaması bekleniyor." },
      turkiye_etkisi: { headline: 'Petrol üreticileri üretimi kısma kararı aldı', summary: 'Karar ocak ayında uygulanacak.', category: 'Dünya', place: null, captions: "Karar ocak ayında uygulanmaya başlayacak. Türkiye'de akaryakıt fiyatlarında artış bekleniyor." },
      kriz_masasi: { headline: "Kızıldeniz'de ticaret gemisine saldırı", summary: 'Mürettebat güvende.', category: 'Dünya', place: null, captions: "Kızıldeniz'de seyir halindeki bir ticaret gemisine saldırı düzenlendi. Mürettebatın güvende olduğu açıklandı." },
      sektor_panosu: { headline: 'Turizm geliri 11 ayda rekor kırdı', summary: 'Gelir yüzde 8,4 arttı.', category: 'Turizm', place: null, captions: "Türkiye'nin turizm geliri 11 ayda 58,2 milyar dolara ulaşarak yüzde 8,4 arttı. Geçen yıl aynı dönemde gelir 53,7 milyar dolardı." },
      doluluk: { headline: "Antalya'da otel doluluğu yüzde 92'ye çıktı", summary: 'Yılbaşı rezervasyonları dolu.', category: 'Turizm', place: null, captions: "Antalya'da yılbaşı haftası için otel doluluğu yüzde 92'ye çıktı. Rezervasyonların çoğu Avrupa'dan geldi." },
      yatirim: { headline: "Bodrum'a dev otel yatırımı", summary: '1.200 yataklı tesis.', category: 'Turizm', place: null, captions: "Bodrum'a 4,2 milyar liralık yeni otel yatırımı yapılacak. 1.200 yataklı tesis 2028 yılında açılacak. Projede 800 kişiye istihdam sağlanacak." },
      kalkis_panosu: { headline: "Kapadokya'da balon turları yeniden başladı", summary: 'Rüzgâr uyarısı kaldırıldı.', category: 'Turizm', place: null, captions: "Kapadokya'da 10 Aralık itibarıyla balon turları yeniden başladı. Rüzgâr uyarısı kaldırıldı." },
      binis_karti: { headline: 'Turistik Doğu Ekspresi sezonu açıyor', summary: 'Biletler satışta.', category: 'Turizm', place: null, captions: "Turistik Doğu Ekspresi 15 Aralık'ta İstanbul'dan Kars'a ilk seferine çıkacak. Biletler bugün satışa çıktı." },
      turistik_tabela: { headline: "Efes'te restorasyon bitti, alan ziyarete açıldı", summary: 'Kış saatleri geçerli.', category: 'Turizm', place: null, captions: "Selçuk'taki Efes Antik Kenti restorasyonun ardından yeniden ziyarete açıldı. Alan 08.00-19.00 saatleri arasında gezilebilecek. Kış saatleri mart sonuna kadar geçerli." },
      polaroid: { headline: "Mardin'de bir hafta sonu", summary: 'Taş evler ve gün batımı.', category: 'Turizm', place: null, captions: "Mardin taş sokaklar ve gün batımı manzarasıyla ziyaretçilerini büyülüyor. Şehir taş evleriyle hafta sonu kaçamağı için ideal." },
      gezi_rehberi: { headline: "Rize'de ne yapılır?", summary: 'Yayla, muhlama, ahşap evler.', category: 'Turizm', place: null, captions: "Ayder Yaylası mutlaka görülmeli. Muhlama ve hamsi tadılmalı. Ahşap yayla evlerinde konaklama yapılabilir. Yaylalar mayıs ayında yeşile bürünüyor." },
      retro_afis: { headline: 'Kaş, kış aylarında da sakin tatilcilerin gözdesi', summary: 'Dalış okulları açık.', category: 'Turizm', place: null, captions: "Akdeniz'in mavi köşesi. Kaş, kış aylarında da sakin tatil arayanların gözdesi oldu. Dalış okulları yıl boyu açık." },
      paparazzi: { headline: 'Ünlü şarkıcıdan sürpriz nişan açıklaması', summary: 'Çift, nişan fotoğrafını sosyal medyadan paylaştı.', category: 'Magazin', place: null, captions: 'Ünlü şarkıcı ile oyuncu sevgilisi nişanlandı. Çift, nişan fotoğrafını sosyal medyadan paylaştı.' },
      dizi_tv: { headline: 'Sevilen dizinin finalinde büyük sürpriz', summary: 'Yeni bölüm bu akşam ekrana gelecek.', category: 'Magazin', captions: 'Dizinin 42. bölümü bu akşam saat 20.00’de ekrana gelecek. Sezon finalinde büyük bir sürpriz yaşanacak.' },
      sanatci: { headline: 'Deniz Yalın yeni albümünü dinleyiciyle buluşturdu', summary: 'Albüm bugün dijital platformlarda yayımlandı.', category: 'Magazin', captions: 'Sanatçı, “Bu albüm benim için çok kişisel” dedi. 12 şarkılık albüm bugün dijital platformlarda yayımlandı.' },
      konser: { headline: 'Yılbaşı konseri açık havada', summary: 'Biletler yarın satışa çıkıyor.', category: 'Kültür Sanat', place: 'İzmir', captions: 'Konser 28 Aralık saat 21.00’de Açıkhava Sahnesi’nde yapılacak. Biletler yarın satışa çıkıyor.' },
      sinema: { headline: '“Sessiz Liman” beyaz perdede', summary: 'Film festivalden ödülle döndü.', category: 'Kültür Sanat', captions: '112 dakikalık dram filmi 20 Aralık’ta vizyona giriyor. Yerli yapım film festivalden ödülle döndü.' },
      tiyatro: { headline: 'Klasik eser yeniden sahnede', summary: 'Oyun beş gün boyunca sahnelenecek.', category: 'Kültür Sanat', captions: 'Leyla Ersoy’un yönetmenliğini yaptığı oyun prömiyerini 18-22 Aralık tarihlerinde Büyük Sahne’de yapacak. Oyun beş gün boyunca sahnelenecek.' },
      uyari: { headline: '“Kargonuz bekliyor” mesajıyla hesap boşaltıyorlar', summary: 'Kurumlar asla SMS ile kart bilgisi istemez.', category: 'Asayiş', captions: 'Vatandaşlara “Kargonuz teslim edilemedi, ödeme için tıklayın” mesajı gönderiliyor. Kurumlar asla SMS ile kart bilgisi istemez.' },
    }
const BASE = { headline: 'Sağanak yağış caddeleri göle çevirdi', summary: 'Şehir merkezinde su baskınları yaşandı, ekipler bölgede çalışıyor.', category: 'Gündem', place: 'Gaziantep' as string | null, captions: "Gaziantep'te bu sabah başlayan yağmur şehir merkezinde su baskınlarına neden oldu. Ekipler bölgede çalışıyor. Sürücülerin dikkatli olması istendi." }
/** Yeni montaj şablonlarının örnek bilgileri (kişi ve kurum uydurmadır). */
const EK: Record<string, { s?: object; extras?: object; at?: number; kisi?: boolean }> = {
  montaj_cizgili: { s: { headline: 'Sağanak yağış şehir merkezinde hayatı durdurdu' }, at: 4 },
  montaj_konusan: { s: { headline: 'Yağış ne zaman duracak? İşte son tahmin' }, extras: { person: { name: 'Elif Kara', title: 'NaHaber Sunucusu' } }, at: 5, kisi: true },
  montaj_halka: { s: { headline: 'Su seviyesi araçların kapısına kadar yükseldi' }, extras: { ring: { x: 0.3, y: 0.52, r: 0.2 } }, at: 4 },
  montaj_gonderi: { s: { headline: 'Belediyeden sürücülere yağış uyarısı' }, extras: { post: { author: 'Örnek Belediyesi', handle: '@ornekbelediye', text: 'Merkezde su tahliyesi sürüyor. Zorunlu olmadıkça trafiğe çıkmayınız.', date: '17 Aralık 2026 · 14.20' } }, at: 4 },
  montaj_bolunmus: { s: { headline: 'Kent sular altında, kriz merkezi devrede' }, at: 3 },
  sosyal_haber: { at: 2.5 },
}
const ff = (a: string[]) => execFileSync(FF, ['-v', 'error', '-y', ...a])
/** ücretsiz yerel ses: yalnız altyazı hızı gerçek olsun diye; önizleme sessizdir */
async function wav(id: string, text: string) {
  const f = path.join(D, 'wav', id + '.wav')
  if (!existsSync(f)) execFileSync('say', ['-v', 'Yelda', '-o', f, '--file-format=WAVE', '--data-format=LEI16@24000', text], { timeout: 30_000 }) // macOS `say` arada asılı kalabiliyor
  return fs.readFile(f)
}
const IMG = (cat: string) => /^(Asayiş|Meteoroloji|Trafik|Deprem|Yerel|Gündem|Çevre|Dünya|Hizmet)$/i.test(cat) ? ['haber1', 'haber3'] : ['sokak', 'sokak2']
async function cut(id: string, mp4: string, seconds: number, dir: 'out' | 'kart', at?: number) {
  const len = Math.min(6, seconds)
  const peak = at ?? Math.min(Math.max(3.2, seconds * 0.45), Math.max(0.5, seconds - 2.5))
  ff(['-i', mp4, '-t', len.toFixed(2), '-an', '-vf', 'fps=24,scale=288:512:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '30', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(OUT[dir], id + '.mp4')])
  ff(['-ss', peak.toFixed(2), '-i', mp4, '-frames:v', '1', '-vf', 'scale=360:640:flags=lanczos', '-q:v', '5', path.join(OUT[dir], id + '.jpg')])
}
it('gerçek önizlemeler', async () => {
  for (const x of ['wav', 'full']) await fs.mkdir(path.join(D, x), { recursive: true })
  const [n, of] = (process.env.SHARD ?? '0/1').split('/').map(Number) as [number, number]
  const only = process.env.ONLY?.split(',')
  const img = Object.fromEntries(await Promise.all(['haber1', 'haber3', 'sokak', 'sokak2'].map(async (x) => [x, await fs.readFile(path.join(ORNEK, x + '.jpg'))]))) as Record<string, Buffer>
  const looks = new Map<CategoryLookId, { categoryId: string; name: string; breaking?: boolean; grave?: boolean }>()
  looks.set('sondakika', { categoryId: 'gundem', name: 'Gündem', breaking: true })
  looks.set('anma', { categoryId: 'gundem', name: 'Gündem', grave: true })
  for (const c of [...DEFAULT_CATEGORIES.filter((x) => categoryLook({ categoryId: x.id }).id === x.id), ...DEFAULT_CATEGORIES.filter((x) => !x.parentId), ...DEFAULT_CATEGORIES]) {
    const lk = categoryLook({ categoryId: c.id, breaking: false })
    if (!looks.has(lk.id)) looks.set(lk.id, { categoryId: c.id, name: c.name })
  }
  const jobs: Array<{ id: string; dir: 'out' | 'kart'; run: () => Promise<void> }> = []
  for (const t of REEL_TEMPLATES) jobs.push({ id: t.id, dir: 'out', run: async () => {
    const def = t.kalip ? KALIP_DEFS.find((d) => d.id === t.kalip) : undefined
    const ek = EK[t.id]
    const s = { ...BASE, ...ek?.s, ...(def ? { ...sampleFor(def.cat, def.sub), summary: '' } : (sport[t.id] as object | undefined) ?? {}) }
    if (def) { s.place = sampleFor(def.cat, def.sub).place ?? null; s.summary = s.captions.split('. ')[0]! }
    const [p, q] = IMG(s.category) as [string, string]
    const video = path.join(ORNEK, 'sel.mp4')
    if ((t.id as string) === 'orijinal_video') return cut(t.id, video, 14, 'out', 3)
    if ((t.id as string) === 'orijinal_filigran') { const o = await renderOriginalOverlay({ input: video, text: s.headline }); await cut(t.id, o.path, o.seconds, 'out', 2.5); return }
    const vid = t.needsVideoAudio || /^video(_|5|10)/.test(t.audioMode)
    const input = {
      headline: s.headline, summary: s.summary, category: s.category, place: s.place ?? null, dateLabel: '17 Aralık 2026',
      voiceWav: templateHasVoice(t) ? await wav(t.id, s.captions) : null, style: 'haber', intro: 'none', outro: 'mini', music: t.music,
      captions: s.captions, layout: 'dinamik', accent: '#e31b23', audioMode: t.audioMode, textStyle: t.textStyle, ...(t.kalip ? { kalip: t.kalip } : {}), effect: templateEffect(t.id),
      media: vid ? { kind: 'video', path: video } : { kind: 'image', data: img[p], more: [img[q]] },
    }
    let sceneMedia: object[] = [{ kind: 'video', path: video, duration: 14, hasAudio: true, width: 720, height: 1280 }, { kind: 'image', data: img.haber1 }, { kind: 'image', data: img.sokak }]
    if (t.id === 'montaj_bolunmus') sceneMedia.splice(1, 2, { kind: 'image', data: await fs.readFile(path.resolve('public/ai-studio/sunucu-1.jpg')) })
    if (ek?.kisi) {
      const k = path.join(D, 'kisi.mp4')
      if (!existsSync(k)) ff(['-loop', '1', '-i', path.resolve('public/ai-studio/sunucu-1.jpg'), '-f', 'lavfi', '-i', 'anullsrc=r=44100', '-t', '20', '-vf', 'scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280', '-r', '25', '-pix_fmt', 'yuv420p', k])
      sceneMedia = [{ kind: 'video', path: k, duration: 20, hasAudio: true, width: 720, height: 1280 }]
    }
    const r = t.textStyle === 'scenes'
      ? await renderScenes({ ...input, sceneMedia, extras: ek?.extras ?? null, sceneLook: t.sceneLook, montaj: t.montaj } as never)
      : await renderReel(input as never)
    const f = path.join(D, 'full', t.id + '.mp4')
    await fs.writeFile(f, r.mp4)
    await cut(t.id, f, r.seconds, 'out', ek?.at)
  } })
  for (const [id, k] of looks) jobs.push({ id, dir: 'kart', run: async () => {
    const look = categoryLook({ categoryId: k.categoryId, breaking: !!k.breaking, grave: !!k.grave, place: 'Gaziantep' })
    const r = await renderReel({ ...BASE, category: k.name, dateLabel: '17 Aralık 2026', voiceWav: await wav('kart', BASE.captions), style: 'haber', intro: 'none', outro: 'mini', music: 'none', layout: 'kategori', accent: look.accent, look, breaking: !!k.breaking, media: { kind: 'image', data: img.haber1, more: [img.haber3] } } as never)
    const f = path.join(D, 'full', 'kart-' + id + '.mp4')
    await fs.writeFile(f, r.mp4)
    await cut(id, f, r.seconds, 'kart')
  } })
  console.log('toplam', jobs.length, 'kart', looks.size)
  for (const [i, j] of jobs.entries()) {
    if (only ? !only.includes(j.id) : i % of !== n) continue
    const t0 = Date.now()
    try { await j.run(); console.log('OK', j.dir, j.id, ((Date.now() - t0) / 1000).toFixed(0)) } catch (e) { console.log('HATA', j.dir, j.id, String(e).slice(0, 300)) }
  }
}, 14_400_000)
