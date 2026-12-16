/**
 * KONUM TALİMATLARI (16 Ara 2026) — 81 il, Kıbrıs ve dünya masası ülkeleri.
 *
 * Her satır o yerin İZLEME LİSTESİDİR: editör hangi konuyu önemli sayacağını bilir.
 * Olgu kaynağı değildir; kaynakta geçmeyen yer ya da konu habere yazılmaz.
 * İlçeler ilin satırını ve kendi adını alır. Saf modül; I/O yok.
 */
import { getCityCategoryName, getDistrictsForProvince, normalizeCitySlug } from '@/constants/cities'

export const PROVINCE_WATCH: Record<string, string> = {
  adana: 'Çukurova tarımı (pamuk, narenciye, mısır), sıcak hava, sulama kanalları, Seyhan Nehri, sanayi, göç, kebap ve film festivali',
  adiyaman: 'deprem sonrası konut ve yeniden yapım, tütün üreticisi, Atatürk Barajı, Nemrut Dağı, petrol sahaları',
  afyonkarahisar: 'termal turizm, mermer ocakları, kavşak yolların trafiği, haşhaş, sucuk ve kaymak, şeker pancarı',
  agri: 'kış ve kapanan köy yolları, hayvancılık, Gürbulak sınır kapısı, Ağrı Dağı, İshak Paşa Sarayı',
  aksaray: 'Ihlara Vadisi ve Kapadokya turizmi, Tuz Gölü, kamyon ve otomotiv yan sanayisi, süt hayvancılığı, obruk ve kuraklık',
  amasya: 'elma, Yeşilırmak ve taşkın riski, Yalıboyu evleri, kral kaya mezarları, kiraz ve soğan üreticisi',
  ankara: 'kamu kararları ile kentin kendi gündemini ayırma, memur ve öğrenci yaşamı, metro ve toplu taşıma, su ve barajlar, savunma sanayisi, ilçelerin tarımı',
  antalya: 'turizm sezonu ve çalışanları, sera üretimi ve hal fiyatları, orman yangını, hortum ve sel, havalimanı, konut ve kira, yerleşik yabancılar',
  ardahan: 'ağır kış, hayvancılık, kaşar ve bal, Posof ve sınır kapıları, göç veren köyler, Çıldır Gölü',
  artvin: 'heyelan ve sel, barajlar, orman ve maden tartışmaları, çay ve bal, Sarp Sınır Kapısı, yayla şenlikleri',
  aydin: 'incir, zeytin, pamuk, jeotermal santral tartışmaları, Kuşadası ve Didim turizmi, orman yangını, Menderes kirliliği',
  balikesir: 'zeytin ve zeytinyağı, süt ve et hayvancılığı, deprem, Ayvalık, Edremit ve Erdek kıyıları, rüzgâr enerjisi, Bandırma Limanı',
  bartin: 'Amasra turizmi, maden güvenliği, sel, çilek ve tel kırma el işi, Karadeniz ulaşımı',
  batman: 'petrol ve rafineri, tekstil istihdamı, Hasankeyf ve baraj, genç nüfus, tarım ve sulama',
  bayburt: 'kış ve ulaşım, hayvancılık, göç, Baksı Müzesi, Çoruh Nehri, Kop Geçidi',
  bilecik: 'seramik ve mermer sanayisi, Söğüt ve kuruluş tarihi, hızlı tren, tarım ve şerbetçiotu',
  bingol: 'deprem, kış ve köy yolları, bal ve hayvancılık, yüzen adalar, kayak merkezi',
  bitlis: 'Van Gölü kıyısı, Nemrut Krater Gölü, Ahlat ve Selçuklu mezarlığı, ağır kış, ceviz, bal ve büryan',
  bolu: 'D-100 ve Anadolu Otoyolu trafiği, Bolu Dağı’nda kış, Abant ve Yedigöller, kayak merkezi ve otel güvenliği, aşçılık, tavukçuluk',
  burdur: 'Salda Gölü’nün korunması, göllerin çekilmesi, süt hayvancılığı, mermer, Sagalassos',
  bursa: 'otomotiv ve tekstil sanayisi, hava kirliliği, Uludağ, deprem riski, İznik, ovada yapılaşma, iş kazaları',
  canakkale: 'Boğaz geçişi, köprü ve feribot seferleri, Gelibolu ve 18 Mart, orman yangını, deprem, Kaz Dağları’nda maden, Biga sanayisi, Ezine peyniri, Bozcaada ve Gökçeada ulaşımı',
  cankiri: 'kaya tuzu, göç, kış ve ulaşım, tarım, Ilgaz Dağı, lastik ve silah sanayisi',
  corum: 'leblebi, Hattuşa ve Hitit mirası, tuğla ve makine sanayisi, tarım ve sulama, deprem',
  denizli: 'tekstil ihracatı, Pamukkale ve termal turizm, deprem, üzüm ve kekik, bakır ve kablo sanayisi',
  diyarbakir: 'Sur ve tarihî miras, genç işsizliği, pamuk ve buğday, sulama, karpuz, kayyum ve belediye kararları (tarafsız), bölge hastaneleri',
  duzce: 'deprem ve sel, fındık, orman ürünleri sanayisi, Akçakoca kıyısı, rafting, D-100 trafiği',
  edirne: 'Kapıkule ve İpsala sınır kapıları, Meriç ve Tunca taşkını, çeltik ve ayçiçeği, Kırkpınar, Selimiye, göçmen geçişi',
  elazig: 'deprem ve konut, Hazar Gölü, Keban Barajı, şarap üzümü, su ürünleri, hayvancılık',
  erzincan: 'deprem bilinci, İliç ve maden güvenliği, tulum peyniri, kayak merkezi, kış ulaşımı',
  erzurum: 'ağır kış, Palandöken ve kış sporları, üniversite ve bölge sağlık merkezi, hayvancılık, cağ kebabı',
  eskisehir: 'üniversite öğrencileri ve kiralar, havacılık ve raylı sistem sanayisi, Porsuk, lületaşı, hızlı tren, Odunpazarı',
  gaziantep: 'sanayi ve ihracat, deprem sonrası yapım, fıstık, mutfak, göç ve uyum, Zeugma, sınır ticareti',
  giresun: 'fındık fiyatı ve rekolte, sel ve heyelan, yaylalar, Giresun Adası, sahil yolu, limanlar',
  gumushane: 'kuşburnu ve pestil, maden, kış ve dağ yolları, Zigana, Karaca Mağarası, göç',
  hakkari: 'ağır kış ve çığ, sınır kapıları, hayvancılık, Cilo buzulları, genç nüfus ve sporcular, yol ve sağlık erişimi',
  hatay: 'deprem sonrası konut, altyapı ve iş yerleri, İskenderun Limanı ve demir çelik, sınır kapıları, mutfak, farklı inançların birlikte yaşamı, sel',
  igdir: 'sınır kapıları ve ticaret, kayısı ve ova tarımı, hava kirliliği, Ağrı Dağı, kuraklık',
  isparta: 'gül ve gül yağı, elma, Eğirdir Gölü’nün çekilmesi, Davraz, üniversite, orman yangını',
  istanbul: 'ulaşım ve trafik, deprem ve kentsel dönüşüm, kira, su ve barajlar, göç, ilçeler arası fark; haberi her zaman ilçe ve semtiyle ver',
  izmir: 'deprem, körfez kirliliği ve koku, su kesintisi, toplu taşıma, orman yangını, liman ve ihracat, zeytin ve üzüm, Çeşme ve Foça turizmi',
  kahramanmaras: 'deprem sonrası konut ve altyapı, tekstil, dondurma, biber, enerji santrali ve hava kirliliği, EXPO alanı',
  karabuk: 'demir çelik fabrikası ve hava kalitesi, Safranbolu ve miras, üniversite öğrencileri, orman yangını',
  karaman: 'bisküvi ve gıda sanayisi, elma, kuraklık ve obruk, güneş enerjisi, Türkçe ve Dil Bayramı',
  kars: 'Ani ve Sarıkamış, Doğu Ekspresi, kış, hayvancılık, kaşar ve bal, sınır komşuluğu, kaz yetiştiriciliği',
  kastamonu: 'sel ve heyelan, orman ve kereste, sarımsak (Taşköprü), siyez buğdayı, kanyonlar, kıyı ilçelerinin ulaşımı',
  kayseri: 'mobilya ve sanayi, Erciyes, ticaret, pastırma ve mantı, deprem, Kültepe',
  kilis: 'sınır ve göç, zeytin ve üzüm, Öncüpınar Sınır Kapısı, deprem, mutfak',
  kirikkale: 'savunma sanayisi ve iş güvenliği, rafineri, kavşak yolların trafiği, sanayi istihdamı',
  kirklareli: 'ayçiçeği ve buğday, bağcılık, longoz ormanları, sınır kapısı, İğneada kıyısı, sel, sanayi ve dere kirliliği',
  kirsehir: 'Ahilik, Neşet Ertaş ve abdallık geleneği, termal, hayvancılık, lastik sanayisi, kuraklık',
  kocaeli: 'sanayi ve iş kazaları, deprem, körfez kirliliği, limanlar, otoyol trafiği, Kartepe',
  konya: 'kuraklık ve obruk, buğday ve şeker pancarı, sulama, Mevlana anmaları, tarım makinesi sanayisi, hızlı tren, Çatalhöyük',
  kutahya: 'çini ve porselen, termal, kömür ve bor madeni, Simav depremleri, Dumlupınar ve 30 Ağustos',
  malatya: 'kayısı rekoltesi ve don, deprem sonrası konut ve çarşı, Arslantepe, Battalgazi, göç',
  manisa: 'üzüm ve alım fiyatı, beyaz eşya ve elektronik sanayisi, Soma ve maden güvenliği, zeytin, deprem, jeotermal',
  mardin: 'taş mimari ve turizm, sınır ve ticaret, tarımda elektrik ve sulama, çok dilli ve çok inançlı yaşam, deprem',
  mersin: 'liman ve lojistik, narenciye ve muz, Akkuyu Nükleer Santrali, orman yangını, sıcak ve nem, göç, sahil ilçeleri',
  mugla: 'orman yangını, Bodrum, Marmaris ve Fethiye turizmi, su sıkıntısı, kıyı ve imar tartışmaları, termik santraller, arıcılık, tekne kazaları',
  mus: 'ağır kış ve köy yolları, hayvancılık, şeker pancarı, Malazgirt anmaları, lale, deprem',
  nevsehir: 'Kapadokya ve balon uçuşları, turizm çalışanları, patates ve kabak çekirdeği, kaya düşmesi, Hacıbektaş',
  nigde: 'patates ve elma, depolama ve don, Aladağlar, maden, askerî ve sanayi yatırımları, üniversite',
  ordu: 'fındık fiyatı, heyelan ve sel, sahil yolu, yaylalar, arıcılık, Ordu-Giresun Havalimanı',
  osmaniye: 'deprem sonrası konut, yer fıstığı, demir çelik sanayisi, Karatepe-Aslantaş, yayla ve sıcak',
  rize: 'çay alımı ve fiyatı, heyelan ve sel, Ayder ve yaylalarda yapılaşma, havalimanı, liman, balıkçılık',
  sakarya: 'otomotiv sanayisi, deprem, Sapanca Gölü’nün su seviyesi, fındık ve mısır, sel, D-100 ve otoyol trafiği, Taraklı',
  samsun: 'liman ve lojistik, Çarşamba ve Bafra ovaları, 19 Mayıs, tıbbi cihaz sanayisi, sel, balıkçılık, Kızılırmak Deltası',
  sanliurfa: 'Göbeklitepe ve turizm, pamuk, buğday ve sulama, tarımda elektrik, mevsimlik işçiler, genç nüfus ve okul, sıcak, göç',
  siirt: 'fıstık, battaniye ve büryan, baraj ve ulaşım, hayvancılık, kış, Veysel Karani ve Tillo',
  sinop: 'balıkçılık, Ayancık’ta sel, nükleer santral tartışması, tarihî cezaevi, kıyı turizmi, kestane',
  sirnak: 'Habur Sınır Kapısı ve tır kuyruğu, petrol (Gabar), Cudi, hayvancılık ve yaylacılık, kış, genç nüfus',
  sivas: 'kış, demir yolu sanayisi ve hızlı tren, Divriği Ulu Camii, 4 Eylül Kongresi, hayvancılık, kangal, maden',
  tekirdag: 'sanayi ve Ergene kirliliği, Çorlu ve Çerkezköy istihdamı, ayçiçeği ve bağ, deprem, limanlar, köfte, kıyı yazlıkçıları',
  tokat: 'deprem, domates ve üzüm, sel, Ballıca Mağarası, Tokat kebabı, yazma, göç',
  trabzon: 'sahil yolu ve trafik, sel ve heyelan, fındık ve çay, Uzungöl’de yapılaşma, Sümela, liman, balıkçılık, körfez ülkelerinden gelen turist',
  tunceli: 'Munzur Vadisi ve doğa koruma, orman yangını, baraj ve maden tartışmaları, arıcılık, kış, Alevi inanç merkezleri',
  usak: 'tekstil ve geri dönüşüm, deri, battaniye, altın madeni, Karun Hazinesi, sanayi kirliliği',
  van: 'Van Gölü’nün seviyesi ve kirliliği, inci kefali göçü, İranlı turist ve sınır kapısı, deprem, kış ve çığ, kahvaltı kültürü',
  yalova: 'deprem ve kentsel dönüşüm, termal, feribot ve köprü ulaşımı, süs bitkileri, tersaneler, yabancı yerleşik nüfus',
  yozgat: 'tarım ve kuraklık, Çamlık Millî Parkı, göç, hızlı tren, termal, kış ulaşımı',
  zonguldak: 'kömür ocakları ve işçi güvenliği, demir çelik (Ereğli), kaçak ocaklar, heyelan ve sel, göç, Filyos Limanı ve doğal gaz',
}

