/**
 * Kiralık ekran kartının (Vast.ai) siteye bağlandığı tek uç. Kart dışarı bağlanır; kartta açık kapı yoktur.
 * Kimlik: Authorization: Bearer <kiralamada üretilen belirteç> + X-Card (tür) + X-Rent (kiralama numarası).
 *   { action: 'code' }                                   → { program }
 *   { action: 'beat', ready?, stage?, job?, progress? }  → { exit }
 *   { action: 'claim' }                                  → { job | null, exit }
 *   { action: 'done', id, seconds } · { action: 'fail', id, error } · { action: 'log', text }
 */
import { NextResponse } from 'next/server'
import { cardBeat, cardProgram, claimCardJob, completeCardJob, failCardJob, saveCardLog, verifyCard } from '@/lib/aiStudio/card'
import { isCardKind, isCardOn } from '@/lib/aiStudio/cardRules'
import { isAiJobId } from '@/lib/aiStudio/model'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

const out = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(request: Request) {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? null
  const kind = request.headers.get('x-card')
  const auth = isCardKind(kind) ? await verifyCard(token, kind, request.headers.get('x-rent')) : null
  if (!auth) return out({ error: 'unauthorized', exit: true }, 401)
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  if (body.action === 'log') {
    await saveCardLog(auth, typeof body.text === 'string' ? body.text : '')
    return out({ ok: true })
  }
  if (!isCardOn(auth.state)) return out({ exit: true, job: null })
  if (body.action === 'code') {
    const program = await cardProgram()
    return program ? out({ program }) : out({ error: 'program yok' }, 500)
  }
  if (body.action === 'beat') return out(await cardBeat(auth, body))
  if (body.action === 'claim') return out(await claimCardJob(auth))
  if (!isAiJobId(body.id)) return out({ error: 'bad id' }, 400)
  if (body.action === 'done') await completeCardJob(auth, body.id, Number(body.seconds))
  else if (body.action === 'fail') await failCardJob(auth, body.id, body.error === 'OUT_OF_MEMORY' ? 'Kartın belleği bu işe yetmedi.' : 'Kartta üretim tamamlanamadı; yeniden deneyin.')
  else return out({ error: 'unknown action' }, 400)
  return out({ ok: true })
}
