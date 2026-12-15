/**
 * Çalışma alanı saat dilimi. Yayın saati alanın saat diliminde yazılır ve gösterilir;
 * kullanıcının bilgisayar saatine bağlı değildir. Tarayıcıda da kullanılır.
 */
export const DEFAULT_TIMEZONE = 'Europe/Istanbul'
export const TIMEZONE_OPTIONS = ['Europe/Istanbul', 'Europe/London', 'Europe/Berlin', 'Europe/Paris', 'Asia/Baku', 'Asia/Dubai', 'America/New_York', 'America/Los_Angeles', 'UTC'] as const

export function isTimezone(v: unknown): v is string {
  if (typeof v !== 'string' || v.length > 60 || !/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+)*$/.test(v)) return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: v })
    return true
  } catch {
    return false
  }
}

/** `ms` anının o dilimdeki duvar saati: `YYYY-MM-DDTHH:mm`. */
export function toZonedInput(ms: number, tz: string): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(ms).map((x) => [x.type, x.value]))
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}

/**
 * Duvar saatini ana çevirir. Yaz saatine geçişte var olmayan saat için null döner;
 * geri alınan saat iki kez yaşanır, ilki kullanılır.
 */
export function fromZonedInput(local: string, tz: string): number | null {
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)$/.exec(local)
  if (!m) return null
  const wall = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!)
  for (const around of [wall - 86_400_000, wall + 86_400_000]) {
    const offset = Date.parse(`${toZonedInput(around, tz)}:00Z`) - around
    const at = wall - Math.round(offset / 60_000) * 60_000
    if (toZonedInput(at, tz) === local) return at
  }
  return null
}