/** Büyükşehir belediyesi olan 30 il: köy tüzel kişiliği ve il özel idaresi yoktur. */
export const METROPOLITAN_PROVINCES = new Set([
  'adana', 'ankara', 'antalya', 'aydin', 'balikesir', 'bursa', 'denizli', 'diyarbakir', 'erzurum', 'eskisehir',
  'gaziantep', 'hatay', 'istanbul', 'izmir', 'kahramanmaras', 'kayseri', 'kocaeli', 'konya', 'malatya', 'manisa',
  'mardin', 'mersin', 'mugla', 'ordu', 'sakarya', 'samsun', 'sanliurfa', 'tekirdag', 'trabzon', 'van',
])

const CYPRUS_RULE = `KONUM TALİMATI — KIBRIS:
- Kuzeydeki kurumlar Kuzey Kıbrıs Türk Cumhuriyeti'nindir (Cumhurbaşkanlığı, Başbakanlık, Cumhuriyet Meclisi, kaymakamlık, Polis Genel Müdürlüğü); güneydekiler için "Güney Kıbrıs Rum Yönetimi" de. Türkiye'nin aynı adlı kurumlarıyla karıştırma.
- Yeri ilçesiyle ver: Lefkoşa, Gazimağusa, Girne, Güzelyurt, İskele, Lefke. "İl, valilik" deme.
- İzleme listesi: elektrik ve su, asgari ücret ve hayat pahalılığı, üniversiteler ve öğrenciler, turizm, sınır geçişleri, trafik kazaları, Kapalı Maraş, müzakereler.
- Müzakere haberinde iki tarafın ve Birleşmiş Milletler'in sözünü ayrı ayrı ver.`

