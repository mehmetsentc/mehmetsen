/**
 * ÜRETİM TAKİBİ (pure) — kullanıcının arka planda süren / biten video işlerinin adı, bağlantısı ve
 * durumu. Studyodan çıkılsa da iş sunucuda sürer; panel ve bildirim buradan beslenir.
 */
export type TrackedJob = {
  jobId: string
  label: string
  href: string
  status: 'running' | 'done' | 'failed'
  startedAt: number
  finishedAt: number | null
  error: string | null
  outputUrl: string | null
}

const KINDS: Array<[RegExp, string, string]> = [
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
/** Panelde gösterilmeyen kısa yardımcı işler. */
const HIDDEN = /^sdesc_/

export function jobLabel(jobId: string): { label: string; href: string } | null {
  if (HIDDEN.test(jobId)) return null
  for (const [re, label, href] of KINDS) if (re.test(jobId)) return { label, href }
  return { label: 'Haber videosu', href: '/admin/social/reels' }
}

/** Sonuç JSON'undan yalnız video adresi (büyük sonucu ayrıştırmadan). */
export function outputUrlOf(resultJson: string | null | undefined): string | null {
  if (!resultJson) return null
  const m = /"(?:outputUrl|videoUrl|url)":"(https:\/\/[^"]{8,600}?\.mp4[^"]*)"/.exec(resultJson)
  return m ? m[1]! : null
}

export function trackedFrom(
  jobId: string,
  d: { status: string; startedAt: number; finishedAt?: number | null; error?: string | null; resultJson?: string | null; httpStatus?: number | null },
  now: number,
  staleMs: number,
): TrackedJob | null {
  const l = jobLabel(jobId)
  if (!l) return null
  const running = d.status === 'running' || d.status === 'queued'
  const stale = running && now - d.startedAt > staleMs
  const failed = d.status === 'failed' || stale || (d.status === 'done' && (d.httpStatus ?? 200) >= 400)
  return {
    jobId,
    ...l,
    status: running && !stale ? 'running' : failed ? 'failed' : 'done',
    startedAt: d.startedAt,
    finishedAt: d.finishedAt ?? null,
    error: stale ? 'İş yanıt vermeden durdu (süre sınırı); yeniden deneyin' : failed ? (d.error ?? 'İş başarısız').slice(0, 200) : null,
    outputUrl: failed ? null : outputUrlOf(d.resultJson),
  }
}
