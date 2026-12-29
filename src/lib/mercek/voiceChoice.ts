/** Anlatım sesi seçimi (saf): hazır MERCEK profilleri + Google sesleri + API Merkezi'ndeki bütün sağlayıcılar. */
import { z } from 'zod'
import { quotaUnit, voiceReason, type ApiQuotaInfo, type ApiVoiceInfo, type ApiVoicesResponse } from '@/lib/reels/apiVoiceRules'
import { VOICE_CATALOG, voiceEntry } from '@/lib/reels/voiceCatalog'
import { isCategoryVoice } from '@/lib/reels/voiceRules'
import { VOICE_PROFILE_IDS, type VoiceProfile, type VoiceProfileId } from './config'

/** Profil kimliği ya da doğrudan ses adı (`tr-TR-…`, `api:sağlayıcı|model|ses`). */
export const choiceId = z.string().max(400).refine((v) => (VOICE_PROFILE_IDS as readonly string[]).includes(v) || isCategoryVoice(v), { message: 'Ses tanınmadı.' })
export function pickVoice(profiles: Record<VoiceProfileId, VoiceProfile>, id: string): VoiceProfile {
  const p = profiles[id as VoiceProfileId]
  if (p) return p
  return isCategoryVoice(id) ? { name: voiceEntry(id)?.name ?? id.split('|').at(-1)!, voice: id, rate: 1 } : profiles['arastirmaci-erkek']
}
/** API sesi yarıda okuyamazsa aynı cinsiyette Google sesi. */
export const spareFor = (g: ApiVoiceInfo['gender'] | undefined) => (g === 'FEMALE' ? 'tr-TR-Wavenet-A' : 'tr-TR-Wavenet-B')

/** Ölçülmüş kota bu işe yetmiyorsa gerekçe. Ölçülemeyen kota engel sayılmaz; son denetim API Merkezi'ndedir. */
export function quotaBlock(quotas: ApiQuotaInfo[], chars: number, requests: number): string | null {
  const need: Record<string, number> = { CHARACTER: chars, REQUEST: requests }
  const q = quotas.find((x) => x.remaining !== null && need[x.metric] !== undefined && x.remaining < need[x.metric]!)
  return q ? `Kota yetmiyor: ${q.remaining!.toLocaleString('tr-TR')} ${quotaUnit(q.metric)} kaldı, ${need[q.metric]!.toLocaleString('tr-TR')} gerekiyor.` : null
}

export type VoiceRow = { id: string; label: string; provider: string; providerId: string; gender: 'FEMALE' | 'MALE' | 'UNKNOWN'; detail: string; /** okuyamıyorsa gerekçe */ blocked: string | null }
export function allVoices(api: ApiVoicesResponse | null): VoiceRow[] {
  return [
    ...VOICE_CATALOG.map((v): VoiceRow => ({ id: v.voice, label: v.name, provider: 'Google', providerId: 'google', gender: v.gender === 'erkek' ? 'MALE' : 'FEMALE', detail: v.traits, blocked: null })),
    ...(api?.voices ?? []).map((v): VoiceRow => ({ id: v.name, label: v.label, provider: v.providerName, providerId: v.provider, gender: v.gender, detail: v.modelName, blocked: v.blocked ? voiceReason(v.blocked) : null })),
  ]
}
