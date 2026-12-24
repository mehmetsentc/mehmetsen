/**
 * KİŞİ ADI ≠ YER (24 Ara 2026)
 *
 * «Ekrem İmamoğlu» Adana/İmamoğlu'na, «Mehmet Aydın» Aydın'a düşüyordu: konum bulucular il/ilçe adını
 * görünce kişi mi yer mi diye bakmıyordu. Bu modül kişi adı olarak geçen yer adlarını metinden siler;
 * bütün konum bulucular metni önce buradan geçirir. Yapay zekâ çağırmaz.
 *
 * Kararsız kalınca konum boş bırakılır: yanlış il, eksik ilden kötüdür.
 */
import { TURKISH_PROVINCES } from '@/constants/cities'
import { PROVINCE_DISTRICTS } from '@/constants/turkishDistricts'

const fold = (s: string) =>
  s.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const set = (s: string) => new Set(s.trim().split(/\s+/).map(fold))

const PROVINCES = new Map(TURKISH_PROVINCES.map((p) => [fold(p.name), p.slug]))
const DISTRICTS = new Map<string, Set<string>>()
for (const [province, list] of Object.entries(PROVINCE_DISTRICTS)) {
  for (const d of list) {
    const k = fold(d.name)
    if (k === 'merkez' || k.includes(' ')) continue
    DISTRICTS.set(k, (DISTRICTS.get(k) ?? new Set()).add(province))
  }
}
const isPlaceName = (k: string) => PROVINCES.has(k) || DISTRICTS.has(k)
const EXACT = new Set(
  [...TURKISH_PROVINCES.map((p) => p.name), ...Object.values(PROVINCE_DISTRICTS).flatMap((l) => l.map((d) => d.name))].map((n) => n.toLocaleLowerCase('tr-TR')),
)
/** «araç» Kastamonu/Araç, «Köşe» Gümüşhane/Köse değildir: yer adı büyük harfle ve kendi harfleriyle yazılır. */
const CASE_ENDING = /^(?:[dt][ae]n?|[nyd]?[iu]n|n?[ae]|[dt]aki|[dt]eki)$/
const stems = (k: string) => [...Array(Math.max(0, k.length - 3)).keys()].map((n) => k.slice(0, n + 3)).filter((x) => CASE_ENDING.test(k.slice(x.length)))
const notPlaceSpelling = (t: Token) =>
  // «köşeden», «karşın»: ekli küçük harfli sözcük (yer adına gelen ek kesme işaretiyle ayrılır)
  (!isCap(t.word) && !t.suffix && stems(t.key).some(isPlaceName)) ||
  isPlaceName(t.key) && ((!isCap(t.word) && !t.suffix) || (/[çğışöüÇĞİŞÖÜ]/.test(t.word) && !EXACT.has(t.word.toLocaleLowerCase('tr-TR'))))

