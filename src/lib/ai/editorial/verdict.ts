/**
 * YARIM HÜKÜM ve EKLENEN YORUM (25 Ara 2026, canlı deneme). Savcı eziyetten beraat, hürriyetten yoksun kılmadan 4-14 yıl
 * istedi; seslendirme «Savcı, üç sanığın beraatini istedi» diye açıldı. Başka bir metin mütalaaya kaynakta olmayan
 * «çelişkili» sıfatını ekledi. Saf modül; I/O ve yapay zekâ çağrısı yok.
 */
const lower = (s: string) => s.toLocaleLowerCase('tr-TR')
const noCourt = (s: string) => lower(s).replace(/(?:ağır|asliye) ceza/gu, ' ')

/** Kaynakta beraat belirli bir suça bağlı ve başka bir suçtan ceza var; satır ise suçu söylemeden yalnız «beraat» diyor. */
export function halfVerdict(line: string, source: string): boolean {
  const l = noCourt(line)
  if (!/beraat/u.test(l) || /suç\p{L}*|hapis|(?<!\p{L})ceza|kısm/u.test(l)) return false
  // Sanığın kendi beraat talebi savcının ya da mahkemenin sözü değildir
  if (/^(?:tutuksuz |tutuklu )?(?:sanık|avukat)\p{L}*,? .*(?:kendi|savun)/u.test(l)) return false
  const s = noCourt(source)
  return /suç[^.!?]{0,90}beraat|beraat[^.!?]{0,60}suç/u.test(s) && /(?:hapis|cezalandır)[^.!?]{0,80}(?:iste|talep|çarptır|ver)|(?:iste|talep)[^.!?]{0,40}hapis/u.test(s)
}

const LOADED_NEXT = /(?<!\p{L})(çelişkili|skandal|tartışmalı|tartışma yaratan|tepki çeken|şaşırtan|şaşırtıcı|şoke eden|akılalmaz|ibretlik|olay yaratan)\s+(?!bul|ol|gör|say|değerlendir|nitelendir|diye|ve |ama )(\p{L})/giu
/** Kaynakta geçmeyen yargı sıfatı düşer: «savcıdan çelişkili mütalaa» → «savcıdan mütalaa». */
export function dropLoadedWords(text: string, source: string): string {
  const s = lower(source)
  return text.replace(LOADED_NEXT, (whole, word: string, next: string) =>
    s.includes(lower(word).slice(0, 6)) ? whole : /^\p{Lu}/u.test(word) ? next.toLocaleUpperCase('tr-TR') : next)
}
