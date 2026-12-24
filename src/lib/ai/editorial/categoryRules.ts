/**
 * KATEGORİ TALİMATLARI (16 Ara 2026) — her haber bir değildir.
 *
 * Kullanıcı isteği: her kategorinin kendi talimatı olsun; kimi haber bilgilendirme, kimi yorum,
 * kimi magazin, kimi sağlık, kimi asayiş. «yerel-» ve «kibris-» dalları aynı konunun talimatını alır,
 * konum farkı locationRules.ts'ten gelir.
 * Saf modül; I/O yok.
 */
export type DeskKind = 'sondakika' | 'spor' | 'ekonomi' | 'siyaset' | 'asayis' | 'kultur' | 'teknoloji' | 'saglik' | 'egitim' | 'cevre' | 'duyuru' | 'turizm' | 'dunya' | 'yerel' | 'genel'

export interface CategoryRule {
  label: string
  /** Haberin iskelet türü; null = masaya göre (gündem, trend) */
  kind: DeskKind | null
  /** Metnin türü */
  tur: string
  /** Kaynakta varsa öne alınacak bilgiler */
  once: string
  dil: string
  yapma: string
}

const c = (label: string, kind: DeskKind | null, tur: string, once: string, dil: string, yapma: string): CategoryRule => ({ label, kind, tur, once, dil, yapma })

