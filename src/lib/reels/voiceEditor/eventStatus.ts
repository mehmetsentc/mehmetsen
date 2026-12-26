/**
 * VOICE DIRECTOR — olay statüsü (26 Ara 2026 master talimatı): yangın, transfer, adli süreç ve düzenlemede aşama ayrımı.
 * Her aşamanın bir sırası vardır; seslendirme haberin yazdığından İLERİ bir aşama söyleyemez. Saf modül, AI çağrısı yok.
 */
export type StatusGroup = 'yangin' | 'transfer' | 'adli' | 'duzenleme'
export type EventStatus =
  | 'FIRE_ONGOING' | 'FIRE_CONTROLLED' | 'FIRE_COOLING' | 'FIRE_EXTINGUISHED'
  | 'TRANSFER_INTEREST' | 'TRANSFER_TALKS' | 'TRANSFER_AGREED' | 'TRANSFER_SIGNED'
  | 'JUDICIAL_ALLEGATION' | 'JUDICIAL_DETAINED' | 'JUDICIAL_ARRESTED' | 'JUDICIAL_CONVICTED'
  | 'LAW_PROPOSAL' | 'LAW_COMMITTEE' | 'LAW_PASSED' | 'LAW_IN_FORCE'

type Stage = { id: EventStatus; group: StatusGroup; rank: number; label: string; re: RegExp }
const L = '(?<!\\p{L})'
const S = (id: EventStatus, group: StatusGroup, rank: number, label: string, src: string): Stage => ({ id, group, rank, label, re: new RegExp(`${L}(?:${src})`, 'u') })

const STAGES: Stage[] = [
  S('FIRE_ONGOING', 'yangin', 1, 'Yangın sürüyor', 'yangın\\p{L}* (?:çıktı|sürüyor|devam ediyor|büyüyor)|alevlere müdahale|kontrol altına al(?:mak|ınması|maya)|müdahale(?:si|leri)? (?:sürüyor|devam)|söndürme çalışma'),
  S('FIRE_CONTROLLED', 'yangin', 2, 'Yangın kontrol altında', 'kontrol altına (?:alın(?:dı|mış|an|arak|ması(?:nın|yla)|dığı)|ald(?:ı|ık|ığı)|alarak)|kontrol altında'),
  S('FIRE_COOLING', 'yangin', 3, 'Soğutma çalışması sürüyor', 'soğutma'),
  S('FIRE_EXTINGUISHED', 'yangin', 4, 'Yangın söndürüldü', 'söndürül(?:dü|müş|en|erek|düğü|mesiyle|mesinin)|söndür(?:dü|erek|düğü|müş)|tamamen söndü'),
  S('TRANSFER_INTEREST', 'transfer', 1, 'Transfer: ilgi / iddia', 'ilgileniyor|listesine al|gündeminde|takibinde|talip'),
  S('TRANSFER_TALKS', 'transfer', 2, 'Transfer: görüşme', 'görüşme(?:ler)?(?:e|ye|lere|si|leri)?|masaya otur|temas kur|teklif yap'),
  S('TRANSFER_AGREED', 'transfer', 3, 'Transfer: anlaşma', 'anlaşmaya var(?:dı|ıldı|dığı)|anlaşma sağla(?:dı|ndı)|(?:ile|yla|yle) anlaştı|prensipte anlaş'),
  S('TRANSFER_SIGNED', 'transfer', 4, 'Transfer: imza', 'imzala(?:dı|ndı|yan|mış|dığı|nan|yarak)|imza(?:yı|sını)? at(?:tı|an|tığı)|kadrosuna kat(?:tı|tığı)|renklerine bağla(?:dı|dığı)|transfer etti(?:ği)?|renklerine kat(?:tı|tığı)|kadrosuna dahil etti|transferini (?:açıkla|duyur|tamamla)(?:dı|du)'),
  S('JUDICIAL_ALLEGATION', 'adli', 1, 'Adli süreç: iddia / soruşturma', 'iddia|soruşturma|şüphe'),
  S('JUDICIAL_DETAINED', 'adli', 2, 'Adli süreç: gözaltı', 'gözaltı(?:na alın|nda|na al)|yakaland|yakalan(?:an|arak|ması)'),
  S('JUDICIAL_ARRESTED', 'adli', 3, 'Adli süreç: tutuklama', 'tutukland|tutuklanan|tutuklanarak|tutuklanması(?:na|yla) (?:karar|son)|tutuklanmasının|tutuklu(?!luk)|tutukladı|cezaevine (?:gönder|konul)'),
  S('JUDICIAL_CONVICTED', 'adli', 4, 'Adli süreç: mahkûmiyet', 'mahk[uû]m (?:oldu|edildi|olan|edilen)|(?:hapis|para)? ?cezasına çarptır|hapis cezası (?:al|ver)|hüküm giy|suçlu bulun|(?:yıl|ay|gün)(?: \\d+ (?:ay|gün))? hapis cezası'),
  S('LAW_PROPOSAL', 'duzenleme', 1, 'Düzenleme: teklif', 'teklif|taslak|tasarı|öneri'),
  S('LAW_COMMITTEE', 'duzenleme', 2, 'Düzenleme: komisyon', 'komisyon'),
  S('LAW_PASSED', 'duzenleme', 3, 'Düzenleme: kabul', 'kabul edil(?:di|en|erek|mesi(?:yle|nin)|diği)|kabul etti|yasalaştı|meclis\\p{L}*(?:.\\p{L}+)? geçti|onaylandı|onayladı|kanunlaştı|oy çokluğuyla|oy birliğiyle'),
  S('LAW_IN_FORCE', 'duzenleme', 4, 'Düzenleme: yürürlükte', 'yürürlüğe gir(?:di|en|erek|mesiyle|miş|diği)|yürürlükte|resmî? gazete\\p{L}* yayımlan(?:dı|an|arak)'),
]
const LABEL = new Map(STAGES.map((s) => [s.id, s.label]))
export const statusLabel = (id: EventStatus): string => LABEL.get(id)!

