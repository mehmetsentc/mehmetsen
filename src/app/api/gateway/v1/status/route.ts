import { apiCenterFlags } from '@/lib/apiCenter/flags'
import { withService } from '@/lib/apiCenter/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Servis kendi yetkisini görür. Anahtar, hesap veya başka servis bilgisi dönmez. */
export async function GET(request: Request) {
  return withService(request, '/api/gateway/v1/status', async (s) => {
    const f = apiCenterFlags()
    return {
      service: s.name, environment: s.environment, ttsEnabled: f.API_GATEWAY_ENABLED && f.API_GATEWAY_TTS_ENABLED, autoRouting: f.API_AUTO_ROUTING_ENABLED,
      scopes: { categories: s.allowedCategories, providers: s.allowedProviders, models: s.allowedModels, operations: s.allowedOperations },
    }
  })
}
