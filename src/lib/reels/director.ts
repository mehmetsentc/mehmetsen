/**
 * REELS-4 — AI Reels editor: picks the story style and writes the spoken script.
 * Rules first (category → style); the LLM (Gemini fast) only writes the script in
 * the persona's style and may refine the style. Every LLM script is checked: every
 * number must exist in the source, length is bounded — otherwise the rule script is used.
 */
import { DEATH_LANGUAGE_RULE } from '@/lib/social/sensitiveNews'
import { SPOKEN_SCRIPT_RULES, pruneSpokenScript, tidyScriptPunctuation } from './spokenScriptRules'
import { guardRoles } from '@/lib/ai/editorial/roleGuard'
import { formatTrDate } from '@/lib/ai/editorial/followUp'
import type { ReelStyle } from './reelOptions'
import type { ReelPersona } from './personas'
import { NEWS_FOCUS_RULE, TONE_STRUCTURE } from './voiceTones'
import { buildVoiceText, VOICE_MAX_CHARS } from './timeline'

export type DirectorInput = {
  title: string
  summary: string
  categoryId: string
  categoryLabel: string
  breaking?: boolean
  postType?: string | null
  /** REELS-13: the article text (plain), so the anchor script covers the story, not only the headline. */
  body?: string
  /** Kategori kartının yazım talimatı (voiceTones.script) */
  toneHint?: string
  /** Kategoriye göre yazım yapısı ve sunum (voiceTones TONE_STRUCTURE); yoksa genel haber yapısı. */
  structure?: string
  /** OLAYIN GEÇMİŞİ: gelişme haberinde önceki haberlerimiz (`followUpHistoryBlock`) */
  history?: string
}

/**
 * REELS-13 — full news script: a newsreader's 40–60 s piece (≈ 14 characters per
 * second in Turkish). Facebook Reels must stay ≤ 90 s, so the hard ceiling leaves
 * room for the story video's own sound and the end card.
 */
export const NEWS_SCRIPT_MIN = 300
export const NEWS_SCRIPT_TARGET_MIN = 520
export const NEWS_SCRIPT_TARGET_MAX = 780
export const NEWS_SCRIPT_MAX = 860
/** Body text sent to the editor (characters). */
export const NEWS_BODY_MAX = 3500

export type DirectorResult = { style: ReelStyle; voiceText: string; source: 'ai' | 'rules'; note?: string }

const SPOR = /(spor|futbol|basketbol|voleybol|super-?lig|transfer|tenis|formula|motor)/
const MAGAZIN = /(magazin|eglence|eğlence|unlu|ünlü|dizi|sinema|kultur|kültür|sanat|muzik|müzik|yasam|yaşam)/
const ANALIZ = /(ekonomi|finans|borsa|piyasa|doviz|döviz|altin|altın|kripto|analiz|yorum|kose|köşe|yazar)/

export function styleByRules(i: Pick<DirectorInput, 'categoryId' | 'categoryLabel' | 'postType'>): ReelStyle {
  const k = `${i.categoryId} ${i.categoryLabel} ${i.postType ?? ''}`.toLocaleLowerCase('tr-TR')
  if (/(analysis|column|analiz|yorum)/.test(i.postType ?? '')) return 'analiz'
  if (SPOR.test(k)) return 'spor'
  if (MAGAZIN.test(k)) return 'magazin'
  if (ANALIZ.test(k)) return 'analiz'
  return 'haber'
}

const nums = (s: string) => (s.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/[.,]/g, ''))

