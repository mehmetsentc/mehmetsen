/**
 * KATEGORİ TASARIMLARI (17 Ara 2026, kullanıcı onaylı) — her kategoriye TEK, gerçekten farklı tasarım.
 * Eski 341 kalıp aynı alt bölümü çiziyordu; yerlerine bu 30 tasarım geçti. Saf modül (istemci + sunucu + test).
 * Çizim: categoryDesignDraw.ts · «saglik» mevcut Net Bakış düzenini kullanır.
 */
import type { ReelMusic } from './reelOptions'

export const CATEGORY_DESIGNS = [
  { id: 'son_dakika', name: 'Son Dakika', note: 'Kırmızı zemin, beyaz etiket, büyük harf başlık', when: 'son dakika gelişmesi', music: 'sondakika' },
  { id: 'gundem', name: 'Gündem', note: 'Lacivert zemin, başlığın yanında kırmızı çizgi', when: 'gündem ve genel haber', music: 'kurumsal' },
  { id: 'yerel', name: 'Yerel Haber', note: 'Kiremit rengi zemin, ev silüetleri, yer adı', when: 'il, ilçe, belediye ve mahalle haberi', music: 'akustik' },
  { id: 'asayis', name: 'Asayiş', note: 'Siyah zemin, sarı-siyah güvenlik şeridi', when: 'asayiş, adliye, operasyon, soruşturma', music: 'sakin' },
  { id: 'kaza', name: 'Trafik Kazası', note: 'Açık gri zemin, reflektör üçgeni, kırmızı-beyaz viraj levhaları, fren izi; müziksiz', when: 'trafik kazası: araç çarpışması, devrilme, zincirleme kaza', music: 'none' },
  { id: 'siyaset', name: 'Siyaset', note: 'Mor zemin, meclis sıraları, serif başlık', when: 'siyaset, meclis, seçim', music: 'kurumsal' },
  { id: 'dunya', name: 'Dünya', note: 'Koyu turkuaz zemin, küre çizgileri', when: 'dış haber, diplomasi, savaş', music: 'kurumsal' },
  { id: 'ekonomi', name: 'Ekonomi · Borsa · Kripto', note: 'Koyu zemin, grafik çizgisi (yön haberden)', when: 'ekonomi, borsa, döviz, altın, kripto', music: 'kurumsal' },
  { id: 'emlak', name: 'Emlak & Konut', note: 'Açık mavi plan kâğıdı, ev çizimi', when: 'konut, kira, emlak', music: 'modern' },
  { id: 'kariyer', name: 'İş & Kariyer', note: 'Mavi zemin, çanta simgesi', when: 'iş ilanı, personel alımı, şirket haberi', music: 'kurumsal' },
  { id: 'teknoloji', name: 'Teknoloji & Bilim', note: 'Gece moru zemin, devre çizgileri', when: 'teknoloji, bilim, internet, yapay zekâ', music: 'modern' },
  { id: 'saglik', name: 'Sağlık (Net Bakış)', note: 'Açık zemin, yeşil bant; görsel bulanıktan nete açılır', when: 'sağlık, hastalık, tedavi', music: 'sakin' },
  { id: 'egitim', name: 'Eğitim', note: 'Çizgili defter, kalem, fosforlu başlık', when: 'sınav, okul, üniversite', music: 'akustik' },
  { id: 'cevre', name: 'Çevre & Enerji', note: 'Orman yeşili zemin, tepeler ve yapraklar', when: 'çevre, iklim, enerji, doğa, hayvan', music: 'akustik' },
  { id: 'tarim', name: 'Tarım', note: 'Zeytin yeşili tarla sıraları, başaklar', when: 'tarım, hasat, hayvancılık', music: 'akustik' },
  { id: 'oyun', name: 'Oyun & Espor', note: 'Piksel geçiş, can kalpleri, neon yazı', when: 'video oyunu, espor', music: 'enerjik' },
  { id: 'magazin', name: 'Magazin', note: 'Fuşya zemin, yıldız parıltıları, serif başlık', when: 'ünlüler, magazin, influencer', music: 'modern' },
  { id: 'spor', name: 'Spor', note: 'Lacivert zemin, turuncu hız şeritleri', when: 'futbol dışındaki spor haberi', music: 'enerjik' },
  { id: 'futbol', name: 'Futbol', note: 'Çim zemin; haberde skor varsa skor tabelası', when: 'futbol, maç sonucu, transfer', music: 'enerjik' },
  { id: 'kultur', name: 'Kültür & Sanat', note: 'Krem zemin, altın süsleme, serif başlık', when: 'sergi, kitap, müze, tiyatro, tarih', music: 'sakin' },
  { id: 'muzik', name: 'Müzik & Konser', note: 'Koyu mor zemin, renkli ses çubukları', when: 'müzik, konser, sanatçı, albüm', music: 'enerjik' },
  { id: 'sinema', name: 'Sinema & Dizi', note: 'Siyah zemin, film şeridi, klaket', when: 'film, dizi, televizyon', music: 'sakin' },
  { id: 'yasam', name: 'Yaşam', note: 'Şeftali rengi dalgalar, kalp', when: 'genel yaşam haberi, şehir ve gündelik hayat', music: 'akustik' },
  { id: 'yasam_hikaye', name: 'Yaşam · İnsan Hikâyesi', note: 'Leylak zemin, iri tırnak işareti, serif başlık', when: 'bir kişinin hikâyesi: meslek, başarı, azim, ilginç yaşam', music: 'akustik' },
  { id: 'yasam_ev', name: 'Yaşam · Ev & Pratik Bilgi', note: 'Nane yeşili zemin, iğneli not kâğıdı ve onay kutuları', when: 'evde pratik bilgi, öneri, temizlik, dekorasyon, tasarruf', music: 'akustik' },
  { id: 'yasam_moda', name: 'Yaşam · Moda & Güzellik', note: 'Pudra pembesi zemin, askı çizimi, terzi mezurası', when: 'moda, güzellik, bakım, giyim', music: 'modern' },
  { id: 'yasam_aile', name: 'Yaşam · Anne, Çocuk & Aile', note: 'Açık gök mavisi zemin, balonlar ve oyuncak bloklar', when: 'anne, bebek, çocuk, aile, evlilik (üzücü olay değil)', music: 'akustik' },
  { id: 'astroloji', name: 'Astroloji', note: 'Gece mavisi, burç simgesi (haberdeki burç)', when: 'burç yorumu, astroloji', music: 'sakin' },
  { id: 'gastronomi', name: 'Gastronomi', note: 'Krem zemin, kareli masa örtüsü', when: 'yemek, tarif, restoran', music: 'akustik' },
  { id: 'otomobil', name: 'Otomobil & Ulaşım', note: 'Asfalt grisi, hız göstergesi, yol çizgisi', when: 'otomobil, akaryakıt, ulaşım, yol durumu (kaza değil)', music: 'modern' },
  { id: 'meteoroloji', name: 'Meteoroloji', note: 'Mavi zemin, bulutlar; derece haberde varsa yazılır', when: 'hava durumu, yağış, fırtına', music: 'modern' },
  { id: 'deprem', name: 'Deprem', note: 'Koyu kahve zemin, sismik çizgi; büyüklük haberden', when: 'deprem', music: 'sakin' },
  { id: 'turizm', name: 'Turizm & Gezi', note: 'Kum rengi zemin, kartpostal ve mektup kenarı', when: 'turizm, gezi, tatil', music: 'akustik' },
  { id: 'din', name: 'Din & İnanç', note: 'Zümrüt yeşili zemin, altın kemerler', when: 'din, kandil, ramazan, bayram', music: 'sakin' },
  { id: 'etkinlik', name: 'Etkinlikler', note: 'Sarı zemin, konfeti; tarih haberde varsa takvim', when: 'etkinlik, festival, fuar', music: 'enerjik' },
] as const satisfies ReadonlyArray<{ id: string; name: string; note: string; when: string; music: ReelMusic }>

