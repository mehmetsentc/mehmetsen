/** Saf: maç skoru ve spor haberi türü (tarayıcıda da kullanılır; çizim kodu yok). */

/** Başlıkta maç skoru (ör. «Trabzonspor, Çorum FK'yi 3-0 mağlup etti»). Sezon yılı (2026-2027) skor sayılmaz. */
export function parseScore(headline: string): { home: string | null; away: string | null; a: number; b: number } | null {
  const m = headline.match(/(?:^|\s)(\d{1,2})\s*[-–]\s*(\d{1,2})(?=\s|[,.!]|$)/)
  if (!m) return null
  const a = Number(m[1])
  const b = Number(m[2])
  const before = headline.slice(0, m.index ?? 0)
  let home: string | null = null
  let away: string | null = null
  // «A, B'yi …» / «A, B ile …» / «A ile B …»
  const comma = before.match(/^\s*([^,]{2,30}),\s*([^,]{2,30}?)(?:['’](?:[yn]?[iıuü]|[yn]?[ae]|d[ae]n|t[ae]n|l[ae]))?(?:\s+(?:ile|karşısında|deplasmanında|deplasmanda|evinde|sahasında|kendi\s+evinde))?\s*$/u)
  const ile = before.match(/^\s*(.{2,30}?)\s+ile\s+(.{2,30}?)\s*$/u)
  if (comma) {
    home = comma[1]!.trim()
    away = comma[2]!.trim()
  } else if (ile) {
    home = ile[1]!.trim()
    away = ile[2]!.trim()
  }
  // yer eki takım adına karışmasın: «Anfield'da Liverpool» → «Liverpool»
  const dropPlace = (x: string | null) => (x ? x.replace(/^(?:[\p{L}.]+\s+){0,2}[\p{L}.]+['’](?:d|t)[ae]\s+/u, '').trim() || x : x)
  home = dropPlace(home)
  away = dropPlace(away)
  return { home, away, a, b }
}

/** Spor haberinin türü: skor varsa «sonuc», analiz / yorum dili varsa «analiz», yoksa «genel». */
export function sportKind(headline: string, summary = ''): 'sonuc' | 'analiz' | 'genel' {
  if (parseScore(headline)) return 'sonuc'
  const t = `${headline} ${summary}`.toLocaleLowerCase('tr-TR')
  if (/\b(analiz|taktik|değerlendir|yorumu?|neden|nasıl|istatistik|performans|karnesi|eleştir)/u.test(t)) return 'analiz'
  return 'genel'
}
