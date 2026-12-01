/**
 * Feed 2 (mobil tam ekran akış) — Reels haber tarzlarının kart karşılığı.
 * Reels'teki otomatik seçimle aynı kural (reelTemplates.recommendTemplate):
 * son dakika → Son Dakika · spor / magazin → Vurgu · siyaset / ekonomi / sağlık / eğitim / analiz → Gazete · diğer → Akış.
 * NEXT_PUBLIC_FEED_NEWS_STYLES=0 ile eski görünüme dönülür.
 */
export type FeedNewsStyle = 'sondakika' | 'akis' | 'vurgu' | 'gazete'

const fold = (s: string) =>
  s.toLocaleLowerCase('tr-TR').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')

export function feedNewsStylesEnabled(): boolean {
  return process.env.NEXT_PUBLIC_FEED_NEWS_STYLES !== '0'
}

export function feedNewsStyle(category: string | null | undefined, breaking?: boolean): FeedNewsStyle {
  if (breaking) return 'sondakika'
  const c = fold(category ?? '')
  if (/spor|futbol|basketbol|voleybol|magazin/.test(c)) return 'vurgu'
  if (/siyaset|ekonomi|finans|borsa|analiz|saglik|egitim/.test(c)) return 'gazete'
  return 'akis'
}

/** Vurgu: başlığın en uzun / sayılı kelimesi il rengiyle boyanır (Reels'teki vurgu kelimesi gibi). */
export function emphasisWordIndex(words: string[]): number {
  let best = -1
  let score = 0
  words.forEach((w, i) => {
    const clean = w.replace(/[^\p{L}\p{N}]/gu, '')
    const s = /\d/.test(clean) ? 100 + clean.length : clean.length >= 5 ? clean.length : 0
    if (s > score) {
      score = s
      best = i
    }
  })
  return best
}
