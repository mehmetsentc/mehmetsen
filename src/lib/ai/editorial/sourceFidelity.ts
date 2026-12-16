/**
 * KAYNAĞA SADAKAT (16 Ara 2026) — kısa kaynaktan haber yazarken yapılan hataların talimatı.
 *
 * Örnek olay: 110 kelimelik kaza haberi. AI; olayın il/ilçesini (Balıkesir/Gönen) atladı, yeni
 * gelişmeyi (ölüm) ikinci bölüme gömdü, «hastane kaynaklarından edinilen bilgiye göre» diye olmayan
 * bir kaynak yazdı, «kaynakta bilgi yok», «resmi açıklama yapılmadı» gibi cümlelerle metni uzattı ve
 * kaza haberine «ne anlama geliyor» yorumu ekledi. Saf modül; I/O yok.
 */

/** Bu kelime sayısının altındaki kaynak «kısa kaynak»tır: uzun metin istenmez. */
export const THIN_SOURCE_WORDS = 180

export const SOURCE_FIDELITY_RULES = `KAYNAĞA SADAKAT (yukarıdaki uzunluk, ara başlık, imza, üslup talimatlarıyla çelişirse BU BÖLÜM geçerlidir):
- YENİ GELİŞME ÖNCE: başlık, spot ve gövdenin ilk paragrafı bugünkü yeni gelişmeyi söyler (ölüm, karar, gözaltı, sonuç). Olayın nasıl olduğu ondan sonra gelir. Eski olayı haberin başına koyup yeni gelişmeyi alt bölüme gömme.
- OLAY YERİ: kaynağın gövdesinde yazan il VE ilçe spotta ve ilk paragrafta geçer; hiçbir zaman atlanmaz. Yol adı olay yeri değildir: "Çanakkale-Biga kara yolu" kazanın Biga'da olduğunu göstermez. Hastanenin, kurumun ya da yayını yapan sitenin şehri de olay yeri değildir. Verilen il/ilçe bağlamı kaynağın gövdesiyle çelişirse kaynağın gövdesini kullan.
- OLMAYAN KAYNAK YAZMA: "hastane kaynaklarından edinilen bilgiye göre", "yetkililer açıkladı", "görgü tanıklarına göre", "öğrenildi" gibi ifadeleri yalnız kaynak metin bunu söylüyorsa kullan. Bilginin sahibi yazmıyorsa olguyu doğrudan yaz.
- YOKLUĞU HABER YAPMA: okura kaynaktan söz etme. "Kaynakta bilgi yer almıyor", "ayrıntı bulunmuyor", "resmi bir açıklama yapılmadı", "henüz belirsiz", "soruşturmanın nasıl ilerleyeceği bilinmiyor" cümleleri YASAK. Bunu ancak kaynak metin açıkça söylüyorsa yaz. Bilmediğin şeyi atla.
- OLMAYAN SÜREÇ EKLEME: kaynakta geçmeyen soruşturma, dava, gözaltı, önlem, tartışma ya da "yeniden gündemde" iddiası yazma. Kurumun rolünü büyütme: kaynak "ölüm nedeninin belirlenmesi için" diyorsa "hukuki boyut açısından belirleyici olacak" deme.
- TARİH: kaynağın yayın tarihini olayın ya da ölümün tarihi gibi yazma. Olay tarihi yazmıyorsa "10 gün önce" gibi kaynaktaki ifadeyi kullan.
- GENEL BİLGİ YOK: "bölgede yoğun kullanılan güzergâh" gibi kaynakta olmayan niteleme ekleme.
- TEKRAR YOK: her olgu bir kez yazılır (yaş, yaralı sayısı, tedavi süresi, hastane adı). Aynı bilgiyi başka cümleyle yeniden anlatma.
- ANLATILAN ŞEYİ İNKÂR ETME: olayın oluş şekli kaynakta yazıyorsa ("kamyona arkadan çarptı") ayrıca "oluş şekli bilinmiyor" yazma.
- ÖLÜM, KAZA, YARALANMA, SUÇ haberinde acılı aileye saygılı, yalın haber dili kullan; "neyi gösteriyor", "yeniden gündemde" türü başlık ve cümle kurma.
- Göndermeden önce denetle: metindeki her cümlenin dayanağını kaynakta göster. Gösteremediğin cümleyi sil. Kaynaktaki her önemli olgunun (kim, yaş, il, ilçe, ne oldu, sonuç, kurum) metinde olduğunu doğrula.`

export function sourceWordCount(text: string | null | undefined): number {
  return (text ?? '').trim().split(/\s+/).filter(Boolean).length
}

/**
 * CMS'te editörün başlattığı haber için uzunluk: kaynağın taşıdığı kadar.
 * Otomatik haber hattı kullanmaz; orada 220 kelimelik yayın tabanı geçerlidir.
 */
export function manualLengthRule(source: string | null | undefined): string {
  const words = sourceWordCount(source)
  if (words < THIN_SOURCE_WORDS) {
    return `UZUNLUK (önceki bütün uzunluk ve bölüm sayısı talimatlarını ezer): kaynak kısa, yaklaşık ${words} kelime. Gövde 90-220 kelime, 1-2 ara başlık. Canlı araştırma notları AYNI olay için doğrulanmış yeni olgu veriyorsa biraz uzayabilir. Kelime hedefi tutturmak için cümle ekleme.`
  }
  if (words < 400) {
    return 'UZUNLUK (önceki bütün uzunluk ve bölüm sayısı talimatlarını ezer): gövde 200-400 kelime, 2-3 ara başlık; yalnız kaynaktaki ve araştırma notlarındaki olgularla.'
  }
  return 'UZUNLUK: gövde 450-650 kelime hedef, en az 400, 2-4 ara başlık; yalnız kaynaktaki ve araştırma notlarındaki olgularla. Olgu yetmiyorsa kısa yaz.'
}
