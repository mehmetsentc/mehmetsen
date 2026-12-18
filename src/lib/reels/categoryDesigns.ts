/**
 * KATEGORİ TASARIMLARI (17 Ara 2026, kullanıcı onaylı) — her kategoriye TEK, gerçekten farklı tasarım.
 * Eski 341 kalıp aynı alt bölümü çiziyordu; yerlerine bu 30 tasarım geçti. Saf modül (istemci + sunucu + test).
 * 18 Ara 2026: 15 konuya özel 17 tasarım eklendi (aşağıda ayrı bölüm; çizim: topicDesignDraw.ts, bilgi: topicFacts.ts).
 * Çizim: categoryDesignDraw.ts · «saglik» mevcut Net Bakış düzenini kullanır.
 */
import type { ReelMusic } from './reelOptions'
import { parseScore } from './scoreParse'
import { isTopicId, obituaryOf, seriesName, signsIn, statementOf, TOPIC_FALLBACK } from './topicFacts'

export const CATEGORY_DESIGNS = [
  { id: 'son_dakika', name: 'Son Dakika', note: 'Logo kırmızısı zemin, beyaz etiket, büyük harf başlık', when: 'son dakika gelişmesi', music: 'sondakika' },
  { id: 'gundem', name: 'Gündem', note: 'Lacivert zemin, başlığın yanında kırmızı çizgi', when: 'gündem ve genel haber', music: 'kurumsal' },
  { id: 'yerel', name: 'Yerel Haber', note: 'Lacivert zemin, ince çapraz çizgiler, yer adı etiketi', when: 'il, ilçe, belediye ve mahalle haberi', music: 'akustik' },
  { id: 'asayis', name: 'Asayiş', note: 'Siyah zemin, sarı-siyah güvenlik şeridi', when: 'asayiş, adliye, operasyon, soruşturma', music: 'sakin' },
  { id: 'kaza', name: 'Trafik Kazası', note: 'Lacivertten kırmızıya zemin, kırmızı-beyaz viraj bandı, fren izi; müziksiz', when: 'trafik kazası: araç çarpışması, devrilme, zincirleme kaza', music: 'none' },
  { id: 'siyaset', name: 'Siyaset', note: 'Lacivertten bordoya zemin, noktalı yay deseni, serif başlık', when: 'siyaset, meclis, seçim', music: 'kurumsal' },
  { id: 'dunya', name: 'Dünya', note: 'Koyu mavi zemin, küre çizgileri', when: 'dış haber, diplomasi, savaş', music: 'kurumsal' },
  { id: 'ekonomi', name: 'Ekonomi · Borsa · Kripto', note: 'Koyu zemin, ince altın çizgiler', when: 'ekonomi, borsa, döviz, altın, kripto', music: 'kurumsal' },
  { id: 'emlak', name: 'Emlak & Konut', note: 'Mavi plan kâğıdı deseni', when: 'konut, kira, emlak', music: 'modern' },
  { id: 'kariyer', name: 'İş & Kariyer', note: 'Mavi zemin, geniş çapraz şeritler', when: 'iş ilanı, personel alımı, şirket haberi', music: 'kurumsal' },
  { id: 'teknoloji', name: 'Teknoloji & Bilim', note: 'Gece laciverti zemin, silik devre çizgileri', when: 'teknoloji, bilim, internet, yapay zekâ', music: 'modern' },
  { id: 'saglik', name: 'Sağlık (Net Bakış)', note: 'Lacivert zemin, yeşil bant; görsel bulanıktan nete açılır', when: 'sağlık, hastalık, tedavi', music: 'sakin' },
  { id: 'egitim', name: 'Eğitim', note: 'Lacivert çizgili defter, altı çizili başlık', when: 'sınav, okul, üniversite', music: 'akustik' },
  { id: 'cevre', name: 'Çevre & Enerji', note: 'Koyu petrol zemin, yumuşak tepeler', when: 'çevre, iklim, enerji, doğa, hayvan', music: 'akustik' },
  { id: 'tarim', name: 'Tarım', note: 'Lacivert zemin, tarla sıraları', when: 'tarım, hasat, hayvancılık', music: 'akustik' },
  { id: 'oyun', name: 'Oyun & Espor', note: 'Piksel geçiş, neon yazı', when: 'video oyunu, espor', music: 'enerjik' },
  { id: 'magazin', name: 'Magazin', note: 'Kırmızıdan mora zemin, altın çizgiler, serif başlık', when: 'ünlüler, magazin, influencer', music: 'modern' },
  { id: 'spor', name: 'Spor', note: 'Lacivert zemin, kırmızı hız şeritleri', when: 'futbol dışındaki spor haberi', music: 'enerjik' },
  { id: 'futbol', name: 'Futbol', note: 'Koyu saha zemini; haberde skor varsa skor tabelası', when: 'futbol, maç sonucu, transfer', music: 'enerjik' },
  { id: 'kultur', name: 'Kültür & Sanat', note: 'Bordodan laciverte zemin, altın çizgiler, serif başlık', when: 'sergi, kitap, müze, tiyatro, tarih', music: 'sakin' },
  { id: 'muzik', name: 'Müzik & Konser', note: 'Koyu mor zemin, altta silik ses çubukları', when: 'müzik, konser, sanatçı, albüm', music: 'enerjik' },
  { id: 'sinema', name: 'Sinema & Dizi', note: 'Siyah zemin, altta film şeridi kenarı', when: 'film, dizi, televizyon', music: 'sakin' },
  { id: 'yasam', name: 'Yaşam', note: 'Lacivert zemin, kırmızı dalga geçişi', when: 'genel yaşam haberi, şehir ve gündelik hayat', music: 'akustik' },
  { id: 'yasam_hikaye', name: 'Yaşam · İnsan Hikâyesi', note: 'Gece mavisi zemin, altı çizili serif etiket', when: 'bir kişinin hikâyesi: meslek, başarı, azim, ilginç yaşam', music: 'akustik' },
  { id: 'yasam_ev', name: 'Yaşam · Ev & Pratik Bilgi', note: 'Petrol mavisi zemin, noktalı desen', when: 'evde pratik bilgi, öneri, temizlik, dekorasyon, tasarruf', music: 'akustik' },
  { id: 'yasam_moda', name: 'Yaşam · Moda & Güzellik', note: 'Bordo zemin, ince dikey çizgiler, ortalı serif başlık', when: 'moda, güzellik, bakım, giyim', music: 'modern' },
  { id: 'yasam_aile', name: 'Yaşam · Anne, Çocuk & Aile', note: 'Mavi zemin, yumuşak daireler', when: 'anne, bebek, çocuk, aile, evlilik (üzücü olay değil)', music: 'akustik' },
  { id: 'astroloji', name: 'Astroloji', note: 'Gece mavisi zemin, altın yıldız tozu, ortalı serif başlık', when: 'burç yorumu, astroloji', music: 'sakin' },
  { id: 'gastronomi', name: 'Gastronomi', note: 'Kırmızı zemin, silik kareli desen', when: 'yemek, tarif, restoran', music: 'akustik' },
  { id: 'otomobil', name: 'Otomobil & Ulaşım', note: 'Koyu asfalt, yol çizgisi', when: 'otomobil, akaryakıt, ulaşım, yol durumu (kaza değil)', music: 'modern' },
  { id: 'meteoroloji', name: 'Meteoroloji', note: 'Mavi zemin, ince hava akımı çizgileri; derece haberde varsa yazılır', when: 'hava durumu, yağış, fırtına', music: 'modern' },
  { id: 'yangin', name: 'Yangın', note: 'Lacivertten koyu kırmızıya zemin, altta silik alev dilleri ve kıvılcımlar; müziksiz', when: 'yangın: ev, iş yeri, araç, orman yangını', music: 'none' },
  { id: 'sel', name: 'Sel & Su Baskını', note: 'Lacivert zemin, alttan yükselen mavi su katmanları, eğik yağmur çizgileri', when: 'sel, su baskını, dere taşması', music: 'sakin' },
  { id: 'hayvancilik', name: 'Hayvancılık', note: 'Lacivert zemin, yumuşak mera tepeleri ve önde ahşap çit çizgisi', when: 'hayvancılık: büyükbaş, küçükbaş, besici, süt, ahır, mera', music: 'akustik' },
  { id: 'deprem', name: 'Deprem', note: 'Lacivertten kırmızıya zemin, altta silik sismik çizgi; büyüklük haberden', when: 'deprem', music: 'sakin' },
  { id: 'turizm', name: 'Gezi & Rota', note: 'Petrol mavisi zemin, altta mektup kenarı', when: 'gezi rotası, gezilecek yer, doğa ve tarih gezisi', music: 'akustik' },
  { id: 'turizm_sektor', name: 'Turizm · Sektör & Otel', note: 'Lacivertten kırmızıya zemin, silik pencere ışıkları', when: 'turizm sektörü: ziyaretçi sayısı, doluluk, gelir, otel, sezon', music: 'kurumsal' },
  { id: 'turizm_deniz', name: 'Turizm · Deniz & Tatil', note: 'Deniz mavisi zemin, altta dalgalar', when: 'deniz, plaj, sahil, yaz tatili', music: 'akustik' },
  { id: 'turizm_ucus', name: 'Turizm · Uçuş & Seyahat', note: 'Kırmızıdan laciverte zemin, silik kesik rota çizgileri', when: 'uçuş, havalimanı, vize, sefer, seyahat kuralları', music: 'modern' },
  { id: 'din', name: 'Din & İnanç', note: 'Koyu petrol zemin, altta silik altın kemerler', when: 'din, kandil, ramazan, bayram', music: 'sakin' },
  { id: 'etkinlik', name: 'Etkinlikler', note: 'Lacivertten kırmızıya zemin, silik konfeti; tarih haberde varsa yazılır', when: 'etkinlik, festival, fuar', music: 'enerjik' },
  // KONU TASARIMLARI (18 Ara 2026): listesi / skoru / sözü haberde bulunmayan haber daha sade tasarımla çizilir
  { id: 'vefat', name: 'Vefat · Sessiz Anma', note: 'Siyah beyaz görsel, ince kemer, ortalı serif başlık; müziksiz', when: 'adı bilinen bir kişinin vefatı (kaza ve olay değil)', music: 'none' },
  { id: 'sanatci_vefat', name: 'Sanatçı Vefatı · Son Perde', note: 'Siyah beyaz görselde sahne ışığı, bordo perde, büyük isim; müziksiz', when: 'sanatçı, oyuncu, şarkıcı, yazar vefatı', music: 'none' },
  { id: 'transfer', name: 'Transfer · İmza Günü', note: 'Kırmızı çapraz şerit; kulüpler ve sözleşme bilgisi haberde varsa yazılır', when: 'futbolcu transferi, imza, bonservis', music: 'enerjik' },
  { id: 'teknik_direktor', name: 'Teknik Direktör · Basın Toplantısı', note: 'Büyük alıntı, isim ve görev künyesi; haberde söz yoksa Futbol tasarımı', when: 'teknik direktör açıklaması', music: 'kurumsal' },
  { id: 'mac_analizi', name: 'Maç Analizi · Taktik Tahtası', note: 'Saha çizgileri ve pas yolu; istatistik haberde varsa yazılır', when: 'maç analizi, taktik, istatistik', music: 'kurumsal' },
  { id: 'mac_sonucu', name: 'Maç Sonucu · Dev Skor', note: 'İki renkli zemin, dev rakamlar; haberde iki takım ve skor yoksa Futbol tasarımı', when: 'tek maçın sonucu', music: 'enerjik' },
  { id: 'haftanin_maclari', name: 'Haftanın Maçları · Maç Programı', note: 'Gün ve saatli liste; haberde en az 3 maç saatiyle yazmıyorsa Futbol tasarımı', when: 'haftanın maçları, fikstür, maç programı', music: 'enerjik' },
  { id: 'puan_durumu', name: 'Puan Durumu · Lig Tablosu', note: 'İlk 8 sıra, lider kırmızı satırda; haberde tablo yoksa Futbol tasarımı', when: 'puan durumu', music: 'enerjik' },
  { id: 'toplu_sonuclar', name: 'Toplu Sonuçlar · Skor Duvarı', note: 'Bütün maçların skoru kutularda; haberde en az 3 skor yoksa Futbol tasarımı', when: 'haftanın toplu maç sonuçları', music: 'enerjik' },
  { id: 'yorumcu', name: 'Yorumcu · Yorum Masası', note: 'İsim bandı ve fosforlu kalemle işaretli söz; haberde söz yoksa Maç Analizi', when: 'yorumcunun ya da spor yazarının maç yorumu', music: 'kurumsal' },
  { id: 'dizi', name: 'TV Dizisi · Yeni Bölüm', note: 'Dev dizi adı, oynatma çizgisi; haberde dizi adı yoksa Sinema tasarımı', when: 'televizyon ya da platform dizisi haberi', music: 'modern' },
  { id: 'burc', name: 'Burç · Gök Haritası', note: 'Altın burç halkası; haber tek burçsa o burcun takımyıldızı', when: 'tek bir burcun yorumu', music: 'sakin' },
  { id: 'cerceve_galeri', name: 'Çerçeve · Galeri', note: 'Görsel beyaz çerçevede, arkada kendi bulanık hâli', when: 'fotoğrafın öne çıktığı her konu', music: 'kurumsal' },
  { id: 'cerceve_kose', name: 'Çerçeve · Kesik Köşe', note: 'Ekranı saran beyaz ve kırmızı çizgi, büyük harf başlık', when: 'dikkat çekici kısa başlıklı her konu', music: 'kurumsal' },
  { id: 'cerceve_baski', name: 'Çerçeve · Fotoğraf Baskısı', note: 'Üst üste eğik fotoğraf baskıları', when: 'anı, gezi, arşiv ve insan haberi', music: 'akustik' },
  { id: 'bilim', name: 'Bilim · Yörünge', note: 'Dolanan halkalar; haberdeki ana ölçü varsa büyük yazılır', when: 'bilim, uzay, keşif, araştırma', music: 'modern' },
  { id: 'festival', name: 'Festival · Işık Şenliği', note: 'Ampul dizileri, afiş yazısı; tarih haberde varsa yazılır', when: 'festival, şenlik, karnaval', music: 'enerjik' },
] as const satisfies ReadonlyArray<{ id: string; name: string; note: string; when: string; music: ReelMusic }>

