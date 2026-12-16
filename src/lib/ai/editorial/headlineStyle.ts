import { DEATH_LANGUAGE_RULE, neutralizeSocialText } from '@/lib/social/sensitiveNews'

/**
 * NaHaber manşet dili — çarpıcı olgu başlıkta, ucuz şok yok.
 * Okuyucu başlıktan ne olduğunu görür ve detayı okumak ister.
 */

export const NAHABER_HEADLINE_STYLE = `MANŞET SÖZLEŞMESİ (agresif gazete manşeti — çarpıcı olgu + dürüstlük):
- Başlık haberi saklamaz. Okuyucu başlıktan ne olduğunu görsün ve ayrıntıyı okumak istesin.
- Haberin EN YENİ ve EN ÖNEMLİ DOĞRULANMIŞ OLGUSUNU (bugün olanı) başlığa koy; en çarpıcı olgu bu ise o: hayatını kaybeden/yaralı sayısı, tutar, karar, isim, skor, el konulan mal, ceza, tarih. Varsa sayı şart.
- TAKİP HABERİ: Olay daha önce yaşandıysa manşet YENİ GELİŞMEYİ söyler (tutuklama, rapor, karar, açıklama). İlk günün can kaybı/yaralı sayısını ve "çarpıştı / hayatını kaybetti" olgusunu manşette tekrar etme.
- TARAFSIZ: Taraf tutan sıfat, yorum, suçlama yok; iddiayı sahibine atfet ("…iddia edildi", "…açıkladı").
- Jenerik ve üstü kapalı manşet YASAK. "Büyük kaza", "önemli gelişme", "dikkat çeken karar", "flaş iddia" olayı söylemez.
- Kaza, yangın, saldırı, deprem, operasyon: yer + sonuç aynı başlıkta. 5 kişi hayatını kaybettiyse "büyük kaza" yazma; "5 kişi hayatını kaybetti" yaz.
- ÖLÜM DİLİ: ${DEATH_LANGUAGE_RULE} Yalnızca kaynakta tırnak içindeki doğrudan alıntı aynen kalır.
- KİMLİK HABERİ: Kaynak "ölü bulunan / hayatını kaybeden kişinin kimliği belli oldu" diyorsa manşet KİMLİĞİ söyler: "Yatağan'da evinde ölü bulunan kişinin Adnan Demir olduğu belirlendi". "Adnan Demir'in kimliği belirlendi" YANLIŞ: ismi yazıp "kimliği belirlendi" demek anlamsızdır.
- Manşet, spot ve gövde YALNIZCA kaynaktaki olayı anlatır. Masa arşivindeki ya da ilgili haber listesindeki başka bir olayı (farklı kişi, yaş, mahalle, tarih) bu habere ekleme, "ikinci vaka" diye bağ kurma.
- 6-12 kelime, maks 85 karakter. Kişi veya kurum + fiil + çarpıcı sonuç. Nokta koyma.
- Tıklayınca AYNI olay çıksın. Kaynakta yoksa sayı, sır, gizli liste, niyet UYDURMA.
- Üslup SES KARTINA uyar. Üstü kapalı manşet talimatı yürürlükten kalktı.
- YASAK: ŞOK, SKANDAL, DEHŞET, KORKUNÇ, İNANILMAZ, FLAŞ, büyük harf spam, hakaret, yalan vaat.
İYİ: "Ankara'da zincirleme kaza: 5 kişi hayatını kaybetti"
İYİ: "Fon soruşturmasında 5 villaya el konuldu"
İYİ: "TCMB faizi yüzde 50'de sabit bıraktı"
KÖTÜ: "Büyük kaza" (5 kişi hayatını kaybetmişken sayıyı sakladı)
KÖTÜ: "Karaman'da tırla çarpışan motokurye öldü" → İYİ: "Karaman'da tırla çarpışan motokurye hayatını kaybetti"
KÖTÜ: "Ankara'da trafik alarmı"
KÖTÜ: "ŞOK! Korkunç kaza can aldı"
İYİ (takip): "Küçükçekmece'deki kazada otomobil sürücüsü tutuklandı"
KÖTÜ (takip): "Küçükçekmece'de motosiklet otomobille çarpıştı: 21 yaşındaki sürücü hayatını kaybetti" (10 gün önceki olay yeni gibi)`.trim()

/**
 * Yapay zekânın yazdığı başlık / spot / özet için son, kurala bağlı düzeltme (talimata rağmen
 * "öldü" yazarsa). Metin gövdesine uygulanmaz: tırnaklı doğrudan alıntılar değiştirilmemeli.
 */
export function neutralNewsLine(s: string): string {
  return s ? fixIdentityHeadline(neutralizeSocialText(s)) : s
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
