/**
 * KONU TEMASI (9 Ara 2026): haberin konusuna göre video efekti ve vurgu rengi.
 *  • kar haberi      → düşen kar taneleri, buz mavisi vurgu
 *  • yağmur / sel    → yağmur çizgileri, çelik mavisi vurgu
 *  • asayiş / operasyon → kenarlardan kırmızı-mavi polis ışığı, lacivert vurgu
 * Saf modül (tarayıcıda da kullanılır). Editörün efekt seçimi her zaman önce gelir; hassas haberde
 * (ölüm, ağır şiddet) konu efekti kullanılmaz.
 */

export type TopicThemeId = 'kar' | 'yagmur' | 'asayis'

export interface TopicTheme {
  id: TopicThemeId
  label: string
  /** videoEffects.ts kimliği */
  effect: string
  /** şehir rengi yoksa kullanılan vurgu rengi */
  accent: string
}

export const TOPIC_THEMES: Record<TopicThemeId, TopicTheme> = {
  kar: { id: 'kar', label: 'Kar', effect: 'kar-yagisi', accent: '#4FA8D8' },
  yagmur: { id: 'yagmur', label: 'Yağmur', effect: 'yagmur', accent: '#3A6EA5' },
  asayis: { id: 'asayis', label: 'Asayiş', effect: 'polis-isigi', accent: '#1E3A8A' },
}

const KAR = /(?:^|[\s,.;:'"«(])(kar\s*(yağışı|yağdı|yağıyor|yağacak|fırtınası|kalınlığı|tatili|nedeniyle|altında|esareti|küreme|temizleme)|karla\s*(kaplandı|kaplı|mücadele)|kara\s*gömüldü|kar\s*tatil|çığ\s|lapa\s*lapa|beyaza\s*büründü|buzlanma|kartopu|kayak\s*merkezi)/u
const YAGMUR = /(?:^|[\s,.;:'"«(])(sağanak|yağmur|sel\b|sel\s|selde|sele\s|su\s*baskın|dolu\s*yağ|taşkın|dere\s*taştı|göle\s*döndü|caddeler\w*\s*göl|meteoroloji\w*\s*(sarı|turuncu)\s*kod)/u
const ASAYIS = /(?:^|[\s,.;:'"«(])(operasyon|gözaltı|tutuklan|şüpheli|uyuşturucu|kaçakçılık|silahlı|gasp|hırsız|dolandırıc|polis\s*ekipleri|jandarma|asayiş|firari|yakalandı|suçüstü|baskın\s*düzenlen)/u

/** Başlık ve özetten konu teması; kategori «asayiş» ise asayiş teması önceliklidir. */
export function topicTheme(s: { headline?: string | null; summary?: string | null; categoryId?: string | null }): TopicTheme | null {
  const t = `${s.headline ?? ''} ${s.summary ?? ''}`.toLocaleLowerCase('tr-TR')
  const c = (s.categoryId ?? '').toLocaleLowerCase('tr-TR')
  if (/asayis|asayiş/.test(c)) return TOPIC_THEMES.asayis
  if (KAR.test(t)) return TOPIC_THEMES.kar
  if (YAGMUR.test(t)) return TOPIC_THEMES.yagmur
  if (ASAYIS.test(t)) return TOPIC_THEMES.asayis
  return null
}

/**
 * Konu efektinin şablon varsayılanı yerine geçmesi: hassas haberde hiç (yağmur/kar bile — yas
 * haberine «süs» olmasın); polis ışığı yalnız asayiş teması içindir.
 */
export function topicEffectDefault(topic: TopicTheme | null, templateDefault: string | null, sensitive: boolean): string | null {
  if (!topic || sensitive) return templateDefault
  return topic.effect
}
