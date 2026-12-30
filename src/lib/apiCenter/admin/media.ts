import 'server-only'
import { inArray } from 'drizzle-orm'
import { getDb } from '@/db'
import { apiProviders } from '@/db/schema/apiCenter'
import { catalogProvider } from '../catalog'
import { isGatewayMediaEnabled, isMeteringEnabled } from '../flags'
import { clearEngineStatus, engineStatus, mediaEnvironment } from '../media'
import { MEDIA_GUIDE } from '../mediaCatalog'
import { UNUSABLE_PROVIDERS } from '../providerCatalog'
import { radarReport, runRadar } from '../radar'
import type { Handler } from './shared'

/** «Görsel ve video» bölümü. Anahtar, hesap ve kota yazımı mevcut uçlardan yapılır; burada yazma yoktur. */
export const mediaHandlers: Handler[] = [
  {
    method: 'GET', path: 'media',
    run: async () => {
      clearEngineStatus()
      const [engine, radar, installed] = await Promise.all([
        engineStatus(), radarReport(), getDb().select({ id: apiProviders.id }).from(apiProviders).where(inArray(apiProviders.id, MEDIA_GUIDE.map((g) => g.id))),
      ])
      return {
        environment: mediaEnvironment(), flags: { media: isGatewayMediaEnabled(), metering: isMeteringEnabled() }, engine, radar: { ...radar, items: radar.items.filter((r) => !r.providerId || !UNUSABLE_PROVIDERS.has(r.providerId)) },
        services: MEDIA_GUIDE.map((g) => {
          const c = catalogProvider(g.id)!
          return { ...g, name: c.name, configFields: c.configFields ?? [], installed: installed.some((p) => p.id === g.id) }
        }),
      }
    },
  },
  { method: 'POST', path: 'media/radar', run: async ({ ctx }) => ({ radar: await runRadar(ctx.uid) }) },
]