export type CategoryDesignId = (typeof CATEGORY_DESIGNS)[number]['id']
/** Net Bakış'ı çizen kalıp tanımının düzeni */
export const NET_DESIGN: CategoryDesignId = 'saglik'

const IDS: ReadonlySet<string> = new Set(CATEGORY_DESIGNS.map((d) => d.id))
export const isCategoryDesign = (v: unknown): v is CategoryDesignId => typeof v === 'string' && IDS.has(v)
export const categoryDesign = (id: CategoryDesignId) => CATEGORY_DESIGNS.find((d) => d.id === id)!

/** Konu tasarımının yerine geçen kategori tasarımı (başka dilde videolar). */
export function plainDesign(id: CategoryDesignId): CategoryDesignId {
  let d = id
  while (isTopicId(d)) d = TOPIC_FALLBACK[d]
  return d
}

const fold = (s: string) =>
  s.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** Kategori kimliği ya da adı → tasarım (ilk eşleşen). «yerel-» ve «kibris-» ön eki atılır. */
const RULES: Array<[RegExp, CategoryDesignId]> = [
  [/^son-dakika/, 'son_dakika'],
  // KONU KATEGORİLERİ (18 Ara 2026): haberin kategorisi konuyu söylüyorsa konu tasarımı doğrudan seçilir
  [/^trafik-kazasi$/, 'kaza'],
  [/^yangin$/, 'yangin'],
  [/^sel$/, 'sel'],
  [/futbol|dunya-kupasi/, 'futbol'],
  [/oyun|espor/, 'oyun'],
  [/spor|basketbol|voleybol|hentbol|atletizm|gures|tenis|karate|yuzme|formula/, 'spor'],
  [/asayis|polis|adliye/, 'asayis'],
  [/siyaset|politika|secim|meclis/, 'siyaset'],
  [/emlak|konut/, 'emlak'],
  [/kariyer|is-dunyasi/, 'kariyer'],
  [/ekonomi|finans|borsa|piyasa|kripto|doviz|altin/, 'ekonomi'],
  [/teknoloji|bilim|internet|yapay-zeka/, 'teknoloji'],
  [/saglik/, 'saglik'],
  [/egitim/, 'egitim'],
  [/hayvancilik|besicilik/, 'hayvancilik'],
  [/enerji|cevre|iklim|hayvan|doga/, 'cevre'],
  [/tarim/, 'tarim'],
  [/muzik|konser|sanatci/, 'muzik'],
  [/sinema|dizi|televizyon/, 'sinema'],
  [/magazin|influencer|unlu/, 'magazin'],
  [/astroloji|burc/, 'astroloji'],
  [/gastronomi|yemek/, 'gastronomi'],
  [/otomobil|otomotiv|trafik|ulasim/, 'otomobil'],
  [/meteoroloji|hava-durumu/, 'meteoroloji'],
  [/deprem/, 'deprem'],
  [/turizm/, 'turizm_sektor'],
  [/gezi|seyahat|tatil/, 'turizm'],
  [/^din|inanc|ozel-gun/, 'din'],
  [/etkinlik|festival/, 'etkinlik'],
  [/kultur|sanat|tiyatro|tarih|kitap|sergi|muze/, 'kultur'],
  [/moda/, 'yasam_moda'],
  [/anne|iliski|aile/, 'yasam_aile'],
  [/dekorasyon/, 'yasam_ev'],
  [/yasam/, 'yasam'],
  [/^dunya|dis-haber/, 'dunya'],
]

