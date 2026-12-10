/**
 * TELAFFUZ SÖZLÜĞÜ — İngilizce bir sözcükle aynı yazılan Türkçe yer adları.
 * Yapay zekâ sesleri (Chirp 3 HD, Gemini) «Batman» ilini İngilizce çizgi roman kahramanı gibi
 * «Betmen» diye okuyabiliyor. Çözüm iki yoldan:
 *   • Google sesleri (Standard / Wavenet / Neural2 / Chirp 3 HD): SSML <phoneme> ile IPA okunuşu.
 *   • Gemini TTS (SSML yok): stil yönergesine açık telaffuz notu.
 * Metnin kendisi değişmez (altyazı / ekran yazısı aynı kalır).
 */

import { acronym } from './ttsNormalize'

export type Pronunciation = {
  /** yazılış (büyük harfle başlar; Türkçe ekleri «Batman'da», «Batmanlı» da yakalanır) */
  word: string
  /** IPA okunuşu */
  ipa: string
  /** Gemini için açıklama */
  hint: string
}

export const PRONUNCIATIONS: Pronunciation[] = [
  { word: 'Batman', ipa: 'ˈbatman', hint: '«Batman» is a city and province in Turkey: say it the Turkish way, BAHT-mahn (both vowels like the a in "father", stress on the first syllable), never like the English superhero "Betmen"' },
]

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** sözcüğün kendisi (eki hariç) — «Batman'da», «Batmanlı», «Batman Petrol» */
function wordRe(word: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\d])${word}(?=$|[^\\p{L}]|l[ıi]|da|de|ta|te|dan|den|tan|ten|a|e|ın|in|ı|i)`, 'gu')
}

/** metinde sözlükten geçen sözcükler */
export function pronunciationsIn(text: string): Pronunciation[] {
  return PRONUNCIATIONS.filter((p) => wordRe(p.word).test(text))
}

/** Google sesleri için SSML (sözlük sözcüğü yoksa null → düz metin gönderilir). */
export function toPronunciationSsml(text: string): string | null {
  const hits = pronunciationsIn(text)
  if (!hits.length) return null
  // önce bütün metni kaçır, sonra sözcükleri <phoneme> ile sar (sözcüklerde özel karakter yok)
  let s = esc(text)
  for (const p of hits) s = s.replace(wordRe(p.word), `<phoneme alphabet="ipa" ph="${esc(p.ipa)}">${p.word}</phoneme>`)
  return `<speak>${s}</speak>`
}

/**
 * Metindeki büyük harfli kısaltmalar ve Türk spikerin okunuşu (CHP → «Ce He Pe»,
 * BBC → «Bi Bi Si»). Okunuşu yazılışıyla aynı olanlar (NATO, AFAD) listelenmez.
 */
export function acronymsIn(text: string): Array<{ word: string; say: string }> {
  const out: Array<{ word: string; say: string }> = []
  const seen = new Set<string>()
  for (const m of text.matchAll(/(?<!\p{L})([A-ZÇĞİÖŞÜ]{2,6})(?!\p{L})/gu)) {
    const w = m[1]!
    if (seen.has(w) || w === 'TL') continue
    seen.add(w)
    const say = acronym(w)
    if (say.toLocaleLowerCase('tr-TR') !== w.toLocaleLowerCase('tr-TR')) out.push({ word: w, say })
    if (out.length >= 12) break
  }
  return out
}

/** Gemini TTS yönergesine eklenecek not (yoksa boş). */
export function pronunciationPrompt(text: string): string {
  const hints = pronunciationsIn(text).map((p) => p.hint)
  const acr = acronymsIn(text)
  if (acr.length) {
    hints.push(
      `Abbreviations are read letter by letter the way a Turkish newsreader says them, using TURKISH letter names (C = "ce" like the "je" in "jet", H = "he", P = "pe", K = "ka", S = "se"), never English letter names: ${acr.map((a) => `${a.word} = "${a.say}"`).join(', ')}`,
    )
  }
  // İSİM KURALI (10 Ara 2026): ses «Öğünç» gibi soyadlarını «Ö, yumuşak g, ü, n, ç» diye harf harf
  // okuyor, kısaltmaların açılımını kendisi ekliyordu. Her seslendirmede söylenir.
  const base = ' Read the text exactly as written, word by word. Read every person name, surname and place name as one normal Turkish word (e.g. Öğünç, Cumalıkızık); never spell a name letter by letter and never say letter names such as "yumuşak g". Never add, expand or explain abbreviations yourself.'
  return base + (hints.length ? ` Pronunciation: ${hints.join('; ')}.` : '')
}
