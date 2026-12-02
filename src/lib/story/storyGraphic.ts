/**
 * BİLGİ GRAFİĞİ SAHNELERİ (pure, browser-safe) — haber anlatımında sayı, belge ve süreçleri
 * hareketli grafikle göstermek için: sütun karşılaştırma, büyük sayı, akış (A → B → C),
 * belge / döküm listesi ve «soru işareti» ara sahnesi.
 *
 * Sahnede `graphic` doluysa görüntü yerine bu grafik çizilir (canvas, ücretsiz). AI planlayıcı
 * önerir; sayılar yalnız sahnenin kendi cümlesinde geçiyorsa kabul edilir (uydurma rakam yok).
 */
export const GRAPHIC_TYPES = ['sutun', 'sayi', 'akis', 'liste', 'soru'] as const
export type GraphicType = (typeof GRAPHIC_TYPES)[number]
export const GRAPHIC_LABEL: Record<GraphicType, string> = {
  sutun: 'Sütun karşılaştırma',
  sayi: 'Büyük sayı',
  akis: 'Akış (A → B)',
  liste: 'Belge / döküm',
  soru: 'Soru işareti ara sahnesi',
}
export const GRAPHIC_HINT: Record<GraphicType, string> = {
  sutun: '2–5 değer; en büyüğü kırmızı sütun ve yukarı ok ile çıkar (ör. gerçek maliyet / ihale bedeli)',
  sayi: 'Tek çarpıcı sayı sayarak büyür (ör. 5 milyar ₺, %42, 1.209 kişi)',
  akis: '2–4 adım simgeyle soldan sağa belirir (ör. çalışan → kart → hesap)',
  liste: 'Satırlar tek tek gelir, büyüteç gezer, işaretli satırlar kırmızı olur, sonda damga basılır',
  soru: 'Karanlık zeminde uçuşan soru işaretleri (ör. «Peki nasıl?»)',
}

export const GRAPHIC_ICONS = ['kisi', 'kadin', 'grup', 'kart', 'para', 'araba', 'ev', 'bina', 'belge', 'terazi', 'telefon', 'polis', 'hastane', 'okul', 'ucak', 'saat', 'konum', 'uyari', 'soru', 'grafik', 'top', 'nota', 'palet', 'kitap', 'yemek', 'agac', 'kalp'] as const
export type GraphicIcon = (typeof GRAPHIC_ICONS)[number]
export const ICON_LABEL: Record<GraphicIcon, string> = {
  kisi: 'Kişi', kadin: 'Kadın', grup: 'Grup', kart: 'Banka kartı', para: 'Para', araba: 'Araba', ev: 'Ev', bina: 'Bina / kurum',
  belge: 'Belge', terazi: 'Adalet / mahkeme', telefon: 'Telefon / mesaj', polis: 'Polis', hastane: 'Hastane', okul: 'Okul',
  ucak: 'Uçak', saat: 'Saat / süre', konum: 'Konum', uyari: 'Uyarı', soru: 'Soru', grafik: 'Grafik / artış',
  top: 'Spor (top)', nota: 'Müzik', palet: 'Sanat / atölye', kitap: 'Kitap / eğitim', yemek: 'Yemek', agac: 'Doğa / çevre', kalp: 'Sağlık / sevgi',
}

export type GraphicBar = { label: string; value: number; text: string | null }
export type GraphicStep = { icon: GraphicIcon; label: string }
export type GraphicRow = { left: string; right: string | null; mark: boolean }

export type StoryGraphic =
  | { type: 'sutun'; title: string | null; items: GraphicBar[] }
  | { type: 'sayi'; title: string | null; value: string; caption: string | null }
  | { type: 'akis'; title: string | null; steps: GraphicStep[] }
  | { type: 'liste'; title: string | null; rows: GraphicRow[]; stamp: string | null }
  | { type: 'soru'; title: string | null }

export const GRAPHIC_LIMITS = { title: 30, label: 22, value: 18, caption: 40, rowLeft: 26, rowRight: 16, stamp: 22, bars: 5, steps: 4, rows: 7 }

const clean = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim().slice(0, max) : '')
const opt = (v: unknown, max: number): string | null => clean(v, max) || null
const isIcon = (v: unknown): v is GraphicIcon => typeof v === 'string' && (GRAPHIC_ICONS as readonly string[]).includes(v)