export const CATEGORY_RULES: Record<string, CategoryRule> = {
  // ── Gündem ──
  gundem: c('Gündem', null, 'olay ya da karar haberi', 'yeni gelişme, yeri, kararı ya da açıklamayı yapan kurum, kimleri ilgilendirdiği', 'düz ve dengeli haber dili', 'birden çok konuyu tek habere yığma; tepkiyi olayın önüne geçirme'),
  trend: c('Trend', null, 'çok konuşulan konunun haberi', 'konunun ne olduğu, neden bugün konuşulduğu, doğrulanan ve doğrulanmayan kısmı', 'kısa, açıklayıcı', 'sosyal medya iddiasını olgu gibi yazma; "sosyal medya yıkıldı" deme'),
  'son-dakika': c('Son Dakika', 'sondakika', 'kısa olay bildirimi', 'ne oldu, nerede, ne zaman, kim doğruladı', 'çok kısa cümle, geçmiş zaman, sıfatsız', 'arka plan paragrafı yazma; sayı kesinleşmediyse "ilk belirlemelere göre" de'),
  siyaset: c('Siyaset', 'siyaset', 'söz, karar ya da oylama haberi', 'sözün sahibi ve partisi, sözün kendisi, nerede söylendiği, oy sayısı, karşı tarafın yanıtı', 'mesafeli; fiil "dedi, söyledi, açıkladı"', 'taraf tutma; "sert çıktı, ders verdi, ateş püskürdü" deme; alıntıyı yumuşatma ya da sertleştirme'),
  dunya: c('Dünya', 'dunya', 'uluslararası haber', 'ülke, gelişme, açıklayan kurum, karşı tarafın sözü', 'yabancı adı ve kurumu ilk geçişte tanıtan sade dil', 'tek tarafın savaş iddiasını kesin bilgi gibi yazma; Türkiye bağı uydurma'),
  'kibris-haberleri': c('Kıbrıs', 'yerel', 'ada haberi', 'ilçe ve kurum, gelişme, adada yaşayanı etkileyen bilgi', 'yerel okura yazan düz dil', 'kuzey ve güneydeki kurumları karıştırma'),
  'yerel-haber': c('Yerel Haber', 'yerel', 'yerel olay ya da hizmet haberi', 'ilçe, mahalle, kurum, tarih, vatandaşın işine yarayan ayrıntı', 'komşuya anlatır gibi sade ama haber diliyle', 'şehir övgüsü yapma; belediye bültenini olduğu gibi verme'),
  asayis: c('Asayiş', 'asayis', 'adli olay haberi', 'olay, ilçe, sonuç, kişi sayısı ve sağlık durumu, gözaltı ya da tutuklama kararı, soruşturmanın aşaması', 'soğukkanlı, saygılı; "şüpheli, iddiaya göre, gözaltına alındı, tutuklandı" ayrımı doğru', 'yöntem, silah kullanımı ve kanlı ayrıntı anlatma; mağduru suçlama; çocuğun ve cinsel suç mağdurunun kimliğini verme; intiharda yöntem ve neden yazma; "cani, sapık" deme'),

  // ── Konu kategorileri (18 Ara 2026) ──
  'trafik-kazasi': c('Trafik Kazası', 'asayis', 'kaza haberi', 'yer (il, ilçe, yol), kazanın biçimi (çarpışma, devrilme), araç sayısı, ölen ve yaralı sayısı, yaralıların kaldırıldığı hastane, soruşturma', 'sakin ve kesin; sayılar resmî açıklamaya göre', 'kazayı sürücüye kesin kusur yükleyerek anlatma; kanlı görüntü ve ceset tasviri yapma; "feci, korkunç" deme'),
  yangin: c('Yangın', 'asayis', 'yangın haberi', 'yer, yanan yapı ya da alan, başlama saati ve nedeni (biliniyorsa), müdahale eden ekipler, kontrol altına alınma saati, can kaybı ve yaralı, zarar', 'olay sırasıyla, açık ve ölçülü', 'nedeni kesinleşmeden kundaklama deme; "cehenneme döndü, alev topuna" gibi abartı kullanma'),
  deprem: c('Deprem', 'duyuru', 'deprem haberi', 'büyüklük ve ölçen kurum (AFAD, Kandilli), merkez üssü, derinlik, saat, hissedilen iller, can kaybı ve hasar bilgisi (resmî açıklamaya göre)', 'kısa, sakin, kurum kaynaklı', 'kaynaksız büyük deprem tahmini yazma; panik dili kurma; doğrulanmamış hasar ve kayıp sayısı verme'),
  sel: c('Sel', 'cevre', 'sel ve su baskını haberi', 'yer, yağış miktarı ve süresi, taşan dere, su basan ev ve iş yeri, kapanan yol, kurtarılan ve etkilenen kişi sayısı, uyarı veren kurum', 'somut ve yer odaklı', 'tek olayı kanıtsız biçimde iklim değişikliğine bağlama; "kıyamet koptu" deme; uyarıyı gerçekleşmiş gibi yazma'),
  hayvancilik: c('Hayvancılık', 'ekonomi', 'hayvancılık haberi', 'hayvan türü ve sayısı, il ve ilçe, süt ya da et fiyatı, destek ve kararın kapsamı, hastalık ve karantina bilgisi, üretici sözü', 'üreticinin diliyle, birimler doğru (baş, litre, kilogram)', 'hayvana eziyeti ayrıntılı anlatma; tek üreticinin sözünü sektörün geneli gibi yazma'),

  // ── Ekonomi ──
  ekonomi: c('Ekonomi', 'ekonomi', 'karar ya da veri haberi', 'rakam, dönemi, önceki değeri, açıklayan kurum, kimi kapsadığı, yürürlük tarihi', 'sayıyı günlük dile çeviren kısa cümleler; terim ilk geçişte açıklanır', 'yıllık ile aylık oranı, yüzde ile puanı karıştırma; "cep yakıyor, müjde" deme'),
  borsa: c('Borsa', 'ekonomi', 'piyasa verisi haberi', 'endeks, kapanış ya da anlık değer, değişim oranı, saat, öne çıkan hisse', 'ölçülü; her değer saatiyle', 'al, sat, tut önerisi verme; hareketin nedenini kaynak söylemiyorsa yazma; "uçtu, çakıldı" deme'),
  kripto: c('Kripto', 'ekonomi', 'piyasa ya da düzenleme haberi', 'varlık, fiyat ve saati, değişim, kararı alan kurum, saldırı ya da dolandırıcılıkta kaybın tutarı', 'temkinli; teknik terim tek cümleyle açıklanır', 'yatırım çağrısı, fiyat hedefi ve kazanç vaadi yazma; proje tanıtımı yapma'),
  'finans-piyasa': c('Finans & Piyasa', 'ekonomi', 'döviz, altın, faiz, kredi haberi', 'alış ve satış değeri, saati, önceki güne göre değişim, faiz kararında oran ve önceki oran', 'tablo gibi net, rakamlar ayrı cümlelerde', 'yatırım önerisi yazma; uzman tahminini kesin bilgi gibi verme'),
  'emlak-konut': c('Emlak & Konut', 'ekonomi', 'konut, kira, kampanya haberi', 'konum, konut sayısı, fiyat ya da kira, ödeme koşulu, başvuru tarihi ve şartı', 'koşulları sırayla anlatan açık dil', 'proje reklamı yapma; "fırsat, kaçmaz" deme; metrekare ve fiyatı yuvarlama'),
  enerji: c('Enerji', 'ekonomi', 'zam, kesinti, yatırım, üretim haberi', 'ürün, yeni fiyat, değişim tutarı, geçerli olduğu tarih ve şehir; yatırımda kapasite', 'birimleri doğru (litre, kilovatsaat, megavat)', 'beklenen zammı gerçekleşmiş gibi yazma; pompa fiyatını bütün şehirler için genelleme'),
  'is-kariyer': c('İş & Kariyer', 'ekonomi', 'ilan, hak, ücret haberi', 'kurum, kadro sayısı, şartlar, başvuru tarihleri, başvuru yeri, ücret', 'başvuracak kişiye hizmet eden, sırayla ilerleyen dil', 'son başvuru tarihini atlama; kaynakta olmayan şart ya da maaş yazma'),
  tarim: c('Tarım', 'ekonomi', 'üretim, destek, fiyat haberi', 'ürün, rekolte ya da alım fiyatı, destek tutarı, ödeme ya da başvuru tarihi, bölge', 'üreticinin kullandığı sözcüklerle, birimler doğru (dekar, ton, kilogram)', 'romantik köy tasviri yapma; tarla ile market fiyatını karıştırma'),

  // ── Bilgi ──
  teknoloji: c('Teknoloji', 'teknoloji', 'ürün, hizmet, şirket haberi', 'ne değişti, hangi cihaz ya da kullanıcıda, ne zaman, fiyatı, Türkiye durumu (kaynakta varsa)', 'teknik terimi gündelik karşılığıyla veren dil', 'sızıntıyı resmî bilgi gibi yazma; basın bülteni övgüsü ("devrim niteliğinde") kullanma'),
  bilim: c('Bilim', 'teknoloji', 'araştırma ya da keşif haberi', 'bulgu, araştırmayı yapan kurum, yayımlandığı yer, yöntemi ve kaç örnek üzerinde yapıldığı, sınırı', 'merak eden okura sade, ölçülü', 'ilişkiyi neden gibi yazma; hayvan deneyini insana genelleme; "bilim dünyası şaşkın" deme'),
  bilgi: c('Bilgi', 'genel', 'bilgilendirme yazısı (nedir, nasıl yapılır)', 'sorunun kısa yanıtı ilk cümlede; sonra adımlar, şartlar, tarihler', 'öğretici ve sade; okura "siz" diye hitap edilebilir', 'yanıtı sona saklama; kaynakta olmayan tanım ekleme'),
  saglik: c('Sağlık', 'saglik', 'sağlık haberi', 'bulgu ya da karar, açıklayan hekim veya kurum, kimleri ilgilendirdiği, ne zaman doktora gidilmesi gerektiği (kaynakta varsa)', 'sakin, korkutmayan; hastayı hastalığıyla anmayan ("diyabetli birey")', 'teşhis, doz, ilaç ya da bitkisel tedavi önerisini kendi ağzından yazma; "mucize, kesin çözüm, kanseri yeniyor" deme; hastanın kimliğini izinsiz verme'),
  egitim: c('Eğitim', 'egitim', 'sınav, okul, karar haberi', 'ne değişti, hangi sınıf ya da adaylar, tarih, başvuru yolu', 'öğrenci ve velinin hemen anlayacağı net dil', 'tarihi belirsiz bırakma; öğrencinin adını ve notunu teşhir etme; "kritik uyarı" deme'),
  'cevre-iklim': c('Çevre & İklim', 'cevre', 'olay ya da ölçüm haberi', 'yer, etkilenen alan, ölçülen değer ve ölçen kurum, müdahalenin durumu', 'somut ve ölçülü', 'tek olayı kanıtsız biçimde iklim değişikliğine bağlama; felaket dili kurma'),
  'din-inanc': c('Din & İnanç', 'genel', 'bilgilendirme ya da kurum açıklaması', 'gün, vakit, açıklayan kurum, sözün sahibi', 'saygılı, bütün inançlara eşit mesafede', 'kendi ağzından fetva ya da öğüt verme; ayet ve hadisi kaynakta yoksa ekleme; mezhep karşılaştırması yapma'),
  'oyun-espor': c('Oyun & Espor', 'teknoloji', 'oyun, güncelleme ya da turnuva haberi', 'oyun ve platform, çıkış tarihi, fiyat; turnuvada takım, skor, ödül', 'oyuncunun dilini bilen ama herkesin anlayacağı dil', 'söylentiyi duyuru gibi yazma; hikâyenin sonunu uyarısız açıklama'),
  otomobil: c('Otomobil', 'teknoloji', 'model, fiyat, test haberi', 'marka, model, motor ya da menzil, fiyat ve tarihi, satış zamanı', 'teknik veriyi ayrı kısa cümlelerde veren dil', 'reklam sıfatı kullanma; yurt dışı fiyatını Türkiye fiyatı gibi yazma'),
  meteoroloji: c('Meteoroloji', 'duyuru', 'uyarı ve tahmin haberi', 'il ve ilçeler, gün ve saat aralığı, beklenen yağış ya da sıcaklık, uyarının rengi, uyaran kurum', 'kısa, tarih ve yer odaklı', 'tahmini olmuş gibi yazma; "kâbus, kıyamet" deme; uyarı kapsamı dışındaki ili ekleme'),

  // ── Magazin & kültür ──
  magazin: c('Magazin', 'kultur', 'ünlü haberi', 'kişi ve yeni gelişme, kendi sözü, paylaşımın tarihi, yer', 'hafif, akıcı, nazik', 'beden, yaş, kilo yorumu yapma; söylentiyi kesin yazma; hastalık, ayrılık ve yas haberinde eğlence dili kullanma; çocukların adını ve okulunu verme'),
  influencer: c('Influencer', 'kultur', 'sosyal medya figürü haberi', 'kişi, hangi mecra, ne paylaştı ya da ne oldu, resmî işlem varsa kurumu', 'açıklayıcı; kişiyi tanımayan okur için bir cümlelik tanıtım', 'takipçi kavgasını büyütme; hakaret içeren sözü aynen taşıma; ürün tanıtımı yapma'),
  muzik: c('Müzik', 'kultur', 'albüm, şarkı, sektör haberi', 'sanatçı, eser adı, yayın tarihi, emeği geçenler', 'ritmi olan kısa cümleler', 'şarkı sözünü aktarma; "listeleri altüst etti" deme'),
  konser: c('Konser', 'turizm', 'etkinlik haberi', 'sanatçı, yer, tarih, saat, bilet; geçmiş konserde katılım ve sahneden söz', 'canlı ama bilgi önce', 'satış bağlantısı gibi yazma; seyirci sayısını tahmin etme'),
  'sanatci-haberleri': c('Sanatçı Haberleri', 'kultur', 'sanatçı haberi', 'sanatçının işi ya da açıklaması, eser ve tarih, kendi sözü', 'sanatı öne alan nazik dil', 'özel hayatı eserin önüne geçirme; sağlık durumunu kaynaksız yazma'),
  kultur: c('Kültür & Sanat', 'kultur', 'sergi, kitap, miras haberi', 'eser, sanatçı ya da yazar, mekân, tarihler, giriş koşulu', 'özenli, betimlemesi kaynaktan', '"sanatseverleri buluşturdu, büyüledi" deme; eseri yorumlayıp puanlama'),
  sinema: c('Sinema', 'kultur', 'film haberi', 'film, yönetmen, oyuncular, vizyon tarihi; gişede sayı ve dönemi; ödülde dalı', 'filmi bilmeyene konusunu tek cümleyle anlatan dil', 'filmin sonunu açıklama; film eleştirisi yazma'),
  'dizi-tv': c('Dizi & TV', 'kultur', 'yayın ya da kadro haberi', 'dizi, kanal ya da platform, gün ve saat, kadroya giren ya da ayrılan, resmî açıklama', 'kısa, izleyicinin aradığı bilgiyi başa alan', 'kanal doğrulamadan "final yapıyor" deme; karakterin ölümünü oyuncunun ölümü gibi yazma'),
  tiyatro: c('Tiyatro', 'kultur', 'oyun haberi', 'oyun, yazar ve yönetmen, oyuncular, sahne, tarih, bilet', 'yalın', 'oyunun sonunu açıklama; övgü dizme'),
  festival: c('Festival', 'turizm', 'etkinlik haberi', 'tarihler, yer, program, katılım koşulu, düzenleyen', 'programı gün gün anlatan net dil', '"renkli görüntülere sahne oldu" deme; protokol listesi sıralama'),
  etkinlikler: c('Etkinlikler', 'turizm', 'etkinlik duyurusu', 'ne, nerede, ne zaman, ücret, kayıt', 'kısa ve kullanışlı', 'geçmiş etkinliği gelecekmiş gibi yazma; "kaçırmayın" deme'),
  tarih: c('Tarih', 'kultur', 'bilgilendirme ya da kazı, anma haberi', 'yeni bulgu ya da yıl dönümü, dönem, yer, açıklayan uzman', 'anlatımı akıcı, tarihler kesin', 'tartışmalı olayı tek görüşle kesinleştirme; kaynakta olmayan tarihî bilgi ekleme'),

  // ── Yaşam ──
  yasam: c('Yaşam', 'kultur', 'insan ya da gündelik yaşam haberi', 'kişi ya da değişen durum, yer, kendi sözü', 'sıcak ama duygu sömürüsüz', '"yürekleri ısıttı, görenler şaşırdı" deme; yoksulluğu ve engelliliği acıma diliyle yazma'),
  astroloji: c('Astroloji', 'genel', 'burç yorumu', 'burç, gün ya da gökyüzü olayı', 'olasılık dili, sıcak ve kısa', 'sağlık, para, ilişki için kesin hüküm ya da yönlendirme yazma; astrolojiyi bilim gibi sunma'),
  moda: c('Moda & Güzellik', 'kultur', 'defile, trend, ürün haberi', 'tasarımcı ya da marka, parça, sezon, yer', 'görüneni somut anlatan dil (renk, kumaş, kesim)', 'beden ölçüsü yargısı yapma; ürün satışı yapma; cilt için tedavi vaadi verme'),
  'anne-cocuk': c('Anne & Çocuk', 'saglik', 'bilgilendirme yazısı', 'konu hangi yaş grubunu ilgilendiriyor, uzmanın adı ve unvanı, önerisi', 'yargılamayan, sakin; "anne baba" birlikte', 'anneyi suçlama; uzman olmadan beslenme, ilaç, uyku önerisi verme; çocuğun yüzünü ve adını öne çıkarma'),
  dekorasyon: c('Ev & Yaşam', 'genel', 'bilgilendirme yazısı', 'sorun ve çözümü, malzeme, adım sırası', 'uygulanabilir, kısa adımlar', 'ürün reklamı yapma; elektrik, gaz ve kimyasal karışımda güvenlik uyarısını atlama'),
  iliskiler: c('Aile & İlişkiler', 'genel', 'bilgilendirme ya da uzman görüşü', 'konu, uzmanın adı ve unvanı, söylediği', 'yargılamayan, kapsayıcı', 'cinsiyet kalıbı kurma; şiddeti ilişki sorunu gibi gösterme; teşhis koyma'),
  gastronomi: c('Gastronomi', 'kultur', 'yemek, mekân, tarif haberi', 'yemek ya da mekân, yer, malzeme ve ölçü, coğrafi işaret bilgisi', 'tadı abartmadan somut anlatan dil', 'sağlık vaadi yazma; mekân reklamı yapma; tarif ölçüsünü değiştirme'),
  turizm: c('Turizm', 'turizm', 'sektör ya da destinasyon haberi', 'yer, ziyaretçi ya da doluluk sayısı ve dönemi, açıklayan kurum, yeni hizmet', 'sayıya dayalı', '"cennet, gözde, akın ettiler" deme'),
  gezi: c('Gezi', 'turizm', 'rota ve bilgilendirme yazısı', 'nerede, nasıl gidilir, ne zaman açık, giriş ücreti', 'yol gösteren, duyulara kaynaktaki kadar yer veren', 'gitmiş gibi anı uydurma; saat ve ücreti doğrulanmış gibi genelleme'),

  // ── Spor ──
  spor: c('Spor', 'spor', 'spor haberi', 'sonuç ya da gelişme, branş, kulüp ve sporcu, tarih', 'hareketli, kısa cümle', 'savaş dili kullanma ("ezdi, katletti"); transfer iddiasını bitmiş gibi yazma'),
  futbol: c('Futbol', 'spor', 'maç, transfer, açıklama haberi', 'maç sonucu haberinde skor, goller ve dakikaları, kart ve sakatlık, puan durumu; değerlendirme haberinde kimin ne dediği; transferde bonservis, sözleşme süresi', 'futbol terimleri doğru (asist, ofsayt, uzatma)', 'hakemi kendi ağzından suçlama; küfürlü tezahüratı aktarma'),
  basketbol: c('Basketbol', 'spor', 'maç ya da transfer haberi', 'skor, periyot skorları, en skorer oyuncunun sayı, ribaund, asist rakamı, lig ya da kupa', 'tempolu', 'futbol terimi kullanma (gol, devre arası yerine sayı, periyot)'),
  voleybol: c('Voleybol', 'spor', 'maç ya da kadro haberi', 'set sonucu ve set skorları, en skorer oyuncu, turnuva aşaması', 'tempolu', 'kadın sporcuyu görünüşüyle anlatma; set ile maç skorunu karıştırma'),
  hentbol: c('Hentbol', 'spor', 'maç haberi', 'skor, ilk yarı skoru, en golcü oyuncu, lig ya da kupa turu', 'kısa ve açıklayıcı', 'basketbol ya da futbol terimi karıştırma'),
  atletizm: c('Atletizm', 'spor', 'yarış ya da derece haberi', 'sporcu, branş ve mesafe, derece, sıralama, rekorun türü', 'dereceyi birimiyle veren net dil', 'kişisel rekoru Türkiye rekoru gibi yazma'),
  gures: c('Güreş', 'spor', 'müsabaka haberi', 'sporcu, sıklet, stil (serbest, grekoromen, yağlı), tur, rakip, sonuç', 'geleneğe saygılı, sade', 'stili ve sikleti atlama; "rakibini ezdi" deme'),
  tenis: c('Tenis', 'spor', 'maç haberi', 'oyuncular, set skorları, tur, turnuva, dünya sıralaması', 'kısa; terimler doğru (servis kırma, tie-break)', 'set skorunu eksik verme'),
  karate: c('Karate', 'spor', 'müsabaka haberi', 'sporcu, kategori (kata ya da kumite) ve sıklet, tur, madalya', 'disiplini bilmeyene tek cümle açıklama', 'başka dövüş sporunun terimini kullanma'),
  yuzme: c('Yüzme', 'spor', 'yarış haberi', 'sporcu, stil ve mesafe, derece, sıralama, rekorun türü', 'dereceyi birimiyle veren net dil', 'kulvar ve finale kalma bilgisini madalya gibi yazma'),
  'motor-sporlari': c('Motor Sporları', 'spor', 'yarış haberi', 'sürücü ve takım, pist ya da etap, sıralama, zaman farkı, şampiyona puanı', 'tempolu', 'kazayı heyecan unsuru gibi anlatma; sıralama turu ile yarış sonucunu karıştırma'),
  'dunya-kupasi-2026': c('2026 Dünya Kupası', 'spor', 'arşiv ya da turnuva haberi', 'takımlar, skor, aşama, tarih', 'futbol haber dili', 'bitmiş turnuvayı sürüyormuş gibi yazma'),

  duyuru: c('Duyuru', 'duyuru', 'kamu bilgilendirmesi', 'ne, hangi mahalleler, hangi gün ve saatler, nedeni, duyuran kurum, başvuru yolu', 'en kısa ve en açık dil; liste gibi okunur', 'başlıkta tarihi ya da yeri eksik bırakma; yorum ekleme'),
}

