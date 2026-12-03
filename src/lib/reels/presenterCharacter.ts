/**
 * SUNUCU KARAKTER (3 Ara 2026) — Karakter Stüdyosu'nda onaylanmış bir karakter haber videosunda
 * sunucu olur: sağ altta, yazı bloğunun hemen üstünde durur; konuşurken sesin düzeyine göre hafifçe
 * zıplar, eğilir, nefes alır. Ücretsiz (yapay zekâ videosu yok); ağız hareketi yok.
 */
import type { Image, SKRSContext2D } from '@napi-rs/canvas'
import { REEL_W } from './timeline'

const span = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / Math.max(0.001, b - a)))

export function drawPresenterCharacter(
  ctx: SKRSContext2D,
  img: Image,
  o: { t: number; level: number; footY: number; enter: number; exit: number },
): void {
  const inK = span(o.t, o.enter, o.enter + 0.45)
  const outK = 1 - span(o.t, o.exit - 0.35, o.exit)
  const k = Math.min(inK, outK)
  if (k <= 0) return
  // en fazla 520 px boy, 420 px en; oran korunur
  const H = Math.min(520, Math.max(260, o.footY - 360))
  const W = Math.min(420, (img.width / img.height) * H)
  const h = (img.height / img.width) * W
  const ease = 1 - (1 - inK) ** 3
  const x = REEL_W - W - 28 + (1 - ease) * (W + 60)
  const breathe = Math.sin(o.t * 2.1) * 0.012
  const bounce = o.level * 14
  const tilt = (Math.sin(o.t * 3.3) * 0.6 + o.level * Math.sin(o.t * 7.7) * 1.6) * (Math.PI / 180)
  ctx.save()
  ctx.globalAlpha *= k
  // ayak hizasında yumuşak gölge
  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  ctx.beginPath()
  ctx.ellipse(x + W / 2, o.footY - 4, W * 0.32, 14, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.translate(x + W / 2, o.footY)
  ctx.rotate(tilt)
  ctx.scale(1 + breathe, 1 + breathe + o.level * 0.015)
  ctx.drawImage(img, -W / 2, -h - bounce, W, h)
  ctx.restore()
}