/** Kategorisi konuyu söylemeyen haberde (gündem, yerel, trend) başlıktan bulunan konu. */
const HEADLINE_RULES: Array<[RegExp, CategoryDesignId]> = [
  [/meteoroloji|hava-durumu|kar-yagis|saganak|yagmur|firtina|lodos/, 'meteoroloji'],
  [/gunluk-burc|haftalik-burc|burc-yorum/, 'astroloji'],
  [/\btarifi\b/, 'gastronomi'],
  [/konut-satis|kira-artis|kentsel-donusum|\btoki\b/, 'emlak'],
  [/trafige-kapa|yol-kapandi|akaryakit|\bbenzin|\bmotorin/, 'otomobil'],
  [/\b(yks|lgs|kpss)\b|okullar-tatil/, 'egitim'],
  [/ramazan-ayi|\biftar\b|kandili\b|bayram-namazi/, 'din'],
]

/** Genel «Spor» kategorisindeki futbol haberi: metin futbol diyor ve başka bir dal geçmiyor. */
const OTHER_SPORT = /basketbol|voleybol|hentbol|atletizm|gures|tenis|karate|yuzme|formula|boks|judo|bisiklet|motor/
const FOOTBALL = /futbol|super-lig|1-lig\b|ziraat-turkiye-kupasi|sampiyonlar-ligi|\bgolcu|\bgolle|penalti|ofsayt|\bvar-inceleme|\btff\b/
function isFootball(news: DesignNews): boolean {
  const t = fold(`${news.headline ?? ''} ${news.summary ?? ''}`)
  return FOOTBALL.test(t) && !OTHER_SPORT.test(t)
}

