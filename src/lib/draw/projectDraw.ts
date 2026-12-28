/** Stüdyodaki «Çiz»: tarif → ücretsiz görsel → «Temsilî görsel» yazılı kart → projenin medyası. */
import 'server-only'
import { addAssets, getEditProject } from '@/lib/edit/editStore'
import { renderCard } from '@/lib/mercek/cards'
import { storeImage } from '@/lib/mercek/media'
import { freeDraw, toEnglish } from './freeDraw'

export type DrawStyle = 'foto' | 'cizim'
const LOOK: Record<DrawStyle, string> = {
  foto: 'Photorealistic documentary still, natural light, realistic colours.',
  cizim: 'Clean editorial illustration, flat shapes, limited palette, clear composition.',
}
const RULES = 'No recognisable real person, no text, no letters, no numbers, no logos, no flags, no watermarks.'

export async function drawForProject(uid: string, projectId: string, prompt: string, style: DrawStyle): ReturnType<typeof addAssets> {
  const p = await getEditProject(projectId)
  if (!p) return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Proje bulunamadı.' }
  const img = await freeDraw(`${await toEnglish(prompt)}. ${LOOK[style]} ${RULES}`, p.aspect)
  const png = await renderCard({ kind: 'PHOTO', src: `data:${img.mime};base64,${img.bytes.toString('base64')}` }, p.aspect)
  return addAssets(uid, projectId, { kind: 'upload', type: 'image', url: await storeImage(uid, projectId, png, 'cizim'), name: `Temsilî: ${prompt}`.slice(0, 80) }, Date.now())
}
