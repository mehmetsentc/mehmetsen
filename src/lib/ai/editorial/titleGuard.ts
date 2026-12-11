/**
 * UNVAN ZAMANI KORUMASI (10 Ara 2026).
 *
 * Sorun: kaynak «eski Manisa Büyükşehir Belediye Başkanı X» ya da «hayatını kaybeden … Başkanı X»
 * derken AI editör «Manisa Büyükşehir Belediye Başkanı X» yazıp kişiyi hâlâ görevdeymiş gibi
 * gösteriyordu. Bu modül kaynakta «eski» / «merhum» / «hayatını kaybeden» ile geçen unvan + ad
 * öbeklerini bulur, yazılan metinde aynı öbek bu niteliksiz geçiyorsa «eski»yi geri koyar.
 * Saf fonksiyon; model çağrısı yok.
 */

const TITLE_HEAD =
  '(?:Belediye\\s+Başkanı|Başkanı|Başkanvekili|Bakanı|Valisi|Kaymakamı|Milletvekili|Müdürü|Rektörü|Muhtarı|Komutanı|Direktörü|Sekreteri|Savcısı|Hakimi|Başkan|Bakan|Vali|Kaymakam|Muhtar)'
const NAME = '(\\p{Lu}\\p{Ll}+(?:\\s+\\p{Lu}\\p{Ll}+){0,2})'
const QUAL = '(?:[Ee]ski|[Mm]erhum|[Rr]ahmetli|[Hh]ayatını\\s+kaybeden|[Vv]efat\\s+eden|[Yy]aşamını\\s+yitiren|[Öö]len)'

export interface FormerTitle {
  /** «Manisa Büyükşehir Belediye Başkanı» */
  title: string
  /** «Ferdi Zeyrek» */
  name: string
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Kaynakta «eski / merhum / hayatını kaybeden» ile nitelenen unvan + ad öbekleri. */
export function formerTitlesIn(source: string): FormerTitle[] {
  const re = new RegExp(
    `(?<![\\p{L}])(?:${QUAL}\\s+)+((?:\\p{Lu}[\\p{L}'’]*\\s+){0,5}?${TITLE_HEAD})\\s+${NAME}`,
    'gu',
  )
  const out: FormerTitle[] = []
  const seen = new Set<string>()
  for (const m of source.matchAll(re)) {
    const title = m[1]!.replace(/\s+/g, ' ').trim()
    const name = m[2]!.replace(/\s+/g, ' ').trim()
    const k = `${title}|${name}`
    if (seen.has(k)) continue
    seen.add(k)
    out.push({ title, name })
  }
  return out
}

/** Yazılan metinde niteliği düşmüş unvanın önüne «eski» koyar. */
export function restoreFormerTitles(text: string, former: FormerTitle[]): string {
  let out = text
  for (const f of former) {
    const words = f.title.split(' ').map(esc).join('\\s+')
    const re = new RegExp(
      `(?<![\\p{L}])(?<!(?:eski|Eski|merhum|Merhum|rahmetli|Rahmetli|kaybeden|eden|yitiren|ölen)\\s)(${words}\\s+${esc(f.name)})(?![\\p{L}])`,
      'gu',
    )
    out = out.replace(re, (_m, phrase: string, offset: number) => {
      const before = out.slice(Math.max(0, offset - 2), offset)
      const sentenceStart = offset === 0 || /[.!?\n]\s*$/.test(before) || /^#+\s*$/.test(before)
      return `${sentenceStart ? 'Eski' : 'eski'} ${phrase}`
    })
  }
  return out
}

/** Bütün yazı alanlarına uygular; değişiklik yoksa aynı nesne döner. */
export function guardFormerTitles<T extends { title: string; spot: string; summary: string; content: string }>(
  written: T,
  source: string,
): T {
  const former = formerTitlesIn(source)
  if (!former.length) return written
  const next = {
    ...written,
    title: restoreFormerTitles(written.title, former),
    spot: restoreFormerTitles(written.spot, former),
    summary: restoreFormerTitles(written.summary, former),
    content: restoreFormerTitles(written.content, former),
  }
  return next
}
