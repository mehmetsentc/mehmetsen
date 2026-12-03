/**
 * KAYNAK KAZIMA AYARLARI (3 Ara 2026) — kaynak onaylandıktan sonra seçilir:
 *   images: habere konacak görsel sayısı (1–3; 0 = sayfada ne kadar varsa, en çok 12)
 *   video:  kaynak sayfadaki haber videosunun bağlantısı habere eklensin mi
 * Firestore `crawlerSourceSettings/{sourceId}` (Neon şeması değişmez). Varsayılan: 3 görsel, video kapalı
 * (başka yayıncının videosunu yeniden yayımlamak hak gerektirir; hakkı olan kaynakta açılır).
 */
import { cleanArticleImageUrls } from './extract/imageCleanup'

/** textCards: kaynağın görselleri içinde yazı olan hazır haber kartı — videoda kırpılmaz, başlık üstüne binmez */
export type SourceScrapeSettings = { images: 0 | 1 | 2 | 3; video: boolean; textCards?: boolean }
export const DEFAULT_SCRAPE_SETTINGS: SourceScrapeSettings = { images: 3, video: false }
export const SOURCE_SETTINGS_COLLECTION = 'crawlerSourceSettings'
export const ALL_IMAGES_CAP = 12

export function parseScrapeSettings(raw: unknown): SourceScrapeSettings {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const n = Number(r.images)
  return {
    images: n === 0 || n === 1 || n === 2 || n === 3 ? (n as SourceScrapeSettings['images']) : DEFAULT_SCRAPE_SETTINGS.images,
    video: r.video === true,
    ...(r.textCards === true ? { textCards: true } : {}),
  }
}

/** Ham haberin görsel/video listesinden habere gidecek olanlar (kapak hariç ek görseller). */
export function pickMedia(
  a: { mainImageUrl: string | null; imageUrls: string[]; videoUrls: string[] },
  s: SourceScrapeSettings,
): { cover: string | null; extras: string[]; video: string | null } {
  // eski ham haberler de temiz listeyle kullanılır (simge, tekrar, başka haberin görseli atılır)
  const all = cleanArticleImageUrls(a.mainImageUrl, a.imageUrls)
  const total = s.images === 0 ? ALL_IMAGES_CAP : s.images
  return { cover: all[0] ?? null, extras: all.slice(1, total), video: s.video ? a.videoUrls.find((v) => /^https:\/\//.test(v)) ?? null : null }
}

const cache = new Map<string, { at: number; v: SourceScrapeSettings }>()
export async function getSourceScrapeSettings(sourceId: string): Promise<SourceScrapeSettings> {
  const hit = cache.get(sourceId)
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.v
  try {
    const { getAdminFirestore } = await import('@/lib/firebase/admin')
    const snap = await getAdminFirestore().collection(SOURCE_SETTINGS_COLLECTION).doc(sourceId).get()
    const v = snap.exists ? parseScrapeSettings(snap.data()) : DEFAULT_SCRAPE_SETTINGS
    cache.set(sourceId, { at: Date.now(), v })
    return v
  } catch {
    return DEFAULT_SCRAPE_SETTINGS
  }
}

export async function saveSourceScrapeSettings(sourceId: string, raw: unknown, uid: string): Promise<SourceScrapeSettings> {
  const v = parseScrapeSettings(raw)
  const { getAdminFirestore } = await import('@/lib/firebase/admin')
  await getAdminFirestore().collection(SOURCE_SETTINGS_COLLECTION).doc(sourceId).set({ ...v, updatedAt: Date.now(), updatedBy: uid })
  cache.set(sourceId, { at: Date.now(), v })
  return v
}
