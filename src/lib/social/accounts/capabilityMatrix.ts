/**
 * Faz 01.3 — hesap başına yetenek matrisi. Yalnız mevcut izin tanımlarından türetilir
 * (inbox/engagement scope haritaları, publishPermission). Uydurma yok:
 *   granted     — gereken izinler hesapta verilmiş
 *   missing     — izin verilmemiş (yeniden bağlanırken istenebilir)
 *   unknown     — izin listesi doğrulanmamış (eski bağlantı): denenir, hata dürüstçe gösterilir
 *   unsupported — NaHaber bu platform/bağlantı için bu işi yapmıyor
 * Platform onayı (App Review / Advanced Access) ayrı bir kavramdır; burada gösterilmez.
 */
import type { SocialAccountPlatform, SocialConnectionMethod, PublishPermissionState } from './types'
import { capability, inboxScopesFor, type CapabilityState } from '@/lib/social/inbox/model'
import { engagementScopesFor } from '@/lib/social/engagement/model'

export type CapabilityKey = 'post' | 'story' | 'video' | 'comments_read' | 'comments_reply' | 'messages' | 'insights'

export const CAPABILITY_LABEL: Record<CapabilityKey, string> = {
  post: 'Görselli gönderi yayını',
  story: 'Hikâye yayını',
  video: 'Video yayını',
  comments_read: 'Yorumları okuma',
  comments_reply: 'Yorumlara cevap',
  messages: 'Özel mesajlar',
  insights: 'İstatistikler',
}

export interface CapabilityRow {
  key: CapabilityKey
  label: string
  state: CapabilityState
  missing: string[]
}

type AccountLike = {
  platform: SocialAccountPlatform
  connectionMethod: SocialConnectionMethod
  grantedPermissions: string[] | null
  publishPermission: PublishPermissionState
  requiredPermissions: readonly string[]
}

function publishState(a: AccountLike): CapabilityState {
  if (a.publishPermission === 'verified') return 'granted'
  if (a.publishPermission === 'missing') return 'missing'
  return 'unknown'
}

function missingOf(a: AccountLike, needed: readonly string[]): string[] {
  if (!a.grantedPermissions) return []
  return needed.filter((p) => !a.grantedPermissions!.includes(p))
}

export function accountCapabilities(a: AccountLike): CapabilityRow[] {
  const image = a.platform === 'instagram' || a.platform === 'facebook' || a.platform === 'threads'
  const video = a.platform === 'tiktok' || a.platform === 'youtube'
  const story = a.platform === 'instagram' || a.platform === 'facebook'
  const inbox = inboxScopesFor(a.platform, a.connectionMethod)
  const eng = engagementScopesFor(a.platform, a.connectionMethod)
  const publishMissing = a.publishPermission === 'missing' ? missingOf(a, a.requiredPermissions) : []

  const rows: CapabilityRow[] = [
    { key: 'post', label: CAPABILITY_LABEL.post, state: image ? publishState(a) : 'unsupported', missing: image ? publishMissing : [] },
    { key: 'story', label: CAPABILITY_LABEL.story, state: story ? publishState(a) : 'unsupported', missing: story ? publishMissing : [] },
    { key: 'video', label: CAPABILITY_LABEL.video, state: video ? publishState(a) : 'unsupported', missing: video ? publishMissing : [] },
    {
      key: 'comments_read',
      label: CAPABILITY_LABEL.comments_read,
      // YouTube: youtube.readonly bağlanırken zaten verilir (yorum dizileri dahil).
      state: a.platform === 'youtube' ? (a.grantedPermissions ? 'granted' : 'unknown') : capability(a.grantedPermissions, inbox.read.length ? inbox.read : eng.comments),
      missing: missingOf(a, inbox.read.length ? inbox.read : eng.comments),
    },
    { key: 'comments_reply', label: CAPABILITY_LABEL.comments_reply, state: capability(a.grantedPermissions, inbox.reply), missing: missingOf(a, inbox.reply) },
    { key: 'messages', label: CAPABILITY_LABEL.messages, state: capability(a.grantedPermissions, inbox.messages), missing: missingOf(a, inbox.messages) },
    {
      key: 'insights',
      label: CAPABILITY_LABEL.insights,
      state: a.platform === 'youtube' ? (a.grantedPermissions ? 'granted' : 'unknown') : capability(a.grantedPermissions, eng.insights),
      missing: missingOf(a, eng.insights),
    },
  ]
  // Eski (Onyeditivi) bağlantıda gelen kutusu/istatistik NaHaber üzerinden yok.
  return rows
}
