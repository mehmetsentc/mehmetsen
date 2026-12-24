/**
 * DÜZENLE'DE KAYNAĞIN ÖZGÜN METNİ (24 Ara 2026). Formdaki metin çoğu kez bizim önceki haberimizdir: kaynağın asıl
 * sözü («günün en büyük kaybedeni bence Deniz Gül'dü») onda kalmamış olabilir ve yapay zekâ haberi ondan yazınca
 * konu kayboluyordu. Kaynak metni varsa haber ondan yazılır; formdaki metin yalnız ek bilgi olarak gider. Saf modül.
 */
import { sourceTitleFits } from './headlineFocus'

const flat = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const MIN_CHARS = 400

export interface SourceTextChoice {
  /** Haberin yazılacağı metin: ilk satır kaynağın manşeti */
  text: string
  /** Formdaki metin kaynaktan farklıysa (önceki sürümümüz ya da editörün eki) */
  previous: string
}

/** Kaynak metni kullanılamıyorsa (yok, kırpık, editör haberi baştan değiştirmiş) null. */
export function chooseSourceText(i: { rawTitle?: string | null; rawBody?: string | null; formText: string }): SourceTextChoice | null {
  const title = (i.rawTitle ?? '').replace(/\s+/g, ' ').trim()
  const body = (i.rawBody ?? '').trim()
  const form = i.formText.trim()
  if (!title || !body || !sourceTitleFits(title, form)) return null
  // Kırpık RSS özeti, formdaki dolu metnin yerine geçmez
  if (body.length < MIN_CHARS && body.length < form.length * 0.8) return null
  const text = flat(body).startsWith(flat(title)) ? body : `${title}\n\n${body}`
  return { text, previous: flat(text).includes(flat(form)) ? '' : form }
}

/** Kaynak metninden sonra yapay zekâya verilen ek. */
export function previousTextBlock(previous: string): string {
  if (!previous) return ''
  return [
    'FORMDAKİ MEVCUT METİN (önceki sürümümüz ya da editörün düzenlemesi; haberin konusunu ve sırasını BELİRLEMEZ):',
    '- Haberi yukarıdaki kaynak metninden yaz. Buradan yalnız kaynakta bulunmayan somut bir ek bilgi varsa al; kaynakla çelişen bilgide kaynak geçerlidir.',
    previous.slice(0, 4000),
  ].join('\n')
}
