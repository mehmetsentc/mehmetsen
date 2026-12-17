/** Saf: maç skoru ve spor haberi türü (tarayıcıda da kullanılır; çizim kodu yok). */

const COMPETITION = /(?:^|\s)(?:kupa|lig|süper lig|şampiyona|turnuva|final|yarı final|çeyrek final|derbi|maç)(?:sı|i|ı|nı|yı|de|da|te|ta|si|ası)?(?:$|[\s'’])/u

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
  // «Trabzonspor Kızılyıldız'a 2-1 yenildi»: virgülsüz yalnız tek kelimelik iki ad ve sonuç fiiliyle (sınır belirsiz kalmasın)
  const after = headline.slice((m.index ?? 0) + m[0].length).toLocaleLowerCase('tr-TR')
  const result = /^\s*(?:yenildi|yendi|mağlup (?:etti|oldu)|kaybetti|devirdi)/u.test(after)
  const bare = !comma && !ile && result ? before.match(/^\s*(\p{Lu}[\p{L}]{2,})\s+(\p{Lu}[\p{L}]{2,})['’](?:[yn]?[iıuü]|[yn]?[ae])\s*$/u) : null
  const pair = comma ?? bare
  if (pair) {
    home = pair[1]!.trim()
    away = pair[2]!.trim()
  } else if (ile) {
    home = ile[1]!.trim()
    away = ile[2]!.trim()
  }
  if (!home) {
    // «Galatasaray 3-1 Trabzonspor»: skorun iki yanında yalnız takım adı varsa
    const team = /^\s*(\p{Lu}[\p{L}.]*(?:\s+\p{Lu}[\p{L}.]*){0,2})\s*$/u
    const l = before.match(team)
    const r = headline.slice((m.index ?? 0) + m[0].length).match(team)
    if (l && r) {
      home = l[1]!
      away = r[1]!
    }
  }
  // yer eki takım adına karışmasın: «Anfield'da Liverpool» → «Liverpool»
  const dropPlace = (x: string | null) => (x ? x.replace(/^(?:[\p{L}.]+\s+){0,2}[\p{L}.]+['’](?:d|t)[ae]\s+/u, '').trim() || x : x)
  home = dropPlace(home)
  away = dropPlace(away)
  // «PSG, Kıtalararası Kupa'yı 2-0 kazanarak…»: turnuva adı takım değildir; rakip bilinmiyorsa iki ad da yazılmaz
  if ([home, away].some((x) => x && COMPETITION.test(x.toLocaleLowerCase('tr-TR')))) home = away = null
  // «A, B'ye 3-1 yenildi»: skor kazananın gözünden yazılır; özne kaybettiyse sayılar yer değiştirir (tersi de)
  const verb = after
  const lost = /^[^.:;,]{0,24}?\b(?:yenildi|mağlup (?:oldu|ayrıldı)|kaybetti|boyun eğdi)/u.test(verb)
  const won = /^[^.:;,]{0,24}?(?:yendi|mağlup etti|kazandı|devirdi|geçti)/u.test(verb)
  if ((pair || ile) && home && away && ((lost && a > b) || (won && a < b))) return { home, away, a: b, b: a }
  return { home, away, a, b }
}

/** Spor haberinin türü: skor varsa «sonuc», analiz / yorum dili varsa «analiz», yoksa «genel». */
export function sportKind(headline: string, summary = ''): 'sonuc' | 'analiz' | 'genel' {
  if (parseScore(headline)) return 'sonuc'
  const t = `${headline} ${summary}`.toLocaleLowerCase('tr-TR')
  if (/\b(analiz|taktik|değerlendir|yorumu?|neden|nasıl|istatistik|performans|karnesi|eleştir)/u.test(t)) return 'analiz'
  return 'genel'
}
