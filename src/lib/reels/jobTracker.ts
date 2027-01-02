/**
 * ÜRETİM TAKİBİ (pure) — kullanıcının arka planda süren / biten video işlerinin adı, bağlantısı ve
 * durumu. Studyodan çıkılsa da iş sunucuda sürer; panel ve bildirim buradan beslenir.
 */
export type TrackedJob = {
  jobId: string
  label: string
  /** Hangi haberin / konunun işi (haber başlığı) — panelde işin adının altında görünür */
  subtitle?: string | null
  href: string
  status: 'running' | 'done' | 'failed'
  startedAt: number
  finishedAt: number | null
  error: string | null
  outputUrl: string | null
  /** Toplu haber videosu («Günün öne çıkanları»): başlığı ilk haberden alınmaz */
  digest?: boolean
  /** Arka plan AI yazımı: biten haberler (bildirim için) */
  progress?: AiWriteProgress | null
}

/** Arka plan AI yazımında biten bir haber — başlık + düzenleme bağlantısı (gizli değer yok). */
export type AiWriteItem = { id: string; title: string | null; ok: boolean; note: string | null; href: string | null }
export type AiWriteProgress = { total: number; items: AiWriteItem[] }

export function aiWriteItemOf(
  item: { rawArticleId: string; outcome: string; editPath?: string; error?: string; warning?: string },
  title: string | null,
): AiWriteItem {
  const ok = item.outcome === 'published' || item.outcome === 'updated' || item.outcome === 'draft'
  const note =
    item.outcome === 'draft'
      ? 'onay bekliyor'
      : item.outcome === 'published' || item.outcome === 'updated'
        ? 'yayında (inceleme)'
        : item.outcome === 'already_published'
          ? 'zaten yayında'
          : (item.error ?? 'yazılamadı').slice(0, 120)
  return { id: item.rawArticleId, title: title ? title.slice(0, 140) : null, ok, note: ok && item.warning ? `${note} · ${item.warning}` : note, href: item.editPath ?? null }
}

export function parseAiWriteProgress(json: string | null | undefined): AiWriteProgress | null {
  if (!json) return null
  try {
    const p = JSON.parse(json) as AiWriteProgress
    return p && typeof p.total === 'number' && Array.isArray(p.items) ? p : null
  } catch {
    return null
  }
}

const KINDS: Array<[RegExp, string, string]> = [
  [/^gwrite_/, 'Gelişme metni', '/admin/media-studio/reels?mode=digest&gelisme=1'],
  [/^aiwrite_/, 'AI haber yazımı', '/admin/approvals'],
  [/^approve_/, 'Toplu onay', '/admin/news?filter=published'],
  [/^lwhole_/, 'Etkinlik videosu', '/admin/etkinlik-studyosu'],
  [/^lcards_/, 'Etkinlik kartları', '/admin/etkinlik-studyosu'],
  [/^lseg_/, 'Liste videosu (parça)', '/admin/liste-studyosu'],
  [/^list_/, 'Liste videosu', '/admin/liste-studyosu'],
  [/^(srender|sprep|spart|sjoin)_/, 'Metinden video', '/admin/video'],
  [/^simg_/, 'AI çizimler', '/admin/video'],
  [/^sanim_/, 'Sahne hareketlendirme', '/admin/video'],
  [/^splan_/, 'AI sahne planı', '/admin/video'],
  [/^ad_/, 'Reklam videosu', '/admin/reklam-studyosu'],
  [/^edit_/, 'Video düzenleme', '/admin/video'],
  [/^media_/, 'Medya videosu', '/admin/media-studio'],
  [/share_/, 'Paylaşım', '/admin/social/reels'],
]
const SAVED_REELS_HREF = '/admin/media-studio/reels?mode=library'
/** Panelde gösterilmeyen kısa yardımcı işler. */
const HIDDEN = /^sdesc_/

export function jobLabel(jobId: string): { label: string; href: string } | null {
  if (HIDDEN.test(jobId)) return null
  for (const [re, label, href] of KINDS) if (re.test(jobId)) return { label, href }
  return { label: 'Haber videosu', href: '/admin/social/reels' }
}

/**
 * İşin bağlı olduğu haber kimliği (başlığı okumak için). Liste / proje gibi önekli kimlikler
 * («list_…») haber değildir; Firestore haber kimliklerinde alt çizgi yoktur.
 */
