import { describe, expect, it, vi } from 'vitest'
vi.mock('@/lib/firebase/admin', () => ({ getAdminFirestore: () => ({}) }))
import { baseNewsId } from './library'

describe('baseNewsId', () => {
  it('kart paylaşım kimliğinden asıl haber kimliğini çıkarır', () => {
    expect(baseNewsId('card_VvlqAwspaFePHiV7eW45_2efee2051e55')).toBe('VvlqAwspaFePHiV7eW45')
  })
  it('düz haber kimliğini değiştirmez', () => {
    expect(baseNewsId('n9f201450eab26dba3bd02568')).toBe('n9f201450eab26dba3bd02568')
    expect(baseNewsId('4uYhied8PsRexORohI8V')).toBe('4uYhied8PsRexORohI8V')
  })
})
