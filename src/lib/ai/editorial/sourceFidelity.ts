/**
 * KAYNAĞA SADAKAT (16 Ara 2026) — kısa kaynaktan haber yazarken yapılan hataların talimatı.
 *
 * Örnek olay: 110 kelimelik kaza haberi. AI; olayın il/ilçesini (Balıkesir/Gönen) atladı, yeni
 * gelişmeyi (ölüm) ikinci bölüme gömdü, «hastane kaynaklarından edinilen bilgiye göre» diye olmayan
 * bir kaynak yazdı, «kaynakta bilgi yok», «resmi açıklama yapılmadı» gibi cümlelerle metni uzattı ve
 * kaza haberine «ne anlama geliyor» yorumu ekledi. Saf modül; I/O yok.
 */
import { FULL_SOURCE_WORDS, THIN_SOURCE_WORDS } from '@/lib/contentQuality'

/**
 * ANA TEMA (22 Ara 2026, kullanıcı incelemesi): AI kaynağı sadeleştirip konusunu değiştiriyordu.
 * Süper Lig'in 16. hafta özeti (birkaç takımın puan durumu + bütün sonuçlar) «Beşiktaş'tan üç gol»
 * başlığıyla tek maça indi; asayiş, hava, kaza, magazin haberlerinde de ana tema kaydı; gelişme
 * haberleri yeni olay gibi yazılıp gelişme önemsizleşti. Bu bölüm imza, iskelet ve «yeniden kur»
 * talimatlarının üstündedir.
 */
export const SOURCE_THEME_RULES = `ANA TEMA VE KAPSAM (en önemli kural; imza, iskelet, "kaynağı yeniden kur", kısalık ve üslup talimatlarının HEPSİNİ ezer):
- Kaynak ne anlatıyorsa haber de ONU anlatır. Önce kaynağın ana temasını tek cümleyle belirle (ör. "Süper Lig'de 16. haftanın sonuçları ve puan durumu", "Konya'da çöken binada arama kurtarma sürüyor"). Başlık, spot ve ilk paragraf bu temayı verir.
- DARALTMA YOK: kaynak birden çok takımı, maçı, kişiyi, ilçeyi ya da olayı anlatıyorsa haber de hepsini anlatır. Kaynağın öne ÇIKARMADIĞI bir alt olayı (tek maç, tek gol, tek kişi, tek ayrıntı) başlığa ya da habere konu yapma; kaynağın kendi manşetine taşıdığı kişi, söz ya da ayrıntı ise haberin konusudur, başlığa girer. Kaynakta önemli olan hiçbir olgu (sonuç, sayı, isim, seri, açıklama, son durum) atlanmaz.
- VURGU KAYNAĞINKİ: kaynağın öne çıkardığı olgu senin haberinde de öne çıkar; önemi kaynakta olduğu sırayla verilir. Kaynağın MANŞETİNE taşıdığı bilgi ana temadır: başlık, spotun ilk cümlesi ve ilk paragraf onunla başlar; bilinen can kaybı ve yaralı sayısı onun arkasından gelir. Kendi ilgini çeken ayrıntıyı ana olgunun önüne koyma, haberin yönünü değiştirme. Cümleler senin; konu, kapsam ve ağırlık kaynağın.
- TOPLU / ÖZET HABER (haftanın maçları, puan durumu, fikstür, toplu sonuçlar, hava durumu bülteni, günün olayları, liste, birden çok il): başlık genel tabloyu verir ("Süper Lig'de 16. hafta: Beşiktaş kazandı, Galatasaray ve Fenerbahçe puan kaybetti"); spot ve gövde bütün tabloyu kaynağın sırasıyla anlatır; kaynakta varsa puan durumu ve seriler (ör. "8 maçtır yenilmiyor") yazılır; bütün maç sonuçları ya da maddeler gövdenin sonunda düz satırlar halinde EKSİKSİZ verilir ("Beşiktaş 3-0 Rizespor" gibi, her satırda bir sonuç). Tek maç haberi iskeleti burada geçerli DEĞİLDİR.
- GELİŞME HABERİ: kaynak daha önce olmuş bir olayın yeni gelişmesiyse (kurtarma sürüyor, yaralı hayatını kaybetti, tutuklandı, rapor çıktı, karar verildi, açıklama geldi, yeni ayrıntı ya da iddia ortaya çıktı), haberi YENİ OLAY gibi yazma ve gelişmeyi küçültme. Başlık ve ilk cümle gelişmenin kendisidir ve okur bunun bir devam olduğunu anlar ("…çöken binada 6 kişi sağ kurtarıldı", "…kazada yaralanan sürücü hayatını kaybetti"). Ana olay tek cümleyle, tarihiyle hatırlatılır; gelişmenin bütün ayrıntısı (kim, kaç kişi, hangi kurum, hangi açıklama, son durum) eksiksiz verilir.
- DEĞERLENDİRME VE TEPKİ HABERİ: kaynak bir maçı, kararı ya da olayı YORUMLAYANLARI anlatıyorsa (spor yazarları, uzmanlar, siyasetçiler, sosyal medya) haber o yorumdur, olayın kendisi değil. Başlık ve giriş kimin ne dediğini söyler; skor, sonuç ya da olay ikinci cümlede kısaca hatırlatılır. Gövde her yorumcunun görüşünü adıyla ve kaynağın verdiği ağırlıkla aktarır.
- SON DURUM: olay sürüyorsa (arama, tedavi, soruşturma, yangın) haber son durumu söyleyerek biter; bu bir yorum değil, kaynaktaki olgudur.
- Göndermeden önce denetle: başlığın kaynağın ana temasıyla aynı konu olduğunu, kaynaktaki her takım, kişi, sonuç ve sayının haberde bulunduğunu doğrula.`