/** Yaygın ön adlar: ardından gelen yer adı soyadıdır («Mehmet Aydın», «Elif Bursa»). */
const GIVEN = set(`
Abdullah Abdurrahman Abdülkadir Adem Adil Adnan Ahmet Akif Akın Alev Ali Alican Alihan Alp Alparslan Alper Alperen Altan Anıl Arda Arif Aras Arzu Aslan Aslı Asuman Asya Ata Atakan Atilla Ayberk Aycan Ayça Ayfer Ayhan Ayla Aylin Aynur Aysel Aysun Ayşe Ayşegül Ayşenur Ayten Aytaç Azra Azize
Bahadır Bahar Bahri Baki Banu Baran Barış Bartu Başak Batuhan Bayram Bedri Begüm Behçet Bekir Belgin Bengü Beren Berat Berk Berkay Berkan Berke Berna Berrin Besim Betül Beyza Bilal Bilge Binali Birol Buğra Buket Burak Burcu Burçin Burhan Buse Büşra Bülent
Cafer Cahit Can Canan Candan Caner Cansu Celal Cem Cemal Cemil Cemile Cengiz Cenk Cevdet Ceren Ceyda Cihan Cihat Coşkun Cüneyt
Çağatay Çağla Çağlar Çağrı Çetin Çiğdem
Damla Davut Defne Demet Derya Devlet Didem Dilan Dilara Dilek Doğa Doğan Doğukan Dursun Duygu
Ebru Ece Ecem Eda Efe Ege Ekrem Ela Elçin Elif Elvan Emel Emin Emine Emir Emrah Emre Emrullah Enes Engin Enver Ercan Erdal Erdem Erdinç Eren Ergin Ergün Erhan Erkan Erkin Erman Erol Ersan Ersin Ersun Ertan Ertuğrul Esat Esen Eser Esin Esma Esra Evren Eylem Eylül Eymen Eyüp Ezgi
Fadime Fahrettin Fahri Faik Faruk Fatih Fatma Fazıl Ferda Ferdi Ferhat Feride Feridun Ferit Fevzi Fikret Filiz Firdevs Fuat Funda Furkan
Galip Gamze Gizem Gonca Gökay Gökçe Gökhan Gökmen Gönül Görkem Gülay Gülben Gülcan Gülden Gülnur Gülseren Gülsüm Gülşen Gülten Günay Gürkan Gürsel Güven
Habib Hacer Hacı Hakan Hakkı Haldun Halil Halim Halime Halit Haluk Hamdi Hamit Hamza Handan Hande Harun Hasan Hatice Haydar Hayri Hayrettin Hikmet Hilal Hilmi Hulusi Hülya Hüseyin Hüsamettin Hüsnü
İbrahim İdris İhsan İlhami İlhan İlkay İlker İlknur İlyas İnci İpek İrem İrfan İsa İshak İsmail İsmet İzzet Işıl Işık
Kaan Kadir Kadriye Kamil Kamuran Kasım Kayhan Kazım Kemal Kenan Kerem Kerim Koray Korhan Kübra Kürşat
Lale Latif Levent Leyla Lütfi Lütfü
Mahir Mahmut Mansur Mazhar Medine Mehmet Melek Melih Melike Melis Meltem Meral Mert Merve Meryem Mesut Mete Metehan Metin Mevlüt Mine Miraç Mithat Muammer Muazzez Muhammed Muhammet Muharrem Muhittin Muhsin Murat Musa Mustafa Mutlu Muzaffer Müge Müjdat Müjde Müslüm Müslim
Naci Nadir Nail Naim Nalan Namık Nazan Nazım Nazlı Necati Necdet Necip Necla Necmettin Necmi Nermin Neslihan Neşe Nevin Nevzat Nihal Nihat Nilay Nilgün Nilüfer Niyazi Nur Nuran Nuray Nurcan Nurettin Nurgül Nuri Nursel Nurten
Oğuz Oğuzhan Okan Okay Oktay Olcay Onur Orçun Orhan Osman Ozan
Ömer Önder Özcan Özge Özgür Özkan Özlem Öznur
Pelin Pervin Pınar Poyraz
Rabia Rafet Ragıp Rahmi Ramazan Raşit Rasim Recai Recep Refik Reha Remzi Resul Reşat Reyhan Rıdvan Rıfat Rıza Rukiye Rüştü Rüya
Sabri Sadettin Sadık Sadullah Safiye Saim Sait Salih Saliha Salim Sami Samet Savaş Sebahattin Seda Sedat Sefa Selahattin Selami Selçuk Selda Selim Selin Selma Sema Semih Semra Sena Serap Seray Sercan Serdar Serhat Serkan Sermet Sertaç Server Sevcan Sevda Sevgi Sevil Sevim Seyfi Seyit Sezai Sezen Sezer Sezgin Sibel Simge Sinan Sinem Soner Songül Suat Sude Süleyman Sümeyye Süreyya
Şaban Şadiye Şafak Şahin Şebnem Şenay Şengül Şenol Şerafettin Şeref Şerife Şevket Şeyma Şükrü
Taha Tahir Tahsin Talat Talha Tamer Tanju Taner Tansu Tarık Tayfun Tayfur Tayyar Tayyip Temel Teoman Tevfik Tolga Tolunay Tuba Tuğba Tuğçe Tuna Tuncay Tunç Turan Turgay Turgut Turhan Tülay Tülin Türkan
Ufuk Uğur Ulaş Umut Utku
Ümit Ümran Ünal
Vahit Vedat Veli Veysel Veysi Volkan Vural
Yağmur Yahya Yakup Yalçın Yaren Yasemin Yasin Yaşar Yavuz Yekta Yeliz Yeşim Yiğit Yunus Yusuf Yücel Yüksel
Zafer Zehra Zeki Zekeriya Zeliha Zerrin Zeynel Zeynep Ziya Zuhal Zübeyde Zühal Zülfü
`)