export function newsIdForTitle(newsId: unknown): string | null {
  return typeof newsId === 'string' && /^[A-Za-z0-9-]{6,64}$/.test(newsId) ? newsId : null
}

/** Sonuç JSON'undan yalnız video adresi (büyük sonucu ayrıştırmadan). */
export function outputUrlOf(resultJson: string | null | undefined): string | null {
  if (!resultJson) return null
  const m = /"(?:outputUrl|videoUrl|url)":"(https:\/\/[^"]{8,600}?\.mp4[^"]*)"/.exec(resultJson)
  return m ? m[1]! : null
}

const NOT_PUBLISHED_HINT = 'Haber yayında değil (kaldırılmış ya da taslak) — haberi yayına alıp yeniden paylaşın'

/**
 * Bitmiş ama reddedilmiş işin (ör. paylaşım 409) sonucundaki gerçek neden: iş kaydında
 * `error` boş kalır, neden `resultJson` içindedir (result.reason / error / platform hatası).
 */
export function failureReasonOf(resultJson: string | null | undefined): string | null {
  if (!resultJson) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(resultJson)
  } catch {
    return null
  }
  const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
  const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' ? (v as Record<string, unknown>) : null)
  const top = obj(parsed)
  const inner = obj(top?.result)
  const reel = obj(inner?.reel)
  const platformError = reel
    ? Object.values(reel).map((p) => str(obj(p)?.error)).find((e): e is string => !!e) ?? null
    : null
  const reason = str(inner?.reason) ?? str(inner?.error) ?? platformError ?? str(top?.reason) ?? str(top?.error)
  if (!reason) return null
  return reason === 'Haber yayında değil' ? NOT_PUBLISHED_HINT : reason
}

/** Yarıda kesilen iş: paylaşım platforma ulaşmış olabilir, körlemesine yinelenmesin. */
export function cutOffMessage(jobId: string): string {
  return /share_/.test(jobId)
    ? 'Paylaşım yarıda kaldı (sunucu yenilendi); yeniden göndermeden önce hesapta yayınlanıp yayınlanmadığına bakın'
    : 'İş yarıda kaldı (sunucu yenilendi); kalanları yeniden başlatın'
}

/** reelJobs REEL_JOB_HEARTBEAT_STALE_MS ile aynı (bu dosya tarayıcıda da çalışır). */
const HEARTBEAT_SILENT_MS = 3 * 60 * 1000

export function trackedFrom(
  jobId: string,
  d: { status: string; startedAt: number; finishedAt?: number | null; error?: string | null; resultJson?: string | null; httpStatus?: number | null; progressJson?: string | null; heartbeatAt?: number | null; newsId?: string },
  now: number,
  staleMs: number,
): TrackedJob | null {
  const l = jobLabel(jobId)
  if (!l) return null
  const running = d.status === 'running' || d.status === 'queued'
  // Canlılık sinyali veren iş (AI yazımı, Railway) susarsa süre sınırı beklenmez.
  const silent = d.status === 'running' && !!d.heartbeatAt && now - Math.max(d.startedAt, d.heartbeatAt) > HEARTBEAT_SILENT_MS
  const stale = running && (silent || now - d.startedAt > staleMs)
  const failed = d.status === 'failed' || stale || (d.status === 'done' && (d.httpStatus ?? 200) >= 400)
  const outputUrl = failed ? null : outputUrlOf(d.resultJson)
  const digest = !!d.newsId?.startsWith('digest_') || !!outputUrl?.includes('/digest_')
  return {
    jobId,
    ...l,
    ...(digest ? { label: 'Toplu haber videosu', href: SAVED_REELS_HREF, digest } : {}),
    status: running && !stale ? 'running' : failed ? 'failed' : 'done',
    startedAt: d.startedAt,
    finishedAt: d.finishedAt ?? null,
    error: stale ? silent ? cutOffMessage(jobId) : 'İş yanıt vermeden durdu (süre sınırı); yeniden deneyin' : failed ? (d.error ?? failureReasonOf(d.resultJson) ?? 'İş başarısız').slice(0, 200) : null,
    outputUrl,
    progress: parseAiWriteProgress(d.progressJson),
  }
}
