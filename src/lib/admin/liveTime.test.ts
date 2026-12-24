import { expect, it } from 'vitest'
import { liveTime } from './liveTime'

it('bugünün satırı saat, eski satır gün gösterir', () => {
  const now = new Date(2026, 11, 24, 10, 50).getTime()
  expect(liveTime(new Date(2026, 11, 24, 0, 5).getTime(), now)).toBe('00:05')
  expect(liveTime(new Date(2026, 11, 22, 22, 16).getTime(), now)).toBe('22 Ara')
  expect(liveTime(0, now)).toBe('—')
})
