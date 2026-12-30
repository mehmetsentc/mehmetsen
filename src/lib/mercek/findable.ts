/** Ücretsiz hazırlanabilen yerler: adı yazılı kişinin gerçek fotoğrafı ve metni tırnak içinde verilmiş yazı kartı (saf, tarayıcıda da çalışır). */
import type { ClipSlot } from '@/lib/edit/slots'

type Slot = Pick<ClipSlot, 'kind' | 'add'>
const NAME = String.raw`\p{Lu}[\p{L}\d.-]*(?: \p{Lu}[\p{L}\d.-]*){0,3}`
const PEOPLE = new RegExp(String.raw`^(${NAME}(?:, ${NAME})*(?: (?:ve|ile) ${NAME})?)['’]\p{Ll}+`, 'u')
export const PEOPLE_MAX = 4

/** “Alpay, Soner Olgun ve Nev'in arşiv portreleri” → üç ad. Ad yoksa boş. */
export function peopleOf(s: Slot): string[] {
  const m = s.kind === 'PHOTO' ? PEOPLE.exec(s.add.trim()) : null
  const names = m ? [...new Set(m[1]!.split(/, | ve | ile /))] : []
  return names.length <= PEOPLE_MAX ? names : []
}
const quotes = (add: string) => [...add.matchAll(/["“”«]([^"“”«»]{2,90})["“”»]/g)].map((m) => m[1]!.trim())
/** Fotoğrafın altına yazılması istenen tarih. */
export const dateOf = (s: Slot) => quotes(s.add).find((q) => /^\d{1,2} \p{Lu}\p{Ll}+ \d{4}$/u.test(q)) ?? null
/** Yazı kartının satırları, senaryodaki sözcüklerle. Harita isteyen yer yazıyla geçiştirilmez. */
export function wordsOf(s: Slot): string[] {
  if (!['CHART', 'TIMELINE'].includes(s.kind) || /harita/iu.test(s.add)) return []
  const list = [...new Set(quotes(s.add))]
  return list.length <= 5 ? list : []
}
type Made = { url: string; name: string } | undefined
/** Üstünde fotoğrafçı ya da «Temsilî görsel» yazısı olan eski görsel; tek tuş onu yazısız hâliyle değiştirir. */
export const isDated = (a: Made) => !!a && (/\/foto-[0-9a-f]{16}\.png/.test(a.url) || (/\/hazir-[0-9a-f]{16}\.png/.test(a.url) && a.name.startsWith('Temsilî')))
/** Projedeki yapay sahne (yeni ya da eski). */
export const isScene = (a: { url: string; name: string }) => /\/(?:sahne|hazir)-[0-9a-f]{16}\.png/.test(a.url) && a.name.startsWith('Temsilî')
export const isFree = (s: Slot) => peopleOf(s).length > 0 || wordsOf(s).length > 0

const DIGIT: Record<string, string> = { Bir: '1', İki: '2', Üç: '3', Dört: '4', Beş: '5', Altı: '6', Yedi: '7', Sekiz: '8', Dokuz: '9' }
/** Seslendirme için yazıyla yazılmış sahne adı aramada rakamla da denenir: Blok Üç → Blok3. */
export function spellings(name: string): string[] {
  const m = /^(.+) (\p{Lu}\p{Ll}+)$/u.exec(name)
  const d = m ? DIGIT[m[2]!] : undefined
  return d ? [`${m![1]}${d}`, `${m![1]} ${d}`, name] : [name]
}
