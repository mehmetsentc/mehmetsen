/** Telefondaki gönderilmemiş haber taslağı (yalnız bu cihazda). Editör, medya ve AI ekranları aynı kaydı kullanır. */
export const DRAFT_KEY = 'nh:mobile-editor-draft:v1'

export type Draft = {
  title: string
  spot: string
  body: string
  imageUrl: string
  categoryId: string
  isBreaking: boolean
  citySlug: string
  districtSlug: string
  sourceUrl?: string
  sourceLabel?: string
  /** AI'nın hazırladığı, editörün düzeltebildiği sosyal metinler; haberle birlikte kaydedilir */
  socialCaption?: string
  socialStorySummary?: string
}

export function emptyDraft(breaking = false): Draft {
  return { title: '', spot: '', body: '', imageUrl: '', categoryId: 'gundem', isBreaking: breaking, citySlug: '', districtSlug: '', sourceUrl: '', sourceLabel: '' }
}

export function readDraft(): Draft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY)
    return raw ? { ...emptyDraft(), ...(JSON.parse(raw) as Partial<Draft>) } : null
  } catch {
    return null
  }
}

export function writeDraft(d: Draft | null): boolean {
  try {
    if (d) window.localStorage.setItem(DRAFT_KEY, JSON.stringify(d))
    else window.localStorage.removeItem(DRAFT_KEY)
    return true
  } catch {
    return false // gizli sekme: otomatik kayıt yok
  }
}

export const hasContent = (d: Draft | null): boolean => Boolean(d && (d.title || d.body || d.spot || d.imageUrl || d.sourceUrl || d.sourceLabel))

/** Yalnız http(s) adresi haber kaynağı olarak kaydedilir. */
export function sourceUrlProblem(url: string | undefined): string | null {
  const v = (url ?? '').trim()
  if (!v) return null
  try {
    return /^https?:$/.test(new URL(v).protocol) ? null : 'Kaynak bağlantısı http veya https ile başlamalı'
  } catch {
    return 'Kaynak bağlantısı geçerli değil'
  }
}