/** Trafik kazası başlıktan: «kaza» sözcüğü (kazandı / Kazakistan değil) ya da araç + çarpma, devrilme. */
const ACCIDENT = /\b(kaza|kazasi\w*|kazada\w*|kazaya|kazalar\w*)\b/
const OTHER_ACCIDENT = /\b(is|ucak|helikopter|tekne|gemi|maden|av|ev|tren|teleferik|silah)-kaza/
const VEHICLE = /\b(otomobil|arac|araba|motosiklet|motor|kamyon|tir|minibus|midibus|otobus|traktor|servis|taksi|tanker)/
const CRASH = /\b(carpt|carpis|carpara|devril|takla|sarampol|savrul|ucuruma|yuvarlan)/
export function isTrafficAccident(headline: string | null | undefined): boolean {
  const h = fold(headline ?? '')
  return (ACCIDENT.test(h) && !OTHER_ACCIDENT.test(h)) || (VEHICLE.test(h) && CRASH.test(h))
}

/**
 * YANGIN, SEL, HAYVANCILIK (18 Ara 2026): konu başlıktan bulunur. Mecaz kullanım («fiyat yangını», «gol yağmuru»)
 * spor, ekonomi, magazin, sinema kategorilerinde sayılmaz.
 */
const FIRE = /\b(yangin\w*|alev-alev|alevlere-teslim|alev-ald\w*|kule-dondu)/
// yangının kendisi değil sonrası (yardım, fidan, destek) ya da önlem haberi: konu tasarımı kategoriden gelir
const FIRE_OFF = /\b(tatbikat\w*|yangin-sondurme-tup\w*|yangin-merdiven\w*|magdur\w*|yardim\w*|fidan\w*|destek\w*|onlem\w*|egitim\w*)/
const FLOOD = /\b(sel|seli|selde|sele|selin|selden|seller\w*|sel-felaket\w*|su-baskin\w*|taskini|taskinlar\w*|derenin-tas\w*|dere-tast\w*|cayi-tast\w*)\b/
// «merak», «sürücü», «mandalina», «ahiret» ve «Taşkın» adı eşleşmesin diye ekler tek tek yazılı
const LIVESTOCK = /\b(hayvancilik\w*|besici\w*|buyukbas|kucukbas|sut-ureticisi\w*|cig-sut|kurbanlik\w*|sap-hastalig\w*|ahir(da|dan|lar\w*|i|in)?|agil(da|dan|lar\w*|i)?|mera(da|lar\w*|si|ya)?|koyun(lar\w*|u|a)?|keci(ler\w*|si|yi)?|sigir\w*|inek(ler\w*|i)?|manda(lar\w*|si)?|kuzu(lar\w*|su|yu)?|buzagi\w*|coban(lar\w*|i|in)?|suru(ler\w*|su|yu)?|yayla-goc\w*)\b/
const PLAIN_TOPIC_OFF = /spor|futbol|sinema|dizi|oyun|formula|magazin|ekonomi|finans|borsa|kripto|astroloji|muzik/
/** Kategorisi hayvancılığı söylemeyen tarım, çevre ve genel haber: başlık hayvancılık diyorsa. */
const LIVESTOCK_FROM = /^(tarim|cevre|gundem|yasam|yerel|ekonomi)$/

