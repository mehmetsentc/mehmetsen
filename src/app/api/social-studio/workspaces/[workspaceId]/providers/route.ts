/** GET — platform listesi, yetenekler ve on ayrı durum alanı. Sır ve ortam değişkeni adı içermez. */
import { requireWorkspace } from '@/lib/social/workspace/guard'
import { isWorkspaceOnboardingEnabled } from '@/lib/social/workspace/flags'
import { wsJson, type Ctx } from '@/lib/social/workspace/routeKit'
import { connectGate } from '@/lib/social/studio/guard'
import { providerAdapter } from '@/lib/social/providers/adapters'
import { PROVIDER_IDS, PROVIDERS } from '@/lib/social/providers/registry'
import { platformStatus } from '@/lib/social/providers/status'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: Ctx) {
  const { workspaceId } = await params
  const g = await requireWorkspace(request, workspaceId, 'accounts:view', { mutation: false })
  if ('response' in g) return g.response
  const onboardingOpen = isWorkspaceOnboardingEnabled()
  const providers = PROVIDER_IDS.map((id) => {
    const adapter = providerAdapter(id)
    const configured = adapter?.configured() ?? false
    return {
      ...PROVIDERS[id],
      canConnect: !!adapter && configured && !connectGate(g.access, id),
      status: platformStatus(id, { onboardingOpen, configured, connectable: !!adapter }),
    }
  })
  return wsJson({ providers })
}
