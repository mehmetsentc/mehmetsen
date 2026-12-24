/**
 * Sosyal Medya (yönetim paneli) için yetenek satırları — TEK KAYNAK: capabilities.ts.
 *
 * Denetim bulgusu: Instagram / Facebook / Threads hesabında aynı hesap bir ekranda «Reels paylaşılabilir»
 * (içerik oluşturma, otomasyon), başka ekranda «Video: desteklenmiyor» (yetenek tablosu) görünüyordu.
 * Neden: yetenek tablosu «video» satırını yalnız TikTok / YouTube sayıyordu; gerçek yayın kuralı ise
 * `supportsReel` (platform yeteneği ∩ NaHaber'in yayın kodu). Burada «video» satırı o kuraldan türetilir.
 *
 * Ortak `accountCapabilities` DEĞİŞMEZ (müşteri paneli de onu okur); bu katman yalnız yönetim paneli içindir.
 * İzin durumu uydurulmaz: Reels, görselli gönderiyle aynı yayın iznini kullanır, durum o satırdan alınır.
 */
import { accountCapabilities, type CapabilityRow } from './capabilityMatrix'
import { automationBlocker, automationNeedsApproval, formatsForMode, supportedFormats, supportsReel, targetBlocker, type AutomationFormat, type TargetBlocker } from './capabilities'

type Input = Parameters<typeof accountCapabilities>[0] & Parameters<typeof supportsReel>[0]
const PUBLISH_ROWS = new Set(['post', 'story', 'video'])

/**
 * Üç yayın satırı (gönderi / hikâye / video) capabilities.ts'ten türetilir — yayın akışının (`publishToTarget`)
 * kullandığı kuralın aynısı:
 *   gönderi = supportedFormats ∋ post · hikâye = supportedFormats ∋ story
 *   video   = supportsReel, ya da yalnız kendi onay penceresinden yayımlanan platform (TikTok)
 * İzin DURUMU ortak tablodan aynen alınır (uydurulmaz): yayın izni üç satırda da aynıdır.
 * Okuma / cevap / mesaj / istatistik satırları ortak tablodaki gibi kalır.
 */
export function studioCapabilities(a: Input): CapabilityRow[] {
  const rows = accountCapabilities(a)
  const pub = rows.find((r) => PUBLISH_ROWS.has(r.key) && r.state !== 'unsupported')
  if (!pub) return rows
  const formats = supportedFormats(a)
  const able: Record<string, boolean> = {
    post: formats.includes('post'),
    story: formats.includes('story'),
    video: supportsReel(a) || automationNeedsApproval(a.platform),
  }
  return rows.map((r) => (PUBLISH_ROWS.has(r.key) ? (able[r.key] ? { ...r, state: pub.state, missing: pub.missing } : { ...r, state: 'unsupported' as const, missing: [] }) : r))
}

/** Hesabın alabildiği video biçimleri (Reels / video hikâye) — içerik oluşturma denetimi bunu kullanır. */
export function studioVideoFormats(a: Parameters<typeof supportsReel>[0]): AutomationFormat[] {
  return [...formatsForMode(a, 'reel'), ...formatsForMode(a, 'video_story')]
}

/**
 * Yönetim paneli için «şu an paylaşım yapılabilir mi» engeli. Ortak `health.publishBlocker` yalnız gönderi /
 * hikâyeye bakar; yalnız video yayımlayan hesaplarda (YouTube, TikTok) süresi dolmuş bağlantıyı bile «hazır»
 * gösterir. Burada hesabın GERÇEKTEN alabildiği her biçim aynı sunucu kuralıyla (targetBlocker) sınanır.
 */
export function studioPublishBlocker(a: Parameters<typeof targetBlocker>[0], now: number): TargetBlocker | null {
  if (automationNeedsApproval(a.platform)) return automationBlocker(a, 'reel', now)
  const modes: AutomationFormat[] = [...supportedFormats(a), ...(supportsReel(a) ? (['reel'] as const) : [])]
  if (!modes.length) return 'format_unsupported'
  for (const m of modes) {
    const b = targetBlocker(a, m, now)
    if (b) return b
  }
  return null
}

export const FORMAT_LABEL_TR: Record<string, string> = { post: 'Görselli gönderi', story: 'Hikâye', reel: 'Reels / video', video_story: 'Video hikâye' }

/** «Yayın biçimleri» satırı: liste boşsa nedenini söyler (TikTok genel hedef değildir, kendi penceresinden yayımlanır). */
export function studioFormatsLabel(platform: string, formats: readonly string[], videoFormats: readonly string[] | undefined): string {
  const all = [...formats, ...(videoFormats ?? [])].map((f) => FORMAT_LABEL_TR[f] ?? f)
  if (all.length) return all.join(', ')
  return platform === 'tiktok' ? 'Video — yalnız TikTok paylaşım penceresinden, her gönderide onayla' : '—'
}
