import { DEATH_LANGUAGE_RULE, neutralizeSocialText } from '@/lib/social/sensitiveNews'
import { naturalOrder } from '@/lib/text/wordOrder'

/**
 * NaHaber manşet dili — çarpıcı olgu başlıkta, ucuz şok yok.
 * Okuyucu başlıktan ne olduğunu görür ve detayı okumak ister.
 */

export const NAHABER_HEADLINE_STYLE = `MANŞET SÖZLEŞMESİ (agresif gazete manşeti — çarpıcı olgu + dürüstlük):
- Başlık haberi saklamaz. Okuyucu başlıktan ne olduğunu görsün ve ayrıntıyı okumak istesin.
- Haberin EN YENİ ve EN ÖNEMLİ DOĞRULANMIŞ OLGUSUNU (bugün olanı) başlığa koy; en çarpıcı olgu bu ise o: hayatını kaybeden/yaralı sayısı, tutar, karar, isim, skor, el konulan mal, ceza, tarih. Sayı, olay İLK KEZ duyuruluyorsa ya da sayının kendisi yeniyse şarttır; daha önce duyurulmuş can kaybı / yaralı / kurtarılan sayısı manşete girmez, spotta kalır.
- KAYNAĞIN MANŞETİ YOL GÖSTERİR: kaynağın manşeti yeni bir bilgi duyuruyorsa (yeni ayrıntı, iddia, ilan, belge, görüntü, ihmal) haberin konusu ODUR ve bizim manşet de onu söyler. Kaynak abartılı ya da üstü kapalı yazmışsa sözcüğünü değil OLGUSUNU al: somut karşılığını gövdeden bul.
- TAKİP HABERİ: Olay daha önce yaşandıysa manşet YENİ GELİŞMEYİ söyler (tutuklama, rapor, karar, açıklama). İlk günün can kaybı/yaralı sayısını ve "çarpıştı / hayatını kaybetti" olgusunu manşette tekrar etme. Yeni olgu yalnız kişinin adıysa KİMLİK cümlesi kur ("…ölü bulunan kişinin Bilal Karabudak olduğu belirlendi"). Yeni gelişme yoksa kaynağın manşetindeki olguyu tam cümleyle yaz; olguyu atıp yüklemsiz isim öbeği bırakma.
- ANA TEMA: manşet kaynağın ANA KONUSUNU söyler; kaynak çok konuyu anlatıyorsa içlerinden en çarpıcı tek ayrıntıyı seçip manşet yapma. Kaynağın kendi manşetine taşıdığı bilgi "tek ayrıntı" sayılmaz, ana konudur. TOPLU / ÖZET HABERDE (haftanın maçları, puan durumu, toplu sonuçlar, bülten) manşet genel tabloyu verir: birden çok takımı ya da sonucu kapsar.
- TARAFSIZ: Taraf tutan sıfat, yorum, suçlama yok; iddiayı sahibine atfet ("…iddia edildi", "…açıkladı").
- Jenerik ve üstü kapalı manşet YASAK. "Büyük kaza", "önemli gelişme", "dikkat çeken karar", "flaş iddia" olayı söylemez.
- Kaza, yangın, saldırı, deprem, operasyon: yer + sonuç aynı başlıkta. 5 kişi hayatını kaybettiyse "büyük kaza" yazma; "5 kişi hayatını kaybetti" yaz.
- ÖLÜM DİLİ: ${DEATH_LANGUAGE_RULE} Yalnızca kaynakta tırnak içindeki doğrudan alıntı aynen kalır.
- KİMLİK HABERİ: Kaynak "ölü bulunan / hayatını kaybeden kişinin kimliği belli oldu" diyorsa manşet KİMLİĞİ söyler: "Yatağan'da evinde ölü bulunan kişinin Adnan Demir olduğu belirlendi". "Adnan Demir'in kimliği belirlendi" YANLIŞ: ismi yazıp "kimliği belirlendi" demek anlamsızdır.
- Manşet, spot ve gövde YALNIZCA kaynaktaki olayı anlatır. Masa arşivindeki ya da ilgili haber listesindeki başka bir olayı (farklı kişi, yaş, mahalle, tarih) bu habere ekleme, "ikinci vaka" diye bağ kurma.
- 6-12 kelime, maks 85 karakter. Kişi veya kurum + fiil + çarpıcı sonuç. Nokta koyma.
- MANŞET TAM CÜMLEDİR: çekimli yüklemle biter (…bulundu, …tutuklandı, …açıkladı, …başlıyor) ya da "Yer/olay: yüklemli sonuç" yapısındadır. Sıfat-fiil + isimle bitmez; okur "ne oldu?" diye sormamalı. Sığmıyorsa ayrıntıyı at, yüklemi atma.
- Tıklayınca AYNI olay çıksın. Kaynakta yoksa sayı, sır, gizli liste, niyet UYDURMA.
- Üslup SES KARTINA uyar. Üstü kapalı manşet talimatı yürürlükten kalktı.
- YASAK: ŞOK, SKANDAL, DEHŞET, KORKUNÇ, İNANILMAZ, FLAŞ, büyük harf spam, hakaret, yalan vaat.
İYİ: "Ankara'da zincirleme kaza: 5 kişi hayatını kaybetti"
İYİ: "Fon soruşturmasında 5 villaya el konuldu"
İYİ: "TCMB faizi yüzde 50'de sabit bıraktı"
KÖTÜ: "Büyük kaza" (5 kişi hayatını kaybetmişken sayıyı sakladı)
KÖTÜ: "Karaman'da tırla çarpışan motokurye öldü" → İYİ: "Karaman'da tırla çarpışan motokurye hayatını kaybetti"
KÖTÜ: "Ankara'da trafik alarmı"
KÖTÜ (yarım): "Efeler'de evinde hayatını kaybetmiş halde bulunan 60 yaşındaki Bilal Karabudak" → İYİ: "Efeler'de 60 yaşındaki Bilal Karabudak evinde hayatını kaybetmiş halde bulundu"
KÖTÜ: "ŞOK! Korkunç kaza can aldı"
İYİ (hafta özeti): "Süper Lig'de 16. hafta: Beşiktaş kazandı, Galatasaray ve Fenerbahçe puan kaybetti"
KÖTÜ (hafta özeti): "Beşiktaş'tan üç gol" (bütün haftayı tek maça indirdi)
İYİ (takip): "Küçükçekmece'deki kazada otomobil sürücüsü tutuklandı"
KÖTÜ (takip): "Küçükçekmece'de motosiklet otomobille çarpıştı: 21 yaşındaki sürücü hayatını kaybetti" (10 gün önceki olay yeni gibi)
İYİ (yeni ayrıntı; kaynak: "Çöken binayla ilgili skandal detay ortaya çıktı: Bu ilanla satmaya çalışmışlar"): "Konya'da çöken binadaki daire 4 milyon 150 bin liraya satışa çıkarılmış"
İYİ (değerlendirme; kaynak: "Galibiyetin ardından 'günün en büyük kaybedeni' diyerek açıkladı"): "Serkan Korkmaz, 7-0'lık maçta Deniz Gül'ü günün kaybedeni olarak gösterdi"
KÖTÜ (değerlendirme): "Galatasaray, Muşspor'u 7-0 mağlup etti" (yorum haberi maç sonucuna döndü, kaynağın haberi kayboldu)
KÖTÜ (yeni ayrıntı): "Karatay'da çöken binada 2 kişi hayatını kaybetti, 11 kişi kurtarıldı" (bilinen bilanço, kaynağın haberi kayboldu)`.trim()

