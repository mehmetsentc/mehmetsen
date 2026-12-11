import { existsSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { REEL_TEMPLATES } from './reelTemplates'
import { templatePreviewUrl } from './templateGallery'

describe('ŞABLON ÖNİZLEME', () => {
  it('her şablonun stüdyoda gösterilen gerçek örnek karesi var', () => {
    for (const t of REEL_TEMPLATES) {
      const f = path.join(process.cwd(), 'public', templatePreviewUrl(t.id).split('?')[0]!)
      expect(existsSync(f), `${t.id} önizlemesi yok: ${f}`).toBe(true)
      expect(statSync(f).size).toBeLessThan(120_000)
    }
  })
})
