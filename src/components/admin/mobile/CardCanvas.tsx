'use client'

/**
 * Kartın telefondaki canlı çizimi. Sunucunun JPEG çiziminde kullandığı fonksiyon (drawNewsCard) burada da çağrılır;
 * küçük resim ve önizleme, üretilecek kartın kendisidir. Sunucuya istek gitmez.
 */
import { useEffect, useRef, useState } from 'react'
import { CARD_WITH_PHOTO, cardDims, drawNewsCard, type CardAspect, type CardCtx, type TextBox } from '@/lib/newsCards/newsCardDraw'
import type { NewsCardContent, NewsCardTemplate } from '@/lib/newsCards/newsCardModel'
import { cn } from '@/lib/utils'

/** Sunucudaki aile adları, aynı yazı tipi dosyaları */
const FONTS: Array<[string, string]> = [
  ['NaHaberInterXB', '/fonts/Inter-ExtraBold.ttf'],
  ['NaHaberInterMD', '/fonts/Inter-Medium.ttf'],
  ['AdBebasNeue', '/fonts/presets/BebasNeue-Regular.ttf'],
  ['AdPlayfairItalic', '/fonts/presets/PlayfairDisplay-Italic.ttf'],
]
let fonts: Promise<unknown> | null = null
const loadFonts = () => (fonts ??= Promise.all(FONTS.map(async ([family, url]) => {
  try {
    document.fonts.add(await new FontFace(family, `url(${url})`).load())
  } catch {
    fonts = null // sonraki çizim yeniden dener
  }
})))

const photos = new Map<string, Promise<HTMLImageElement | null>>()
function loadPhoto(url: string): Promise<HTMLImageElement | null> {
  const ready = photos.get(url)
  if (ready) return ready
  const next = new Promise<HTMLImageElement | null>((done) => {
    const img = new Image()
    img.onload = () => done(img)
    img.onerror = () => {
      photos.delete(url)
      done(null)
    }
    img.src = url
  })
  photos.set(url, next)
  return next
}

export function CardCanvas({ tpl, content, aspect, frame = 0, width = 540, label, className, onDrawn }: { tpl: NewsCardTemplate; content: NewsCardContent; aspect: CardAspect; frame?: number; /** Çizim genişliği, piksel */ width?: number; label?: string; className?: string; /** Yazı kutuları (1080 genişlik) ve görselin yüklenip yüklenmediği */ onDrawn?: (d: { boxes: TextBox[]; photo: { w: number; h: number } | null }) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const told = useRef(onDrawn)
  told.current = onDrawn
  const [lost, setLost] = useState(false)
  const [W, H] = cardDims(aspect)
  useEffect(() => {
    let alive = true
    const wants = CARD_WITH_PHOTO.has(tpl) && !!content.imageUrl
    void Promise.all([loadFonts(), wants ? loadPhoto(content.imageUrl!) : null]).then(([, photo]) => {
      const ctx = ref.current?.getContext('2d')
      if (!alive || !ctx) return
      ctx.setTransform(width / W, 0, 0, width / W, 0, 0)
      const boxes = drawNewsCard(ctx as CardCtx, tpl, content, frame, { aspect, photo })
      setLost(wants && !photo)
      told.current?.({ boxes, photo: photo ? { w: photo.width, h: photo.height } : null })
    })
    return () => {
      alive = false
    }
  }, [tpl, content, aspect, frame, width, W])
  return (
    <>
      <canvas ref={ref} width={width} height={Math.round((width * H) / W)} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} className={cn('block h-auto w-full', className)} />
      {lost ? <span className="absolute inset-x-2 top-2 rounded bg-black/75 px-2 py-1 text-[12px] text-white">Haberin görseli yüklenemedi</span> : null}
    </>
  )
}
