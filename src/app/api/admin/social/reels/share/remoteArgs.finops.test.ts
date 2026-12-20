import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// FinOps 13 Dec 2026: the prepare job is always offered to the Railway reel worker,
// with the signature / language / template the editor picked.
describe('reels/share prepare → Railway reel worker', () => {
  const src = readFileSync('src/app/api/admin/social/reels/share/route.ts', 'utf8')
  const handlers = readFileSync('src/lib/reels/reelJobHandlers.ts', 'utf8')

  it('no longer keeps signed / translated / templated reels on Vercel', () => {
    expect(src).not.toContain('sigTag.length || lang || style ? {} :')
    expect(src).toMatch(/remote: \{\s*handler: 'reels\.prepare'/)
    expect(src).toContain('...(sigTag.length ? { signature } : {})')
    expect(src).toContain('...(lang ? { lang } : {})')
    expect(src).toContain('...(style ? { style } : {})')
  })

  it('the worker handler reads the same three options', () => {
    const block = handlers.slice(handlers.indexOf("'reels.prepare'"), handlers.indexOf("'reels.buildAndRecord'"))
    expect(block).toContain('parseVideoSignature(a.signature)')
    expect(block).toContain('a.lang')
    expect(block).toContain('template: style')
  })

  it('the approved narration text reaches the worker and the publish step unchanged', () => {
    expect(src).toContain('...(voiceText ? { voiceText } : {}) },')
    expect(src.match(/reelVoiceText: voiceText/g)).toHaveLength(2)
    const block = handlers.slice(handlers.indexOf("'reels.prepare'"), handlers.indexOf("'reels.buildAndRecord'"))
    expect(block).toContain('str(a.voiceText)')
    expect(block).toContain('...(voiceText ? { voiceText } : {})')
  })
})