/**
 * Yapay zekânın yazdığı başlık / spot / özet için son, kurala bağlı düzeltme (talimata rağmen
 * "öldü" yazarsa). Metin gövdesine uygulanmaz: tırnaklı doğrudan alıntılar değiştirilmemeli.
 */
export function neutralNewsLine(s: string): string {
  return s ? fixIdentityHeadline(naturalOrder(neutralizeSocialText(s), s, true)) : s
}

const PERSON_NAME = String.raw`\p{Lu}\p{Ll}+(?:\s+\p{Lu}\p{Ll}+){1,2}`
const IDENTITY_RE = new RegExp(
  String.raw`(^|[\s,:;])(\p{L}+(?:an|en|daki|deki|taki|teki))\s+(${PERSON_NAME})['’]\p{Ll}{1,4}\s+kimliği\s+(belirlendi|belli oldu|tespit edildi|ortaya çıktı)`,
  'u',
)

/**
 * «…hayatını kaybeden Adnan Demir'in kimliği belirlendi» → «…hayatını kaybeden kişinin
 * Adnan Demir olduğu belirlendi». İsmi yazıp «kimliği belirlendi» demek anlamsız; haber
 * ölü bulunan kişinin kim olduğunu söyler. Yalnızca ismin önünde sıfat-fiil varsa
 * (kaybeden, bulunan, yaşındaki …) dokunur.
 */