/** Genel yaşam haberinde başlığa göre özel tasarım (ilk eşleşen); hiçbiri değilse «yasam». */
const LIFE_RULES: Array<[RegExp, CategoryDesignId]> = [
  [/\b(moda|modasi|kiyafet|elbise|cilt|makyaj|guzellik|defile|sac-(bakim|model|renk))/, 'yasam_moda'],
  [/\b(nasil|yollari|yontemi|puf-nokta|ipucu|ipuclari|oneriler|nelere-dikkat|ne-yapmali|temizli|evde|evini|tasarruf|pratik)/, 'yasam_ev'],
  [/\b(yasindaki|usta|ustasi|yildir|yillik|hayal|basari|basardi|ilk-kadin|hikaye|azm|gonullu|meslegi|zanaat|on-yargi)/, 'yasam_hikaye'],
  [/\b(anne|baba|bebek|cocuk|aile|ikiz|dugun|evlilik|evlen|torun)/, 'yasam_aile'],
]

/** Turizm haberinde başlığa göre tasarım (ilk eşleşen); turizm kategorisinde varsayılan sektör, gezi kategorisinde gezi. */
const TRAVEL_RULES: Array<[RegExp, CategoryDesignId]> = [
  [/\b(ucus|ucak|havaliman|havayol|hava-yol|vize|vizesiz|pasaport|sefer|seferleri|kruvaziyer|feribot|bilet)/, 'turizm_ucus'],
  [/\b(turist-say|ziyaretci-say|doluluk|turizm-gelir|gelir|rezervasyon|otel|konaklama|turizmci|milyon|yuzde)/, 'turizm_sektor'],
  [/\b(deniz|denize|plaj|plaji|plajlar|sahil|mavi-bayrak|koylar|koyu\b|yaz-tatil)/, 'turizm_deniz'],
  [/\b(gezi|rota|rotasi|kesf|gezilecek|gorulmesi|balon|antik|kanyon|selale|muze|kalesi|yayla|manzara)/, 'turizm'],
]