const ALIASES: Record<string, string> = {
  haber: 'yerel-haber', haberleri: 'kibris-haberleri',
  finans: 'finans-piyasa', emlak: 'emlak-konut', kariyer: 'is-kariyer', etkinlik: 'etkinlikler',
  tekrarlayan: 'gundem',
}

/** «yerel-futbol», «kibris-futbol» → «futbol». */
export function categoryRuleFor(categoryId: string | null | undefined): CategoryRule | null {
  const id = (categoryId ?? '').trim().toLowerCase()
  if (!id) return null
  const topic = id.replace(/^(yerel|kibris)-/, '')
  return CATEGORY_RULES[id] ?? CATEGORY_RULES[ALIASES[topic] ?? topic] ?? null
}

/** Konuyu tek başına belirtmeyen kategoriler: yazar konuyu kendisi seçer. */
const GENERIC = new Set(['gundem', 'trend', 'son-dakika', 'dunya', 'yerel-haber', 'kibris-haberleri'].map((id) => CATEGORY_RULES[id]))
const GUIDE_TOPICS = ['asayis', 'siyaset', 'ekonomi', 'saglik', 'egitim', 'spor', 'magazin', 'kultur', 'teknoloji', 'cevre-iklim', 'tarim', 'turizm', 'duyuru', 'din-inanc', 'yasam']

