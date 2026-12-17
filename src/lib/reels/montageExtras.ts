/**
 * ŞABLON BİLGİLERİ (17 Ara 2026): yalnız editörün stüdyoda verdiği ek bilgiler (saf modül, istemci + sunucu).
 *
 * - ring: Dikkat Halkası'nın yeri; fotoğrafın oranı (x, y: 0–1; r: fotoğraf genişliğine oranı)
 * - person: Konuşan Kişi'nin adı ve unvanı
 * - post: Gönderi Kartı'ndaki açıklama (yazan, hesap, metin, tarih)
 *
 * Hiçbiri haberden tahmin edilmez. Verilmeyen bilgi videoda çizilmez.
 */
export type Ring = { x: number; y: number; r: number }
export type Person = { name: string; title: string }
export type Post = { author: string; handle: string; text: string; date: string }
export type MontageExtras = { ring?: Ring; person?: Person; post?: Post }

/** Hangi şablon hangi bilgiyi kullanır. */
export const EXTRAS_FOR: Record<string, keyof MontageExtras> = { montaj_halka: 'ring', montaj_konusan: 'person', montaj_gonderi: 'post' }
export const DEFAULT_RING_R = 0.2
const num = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.max(lo, Math.min(hi, v)) * 1000) / 1000 : null)
const txt = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

/** İstekten gelen bilgiyi temizler; yalnız seçili şablonun kullandığı alan kalır. Kullanılabilir bilgi yoksa null. */
export function parseExtras(raw: unknown, template: string | null | undefined): MontageExtras | null {
  const kind = template ? EXTRAS_FOR[template] : undefined
  if (!kind) return null
  const o = obj(obj(raw)[kind])
  if (kind === 'ring') {
    const x = num(o.x, 0, 1), y = num(o.y, 0, 1), r = num(o.r, 0.08, 0.42)
    return x == null || y == null ? null : { ring: { x, y, r: r ?? DEFAULT_RING_R } }
  }
  if (kind === 'person') {
    const name = txt(o.name, 48)
    return name ? { person: { name, title: txt(o.title, 70) } } : null
  }
  const text = txt(o.text, 280)
  return text ? { post: { author: txt(o.author, 48), handle: txt(o.handle, 40), text, date: txt(o.date, 32) } } : null
}

/**
 * Halkalı fotoğrafın kadrajı: ortadan başlar, `k` (0–1) ilerledikçe işaretlenen yere yaklaşır.
 * Halka hedefi (W/2, %40) noktasına çekilir; kadraj fotoğrafın dışına taşmaz. `over`: dikey fotoğrafta alttan
 * bu oran kadar taşabilir (orası manşetin koyu zemini altındadır), böylece alttaki ayrıntı başlıkla çakışmaz.
 */
export function ringView(iw: number, ih: number, ring: Ring, k: number, W: number, H: number, over = 0): { sx: number; sy: number; sw: number; sh: number; x: number; y: number; r: number } {
  const p = Math.max(0, Math.min(1, k))
  const s = Math.max(W / iw, H / ih) * (1.02 + 0.2 * p)
  const sw = W / s, sh = H / s
  const at = (len: number, view: number, want: number, extra = 0) => Math.max(0, Math.min(len - view * (1 - extra), (len - view) / 2 * (1 - p) + want * p))
  const sx = at(iw, sw, ring.x * iw - sw / 2)
  const sy = at(ih, sh, ring.y * ih - sh * 0.4, over * p)
  return { sx, sy, sw, sh, x: (ring.x * iw - sx) * s, y: (ring.y * ih - sy) * s, r: Math.min(W * 0.4, ring.r * iw * s) }
}

/** Önbellek anahtarı: bilgi değişince kayıtlı video yeniden kullanılmaz. */
export function extrasKey(e: MontageExtras | null | undefined): string {
  if (!e) return ''
  let h = 5381
  for (const ch of JSON.stringify(e)) h = ((h * 33) ^ ch.codePointAt(0)!) >>> 0
  return `-x${h.toString(36)}`
}
