/** Bir AI servisinin tek durumu (NH-AI-PROVIDER-2027 madde 9). Saf modül; belirsizlikte «hazır» demez. */
export const SERVICE_STATES = ['NOT_REGISTERED', 'KEY_REQUIRED', 'VERIFICATION_REQUIRED', 'READY_FREE', 'READY_CREDIT', 'PAID_APPROVAL_REQUIRED', 'LIMIT_REACHED', 'EXPIRED', 'FAILED', 'DISABLED'] as const
export type ServiceState = (typeof SERVICE_STATES)[number]
export const STATE_LABEL: Record<ServiceState, string> = {
  NOT_REGISTERED: 'Kayıt gerekiyor', KEY_REQUIRED: 'Anahtar gerekiyor', VERIFICATION_REQUIRED: 'Doğrulama gerekiyor', READY_FREE: 'Ücretsiz hazır', READY_CREDIT: 'Krediyle hazır',
  PAID_APPROVAL_REQUIRED: 'Ücretli onay gerekiyor', LIMIT_REACHED: 'Hak bitti', EXPIRED: 'Süresi doldu', FAILED: 'Hata veriyor', DISABLED: 'Kapalı',
}

export type StateInput = {
  installed: boolean
  hasKey: boolean
  keyInvalid: boolean
  keyExpired: boolean
  /** Sağlayıcı ve hesap açık mı? */
  enabled: boolean
  /** Bağlantı en az bir kez başarılı oldu mu? */
  verified: boolean
  lastStatus: string | null
  circuitOpen: boolean
  freeStatuses: string[]
  /** Hakkı tanımlayan (hız sınırı olmayan) sert kotalar */
  allowances: Array<{ verified: boolean; exhausted: boolean; expired: boolean; money: boolean }>
  paidApproved: boolean
}

export function serviceState(i: StateInput): ServiceState {
  if (!i.installed) return 'NOT_REGISTERED'
  if (!i.hasKey) return 'KEY_REQUIRED'
  if (i.keyInvalid) return 'FAILED'
  if (i.keyExpired) return 'EXPIRED'
  if (!i.verified) return i.lastStatus && i.lastStatus !== 'OK' ? 'FAILED' : 'VERIFICATION_REQUIRED'
  if (!i.enabled) return 'DISABLED'
  if (i.circuitOpen || ['INVALID_CREDENTIAL', 'UNAUTHORIZED', 'FORBIDDEN', 'PROVIDER_ERROR'].includes(i.lastStatus ?? '')) return 'FAILED'
  const free = i.freeStatuses.filter((f) => f === 'FREE' || f === 'FREE_QUOTA' || f === 'CREDIT')
  if (!free.length) {
    if (!i.paidApproved) return 'PAID_APPROVAL_REQUIRED'
    return i.allowances.some((a) => a.money && a.exhausted) ? 'LIMIT_REACHED' : 'READY_CREDIT'
  }
  if (!free.includes('FREE')) {
    if (!i.allowances.length) return 'VERIFICATION_REQUIRED'
    if (i.allowances.every((a) => a.expired)) return 'EXPIRED'
    const live = i.allowances.filter((a) => !a.expired)
    if (!live.some((a) => a.verified)) return 'VERIFICATION_REQUIRED'
    if (live.every((a) => a.exhausted)) return 'LIMIT_REACHED'
  }
  return free.every((f) => f === 'CREDIT') ? 'READY_CREDIT' : 'READY_FREE'
}

/** Kategorideki durum: ücretsiz hakkı yalnız başka işte olan servis (ör. Gemini'nin video modelleri) burada hazır görünmez. */
export function stateIn(s: { state: ServiceState; models: ReadonlyArray<{ operation: string; free: string }> }, operations: readonly string[]): ServiceState {
  const own = s.models.filter((m) => operations.includes(m.operation))
  return s.state.startsWith('READY') && own.length && own.every((m) => m.free === 'PAID') ? 'PAID_APPROVAL_REQUIRED' : s.state
}
