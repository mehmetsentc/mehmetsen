/**
 * GOLCÜ SAYISI DENETİMİ (24 Ara 2026, Galatasaray-Muşspor). Kaynak: «Berat Luş (2), Lesley Ugochukwu, Renato Nhaga (2),
 * İlkay Gündoğan ve Ada Yüzgeç'in attığı gollerle … 7-0»; bizimki «Ugochukwu ile Nhaga'nın ikişer golü» (toplam 8) yazdı.
 * Kaynaktaki liste yalnız toplamı skorla tutuyorsa dayanak sayılır; emin olunmayan metne dokunulmaz. Saf modül.
 */
const lower = (s: string) => s.toLocaleLowerCase('tr-TR')
const NAME = String.raw`\p{Lu}[\p{Ll}\p{Lu}-]*\p{Ll}(?: \p{Lu}[\p{Ll}\p{Lu}-]*\p{Ll}){0,2}`
const COUNT: Record<string, number> = { bir: 1, iki: 2, üç: 3, dört: 4, beş: 5, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5 }
const WORD = ['', 'bir', 'iki', 'üç', 'dört', 'beş']
const EACH = ['', 'birer', 'ikişer', 'üçer', 'dörder', 'beşer']

export interface GoalFix { from: string; to: string }

/** «A (2), B, C (2), D ve E'nin attığı gollerle … 7-0» → ad → gol. Toplam skorla tutmuyorsa null. */
export function goalTally(source: string): Map<string, number> | null {
  const item = String.raw`${NAME}(?: ?\(\d\))?`
  const list = new RegExp(String.raw`(?<!\p{L})(${item}(?:(?:, | ve | ile )${item})+)(?=['’]|\s|$)`, 'gu')
  for (const sentence of source.replace(/[ \t]+/g, ' ').split(/(?<=[.!?])\s+|\n+/)) {
    const score = /(?<!\d)(\d{1,2})\s*[-–]\s*(\d{1,2})(?!\d)/.exec(sentence)
    if (!score || !/(?<!\p{L})gol/u.test(lower(sentence))) continue
    for (const [run] of sentence.matchAll(list)) {
      if (!/\(\d\)/.test(run)) continue
      const tally = new Map<string, number>()
      for (const part of run.split(/, | ve | ile /)) {
        const m = /^(.*?)(?: ?\((\d)\))?$/u.exec(part)!
        tally.set(m[1]!, m[2] ? Number(m[2]) : 1)
      }
      const total = [...tally.values()].reduce((a, b) => a + b, 0)
      if (total === Number(score[1]) || total === Number(score[2])) return tally
    }
  }
  return null
}

/** Tam ad ya da listede tek olan soyadı. */
function goalsOf(name: string, tally: Map<string, number>): number | null {
  if (tally.has(name)) return tally.get(name)!
  const last = (s: string) => s.split(' ').pop()!
  const hit = [...tally].filter(([n]) => last(n) === last(name) && (!name.includes(' ') || n.startsWith(name.split(' ')[0]!)))
  return hit.length === 1 ? hit[0]![1] : null
}

/** «Ugochukwu» → «Ugochukwu'nun»; metinde ya da kaynakta geçen yazım varsa o kullanılır. */
function genitive(name: string, texts: string): string {
  const seen = new RegExp(String.raw`${name.split(' ').pop()}['’](n?[ıiuü]n)(?!\p{L})`, 'u').exec(texts)?.[1]
  if (seen) return `${name}'${seen}`
  const vowel = [...lower(name).matchAll(/[aeıioöuü]/gu)].pop()?.[0] ?? 'e'
  const v = /[aı]/u.test(vowel) ? 'ı' : /[ei]/u.test(vowel) ? 'i' : /[ou]/u.test(vowel) ? 'u' : 'ü'
  return `${name}'${/[aeıioöuü]$/u.test(lower(name)) ? 'n' : ''}${v}n`
}

