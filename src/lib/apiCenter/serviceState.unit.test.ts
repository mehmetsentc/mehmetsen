import { describe, expect, it } from 'vitest'
import { serviceState, stateIn, type StateInput } from './serviceState'
import { looksSensitive } from './privacy'
import { providerFacts, RETIRED_PROVIDERS, SECTIONS, UNUSABLE_MODELS, UNUSABLE_PROVIDERS, VIDEO_MATRIX } from './providerCatalog'
import { catalogProvider, TTS_CATALOG } from './catalog'

const ok: StateInput = { installed: true, hasKey: true, keyInvalid: false, keyExpired: false, enabled: true, verified: true, lastStatus: 'OK', circuitOpen: false, freeStatuses: ['FREE_QUOTA'], allowances: [{ verified: true, exhausted: false, expired: false, money: false }], paidApproved: false }
const state = (o: Partial<StateInput>) => serviceState({ ...ok, ...o })
const quota = (o: Partial<StateInput['allowances'][number]>) => ({ allowances: [{ ...ok.allowances[0]!, ...o }] })

describe('servis durumu', () => {
  it('her durum kendi koşulunda çıkar', () => {
    expect(state({})).toBe('READY_FREE')
    expect(state({ freeStatuses: ['CREDIT'] })).toBe('READY_CREDIT')
    expect(state({ installed: false })).toBe('NOT_REGISTERED')
    expect(state({ hasKey: false })).toBe('KEY_REQUIRED')
    expect(state({ keyInvalid: true })).toBe('FAILED')
    expect(state({ keyExpired: true })).toBe('EXPIRED')
    expect(state({ verified: false, lastStatus: null })).toBe('VERIFICATION_REQUIRED')
    expect(state({ enabled: false })).toBe('DISABLED')
    expect(state({ circuitOpen: true })).toBe('FAILED')
    expect(state(quota({ exhausted: true }))).toBe('LIMIT_REACHED')
    expect(state(quota({ expired: true }))).toBe('EXPIRED')
    expect(state(quota({ verified: false }))).toBe('VERIFICATION_REQUIRED')
    expect(state({ allowances: [] })).toBe('VERIFICATION_REQUIRED')
    expect(state({ freeStatuses: ['PAID'] })).toBe('PAID_APPROVAL_REQUIRED')
    expect(state({ freeStatuses: ['PAID'], paidApproved: true, ...quota({ money: true, exhausted: true }) })).toBe('LIMIT_REACHED')
  })
})

it('ücretsiz hakkı başka işte olan servis, yalnız ücretli modeli olan kategoride hazır görünmez', () => {
  const s = { state: 'READY_FREE' as const, models: [{ operation: 'llm.generate', free: 'FREE_QUOTA' }, { operation: 'video-gen.generate', free: 'PAID' }] }
  expect(stateIn(s, ['llm.generate'])).toBe('READY_FREE')
  expect(stateIn(s, ['video-gen.generate'])).toBe('PAID_APPROVAL_REQUIRED')
  expect(stateIn(s, [])).toBe('READY_FREE')
  expect(stateIn({ ...s, state: 'DISABLED' }, ['video-gen.generate'])).toBe('DISABLED')
})

describe('sağlayıcı kataloğu', () => {
  const facts = providerFacts(catalogProvider)
  it('talimattaki sağlayıcıların hepsi listede, tekrarsız ve adresli', () => {
    const ids = facts.map((f) => f.id)
    expect(new Set(ids).size).toBe(ids.length)
    const names = facts.map((f) => f.name).join('|').toLocaleLowerCase('en')
    for (const n of ['gemini', 'claude', 'openai', 'groq', 'deepseek', 'mistral', 'openrouter', 'cloudflare', 'black forest', 'recraft', 'fal', 'replicate', 'runware', 'runway', 'veo', 'pixverse', 'alibaba', 'luma', 'azure', 'deepgram', 'assemblyai', 'elevenlabs', 'suno', 'tavily', 'firecrawl', 'brave', 'fact check', 'pixabay', 'pexels', 'wikimedia']) expect(names, n).toContain(n)
    for (const f of facts) {
      expect(f.sections.every((s) => SECTIONS.some((x) => x.id === s)), f.id).toBe(true)
      expect(f.after.length, f.id).toBeGreaterThan(3)
      for (const u of [f.signupUrl, f.keyUrl, f.docsUrl, f.pricingUrl]) if (u && !u.startsWith('/')) expect(u, f.id).toMatch(/^https:\/\//)
    }
  })
  it('kaldırılan servislerin hepsi gerçek kayıt; ücretsiz hakkı olan yalnız Pexels ve Alibaba', () => {
    const gone = facts.filter((f) => RETIRED_PROVIDERS.has(f.id))
    expect([...RETIRED_PROVIDERS].filter((id) => !catalogProvider(id) && !gone.some((f) => f.id === id))).toEqual([])
    expect(gone.filter((f) => f.freeKind !== 'PAID').map((f) => f.id).sort()).toEqual(['alibaba-model-studio', 'pexels'])
  })
  it('üretmeyen servis ve modeller gerçek kayıt ve nedeni yazılı', () => {
    for (const [id, why] of UNUSABLE_PROVIDERS) expect([Boolean(catalogProvider(id)), why.length > 10], id).toEqual([true, true])
    for (const id of UNUSABLE_MODELS.keys()) { const [p, m] = id.split(':'); expect(catalogProvider(p!)?.models.some((x) => x.modelId === m), id).toBe(true) }
  })
  it('kategoriler: her ses servisi Seslendirme’de, her model kendi kategorisinde ve yalnız bir kategoride', () => {
    const all = providerFacts(catalogProvider, TTS_CATALOG)
    expect(new Set(all.map((f) => f.id)).size).toBe(all.length)
    for (const c of TTS_CATALOG) expect(all.find((f) => f.id === c.id)?.sections, c.id).toContain('ses')
    const ops = SECTIONS.flatMap((g) => g.operations)
    expect(new Set(ops).size).toBe(ops.length)
    for (const f of all) for (const m of catalogProvider(f.id)?.models ?? []) {
      const g = SECTIONS.find((x) => x.operations.includes(m.operation ?? 'tts.synthesize'))
      expect(g && f.sections.includes(g.id) || UNUSABLE_MODELS.has(`${f.id}:${m.modelId}`), `${f.id}:${m.modelId}`).toBe(true)
    }
  })
  it('video tablosu bilinmeyen fiyatı uydurmaz', () => {
    expect(VIDEO_MATRIX.length).toBeGreaterThan(8)
    expect(VIDEO_MATRIX.every((m) => m.usdPerSecond === null || m.usdPerSecond > 0 || Boolean(m.free))).toBe(true)
  })
})

describe('kişisel veri belirtisi', () => {
  it('kimlik, telefon, e-posta, IBAN ve kart yakalanır; haber metni yakalanmaz', () => {
    for (const t of ['10000000146', 'ara: 0532 111 22 33', 'a@b.com', 'TR33 0006 1005 1978 6457 8413 26', '4242 4242 4242 4242']) expect(looksSensitive(t), t).toBe(true)
    for (const t of ['2027 bütçesi 12.345.678.901 lira oldu', 'Depremde 1.234 bina yıkıldı', '17.08.1999 saat 03.02']) expect(looksSensitive(t), t).toBe(false)
  })
})
