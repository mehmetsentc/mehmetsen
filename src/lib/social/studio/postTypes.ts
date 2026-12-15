/** Gönderi Merkezi'nin tarayıcıyla paylaşılan türleri. */
import type { SocialAccountPlatform } from '../accounts/types'

export const POST_STATES = ['draft', 'pending', 'approved', 'rejected', 'scheduled', 'queued', 'publishing', 'published', 'failed', 'uncertain', 'cancelled', 'removed'] as const
export type PostState = (typeof POST_STATES)[number]
export interface PostFilter {
  state: PostState | null
  platform: string | null
  account: string | null
  cursor: string | null
}
/** Bir içeriğin bir hesaptaki karşılığı. Hesap seçilmemiş taslakta `accountId` null'dur. */
export interface PostRow {
  contentId: string
  accountId: string | null
  platform: SocialAccountPlatform | null
  label: string | null
  state: PostState
  text: string
  link: string | null
  mediaIds: string[]
  createdBy: string
  approvedBy: string | null
  approvedAt: number | null
  createdAt: number
  scheduledAt: number | null
  at: number
  externalPostId: string | null
  permalink: string | null
  message: string | null
  category: string | null
  edited: { at: number; by: string } | null
  removed: { at: number; by: string } | null
}
export interface PostHistoryEntry {
  status: string
  at: number
  by: string
  code: string | null
}
