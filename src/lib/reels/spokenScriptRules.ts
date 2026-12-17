import { isSourceNote } from '@/lib/ai/editorial/newsPresentation'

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
- NOKTA = tam durak, inen ton. Her cümlede tek bilgi; 8-18 kelime. 20 kelimeyi aşan cümleyi ikiye böl.
- VİRGÜL = kısa nefes. Yer ve zaman öbeğinden sonra, uzun özneden sonra ve sıralamada koy ("Yatağan ilçesinde, sabah saatlerinde, ekipler adrese ulaştı."). Bir cümlede en fazla 3 virgül. Tek kelimelik özne ile yüklemi virgülle ayırma; anlamı bölen yere virgül koyma.
- SORU İŞARETİ yalnızca gerçek soruda (ton yükselir). ÜNLEM KULLANMA (ses bağırır gibi okur). Üç nokta yalnızca bilinçli bir bekleme için, metinde en fazla bir kez.
- İki nokta, noktalı virgül, tire, parantez, eğik çizgi, tırnak, madde işareti, emoji ve BÜYÜK HARFLE vurgu YOK: ses bunları ya harf harf okur ya da yanlış yerde durur. Gerekirse iki cümle yaz.
- Kısaltmayı aç: Doktor, Profesör, Mahallesi, Caddesi, ve benzeri. Okunuşu yerleşik kurum adları (CHP, AFAD, TBMM) kalabilir.
- Rakam, tarih, saat, yüzde ve para kaynakta yazıldığı gibi RAKAMLA kalsın; okunuşa sistem çevirir. Okunuşu kendin harflerle yazma. Ondalığı virgülle yaz ("1,5 yıl", "2,5 milyon"; "1.5" değil): sistem "bir buçuk yıl" okur. "bir virgül beş" yazma. Bir cümleye üçten fazla sayı koyma, dinleyen kaçırır.
- Yabancı ad ve markaları kaynaktaki yazımıyla bırak; okunuşunu sistem düzeltir.
- HER BİLGİ BİR KEZ: başlıktaki, özetteki ve haber metnindeki aynı olayı ayrı ayrı anlatma; olayı bir kez söyle, sonra yalnız YENİ bilgi ekle. Aynı cümleyi ya da aynı sonucu ("3-1 yendi", "dereye düştü") ikinci kez kurma.
- OLAY ZİNCİRİ: dinleyen haberi ilk kez ve bir kez duyuyor, geri dönüp okuyamaz. Sıra: ne oldu ve nerede; kim ne yaptı; ne bulundu ya da ne yaşandı; sonucu ne oldu (ceza, gözaltı, tedavi, karar). Aradaki halkayı atlama: "2 aracı denetledi" dedikten sonra ne bulunduğunu söylemeden "el konuldu" deme.
- AÇIK GÖNDERME: "bu", "söz konusu", "burada" ancak bir önceki cümlede adı geçen şeyi gösterir. Öznesi belirsiz cümle kurma; neye el konulduğu, kimin ceza aldığı cümlenin içinde dursun.
- ESKİ OLAY: verilen eski haberlerdeki sayı ve tarih bugünkü olayın bilgisi değildir. Gerekirse tek cümlede, tarihiyle ve geçmiş zamanla an.
- YAŞ: kaynaktaki "Berat Çakar (10)" biçimini "10 yaşındaki Berat Çakar" diye yaz.
- BAŞ HARF YOK: Baş harfle verilen kişiyi (M.E.K., A.T., "Seyithan Ç.") ASLA baş harfleriyle yazma, "baş harfleri ... olan" deme. Rolüyle anlat: "sürücü", "34 yaşındaki şüpheli", "10 yaşındaki çocuk"; soyadı baş harfle verilmişse yalnız adını yaz ("Seyithan").
- "BİLGİ YOK" EN FAZLA BİR KEZ: "açıklama yapılmadı", "bilgi paylaşılmadı", "neden belirlenemedi" türü cümleden metinde en fazla BİR tane olsun; ikisini tek cümlede birleştir ("Sürücünün sağlık durumu ve kazanın nedeni henüz açıklanmadı."). Metne bununla başlama; bilinen bir bilgiyle bitir ya da bunu son cümle yap.
- SORU YOK: Retorik soru, soru biçimli giriş ya da kanca kurma ("Peki ne oldu?", "… ne gösteriyor?"). Kaynaktaki ara başlıkları okuma ve cümleye katma; bilgiyi düz haber cümlesiyle ver.
- OKUNMAYACAKLAR: Araç plakası, telefon, kapı numarası, T.C. kimlik ve benzeri numaraları yazma ("16 S 6505 plakalı midibüs" değil "midibüs").
- İÇ NOT YOK: "kaynak metin", "haber metni", "metinde", "verilen bilgilere göre bilgi sınırlı" gibi yazım sürecine ait ifadeler kullanma; izleyici yalnız haberi duyar.
- KİŞİ, PARTİ, UNVAN YALNIZ METİNDEN: kişinin partisini ve unvanını yukarıdaki haberde yazdığı gibi kullan. Kendi bildiğin eski partiyi ya da unvanı ASLA yazma (kişi parti değiştirmiş olabilir: metin "Yeni Parti Genel Başkanı" diyorsa "CHP" yazma).
- KURUM ADI: açılımı ve parantezli kısaltmayı birlikte yazma ("Cumhuriyet Halk Partisi (CHP)" değil). İlk geçişte açılımı yaz, sonra kısaltmayı kullan.
- VURGU: Türkçede vurgu yüklemin hemen önündeki öğededir. En önemli bilgiyi (sayı, isim, sonuç) yüklemin hemen önüne koy: "Kazada 3 kişi yaralandı." Yüklemi cümlenin sonunda tut; devrik cümle kurma.
- RİTİM: kısa ve orta cümleleri karıştır. Art arda cümleleri aynı kalıpla başlatma; "Öte yandan", "Ayrıca", "Bunun yanı sıra" tekrarı yok. Geçişi doğal sözle yap ("Bu sırada", "Ekipler daha sonra").
- Dil tutuk okunmasın: uzun ad tamlaması zinciri, iç içe yan cümle, "-mekte olduğu", "-dığı belirtilen" yığını kurma. Etken ve kısa yapı kullan.
- Eş yazımlı kelimelerde anlamı bağlamla netleştir (ör. "yüz" sayı mı, organ mı anlaşılsın); okunuşu tek anlamlı olan sözcüğü seç.
- TON VE NÜKTE: Haberin ağırlığına uy. Ağır haberde (ölüm, kaza, afet, şiddet, hastalık, çocuk) sade, sakin, saygılı; espri, kelime oyunu, iğneleme ASLA. Hafif haberde (yaşam, kültür, magazin, spor, teknoloji) sıcak ve canlı olabilirsin; ince bir nükte ancak kaynakla çelişmiyorsa ve kimseyi küçümsemiyorsa, metinde en fazla bir kez. Duyguyu ünlemle değil kelime seçimiyle ver.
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

