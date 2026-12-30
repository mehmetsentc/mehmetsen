/**
 * API Merkezi bayrakları — hepsi varsayılan KAPALI. Yalnız tam olarak 'true' açar.
 * Gateway kapalıyken hiçbir dış çağrı yapılmaz; eski entegrasyonlar bu bayraklardan etkilenmez.
 */
import type { ApiEnvironment } from './types'

const on = (name: string) => process.env[name] === 'true'

export const isApiCenterAdminEnabled = () => on('API_CENTER_ADMIN_ENABLED')
export const isGatewayEnabled = () => on('API_GATEWAY_ENABLED')
export const isGatewayTtsEnabled = () => isGatewayEnabled() && on('API_GATEWAY_TTS_ENABLED')
/** Görsel, video ve stok motoru. Yalnız ücretsiz haktan çalışır; ücretli yönlendirme bayrağı bunu değiştirmez. */
export const isGatewayMediaEnabled = () => isGatewayEnabled() && on('API_GATEWAY_MEDIA_ENABLED')
export const isMeteringEnabled = () => on('API_USAGE_METERING_ENABLED')
export const isAutoRoutingEnabled = () => on('API_AUTO_ROUTING_ENABLED')
export const isPaidRoutingEnabled = () => on('API_PAID_ROUTING_ENABLED')
/** Kiralık ekran kartı açma. Kapalıyken yeni kart açılmaz; açık kartın denetimi ve silinmesi bundan etkilenmez. */
export const isCardRentalEnabled = () => on('API_CARD_RENTAL_ENABLED')

export const apiCenterFlags = () => ({
  API_CENTER_ADMIN_ENABLED: isApiCenterAdminEnabled(),
  API_GATEWAY_ENABLED: isGatewayEnabled(),
  API_GATEWAY_TTS_ENABLED: on('API_GATEWAY_TTS_ENABLED'),
  API_GATEWAY_MEDIA_ENABLED: on('API_GATEWAY_MEDIA_ENABLED'),
  API_USAGE_METERING_ENABLED: isMeteringEnabled(),
  API_AUTO_ROUTING_ENABLED: isAutoRoutingEnabled(),
  API_PAID_ROUTING_ENABLED: isPaidRoutingEnabled(),
  API_CARD_RENTAL_ENABLED: isCardRentalEnabled(),
})

/** Üretim kayıtlarına yalnız kendini açıkça üretim olarak tanıtan sunucu dokunabilir. */
export function canServeEnvironment(env: ApiEnvironment): boolean {
  return env !== 'production' || process.env.API_CENTER_ENVIRONMENT === 'production'
}