export const SOURCE_FIDELITY_RULES = `${SOURCE_THEME_RULES}

KAYNAĞA SADAKAT (yukarıdaki uzunluk, ara başlık, imza, üslup talimatlarıyla çelişirse BU BÖLÜM geçerlidir):
- YENİ GELİŞME ÖNCE: başlık, spot ve gövdenin ilk paragrafı bugünkü yeni gelişmeyi söyler (ölüm, karar, gözaltı, sonuç). Olayın nasıl olduğu ondan sonra gelir. Eski olayı haberin başına koyup yeni gelişmeyi alt bölüme gömme.
- OLAY YERİ: kaynağın gövdesinde yazan il VE ilçe spotta ve ilk paragrafta geçer; hiçbir zaman atlanmaz. Yol adı olay yeri değildir: "Çanakkale-Biga kara yolu" kazanın Biga'da olduğunu göstermez. Hastanenin, kurumun ya da yayını yapan sitenin şehri de olay yeri değildir. Verilen il/ilçe bağlamı kaynağın gövdesiyle çelişirse kaynağın gövdesini kullan.
- OLMAYAN KAYNAK YAZMA: "hastane kaynaklarından edinilen bilgiye göre", "yetkililer açıkladı", "görgü tanıklarına göre", "öğrenildi" gibi ifadeleri yalnız kaynak metin bunu söylüyorsa kullan. Bilginin sahibi yazmıyorsa olguyu doğrudan yaz.
- YOKLUĞU HABER YAPMA: okura kaynaktan söz etme. "Kaynakta bilgi yer almıyor", "ayrıntı bulunmuyor", "resmi bir açıklama yapılmadı", "henüz belirsiz", "soruşturmanın nasıl ilerleyeceği bilinmiyor" cümleleri YASAK. Bunu ancak kaynak metin açıkça söylüyorsa yaz. Bilmediğin şeyi atla. "Kaynak Hakkında" gibi bölüm açma, "kaynak metin" ya da "Kaynak, …not ediyor" deme; bilginin sahibi haberde yazan kişi ya da kurumdur.
- KİM KİME: her cümlede eylemi yapanı ve etkileneni kaynaktan denetle. Cezayı alan, tutuklanan, suçlanan sanıktır; ölen ya da yaralanan kişi değildir ("hayatını kaybeden gence 2 yıl hapis" YANLIŞ, "hayatını kaybeden gencin davasında sanığa 2 yıl hapis" DOĞRU).
- SÖZÜN SAHİBİ: söz, talep ve iddia kaynakta kiminse onundur. Aynı soyadlı iki kişi varsa konuşanın adını ve yakınlığını yaz ("Baba Yusuf Sezan"); ölen kişi konuşmuş gibi anlaşılmasın.
- KİŞİNİN ROLÜ: kaynak yakınlığı ya da görevi söylüyorsa onu yaz ("36 yaşındaki arkadaşı"); "kişi", "şahıs" diye belirsizleştirme.
- OLMAYAN SÜREÇ EKLEME: kaynakta geçmeyen soruşturma, dava, gözaltı, önlem, tartışma ya da "yeniden gündemde" iddiası yazma. Kurumun rolünü büyütme: kaynak "ölüm nedeninin belirlenmesi için" diyorsa "hukuki boyut açısından belirleyici olacak" deme.
- TARİH: kaynağın yayın tarihini olayın ya da ölümün tarihi gibi yazma. Olay tarihi yazmıyorsa "10 gün önce" gibi kaynaktaki ifadeyi kullan.
- GENEL BİLGİ YOK: "bölgede yoğun kullanılan güzergâh" gibi kaynakta olmayan niteleme ekleme.
- TEKRAR YOK: her olgu bir kez yazılır (yaş, yaralı sayısı, tedavi süresi, hastane adı). Aynı bilgiyi başka cümleyle yeniden anlatma. İlk paragrafta verdiğin sonucu (hayatını kaybetti, tutuklandı, karar çıktı) oluş sırasını anlatırken sonda yeniden haber verme.
- ANLATILAN ŞEYİ İNKÂR ETME: olayın oluş şekli kaynakta yazıyorsa ("kamyona arkadan çarptı") ayrıca "oluş şekli bilinmiyor" yazma.
- ÖLÜM, KAZA, YARALANMA, SUÇ haberinde acılı aileye saygılı, yalın haber dili kullan; "neyi gösteriyor", "yeniden gündemde" türü başlık ve cümle kurma.
- Göndermeden önce denetle: metindeki her cümlenin dayanağını kaynakta göster. Gösteremediğin cümleyi sil. Kaynaktaki her önemli olgunun (kim, yaş, il, ilçe, ne oldu, sonuç, kurum) metinde olduğunu doğrula.`

