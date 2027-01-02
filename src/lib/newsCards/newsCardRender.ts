import 'server-only'

/**
 * Haber kart şablonları — sunucu çizimi (@napi-rs/canvas → JPEG). Tasarım newsCardDraw'dadır.
 * Boyut: 4:5 (1080×1350), 9:16 (1080×1920), 1:1 (1080×1080). İmza: NaHaber / imzasız / özel.
 */
import { createCanvas, loadImage, type Image } from '@napi-rs/canvas'
import { ensureAdFonts } from '@/lib/adStudio/adText'
import { cardFrames, type CardSignature, type NewsCardContent, type NewsCardTemplate } from './newsCardModel'
import { CARD_WITH_PHOTO, cardDims, drawNewsCard, type CardAspect, type CardCtx, type CardPalette, type TextBox } from './newsCardDraw'

export { CARD_THEMES, cardDims, themeForCategory, type CardAspect } from './newsCardDraw'

async function loadPhoto(url: string | null): Promise<Image | null> {
  if (!url) return null
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) })
    if (!res.ok) return null
    const b = Buffer.from(await res.arrayBuffer())
    if (b.byteLength > 15 * 1024 * 1024) return null
    return await loadImage(b)
  } catch {
    return null
  }
}

export type RenderedCard = { jpeg: Buffer; width: number; height: number; boxes: TextBox[] }
type RenderOpts = { aspect?: CardAspect; colors?: CardPalette; signature?: CardSignature; root?: string }

/** Kareler, ölçüleri ve yazı kutuları. `photoMissing`: haberin görseli istendi ama indirilemedi. */
export async function renderNewsCardSet(t: NewsCardTemplate, c: NewsCardContent, opts: RenderOpts = {}): Promise<{ cards: RenderedCard[]; photoMissing: boolean }> {
  ensureAdFonts(opts.root ?? process.cwd())
  const aspect = opts.aspect ?? '4:5'
  const [width, height] = cardDims(aspect)
  const wants = CARD_WITH_PHOTO.has(t) && !!c.imageUrl
  const photo = wants ? await loadPhoto(c.imageUrl) : null
  const cards: RenderedCard[] = []
  for (let i = 0; i < cardFrames(t, c); i++) {
    const canvas = createCanvas(width, height)
    const boxes = drawNewsCard(canvas.getContext('2d') as unknown as CardCtx, t, c, i, { aspect, photo: photo as never, colors: opts.colors, signature: opts.signature })
    cards.push({ jpeg: await canvas.encode('jpeg', 90), width, height, boxes })
  }
  return { cards, photoMissing: wants && !photo }
}

export async function renderNewsCards(t: NewsCardTemplate, c: NewsCardContent, opts: RenderOpts = {}): Promise<Buffer[]> {
  return (await renderNewsCardSet(t, c, opts)).cards.map((x) => x.jpeg)
}