const COUNTRY_WATCH: Record<string, string> = {
  abd: 'başkanlık, Kongre ve mahkeme kararlarını ayır; eyaleti mutlaka yaz; federal karar ile eyalet kararını karıştırma. İzle: seçim, faiz ve gümrük kararları, göç ve vize, silahlı saldırı, kasırga',
  iran: 'cumhurbaşkanı, dinî lider ve Devrim Muhafızları ayrı makamlardır; resmî ajans bilgisini "İran resmî ajansına göre" diye ver. İzle: nükleer görüşmeler, yaptırımlar, protestolar, idamlar, sınır ticareti',
  rusya: 'Kremlin, Savunma Bakanlığı ve Dışişleri açıklamasını ayır; savaş bilgisini Rusya’nın iddiası olarak ver ve Ukrayna’nın açıklamasını ekle. İzle: savaş, doğal gaz, yaptırımlar, turist ve tarım ticareti',
  ukrayna: 'can kaybı ve ele geçirme bilgisini açıklayan makama bağla, Rusya’nın açıklamasını ayrı ver; bölge ve kenti yaz. İzle: saldırılar, ateşkes ve takas görüşmeleri, tahıl, enerji altyapısı',
  israil: 'hükümet, ordu ve mahkeme açıklamasını ayır; ordunun hedef açıklamasını iddia olarak ver, karşı tarafın ve yardım kuruluşlarının bilgisini ekle. İzle: Gazze, Lübnan, rehineler, iç siyaset, protestolar',
  filistin: 'Gazze ile Batı Şeria’yı, Filistin Yönetimi ile Hamas’ı ayır; can kaybında sayıyı açıklayan kurumu yaz. İzle: sivil durum, insani yardım, ateşkes, yerleşimler, esir takası',
  almanya: 'federal hükümet ile eyalet kararını ayır; eyalet ve kenti yaz. İzle: oradaki Türkiye kökenliler, çalışma izni ve vatandaşlık, seçimler, sanayi ve işten çıkarmalar, emeklilik',
  fransa: 'cumhurbaşkanı, başbakan ve Ulusal Meclis’i ayır. İzle: hükümet ve bütçe, grev ve gösteriler, göç, güvenlik, tarım',
  'birlesik-krallik': 'İngiltere, İskoçya, Galler ve Kuzey İrlanda’yı ayır; "İngiltere" sözünü bütün ülke için kullanma. İzle: hükümet, göç, sağlık sistemi, kraliyet, faiz',
  hindistan: 'eyalet ve kenti yaz; merkez hükümeti ile eyalet hükümetini ayır. İzle: seçim, muson ve sel, ulaşım kazaları, Pakistan sınırı, teknoloji ve uzay',
  nepal: 'bölge ve dağ adını doğru yaz. İzle: deprem, heyelan, dağcılık, uçak kazaları, hükümet değişiklikleri, yurt dışında çalışanlar',
  italya: 'başbakan ile cumhurbaşkanının yetkisini ayır; bölgeyi yaz. İzle: göç ve Akdeniz, yanardağ ve deprem, turizm kısıtlamaları, ekonomi',
  yunanistan: 'hükümet ve sahil güvenlik açıklamasını sahibine bağla; ada ve bölgeyi yaz. İzle: Ege ve göç, Batı Trakya Türkleri, kapıda vize ve turizm, yangın, deprem',
  ispanya: 'özerk bölgeyi yaz; merkezî hükümet ile bölge hükümetini ayır. İzle: sel ve yangın, Katalonya, turizm ve konut protestoları, göç, futbol',
  japonya: 'depremde büyüklük, derinlik ve tsunami uyarısını açıklayan kurumla ver. İzle: deprem, nüfus ve yaşlanma, faiz ve yen, teknoloji, bölge güvenliği',
}
const COUNTRY_ISO: Record<string, string> = { us: 'abd', ir: 'iran', ru: 'rusya', ua: 'ukrayna', il: 'israil', ps: 'filistin', de: 'almanya', fr: 'fransa', gb: 'birlesik-krallik', in: 'hindistan', np: 'nepal', it: 'italya', gr: 'yunanistan', es: 'ispanya', jp: 'japonya' }