/** Bu sayının altında kaynak birkaç cümledir: ara başlık aynı bilgiyi ikinci kez yazdırıyordu. */
export const BRIEF_SOURCE_WORDS = 80

export function sourceWordCount(text: string | null | undefined): number {
  return (text ?? '').trim().split(/\s+/).filter(Boolean).length
}

/**
 * TEK UZUNLUK KURALI (CMS ve otomatik haber hattı): kaynağın taşıdığı kadar.
 * Alt sınırlar yayın kapısıyla aynıdır (contentQuality → newsBodyFloor). Talimatın en sonunda durur.
 */
export function sourceLengthRule(source: string | null | undefined): string {
  const words = sourceWordCount(source)
  const head = 'UZUNLUK (tek geçerli uzunluk kuralı; önceki bütün uzunluk ve bölüm sayısı talimatlarını ezer):'
  if (words < BRIEF_SOURCE_WORDS) {
    return `${head} kaynak çok kısa, yaklaşık ${words} kelime. Gövde kaynaktaki olgular bitince biter; ara başlık YAZMA, iki üç kısa paragraf yeter. Araştırma notları AYNI olay için doğrulanmış yeni olgu veriyorsa 90-220 kelimeye çıkabilir, o zaman tek ara başlık kullan. Uzatmak için cümle, tekrar ya da "kaynakta bilgi yok" notu ekleme.`
  }
  if (words < THIN_SOURCE_WORDS) {
    return `${head} kaynak kısa, yaklaşık ${words} kelime. Gövde 90-220 kelime, 1-2 ara başlık. Araştırma notları AYNI olay için doğrulanmış yeni olgu veriyorsa biraz uzayabilir. Kelime hedefi tutturmak için cümle ekleme.`
  }
  if (words < FULL_SOURCE_WORDS) {
    return `${head} gövde 200-400 kelime, 2-3 ara başlık; yalnız kaynaktaki ve araştırma notlarındaki olgularla. Olgu yetmiyorsa kısa yaz. Toplu / özet haberde sonuç listesi bu sınırın dışındadır, eksiksiz yazılır.`
  }
  return `${head} gövde 450-650 kelime hedef, en az 400, 2-4 ara başlık; takip haberinde 250-400 yeterli. Yalnız kaynaktaki ve araştırma notlarındaki olgularla. Olgu yetmiyorsa kısa yaz; uydurmak kısa yazmaktan her zaman kötüdür. Toplu / özet haberde sonuç listesi ve puan durumu bu sınırın dışındadır, eksiksiz yazılır.`
}

/** Editörün yeniden yazım isteği; istek yoksa kaynağın taşıdığı uzunluk kuralı aynen geçerlidir. */
export function rewriteLengthRule(mode: string, style: unknown, source: string | null | undefined): string {
  if (mode === 'rewrite' && style === 'kisalt') {
    return `UZUNLUK (tek geçerli uzunluk kuralı; önceki bütün uzunluk ve bölüm sayısı talimatlarını ezer): metni KISALT. Gövde en çok ${Math.max(40, Math.round(sourceWordCount(source) * 0.6))} kelime. Kim, ne, nerede, ne zaman, sayılar ve yetkili sözleri kalır; tekrar ve ikincil ayrıntı çıkar. Yeni bilgi ekleme.`
  }
  const base = sourceLengthRule(source)
  return mode === 'rewrite' && style === 'sade'
    ? `${base}\nANLATIM: daha açık yaz. Kısa ve düz cümle kur, teknik ya da resmî sözcüğün günlük karşılığını kullan, her cümlede tek bilgi ver. Bilgi çıkarma, yeni bilgi ekleme.`
    : base
}
