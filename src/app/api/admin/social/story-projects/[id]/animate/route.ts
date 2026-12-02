/**
 * HAREKETLENDİR — POST /api/admin/social/story-projects/{id}/animate { sceneId, draft? } → arka plan işi (202 { job })
 *   Sahnenin görselinden dudak senkronlu / hareketli klip (ücretli, aylık bütçeli). GET ?job=… ile izlenir.
 */
import { json, readJsonBody, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { writeSocialAudit } from '@/lib/social/accounts/audit'
import { reelJobId, startReelJob } from '@/lib/reels/reelJobs'
import { isShortId } from '@/lib/story/storyProject'
import { getStory } from '@/lib/story/storyStore'
import { pollStoryJob } from '@/lib/story/storyJobRoute'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 800

type Ctx = { params: Promise<{ id: string }> }

export const GET = (request: Request) => pollStoryJob(request)

export async function POST(request: Request, { params }: Ctx) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const { id } = await params
  const body = await readJsonBody(request)
  if (!isShortId(body.sceneId)) return json({ error: 'Sahne seçilmedi', code: 'invalid' }, 400)
  const sceneId = body.sceneId
  const draft = body.draft === true
  const p = await getStory(id)
  if (!p) return json({ error: 'Proje bulunamadı', code: 'not_found' }, 404)
  const { animReady } = await import('@/lib/story/storyAnimate')
  if (!animReady()) return json({ error: 'Hareketlendirme kapalı: Cloudflare anahtarı tanımlı değil', code: 'disabled' }, 409)
  const uid = auth.ctx.uid
  const job = await startReelJob({
    jobId: reelJobId(['sanim', id, sceneId, draft ? 'd' : 'f']),
    kind: 'build',
    newsId: `story_${id}`,
    by: uid,
    run: async () => {
      const { animateScene } = await import('@/lib/story/storyAnimate')
      const { getStory: reload } = await import('@/lib/story/storyStore')
      // hata fırlatılırsa iş «başarısız» olur ve mesajı istemciye gider
      const r = await animateScene(id, sceneId, draft)
      await writeSocialAudit({ actorId: uid, action: 'story.animate', entityType: 'storyProject', entityId: id, meta: { sceneId, seconds: r.anim.seconds, usd: r.anim.usd, draft } })
      return { result: { anim: r.anim, saved: r.saved, project: await reload(id) }, httpStatus: 200 }
    },
  })
  return json({ job }, 202)
}