/** Script safety: numbers ⊆ source numbers, sane length, no emoji/hashtags/URLs. */
export function scriptProblem(script: string, source: string, maxChars = VOICE_MAX_CHARS + 20): string | null {
  const s = script.trim()
  if (s.length < 25) return 'too_short'
  if (s.length > maxChars) return 'too_long'
  if (/[#@]|https?:|\p{Extended_Pictographic}/u.test(s)) return 'bad_chars'
  const src = new Set(nums(source))
  for (const n of nums(s)) if (!src.has(n)) return `number_not_in_source:${n}`
  return null
}

/**
 * GİRİŞ ODAĞI (14 Ara 2026): takip / yorum haberinde AI bazen ana olayla açıyor
 * («Fenerbahçe 3-1 yendi. Maçın ardından eski hakemler…»). Giriş cümlesi başlığın konusundan
 * uzak, sonraki cümle başlığa çok daha yakınsa ya da başlıkta olmayan bir skorla açılıyorsa
 * sorun döner; editör bir kez düzeltme ister.
 */
export function leadProblem(script: string, title: string): string | null {
  const [first, second] = sentencesOf(script)
  if (!first || !second) return null
  const score = /\b\d{1,2}\s*-\s*\d{1,2}\b/
  if (score.test(first) && !score.test(title)) return 'lead_recaps_score'
  const t = contentStems(title)
  const hit = (x: string) => [...contentStems(x)].filter((w) => t.has(w)).length
  const a = hit(first)
  const b = hit(second)
  if (a <= 1 && b >= a + 2) return 'lead_off_topic'
  return null
}

const LEAD_FIX =
  'DÜZELT: yazdığın metnin ilk cümlesi başlıktaki asıl konuyu değil, ana olayı / arka planı anlatıyor. ' +
  'Metni yeniden yaz: ilk cümle başlığın konusu olan BUGÜNKÜ gelişme olsun; ana olay (skor, ilk olay) en fazla bir yan cümleyle ve geçmiş zamanla geçsin. Aynı JSON biçiminde yanıt ver.'

export function directorPrompt(i: DirectorInput, persona: ReelPersona, oneSentence: boolean): { system: string; user: string } {
  return {
    system:
      'Sen NaHaber\'in Reels editörüsün. Haber videosu için kısa bir Türkçe seslendirme metni yazarsın. ' +
      'Kurallar: yalnızca verilen haberdeki bilgileri kullan, yeni bilgi/yorum/tahmin ekleme; iddiaları sahibine atfet; ' +
      'rakamları kaynakta yazıldığı gibi rakamla yaz (sesli okunuşa sistem çevirir); skorları "4-0" gibi yaz; emoji, etiket, link yok; ' +
      'KULAK İÇİN YAZ (ayrıntısı aşağıdaki SESLENDİRME YAZIMI bölümünde); ' +
      DEATH_LANGUAGE_RULE + ' ' +
      'özne ve yüklem net olsun, iç içe yan cümle kurma; kişi adını ilk geçtiği yerde haber metnindeki unvanıyla söyle; haber metninde unvan yoksa yalnızca adını söyle, kendi bildiğin unvanı ekleme (bilgin eski olabilir). ' +
      (oneSentence
        ? 'tek cümle, en fazla 120 karakter. '
        : 'PROFESYONEL ANLATIM: güvenilir bir sunucunun 40-60 saniyelik anlatımı; ' +
          'izleyici konuyu ilk kez duyuyormuş gibi açık, sakin ve anlaşılır anlat; kendi yorumunu katma, taraf tutma, duygu sömürüsü ve abartı yok; ' +
          `${NEWS_SCRIPT_TARGET_MIN}-${NEWS_SCRIPT_TARGET_MAX} karakter, 5-7 cümle. ` +
          NEWS_FOCUS_RULE + ' ' +
          (i.history?.trim() ? 'BU HABER KESİN OLARAK BİR TAKİP HABERİDİR (kullanıcı mesajında OLAYIN GEÇMİŞİ var): orada yazan bilgiyi yeniden anlatma. ' : '') +
          'KATEGORİYE GÖRE YAPI VE SUNUM (bu kategorinin anlatımı budur, başka kategorinin kalıbını kullanma): ' + (i.structure?.trim() || TONE_STRUCTURE.genel) + ' ' +
          'KONUM (haberde yer varsa): yer girişte BİR KEZ ve açık söylenir, ilçe haberinde il de verilir ("Bursa\'nın İnegöl ilçesinde"); mahalle, yol, mevki gibi ayrıntı ikinci cümleye kalır; il ve ilçe adını sonraki cümlelerde yeniden söyleme; ' +
          'geçmiş olayı en fazla tek cümleyle, tarihiyle ve geçmiş zamanla hatırlat ("20 Ekim\'de meydana gelen kazada…"); ' +
          'başlığı aynen tekrar etme, özetin cümlelerini kopyalama, kendi cümlelerinle anlat; ' +
          'selamlama, "merhaba", "bu haberde", "detaylar linkte" gibi kalıplar kullanma. ') +
      (i.toneHint ? `KATEGORİ TALİMATI: ${i.toneHint} ` : '') +
      'SUNUM: kategoriye yakışan deneyimli bir sunucu gibi; ilk cümle dinleyeni yakalayan bir BİLGİ cümlesi (soru değil), sonra akıcı ve ritmik cümleler; son cümle haberi bağlayan net bir kapanış. ' +
      `Sunucu: ${persona.name} (${persona.title}). Yazım tarzı: ${persona.writingStyle}\n` +
      SPOKEN_SCRIPT_RULES +
      '\nYanıtı yalnızca JSON ver: {"style":"haber|spor|magazin|analiz","script":"..."}',
    user:
      `Bugün: ${formatTrDate(Date.now(), true)}\nKategori: ${i.categoryLabel}\nBaşlık: ${i.title}\nÖzet: ${i.summary.slice(0, 900)}` +
      (!oneSentence && i.body?.trim() ? `\nHaber metni: ${i.body.replace(/\s+/g, ' ').trim().slice(0, NEWS_BODY_MAX)}` : '') +
      (i.history?.trim() ? `\n\n${i.history.trim().slice(0, 1500)}` : ''),
  }
}

/**
 * Seslendirme metni EKRANDA da görünür (altyazı, stüdyo metin kutusu): yazıldığı gibi kalır.
 * «CHP» → «Ce He Pe», «4-0» → «4 0» okunuşları yalnız sentezden hemen önce `toSpokenTurkish`
 * ile yapılır. Önceden burada harf harf yazılıyordu; altyazıya «Ce He Pe» düşüyor, çok dilli
 * sesler de onu İngilizce okuyordu.
 */
export function spokenForm(script: string): string {
  return script.replace(/\s+/g, ' ').trim()
}

export async function directReel(
  i: DirectorInput,
  persona: ReelPersona,
  llm: ((system: string, user: string) => Promise<string>) | null,
  opts: { oneSentence?: boolean } = {},
): Promise<DirectorResult> {
  const ruleStyle = i.breaking ? 'haber' : styleByRules(i)
  const fallbackText = opts.oneSentence ? buildVoiceText(i.title, '', 120) : pruneSpokenScript(buildNewsScript(i.title, i.summary, i.body ?? ''))
  if (!llm) return { style: ruleStyle, voiceText: fallbackText, source: 'rules' }
  try {
    const p = directorPrompt(i, persona, !!opts.oneSentence)
    const source = `${i.title} ${i.summary} ${i.body ?? ''}`
    const draft = (raw: string) => {
      const j = JSON.parse(raw.replace(/^```(?:json)?|```$/g, '').trim()) as { style?: string; script?: string }
      const raw0 = typeof j.script === 'string' ? pruneSpokenScript(tidyScriptPunctuation(j.script.replace(/\s+/g, ' ').trim())) : ''
      // A slightly long script is cut at the last whole sentence instead of being thrown away.
      // AI-ROLE-1: kaynakta olmayan / eski unvan seslendirmeye girmez
      return { j, script: guardRoles(opts.oneSentence ? raw0 : trimToSentences(raw0, NEWS_SCRIPT_MAX), source).text }
    }
    let { j, script } = draft(await llm(p.system, p.user))
    // GİRİŞ ODAĞI: ana olayla açan metin bir kez düzelttirilir; düzeltme bozuksa ilk metin kalır
    if (!opts.oneSentence && leadProblem(script, i.title)) {
      try {
        const fixed = draft(await llm(p.system, `${p.user}\n\nÖNCEKİ METNİN: ${script}\n\n${LEAD_FIX}`))
        if (fixed.script && !scriptProblem(fixed.script, source, NEWS_SCRIPT_MAX)) ({ j, script } = fixed)
      } catch {
        /* ilk metin kalır */
      }
    }
    let problem = scriptProblem(script, source, opts.oneSentence ? 140 : NEWS_SCRIPT_MAX)
    // A story with real body text must get a real news piece, not a one-liner.
    if (!problem && !opts.oneSentence && (i.body ?? '').length >= 300 && script.length < NEWS_SCRIPT_MIN) problem = 'too_short_for_story'
    const style = (['haber', 'spor', 'magazin', 'analiz'] as const).find((s) => s === j.style) ?? ruleStyle
    if (problem) return { style: ruleStyle, voiceText: fallbackText, source: 'rules', note: problem }
    return { style: i.breaking ? 'haber' : style, voiceText: spokenForm(script), source: 'ai' }
  } catch (err) {
    return { style: ruleStyle, voiceText: fallbackText, source: 'rules', note: err instanceof Error ? err.message.slice(0, 80) : 'llm_error' }
  }
}

/**
 * Whole sentences of a text (trimmed, empty ones dropped). A sentence ends at . ! ? …
 * FOLLOWED BY A SPACE, so «1.200», «19.30» or «2.5» never split a sentence.
 */
export function sentencesOf(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .trim()
    // sıra sayısı («15. haftasında», «2. Lig») cümle sonu değildir: noktadan sonra küçük harf gelirse bölünmez
    .split(/(?<=(?<!\d)[.!?…]["'»”’)\]]*|\d[!?…]["'»”’)\]]*|\d\.(?=\s+[^\p{Ll}\s]))\s+(?=[^\s])/u)
    .map((x) => x.trim())
    .filter((x) => x.length > 1)
}

/** Longest prefix of whole sentences that fits in max characters (the text itself when it fits). */
export function trimToSentences(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  let out = ''
  for (const s of sentencesOf(t)) {
    const next = out ? `${out} ${s}` : s
    if (next.length > max) break
    out = next
  }
  return out || t.slice(0, max)
}

/** Bir cümlenin içerik kökleri (Türkçe eklerden bağımsız: kelimenin ilk 5 harfi, kısa bağlaçlar hariç). */
const STOP = new Set(['için', 'ile', 'olan', 'oldu', 'olarak', 'gibi', 'daha', 'sonra', 'önce', 'kadar', 'göre', 'bir', 'iki', 'üç', 'ise', 'veya', 'yapılan', 'günü', 'saat'])
export function contentStems(text: string): Set<string> {
  const out = new Set<string>()
  for (const w of text.toLocaleLowerCase('tr-TR').replace(/['’][\p{L}]+/gu, '').split(/[^\p{L}\p{N}]+/u)) {
    if (!w || STOP.has(w)) continue
    if (/^\p{N}+$/u.test(w)) out.add(w)
    else if (w.length >= 3) out.add(w.slice(0, 5))
  }
  return out
}
/** Cümledeki bilginin ne kadarı daha önce söylendi (0–1). */
export function repeatedShare(sentence: string, said: Set<string>): number {
  const st = contentStems(sentence)
  if (!st.size) return 1
  let hit = 0
  for (const x of st) if (said.has(x)) hit++
  return hit / st.size
}

/**
 * REELS-13 rule script (no AI): headline, the summary and the opening sentences of
 * the article, whole sentences only, up to the target length. Never invents text.
 * TEKRAR (13 Ara 2026): haber metni çoğu zaman başlığı ve özeti yeniden anlatır; bilgisinin
 * çoğu (%60+) zaten söylenmiş cümle atlanır — aynı olay 2-3 kez okunmaz.
 */
export function buildNewsScript(headline: string, summary: string, body: string, max = NEWS_SCRIPT_TARGET_MAX): string {
  const h = headline.replace(/\s+/g, ' ').trim().replace(/[.!?…]*$/, '.')
  const parts: string[] = [h]
  const said = contentStems(h)
  for (const sent of [...sentencesOf(summary), ...sentencesOf(body)]) {
    if (sent.length < 25 || /https?:|@|#/.test(sent)) continue
    // rakamlarının hepsi zaten söylenmiş cümle (aynı sonucu yeniden anlatan) daha düşük eşikle atlanır
    const nums = sent.match(/\d+/g) ?? []
    const oldNums = nums.length > 0 && nums.every((n) => said.has(n))
    if (repeatedShare(sent, said) >= (oldNums ? 0.3 : 0.6)) continue
    const next = [...parts, sent].join(' ')
    if (next.length > max) break
    parts.push(sent)
    for (const x of contentStems(sent)) said.add(x)
  }
  return parts.join(' ')
}