/** Soyadı, ad ya da günlük sözcük olarak da yaygın iller ve ilçeler: çıplak geçiş yer kanıtı sayılmaz. */
const NAME_LIKE = set(`
Aydın Karaman Batman
İmamoğlu Fatih Kartal Yıldırım Çınar Bozkurt Selçuk Baykan Güney Selim Ceyhan Seyhan Dicle Ilgaz Ulaş Korkut Erdemli Aksu Akkuş Altınordu Kemer Kozan Kaman Kale Keskin Kılıçkaya Korgan Kumru
Demirci Demirözü Sarıkaya Akyurt Akıncılar Taşkent Taşova Karakoçan Yavuzeli Osmaneli Orhaneli Menderes Kemalpaşa Köse Genç Göle Saray Sincan Şahinbey Şehitkamil Yeşilyurt Yenice Alaca Bayat Bulanık Kargı Talas Toprakkale
Merkezefendi Edremit Muradiye Mudanya Sultanbeyli Sultangazi Gaziemir Hasanbeyli Tufanbeyli Ömerli Dursunbey Karacabey Gökçebey Alaplı Çelikhan Doğanşehir Kahta Akdeniz Çamlıyayla Polateli Turgutlu Turgutreis Araç Pazar Ulus Susuz Hamur Kiraz Adalar Çay Bala Han Sur Bor Mut Kaş Can Of Tire Orta Olur Serik Kaynarca Ergene Körfez İliç Beşiktaş Başakşehir Kasımpaşa Osmangazi Orhangazi Altındağ Arsin Kırklar Tuzla Pendik Şile
`)
/** Ön ad olarak da kullanılanlar: «Aydın Doğan», «Fatih Yaşlı», «Selçuk İnan» */
const FIRST_NAME_LIKE = set('Aydın Fatih Selçuk Selim Çınar Ceyhan Seyhan Dicle Ilgaz Ulaş Korkut Yıldırım Kartal Menderes')

/** Adın hemen ardından gelince yer olduğunu kesinleştiren sözcük kökleri */
const PLACE_NOUN =
  /^(?:ilce|ili$|ilin|iline|ilind|il$|merkez|belediye|buyuksehir|vali|kaymakam|emniyet|jandarma|cumhuriyet|adliye|baro|devlet|sehir|havaliman|havaalan|otogar|tren|gar$|gari|milletvekil|universite|muftu|defterdar|organize|ticaret|sanayi|esnaf|ovasi|korfez|otoyol|karayol|yolu|cevre|sahil|liman|kalesi|cezaev|il-|egitim|numune|asliye|agir|sulh|idare|bolge|gazete|kent|halk|ve$)/
/** «Pazaryeri Mahallesi», «Buca Caddesi»: ilçe değil, başka yerdeki mahalle ya da sokaktır */
const STREET_NOUN = /^(?:mahalle|mah$|cadde|cad$|sokak|sokag|sok$|bulvar|koyu|mevki|apartman|sitesi|sehit)/
const TITLE_WORD =
  /^(?:bakan|bakani|baskan|baskani|baskanvekili|avukat|av|doktor|dr|doc|prof|op|uzm|sanik|supheli|mudur|muduru|hakem|futbolcu|oyuncu|oyuncusu|yazar|yazari|sanatci|sarkici|turkucu|komutan|komutani|sozcusu|uyesi|sayin|hoca|hocasi|profesor|gazeteci|sunucu|muhtar|muhtari|surucu|surucusu|sofor|isci|ogretmen|imam|sehit|direktor|direktoru|teknik|antrenor|yonetmen|is insani|sekreteri|savci|hakim|polis|astsubay|uzman|cavus|vekili)$/
