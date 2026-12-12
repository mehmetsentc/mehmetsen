/**
 * BÜLTEN BAŞLIKLARI — futbol / spor (istemci + sunucu, saf).
 * Günün Öne Çıkanları'nda seçilen haberlerin hepsi spor ise başlık otomatik spor başlığına döner
 * (editör başlığı elle değiştirdiyse dokunulmaz).
 */
export const SPORT_DIGEST_TITLES = ['Günün Futbol Özeti', 'Maç Sonuçları', 'Süper Lig Gündemi', 'Haftanın Maçları', 'Transfer Gündemi', 'Spor Bülteni', 'Avrupa Kupaları'] as const

const fold = (t: string) => t.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '')
const FOOTBALL = /futbol|super lig|1\. lig|transfer|sampiyonlar ligi|avrupa ligi|konferans ligi/
const SPORT = /spor|futbol|basketbol|voleybol|hentbol|tenis|atletizm|gures|motor|formula|boks|yuzme|e-?spor/

/** Seçilen haberlerin kategori adlarına göre önerilen başlık; spor değilse null. */
export function suggestDigestTitle(categories: Array<string | null | undefined>): string | null {
  const c = categories.map((x) => fold(x ?? '')).filter(Boolean)
  if (!c.length || c.length !== categories.length) return null
  if (c.every((x) => FOOTBALL.test(x))) return 'Günün Futbol Özeti'
  if (c.every((x) => SPORT.test(x))) return 'Spor Bülteni'
  return null
}
