/** İçerik, onay, seslendirme, Media Studio ve sayfa takibi uçları. */
import 'server-only'
import { z } from 'zod'
import { parse } from '@/lib/apiCenter/admin/shared'
import { hasPermission } from '@/types/cms'
import { canBecomeNews, HUMAN_CHECKS, OWN_CHECKS, REPLY_STATES, type Meta } from '../checks'
import { CONTENT_MOVES, CONTENT_STATES, CONTENT_TYPE_IDS, contentType, DURATION_MAX, DURATION_MIN, PROFILE_IDS, VIDEO_ASPECTS, VOICE_PROFILE_IDS, type ContentState, type ContentTypeId } from '../config'
import { approveContent, checksFor, contentEstimate, editContent, getContent, handOff, moveContent, startContent, syncPublished, type ContentRow } from '../contents'
import { privateFile } from '../documents'
import { startJob } from '../engine'
import { addUrlSource, isOwn } from '../file'
import { cuesFor, durationMs, graveReason, projectKey, toMediaStudio, tooLong } from '../media'
import { addMedia, placeMedia, removeMedia, setEditPlan } from '../shotMedia'
import { MUSIC_PRESETS, PLAN_BATCH, SCENE_EFFECTS, SCENE_SOUNDS, TRANSITIONS } from '../shots'
import { toSrt } from '../speech'
import { audit, fail, getResearch, iso, j, one, rows, sql } from '../store'
import { drawVisual, findVisual, planVisuals, visualEstimate } from '../visualMake'
import { VISUAL_SPEC } from '../visuals'
import { choiceId } from '../voiceChoice'
import { sampleContent, synthesizeContent, voiceEstimate } from '../voice'
import { addPage, checkPage, type WatchPage } from '../watch'
import { createResearch } from './research'
import { need, prose, webUrl, type Handler } from './types'

const genBody = z.object({ type: z.enum(CONTENT_TYPE_IDS as [ContentTypeId, ...ContentTypeId[]]), profile: z.enum(PROFILE_IDS).default('yorumcu'), instruction: prose(1_500).default(''), seconds: z.number().int().min(DURATION_MIN).max(DURATION_MAX).nullable().default(null), voiceProfile: z.enum(VOICE_PROFILE_IDS).default('arastirmaci-erkek'), aspect: z.enum(VIDEO_ASPECTS).default('9:16') }).strict()
const row = (c: ContentRow & { research_title?: string }) => ({ id: c.id, researchId: c.research_id, research: c.research_title, type: c.type, typeName: contentType(c.type)?.name ?? c.type, group: contentType(c.type)?.group, label: c.label, state: c.state, stateReason: c.state_reason, title: c.title, revision: c.revision, newsId: c.news_id, projectId: c.project_id, updatedAt: iso(c.updated_at), aspect: contentType(c.type)?.group === 'VIDEO' ? (c.meta?.aspect ?? '9:16') : null, ms: contentType(c.type)?.group === 'VIDEO' ? durationMs(c).ms : null, sources: c.meta?.sources?.length ?? 0 })
const slot = z.object({ revision: z.number().int(), scene: z.number().int().min(0).max(200), shot: z.number().int().min(0).max(200).nullable() })
const planBody = z.object({ revision: z.number().int(), auto: z.boolean().optional(), scene: z.number().int().min(0).max(200).optional(), look: z.object({ transition: z.enum(TRANSITIONS), effect: z.enum(SCENE_EFFECTS), sound: z.enum(SCENE_SOUNDS), music: z.enum(['none', ...MUSIC_PRESETS]) }).strict().optional() }).strict()
const slotKey = z.string().regex(/^[a-z0-9]{4,16}$/)
const projectId = z.string().regex(/^[A-Za-z0-9_-]{4,64}$/)
const hours = z.array(z.number().int().min(0).max(23)).min(1).max(24)

