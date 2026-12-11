/** TikTok webhook signature / payload parsing, token revoke and the sandbox (test-mode) gates (no network, no Firestore). */
import { createHmac } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))

import { contentId, contentReason, parseTikTokSignatureHeader, parseTikTokWebhookBody, verifyTikTokSignature, TIKTOK_WEBHOOK_MAX_AGE_SEC } from './tiktokWebhookAuth'
import { revokeTikTokAccess } from './accounts/connect/tiktokOAuth'
import { testAllowedAccountIds, testConnectPlatforms } from './testEnvironment'
import { TIKTOK_API_BASE } from './graphConfig'

const SECRET = 'client-secret-xyz'
const NOW = 1_765_000_000
const sign = (body: string, t = NOW, secret = SECRET) => `t=${t},s=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`

const body = JSON.stringify({
  client_key: 'sbawtestkey123',
  event: 'post.publish.failed',
  create_time: NOW,
  user_openid: 'act.example_open-id',
  content: JSON.stringify({ publish_id: 'v_pub_url~v2.123456', reason: 'file_format_check_failed', publish_type: 'DIRECT_PUBLISH' }),
})

describe('TikTok webhook signature', () => {
  it('accepts a correctly signed body', () => {
    expect(verifyTikTokSignature(body, sign(body), SECRET, NOW)).toEqual({ ok: true, timestamp: NOW })
  })
  it('accepts the parts in any order', () => {
    const [t, s] = sign(body).split(',')
    expect(verifyTikTokSignature(body, `${s}, ${t}`, SECRET, NOW).ok).toBe(true)
  })
  it('refuses a missing / malformed header', () => {
    expect(verifyTikTokSignature(body, null, SECRET, NOW)).toEqual({ ok: false, reason: 'missing' })
    expect(verifyTikTokSignature(body, 't=abc,s=zz', SECRET, NOW)).toEqual({ ok: false, reason: 'malformed' })
    expect(parseTikTokSignatureHeader('sha256=deadbeef')).toBeNull()
  })
  it('refuses a tampered body, wrong secret and a signature over another timestamp', () => {
    expect(verifyTikTokSignature(body.replace('failed', 'complete'), sign(body), SECRET, NOW)).toEqual({ ok: false, reason: 'mismatch' })
    expect(verifyTikTokSignature(body, sign(body, NOW, 'other'), SECRET, NOW)).toEqual({ ok: false, reason: 'mismatch' })
    const forged = sign(body).replace(`t=${NOW}`, `t=${NOW + 1}`)
    expect(verifyTikTokSignature(body, forged, SECRET, NOW)).toEqual({ ok: false, reason: 'mismatch' })
  })
  it('refuses stale and future timestamps but accepts retries inside the 72 h window', () => {
    const old = NOW - TIKTOK_WEBHOOK_MAX_AGE_SEC - 10
    expect(verifyTikTokSignature(body, sign(body, old), SECRET, NOW)).toEqual({ ok: false, reason: 'stale' })
    expect(verifyTikTokSignature(body, sign(body, NOW + 3600), SECRET, NOW)).toEqual({ ok: false, reason: 'future' })
    expect(verifyTikTokSignature(body, sign(body, NOW - 70 * 3600), SECRET, NOW).ok).toBe(true)
  })
})

describe('TikTok webhook body', () => {
  it('parses the envelope and the serialised content', () => {
    const ev = parseTikTokWebhookBody(body)!
    expect(ev.event).toBe('post.publish.failed')
    expect(ev.clientKey).toBe('sbawtestkey123')
    expect(ev.openId).toBe('act.example_open-id')
    expect(contentId(ev.content, 'publish_id')).toBe('v_pub_url~v2.123456')
    expect(contentReason(ev.content)).toBe('file_format_check_failed')
  })
  it('reads numeric reasons (authorization.removed)', () => {
    const ev = parseTikTokWebhookBody(JSON.stringify({ client_key: 'k', event: 'authorization.removed', create_time: NOW, user_openid: 'openid_123', content: '{"reason": 1}' }))!
    expect(contentReason(ev.content)).toBe('1')
  })
  it('rejects junk and never throws on bad content', () => {
    expect(parseTikTokWebhookBody('not json')).toBeNull()
    expect(parseTikTokWebhookBody(JSON.stringify({ event: 'x' }))).toBeNull()
    expect(parseTikTokWebhookBody(JSON.stringify({ client_key: 'k', event: 'DROP TABLE' }))).toBeNull()
    const ev = parseTikTokWebhookBody(JSON.stringify({ client_key: 'k', event: 'video.publish.completed', content: '{broken' }))!
    expect(ev.content).toEqual({})
    expect(contentId({ publish_id: '<script>' }, 'publish_id')).toBeNull()
  })
})

describe('TikTok revoke', () => {
  const creds = { appId: 'sbawtestkey123', appSecret: SECRET }
  const tokenOk = { access_token: 'act.new', expires_in: 86400, refresh_token: 'rft.new', refresh_expires_in: 1000, open_id: 'openid_123', scope: 'user.info.basic' }

  it('mints an access token, then revokes it (form body, access token — never the refresh token)', async () => {
    const calls: Array<{ url: string; body: string }> = []
    const f = vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, body: String(init.body) })
      return new Response(JSON.stringify(url.endsWith('/oauth/token/') ? tokenOk : {}), { status: 200 })
    }) as unknown as typeof fetch
    expect(await revokeTikTokAccess(creds, 'rft.stored', f)).toBe('revoked')
    expect(calls[1].url).toBe(`${TIKTOK_API_BASE}/oauth/revoke/`)
    const p = new URLSearchParams(calls[1].body)
    expect(p.get('token')).toBe('act.new')
    expect(p.get('client_key')).toBe('sbawtestkey123')
  })
  it('a rejected refresh token means nothing is left to revoke', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 })) as unknown as typeof fetch
    expect(await revokeTikTokAccess(creds, 'rft.stored', f)).toBe('already_invalid')
  })
  it('a failing revoke call is reported, not thrown', async () => {
    const f = vi.fn(async (url: string) =>
      url.endsWith('/oauth/token/') ? new Response(JSON.stringify(tokenOk), { status: 200 }) : new Response(JSON.stringify({ error: 'invalid_request' }), { status: 400 }),
    ) as unknown as typeof fetch
    expect(await revokeTikTokAccess(creds, 'rft.stored', f)).toBe('failed')
  })
})

describe('TikTok sandbox (test mode) gates', () => {
  it('accepts exact TikTok account ids in SOCIAL_TEST_ALLOWED_ACCOUNT_IDS', () => {
    const ids = testAllowedAccountIds({ SOCIAL_TEST_ALLOWED_ACCOUNT_IDS: 'tiktok_-000abcDEF_123, facebook_123456, tiktok_*, tiktok_x' })
    expect([...ids].sort()).toEqual(['facebook_123456', 'tiktok_-000abcDEF_123'])
  })
  it('allows TikTok in SOCIAL_TEST_CONNECT_PLATFORMS', () => {
    expect(testConnectPlatforms({ SOCIAL_TEST_CONNECT_PLATFORMS: 'tiktok,instagram' })).toEqual(['tiktok', 'instagram'])
  })
})