const HONORIFIC = /^(?:bey|beye|beyin|hanim|hanimin|hoca|hocanin|ailesi)$/

type Token = { start: number; end: number; word: string; key: string; suffix: string; gap: string; initial: boolean }

const TOKEN = /(\p{L}+)(?:['’‘`´](\p{L}+))?/gu
const isCap = (w: string) => /^\p{Lu}/u.test(w)
const isUpper = (w: string) => w.length > 1 && w === w.toLocaleUpperCase('tr-TR')

function tokenize(text: string): Token[] {
  const out: Token[] = []
  let last = 0
  for (const m of text.matchAll(TOKEN)) {
    const gap = text.slice(last, m.index)
    out.push({
      start: m.index!, end: m.index! + m[1]!.length, word: m[1]!, key: fold(m[1]!), suffix: fold(m[2] ?? ''), gap,
      initial: out.length === 0 || /[.!?…:;\n"“”«»|]/.test(gap),
    })
    last = m.index! + m[0].length
  }
  return out
}

/** «'da, 'de, 'daki, 'nda»: yer bildirir; «'dan» kişi için de kullanılır («İmamoğlu'dan açıklama») */
const isLocative = (s: string) => /^n?[dt][ae](?:ki\p{L}*|ydi|yken|dir)?$/u.test(s)
const isAblative = (s: string) => /^n?[dt][ae]n$/.test(s)
const isDative = (s: string) => /^[yn]?[ae]$/.test(s)

type Use = 'place' | 'person' | 'weak'

function classify(ts: Token[]): Map<Token, Use> {
  const uses = new Map<Token, Use>()
  const known = new Set<string>()
  const firm = new Set<string>()
  // «G.Saray», «F.Karagümrük»: kısaltılmış kulüp ya da kişi adı
  const abbreviated = (t: Token, i: number) => t.gap === '.' && ts[i - 1]?.word.length === 1 && isPlaceName(t.key)
  ts.forEach((t, i) => { if (notPlaceSpelling(t) || abbreviated(t, i)) uses.set(t, 'person') })
  const places = ts.map((t, i) => [t, i] as const).filter(([t]) => isCap(t.word) && isPlaceName(t.key) && !uses.has(t))
  // «·»: önceki geçişte silinen ad (işlev kendi çıktısında aynı sonucu verir)
  const joined = (t: Token | undefined) => !!t && /^[ \t\u00a0·]+$/.test(t.gap)

  for (const [t, i] of places) {
    const prev = joined(t) && !ts[i - 1]?.suffix ? ts[i - 1] : undefined
    const before = joined(t) ? ts[i - 1] : undefined
    const next = joined(ts[i + 1]) ? ts[i + 1] : undefined
    const like = NAME_LIKE.has(t.key)
    const owner = before && DISTRICTS.get(t.key)?.has(PROVINCES.get(before.key) ?? '')
    const noun = !!next && !t.suffix && PLACE_NOUN.test(next.key)
    const ilce = !!next && (/^ilce/.test(next.key) || (!t.suffix && /^(?:ili|iline|ilinde|ilinin)$/.test(next.key)))
    const dateline = /^\s*\(\s*\p{Lu}/u.test(ts[i + 1]?.gap + (ts[i + 1]?.word ?? '')) && !t.suffix
    let use: Use
    if (ilce || owner) use = 'place'
    else if (next && !t.suffix && STREET_NOUN.test(next.key)) {
      uses.set(t, 'person')
      continue
    }
    else if (isLocative(t.suffix)) use = 'place'
    else if (prev && isCap(prev.word) && GIVEN.has(prev.key) && (like || !t.suffix)) use = 'person'
    else if (noun || dateline) use = 'place'
    else if (like && next && HONORIFIC.test(next.key)) use = 'person'
    else if (like && prev && TITLE_WORD.test(prev.key)) use = 'person'
    else if (
      like && prev && isCap(prev.word) && !prev.initial && prev.word.length > 2 && !isPlaceName(prev.key) &&
      !PLACE_NOUN.test(prev.key) && (!isUpper(prev.word) || isUpper(t.word))
    ) use = 'person'
    else if (
      FIRST_NAME_LIKE.has(t.key) && !t.suffix && next && isCap(next.word) && !isPlaceName(next.key) &&
      (!isUpper(next.word) || isUpper(t.word))
    ) {
      // «Aydın Adnan Menderes Üniversitesi»: ardındaki büyük harfli dizi kurum adıyla bitiyorsa yerdir
      let n = i + 1
      while (n < i + 5 && joined(ts[n]) && isCap(ts[n]!.word) && !PLACE_NOUN.test(ts[n]!.key)) n++
      use = n < i + 5 && joined(ts[n]) && isCap(ts[n]!.word) ? 'place' : 'person'
    }
    else use = 'weak'
    uses.set(t, use)
    if (use === 'person') known.add(t.key)
    if (use === 'place') firm.add(t.key)
  }

  // İlin kendi ilçesi de geçiyorsa («Aydın … Nazilli») il adı yerdir
  const provinceHasDistrict = (k: string) => {
    const slug = PROVINCES.get(k)
    return !!slug && places.some(([p]) => p.key !== k && !NAME_LIKE.has(p.key) && uses.get(p) !== 'person' && DISTRICTS.get(p.key)?.has(slug))
  }
  const provinceMentioned = (k: string) => places.some(([p]) => PROVINCES.has(p.key) && uses.get(p) !== 'person' && DISTRICTS.get(k)?.has(PROVINCES.get(p.key)!))
  for (const [t] of places) {
    if (uses.get(t) !== 'weak') continue
    const like = NAME_LIKE.has(t.key)
    let place: boolean
    if (known.has(t.key)) place = !like && firm.has(t.key)
    // Çıplak ilçe adı ancak ilçe başka yerde yer olarak geçiyorsa ya da ili de anılıyorsa sayılır
    else if (!like) place = PROVINCES.has(t.key) || firm.has(t.key) || isDative(t.suffix) || isAblative(t.suffix) || provinceMentioned(t.key)
    else place = firm.has(t.key) || provinceHasDistrict(t.key) || (PROVINCES.has(t.key) && (isAblative(t.suffix) || isDative(t.suffix)))
    uses.set(t, place ? 'place' : 'person')
  }
  return uses
}

/** Birden çok alanı (başlık, özet, gövde) birlikte değerlendirir: ad gövdede, soyadı başlıkta olabilir. */
export function maskPersonPlaceNamesIn(parts: string[]): string[] {
  const sep = '\n\n'
  const text = parts.join(sep)
  // Harf düzeni silinmiş metinde (hepsi küçük) kişi/yer ayrımı yapılamaz
  if (!/\p{Lu}/u.test(text)) return parts
  let out = text
  for (const [t, use] of classify(tokenize(text))) {
    // Uzunluk korunur; harf olmayan işaret hiçbir yer kalıbıyla eşleşmez
    if (use === 'person') out = out.slice(0, t.start) + '·'.repeat(t.end - t.start) + out.slice(t.end)
  }
  let at = 0
  return parts.map((p) => {
    const piece = out.slice(at, at + p.length)
    at += p.length + sep.length
    return piece
  })
}

/** Kişi adı olarak geçen il/ilçe adlarını siler; büyük/küçük harfi korunmuş metin ister. */
export function maskPersonPlaceNames(text: string): string {
  // Konum motoru aynı metni 81 il için art arda sorar: son sonuç saklanır
  if (last?.text !== text) last = { text, masked: maskPersonPlaceNamesIn([text])[0]! }
  return last.masked
}
let last: { text: string; masked: string } | null = null
