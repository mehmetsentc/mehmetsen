import { promises as fs } from 'node:fs'
import path from 'node:path'
import { createCanvas } from '@napi-rs/canvas'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { drawBrandWatermark } from '@/lib/reels/montageLayouts'
import { watermarkLayer } from '@/lib/reels/originalOverlay'
import { REEL_TEMPLATES } from '@/lib/reels/reelTemplates'
import { loadBrand } from '@/lib/reels/reelTheme'

/** Kullanıcı kararı 1 Oca 2027: hikâye, reels ve gönderi filigransız paylaşılır. */
describe('filigransız paylaşım', () => {
  beforeEach(() => vi.stubEnv('PUBLIC_SITE_OPEN', '0'))
  afterEach(() => vi.unstubAllEnvs())

  it('video çizimi varsayılan ve imzasız kipte hiçbir ad basmaz', async () => {
    expect(watermarkLayer(1080, 1920)).toBeNull()
    expect(watermarkLayer(1080, 1920, { mode: 'nahaber' })).toBeNull()
    expect(watermarkLayer(1080, 1920, { mode: 'none' })).toBeNull()
    const c = createCanvas(1080, 1920)
    const ctx = c.getContext('2d')
    drawBrandWatermark(ctx, 5, 10, await loadBrand(process.cwd()))
    expect(ctx.getImageData(0, 0, 1080, 1920).data.some((v) => v !== 0)).toBe(false)
  })

  it('yayın uyarlayıcıları dosyayı değiştirmeden gönderir', async () => {
    for (const f of ['instagram', 'facebook', 'threads', 'reelAdapters', 'youtubeShorts', 'tiktokPublish']) {
      expect(await fs.readFile(path.join(__dirname, `${f}.ts`), 'utf8')).not.toMatch(/withAccountMark|accountWatermark/)
    }
  })

  it('şablon açıklamaları filigran vaat etmez', () => {
    for (const t of REEL_TEMPLATES) expect(`${t.label} ${t.description}`).not.toMatch(/filigran/i)
  })
})
