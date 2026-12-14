import { describe, expect, it } from 'vitest'
import { allowedInboxProviders, inboxAiDecision, redactForAi } from './aiPolicy'

describe('K40 inbox AI policy — safe defaults', () => {
  it('blocks DMs by default (manual and automated)', () => {
    expect(inboxAiDecision('dm', 'manual_editor', {})).toEqual({ allowed: false, reason: 'dm_disabled' })
    expect(inboxAiDecision('dm', 'automated', {})).toEqual({ allowed: false, reason: 'dm_disabled' })
  })

  it('allows DMs only with explicit opt-in', () => {
    expect(inboxAiDecision('dm', 'manual_editor', { SOCIAL_INBOX_AI_DM: '1' })).toEqual({ allowed: true, providers: ['gemini'] })
    expect(inboxAiDecision('dm', 'manual_editor', { SOCIAL_INBOX_AI_DM: 'true' }).allowed).toBe(false)
  })

  it('comments: manual editor drafts allowed, background worker blocked by default', () => {
    expect(inboxAiDecision('comment', 'manual_editor', {})).toEqual({ allowed: true, providers: ['gemini'] })
    expect(inboxAiDecision('comment', 'automated', {})).toEqual({ allowed: false, reason: 'automated_comments_disabled' })
    expect(inboxAiDecision('comment', 'automated', { SOCIAL_INBOX_AI_COMMENTS: 'all' }).allowed).toBe(true)
    expect(inboxAiDecision('comment', 'manual_editor', { SOCIAL_INBOX_AI_COMMENTS: 'off' })).toEqual({ allowed: false, reason: 'comments_disabled' })
  })

  it('provider allowlist defaults to gemini and ignores unknown names', () => {
    expect(allowedInboxProviders({})).toEqual(['gemini'])
    expect(allowedInboxProviders({ SOCIAL_INBOX_AI_PROVIDERS: 'Groq, evil, gemini,groq' })).toEqual(['groq', 'gemini'])
    expect(inboxAiDecision('comment', 'manual_editor', { SOCIAL_INBOX_AI_PROVIDERS: 'nope' })).toEqual({ allowed: false, reason: 'no_allowed_provider' })
  })
})

describe('K40 redaction', () => {
  it('masks contact data, ids, payment numbers, links and handles', () => {
    const raw =
      'Bana ali.veli@example.com veya 0532 123 45 67 ile ulaşın. TC 12345678901, IBAN TR33 0006 1005 1978 6457 8413 26, kart 4111 1111 1111 1111, https://evil.example/x @birisi'
    const { text, redactions } = redactForAi(raw)
    expect(text).not.toContain('ali.veli@example.com')
    expect(text).not.toContain('0532 123 45 67')
    expect(text).not.toContain('12345678901')
    expect(text).not.toContain('TR33')
    expect(text).not.toContain('4111 1111 1111 1111')
    expect(text).not.toContain('evil.example')
    expect(text).not.toContain('@birisi')
    expect(redactions).toBeGreaterThanOrEqual(7)
  })

  it('keeps ordinary comment text intact', () => {
    const raw = 'Haber çok güzel olmuş, 2026 seçimleri hakkında daha fazla bilgi var mı?'
    expect(redactForAi(raw)).toEqual({ text: raw, redactions: 0 })
  })
})
