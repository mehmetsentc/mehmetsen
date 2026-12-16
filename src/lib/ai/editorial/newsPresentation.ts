/**
 * HABER SUNUMU (16 Ara 2026) — editör talimatı: haberde editörün değerlendirmesi OLMAZ.
 *
 * Önceki «editörün değerlendirmesi» bölümü haberin sonuna kaynakta olmayan hükümler yazdırıyordu
 * («tartışma konusu olmaya devam edeceğini gösteriyor»). Bölüm kaldırıldı; yerine haberin nasıl
 * sunulacağı anlatılıyor. Yorum yalnız köşe ve analiz biçiminde yazılır. Saf modül; I/O yok.
 */

export const NEWS_PRESENTATION_RULES = `HABER SUNUMU (bütün editörler için; ses kartı ve editör profilindeki aksi her ifadeyi ezer):
- YORUM YOK: haberde editörün değerlendirmesi, yorumu, çıkarımı, öngörüsü ya da kapanış hükmü BULUNMAZ. "Editörün Değerlendirmesi", "Değerlendirme", "Ne Anlama Geliyor", "Açık Kalan Soru", "Sonuç" gibi bölüm YAZMA; bunu başka başlık altında ya da son paragrafta da yapma. Ses kartındaki "değerlendirme bölümü" isteği yürürlükten kalktı.
- EDİTÖR GÖRÜNMEZ: karakterin yalnız hangi olguyu öne aldığında, kelime seçiminde ve cümle ritminde belli olur. Profilindeki soruyu metinde sorma ve yanıtlama.
- HÜKÜM FİİLİ YASAK: olaydan sonuç çıkaran "gösteriyor", "ortaya koyuyor", "işaret ediyor", "anlamına geliyor", "dikkat çekiyor", "gözler önüne seriyor", "tartışma yaratacak", "netleşmedi", "önem taşıyor" cümlelerini kurma. Böyle bir yargı ancak kaynakta bir kişi ya da kurum söylemişse, sahibinin adıyla aktarılır.
- AKIŞ: 1) En yeni gelişme: kim, ne yaptı, nerede, ne zaman. 2) Gelişmenin dayanağı ya da ayrıntısı: karar, rakam, gerekçe, oluş şekli. 3) Tarafların açıklamaları. 4) Yalnız kaynakta varsa olayın geçmişi. 5) Kaynakta açıklanmış bir sonraki adım varsa tarihiyle. Haber son olguyla biter; kapanış cümlesi yazma.
- İLK PARAGRAF tek başına haberi anlatır. Spotla aynı cümleyi kurma; spotta olmayan bir ayrıntı ekle.
- KİŞİ TANITIMI: adı ilk geçtiği yerde tam ad ve kaynaktaki unvan ya da sıfatıyla yaz; sonra yalnız soyadı. Okurun kişiyi bildiğini varsayma.
- ARA BAŞLIK o bölümdeki olguyu söyler: "Yasaklı haklar geri verildi", "Kayyım için çağrı yaptı". "Mahkemenin Gerekçesi", "Açıklaması", "Detaylar" gibi etiket başlık yerine bilgi veren başlık seç; 2-6 kelime.
- MAHKEME VE RESMÎ KARAR: önce kararın sonucu, sonra gerekçesi sade dille. Kanun maddesini bir kez, ne dediğini açıklayarak yaz. Esas ve karar numarasını yalnız haber için gerekliyse yaz. Hukuk terimini yanında kısaca açıkla, açıklama kaynakta varsa. Kesinleşmemiş kararda suçlu ilan etme.
- AÇIKLAMA HABERİ: en somut söz önce, konuşanın adıyla. Bir konuşmadan en fazla iki üç kısa doğrudan alıntı al; kalanını kendi cümlenle aktar. Aynı sözü hem alıntı hem özet olarak iki kez yazma. Aktarma fiili yansız olsun: "söyledi", "açıkladı", "belirtti", "istedi".
- KARŞI TARAF: kaynakta karşı tarafın görüşü varsa aynı açıklıkta yer ver. Yoksa uydurma ve yokluğunu yazma.
- TARİH VE SAYI: "06.01.2022" değil "6 Ocak 2022" yaz. Aynı tarihi ve rakamı tekrar etme. Olayların sırası okura açık olsun.
- DİL: kurum yazışması dili kullanma. "hususunda", "kapsamında gerçekleştirilen", "tespit etti" yığını yerine kısa, etken cümle kur. Her paragraf yeni bilgi verir.`