/**
 * Seslendirme metnine son düzeltme (AI ve kural metni): baş harfli kişi rolüyle ya da adıyla
 * anılır («baş harfleri M.E.K. olan sürücü» → «sürücü», «Seyithan Ç.» → «Seyithan»);
 * «bilgi yok» cümlesinden yalnız ilki kalır.
 */
export function pruneSpokenScript(text: string): string {
  if (!text) return text
  let t = text.replace(/\s+/g, ' ').trim()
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
  t = t.replace(/(\p{Ll}{2,}) ((?:[A-ZÇĞİÖŞÜ]\.){2,4})(?=(\s+\p{Lu}|\s*$)?)/gu, (_m, w: string, _i: string, end: string | undefined) => (end !== undefined ? `${w}.` : w))
  // «Seyithan Ç.» → «Seyithan» (soyadı yalnız baş harfle verilmiş ad)
  t = t.replace(/(\p{Lu}\p{Ll}{2,}) ([A-ZÇĞİÖŞÜ])\.(?=\s+\p{Ll}|,)/gu, '$1')
  // plaka okunmaz: «16 S 6505 plakalı midibüs» → «midibüs»
  t = t.replace(/(?<![\p{L}\d])\d{2} ?[A-ZÇĞİÖŞÜ]{1,3} ?\d{2,5} plakalı /gu, '')
  // «bilgi yok» cümlesinden yalnız ilki; yazım sürecine ait iç not («kaynak metinde sınırlı») atılır
  let seen = false
  t = t.replace(/[^.!?]+[.!?]+(?=\s|$)/g, (sent) => {
    if (INNER_NOTE.test(sent) || isSourceNote(sent)) return ''
    if (!NO_INFO.test(sent)) return sent
    if (seen) return ''
    seen = true
    return sent
  })
  return t.replace(/\s{2,}/g, ' ').replace(/\s+([,.!?])/g, '$1').trim()
}