/** Haberin alanlarını birlikte denetler. */
export function guardGoalFields<K extends string>(fields: Partial<Record<K, unknown>>, source: string): { fields: Partial<Record<K, string>>; fixes: GoalFix[] } {
  const out: Partial<Record<K, string>> = {}
  const fixes: GoalFix[] = []
  for (const k of Object.keys(fields) as K[]) {
    const v = fields[k]
    if (typeof v !== 'string') continue
    const r = guardGoals(v, source)
    if (r.fixes.length) {
      out[k] = r.text
      fixes.push(...r.fixes)
    }
  }
  return { fields: out, fixes }
}
export const describeGoalFixes = (fixes: GoalFix[]) => fixes.map((f) => `${f.from} → ${f.to}`).join(' | ').slice(0, 300)

/** Başka dönemin sayısı («bu sezon 5 gol attı») maçın gol sayısı değildir. */
const OTHER_SPAN = /sezon|kariyer|lig(?:de|deki|in)|milli takım|toplamda|bugüne kadar|son \d+ maç|\d+ maçta|geçen (?:yıl|hafta)/u

/** Maçta atılan gol toplamı olmayan anlatım: «bir gol daha», «iki gol kaçırdı», «bir golün asistini yaptı», «ilk yarıda …». */
const NOT_TALLY = /(?<!\p{L})gol\p{L}* daha(?!\p{L})|kaçır|asist|pozisyon|gol pas|iptal|ofsayt|yarıda|devrede|dakika|kurtar|engelle|yedi(?!\p{L})/u

/** Metindeki golcü sayılarını kaynağa göre düzeltir. Kaynakta güvenilir liste yoksa metin aynen döner. */
export function guardGoals(text: string, source: string): { text: string; fixes: GoalFix[] } {
  const fixes: GoalFix[] = []
  if (!text || !/(?<!\p{L})gol/u.test(lower(text))) return { text, fixes }
  const tally = goalTally(source)
  if (!tally) return { text, fixes }
  const all = `${source}\n${text}`
  const fixed = text.split(/(?<=[.!?…])(\s+)|(\n+)/u).map((s) => {
    if (!s || OTHER_SPAN.test(lower(s)) || NOT_TALLY.test(lower(s))) return s ?? ''
    // «A, B ile C'nin ikişer golü» / «A ile B ikişer gol attı»
    const group = new RegExp(String.raw`(?<!\p{L})(${NAME}(?:(?:, | ve | ile )${NAME})+)(['’]n?[ıiuü]n)? (birer|ikişer|üçer|dörder|beşer) (?=(?:kez )?gol)`, 'gu')
    let out = s.replace(group, (whole, run: string, gen: string | undefined, each: string) => {
      const names = run.split(/, | ve | ile /)
      const counts = names.map((n) => goalsOf(n, tally))
      if (counts.some((c) => c == null || c > 5) || counts.every((c) => EACH[c!] === each)) return whole
      const to = counts.every((c) => c === counts[0])
        ? `${run}${gen ?? ''} ${EACH[counts[0]!]} `
        : `${names.map((n, k) => `${gen ? genitive(n, all) : n} ${WORD[counts[k]!]}`).join(', ')} `
      fixes.push({ from: whole.trim(), to: to.trim() })
      return to
    })
    // «Ugochukwu iki gol attı» / «Ugochukwu'nun 2 golü»
    const single = new RegExp(String.raw`(?<!\p{L})(${NAME})(['’]n?[ıiuü]n)? (bir|iki|üç|dört|beş|[1-5]) (?=gol)`, 'gu')
    out = out.replace(single, (whole, name: string, gen: string | undefined, n: string) => {
      const c = goalsOf(name, tally)
      if (c == null || c > 5 || c === COUNT[n]) return whole
      const to = `${name}${gen ?? ''} ${/\d/.test(n) ? c : WORD[c]} `
      fixes.push({ from: whole.trim(), to: to.trim() })
      return to
    })
    return out
  }).join('')
  return { text: fixed, fixes }
}