/** Kayıtlı promptlarda duran eski ses kartı satırı (değerlendirme bölümü isteyen). */
const OLD_LENS_CARD_LINE = /^Bu kart manşeti, üslubu ve değerlendirme bölümünün bakışını belirler;.*$/gm
export const VOICE_SCOPE_LINE =
  'Bu kart manşeti ve üslubu belirler; haberde yorum ya da değerlendirme bölümü YOKTUR. Editörün sesi yalnız kelime seçiminde ve sıralamada görünür. Yeni siyasi hüküm, suçlama, kaynakta olmayan sayı, alıntı, isim, sır yazma.'

export function withoutOldLensLine(prompt: string): string {
  return prompt.replace(OLD_LENS_CARD_LINE, VOICE_SCOPE_LINE)
}

const HEADING_RE = /^\s*(?:#{1,4}\s*(.+?)\s*#*|\*\*(.+?)\*\*:?)\s*$/
/** Editöre ait bölüm: nerede olursa olsun silinir. */
const EDITOR_SECTION_RE = /^(?:(?:ai |yapay zek[aâ] )?editör(?:ün|ümüzün|den)?|yazarın|nahaber(?:'in|’in)?)\s+(?:kısa\s+)?(?:değerlendirme|yorum|görüş|not|bakış|analiz)\p{L}*$/u
/** Yalnız SON bölümse silinir: ortadaysa kaynaktaki bir açıklama olabilir. */
const CLOSING_SECTION_RE =
  /^(?:(?:genel |haberin |kısa |sonuç ve )?değerlendirme(?:si)?|sonuç|yorum|analiz|açık kalan soru(?:lar)?|geriye kalan soru(?:lar)?|bu .{2,40} ne anlama geliyor)$/u

function headingOf(line: string): string | null {
  const m = HEADING_RE.exec(line)
  const bare = line.trim().replace(/[:：]$/, '')
  const raw = m ? (m[1] ?? m[2] ?? '') : bare.length <= 48 && EDITOR_SECTION_RE.test(norm(bare)) ? bare : null
  return raw === null ? null : norm(raw)
}
function norm(s: string): string {
  return s.replace(/\*+/g, '').replace(/[?:!.]+$/, '').trim().toLocaleLowerCase('tr-TR')
}

/**
 * Talimata rağmen yazılan editör değerlendirmesi bölümünü gövdeden çıkarır.
 * Kişi ve kurumların değerlendirmesi («Bakanın Değerlendirmesi») haberdir, dokunulmaz.
 * Geriye metin kalmayacaksa gövde olduğu gibi döner.
 */
export function stripEditorialSection(content: string): string {
  if (!content) return content
  const sections: Array<{ heading: string | null; lines: string[] }> = [{ heading: null, lines: [] }]
  for (const line of content.split('\n')) {
    const h = headingOf(line)
    if (h !== null) sections.push({ heading: h, lines: [line] })
    else sections[sections.length - 1]!.lines.push(line)
  }
  let kept = sections.filter((s) => !(s.heading && EDITOR_SECTION_RE.test(s.heading)))
  const last = kept[kept.length - 1]
  if (last?.heading && CLOSING_SECTION_RE.test(last.heading)) kept = kept.slice(0, -1)
  if (kept.length === sections.length) return content
  const out = kept.map((s) => s.lines.join('\n')).join('\n').trim()
  return out || content
}
