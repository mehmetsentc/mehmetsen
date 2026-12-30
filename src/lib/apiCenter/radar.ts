/**
 * AI KAMPANYA RADARI: ücretsiz hak duyurularının durduğu resmî sayfalara günde bir bakar.
 * Söz sayfadan kalkarsa uyarı, geri gelirse bilgi çıkar (mevcut `api_alerts`). Son sonuç denetim kaydında tutulur.
 * Kayıt olmaz, başvurmaz, sözleşme kabul etmez; bunlar kullanıcınındır.
 */
import 'server-only'
import { desc, eq } from 'drizzle-orm'
import { getDb } from '@/db'
import { apiAuditEvents } from '@/db/schema/apiCenter'
import { mediaEngineOn } from './media'
import { RADAR_WATCHES, type RadarWatch } from './mediaCatalog'
import * as store from './store'
import { downloadPublic } from './upstream'

const ACTION = 'radar.check'
const DAY = 86_400_000
/** ok: söz sayfada · gone: sayfa açıldı, söz yok · unread: sayfa okunamadı (karar verilmez) */
export type RadarState = 'ok' | 'gone' | 'unread'
export type RadarReport = { at: string | null; items: Array<RadarWatch & { state: RadarState | null }> }

export const pageText = (html: string) =>
  html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&#36;|&dollar;/g, '$').replace(/&amp;/g, '&').replace(/\s+/g, ' ').toLowerCase()
export const readState = (status: number, body: string, phrase: string): RadarState => {
  if (status !== 200) return 'unread'
  const text = pageText(body)
  if (text.includes(phrase.toLowerCase())) return 'ok'
  // Yalnız betikle dolan ya da engel sayfası gösteren adres «söz kalktı» sayılmaz.
  return text.length < 1500 ? 'unread' : 'gone'
}

async function last(): Promise<{ at: Date; states: Record<string, RadarState> } | null> {
  const [r] = await getDb().select({ at: apiAuditEvents.createdAt, after: apiAuditEvents.after }).from(apiAuditEvents).where(eq(apiAuditEvents.action, ACTION)).orderBy(desc(apiAuditEvents.createdAt)).limit(1)
  return r ? { at: r.at, states: (r.after ?? {}) as Record<string, RadarState> } : null
}

export async function radarReport(): Promise<RadarReport> {
  const l = await last()
  return { at: l?.at.toISOString() ?? null, items: RADAR_WATCHES.map((w) => ({ ...w, state: l?.states[w.id] ?? null })) }
}

export async function runRadar(actor = 'system'): Promise<RadarReport> {
  const before = (await last())?.states ?? {}
  const states: Record<string, RadarState> = {}
  await Promise.all(RADAR_WATCHES.map(async (w) => {
    const r = await downloadPublic(w.url, { timeoutMs: 20_000, maxBytes: 6 * 1024 * 1024 }).catch(() => null)
    const now = r ? readState(r.status, r.body.toString('utf8'), w.phrase) : 'unread'
    // Okunamayan sayfa önceki kesin sonucu silmez; yoksa kalkan söz iki kez haber verilirdi.
    states[w.id] = now === 'unread' && before[w.id] ? before[w.id]! : now
    if (now === 'gone' && before[w.id] !== 'gone') await store.raiseAlert({ dedupeKey: `radar:${w.id}`, type: 'FREE_OFFER_CHANGED', severity: 'WARNING', message: `${w.name}: «${w.offer}» sözü resmî sayfada artık görünmüyor. Kullanmadan önce sayfayı kontrol edin.`, providerId: w.providerId ?? null })
    if (now === 'ok' && before[w.id] === 'gone') await store.raiseAlert({ dedupeKey: `radar:${w.id}`, type: 'FREE_OFFER_CHANGED', severity: 'INFO', message: `${w.name}: «${w.offer}» yeniden yayında.`, providerId: w.providerId ?? null })
  }))
  await store.audit({ actor, actorType: actor === 'system' ? 'SYSTEM' : 'USER', action: ACTION, resourceType: 'radar', resourceId: 'daily', after: states, outcome: 'SUCCESS' })
  return radarReport()
}

let nextLook = 0
/** Zamanlayıcı 5 dakikada bir çağırır; veritabanına saatte en çok bir kez, sayfalara günde bir kez bakılır. */
export async function runRadarIfDue(): Promise<void> {
  if (!mediaEngineOn() || Date.now() < nextLook) return
  nextLook = Date.now() + DAY / 24
  const l = await last()
  if (!l || Date.now() - l.at.getTime() >= DAY) await runRadar()
}
