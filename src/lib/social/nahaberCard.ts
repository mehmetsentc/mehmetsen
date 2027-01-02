import 'server-only'

/**
 * REELS-8 — Post / image-story card in the NaHaber «Foto» theme (same look as the reel
 * cover): photo full-bleed, logo top-left, category row, upper-case headline + summary.
 * Used by materializeBrandedOgForPublish before the legacy OG compositor; any failure
 * (assets not traced, render error, upload error) returns null and the legacy path runs.
 * Switch: studio setting postTheme ('nahaber' default | 'onyeditivi'), env SOCIAL_POST_THEME.
 */
import { existsSync } from 'node:fs'
import path from 'node:path'
import { safeErrorText } from './safeLog'
import { uploadSocialImage } from './storageUploader'
import { accountMarkMeta } from '@/lib/social/accountMarkRules'
import { isPublicSiteClosed } from '@/lib/siteMode'

const MAX_IMG = 25 * 1024 * 1024

function assetsReady(root: string): boolean {
  const a = path.join(root, 'src/lib/reels/assets')
  return ['fonts/Inter-ExtraBold.ttf', 'fonts/Inter-Medium.ttf', 'brand/logo-tile.png', 'brand/logo-mark.png'].every((f) => existsSync(path.join(a, f)))
}

export async function postThemeIsNahaber(): Promise<boolean> {
  // gazete kapalıyken tek tema: markasız kart
  if (isPublicSiteClosed()) return true
  const env = (process.env.SOCIAL_POST_THEME ?? '').trim().toLowerCase()
  if (env === 'onyeditivi' || env === 'legacy') return false
  if (env === 'nahaber') return true
  try {
    const { getReelVoiceSettings } = await import('@/lib/reels/voiceSettings')
    return (await getReelVoiceSettings()).postTheme !== 'onyeditivi'
  } catch {
    return true
  }
}

async function fetchImage(url: string): Promise<Buffer | null> {
  if (!/^https:\/\//.test(url) || /\/api\/og\//.test(url)) return null
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) })
    if (!res.ok) return null
    const b = Buffer.from(await res.arrayBuffer())
    return b.length > 1024 && b.length < MAX_IMG ? b : null
  } catch {
    return null
  }
}

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

async function cardAccent(d: Record<string, unknown>, breaking: boolean): Promise<string | null> {
  try {
    const { getReelVoiceSettings } = await import('@/lib/reels/voiceSettings')
    const { cityAccentFor, citySlugOf } = await import('@/lib/reels/cityBranding')
    const { TURKISH_PROVINCES } = await import('@/constants/cities')
    const s = await getReelVoiceSettings()
    return cityAccentFor(s.cityBranding, citySlugOf(d, TURKISH_PROVINCES), breaking)
  } catch {
    return null
  }
}

/** Kartın kendisi (JPEG). Yayın bunu yükler; önizleme aynı çizimi yüklemeden gösterir. Çizilemezse null. */
export async function renderNahaberThemeCard(
  newsId: string,
  imageUrl: string,
  kind: 'post' | 'story',
  context?: { title?: string; summary?: string; categoryId?: string; isBreaking?: boolean },
): Promise<Buffer | null> {
  const root = process.cwd()
  if (!assetsReady(root)) return null
  if (!(await postThemeIsNahaber())) return null
  try {
    let d: Record<string, unknown> = {}
    try {
      const { getAdminFirestore } = await import('@/lib/firebase/admin')
      const { Collections } = await import('@/lib/firebase/collections')
      const snap = await getAdminFirestore().collection(Collections.NEWS).doc(newsId).get()
      if (snap.exists) d = snap.data() as Record<string, unknown>
    } catch {
      // context only
    }
    const headline = str(context?.title) || str(d.socialHeadline) || str(d.title)
    if (!headline) return null
    const categoryId = str(context?.categoryId) || str(d.categoryId) || 'gundem'
    const { getCategoryLabel } = await import('@/lib/newsMapper')
    const { renderHeadlineCard } = await import('@/lib/reels/headlineCard')
    const breaking = context?.isBreaking ?? (d.isBreaking === true || categoryId === 'son-dakika')
    return await renderHeadlineCard(
      {
        headline,
        summary: str(context?.summary) || str(d.socialStorySummary) || str(d.summary) || str(d.spot) || null,
        category: getCategoryLabel(categoryId),
        place: str(d.city) || null,
        breaking,
        image: await fetchImage(imageUrl),
        // BRAND-CITY-1: il vurgu rengi (stüdyo ayar belgesi; 60 sn önbellekli)
        accent: await cardAccent(d, breaking),
      },
      kind,
      { root },
    )
  } catch (err) {
    console.warn(`[nahaberCard] ${kind} card failed — ${newsId}:`, safeErrorText(err))
    return null
  }
}

export async function nahaberThemeCard(
  newsId: string,
  imageUrl: string,
  kind: 'post' | 'story',
  context?: { title?: string; summary?: string; categoryId?: string; isBreaking?: boolean },
): Promise<string | null> {
  const jpg = await renderNahaberThemeCard(newsId, imageUrl, kind, context)
  if (!jpg) return null
  try {
    const url = await uploadSocialImage(jpg, newsId, `${newsId}-nh-${kind}.jpg`, accountMarkMeta(kind === 'post' ? 'gonderi' : 'hikaye'))
    if (url) console.log(`[nahaberCard] ${kind} card uploaded — ${newsId}`)
    return url
  } catch (err) {
    console.warn(`[nahaberCard] ${kind} card upload failed — ${newsId}:`, safeErrorText(err))
    return null
  }
}
