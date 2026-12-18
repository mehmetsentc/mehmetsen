/**
 * Social management audit log → existing `cmsAuditLogs` collection
 * (same shape as Newsroom OS audit entries).
 *
 * Every payload passes through redactSecrets(): token-like keys and values,
 * OAuth codes/states/URLs and ciphertext never reach the audit log.
 * Audit failures are logged (without payload) and never break the action.
 */
import 'server-only'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'

export type SocialAuditAction =
  | 'social.legacy_token.update'
  | 'social.account.create'
  | 'social.account.status'
  | 'social.account.connect'
  | 'social.account.disconnect'
  | 'social.account.delete'
  | 'social.oauth.start'
  | 'social.oauth.callback'
  | 'social.publish'
  | 'social.publish.manual'
  | 'social.publish.uncertain_ack'
  | 'social.publish.uncertain_check'
  | 'social.automation.rule_create'
  | 'social.automation.rule_update'
  | 'social.automation.rule_enable'
  | 'social.automation.rule_disable'
  | 'social.automation.rule_delete'
  | 'social.automation.legacy_handoff'
  | 'social.automation.legacy_handback'
  | 'social.automation.publish'
  | 'social.automation.awaiting_approval'
  | 'social.automation.approval_dismissed'
  | 'social.eligibility.set'
  | 'social.account.scope'
  | 'social.account.disconnect'
  | 'social.publish.share'
  | 'social.token.refresh'
  | 'social.comment.moderate'
  | 'social.account.platform_revoke'
  | 'social.compliance.callback'
  | 'social.webhook.tiktok'
  | 'social.inbox.reply'
  | 'social.inbox.hide'
  | 'social.inbox.settings'
  | 'social.branding.update'
  | 'social.inbox.subscribe'
  | 'social.inbox.uncertain_ack'
  | 'media.project.save'
  | 'media.clip.render'
  | 'media.news.apply'
  | 'media.news.restore'
  | 'video.edit.save'
  | 'video.edit.render'
  | 'ads.project.save'
  | 'ads.project.delete'
  | 'ads.voice'
  | 'ads.render'
  | 'lists.project.save'
  | 'lists.project.delete'
  | 'lists.voice'
  | 'lists.render'
  | 'lists.share'
  | 'story.project.save'
  | 'story.plan'
  | 'story.images'
  | 'story.animate'
  | 'story.render'
  | 'social.agent.backfill'
  | 'social.agent.settings'
  | 'account_center.account.add'
  | 'account_center.account.remove'
  | 'account_center.reply'
  | 'account_center.hide'
  | 'account_center.settings'
  | 'reels.music.save'
  | 'reels.music.remove'
  | 'news.reel_video.bind'
  | 'social.schedule.create'
  | 'social.schedule.update'
  | 'ai_studio.job.rename'
  | 'ai_studio.job.delete'
  | 'ai_studio.job.retry'
  | 'ai_studio.job.share'

export interface SocialAuditEntry {
  actorId: string
  actorType?: 'HUMAN' | 'SYSTEM'
  action: SocialAuditAction
  entityType: 'socialAccount' | 'socialConfig' | 'socialOAuth' | 'socialAutomationRule' | 'socialAutomationJob' | 'news' | 'socialComment' | 'socialConversation' | 'mediaProject' | 'storyProject' | 'editProject' | 'adProject' | 'listProject' | 'accountCenter' | 'reelMusic' | 'aiStudioJob'
  entityId: string
  before?: Record<string, unknown> | null
  after?: Record<string, unknown> | null
  meta?: Record<string, unknown> | null
}

export { REDACTED, redactSecrets } from '../redact'
import { redactSecrets } from '../redact'

export function buildSocialAuditRecord(entry: SocialAuditEntry, now = Date.now()): Record<string, unknown> {
  return {
    actorType: entry.actorType ?? 'HUMAN',
    actorId: entry.actorId,
    actorLabel: entry.actorId,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    before: entry.before ? redactSecrets(entry.before) : null,
    after: entry.after ? redactSecrets(entry.after) : null,
    meta: entry.meta ? redactSecrets(entry.meta) : null,
    createdAt: now,
  }
}

export async function writeSocialAudit(entry: SocialAuditEntry): Promise<void> {
  try {
    await getAdminFirestore().collection(Collections.CMS_AUDIT_LOGS).add(buildSocialAuditRecord(entry))
  } catch (err) {
    console.warn(
      `[social-audit] write failed action=${entry.action}:`,
      err instanceof Error ? err.name : 'error',
    )
  }
}
