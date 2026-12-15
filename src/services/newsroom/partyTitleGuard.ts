/**
 * PARTİ / UNVAN KORUYUCUSU (15 Ara 2026)
 *
 * Diyarbakır haberinde kaynak gövdesi «YENİ Parti Genel Başkanı Özgür Özel» diyordu; sayfanın
 * altındaki eski bir soru-cevap kutusunda bir kez «CHP Genel Başkanı Özgür Özel» geçiyordu.
 * AI yazar (kendi eski bilgisiyle de uyumlu olduğu için) CHP'yi seçti, «Yeni Parti» hiç yazılmadı.
 *
 * Kural: bir kişinin partisi kaynakta İLK geçtiği yerdeki (haber gövdesinin başı) partidir.
 * AI metninde o kişiye başka bir parti yazılmışsa kaynaktakiyle değiştirilir. Kaynak aynı kişi
 * için iki farklı parti veriyorsa `conflict` döner (haber elle onaya düşer).
 */

type PartyDef = { key: string; label: string; re: string }

/** Uzun ad önce (alternation sırası önemli). `label` düzeltmede metne yazılan biçim. */
const PARTIES: PartyDef[] = [
  { key: 'CHP', label: 'CHP', re: "Cumhuriyet\\s+Halk\\s+Partisi|CHP" },
  { key: 'MHP', label: 'MHP', re: "Milliyetçi\\s+Hareket\\s+Partisi|MHP" },
  { key: 'AKP', label: 'AK Parti', re: "Adalet\\s+ve\\s+Kalkınma\\s+Partisi|AK\\s+Parti|AKP" },
  { key: 'DEM', label: 'DEM Parti', re: "Halkların\\s+Eşitlik\\s+ve\\s+Demokrasi\\s+Partisi|DEM\\s+Parti" },
  { key: 'HDP', label: 'HDP', re: "Halkların\\s+Demokratik\\s+Partisi|HDP" },
  { key: 'IYI', label: 'İYİ Parti', re: "İYİ\\s+Parti|İyi\\s+Parti" },
  { key: 'YENI', label: 'Yeni Parti', re: "YENİ\\s+Parti|Yeni\\s+Parti" },
  { key: 'YRP', label: 'Yeniden Refah Partisi', re: "Yeniden\\s+Refah\\s+Partisi" },
  { key: 'ZAFER', label: 'Zafer Partisi', re: "Zafer\\s+Partisi" },
  { key: 'SAADET', label: 'Saadet Partisi', re: "Saadet\\s+Partisi" },
  { key: 'DEVA', label: 'DEVA Partisi', re: "DEVA\\s+Partisi" },
  { key: 'GELECEK', label: 'Gelecek Partisi', re: "Gelecek\\s+Partisi" },
  { key: 'TIP', label: 'TİP', re: "Türkiye\\s+İşçi\\s+Partisi|TİP" },
  { key: 'MEMLEKET', label: 'Memleket Partisi', re: "Memleket\\s+Partisi" },
  { key: 'BBP', label: 'BBP', re: "Büyük\\s+Birlik\\s+Partisi|BBP" },
  { key: 'DSP', label: 'DSP', re: "Demokratik\\s+Sol\\s+Parti|DSP" },
]

const PARTY_ALT = PARTIES.map((p) => `(?:${p.re})`).join('|')
const ROLE = "(?:Genel\\s+Başkan(?:ı|\\s+Yardımcısı)|Genel\\s+Sekreteri|Grup\\s+Başkan(?:ı|vekili)|Grup\\s+Başkanvekili|İl\\s+Başkanı|İlçe\\s+Başkanı|Sözcüsü|lideri|Başkanı|Milletvekili|milletvekili|Kurucu\\s+Başkanı)"
const NAME = "(\\p{Lu}[\\p{Ll}çğıöşü]+(?:\\s+\\p{Lu}[\\p{Ll}çğıöşü]+){1,2})"
/** «CHP Genel Başkanı Özgür Özel», «Yeni Parti lideri Özgür Özel», «MHP İzmir Milletvekili Ali Veli» */
const MENTION_RE = new RegExp(
  `(?<![\\p{L}])(${PARTY_ALT})(?:'(?:in|ın|un|ün|nin|nın|nun|nün))?\\s+(?:\\p{Lu}[\\p{Ll}çğıöşü]+\\s+)?${ROLE}\\s+${NAME}`,
  'gu',
)

function partyKeyOf(text: string): PartyDef | null {
  for (const p of PARTIES) if (new RegExp(`^(?:${p.re})$`, 'u').test(text.trim())) return p
  return null
}

export type PartyMention = { name: string; party: PartyDef; raw: string; partyText: string; index: number }

export function partyMentions(text: string): PartyMention[] {
  const out: PartyMention[] = []
  for (const m of (text || '').matchAll(MENTION_RE)) {
    const party = partyKeyOf(m[1]!)
    if (!party) continue
    out.push({ name: m[2]!.replace(/\s+/g, ' '), party, raw: m[0], partyText: m[1]!, index: m.index ?? 0 })
  }
  return out
}

/** Soyadı eşleşmesi yeterli («Özgür Özel» ↔ «Özel» değil; ad + soyad aynı olmalı). */
const nameKey = (n: string) => n.toLocaleLowerCase('tr-TR')

export type PartyGuardResult = {
  /** düzeltilmiş alanlar */
  fields: Record<string, string>
  /** yapılan değişiklikler (log / denetim) */
  changes: Array<{ name: string; from: string; to: string }>
  /** kaynak aynı kişi için birden fazla parti veriyor */
  conflicts: Array<{ name: string; parties: string[] }>
}

/**
 * `source`: kaynak gövdesi (başlık + metin, kaynak sırasıyla). `fields`: AI çıktısı alanları.
 */
export function guardPartyTitles(source: string, fields: Record<string, string>): PartyGuardResult {
  const truth = new Map<string, PartyDef>()
  const seen = new Map<string, Set<string>>()
  for (const m of partyMentions(source)) {
    const k = nameKey(m.name)
    if (!truth.has(k)) truth.set(k, m.party)
    if (!seen.has(k)) seen.set(k, new Set())
    seen.get(k)!.add(m.party.key)
  }
  const conflicts = [...seen.entries()]
    .filter(([, s]) => s.size > 1)
    .map(([k, s]) => ({ name: k, parties: [...s] }))

  const changes: PartyGuardResult['changes'] = []
  const out: Record<string, string> = {}
  for (const [field, value] of Object.entries(fields)) {
    if (!value) {
      out[field] = value
      continue
    }
    out[field] = value.replace(MENTION_RE, (whole, partyText: string, name: string) => {
      const want = truth.get(nameKey(name.replace(/\s+/g, ' ')))
      const have = partyKeyOf(partyText)
      if (!want || !have || want.key === have.key) return whole
      changes.push({ name, from: partyText, to: want.label })
      return whole.replace(partyText, want.label)
    })
  }
  return { fields: out, changes, conflicts }
}