export function fixIdentityHeadline(s: string): string {
  if (!s || !/kimliği/u.test(s)) return s
  return s.replace(IDENTITY_RE, (_m, pre: string, part: string, name: string, verb: string) => `${pre}${part} kişinin ${name} olduğu ${verb}`)
}

/** Sosyal paylaşım manşeti + özet — OG/story overlay ve feed caption. */
export const NAHABER_SOCIAL_SHARE_STYLE = `SOSYAL PAYLAŞIM (manşet + özet net ayrılsın):
- socialHeadline = görsel/story MANŞETİ: çarpıcı olgu (sayı, isim, karar); kancayı saklama; max 100 karakter; nokta yok
- socialStorySummary = PAYLAŞIM ÖZETİ (manşetin altı): 1-2 TAM cümle; kim/ne/nerede (etki yalnız haberde yazıyorsa); max 200
- socialCaption = feed AÇIKLAMASI: başlığı tekrarlama; arka plan + ayrıntı (etki yalnız haberde yazıyorsa); 400-700 karakter
- Push başlığı kısa kanca (max 60) ama olayı söylesin; push metni tek net cümle (max 120)
- Meta CTA YASAK: haberimizde, tıkla, devamı, işte detaylar
- YASAK: ŞOK, SKANDAL, DEHŞET, sahte vaat
- Görsel/video için ayrı alt + dosya adı üret; dosya adı kısa-slug + uzantı`.trim()

/** Son kelime yüklem gibi mi: geçmiş / duyulan geçmiş / şimdiki / gelecek / geniş zaman, ek-fiil, var-yok, bulunma hâli. */
const PREDICATE_END = /(?:[dt][ıiuü](?:k|m|n|nız|niz|nuz|nüz|lar|ler)?|m[ıiuü]ş(?:[dt][ıiuü]r|lar|ler)?|[ıiuü]?yor(?:lar|du|muş)?|[ae]c[ae]k(?:lar|ler|t[ıi]r)?|[dt][ıiuü]r|[ae]r|[ıiuü]r|ma[zk]|me[zk]|mal[ıi]|mel[ıi]|[dt][ae]|var|yok|değil|oldu|olacak|hazır|açık|kapalı)(?:lar|ler)?$/iu
/** Cümle içinde sıfat-fiil (…bulunan, …kaybeden, …yaralanan, …yaşadığı, …kaybetmiş halde). Küçük harfle başlayan, kesme işaretsiz sözcük. */
const PARTICIPLE = /(?<![\p{L}'’])\p{Ll}{2,}(?:[lnyr][ae]n|eden|[dt][ıiuü]ğ[ıiuü]|[ae]c[ae]ğ[ıi]|m[ıiuü]ş\s+halde)\s/u
/** Kişiyi anlatan son sözcük: özel ad ya da «adam, kadın, çocuk…» */
const PERSON_END = /^(?:\p{Lu}\p{L}+|kişi(?:ler)?|adam|kadın|çocuk|genç|sürücü|öğrenci|işçi|yaşlı|bebek|anne(?:si)?|baba(?:sı)?|çocuğu|eşi|kızı|oğlu)$/u

/**
 * Yüklemsiz, yarım manşet: «Efeler'de evinde hayatını kaybetmiş halde bulunan 60 yaşındaki Bilal Karabudak».
 * Sıfat-fiil öbeği bir kişiyi anlatıp kişinin adıyla (ya da «adam, kadın…») bitiyor, yüklem yok.
 * Gazete üslubundaki isim manşetleri («…uyum çağrısı», «…üç gazeteden tepki») yarım sayılmaz.
 */
export function isVerblessHeadline(s: string): boolean {
  const t = s.replace(/\s+/g, ' ').replace(/[\s.!…]+$/u, '').trim()
  if (!t || /[:?]/.test(t)) return false
  const words = t.split(' ')
  if (words.length < 4) return false
  const last = (words.pop() ?? '').replace(/[^\p{L}'’]/gu, '')
  if (!last || /['’]/.test(last) || PREDICATE_END.test(last) || !PERSON_END.test(last)) return false
  return PARTICIPLE.test(`${words.join(' ')} `)
}

/** AI manşeti yarımsa kaynağın manşeti (o da yarım değilse); değilse AI manşeti. */
export function completeHeadlineOr(title: string, sourceTitle: string | null | undefined): string {
  const src = (sourceTitle ?? '').replace(/\s+/g, ' ').replace(/[\s.]+$/u, '').trim()
  if (!title || !isVerblessHeadline(title) || !src || isVerblessHeadline(src)) return title
  return src
}
