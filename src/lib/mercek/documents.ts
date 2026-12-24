/**
 * Belgeler. Tür uzantıya değil dosyanın ilk baytlarına göre belirlenir. Dosya sunucuda açılmaz ya da çalıştırılmaz;
 * özel depoda (Firebase Storage, storage.rules varsayılanı: herkese kapalı) durur ve yalnız yetkili uçtan, ek olarak iner.
 */
import 'server-only'
import type { BetaContentBlockParam } from '@anthropic-ai/sdk/resources/beta/messages/messages'
import { getAdminStorage } from '@/lib/firebase/admin'
import { fail, j, newId, one, rows, sha, sql } from './store'
import { looksInjected } from './text'

export const DOC_MAX_BYTES = 15 * 1024 * 1024
const BUCKET = process.env.FIREBASE_STORAGE_BUCKET ?? `${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.firebasestorage.app`
export const privateFile = (path: string) => getAdminStorage().bucket(BUCKET).file(path)

export type DocRow = { id: string; research_id: string; name: string; mime: string; size: number; storage_path: string; flags: string[]; status: string; text_content: string | null; analysis: Record<string, unknown> | null; created_at: string }

export function sniff(b: Buffer): string | null {
  if (b.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf'
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp'
  if (b.includes(0)) return null
  try {
    const t = new TextDecoder('utf-8', { fatal: true }).decode(b)
    return /^\s*(<!doctype|<html|<svg|<\?xml|<script)/i.test(t) ? null : 'text/plain'
  } catch { return null }
}
/** PDF içinde çalışabilir ya da gömülü içerik izi. */
export const pdfFlags = (b: Buffer) => (/\/(JavaScript|JS|Launch|EmbeddedFile|OpenAction|RichMedia|XFA)\b/.test(b.toString('latin1')) ? ['ACTIVE_CONTENT'] : [])
export const pdfEncrypted = (b: Buffer) => /\/Encrypt\b/.test(b.subarray(-4096).toString('latin1'))

export async function saveDocument(researchId: string, rawName: string, body: Buffer, uid: string): Promise<string> {
  if (!body.length) throw fail('EMPTY_FILE', 400, 'Dosya boş.')
  if (body.length > DOC_MAX_BYTES) throw fail('FILE_TOO_LARGE', 413, 'Belge en çok 15 MB olabilir.')
  const mime = sniff(body)
  if (!mime) throw fail('FILE_TYPE', 415, 'Yalnız PDF, PNG, JPEG, WEBP ve düz metin (UTF-8) yüklenebilir.')
  if (mime === 'application/pdf' && pdfEncrypted(body)) throw fail('PDF_ENCRYPTED', 415, 'PDF şifreli. Şifresini kaldırıp yeniden yükleyin.')
  const text = mime === 'text/plain' ? body.toString('utf8').slice(0, 400_000) : null
  const flags = [...(mime === 'application/pdf' ? pdfFlags(body) : []), ...(text && looksInjected(text) ? ['INJECTION'] : [])]
  const hash = sha(body)
  const have = await one<{ id: string }>(sql`SELECT id FROM mercek_documents WHERE research_id = ${researchId} AND sha256 = ${hash}`)
  if (have) return have.id
  // eslint-disable-next-line no-control-regex
  const name = rawName.replace(/[\u0000-\u001f\\/<>:"|?*]+/g, ' ').trim().slice(0, 180) || 'belge'
  const id = newId('mdoc')
  const path = `mercek/${researchId}/${id}`
  await privateFile(path).save(body, { resumable: false, metadata: { contentType: mime, cacheControl: 'private, no-store' } })
  await rows(sql`INSERT INTO mercek_documents (id, research_id, name, mime, size, sha256, storage_path, flags, text_content, uploaded_by)
    VALUES (${id}, ${researchId}, ${name}, ${mime}, ${body.length}, ${hash}, ${path}, ${j(flags)}, ${text}, ${uid}) ON CONFLICT (research_id, sha256) DO NOTHING`)
  await rows(sql`INSERT INTO mercek_sources (id, research_id, kind, origin, name, dedupe, document_id, accessed_at, excerpt, verification, suspicious, created_by)
    SELECT ${newId('ms')}, ${researchId}, 'DOCUMENT', 'DOCUMENT', ${name}, ${`doc:${hash}`.slice(0, 64)}, ${id}, now(), ${text?.slice(0, 5000) ?? ''}, ${text ? 'READ' : 'UNREAD'}, ${flags.includes('INJECTION')}, ${uid}
    WHERE EXISTS (SELECT 1 FROM mercek_documents WHERE id = ${id}) ON CONFLICT (research_id, dedupe) DO NOTHING`)
  return id
}

export async function getDocument(id: string): Promise<DocRow> {
  const d = await one<DocRow>(sql`SELECT * FROM mercek_documents WHERE id = ${id}`)
  if (!d) throw fail('NOT_FOUND', 404, 'Belge bulunamadı.')
  return d
}
export async function downloadDocument(d: DocRow): Promise<Buffer> {
  return (await privateFile(d.storage_path).download())[0]
}

export async function documentBlocks(d: DocRow): Promise<BetaContentBlockParam[]> {
  if (d.mime === 'text/plain') return []
  const data = (await downloadDocument(d)).toString('base64')
  if (d.mime === 'application/pdf') return [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } }]
  return [{ type: 'image', source: { type: 'base64', media_type: d.mime as 'image/png', data } }]
}
