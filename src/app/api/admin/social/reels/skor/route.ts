/**
 * GET  /api/admin/social/reels/skor?date=YYYY-MM-DD&range=day|week → futbol maçları (lige göre) + altı skor şablonu.
 * POST /api/admin/social/reels/skor { template, leagueId, date, range, matchIds[], title?, roundLabel?, music?, cover?, voice?, personaId?, signature? }
 *      → toplu skor videosu (reelDigests kaydı; paylaşım /reels/digest/share ile, hesap seçerek ve onayla).
 */
import { json, readJsonBody, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { parseVideoSignature } from '@/lib/reels/digestService'
import { buildScoreVideo, isYmd, listScoreMatches } from '@/lib/reels/scoreVideoService'
import { SCORE_TEMPLATES, isScoreTemplate } from '@/lib/skor/scoreVideo'
import { turkeyYmd } from '@/lib/skor/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

const rangeOf = (v: unknown): 'day' | 'week' => (v === 'week' ? 'week' : 'day')

export async function GET(request: Request) {
  const auth = await requireAccountManager(request, { mutation: false })
  if ('response' in auth) return auth.response
  const q = new URL(request.url).searchParams
  const date = isYmd(q.get('date')) ? q.get('date')! : turkeyYmd()
  const range = rangeOf(q.get('range'))
  const leagues = await listScoreMatches(date, range).catch(() => [])
  return json({ date, range, leagues, templates: SCORE_TEMPLATES })
}

export async function POST(request: Request) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const b = await readJsonBody(request)
  const s = (v: unknown) => (typeof v === 'string' ? v : null)
  if (!isScoreTemplate(b.template)) return json({ error: 'Şablon seçin' }, 400)
  if (!isYmd(b.date) || typeof b.leagueId !== 'string') return json({ error: 'Tarih ve lig seçin' }, 400)
  const matchIds = Array.isArray(b.matchIds) ? b.matchIds.filter((x): x is string => typeof x === 'string').slice(0, 40) : []
  try {
    const digest = await buildScoreVideo({
      template: b.template,
      leagueId: b.leagueId,
      dateYmd: b.date,
      range: rangeOf(b.range),
      matchIds,
      title: s(b.title),
      roundLabel: s(b.roundLabel),
      music: s(b.music),
      cover: s(b.cover),
      voice: b.voice !== false,
      personaId: s(b.personaId),
      signature: parseVideoSignature(b.signature),
      actorUid: auth.ctx.uid,
    })
    return json({ digest })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[reels] skor video failed', message)
    const quota = err instanceof Error && err.name === 'TtsQuotaError'
    const user = message.startsWith('skor: ') || (err instanceof Error && err.name === 'MusicChoiceError')
    return json({ error: user ? message.replace(/^skor: /, '') : message, ...(quota ? { code: 'tts_free_tier_reached' } : {}) }, quota ? 429 : user ? 400 : 500)
  }
}
