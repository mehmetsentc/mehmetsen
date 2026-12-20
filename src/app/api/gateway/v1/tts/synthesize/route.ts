import { synthesize, synthesizeSchema } from '@/lib/apiCenter/gateway'
import { withService } from '@/lib/apiCenter/http'
import { ApiCenterError, type ApiEnvironment } from '@/lib/apiCenter/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

export async function POST(request: Request) {
  return withService(request, '/api/gateway/v1/tts/synthesize', async (service, body) => {
    let json: unknown
    try {
      json = JSON.parse(body)
    } catch {
      throw new ApiCenterError('INVALID_REQUEST', 400, 'Geçersiz JSON.')
    }
    const parsed = synthesizeSchema.safeParse(json)
    if (!parsed.success) {
      throw new ApiCenterError('INVALID_REQUEST', 400, 'Geçersiz istek.', { fields: parsed.error.issues.map((i) => i.path.join('.') || i.message).slice(0, 10) })
    }
    return synthesize(parsed.data, { id: service.id, environment: service.environment as ApiEnvironment, service, isTest: false })
  })
}
