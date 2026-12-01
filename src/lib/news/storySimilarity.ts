/**
 * Aynı olay mı? — başlık benzerliği (saf, maliyetsiz).
 *
 * Kelimeler nadirliklerine göre ağırlıklandırılır (aynı pencerede ne kadar az geçiyorsa o kadar
 * ayırt edici: yer / kişi / kurum adları, sayılar). «şüpheli tutuklandı», «otomobil çarpıştı» gibi
 * kalıp sözler tek başına eşleşme yapmaz. Ölçüm (Aralık 2026, 8 gün / 2956 yayın): bu kuralla
 * 190 haberin 48 saat içinde bir kopyası yayımlanmış (günde ~23).
 */
const STOP = new Set(
  've ile bir bu da de ki mi icin gibi olan oldu son dakika haber haberi yeni en cok daha sonra once kadar uzere tarafindan nedeniyle hakkinda yapti etti dedi aciklama acikladi'.split(' ')
)

export function foldTr(s: string): string {
  return (s || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
}

/** Başlık kökleri: 5 harfe kısaltılmış kelimeler (Türkçe ekleri atar) + sayılar. */
export function titleStems(title: string): string[] {
  const out = new Set<string>()
  for (const w of foldTr(title).split(/\s+/)) {
    if (!w) continue
    if (/^\d+$/.test(w)) {
      out.add(w)
      continue
    }
    if (w.length < 3 || STOP.has(w)) continue
    out.add(w.length > 5 ? w.slice(0, 5) : w)
  }
  return [...out]
}

export interface StoryDoc {
  stems: string[]
}

export class StoryIndex {
  private df = new Map<string, number>()
  private n = 0
  constructor(docs: StoryDoc[]) {
    for (const d of docs) this.add(d)
  }
  add(d: StoryDoc): void {
    this.n++
    for (const w of d.stems) this.df.set(w, (this.df.get(w) ?? 0) + 1)
  }
  /** «Nadir» kelime: pencerenin en çok %0,6'sında (küçük pencerede en az 3 belge) geçen. */
  rareDf(): number {
    return Math.max(3, Math.ceil(this.n * RARE_FRACTION))
  }
  idf(w: string): number {
    return Math.log(Math.max(this.n, 2) / (this.df.get(w) ?? 1))
  }
  /** 0–1 benzerlik ve ortak «nadir» kelime sayısı. */
  score(a: string[], b: string[]): { sim: number; rare: number } {
    const B = new Set(b)
    let shared = 0
    let rare = 0
    let wa = 0
    let wb = 0
    for (const w of a) wa += this.idf(w)
    for (const w of b) wb += this.idf(w)
    for (const w of a) {
      if (!B.has(w)) continue
      const v = this.idf(w)
      shared += v
      if ((this.df.get(w) ?? 1) <= this.rareDf()) rare++
    }
    const den = Math.min(wa, wb)
    return { sim: den > 0 ? shared / den : 0, rare }
  }
  same(a: string[], b: string[]): boolean {
    const s = this.score(a, b)
    return s.sim >= SAME_SIM && s.rare >= 2
  }
}

/** Eşikler — 2956 yayınlık örnekte elle kontrol edildi. */
export const SAME_SIM = 0.6
/** 2956 yayında %0,6 ve 0,6 ile günde ~23 tekrar; elle bakılan örneklerin ~%90'ı gerçek aynı olay. */
export const RARE_FRACTION = 0.006
