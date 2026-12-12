/**
 * PLANLI PAYLAŞIM — saf kurallar (istemci + sunucu).
 */
export type ScheduledMode = 'post' | 'story' | 'reel' | 'video_story'
export const SCHEDULED_MODES: readonly ScheduledMode[] = ['post', 'story', 'reel', 'video_story']
export const SCHEDULE_MIN_LEAD_MS = 2 * 60_000
export const SCHEDULE_MAX_AHEAD_MS = 60 * 24 * 60 * 60_000
export const MODE_LABEL: Record<ScheduledMode, string> = { post: 'Gönderi (kart)', story: 'Hikâye', reel: 'Reels / video', video_story: 'Video hikâye' }

/** Plan saati geçerli mi? (en az 2 dk sonra, en çok 60 gün sonra) */
export function scheduleProblem(dueAt: unknown, now: number): string | null {
  if (typeof dueAt !== 'number' || !Number.isFinite(dueAt)) return 'Tarih ve saat seçin'
  if (dueAt < now + SCHEDULE_MIN_LEAD_MS) return 'Plan saati en az 2 dakika sonrası olmalı'
  if (dueAt > now + SCHEDULE_MAX_AHEAD_MS) return 'En fazla 60 gün sonrasına planlanabilir'
  return null
}

const TZ = 'Europe/Istanbul'
/** Türkiye saatinde «YYYY-MM-DD» + «HH:MM» → epoch ms (Türkiye UTC+3, yaz saati yok). */
export function istanbulToEpoch(date: string, time: string): number | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  const t = /^(\d{2}):(\d{2})$/.exec(time)
  if (!d || !t) return null
  const ms = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(t[1]) - 3, Number(t[2]))
  return Number.isFinite(ms) ? ms : null
}
/** epoch ms → Türkiye saatinde { date, time } */
export function epochToIstanbul(ms: number): { date: string; time: string } {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(ms))
  const g = (k: string) => p.find((x) => x.type === k)?.value ?? '00'
  return { date: `${g('year')}-${g('month')}-${g('day')}`, time: `${g('hour') === '24' ? '00' : g('hour')}:${g('minute')}` }
}
export function formatIstanbul(ms: number): string {
  return new Intl.DateTimeFormat('tr-TR', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(ms))
}
/** Hızlı seçimler: 1 saat sonra, bu akşam 20:00 (geçtiyse yarın), yarın 09:00, yarın 12:00 */
export function quickSlots(now: number): Array<{ label: string; at: number }> {
  const today = epochToIstanbul(now).date
  const tomorrow = epochToIstanbul(now + 24 * 3600_000).date
  const evening = istanbulToEpoch(today, '20:00')!
  const out = [
    { label: '1 saat sonra', at: Math.ceil((now + 3600_000) / 300_000) * 300_000 },
    { label: evening > now + SCHEDULE_MIN_LEAD_MS ? 'Bu akşam 20:00' : 'Yarın 20:00', at: evening > now + SCHEDULE_MIN_LEAD_MS ? evening : istanbulToEpoch(tomorrow, '20:00')! },
    { label: 'Yarın 09:00', at: istanbulToEpoch(tomorrow, '09:00')! },
    { label: 'Yarın 12:30', at: istanbulToEpoch(tomorrow, '12:30')! },
  ]
  return out
}
