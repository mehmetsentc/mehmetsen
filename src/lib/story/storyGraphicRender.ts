import 'server-only'

/**
 * BİLGİ GRAFİĞİ — hareketli grafik sahnesinin kareleri (canvas, ücretsiz). Animasyon ~1,8 sn
 * (soru ara sahnesi 3 sn) çizilir; sahnenin geri kalanında son kare tutulur (graphicSegmentArgs).
 * Altyazı, etiket ve seri bandı her sahnedeki gibi üstte ayrıca gelir.
 */
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { createCanvas } from '@napi-rs/canvas'
import { FPS } from './storyProject'
import { drawGraphic, graphicAnimSeconds, setGraphicFonts, type Ctx, type GraphicDraw } from './storyGraphicDraw'
import { ensureStoryFonts, FONT_CAP, FONT_NOTE } from './storyOverlay'

/** Sahnenin grafik karelerini yazar; ffmpeg giriş deseni döner. */
export async function renderGraphicFrames(o: GraphicDraw & { dir: string; index: number; root?: string }): Promise<string> {
  ensureStoryFonts(o.root ?? process.cwd())
  setGraphicFonts({ cap: FONT_CAP, note: FONT_NOTE })
  const canvas = createCanvas(o.frame.w, o.frame.h)
  const ctx = canvas.getContext('2d') as unknown as Ctx
  const n = Math.round(graphicAnimSeconds(o.graphic) * FPS)
  const base = path.join(o.dir, `g${o.index}_`)
  for (let f = 0; f <= n; f++) {
    ctx.save()
    drawGraphic(ctx, o, f / FPS)
    ctx.restore()
    await fs.writeFile(`${base}${String(f).padStart(3, '0')}.jpg`, await canvas.encode('jpeg', 90))
  }
  return `${base}%03d.jpg`
}