export type CategoryDesignId = (typeof CATEGORY_DESIGNS)[number]['id']
/** Net Bakış'ı çizen kalıp tanımının düzeni */
export const NET_DESIGN: CategoryDesignId = 'saglik'

const IDS: ReadonlySet<string> = new Set(CATEGORY_DESIGNS.map((d) => d.id))
export const isCategoryDesign = (v: unknown): v is CategoryDesignId => typeof v === 'string' && IDS.has(v)
export const categoryDesign = (id: CategoryDesignId) => CATEGORY_DESIGNS.find((d) => d.id === id)!

const fold = (s: string) =>
  s.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** Kategori kimliği ya da adı → tasarım (ilk eşleşen). «yerel-» ve «kibris-» ön eki atılır. */
const RULES: Array<[RegExp, CategoryDesignId]> = [
  [/^son-dakika/, 'son_dakika'],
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
  [/turizm|gezi|seyahat|tatil/, 'turizm'],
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

/** Genel yaşam haberinde başlığa göre özel tasarım (ilk eşleşen); hiçbiri değilse «yasam». */
const LIFE_RULES: Array<[RegExp, CategoryDesignId]> = [
  [/\b(moda|modasi|kiyafet|elbise|cilt|makyaj|guzellik|defile|sac-(bakim|model|renk))/, 'yasam_moda'],
  [/\b(nasil|yollari|yontemi|puf-nokta|ipucu|ipuclari|oneriler|nelere-dikkat|ne-yapmali|temizli|evde|evini|tasarruf|pratik)/, 'yasam_ev'],
  [/\b(yasindaki|usta|ustasi|yildir|yillik|hayal|basari|basardi|ilk-kadin|hikaye|azm|gonullu|meslegi|zanaat|on-yargi)/, 'yasam_hikaye'],
  [/\b(anne|baba|bebek|cocuk|aile|ikiz|dugun|evlilik|evlen|torun)/, 'yasam_aile'],
]

/** Vefat, ağır asayiş gibi hassas haberde neşeli tasarım kullanılmaz (konfeti, yıldız, skor…). */
const FESTIVE: ReadonlySet<CategoryDesignId> = new Set<CategoryDesignId>(['son_dakika', 'oyun', 'magazin', 'spor', 'futbol', 'muzik', 'sinema', 'yasam', 'yasam_hikaye', 'yasam_ev', 'yasam_moda', 'yasam_aile', 'astroloji', 'gastronomi', 'turizm', 'etkinlik', 'emlak', 'kariyer'])

export type DesignNews = { categoryId?: string | null; headline?: string | null; summary?: string | null; breaking?: boolean; sensitive?: boolean }

export function designFor(news: DesignNews): CategoryDesignId {
  const d = pick(news)
  return news.sensitive && FESTIVE.has(d) ? 'gundem' : d
}

function pick(news: DesignNews): CategoryDesignId {
  if (news.breaking) return 'son_dakika'
  const raw = fold(news.categoryId ?? '')
  const c = raw.replace(/^(yerel|kibris)-(?!haber)/, '')
  // deprem haberi her kategoride kendi tasarımıyla — yalnız haberin konusu depremse (başlıkta geçiyorsa)
  if (/deprem(?!\s*(konut|evler))|büyüklüğünde/u.test((news.headline ?? '').toLocaleLowerCase('tr-TR')) && !/spor|futbol|sinema|dizi/.test(c)) return 'deprem'
  if (isTrafficAccident(news.headline) && !/spor|futbol|sinema|dizi|oyun|formula|deprem/.test(c)) return 'kaza'
  const h = fold(news.headline ?? '')
  for (const [re, id] of RULES) if (re.test(c)) {
    if (id === 'spor' && !OTHER_SPORT.test(c) && isFootball(news)) return 'futbol'
    return id === 'yasam' ? LIFE_RULES.find(([r]) => r.test(h))?.[1] ?? id : id
  }
  for (const [re, id] of HEADLINE_RULES) if (re.test(h)) return id
  return /^(yerel|kibris)/.test(raw) ? 'yerel' : 'gundem'
}
