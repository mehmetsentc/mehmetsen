import { addTurkeyDays, isTurkeyYmd, turkeyYmdNow } from '@/lib/turkeyCalendar'

/** Özel dönem üst sınırı: her gün bir belge okunur, aralık büyüdükçe okuma maliyeti artar. */
export const MAX_CUSTOM_DAYS = 92

/** İki gün arası (ikisi dahil) takvim günleri; geçersiz, ters, gelecekte ya da çok uzun aralıkta null. */
export function customDates(from: string | null, to: string | null, today = turkeyYmdNow()): string[] | null {
  if (!from || !to || !isTurkeyYmd(from) || !isTurkeyYmd(to) || from > to || to > today) return null
  const days: string[] = []
  for (let d = from; d <= to; d = addTurkeyDays(d, 1)) {
    if (days.length === MAX_CUSTOM_DAYS) return null
    days.push(d)
  }
  return days
}
