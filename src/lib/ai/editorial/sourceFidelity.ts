/**
 * KAYNAĞA SADAKAT (16 Ara 2026) — kısa kaynaktan haber yazarken yapılan hataların talimatı.
 *
 * Örnek olay: 110 kelimelik kaza haberi. AI; olayın il/ilçesini (Balıkesir/Gönen) atladı, yeni
 * gelişmeyi (ölüm) ikinci bölüme gömdü, «hastane kaynaklarından edinilen bilgiye göre» diye olmayan
 * bir kaynak yazdı, «kaynakta bilgi yok», «resmi açıklama yapılmadı» gibi cümlelerle metni uzattı ve
 * kaza haberine «ne anlama geliyor» yorumu ekledi. Saf modül; I/O yok.
 */
import { FULL_SOURCE_WORDS, THIN_SOURCE_WORDS } from '@/lib/contentQuality'

export const SOURCE_FIDELITY_RULES = `KAYNAĞA SADAKAT (yukarıdaki uzunluk, ara başlık, imza, üslup talimatlarıyla çelişirse BU BÖLÜM geçerlidir):
- YENİ GELİŞME ÖNCE: başlık, spot ve gövdenin ilk paragrafı bugünkü yeni gelişmeyi söyler (ölüm, karar, gözaltı, sonuç). Olayın nasıl olduğu ondan sonra gelir. Eski olayı haberin başına koyup yeni gelişmeyi alt bölüme gömme.
- OLAY YERİ: kaynağın gövdesinde yazan il VE ilçe spotta ve ilk paragrafta geçer; hiçbir zaman atlanmaz. Yol adı olay yeri değildir: "Çanakkale-Biga kara yolu" kazanın Biga'da olduğunu göstermez. Hastanenin, kurumun ya da yayını yapan sitenin şehri de olay yeri değildir. Verilen il/ilçe bağlamı kaynağın gövdesiyle çelişirse kaynağın gövdesini kullan.
- OLMAYAN KAYNAK YAZMA: "hastane kaynaklarından edinilen bilgiye göre", "yetkililer açıkladı", "görgü tanıklarına göre", "öğrenildi" gibi ifadeleri yalnız kaynak metin bunu söylüyorsa kullan. Bilginin sahibi yazmıyorsa olguyu doğrudan yaz.
- YOKLUĞU HABER YAPMA: okura kaynaktan söz etme. "Kaynakta bilgi yer almıyor", "ayrıntı bulunmuyor", "resmi bir açıklama yapılmadı", "henüz belirsiz", "soruşturmanın nasıl ilerleyeceği bilinmiyor" cümleleri YASAK. Bunu ancak kaynak metin açıkça söylüyorsa yaz. Bilmediğin şeyi atla. "Kaynak Hakkında" gibi bölüm açma, "kaynak metin" ya da "Kaynak, …not ediyor" deme; bilginin sahibi haberde yazan kişi ya da kurumdur.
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
    return `${head} gövde 200-400 kelime, 2-3 ara başlık; yalnız kaynaktaki ve araştırma notlarındaki olgularla. Olgu yetmiyorsa kısa yaz.`
  }
  return `${head} gövde 450-650 kelime hedef, en az 400, 2-4 ara başlık; takip haberinde 250-400 yeterli. Yalnız kaynaktaki ve araştırma notlarındaki olgularla. Olgu yetmiyorsa kısa yaz; uydurmak kısa yazmaktan her zaman kötüdür.`
}
