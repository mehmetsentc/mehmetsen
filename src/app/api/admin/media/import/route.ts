import { NextResponse } from 'next/server'
import { verifyCmsToken } from '@/lib/cmsAuthServer'
import { allStaffRights } from '@/lib/cms/rbacScope'
import { getAdminStorage } from '@/lib/firebase/admin'
import {
  fetchPublicFollow,
  PublicFetchError,
  publicFetchMessage,
  readBodyLimited,
  supportedMedia,
} from '@/video/security/publicFetch'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * POST /api/admin/media/import
 * Body: { url: string }
 *
 * Dış URL'den medya (görsel veya video) indirir, Firebase Storage'a yükler
 * ve public download URL döndürür.
 *
 * YouTube / HTML sayfa URL'leri → video scrap fallback.
 * Doğrudan görsel/video dosyaları Storage'a yüklenir.
 */
export async function POST(request: Request) {
  // Phase 2: il/ilçe/kategori editors may import images for their own stories too
  // (the file is not tied to a story; the story save itself is scope-checked).
  const auth = await verifyCmsToken(request, 'news:edit', { scopeAware: true })
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!allStaffRights(auth.scope).includes('media')) {
    return NextResponse.json({ error: 'Resim/video ekleme yetkiniz yok', code: 'STAFF_RIGHT_MISSING' }, { status: 403 })
  }

  let url: string
  try {
    const body = await request.json() as { url?: string }
    url = (body.url ?? '').trim()
    if (!url) throw new Error('empty')
    new URL(url) // validate
  } catch {
    return NextResponse.json({ error: 'Geçersiz URL' }, { status: 400 })
  }

  // Dosyayı indir: hedef, ortak politikayla her adımda ve bağlantı anında denetlenir.
  let response: Response
  let finalUrl: string
  try {
    ;({ response, finalUrl } = await fetchPublicFollow(url, {
      headers: { 'User-Agent': 'NaHaber-Bot/1.0' },
      timeoutMs: 20_000,
    }))
    if (!response.ok) throw new PublicFetchError('HTTP_ERROR', response.status)
  } catch (err) {
    return NextResponse.json({ error: `URL indirilemedi: ${publicFetchMessage(err)}` }, { status: 422 })
  }

  const contentType = (response.headers.get('content-type') ?? '').toLowerCase()
  const media = supportedMedia(contentType, finalUrl) ?? supportedMedia(contentType, url)
  const isHtml = contentType.includes('text/html') || contentType.includes('application/xhtml')

  // HTML sayfa → video scrap'e yönlendir (haber siteleri vb.)
  if (!media) {
    await response.body?.cancel().catch(() => undefined)
    const { scrapeVideoFromUrl } = await import('@/lib/videoScrape')
    const scraped = await scrapeVideoFromUrl(url)
    if (scraped.ok) {
      return NextResponse.json({
        url: scraped.video.playUrl,
        type: 'video',
        provider: scraped.video.provider,
        thumbnailUrl: scraped.video.thumbnailUrl,
        title: scraped.video.title,
        scraped: true,
      })
    }
    if (isHtml) {
      return NextResponse.json({ error: scraped.error }, { status: 422 })
    }
  }

  if (!media) {
    return NextResponse.json(
      { error: 'Desteklenmeyen medya türü. Yalnızca görsel veya video URL kabul edilir.' },
      { status: 415 }
    )
  }

  // 50 MB limit (akış sırasında uygulanır)
  let buffer: Buffer
  try {
    buffer = await readBodyLimited(response, 50 * 1024 * 1024)
  } catch (err) {
    if (err instanceof PublicFetchError && err.code === 'FILE_TOO_LARGE') {
      return NextResponse.json({ error: 'Dosya boyutu 50 MB sınırını aşıyor' }, { status: 413 })
    }
    return NextResponse.json({ error: `URL indirilemedi: ${publicFetchMessage(err)}` }, { status: 422 })
  }

  const mediaType = media.type
  const folder = mediaType === 'video' ? 'news-videos' : 'news-images'
  const fileName = `${Date.now()}_imported.${media.ext}`
  const storagePath = `${folder}/admin/${fileName}`

  // Firebase Admin Storage'a yükle
  try {
    const adminStorage = getAdminStorage()
    const bucketName =
      process.env.FIREBASE_STORAGE_BUCKET?.trim() ||
      process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim()
    const bucket = adminStorage.bucket(bucketName)
    const file = bucket.file(storagePath)

    await file.save(buffer, {
      contentType: media.mime,
      metadata: { cacheControl: 'public, max-age=31536000' },
      public: true,
    })

    // Public URL
    const publicUrl = `https://storage.googleapis.com/${bucket.name}/${storagePath}`

    return NextResponse.json({ url: publicUrl, type: mediaType })
  } catch (err) {
    console.error('[media/import] Storage upload failed:', err)
    return NextResponse.json({ error: 'Storage yükleme başarısız' }, { status: 500 })
  }
}
