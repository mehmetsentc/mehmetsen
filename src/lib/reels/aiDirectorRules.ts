/**
 * AI YÖNETMEN (Aralık 2026) — kurallar (saf modül; test edilir).
 *
 * Şablon seçilmeyen haber videosunda AI haberi okur ve konusuna göre şablonu, müziği ve tonu seçer.
 * Sert kurallar AI'a bırakılmaz (editoryal güvenlik):
 *   hassas haber → Kategori Kartı, müziksiz · son dakika → Son Dakika · siyaset → Siyaset tasarımı, müziksiz ·
 *   görsel / video yok → Kategori Kartı.
 * AI yalnız haberin malzemesine uygun şablonlar arasından seçer; müziği kurala göre kapalıysa açamaz.
 */
import { CATEGORY_DESIGNS } from './categoryDesigns'
import { REEL_TEMPLATES, defaultTemplateFor, type DefaultTemplateChoice, type ReelTemplateId } from './reelTemplates'

export type DirectorInput = {
  headline: string
  summary: string
  category: string
  categoryId: string | null
  place: string | null
  videos: number
  photos: number
  breaking: boolean
  sensitive: boolean
}

export type DirectorTone = 'ciddi' | 'canli' | 'sakin' | 'huzunlu' | 'heyecanli'

export type DirectorDecision = DefaultTemplateChoice & {
  /** kim karar verdi */
  source: 'ai' | 'kural'
  tone: DirectorTone | null
  /** editöre gösterilen kısa gerekçe */
  reason: string
}

export const DIRECTOR_TEMPLATE_LABEL: Partial<Record<ReelTemplateId | 'kart', string>> = {
  kart: 'Kategori Kartı',
  ...Object.fromEntries(REEL_TEMPLATES.map((t) => [t.id, t.label])),
}

/** AI'ın seçebileceği şablonlar ve ne zaman uygun oldukları (istemde kullanılır). */
export const DIRECTOR_MENU: Array<{ id: ReelTemplateId | 'kart'; when: string; needsVideo?: boolean }> = [
  { id: 'sosyal_haber', when: 'videolu haber; önce videonun kendi sesi, sonra spiker', needsVideo: true },
  { id: 'altyazili_orijinal', when: 'görüntünün kendi sesi önemli (olay yeri, açıklama, tezahürat); seslendirme yok', needsVideo: true },
  { id: 'altyazili', when: 'çok fotoğraflı, görsel ağırlıklı hafif haber; müzikli, seslendirmesiz' },
  { id: 'kart', when: 'tek fotoğraf, az malzeme' },
  // kategori tasarımları (son dakika ve vefat sert kuralla gelir; AI seçmez)
  ...CATEGORY_DESIGNS.filter((d) => d.id !== 'son_dakika' && d.id !== 'vefat' && d.id !== 'sanatci_vefat').map((d) => ({ id: `d_${d.id}` as const, when: d.when })),
]

/** Sert kural var mı? Varsa AI çağrılmaz. */
export function hardRule(s: DirectorInput): DirectorDecision | null {
  const rule = defaultTemplateFor(s)
  const c = (s.categoryId ?? '').toLocaleLowerCase('tr')
  const fixed = (reason: string): DirectorDecision => ({ ...rule, source: 'kural', tone: null, reason })
  if (rule.template === 'd_vefat' || rule.template === 'd_sanatci_vefat') return fixed('Vefat haberi: anma tasarımı, müziksiz')
  if (s.sensitive) return fixed('Hassas haber: sade kart, müziksiz, olay anı görüntüsü kullanılmaz')
  if (rule.template === 'd_son_dakika') return fixed('Son dakika haberi')
  if (rule.template === 'kart' && s.videos + s.photos < 1) return fixed('Haberde görsel ya da video yok')
  if (/siyaset|secim|seçim|meclis/.test(c)) return fixed('Siyaset haberi: sade anlatım, müziksiz')
  return null
}

export function allowedTemplates(s: Pick<DirectorInput, 'videos' | 'photos'>): Array<ReelTemplateId | 'kart'> {
  return DIRECTOR_MENU.filter((m) => !m.needsVideo || s.videos > 0).map((m) => m.id)
}