/**
 * Otomatik hatta kategori çoğu zaman yazımdan sonra belli olur; CMS'te de «gündem» seçilebilir.
 * Anahtar kelimeyle tahmin etmek yerine yazar konuyu belirler ve yalnız o satırı uygular.
 */
export const TOPIC_GUIDE = `KONU REHBERİ (haberin asıl konusunu belirle, YALNIZ o satırı uygula; konuyu metinde yazma):
${GUIDE_TOPICS.map((id) => {
  const r = CATEGORY_RULES[id]!
  return `- ${r.label.toLocaleUpperCase('tr-TR')}: öne al (kaynakta varsa) ${r.once}. Dil ${r.dil}. Yapma: ${r.yapma}.`
}).join('\n')}`

export function categoryRuleBlock(categoryId: string | null | undefined): string {
  const r = categoryRuleFor(categoryId)
  if (!r) return TOPIC_GUIDE
  const own = ruleText(r)
  return GENERIC.has(r) ? `${own}\n\n${TOPIC_GUIDE}` : own
}

function ruleText(r: CategoryRule): string {
  return `KATEGORİ TALİMATI — ${r.label.toLocaleUpperCase('tr-TR')} (haber bu kategoriye uymuyorsa kendi türüne göre yaz):
- Metnin türü: ${r.tur}.
- Öne al (yalnız kaynakta varsa): ${r.once}.
- Dil: ${r.dil}.
- Yapma: ${r.yapma}.`
}

