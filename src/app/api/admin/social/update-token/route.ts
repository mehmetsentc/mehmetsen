/**
 * POST /api/admin/social/update-token
 *
 * Script ucu (`refresh_fb_token.command`): eski Onyeditivi Facebook / Instagram
 * tokenlarını `config/socialMedia` belgesine yazar.
 *
 * Faz 00.2 (S4/S13/S15): tokenlar şifreli yazılır (düz metin alanlar silinir),
 * sır sabit zamanlı karşılaştırılır, her yazım denetim kaydına geçer. Şifreleme
 * anahtarı yoksa yazım reddedilir (503).
 *
 * Body: { facebookPageToken: string, instagramToken?: string }
 * Auth: Authorization: Bearer CRON_SECRET
 */
import { NextResponse } from 'next/server'
import { secretsEqual } from '@/lib/newsroomAuth'
import {
  LegacyTokenEncryptionUnavailableError,
  writeLegacySocialTokens,
} from '@/lib/social/tokenStore'
import { writeSocialAudit } from '@/lib/social/accounts/audit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim()
  const auth = request.headers.get('authorization') ?? ''
  const provided = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  if (!cronSecret || !secretsEqual(provided, cronSecret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: { facebookPageToken?: string; instagramToken?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const facebookPageToken = body.facebookPageToken?.trim() ?? ''
  if (!facebookPageToken) {
    return NextResponse.json({ error: 'facebookPageToken required' }, { status: 400 })
  }
  const instagramToken = (body.instagramToken ?? facebookPageToken).trim()

  try {
    await writeLegacySocialTokens({
      facebookPageToken,
      instagramToken,
      extra: { updatedAt: new Date().toISOString(), updatedBy: 'cron-secret-script' },
    })
  } catch (e) {
    if (e instanceof LegacyTokenEncryptionUnavailableError) {
      return NextResponse.json({ error: e.message }, { status: 503 })
    }
    throw e
  }

  await writeSocialAudit({
    actorId: 'system:cron-secret',
    action: 'social.legacy_token.update',
    entityType: 'socialConfig',
    entityId: 'config/socialMedia',
    after: { hasFacebookPageToken: true, hasInstagramToken: Boolean(instagramToken), via: 'update-token' },
  })

  return NextResponse.json({ ok: true })
}
