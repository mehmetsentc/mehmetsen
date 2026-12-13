/**
 * Akışlardaki (RSS / site haritası) yazı OLMAYAN sayfalar (14 Ara 2026).
 *
 * Astrostyle'ın RSS'i asıl günlük yorum yazılarının (/daily-horoscope/friday-december-11-2026/) yanında
 * her gün yeniden tarihlenen bölüm sayfalarını da veriyor: /horoscopes/daily/ (yorumlar tarayıcıda
 * sonradan yüklenir, HTML'de yalnız 12 burç + tarih listesi), /horoscopes/daily/daily-individual-sign/
 * (şablon) ve ?gblocks_styles=… (tema stil kayıtları). Bunlar yazı diye çekilince AI editör sayfayı
 * haber yapıyordu. Keşifte elenir.
 */
const HOROSCOPE_HUB =
  /^\/(?:[a-z]{2}\/)?(?:horoscopes?|burclar|burc-yorumlari|gunluk-burc-yorumlari)\/(?:(?:daily|weekly|monthly|yearly|love|gunluk|haftalik|aylik|yillik|ask)\/?)?$/i

export function isFeedHubOrTemplateUrl(raw: string): boolean {
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    return false
  }
  // WordPress GenerateBlocks stil kayıtları akışa yazı gibi düşüyor
  if (u.searchParams.has('gblocks_styles')) return true
  const path = u.pathname.replace(/\/{2,}/g, '/')
  if (path === '/' || path === '') return true
  if (HOROSCOPE_HUB.test(path)) return true
  // «daily-individual-sign», «weekly-individual-sign»: burç şablon sayfaları
  if (/(?:^|\/)[a-z-]*individual-sign\/?$/i.test(path)) return true
  return false
}