export interface LocationInput {
  citySlug?: string | null
  province?: string | null
  district?: string | null
  countrySlug?: string | null
  categoryId?: string | null
}

export function locationRuleBlock(input: LocationInput): string {
  const country = (input.countrySlug ?? '').trim().toLowerCase()
  if (/^kibris-/.test(input.categoryId ?? '') || /^(kibris|kktc|cy)$/.test(country)) return CYPRUS_RULE
  if (country && !/^(tr|turkiye)$/.test(country)) {
    const own = COUNTRY_WATCH[COUNTRY_ISO[country] ?? country]
    return `KONUM TALİMATI — ÜLKE MASASI:
${own ? `- ${own}.\n` : ''}- Ülkeyi ve gerekirse kenti ilk cümlede ver. Yabancı kişi ve kurumu ilk geçişte görevi ya da işleviyle tanıt (kaynakta yazdığı kadar).
- Çatışan tarafların sözünü ayrı cümlelerde ver. Türkiye bağını yalnız kaynakta varsa yaz.
- Yukarıdaki konular izleme listesidir, olgu değildir; kaynakta yoksa habere ekleme.`
  }
  const slug = normalizeCitySlug((input.citySlug || input.province || '').trim())
  const watch = PROVINCE_WATCH[slug]
  if (!watch) return ''
  const name = getCityCategoryName(slug)
  // İlçe ad ya da slug olarak gelebilir; başka ilin ilçesi yazılmaz
  const rawDistrict = (input.district ?? '').trim()
  const district = rawDistrict
    ? (getDistrictsForProvince(slug).find((d) => d.slug === rawDistrict.toLowerCase() || d.name.toLocaleLowerCase('tr-TR') === rawDistrict.toLocaleLowerCase('tr-TR'))?.name ?? '')
    : ''
  return `KONUM TALİMATI — ${name.toLocaleUpperCase('tr-TR')}${district ? ` / ${district.toLocaleUpperCase('tr-TR')}` : ''}:
- Bu şehirde okurun takip ettiği konular: ${watch}. Kaynaktaki olay bunlardan birine değiyorsa o bağı kuran olguyu öne al.
- Bu liste yalnız izleme listesidir, olgu kaynağı değildir: kaynakta geçmeyen yer, ürün, kurum ya da konuyu habere EKLEME.
- ${METROPOLITAN_PROVINCES.has(slug)
    ? 'Büyükşehirdir: büyükşehir belediyesi ile ilçe belediyesini ayır; kırsal yerleşimler resmen mahalledir; il özel idaresi ve il genel meclisi yoktur.'
    : 'Büyükşehir değildir: "büyükşehir belediyesi" yazma; il belediyesi, ilçe ve belde belediyesi, il özel idaresi ve köy muhtarlığını ayır.'}${
    district ? `\n- Haber ${district} ilçesinindir: mahalle, cadde ya da köy adını kaynakta varsa ilk paragrafta ver; başka ilçenin bilgisini katma.` : ''}`
}