const SCIENCE = /\b(gezegen|galaksi|teleskop|kara-delik|bilim-insan|astronom|asteroit|goktasi|meteor-yagmur|fosil|uzay|nasa\b|uydu|yeni-tur-|evrim|dna\b|deney)/
const FESTIVAL = /\b(festival|senlik|senligi|karnaval)/
const FESTIVAL_OFF = /iptal|ertelen|yasak|gozalti|kavga|tepki|yargi/

/** Futbol haberinin konusu (ilk eşleşen); hiçbiri değilse «futbol». Liste tasarımları tabloyu haber metninde bulamazsa çizimde Futbol'a düşer. */
function footballTopic(news: DesignNews, h: string): CategoryDesignId {
  if (/puan-(durumu|cetveli|tablosu)/.test(h)) return 'puan_durumu'
  if (/toplu-sonuc|(haftanin|gunun)-sonuc|\bmac-sonuclari|alinan-sonuclar/.test(h)) return 'toplu_sonuclar'
  if (/(haftanin|gunun)-(mac(lari|programi)|program)|\bmac-program|fikstur/.test(h)) return 'haftanin_maclari'
  const s = parseScore(news.headline ?? '')
  if (s?.home && s.away) return 'mac_sonucu'
  const who = statementOf(news.headline ?? '', news.summary ?? '')?.kind
  if (who === 'pundit') return 'yorumcu'
  if (who === 'coach') return 'teknik_direktor'
  if (/\b(analiz|taktik|istatistik|mac-onu)/.test(h)) return 'mac_analizi'
  if (/\b(transfer|bonservis|kiralik|imza-att|imzayi|imzasi|kadrosuna-katt|renklerine-bagla)/.test(h)) return 'transfer'
  return 'futbol'
}

