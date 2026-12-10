/**
 * KONU TEMASI (9 Ara 2026): haberin konusuna göre video efekti ve vurgu rengi.
 *  • kar haberi      → düşen kar taneleri, buz mavisi vurgu
 *  • yağmur / sel    → yağmur çizgileri, çelik mavisi vurgu
 *  • asayiş / operasyon → lacivert vurgu (efekt yok)
 *  • cinayet (10 Ara 2026) → kenarlardan kırmızı-mavi polis ışığı; yalnız cinayet haberlerinde
 * Saf modül (tarayıcıda da kullanılır). Editörün efekt seçimi her zaman önce gelir; hassas haberde
 * (ölüm, ağır şiddet) konu efekti kullanılmaz.
 */

export type TopicThemeId = 'kar' | 'yagmur' | 'asayis' | 'cinayet'

export interface TopicTheme {
  id: TopicThemeId
  label: string
  /** videoEffects.ts kimliği; null = yalnız vurgu rengi */
  effect: string | null
  /** şehir rengi yoksa kullanılan vurgu rengi */
  accent: string
}

export const TOPIC_THEMES: Record<TopicThemeId, TopicTheme> = {
  kar: { id: 'kar', label: 'Kar', effect: 'kar-yagisi', accent: '#4FA8D8' },
  yagmur: { id: 'yagmur', label: 'Yağmur', effect: 'yagmur', accent: '#3A6EA5' },
  asayis: { id: 'asayis', label: 'Asayiş', effect: null, accent: '#1E3A8A' },
  cinayet: { id: 'cinayet', label: 'Cinayet', effect: 'polis-isigi', accent: '#1E3A8A' },
}

const KAR = /(?:^|[\s,.;:'"«(])(kar\s*(yağışı|yağdı|yağıyor|yağacak|fırtınası|kalınlığı|tatili|nedeniyle|altında|esareti|küreme|temizleme)|karla\s*(kaplandı|kaplı|mücadele)|kara\s*gömüldü|kar\s*tatil|çığ\s|lapa\s*lapa|beyaza\s*büründü|buzlanma|kartopu|kayak\s*merkezi)/u
const YAGMUR = /(?:^|[\s,.;:'"«(])(sağanak|yağmur|sel\b|sel\s|selde|sele\s|su\s*baskın|dolu\s*yağ|taşkın|dere\s*taştı|göle\s*döndü|caddeler\w*\s*göl|meteoroloji\w*\s*(sarı|turuncu)\s*kod)/u
const ASAYIS = /(?:^|[\s,.;:'"«(])(operasyon|gözaltı|tutuklan|şüpheli|uyuşturucu|kaçakçılık|silahlı|gasp|hırsız|dolandırıc|polis\s*ekipleri|jandarma|asayiş|firari|yakalandı|suçüstü|baskın\s*düzenlen)/u

/** Polis ışığı yalnız cinayet haberlerinde (kullanıcı kararı, 10 Ara 2026). */
const CINAYET = /(cinayet|öldürül|öldürdü|katled|katil\b|katili|silahlı\s*saldırı|bıçaklı\s*saldırı|bıçaklanarak|vurularak\s*(öldü|hayatını)|kurşunlanarak|ölü\s*bulundu|cesedi\s*bulundu|cansız\s*bedeni)/u

/** Başlık ve özetten konu teması; kategori «asayiş» ise asayiş teması önceliklidir. */
export function topicTheme(s: { headline?: string | null; summary?: string | null; categoryId?: string | null }): TopicTheme | null {
  const t = `${s.headline ?? ''} ${s.summary ?? ''}`.toLocaleLowerCase('tr-TR')
  const c = (s.categoryId ?? '').toLocaleLowerCase('tr-TR')
  if (CINAYET.test(t) && (/asayis|asayiş/.test(c) || ASAYIS.test(t) || !c || /gundem|gündem|yerel/.test(c))) return TOPIC_THEMES.cinayet
  if (/asayis|asayiş/.test(c)) return TOPIC_THEMES.asayis
  if (KAR.test(t)) return TOPIC_THEMES.kar
  if (YAGMUR.test(t)) return TOPIC_THEMES.yagmur
  if (ASAYIS.test(t)) return TOPIC_THEMES.asayis
  return null
}

/**
 * Konu efektinin şablon varsayılanı yerine geçmesi: hassas haberde hiç (yağmur/kar bile — yas
 * haberine «süs» olmasın). İstisna: cinayet haberinin polis ışığı hassas haberde de yanar
 * (kullanıcı kararı); diğer asayiş haberlerinde ışık yok.
 */
export function topicEffectDefault(topic: TopicTheme | null, templateDefault: string | null, sensitive: boolean): string | null {
  if (!topic || !topic.effect) return templateDefault
  if (sensitive && topic.id !== 'cinayet') return templateDefault
  return topic.effect
}

/** Hassas haberde bile izin verilen konu efekti (yalnız cinayet → polis ışığı). */
export const topicForcedEffect = (topic: TopicTheme | null): string | null => (topic?.id === 'cinayet' ? topic.effect : null)
