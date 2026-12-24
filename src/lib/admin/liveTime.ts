import { format, isSameDay } from 'date-fns'
import { tr } from 'date-fns/locale'

/** Canlı akış satırının zamanı: bugünse saat, daha eskiyse gün («22 Ara»); okunamadıysa «—». */
export function liveTime(ms: number, now: number = Date.now()): string {
  if (!ms) return '—'
  return isSameDay(ms, now) ? format(ms, 'HH:mm') : format(ms, 'd MMM', { locale: tr })
}
