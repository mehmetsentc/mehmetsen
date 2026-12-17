import { NextResponse } from 'next/server'
import { COST_FREEZE_ENABLED } from '@/lib/costFreeze'
import { isDraining } from '@/lib/jobs/drain'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const revalidate = 0

/**
 * /api/health — Uptime & deploy-state probe
 *
 * Yanıt: HTTP 200 + JSON { status, time, version, region }
 *
 * Vercel / UptimeRobot / Better Stack / Pingdom monitor'leri için sabit endpoint.
 * Hiç dış servise dokunmaz, idempotent. Node runtime: kapanış durumu sunucu sürecindedir.
 *
 * Sunucu kapanırken (drain) yalnız kapsayıcının kendi yoklaması (localhost) 503 alır;
 * böylece yönlendirici ona ziyaretçi göndermeyi bırakır, dış izleme yanlış alarm vermez.
 *
 * Canlı commit: Coolify her yayında SOURCE_COMMIT yazar. GIT_SHA elle girilmiş
 * sabit bir değer olabildiği için yalnız SOURCE_COMMIT yoksa okunur.
 */
function commitSha(value: string | undefined): string | null {
  const v = value?.trim() ?? ''
  return /^[0-9a-f]{7,40}$/i.test(v) ? v.slice(0, 7) : null
}

function closing(request: Request): boolean {
  return isDraining() && /^(localhost|127\.0\.0\.1)(:|$)/.test(request.headers.get('host') ?? '')
}

export function GET(request: Request) {
  if (closing(request)) {
    return NextResponse.json({ status: 'draining' }, { status: 503, headers: { 'Cache-Control': 'no-store, max-age=0' } })
  }
  const sha =
    commitSha(process.env.SOURCE_COMMIT) ||
    process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ||
    process.env.GIT_SHA?.slice(0, 7) ||
    'dev'

  const env =
    process.env.VERCEL_ENV ||
    (process.env.NODE_ENV === 'production' ? 'production' : 'development')

  const region = process.env.VERCEL_REGION || 'local'

  return NextResponse.json(
    {
      status: COST_FREEZE_ENABLED ? 'maintenance' : 'ok',
      frozen: COST_FREEZE_ENABLED,
      service: 'nahaber',
      time: new Date().toISOString(),
      version: sha,
      env,
      region,
    },
    {
      status: 200,
      headers: {
        // No CDN caching — monitoring needs fresh hit
        'Cache-Control': 'no-store, max-age=0',
      },
    }
  )
}

export function HEAD(request: Request) {
  return new Response(null, {
    status: closing(request) ? 503 : 200,
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  })
}
