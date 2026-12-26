/**
 * KAPSAM DARALTAN SÖZCÜK (25 Ara 2026, bütün haberler). «İlk kez küçük bir uçakla yolculuk yaptı» kısaltılırken
 * «ilk kez uçağa bindi» oluyor ve iddia büyüyor. «İlk kez», «en büyük», «tek» gibi iddianın hemen ardındaki niteleyici
 * kaynakta varsa ve cümlede düşmüşse geri konur. Kaynak iddiayı niteleyicisiz de söylüyorsa dokunulmaz. Saf modül.
 */
const CLAIM = /(?<!\p{L})(ilk (?:kez|defa)|tek|en \p{Ll}+)\s+/giu
const lower = (s: string) => s.toLocaleLowerCase('tr-TR')
/** Ek ve ünsüz yumuşamasından bağımsız kök: uçağa / uçakla → uçak */
const hard = (w: string) => lower(w).replace(/['’].*$/u, '').replace(/ğ/g, 'k').replace(/b(?=\p{L}{0,3}$)/u, 'p').replace(/c(?=\p{L}{0,3}$)/u, 'ç').replace(/d(?=\p{L}{0,3}$)/u, 't')
const same = (a: string, b: string): boolean => {
  const [x, y] = [hard(a), hard(b)]
  const n = Math.min(x.length, y.length)
  return n >= 4 && x.slice(0, Math.max(4, n - 2)) === y.slice(0, Math.max(4, n - 2))
}
/** İddiadan sonra, ilk noktalama işaretine kadar gelen sözcükler. */
const after = (text: string, at: number): string[] => (/^[^.,;:!?…"“”()\n]*/u.exec(text.slice(at))?.[0] ?? '').trim().split(/\s+/).filter(Boolean)

export function keepScope(sentence: string, source: string): string {
  let out = sentence
  for (const m of sentence.matchAll(CLAIM)) {
    const noun = after(sentence, m.index + m[0].length)[0]
    if (!noun) continue
    const claim = lower(m[1]!)
    const gaps: string[][] = []
    for (const s of source.matchAll(CLAIM)) {
      if (lower(s[1]!) !== claim) continue
      const words = after(source, s.index + s[0].length)
      const k = words.findIndex((w) => same(w, noun))
      if (k >= 0) gaps.push(words.slice(0, k))
    }
    // niteleyici en çok üç sözcük; kaynak bir yerde niteleyicisiz söylüyorsa iddia doğrudur
    const gap = gaps[0]
    if (!gap || gaps.some((g) => !g.some((w) => lower(w) !== 'bir')) || gap.length > 3) continue
    if (gap.every((w) => lower(w) === 'bir' || lower(sentence).includes(lower(w)))) continue
    out = out.replace(`${m[0]}${noun}`, () => `${m[0]}${gap.join(' ')} ${noun}`)
  }
  return out
}
