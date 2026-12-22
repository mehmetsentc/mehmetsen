/**
 * MANŞET ODAĞI (22 Ara 2026, kullanıcı incelemesi: Konya'da çöken bina).
 * Kaynağın manşeti yeni ortaya çıkan ayrıntıydı (dairenin 4 milyon 150 bin liraya satışa çıkarılması);
 * bizimki saatler önce verdiğimiz can kaybı bilançosunu yeniden manşet yaptı. Saf modül; I/O yok.
 */
import { headlineRepeatsPrevious, HEADLINE_REPEAT_REASON, topicTokens } from './followUp'

/** Bilanço: hayatını kaybeden, yaralanan, kurtarılan. */
const TOLL = /hayatını\s+kaybe|yaşamını\s+yitir|can\s+(?:kaybı|verdi|aldı)|(?<!\p{L})öl(?:ü|dü|en|enler|üm|ümü|üye|üsü)(?!\p{L})|cansız|yaralan|yaralı|kurtarıl/u
const lower = (s: string) => s.toLocaleLowerCase('tr-TR')

export const HEADLINE_TOLL_REASON =
  'gelişme haberi: manşet bilinen can kaybı / yaralı sayısını tekrarlıyor, kaynağın manşetindeki yeni bilgi manşette yok — manşete ve spotun ilk cümlesine o yeni bilgiyi yaz, sayıyı spotta ver'

export interface HeadlineFocusInput {
  title: string
  sourceTitle?: string | null
  /** Aynı olayın daha önce yayımlanan manşetleri */
  previousTitles?: string[]
  /** Kaynakta gelişme işareti var (followUpMarkers) ya da önceki haberimiz var */
  developing: boolean
}

/** Manşet kaynağın yeni bilgisinden uzaklaştıysa nedeni; sorun yoksa null. */
export function headlineFocusProblem(i: HeadlineFocusInput): string | null {
  const src = (i.sourceTitle ?? '').trim()
  if (!i.title || !src || !i.developing) return null
  if (TOLL.test(lower(i.title)) && !TOLL.test(lower(src))) return HEADLINE_TOLL_REASON
  const prev = i.previousTitles ?? []
  // Kaynağın manşeti de öncekine benziyorsa («can kaybı 2'ye yükseldi») benzerlik kusur değildir
  if (prev.length && headlineRepeatsPrevious(i.title, prev) && !headlineRepeatsPrevious(src, prev)) return HEADLINE_REPEAT_REASON
  return null
}

/** CMS'teki özgün manşet hâlâ bu metne mi ait? (editör haberi baştan değiştirmiş olabilir) */
export function sourceTitleFits(sourceTitle: string | null | undefined, body: string): boolean {
  if (!sourceTitle?.trim()) return false
  const b = topicTokens(body)
  let n = 0
  for (const t of topicTokens(sourceTitle)) if (b.has(t)) n++
  return n >= 2
}

const digits = (s: string) => new Set(s.match(/\d+(?:[.,]\d+)*/g) ?? [])

/** Yeniden yazılan satırdaki her sayı kaynakta geçmeli. */
export function numbersInSource(line: string, source: string): boolean {
  const src = digits(source)
  return [...digits(line)].every((d) => src.has(d))
}

export const HEADLINE_FIX_SYSTEM = `Sen NaHaber'in manşet editörüsün. Verilen haberin manşeti kaynağın asıl haberinden uzaklaşmış. Yalnız başlık alanlarını yeniden yaz.
- Kaynağın manşetindeki YENİ BİLGİYİ bul, somut karşılığını haber metninden al (ne, kim, kaç lira, hangi karar) ve title'ın yüklemi yap.
- Bilinen can kaybı, yaralı ve kurtarılan sayısını title, seoTitle, socialHeadline ve pushTitle'a koyma; spotun ikinci cümlesinde ver.
- "Skandal, şok, facia, göz göre göre, çarpıcı" gibi nitelemeleri alma; olguyu al. İddiayı iddia olarak yaz.
- Metinde olmayan sayı, isim, sıfat ekleme. title 6-12 kelime, en çok 85 karakter, çekimli yüklemle biten tam cümle, sonunda nokta yok.
- spot: 2-3 tam cümle; ilk cümle yeni bilgi, ikinci cümle olay (yer, sonuç). summary: en çok 120 karakter, tek cümle. seoTitle 50-60 karakter. pushTitle en çok 60 karakter.
Örnek: kaynak "Skandal detay ortaya çıktı: Bu ilanla satmaya çalışmışlar" → title "Çöken binadaki daire 4 milyon liraya satışa çıkarılmış".
JSON: {"title":"","spot":"","summary":"","seoTitle":"","socialHeadline":"","pushTitle":""}`

export function headlineFixMessage(i: { sourceTitle: string; title: string; reason: string; spot: string; content: string; previousTitles?: string[] }): string {
  return [
    `KAYNAĞIN MANŞETİ: ${i.sourceTitle}`,
    `BİZİM MANŞET (hatalı): ${i.title}`,
    `NEDEN: ${i.reason}`,
    i.previousTitles?.length ? `DAHA ÖNCE YAYIMLADIĞIMIZ MANŞETLER (tekrarlama):\n${i.previousTitles.map((t) => `- ${t}`).join('\n')}` : '',
    `SPOT: ${i.spot}`,
    `HABER METNİ:\n${i.content.slice(0, 6000)}`,
  ].filter(Boolean).join('\n\n')
}
