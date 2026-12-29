/** GET /api/reels/sfx/<ad>: Kurgu'nun kendi ses efektleri (dinleme ve önizleme). Herkese açık; yalnız bilinen adlar verilir. */
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { SFX } from '@/lib/edit/editProject'

export const runtime = 'nodejs'

export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }) {
  const { name } = await ctx.params
  if (!(SFX as readonly string[]).includes(name)) return new Response('not found', { status: 404 })
  const buf = await fs.readFile(path.join(process.cwd(), 'src/lib/reels/assets/audio/broadcast', `${name}.wav`)).catch(() => null)
  if (!buf) return new Response('not found', { status: 404 })
  return new Response(new Uint8Array(buf), { headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'public, max-age=86400' } })
}