/** Vefat, ağır asayiş gibi hassas haberde neşeli tasarım kullanılmaz (konfeti, yıldız, skor…). */
const FESTIVE: ReadonlySet<CategoryDesignId> = new Set<CategoryDesignId>(['son_dakika', 'oyun', 'magazin', 'spor', 'futbol', 'muzik', 'sinema', 'yasam', 'yasam_hikaye', 'yasam_ev', 'yasam_moda', 'yasam_aile', 'astroloji', 'gastronomi', 'turizm', 'turizm_sektor', 'turizm_deniz', 'turizm_ucus', 'etkinlik', 'emlak', 'kariyer', 'transfer', 'teknik_direktor', 'mac_analizi', 'mac_sonucu', 'haftanin_maclari', 'puan_durumu', 'toplu_sonuclar', 'yorumcu', 'dizi', 'burc', 'bilim', 'festival'])

export type DesignNews = { categoryId?: string | null; headline?: string | null; summary?: string | null; breaking?: boolean; sensitive?: boolean }

export function designFor(news: DesignNews): CategoryDesignId {
  const d = pick(news)
  return news.sensitive && FESTIVE.has(d) ? 'gundem' : d
}

function pick(news: DesignNews): CategoryDesignId {
  // VEFAT: adı bilinen kişinin olaysız vefatı; son dakika tasarımından da önce (ağırbaşlı görünüm)
  const ob = /asayis|adliye/.test(fold(news.categoryId ?? '')) ? null : obituaryOf(news.headline, news.summary)
  if (ob) return ob.artist ? 'sanatci_vefat' : 'vefat'
  if (news.breaking) return 'son_dakika'
  const raw = fold(news.categoryId ?? '')
  const c = raw.replace(/^(yerel|kibris)-(?!haber)/, '')
  // deprem haberi her kategoride kendi tasarımıyla — yalnız haberin konusu depremse (başlıkta geçiyorsa)
  if (/deprem(?!\s*(konut|evler))|büyüklüğünde/u.test((news.headline ?? '').toLocaleLowerCase('tr-TR')) && !/spor|futbol|sinema|dizi/.test(c)) return 'deprem'
  if (isTrafficAccident(news.headline) && !/spor|futbol|sinema|dizi|oyun|formula|deprem/.test(c)) return 'kaza'
  const h = fold(news.headline ?? '')
  if (!PLAIN_TOPIC_OFF.test(c)) {
    if (FIRE.test(h) && !FIRE_OFF.test(h)) return 'yangin'
    if (FLOOD.test(h)) return 'sel'
  }
  for (const [re, id] of RULES) if (re.test(c)) {
    if (id === 'futbol' || (id === 'spor' && !OTHER_SPORT.test(c) && isFootball(news))) return footballTopic(news, h)
    if ((id === 'sinema' || id === 'magazin') && /\b(dizi|dizisi|dizinin|yeni-bolum|fragman|sezon)/.test(h) && seriesName(news.headline ?? '', news.summary ?? '')) return 'dizi'
    if (id === 'astroloji') { const a = signsIn(news.headline ?? ''); if ((a.length ? a : signsIn(news.summary ?? '')).length === 1) return 'burc' }
    if (id === 'teknoloji' && SCIENCE.test(h)) return 'bilim'
    if (LIVESTOCK_FROM.test(id) && LIVESTOCK.test(h)) return 'hayvancilik'
    if (/^(etkinlik|kultur|muzik|yasam|turizm|turizm_sektor|sinema)$/.test(id) && FESTIVAL.test(h) && !FESTIVAL_OFF.test(h)) return 'festival'
    if (id === 'turizm' || id === 'turizm_sektor') return TRAVEL_RULES.find(([r]) => r.test(h))?.[1] ?? id
    return id === 'yasam' ? LIFE_RULES.find(([r]) => r.test(h))?.[1] ?? id : id
  }
  for (const [re, id] of HEADLINE_RULES) if (re.test(h)) return id
  if (LIVESTOCK.test(h)) return 'hayvancilik'
  if (FESTIVAL.test(h) && !FESTIVAL_OFF.test(h)) return 'festival'
  return /^(yerel|kibris)/.test(raw) ? 'yerel' : 'gundem'
}
