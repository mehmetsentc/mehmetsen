import { mendSentences } from '@/lib/text/brokenSentence'
import { maskInnerDots, unmaskDots } from '@/lib/text/sentenceDots'
import { isSourceNote } from '@/lib/ai/editorial/newsPresentation'
import { isRelation, personRoles, roleFor } from './personRole'
import { dropPlates } from './ttsNormalize'

/**
 * Seslendirme metni yazım kuralları — yapay zekâ sesiyle (Google / Gemini / Trendyol-TTS)
 * okunacak her metnin YAZARINA verilir (Reels editörü, Hikâye / anlatım videosu, AI Stüdyo
 * film ve uzun video).
 *
 * Ses motorları metnin anlamını değil biçimini okur: nerede duracağını, tonu ne zaman
 * indirip kaldıracağını yalnızca noktalamadan çıkarır. Bu yüzden yazar metni «kulak için»
 * kurmalı. Rakam / kısaltma / yabancı ad okunuşunu sonra `toSpokenTurkish` düzeltir; yazar
 * bunları ses için elle yazmaya çalışmaz (yanlış tahmin ekrana da düşer).
 */
export const SPOKEN_SCRIPT_RULES = `SESLENDİRME YAZIMI (bu metin yapay zekâ sesiyle okunacak; ses nerede duracağını, tonunu ve vurgusunu YALNIZCA noktalamadan ve cümle yapısından çıkarır):
- NOKTA = tam durak, inen ton. Her cümlede bir ana bilgi; çoğunlukla 8-22 kelime. 25 kelimeyi aşan cümleyi ikiye böl.
- VİRGÜL = kısa nefes. Yer ve zaman öbeğinden sonra, uzun özneden sonra ve sıralamada koy ("Yatağan ilçesinde, sabah saatlerinde, ekipler adrese ulaştı."). Bir cümlede en fazla 3 virgül. Tek kelimelik özne ile yüklemi virgülle ayırma; anlamı bölen yere virgül koyma.
- ÜNLEM: dinleyeni yakalayan giriş cümlesinde ve haberin dönüm noktasında kullanılabilir ("Enkaz altında zamana karşı yarış başladı!", "Ancak canlı yayında işler karıştı!"); metinde EN FAZLA 3. Ölüm, çocuk, hastalık gibi ağır haberde ünlem YOK. Arka arkaya ünlem (!!) yok.
- SORU İŞARETİ yalnızca gerçek soruda (ton yükselir). Üç nokta yalnızca bilinçli bir bekleme için, haberin kırılma noktasından hemen önce; metinde en fazla iki kez.
- İki nokta, noktalı virgül, tire, parantez, eğik çizgi, tırnak, madde işareti, emoji ve BÜYÜK HARFLE vurgu YOK: ses bunları ya harf harf okur ya da yanlış yerde durur. Gerekirse iki cümle yaz.
- SÖZÜN SAHİBİ: tırnak seste duyulmaz, bu yüzden kişinin sözünü tırnağını silip olduğu gibi bırakma. Dolaylı aktar ve üçüncü kişiye çevir: "Benimle uğraşanlar hayatını kaybediyor" sözü "Kendisiyle uğraşanların hayatını kaybettiğini öne sürdü" olur ("ben, bana, benim, bizim" kalmaz). Doğrudan söz ancak kısa ve çarpıcıysa, metinde en fazla bir kez, sahibi önde ve "dedi" ile: "Oktar, bana vız geldi, tırıs gitti dedi." Sunucu birinci kişiyle konuşmaz.
- Kısaltmayı aç: Doktor, Profesör, Mahallesi, Caddesi, ve benzeri. Okunuşu yerleşik kurum adları (CHP, AFAD, TBMM) kalabilir.
- Rakam, tarih, saat, yüzde ve para kaynakta yazıldığı gibi RAKAMLA kalsın; okunuşa sistem çevirir. Okunuşu kendin harflerle yazma. Ondalığı virgülle yaz ("1,5 yıl", "2,5 milyon"; "1.5" değil): sistem "bir buçuk yıl" okur. "bir virgül beş" yazma. Bir cümleye üçten fazla sayı koyma, dinleyen kaçırır.
- Yabancı ad ve markaları kaynaktaki yazımıyla bırak; okunuşunu sistem düzeltir.
- HER BİLGİ BİR KEZ: başlıktaki, özetteki ve haber metnindeki aynı olayı ayrı ayrı anlatma; olayı bir kez söyle, sonra yalnız YENİ bilgi ekle. Aynı cümleyi ya da aynı sonucu ("3-1 yendi", "dereye düştü") ikinci kez kurma.
- OLAY ZİNCİRİ: dinleyen haberi ilk kez ve bir kez duyuyor, geri dönüp okuyamaz. Sıra: ne oldu ve nerede; kim ne yaptı; ne bulundu ya da ne yaşandı; sonucu ne oldu (ceza, gözaltı, tedavi, karar). Aradaki halkayı atlama: "2 aracı denetledi" dedikten sonra ne bulunduğunu söylemeden "el konuldu" deme.
- AÇIK GÖNDERME: "bu", "söz konusu", "burada" ancak bir önceki cümlede adı geçen şeyi gösterir. Öznesi belirsiz cümle kurma; neye el konulduğu, kimin ceza aldığı cümlenin içinde dursun.
- ESKİ OLAY: verilen eski haberlerdeki sayı ve tarih bugünkü olayın bilgisi değildir. Gerekirse tek cümlede, tarihiyle ve "-mişti" ile an.
- GEÇMİŞİN ZAMAN EKİ (zorunlu): bugünkü haber "-di" ile söylenir ("ceza verildi", "tutuklandı"). O haberden ÖNCE olup bitmiş her şey, yani gelişme haberinde olayın kendisi ve önceki adımları, "-mişti" ile söylenir: "yapıldı" değil "yapılmıştı", "öldürdü" değil "öldürmüştü", "kaçtı" değil "kaçmıştı", "edildi" değil "edilmişti". "-di" ile söylenen eski olay dinleyene bugün olmuş gibi gelir. YANLIŞ: "Sanığa müebbet verildi. Demir, eşini evde vurdu ve kaçtı." DOĞRU: "Sanığa müebbet verildi. Demir, eşini evde vurmuş ve kaçmıştı." Olayın kendisi bugünün haberiyse "-di" kalır. Tutuklama, gözaltı ve operasyon haberinde ihbar, takip, arama, yakalama ve sevk AYNI haberin parçasıdır, "-di" ile söylenir: "Ekipler 28 kişiyi yakaladı. Şüpheliler gözaltına alındı." ("yakalamıştı" YANLIŞ).
- YAŞ: kaynaktaki "Berat Çakar (10)" biçimini "10 yaşındaki Berat Çakar" diye yaz.
- BAŞ HARF YOK: Baş harfle verilen kişiyi (M.E.K., A.T., "Seyithan Ç.") ASLA baş harfleriyle yazma, "baş harfleri ... olan" deme. Rolüyle anlat: "sürücü", "34 yaşındaki şüpheli", "10 yaşındaki çocuk"; soyadı baş harfle verilmişse yalnız adını yaz ("Seyithan"). Kaynak kişinin kim olduğunu söylüyorsa ONU yaz: "arkadaşı E.A. (36)" → "36 yaşındaki arkadaşı", "eşi", "komşusu", "iş arkadaşı". "36 yaşındaki kişi", "evdeki kişi" YANLIŞTIR: dinleyen kimden söz edildiğini anlamaz. "Kişi" yalnız kaynakta kim olduğu hiç yazmıyorsa kullanılır.
- "BİLGİ YOK" EN FAZLA BİR KEZ: "açıklama yapılmadı", "bilgi paylaşılmadı", "neden belirlenemedi" türü cümleden metinde en fazla BİR tane olsun; ikisini tek cümlede birleştir ("Sürücünün sağlık durumu ve kazanın nedeni henüz açıklanmadı."). Metne bununla başlama; bilinen bir bilgiyle bitir ya da bunu son cümle yap.
- SORU EN FAZLA İKİ YERDE: 1) merak kuran tek bir soru, cevabını hemen sonraki cümleler verecekse ("Ancak sevgilisi gerçekten var mı?"); 2) kapanışta izleyiciye tek soru ("Peki sizce bu büyük bir aşk mı, yoksa milyonluk bir dolandırıcılık mı?"). Bu ikisi yalnız hafif ya da tartışmalı haberde (magazin, dizi ve TV, insan hikâyesi, spor, ilginç olay); ölüm, çocuk, hastalık, afet, suç mağduru haberinde soru YOK. Metne soruyla başlama. Kaynaktaki ara başlıkları okuma ve cümleye katma.
- KİM KİME: cezayı alan sanık, ölen kişi değildir. "Hayatını kaybeden gence 2 yıl hapis" YANLIŞ; "hayatını kaybeden gencin davasında sanığa 2 yıl hapis" DOĞRU. Aynı soyadlı yakını konuşuyorsa yakınlığını ve adını yaz ("Baba Yusuf Sezan … söyledi"); yalnız soyadı yazarsan ölen kişi konuşmuş gibi anlaşılır.
- OKUNMAYACAKLAR: Araç plakası, telefon, kapı numarası, T.C. kimlik ve benzeri numaraları yazma ("16 S 6505 plakalı midibüs" değil "midibüs").
- İÇ NOT YOK: "kaynak metin", "haber metni", "metinde", "verilen bilgilere göre bilgi sınırlı" gibi yazım sürecine ait ifadeler kullanma; izleyici yalnız haberi duyar.
- KİŞİ, PARTİ, UNVAN YALNIZ METİNDEN: kişinin partisini ve unvanını yukarıdaki haberde yazdığı gibi kullan. Kendi bildiğin eski partiyi ya da unvanı ASLA yazma (kişi parti değiştirmiş olabilir: metin "Yeni Parti Genel Başkanı" diyorsa "CHP" yazma).
- KURUM ADI: açılımı ve parantezli kısaltmayı birlikte yazma ("Cumhuriyet Halk Partisi (CHP)" değil). İlk geçişte açılımı yaz, sonra kısaltmayı kullan.
- VURGU VE SÖZ DİZİMİ: önce yer, sonra olay, en sonda yüklem. Yeni duyulan olay adı (yıldırım, yangın, kar, kavga) yükleme bitişik durur: "3 eve yıldırım düştü", "fabrikada yangın çıktı". "Yıldırım 3 eve düştü" ve "yangın bir fabrikada çıktı" DEVRİKTİR. Sayı, saydığı kişi ya da şeyle birlikte yalnız cümlenin asıl haberi oysa yüklemin önüne gelir: "Kazada 3 kişi yaralandı."
- RİTİM: kısa ve orta cümleleri karıştır. Art arda cümleleri aynı kalıpla başlatma; "Öte yandan", "Ayrıca", "Bunun yanı sıra" tekrarı yok. Geçişi doğal sözle yap ("Bu sırada", "Ekipler daha sonra").
- Dil tutuk okunmasın: uzun ad tamlaması zinciri, iç içe yan cümle, "-mekte olduğu", "-dığı belirtilen" yığını kurma. Etken ve kısa yapı kullan.
- Eş yazımlı kelimelerde anlamı bağlamla netleştir (ör. "yüz" sayı mı, organ mı anlaşılsın); okunuşu tek anlamlı olan sözcüğü seç.
- TON VE NÜKTE: Haberin ağırlığına uy. Ağır haberde (ölüm, kaza, afet, şiddet, hastalık, çocuk) sade, sakin, saygılı; espri, kelime oyunu, iğneleme ASLA. Hafif haberde (yaşam, kültür, magazin, spor, teknoloji) sıcak ve canlı olabilirsin; ince bir nükte ancak kaynakla çelişmiyorsa ve kimseyi küçümsemiyorsa, metinde en fazla bir kez. Duyguyu önce kelime seçimiyle ver; ünlemi yalnız yukarıdaki sınırla kullan.
- Selamlama, "bu haberde", "detaylar linkte", "takipte kalın" gibi kalıplar yok (görev ayrıca istemedikçe). İlk cümle dinleyeni yakalasın, son cümle net bir kapanış olsun.`