/** Aşamanın geçerli sayılması için metnin o konuda olması gerekir («trafikte tutuklu kaldı» gibi mecazlar elenir). */
const TOPIC: Record<StatusGroup, RegExp> = {
  yangin: /(?<!\p{L})(?:yangın|alev|itfaiye)/u,
  transfer: /(?<!\p{L})transfer|bonservis|(?:futbolcu|oyuncu|kulüp|kulüb)\p{L}*[^.!?]*(?:imza|sözleşme|anlaş)/u,
  adli: /(?<!\p{L})(?:polis|jandarma|emniyet|savcı|mahkeme|şüpheli|sanık|gözaltı|tutukla|operasyon|soruşturma|dava|hâkim|hakim|suç)/u,
  duzenleme: /(?<!\p{L})(?:kanun|yasa(?!k)|yönetmelik|düzenleme|tasarı|meclis|tbmm)/u,
}

const fold = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/[’`´]/g, "'").replace(/\s+/g, ' ')
/** Aşama sözcüğünün hemen ardından gelen olumsuzluk ya da beklenti: aşama gerçekleşmemiştir. */
const UNDONE = /^\p{L}*(?: \p{L}+)?\s*(?:değil|yok|olmadı|bekleni|bekliyor|iste|isti|talep|planlan|öngör)/u
const clauses = (t: string) => fold(t).split(/[.!?…;:,]+(?=\s|$)|\s(?:ancak|ama|fakat)\s/u)

const undone = (s: Stage, c: string): boolean => {
  const m = s.re.exec(c)!
  return s.rank >= 2 && UNDONE.test(c.slice(m.index + m[0].length))
}

export type StatusHit = { id: EventStatus; group: StatusGroup; rank: number; label: string }
/** Metnin OLUMLU söylediği aşamalar («henüz söndürülmedi», «tutuklanması istendi» sayılmaz). */
export function statusHits(text: string): StatusHit[] {
  const all = fold(text)
  const groups = (Object.keys(TOPIC) as StatusGroup[]).filter((g) => TOPIC[g].test(all))
  const parts = clauses(text)
  return STAGES.filter((s) => groups.includes(s.group) && parts.some((c) => s.re.test(c) && !undone(s, c))).map(({ id, group, rank, label }) => ({ id, group, rank, label }))
}

/** Haberin en ileri aşaması; öncelik sırası: verilen grup, sonra yangın, adli, transfer, düzenleme. */
export function detectStatus(text: string, prefer?: StatusGroup): StatusHit | null {
  const hits = statusHits(text)
  for (const g of [...(prefer ? [prefer] : []), 'yangin', 'adli', 'transfer', 'duzenleme'] as StatusGroup[]) {
    const own = hits.filter((h) => h.group === g)
    if (own.length) return own.reduce((a, b) => (b.rank > a.rank ? b : a))
  }
  return null
}

/** Seslendirme haberden ileri bir aşama söylüyorsa: söylenen ve haberde yazan aşama. */
export function statusConflict(spoken: string, source: string): { said: StatusHit; known: StatusHit | null } | null {
  const known = statusHits(source)
  for (const said of statusHits(spoken).filter((h) => h.rank >= 2)) {
    const same = known.filter((k) => k.group === said.group)
    if (same.some((k) => k.rank >= said.rank)) continue
    return { said, known: same.length ? same.reduce((a, b) => (b.rank > a.rank ? b : a)) : null }
  }
  return null
}