const TONES: DirectorTone[] = ['ciddi', 'canli', 'sakin', 'huzunlu', 'heyecanli']

/**
 * AI yanıtını doğrula: listede olmayan şablon → kural; müzik kurala göre kapalıysa kapalı kalır;
 * hüzünlü / sakin tonda müzik kapatılabilir.
 */
export function applyDirector(s: DirectorInput, raw: unknown): DirectorDecision {
  const rule = defaultTemplateFor(s)
  const fallback = (why: string): DirectorDecision => ({ ...rule, source: 'kural', tone: null, reason: why })
  if (!raw || typeof raw !== 'object') return fallback('AI yanıtı yok; kategori kuralı uygulandı')
  const r = raw as Record<string, unknown>
  const tpl = typeof r.template === 'string' ? r.template.trim() : ''
  if (!(allowedTemplates(s) as string[]).includes(tpl)) return fallback('AI geçersiz şablon önerdi; kategori kuralı uygulandı')
  const tone = TONES.includes(r.tone as DirectorTone) ? (r.tone as DirectorTone) : null
  let music: 'on' | 'off' = r.music === 'off' ? 'off' : 'on'
  if (rule.music === 'off') music = 'off'
  if (tone === 'huzunlu') music = 'off'
  const reason = typeof r.reason === 'string' && r.reason.trim() ? r.reason.replace(/\s+/g, ' ').trim().slice(0, 140) : 'AI yönetmen seçti'
  return { template: tpl as ReelTemplateId | 'kart', music, neutralMedia: rule.neutralMedia, source: 'ai', tone, reason }
}

/** AI'a sorulamayan haberde kural seçimi bu süre korunur (önizleme ile paylaşım aynı çıksın); sonra AI'a yeniden sorulur. */
export const RULE_DECISION_TTL_MS = 6 * 3600_000

/** Habere kayıtlı karar yeniden kullanılır mı? AI kararı kalıcı; kural kararı yalnız kısa süre ve «yeniden üret» denmediyse. */
export function canReuseDecision(saved: { source?: unknown; key?: unknown; at?: unknown } | null | undefined, key: string, o: { now: number; force?: boolean }): boolean {
  if (!saved || saved.key !== key) return false
  if (saved.source === 'ai') return true
  return !o.force && typeof saved.at === 'number' && o.now - saved.at < RULE_DECISION_TTL_MS
}

export function directorPrompt(s: DirectorInput): { system: string; user: string } {
  const menu = DIRECTOR_MENU.filter((m) => allowedTemplates(s).includes(m.id))
    .map((m) => `- ${m.id}: ${m.when}`)
    .join('\n')
  // VARSAYILAN GÖNDERİM (9 Ara 2026): kategori kuralının önerisi; AI özel bir neden yoksa bunu seçer
  const rule = defaultTemplateFor(s)
  return {
    system:
      'Sen NaHaber haber videolarının yönetmenisin. Haberi okuyup konusuna en uygun video şablonunu, müziği ve tonu seçersin. ' +
      'Habere yorum katmazsın; ölüm, afet, şiddet gibi ağır konularda müzik kapalı ve ton hüzünlü ya da sakin olur. ' +
      'Yalnız JSON döndür: {"template": "<id>", "music": "on"|"off", "tone": "ciddi"|"canli"|"sakin"|"huzunlu"|"heyecanli", "reason": "<en çok 12 kelime Türkçe gerekçe>"}',
    user:
      `Haber başlığı: ${s.headline.slice(0, 200)}\n` +
      `Özet: ${s.summary.slice(0, 600)}\n` +
      `Kategori: ${s.category}${s.place ? ` · Yer: ${s.place}` : ''}\n` +
      `Malzeme: ${s.videos} video, ${s.photos} fotoğraf\n\n` +
      `Seçilebilecek şablonlar:\n${menu}\n\n` +
      `Önerilen (kategori kuralı): ${rule.template}. Haberin konusu başka bir şablonu açıkça gerektirmiyorsa bunu seç.`,
  }
}