/**
 * Metindeki noktalamanın sese zarar veren tekrarlarını sadeleştirir (ekran yazısını
 * bozmayan, kurala bağlı son düzeltme): «!!!» → «!», «?!» → «?», «..» → «.», «,,» → «,»,
 * noktalamadan önceki boşluk, noktalamadan sonra eksik boşluk.
 */
export function tidyScriptPunctuation(s: string): string {
  if (!s) return s
  return s
    .replace(/\?\s*!+|!+\s*\?/g, '?')
    .replace(/!{2,}/g, '!')
    .replace(/\?{2,}/g, '?')
    .replace(/(?<!\.)\.\.(?!\.)/g, '.')
    .replace(/,\s*,+/g, ',')
    .replace(/\s+([,.!?…;:])/g, '$1')
    .replace(/([,!?…;:])(?=\p{L})/gu, '$1 ')
    .replace(/(?<=\p{Ll})\.(?=\p{Lu})/gu, '. ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

const INITIALS = String.raw`(?:[A-ZÇĞİÖŞÜ]\.\s?){1,4}`
/** «kullanan», «çalışan»: ardından kişi adı bekleyen sıfat-fiil («başkan», «uzman» değil). */
const isParticiple = (w: string) => /[ae]n$/u.test(w) && !/(?:başkan|uzman|kaptan|çoban|öğretmen|eleman|teğmen|pehlivan|müezzin|hizmetkâran)$/u.test(w)
/** «açıklama yapılmadı», «bilgi paylaşılmadı», «belirlenemedi» türü «henüz bilinmiyor» cümleleri. */
const INNER_NOTE = /kaynak metin|haber metni|metinde (?:yer )?(?:almıyor|geçmiyor|sınırlı)/iu
const NO_INFO = /(açıklama|bilgi|ayrıntı|detay)\p{L}*\s(?:[^.!?]*\s)?(yapılmadı|paylaşılmadı|verilmedi|açıklanmadı|bulunmuyor|yok)(?!\p{L})|belirlenemedi|henüz (bilinmiyor|netlik kazanmadı|açıklanmadı)/iu

const VOWELS = 'aeıioöuüâîû'
/** Basit ünlü uyumuyla hâl eki: «kişi» + gen → «kişinin», «sürücü» + dat → «sürücüye». */
export function inflectTr(word: string, kase: 'gen' | 'dat' | 'acc' | 'loc' | 'abl' | null): string {
  if (!kase) return word
  const lw = word.toLocaleLowerCase('tr-TR')
  const v = [...lw].reverse().find((c) => VOWELS.includes(c)) ?? 'e'
  const back = 'aıouâû'.includes(v)
  const round = 'ouöü'.includes(v)
  const endsV = VOWELS.includes(lw.slice(-1))
  const hard = /[çfhkpsşt]$/u.test(lw)
  const i4 = back ? (round ? 'u' : 'ı') : round ? 'ü' : 'i'
  const a2 = back ? 'a' : 'e'
  const d = hard ? 't' : 'd'
  switch (kase) {
    case 'gen': return word + (endsV ? `n${i4}n` : `${i4}n`)
    case 'dat': return word + (endsV ? `y${a2}` : a2)
    case 'acc': return word + (endsV ? `y${i4}` : i4)
    case 'loc': return word + d + a2
    case 'abl': return word + d + a2 + 'n'
  }
}
/** Kesme işaretinden sonraki ekin hâli («'nın» → gen, «'ya» → dat …). */
export function caseOfSuffix(suffix: string): 'gen' | 'dat' | 'acc' | 'loc' | 'abl' | null {
  const x = suffix.toLocaleLowerCase('tr-TR')
  if (/^n?[ıiuü]n/u.test(x)) return 'gen'
  if (/^n?[dt][ae]n/u.test(x)) return 'abl'
  if (/^n?[dt][ae]/u.test(x)) return 'loc'
  if (/^y?[ae]/u.test(x)) return 'dat'
  if (/^y?[ıiuü]/u.test(x)) return 'acc'
  return null
}

const inflectRole = (role: string, suffix: string | undefined): string => {
  const kase = suffix ? caseOfSuffix(suffix) : null
  if (!kase) return role
  if (!isRelation(role)) return inflectTr(role, kase)
  const back = 'aıou'.includes([...role].reverse().find((c) => VOWELS.includes(c)) ?? 'e')
  const last = role.slice(-1)
  return `${role}n${{ gen: `${last}n`, acc: last, dat: back ? 'a' : 'e', loc: back ? 'da' : 'de', abl: back ? 'dan' : 'den' }[kase]}`
}
/** Baş harfli ya da «35 yaşındaki kişi» diye anılan kişiyi kaynaktaki yeriyle yazar; rol bulunamazsa metne dokunmaz. */
function nameRoles(text: string, source: string): string {
  const people = personRoles(source)
  if (!people.length) return text
  const cap = (pre: string, s: string) => (pre === '' || /[.!?]\s*$/u.test(pre) ? s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1) : s)
  // Önünde rol zaten yazılıysa («sürücü M.K.», «36 yaşındaki şüpheli E.A.») aşağıdaki kurallar baş harfi siler
  const many = String.raw`(?:[A-ZÇĞİÖŞÜ]\.\s?){2,4}`
  let t = text.replace(new RegExp(String.raw`(^|[.!?]\s+|\p{L}+,?\s)(?:(\d{1,3}) yaşındaki )?(${many})(?:\s*\((\d{1,3})\))?(?:['’](\p{Ll}+))?`, 'gu'), (m, pre: string, a1: string | undefined, ini: string, a2: string | undefined, suf: string | undefined, at: number, all: string) => {
    const role = roleFor(people, { initials: ini })
    const next = all.slice(at + m.length)
    const before = pre.trim().replace(/,$/, '').toLocaleLowerCase('tr-TR')
    if (!role || role.split(' ').pop() === before || /^\s*(?:isimli|adlı|adındaki|olarak bilinen|olan)/u.test(next)) return m
    if (/^\p{Ll}/u.test(pre) && !isParticiple(before) && !/^(?:ve|ile|ise|da|de|sonra|ardından|için|olan)$/u.test(before)) return m
    const age = a1 ?? a2
    const gap = /\s$/.test(m) && !suf ? ' ' : ''
    return `${pre}${cap(pre, `${age ? `${age} yaşındaki ` : ''}${inflectRole(role, suf)}`)}${gap}`
  })
  t = t.replace(/(?<!\d)(\d{1,3}) yaşındaki (?:bir )?kişi(nin|yi|ye|de|den)?(?!\p{L})/gu, (m, age: string, suf: string | undefined) => {
    const role = roleFor(people, { age })
    return role ? `${age} yaşındaki ${inflectRole(role, suf)}` : m
  })
  return t
}

/**
 * Seslendirme metnine son düzeltme (AI ve kural metni): baş harfli kişi rolüyle ya da adıyla
 * anılır («baş harfleri M.E.K. olan sürücü» → «sürücü», «Seyithan Ç.» → «Seyithan»);
 * «bilgi yok» cümlesinden yalnız ilki kalır. `source` (kaynak ve haber metni) verilirse kişi oradaki yeriyle anılır:
 * «36 yaşındaki kişi» değil «36 yaşındaki arkadaşı»; «kişi» yalnız kaynakta hiçbir bilgi yoksa kalır.
 */
export function pruneSpokenScript(text: string, source = ''): string {
  if (!text) return text
  let t = text.replace(/\s+/g, ' ').trim()
  t = nameRoles(t, source || text)
  // 26 Ara 2026 (canlı Konak): «30 yaşındaki T.T. gözaltına alındı» → «30 yaşındaki gözaltına alındı» oluyordu
  t = t.replace(new RegExp(String.raw`(\d{1,3} yaşındaki) ${INITIALS}(?:\s*['’](\p{Ll}+))?(?=(\s*)(\p{L}|[,.!?]|$))`, 'gu'), (m, age: string, suf: string | undefined, _gap: string, next: string) =>
    `${age} ${suf ? inflectTr('kişi', caseOfSuffix(suf)) : 'kişi'}${!suf && (next === '' || /\p{Lu}/u.test(next)) ? '.' : ''}${/\s$/.test(m) ? ' ' : ''}`)
  // Model adı kendisi atladıysa: «26 yaşındaki ve 24 yaşındaki iki şüpheli», «30 yaşındaki gözaltına alındı»
  t = t.replace(/(\d{1,3}) yaşındaki (ve|ile) (?=\d{1,3} yaşındaki (?:iki|\p{Ll}+l[ae]r)(?!\p{L}))/gu, '$1 $2 ')
  t = t.replace(/(\d{1,3} yaşındaki) (?=(?:gözaltına|tutuklan|yakalan|hayatını|yaralan|hastaneye|serbest|adliyeye)\p{L}*)/gu, '$1 kişi ')
  // 22 Ara 2026 (Sakarya kayıp kadın): ekli baş harf «kayıp olan G.A.'nın» ad silinip «olan'nın» kalıyordu
  t = t.replace(new RegExp(String.raw`(?<!\p{L})(\p{Ll}{2,}) ${INITIALS}\s*['’](\p{Ll}+)`, 'gu'), (_m, w: string, suf: string) =>
    isParticiple(w) ? `${w} ${inflectTr('kişi', caseOfSuffix(suf))}` : inflectTr(w, caseOfSuffix(suf)))
  t = t.replace(new RegExp(String.raw`(^|[.!?]\s+)${INITIALS}\s*['’](\p{Ll}+)`, 'gu'), (_m, pre: string, suf: string) => `${pre}Bu ${inflectTr('kişi', caseOfSuffix(suf))}`)
  // «Baş harfleri M.E.K. olan sürücünün» → «Sürücünün»
  t = t.replace(new RegExp(String.raw`(^|[.!?]\s+|\s)(baş harfleri|ismi|adı)\s+${INITIALS}\s*olan\s+(\p{L})`, 'giu'), (_m, pre: string, _w: string, c: string) =>
    `${pre}${/^$|[.!?]/.test(pre) ? c.toLocaleUpperCase('tr-TR') : c}`)
  // «tırı kullanan A.O. (61) yaralandı» → «tırı kullanan 61 yaşındaki kişi», «sürücü A.O. (61)» → «61 yaşındaki sürücü»
  t = t.replace(new RegExp(String.raw`(?<!\p{L})(\p{Ll}{2,}) ${INITIALS}\s*\((\d{1,3})\)`, 'gu'), (_m, w: string, age: string) => (isParticiple(w) ? `${w} ${age} yaşındaki kişi` : `${age} yaşındaki ${w}`))
  // «iş yerinde çalışan M.D. taburcu edildi» → «iş yerinde çalışan kişi taburcu edildi»
  t = t.replace(new RegExp(String.raw`(?<!\p{L})(\p{Ll}{2,}) ${INITIALS}(?=\s*\p{Ll}|,)`, 'gu'), (m, w: string) => (isParticiple(w) ? `${w} kişi${/\s$/.test(m) ? ' ' : ''}` : m))
  // «… yaralandı. A.T. taburcu edildi.» → «… yaralandı. Bu kişi taburcu edildi.»
  t = t.replace(new RegExp(String.raw`([.!?]\s+)${INITIALS}\s*(?!(?:isimli|adlı|olarak bilinen))(?=\p{Ll})`, 'gu'), '$1Bu kişi ')
  // «sürücü M.E.K.» / «M.E.K. isimli sürücü» → «sürücü»
  t = t.replace(new RegExp(String.raw`(?<![\p{L}\d.])${INITIALS}\s*(?:isimli|adlı|olarak bilinen)\s+`, 'gu'), '')
  t = t.replace(/(\p{Ll}{2,}) ((?:[A-ZÇĞİÖŞÜ]\.){2,4})(?!\s*['’])(?=(\s+\p{Lu}|\s*$)?)/gu, (_m, w: string, _i: string, end: string | undefined) => (end !== undefined ? `${w}.` : w))
  // «Seyithan Ç.» → «Seyithan» (soyadı yalnız baş harfle verilmiş ad)
  t = t.replace(/(\p{Lu}\p{Ll}{2,}) ([A-ZÇĞİÖŞÜ])\.(?=\s+\p{Ll}|,)/gu, '$1')
  // plaka okunmaz: «16 S 6505 plakalı midibüs» → «midibüs»
  t = dropPlates(t)
  // «bilgi yok» cümlesinden yalnız ilki; yazım sürecine ait iç not («kaynak metinde sınırlı») atılır
  let seen = false
  t = maskInnerDots(t).replace(/[^.!?]+[.!?]+(?=\s|$)/g, (sent) => {
    if (INNER_NOTE.test(sent) || isSourceNote(sent)) return ''
    if (!NO_INFO.test(sent)) return sent
    if (seen) return ''
    seen = true
    return sent
  })
  return mendSentences(unmaskDots(t).replace(/\s{2,}/g, ' ').replace(/\s+([,.!?])/g, '$1').trim())
}