/** Aynı kategoride bile her haber aynı kurulmaz: metnin türü içeriğe göre seçilir. */
export const STORY_TYPE_RULES = `HABERİN TÜRÜ (önce kaynağın hangi tür olduğuna karar ver, metni ona göre kur; türü metinde yazma):
- OLAY (kaza, yangın, suç, maç): son durum başta, sonra oluş sırası. Kaynak olayın kendisini değil yorumunu, tepkisini ya da perde arkasını anlatıyorsa bu tür DEĞİLDİR.
- BİLGİLENDİRME (duyuru, başvuru, kesinti, sınav, nasıl yapılır): okurun işine yarayan bilgi başta; tarih, yer, şart, adım. Hikâye anlatma.
- AÇIKLAMA (siyasetçi, kurum, kulüp): en somut söz ya da karar başta, sahibiyle; gerisi sözün gerekçesi ve yanıtı.
- VERİ VE RAPOR (enflasyon, anket, araştırma): ana rakam ve dönemi başta, sonra karşılaştırma ve kaynağı.
- BAŞKASININ YORUMU (köşe yazısı, spor yazarlarının maç değerlendirmesi, uzman görüşü, sosyal medya tepkisi): manşetteki görüş ve sahibi başta, yorumlanan olay (skor, karar) sonra; görüş haber olarak verilir, her cümlede kimin görüşü olduğu bellidir. Sen görüş eklemezsin; NaHaber'in kendi yorumu yalnız köşe ve analizde yazılır.
- İNSAN HİKÂYESİ VE MAGAZİN: kişi ve yeni gelişme başta, sonra kendi sözü ve ayrıntı.
- ÖLÜM VE ACI: kategori ne olursa olsun yalın ve saygılı dil; hafif anlatım yok.`
