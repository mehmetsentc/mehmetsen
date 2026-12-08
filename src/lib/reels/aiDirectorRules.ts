/**
 * AI YÖNETMEN (Aralık 2026) — kurallar (saf modül; test edilir).
 *
 * Şablon seçilmeyen haber videosunda AI haberi okur ve konusuna göre şablonu, müziği ve tonu seçer.
 * Sert kurallar AI'a bırakılmaz (editoryal güvenlik):
 *   hassas haber → Kategori Kartı, müziksiz · son dakika → Son Dakika · siyaset → Klasik, müziksiz ·
 *   yerel → Konum (81 İl) · görsel / video yok → Kategori Kartı.
 * AI yalnız haberin malzemesine uygun şablonlar arasından seçer; müziği kurala göre kapalıysa açamaz.
 */
import { defaultTemplateFor, type DefaultTemplateChoice, type ReelTemplateId } from './reelTemplates'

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
  standart: 'Standart Haber',
  konum: 'Konum (81 İl)',
  altyazili: 'Altyazılı Haber',
  altyazili_orijinal: 'Orijinal Ses + Altyazı',
  sahadan: 'Sahadan',
  spor: 'Spor',
  akis: 'Akış',
  gazete: 'Gazete',
  vurgu: 'Vurgu',
  analiz: 'Analiz',
  klasik: 'Klasik',
  sondakika: 'Son Dakika',
  kart: 'Kategori Kartı',
  kutulu: 'Kutulu Altyazı',
  ajans: 'Ajans',
  cerceve: 'Çerçeveli Kart',
  bant: 'Marka Bandı',
  skor: 'Skor',
  mac_sonucu: 'Maç Sonucu',
  futbol_analiz: 'Futbol Analiz',
  spor_flas: 'Spor Flaş',
  magazin: 'Magazin',
  manset: 'Manşet',
  teknoloji: 'Teknoloji Kartı',
  kesif: 'Keşif',
  kartpostal: 'Kartpostal',
  rota: 'Rota',
  dosya: 'Dosya',
}

/** AI'ın seçebileceği şablonlar ve ne zaman uygun oldukları (istemde kullanılır). */
export const DIRECTOR_MENU: Array<{ id: ReelTemplateId | 'kart'; when: string; needsVideo?: boolean }> = [
  { id: 'standart', when: 'genel haber; seslendirmeli, fotoğraf ve videolar sahne sahne' },
  { id: 'altyazili_orijinal', when: 'görüntünün kendi sesi önemli (olay yeri, açıklama, tezahürat); seslendirme yok', needsVideo: true },
  { id: 'sahadan', when: 'olay yerinden çekim; önce sahanın sesi sonra spiker', needsVideo: true },
  { id: 'altyazili', when: 'çok fotoğraflı, görsel ağırlıklı hafif haber; müzikli, seslendirmesiz' },
  { id: 'spor', when: 'maç, gol, transfer', needsVideo: true },
  { id: 'akis', when: 'gündem, dünya, asayiş; büyük başlık ve akan alt yazı' },
  { id: 'gazete', when: 'ağır, resmi ya da açıklama haberi; sakin gazete görünümü' },
  { id: 'analiz', when: 'ekonomi, rakam, piyasa, karşılaştırma' },
  { id: 'vurgu', when: 'magazin, kültür-sanat, eğlence, yaşam' },
  { id: 'klasik', when: 'spiker anlatımı, sade' },
  { id: 'kart', when: 'tek fotoğraf, az malzeme' },
  // GLOBAL TASARIMLAR (Aralık 2026, «Global haber reels şablonları» araştırması) — varsayılan gönderim bunlardan
  { id: 'kutulu', when: 'dünya haberi; satır satır kutulu altyazı' },
  { id: 'ajans', when: 'resmi açıklama, asayiş, gündem; koyu bant ve alt şerit (yer · tarih)' },
  { id: 'cerceve', when: 'tek güçlü görsel; görüntü çerçeveli kartta, büyük başlık' },
  { id: 'bant', when: 'kısa gündem haberi; üstte marka bandı, büyük harf başlık' },
  { id: 'manset', when: 'önemli manşet haberi; serif başlık, gazete manşeti' },
  { id: 'skor', when: 'spor haberi (skorsuz); tek kelime vurgu ve skor kartı' },
  { id: 'mac_sonucu', when: 'başlıkta maç skoru olan spor haberi; skor tabelası' },
  { id: 'futbol_analiz', when: 'spor analizi, taktik, yorum, istatistik' },
  { id: 'spor_flas', when: 'son dakika spor gelişmesi (sakatlık, transfer); «son dakika» yazısı yok' },
  { id: 'magazin', when: 'magazin, ünlüler, yaşam, dizi-sinema' },
  { id: 'teknoloji', when: 'teknoloji, bilim, internet, yapay zekâ' },
  { id: 'kesif', when: 'turizm, gezi, doğa, manzara' },
  { id: 'kartpostal', when: 'turizm, şehir tanıtımı; kartpostal görünümü' },
  { id: 'rota', when: 'yol, ulaşım, gezi rotası' },
  { id: 'dosya', when: 'asayiş, adliye, soruşturma (hassas olmayan)' },
]

/** Sert kural var mı? Varsa AI çağrılmaz. */
export function hardRule(s: DirectorInput): DirectorDecision | null {
  const rule = defaultTemplateFor(s)
  const c = (s.categoryId ?? '').toLocaleLowerCase('tr')
  const fixed = (reason: string): DirectorDecision => ({ ...rule, source: 'kural', tone: null, reason })
  if (s.sensitive) return fixed('Hassas haber: sade kart, müziksiz, olay anı görüntüsü kullanılmaz')
  if (rule.template === 'sondakika') return fixed('Son dakika haberi')
  if (rule.template === 'kart' && s.videos + s.photos < 1) return fixed('Haberde görsel ya da video yok')
  if (/siyaset|secim|seçim|meclis/.test(c)) return fixed('Siyaset haberi: sade anlatım, müziksiz')
  // YEREL (9 Ara 2026): yerel haber artık sabit «Konum (81 İl)» değil — AI malzemeye göre seçer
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

export function directorPrompt(s: DirectorInput): { system: string; user: string } {
  const menu = DIRECTOR_MENU.filter((m) => allowedTemplates(s).includes(m.id))
    .map((m) => `- ${m.id}: ${m.when}`)
    .join('\n')
  // VARSAYILAN GÖNDERİM (9 Ara 2026): kategori kuralının global tasarım önerisi; AI özel bir neden yoksa bunu seçer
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
      `Önerilen (global haber kanalı tasarımı, kategori kuralı): ${rule.template}. Haberin konusu başka bir şablonu açıkça gerektirmiyorsa bunu seç.`,
  }
}
