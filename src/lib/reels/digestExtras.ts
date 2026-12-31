import 'server-only'

/**
 * Toplu videoların (Günün bülteni ve Skor) müziği ve kapağı.
 * İkisi de Reels'in var olan parçalarını kullanır: Müzik deposu (musicLibrary) ve kapak çizici (reelCover).
 */
import { getAdminStorage } from '@/lib/firebase/admin'
import type { CategoryLookId } from './categoryLook'
import { isTrackId } from './musicModel'
import { isReelCoverVariant, type ReelCoverVariant } from './reelCoverModel'
import type { VideoSignature } from './reelTheme'
import { accountMarkMeta } from '@/lib/social/accountMarkRules'

const BUCKET =
  process.env.FIREBASE_STORAGE_BUCKET ?? `${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.firebasestorage.app`

/** Kapakta seçilen görünüm; bilinmeyen değer «Manşet», «yok» = kapak üretilmez. */
export const digestCoverVariant = (v: unknown): ReelCoverVariant | null => (v === 'yok' ? null : isReelCoverVariant(v) ? v : 'manset')

/** Editörün düzeltebileceği seçim hatası (uçlarda 400 döner, metni aynen gösterilir). */
const choiceError = (text: string) => Object.assign(new Error(text), { name: 'MusicChoiceError' })

/**
 * Editör depodan bir müzik seçtiyse dosyası; hazır müzik seçildiyse null.
 * Seçilen müzik silinmiş, kapatılmış ya da indirilemiyorsa sessizce başka müzik çalınmaz: üretim durur ve nedeni söylenir.
 */
export async function digestLibraryMusic(choice: string | null | undefined, look: CategoryLookId, seed: string): Promise<{ file: string; volume: number } | null> {
  if (!isTrackId(choice)) return null
  const { libraryMusicFor, listTracks } = await import('./musicLibrary')
  const live = (await listTracks()).find((t) => t.id === choice && t.active && t.url)
  if (!live) throw choiceError('Seçtiğiniz müzik depoda yok ya da kapalı; başka bir müzik seçin')
  const m = await libraryMusicFor(look, seed, choice).catch(() => null)
  if (!m) throw choiceError('Seçtiğiniz müzik depodan okunamadı; tekrar deneyin')
  return { file: m.file, volume: m.volume }
}

/** «Foto» kapakta ad logo yerine, diğerlerinde sağ kenara yazılır. */
const coverSpot = (v: ReelCoverVariant) => (v === 'foto' ? ('hikaye' as const) : ('dikey' as const))

/**
 * Kapağı çizer ve videonun yanına yazar. Kapak NaHaber logosu taşır; imzasız ya da özel imzalı videoda üretilmez.
 * Hata videoyu durdurmaz: null döner, paylaşım kapaksız (platformun seçtiği kareyle) sürer.
 */
export async function saveDigestCover(
  id: string,
  o: { headline: string; category: string; place?: string | null; image?: Buffer | null; variant: ReelCoverVariant | null; style?: 'haber' | 'spor'; signature?: VideoSignature | null },
): Promise<string | null> {
  if (!o.variant || (o.signature && o.signature.mode !== 'nahaber')) return null
  try {
    const { renderReelCover } = await import('./reelCover')
    const jpg = await renderReelCover({ headline: o.headline, category: o.category, place: o.place, image: o.image ?? null, variant: o.variant, style: o.style ?? 'haber' })
    const path = `videos/reels/digest_${id}.jpg`
    const file = getAdminStorage().bucket(BUCKET).file(path)
    await file.save(jpg, { resumable: false, metadata: { contentType: 'image/jpeg', cacheControl: 'public, max-age=86400', metadata: accountMarkMeta(coverSpot(o.variant)) } })
    await file.makePublic()
    return `https://storage.googleapis.com/${BUCKET}/${path}`
  } catch (err) {
    console.warn('[reels] toplu video kapağı çizilemedi:', err instanceof Error ? err.message : err)
    return null
  }
}
