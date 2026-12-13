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
- Rakam, tarih, saat, yüzde ve para kaynakta yazıldığı gibi RAKAMLA kalsın; okunuşa sistem çevirir. Okunuşu kendin harflerle yazma. Bir cümleye üçten fazla sayı koyma, dinleyen kaçırır.
- Yabancı ad ve markaları kaynaktaki yazımıyla bırak; okunuşunu sistem düzeltir.
- HER BİLGİ BİR KEZ: başlıktaki, özetteki ve haber metnindeki aynı olayı ayrı ayrı anlatma; olayı bir kez söyle, sonra yalnız YENİ bilgi ekle. Aynı cümleyi ya da aynı sonucu ("3-1 yendi", "dereye düştü") ikinci kez kurma.
- YAŞ: kaynaktaki "Berat Çakar (10)" biçimini "10 yaşındaki Berat Çakar" diye yaz. Baş harfle verilen kişiyi (A.T., B.Y.) baş harfleriyle okutma; "10 yaşındaki çocuk", "34 yaşındaki şüpheli" diye anlat.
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