export const contentHandlers: Handler[] = [
  {
    method: 'GET', path: 'contents', need: 'mercek:read',
    run: async ({ query }) => {
      const group = query.get('group')
      const state = CONTENT_STATES.find((s) => s === query.get('state'))
      const types = CONTENT_TYPE_IDS.filter((t) => !group || (group === 'YAZILI' ? contentType(t)!.group !== 'VIDEO' : contentType(t)!.group === group))
      const list = await rows<ContentRow & { research_title: string }>(sql`SELECT c.*, r.title AS research_title FROM mercek_contents c JOIN mercek_research r ON r.id = c.research_id WHERE c.type IN (${sql.join(types.map((t) => sql`${t}`), sql`, `)}) ${state ? sql`AND c.state = ${state}` : sql``} ORDER BY c.updated_at DESC LIMIT 100`)
      return { items: list.map(row) }
    },
  },
  { method: 'POST', path: 'research/:id/contents', need: 'mercek:research', run: async ({ params: [rid], body, ctx }) => { await startContent(rid, parse(genBody, body), ctx.uid); return { ok: true } } },
  {
    method: 'GET', path: 'research/:id/content-estimate', need: 'mercek:read',
    run: async ({ params: [rid], query }) => {
      const sec = query.get('seconds')
      const p = parse(genBody.pick({ type: true, seconds: true, voiceProfile: true }), { type: query.get('type'), seconds: sec ? Number(sec) : null, voiceProfile: query.get('voice') ?? undefined })
      return contentEstimate(rid, p)
    },
  },
  {
    method: 'GET', path: 'contents/:id', need: 'mercek:read',
    run: async ({ params: [cid], ctx }) => {
      const c = await syncPublished(await getContent(cid))
      const r = await getResearch(c.research_id)
      const [checks, revisions] = await Promise.all([checksFor(c), rows<{ revision: number; title: string; created_by: string; created_at: string }>(sql`SELECT revision, title, created_by, created_at FROM mercek_content_revisions WHERE content_id = ${cid} ORDER BY revision DESC LIMIT 30`)])
      const video = contentType(c.type)?.group === 'VIDEO'
      return {
        content: { ...row({ ...c, research_title: r.title }), spot: c.spot, body: c.body, meta: c.meta, manual: c.checks, approvedAt: iso(c.approved_at), voice: c.voice ? { seconds: c.voice.seconds, chars: c.voice.chars, stale: c.voice.revision !== c.revision, choice: c.voice.choice ?? null, note: c.voice.note ?? null, at: c.voice.at } : null },
        checks, moves: CONTENT_MOVES[c.state].filter(() => hasPermission(ctx.role, 'mercek:research')), canBecomeNews: canBecomeNews(c.type), humanChecks: isOwn(r) ? OWN_CHECKS : HUMAN_CHECKS, replyStates: REPLY_STATES, ...(video ? { duration: durationMs(c), projectCurrent: c.project_id === projectKey(c), grave: graveReason(c), tooLong: tooLong(c, durationMs(c).ms) } : {}),
        revisions: revisions.map((x) => ({ revision: x.revision, title: x.title, ai: x.created_by === 'ai', at: iso(x.created_at) })), busy: !!r.lease_until && new Date(r.lease_until).getTime() > Date.now(), job: r.run.job ?? null,
      }
    },
  },
  { method: 'PATCH', path: 'contents/:id', need: 'mercek:research', run: async ({ params: [cid], body, ctx }) => {
      const { sections, ...p } = parse(z.object({ revision: z.number().int(), title: need(240), spot: prose(600).default(''), body: need(120_000), sections: z.array(z.object({ title: prose(160), screen: prose(160), note: prose(1_000).default(''), from: z.number().int().min(0).max(200).nullable() }).strict()).max(200).optional() }).strict(), body)
      await editContent(cid, p, ctx.uid, undefined, sections)
      return { ok: true }
    },
  },
  {
    // Yalnız okuma: bir sürümün metni (fark görünümü için).
    method: 'GET', path: 'contents/:id/revisions/:rev', need: 'mercek:read',
    run: async ({ params: [cid, rev] }) => {
      const r = await one<{ revision: number; title: string; spot: string; body: string; created_by: string; created_at: string }>(sql`SELECT revision, title, spot, body, created_by, created_at FROM mercek_content_revisions WHERE content_id = ${cid} AND revision = ${parse(z.number().int().min(1), Number(rev))}`)
      if (!r) throw fail('NOT_FOUND', 404, 'Sürüm bulunamadı.')
      return { revision: r.revision, title: r.title, spot: r.spot, body: r.body, ai: r.created_by === 'ai', at: iso(r.created_at) }
    },
  },

  {
    method: 'POST', path: 'contents/:id/revise', need: 'mercek:research',
    run: async ({ params: [cid], body, ctx }) => {
      const p = parse(z.object({ instruction: need(1_500), seconds: z.number().int().min(DURATION_MIN).max(DURATION_MAX).optional() }).strict(), body)
      const c = await getContent(cid)
      await startContent(c.research_id, { type: c.type, profile: c.meta.profile ?? 'yorumcu', instruction: '', seconds: p.seconds ?? c.meta.seconds ?? null, voiceProfile: c.meta.voiceProfile ?? 'arastirmaci-erkek', aspect: c.meta.aspect ?? '9:16' }, ctx.uid, { content: c, instruction: p.instruction })
      return { ok: true }
    },
  },
  {
    method: 'POST', path: 'contents/:id/revert', need: 'mercek:research',
    run: async ({ params: [cid], body, ctx }) => {
      const p = parse(z.object({ revision: z.number().int().min(1) }).strict(), body)
      const c = await getContent(cid)
      const old = await one<{ title: string; spot: string; body: string; meta: Meta }>(sql`SELECT title, spot, body, meta FROM mercek_content_revisions WHERE content_id = ${cid} AND revision = ${p.revision}`)
      if (!old) throw fail('NOT_FOUND', 404, 'Sürüm bulunamadı.')
      await editContent(cid, { title: old.title, spot: old.spot, body: old.body, revision: c.revision }, ctx.uid, old.meta.scenes)
      return { ok: true }
    },
  },
  {
    method: 'POST', path: 'contents/:id/move', need: 'mercek:research',
    run: async ({ params: [cid], body, ctx }) => {
      const p = parse(z.object({ to: z.enum(CONTENT_STATES), reason: prose(500).default('') }).strict(), body)
      if (p.to === 'REJECTED' && !hasPermission(ctx.role, 'mercek:approve')) throw fail('FORBIDDEN', 403, 'Reddetmek için onay yetkisi gerekir.')
      await moveContent(cid, p.to as ContentState, p.reason, ctx.uid)
      return { ok: true }
    },
  },
  {
    method: 'POST', path: 'contents/:id/checks', need: 'mercek:approve',
    run: async ({ params: [cid], body, ctx }) => {
      const p = parse(z.object({ revision: z.number().int(), human: z.object({ titleMatch: z.boolean(), claimLanguage: z.boolean(), legal: z.boolean(), facts: z.boolean() }).partial().strict().default({}), reply: z.enum(Object.keys(REPLY_STATES) as [keyof typeof REPLY_STATES, ...(keyof typeof REPLY_STATES)[]]).optional(), replyNote: prose(600).optional() }).strict(), body)
      const c = await getContent(cid)
      if (['APPROVED', 'PUBLISHED', 'ARCHIVED'].includes(c.state)) throw fail('NOT_EDITABLE', 409, 'Onaylı içerikte kontroller değiştirilemez.')
      const next = { ...c.checks, human: { ...c.checks.human, ...p.human }, ...(p.reply ? { reply: p.reply } : {}), ...(p.replyNote !== undefined ? { replyNote: p.replyNote } : {}) }
      const r = await rows(sql`UPDATE mercek_contents SET checks = ${j(next)}, updated_at = now() WHERE id = ${cid} AND revision = ${p.revision} RETURNING id`)
      if (!r.length) throw fail('CONFLICT', 409, 'İçerik bu sırada değişti; sayfayı yenileyin.')
      await audit({ actor: ctx.uid, action: 'content.checks', type: 'content', id: cid, researchId: c.research_id, detail: { ...p.human, reply: p.reply } })
      return { ok: true }
    },
  },
  { method: 'POST', path: 'contents/:id/approve', need: 'mercek:approve', run: async ({ params: [cid], body, ctx }) => { await approveContent(cid, parse(z.object({ revision: z.number().int() }).strict(), body).revision, ctx.uid); return { ok: true } } },
  { method: 'POST', path: 'contents/:id/hand-off', need: 'mercek:approve', run: async ({ params: [cid], ctx, request }) => handOff(cid, request.headers.get('authorization') ?? '', ctx.uid) },
  { method: 'POST', path: 'contents/:id/media-studio', need: 'mercek:research', run: async ({ params: [cid], body, ctx }) => toMediaStudio(await getContent(cid), ctx.uid, parse(z.object({ from: z.string().max(64).optional() }).strict(), body ?? {}).from) },
  { method: 'POST', path: 'contents/:id/media', need: 'mercek:research', run: async ({ params: [cid], body, ctx }) => addMedia(cid, parse(slot.extend({ url: z.string().max(2_000), name: prose(200).default('') }).strict(), body), ctx.uid) },
  { method: 'POST', path: 'contents/:id/media/place', need: 'mercek:research', run: async ({ params: [cid], body }) => { await placeMedia(cid, parse(slot.extend({ media: z.string().max(64).nullable() }).strict(), body)); return { ok: true } } },
  { method: 'POST', path: 'contents/:id/edit-plan', need: 'mercek:research', run: async ({ params: [cid], body }) => { await setEditPlan(cid, parse(planBody, body)); return { ok: true } } },
  { method: 'POST', path: 'contents/:id/media/remove', need: 'mercek:research', run: async ({ params: [cid], body, ctx }) => { await removeMedia(cid, parse(z.object({ media: z.string().max(64) }).strict(), body).media, ctx.uid); return { ok: true } } },
  { method: 'GET', path: 'contents/:id/visuals', need: 'mercek:read', run: async ({ params: [cid], query }) => visualEstimate(await getContent(cid), parse(z.number().int().min(1).max(500), Number(query.get('n')))) },
  { method: 'POST', path: 'contents/:id/visuals/plan', need: 'mercek:research', run: async ({ params: [cid], body, ctx }) => { const p = parse(z.object({ projectId, keys: z.array(slotKey).min(1).max(PLAN_BATCH) }).strict(), body); return planVisuals(await getContent(cid), p.projectId, p.keys, ctx.uid) } },
  { method: 'POST', path: 'contents/:id/visuals/find', need: 'mercek:research', run: async ({ params: [cid], body, ctx }) => { const p = parse(z.object({ projectId, key: slotKey, cardOnly: z.boolean().optional() }).strict(), body); return findVisual(await getContent(cid), p.projectId, p.key, ctx.uid, p.cardOnly) } },
  { method: 'POST', path: 'contents/:id/visuals/draw', need: 'mercek:research', run: async ({ params: [cid], body, ctx }) => { const p = parse(z.object({ projectId, key: slotKey, spec: VISUAL_SPEC }).strict(), body); return drawVisual(await getContent(cid), p.projectId, p.key, p.spec, ctx.uid) } },
  { method: 'GET', path: 'contents/:id/voice-estimate', need: 'mercek:read', run: async ({ params: [cid], query }) => voiceEstimate(await getContent(cid), query.get('profile') ?? '') },
  { method: 'POST', path: 'contents/:id/voice-sample', need: 'mercek:research', run: async ({ params: [cid], body }) => sampleContent(await getContent(cid), parse(z.object({ profile: choiceId }).strict(), body).profile) },
  {
    // Karakter sayısı ekrandaki tahminle aynı değilse metin değişmiştir; ücretli çağrı yapılmaz.
    method: 'POST', path: 'contents/:id/voice', need: 'mercek:research',
    run: async ({ params: [cid], body, ctx }) => {
      const p = parse(z.object({ profile: choiceId, chars: z.number().int() }).strict(), body)
      const c = await getContent(cid)
      const e = await voiceEstimate(c, p.profile)
      if (e.chars !== p.chars) throw fail('ESTIMATE_CHANGED', 409, 'Metin değişti; tahmini yeniden görüp onaylayın.')
      if (e.overFree) throw fail('VOICE_BLOCKED', 409, e.cost)
      const { isMercekTtsEnabled } = await import('../flags')
      if (!isMercekTtsEnabled()) throw fail('TTS_DISABLED', 409, 'Seslendirme bu sunucuda kapalı (MERCEK_TTS_ENABLED).')
      await startJob(c.research_id, 'VOICE', ctx.uid, () => synthesizeContent(c, p.profile, ctx.uid))
      return { ok: true }
    },
  },
  {
    method: 'GET', path: 'contents/:id/audio', need: 'mercek:read',
    run: async ({ params: [cid] }) => {
      const c = await getContent(cid)
      if (!c.voice) throw fail('NOT_FOUND', 404, 'Seslendirme yok.')
      const [b] = await privateFile(c.voice.path).download()
      return new Response(new Uint8Array(b), { headers: { 'content-type': 'audio/wav', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } })
    },
  },
  { method: 'GET', path: 'contents/:id/subtitles', need: 'mercek:read', run: async ({ params: [cid] }) => { const c = await getContent(cid); return { srt: toSrt(cuesFor(c)), measured: durationMs(c).measured } } },
  {
    method: 'GET', path: 'review', need: 'mercek:read',
    run: async ({ query }) => {
      // `hepsi=1`: karara bağlanmış ana iddialar da gelir (geri izleme için).
      const all = query.get('hepsi') === '1'
      const [contents, claims] = await Promise.all([
        rows<ContentRow & { research_title: string }>(sql`SELECT c.*, r.title AS research_title FROM mercek_contents c JOIN mercek_research r ON r.id = c.research_id WHERE c.state IN ('FACT_CHECK','EDITORIAL_REVIEW','NEEDS_SOURCES','NEEDS_RESPONSE') ORDER BY c.updated_at LIMIT 60`),
        rows<Record<string, unknown>>(sql`SELECT c.id, c.text, c.status, c.kind, c.note, jsonb_array_length(c.source_ids) AS sources, r.id AS research_id, r.title FROM mercek_claims c JOIN mercek_research r ON r.id = c.research_id WHERE c.main ${all ? sql`` : sql`AND c.status IN ('UNVERIFIED','DISPUTED')`} AND c.kind <> 'OPINION' AND r.state <> 'ARCHIVED' ORDER BY r.updated_at DESC LIMIT 80`),
      ])
      return { contents: contents.map(row), claims }
    },
  },

  // ── Takip edilen sayfalar ──
  {
    method: 'GET', path: 'watch', need: 'mercek:read',
    run: async () => {
      const [pages, items] = await Promise.all([
        rows<WatchPage & { fresh: number }>(sql`SELECT p.*, (SELECT count(*)::int FROM mercek_watch_items i WHERE i.page_id = p.id AND i.state = 'NEW') AS fresh FROM mercek_watch_pages p ORDER BY p.created_at`),
        rows<Record<string, unknown>>(sql`SELECT i.id, i.url, i.title, i.summary, i.image_url, i.published_at, i.first_seen_at, p.name FROM mercek_watch_items i JOIN mercek_watch_pages p ON p.id = i.page_id WHERE i.state = 'NEW' ORDER BY i.first_seen_at DESC, i.id DESC LIMIT 100`),
      ])
      const { isMercekAutoWatchEnabled } = await import('../flags')
      return { auto: isMercekAutoWatchEnabled(), pages: pages.map((p) => ({ id: p.id, name: p.name, url: p.url, hours: p.hours, takeMedia: p.take_media, active: p.active, fresh: p.fresh, checkedAt: iso(p.checked_at), error: p.last_error })), items: items.map((i) => ({ ...i, published_at: iso(i.published_at), first_seen_at: iso(i.first_seen_at) })) }
    },
  },
  { method: 'POST', path: 'watch', need: 'mercek:research', run: async ({ body, ctx }) => ({ id: await addPage(parse(z.object({ name: need(160), url: webUrl, hours, takeMedia: z.boolean().default(false) }).strict(), body), ctx.uid) }) },
  {
    method: 'PATCH', path: 'watch/:id', need: 'mercek:research',
    run: async ({ params: [wid], body, ctx }) => {
      const p = parse(z.object({ name: need(160), hours, takeMedia: z.boolean(), active: z.boolean() }).partial().strict(), body)
      const r = await rows(sql`UPDATE mercek_watch_pages SET name = COALESCE(${p.name ?? null}, name), hours = COALESCE(${p.hours ? JSON.stringify(p.hours) : null}::jsonb, hours), take_media = COALESCE(${p.takeMedia ?? null}::boolean, take_media), active = COALESCE(${p.active ?? null}::boolean, active) WHERE id = ${wid} RETURNING id`)
      if (!r.length) throw fail('NOT_FOUND', 404, 'Sayfa bulunamadı.')
      await audit({ actor: ctx.uid, action: 'watch.update', type: 'watch', id: wid, detail: p })
      return { ok: true }
    },
  },
  { method: 'POST', path: 'watch/:id/check', need: 'mercek:research', run: async ({ params: [wid] }) => checkPage(wid) },
  { method: 'POST', path: 'watch/:id/remove', need: 'mercek:research', run: async ({ params: [wid], ctx }) => { await rows(sql`DELETE FROM mercek_watch_pages WHERE id = ${wid}`); await audit({ actor: ctx.uid, action: 'watch.remove', type: 'watch', id: wid }); return { ok: true } } },
  {
    method: 'POST', path: 'watch-items/:id/take', need: 'mercek:research',
    run: async ({ params: [iid], body, ctx }) => {
      const p = parse(z.object({ researchId: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/).optional() }).strict(), body)
      const i = await one<{ url: string; title: string }>(sql`SELECT url, title FROM mercek_watch_items WHERE id = ${iid} AND state = 'NEW'`)
      if (!i) throw fail('NOT_FOUND', 404, 'Haber bulunamadı ya da işlenmiş.')
      if (p.researchId) {
        if ((await getResearch(p.researchId)).state === 'ARCHIVED') throw fail('ARCHIVED', 409, 'Arşivdeki araştırmaya eklenemez.')
        await addUrlSource(p.researchId, { url: i.url, origin: 'WATCH' }, ctx.uid)
      }
      const rid = p.researchId ?? (await createResearch({ question: i.title || i.url, title: i.title.slice(0, 160) || undefined, startKind: 'NEWS_URL', depth: 'STANDART', profile: 'arastirmaci', webSearch: true, urls: [i.url], newsIds: [] }, ctx.uid))
      await rows(sql`UPDATE mercek_watch_items SET state = 'TAKEN', research_id = ${rid} WHERE id = ${iid}`)
      return { researchId: rid }
    },
  },
  { method: 'POST', path: 'watch-items/:id/dismiss', need: 'mercek:research', run: async ({ params: [iid] }) => { await rows(sql`UPDATE mercek_watch_items SET state = 'DISMISSED' WHERE id = ${iid} AND state = 'NEW'`); return { ok: true } } },
]
