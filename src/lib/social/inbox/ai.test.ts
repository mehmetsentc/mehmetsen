/** AI cevap taslağı: kategori birleştirme, güvensiz çıktı, AI kapalı. Gerçek AI yok. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ result: null as unknown, lanes: [] as string[], inputs: [] as Array<{ messages: Array<{ content: string }>; allowedProviders?: string[]; cohortKey?: string }> }))
vi.mock('@/lib/ai/router/aiRouter', () => ({
  runAI: vi.fn(async (input: { validate: (raw: string) => unknown; messages: Array<{ content: string }>; allowedProviders?: string[]; cohortKey?: string }) => {
    const { getAiUsageContext } = await import('@/lib/ai/usage/context')
    h.lanes.push(String(getAiUsageContext()?.ingestionLane))
    h.inputs.push(input)
    if (h.result === 'off') return { value: null, provider: null, fallback: false }
    return { value: input.validate(JSON.stringify(h.result)), provider: 'gemini', fallback: false }
  }),
}))
vi.mock('../testEnvironment', () => ({ isSocialTestMode: () => false }))

import { draftReply, mergeCategory } from './ai'

const base = { kind: 'comment' as const, platform: 'instagram', newsTitle: 'Antalya’da yeni park', newsUrl: 'https://www.nahaber.com/haber/park', lane: 'manual_editor' as const, maxLength: 2000 }

beforeEach(() => {
  h.lanes = []
  h.inputs = []
  vi.unstubAllEnvs()
})

describe('draftReply', () => {
  it('sıkı kategori kazanır: kural «şikâyet» diyorsa model «teşekkür» dese de kişiye kalır', async () => {
    expect(mergeCategory('complaint', 'thanks')).toBe('complaint')
    expect(mergeCategory('thanks', 'political')).toBe('political')
    expect(mergeCategory('other', 'link_request')).toBe('link_request')
    h.result = { category: 'thanks', needs_human: false, reply: 'Teşekkürler, düzeltme talebinizi ilettik.' }
    const r = await draftReply({ ...base, text: 'Yalan haber, düzeltin' })
    expect(r).toMatchObject({ category: 'complaint', needsHuman: true, reason: 'ok' })
    expect(h.lanes).toEqual(['manual_editor'])
  })

  it('başka siteye link içeren AI metni reddedilir', async () => {
    h.result = { category: 'link_request', needs_human: false, reply: 'Buradan okuyun: https://baska.example/x' }
    const r = await draftReply({ ...base, text: 'link?' })
    expect(r).toMatchObject({ text: null, reason: 'unsafe_output', needsHuman: true })
  })

  it('AI kapalıysa metin yok, kural kategorisi döner; otomatik çalışan crawler kapısından geçer (yorumlar açıkça açıldığında)', async () => {
    vi.stubEnv('SOCIAL_INBOX_AI_COMMENTS', 'all')
    h.result = 'off'
    const r = await draftReply({ ...base, text: 'Teşekkürler', lane: 'automated' })
    expect(r).toMatchObject({ text: null, category: 'thanks', reason: 'ai_off' })
    expect(h.lanes).toEqual(['crawler'])
  })

  // K40 — sunucu tarafı güvenli varsayılanlar
  it('K40: otomatik işçi yorumları varsayılan olarak AI\'ya göndermez', async () => {
    h.result = { category: 'thanks', needs_human: false, reply: 'Teşekkürler' }
    const r = await draftReply({ ...base, text: 'Teşekkürler', lane: 'automated' })
    expect(r).toMatchObject({ text: null, reason: 'ai_policy_blocked', provider: null })
    expect(h.inputs).toHaveLength(0)
  })

  it('K40: DM varsayılan olarak AI\'ya gönderilmez (editör isteğinde bile)', async () => {
    h.result = { category: 'thanks', needs_human: false, reply: 'Teşekkürler' }
    const r = await draftReply({ ...base, kind: 'dm', text: 'Numaram 0532 123 45 67', lane: 'manual_editor' })
    expect(r).toMatchObject({ text: null, reason: 'ai_policy_blocked' })
    expect(h.inputs).toHaveLength(0)
  })

  it('K40: izin verilen çağrıda metin maskelenir ve yalnız izinli sağlayıcılar istenir', async () => {
    h.result = { category: 'question', needs_human: true, reply: 'Teşekkürler, inceliyoruz.' }
    await draftReply({ ...base, text: 'Bana ali@example.com adresinden yazın, tel 0532 123 45 67', lane: 'manual_editor' })
    expect(h.inputs).toHaveLength(1)
    const sent = h.inputs[0]!.messages.map((m) => m.content).join('\n')
    expect(sent).not.toContain('ali@example.com')
    expect(sent).not.toContain('0532 123 45 67')
    expect(h.inputs[0]!.cohortKey).not.toContain('ali@example.com')
    expect(h.inputs[0]!.allowedProviders).toEqual(['gemini'])
  })

  it('K40: DM açıkça açılırsa geçmiş mesajlar da maskelenir', async () => {
    vi.stubEnv('SOCIAL_INBOX_AI_DM', '1')
    h.result = { category: 'question', needs_human: true, reply: 'Teşekkürler.' }
    await draftReply({ ...base, kind: 'dm', text: 'Merhaba', history: [{ direction: 'in', text: 'mailim veli@example.com' }], lane: 'manual_editor' })
    const sent = h.inputs[0]!.messages.map((m) => m.content).join('\n')
    expect(sent).not.toContain('veli@example.com')
  })
})