/** «3,8 milyon», «1.209», «%42» → sayı (Türkçe: nokta binlik, virgül ondalık). */
export function numberOf(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v !== 'string') return null
  const m = v.match(/-?\d[\d.,]*/)
  if (!m) return null
  let t = m[0]
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.')
  else t = t.replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.')
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

export function parseGraphic(raw: unknown): StoryGraphic | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const title = opt(r.title, GRAPHIC_LIMITS.title)
  switch (r.type) {
    case 'sutun': {
      const items = (Array.isArray(r.items) ? r.items : [])
        .map((x): GraphicBar | null => {
          const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
          const label = clean(o.label, GRAPHIC_LIMITS.label)
          const value = numberOf(o.value ?? o.text)
          if (!label || value === null || value < 0) return null
          return { label, value, text: opt(o.text, GRAPHIC_LIMITS.value) }
        })
        .filter((x): x is GraphicBar => !!x)
        .slice(0, GRAPHIC_LIMITS.bars)
      return items.length >= 2 ? { type: 'sutun', title, items } : null
    }
    case 'sayi': {
      const value = clean(r.value, GRAPHIC_LIMITS.value)
      return value ? { type: 'sayi', title, value, caption: opt(r.caption, GRAPHIC_LIMITS.caption) } : null
    }
    case 'akis': {
      const steps = (Array.isArray(r.steps) ? r.steps : [])
        .map((x): GraphicStep | null => {
          const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
          const label = clean(o.label, GRAPHIC_LIMITS.label)
          return label ? { icon: isIcon(o.icon) ? o.icon : 'kisi', label } : null
        })
        .filter((x): x is GraphicStep => !!x)
        .slice(0, GRAPHIC_LIMITS.steps)
      return steps.length >= 2 ? { type: 'akis', title, steps } : null
    }
    case 'liste': {
      const rows = (Array.isArray(r.rows) ? r.rows : [])
        .map((x): GraphicRow | null => {
          const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
          const left = clean(o.left, GRAPHIC_LIMITS.rowLeft)
          return left ? { left, right: opt(o.right, GRAPHIC_LIMITS.rowRight), mark: o.mark === true } : null
        })
        .filter((x): x is GraphicRow => !!x)
        .slice(0, GRAPHIC_LIMITS.rows)
      return rows.length >= 2 ? { type: 'liste', title, rows, stamp: opt(r.stamp, GRAPHIC_LIMITS.stamp) } : null
    }
    case 'soru':
      return { type: 'soru', title }
    default:
      return null
  }
}

const digits = (s: string) => s.replace(/\D/g, '')

/**
 * AI önerisi güvenlik süzgeci: grafikteki her sayı sahnenin cümlesinde (rakamla) geçmeli —
 * geçmiyorsa grafik atılır, sahne kendi görüntüsüyle kalır.
 */
export function graphicFitsText(g: StoryGraphic, text: string): boolean {
  const have = (text.match(/\d[\d.,]*/g) ?? []).map(digits).filter(Boolean)
  const inText = (v: string | number | null) => {
    if (v === null) return true
    const d = digits(String(typeof v === 'number' ? String(v).replace('.', ',') : v))
    if (!d) return true
    return have.some((h) => h === d || h.startsWith(d) || d.startsWith(h))
  }
  switch (g.type) {
    case 'sutun':
      return g.items.every((b) => inText(b.text ?? b.value))
    case 'sayi':
      return inText(g.value)
    default:
      return true
  }
}

/** Bir sahne yerine yeni grafik iskeleti (editörde «Grafik» seçilince). */
export function emptyGraphic(type: GraphicType): StoryGraphic {
  switch (type) {
    case 'sutun':
      return { type, title: null, items: [{ label: 'Önce', value: 1, text: null }, { label: 'Sonra', value: 3, text: null }] }
    case 'sayi':
      return { type, title: null, value: '100', caption: null }
    case 'akis':
      return { type, title: null, steps: [{ icon: 'kisi', label: 'Kişi' }, { icon: 'kart', label: 'Kart' }] }
    case 'liste':
      return { type, title: 'Hesap dökümü', rows: [{ left: 'Satır 1', right: null, mark: false }, { left: 'Satır 2', right: null, mark: true }], stamp: null }
    case 'soru':
      return { type, title: null }
  }
}
