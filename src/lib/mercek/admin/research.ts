/** Araştırma dosyası uçları: açma, plan, başlatma, kaynak, iddia, ilişki, kronoloji, not, belge. */
import 'server-only'
import { z } from 'zod'
import { parse } from '@/lib/apiCenter/admin/shared'
import { searchArchive } from '../archive'
import { DEPTH_CEILING, DEPTHS, estimateResearch, OUTPUTS, OWN_KIND, OWN_NOTE_MAX, PROFILE_IDS, RESEARCH_STATES, SOURCE_KINDS, START_KINDS, supported, type Depth, type DepthLimits } from '../config'
import { factCheck, webSearch } from '@/lib/apiCenter/research'
import { DOC_MAX_BYTES, downloadDocument, getDocument, saveDocument } from '../documents'
import { startChat, startPlan, startResearch, STEP_TEXT, stopResearch, validDate, type Step } from '../engine'
import { addArchiveById, addOwnNote, addUrlSource, claimsOf, entitiesOf, eventsOf, isOwn, linksOf, notesOf, sourcesOf } from '../file'
import { audit, fail, getResearch, getSettings, iso, j, newId, one, rows, sql, type ResearchRow } from '../store'
import { fold, shortTitle } from '../text'
import { id, need, prose, usd, webUrl, type Handler } from './types'

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const createBody = z.object({
  question: need(2_000), title: prose(200).optional(), startKind: z.enum([...START_KINDS, OWN_KIND]).default('TOPIC'), depth: z.enum(DEPTHS).default('STANDART'), profile: z.enum(PROFILE_IDS).default('arastirmaci'), webSearch: z.boolean().default(true),
  urls: z.array(webUrl).max(30).default([]), newsIds: z.array(z.string().max(128).regex(/^[A-Za-z0-9_-]+$/)).max(30).default([]), from: day.optional(), to: day.optional(), region: prose(120).optional(), citySlug: z.string().regex(/^[a-z0-9-]{2,60}$/).optional(), transcript: prose(60_000).optional(), notes: prose(OWN_NOTE_MAX).optional(), /** yalnız plan bilgisi; hiçbir üretim başlatmaz */ output: z.enum(OUTPUTS).optional(),
}).strict()
const planBody = z.object({ title: prose(160).optional(), purpose: prose(800), scope: prose(800), questions: z.array(need(300)).min(1).max(12), sourceTargets: z.array(need(240)).max(12), searchQueries: z.array(need(160)).max(12), risks: z.array(need(300)).max(8).default([]), missing: z.array(need(300)).max(8).default([]) }).strict()

const estimateOf = async (r: ResearchRow) => {
  const c = await one<{ docs: number; urls: number }>(sql`SELECT (SELECT count(*)::int FROM mercek_documents WHERE research_id = ${r.id} AND status = 'UPLOADED') AS docs, (SELECT count(*)::int FROM mercek_sources WHERE research_id = ${r.id}) AS urls`)
  return estimateResearch(await getSettings(), r.limits, { webSearch: r.web_search, documents: c?.docs ?? 0, urls: (c?.urls ?? 0) + ((r.input.urls as unknown[]) ?? []).length + r.limits.maxSources / 3 })
}
const view = (r: ResearchRow) => {
  const busy = !!r.lease_until && new Date(r.lease_until).getTime() > Date.now()
  return {
    id: r.id, title: r.title, question: r.question, purpose: r.purpose, startKind: r.start_kind, own: isOwn(r), input: r.input, depth: r.depth, profile: r.profile, webSearch: r.web_search, limits: r.limits, state: r.state, stateReason: r.state_reason, plan: r.plan, planApprovedAt: iso(r.plan_approved_at),
    summary: r.summary, busy, job: r.run.job ?? null, step: r.run.step ?? null, stepText: STEP_TEXT[r.run.step as Step] ?? null, round: r.run.round ?? 0, log: r.run.log ?? [], stalled: r.state === 'RESEARCHING' && !busy, createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
  }
}
/** Bağlı kaydın gerçekten bu araştırmaya ait olduğunu denetler. */
async function own(table: 'sources' | 'claims' | 'entities' | 'links' | 'events' | 'notes', rowId: string): Promise<{ id: string; research_id: string }> {
  const t = sql.identifier(`mercek_${table}`)
  const r = await one<{ id: string; research_id: string; state: string }>(sql`SELECT x.id, x.research_id, r.state FROM ${t} x JOIN mercek_research r ON r.id = x.research_id WHERE x.id = ${rowId}`)
  if (!r) throw fail('NOT_FOUND', 404, 'Kayıt bulunamadı.')
  if (r.state === 'ARCHIVED') throw fail('ARCHIVED', 409, 'Arşivdeki araştırma değiştirilemez; önce arşivden çıkarın.')
  return r
}
async function open(rid: string): Promise<ResearchRow> {
  const r = await getResearch(rid)
  if (r.state === 'ARCHIVED') throw fail('ARCHIVED', 409, 'Arşivdeki araştırma değiştirilemez; önce arşivden çıkarın.')
  return r
}
async function sourcesIn(rid: string, ids: string[]): Promise<void> {
  if (!ids.length) return
  const have = new Set((await sourcesOf(rid)).map((s) => s.id))
  if (ids.some((x) => !have.has(x))) throw fail('INVALID_REQUEST', 400, 'Seçilen kaynak bu dosyada yok.')
}
/** "Kendi araştırmam" dosyasında plan, arama ve analiz çağrısı hiç çıkmaz. */
async function researchable(rid: string): Promise<void> {
  if (isOwn(await getResearch(rid))) throw fail('OWN_RESEARCH', 409, 'Bu dosyada araştırmayı siz yapıyorsunuz; Claude yalnız yazar.')
}
const touch = (rid: string) => rows(sql`UPDATE mercek_research SET updated_at = now() WHERE id = ${rid}`)

export async function createResearch(p: z.output<typeof createBody>, uid: string): Promise<string> {
  const s = await getSettings()
  const rid = newId('mr')
  const { question, title, startKind, depth, profile, webSearch, notes, ...input } = p
  const own = startKind === OWN_KIND
  await rows(sql`INSERT INTO mercek_research (id, title, question, start_kind, input, depth, profile, web_search, limits, created_by) VALUES (${rid}, ${shortTitle(title || question)}, ${question}, ${startKind}, ${j(input)}, ${depth}, ${profile}, ${webSearch && !own}, ${j(s.depths[depth])}, ${uid})`)
  if (own && notes) await addOwnNote(rid, notes, uid)
  await audit({ actor: uid, action: 'research.create', type: 'research', id: rid, researchId: rid, detail: { startKind, depth } })
  return rid
}

export const researchHandlers: Handler[] = [
  {
    method: 'GET', path: 'research', need: 'mercek:read',
    run: async ({ query }) => {
      const q = (query.get('q') ?? '').trim().slice(0, 100)
      const st = RESEARCH_STATES.find((x) => x === query.get('state'))
      const list = await rows<ResearchRow & { sources: number; claims: number; verified: number; contents: number; usd: string }>(sql`SELECT r.*, (SELECT count(*)::int FROM mercek_sources s WHERE s.research_id = r.id) AS sources, (SELECT count(*)::int FROM mercek_claims c WHERE c.research_id = r.id) AS claims,
        (SELECT count(*)::int FROM mercek_claims c WHERE c.research_id = r.id AND c.status = 'VERIFIED') AS verified, (SELECT count(*)::int FROM mercek_contents c WHERE c.research_id = r.id) AS contents, (SELECT COALESCE(sum(mercek_spent(u)), 0) FROM mercek_usage u WHERE u.research_id = r.id) AS usd
        FROM mercek_research r WHERE ${st ? sql`r.state = ${st}` : sql`r.state <> 'ARCHIVED'`} ${q ? sql`AND (r.title ILIKE ${`%${q.replace(/[%_\\]/g, '\\$&')}%`} OR r.question ILIKE ${`%${q.replace(/[%_\\]/g, '\\$&')}%`})` : sql``} ORDER BY r.updated_at DESC LIMIT 100`)
      return { items: list.map((r) => ({ id: r.id, title: r.title, own: isOwn(r), state: view(r).stalled ? 'PAUSED' : r.state, depth: r.depth, profile: r.profile, sources: r.sources, claims: r.claims, verified: r.verified, contents: r.contents, usd: Number(r.usd), updatedAt: iso(r.updated_at) })) }
    },
  },
  { method: 'POST', path: 'research', need: 'mercek:research', run: async ({ body, ctx }) => ({ id: await createResearch(parse(createBody, body), ctx.uid) }) },
  {
    method: 'GET', path: 'research/:id', need: 'mercek:read',
    run: async ({ params: [rid] }) => {
      const r = await getResearch(rid)
      const [sources, claims, entities, links, events, notes, documents, contents, cost, history, estimate, runs] = await Promise.all([
        sourcesOf(rid), claimsOf(rid), entitiesOf(rid), linksOf(rid), eventsOf(rid), notesOf(rid),
        rows<Record<string, unknown>>(sql`SELECT id, name, mime, size, flags, status, analysis, created_at FROM mercek_documents WHERE research_id = ${rid} ORDER BY created_at`),
        rows<Record<string, unknown>>(sql`SELECT id, type, label, state, title, revision, news_id, project_id, updated_at FROM mercek_contents WHERE research_id = ${rid} ORDER BY updated_at DESC`),
        one<{ usd: string; calls: number }>(sql`SELECT COALESCE(sum(mercek_spent(u)), 0) AS usd, count(*)::int AS calls FROM mercek_usage u WHERE research_id = ${rid}`),
        rows<Record<string, unknown>>(sql`SELECT action, actor, resource_id, detail, created_at FROM mercek_audit WHERE research_id = ${rid} ORDER BY created_at DESC LIMIT 40`), estimateOf(r),
        one<{ n: number }>(sql`SELECT count(*)::int AS n FROM mercek_audit WHERE research_id = ${rid} AND action = 'plan.approve'`),
      ])
      return {
        research: view(r), entities, links, events, claims, notes, documents, contents, estimate, /** kaç kez araştırma başlatıldı */ runs: runs?.n ?? 0, cost: { usd: Number(cost?.usd ?? 0), calls: cost?.calls ?? 0 }, history: history.map((h) => ({ ...h, created_at: iso(h.created_at) })),
        sources: sources.map((s) => ({ id: s.id, kind: s.kind, kindText: SOURCE_KINDS[s.kind], origin: s.origin, name: s.name, url: s.url, documentId: s.document_id, publishedAt: iso(s.published_at), accessedAt: iso(s.accessed_at), finding: s.finding, quote: s.quote, location: s.location, excerpt: s.excerpt.slice(0, 1200), verification: s.verification, note: s.verification_note, suspicious: s.suspicious })),
      }
    },
  },
  {
    method: 'PATCH', path: 'research/:id', need: 'mercek:research',
    run: async ({ params: [rid], body, ctx }) => {
      const p = parse(z.object({ title: need(200), purpose: prose(800), question: need(2_000), profile: z.enum(PROFILE_IDS), depth: z.enum(DEPTHS), webSearch: z.boolean(), summary: prose(6_000), maxCostUsd: usd(DEPTH_CEILING.maxCostUsd) }).partial().strict(), body)
      const r = await open(rid)
      if (r.state === 'RESEARCHING' && (p.depth || p.question || p.maxCostUsd !== undefined)) throw fail('BUSY', 409, 'Önce araştırmayı durdurun.')
      const limits: DepthLimits = { ...(p.depth ? (await getSettings()).depths[p.depth as Depth] : r.limits), ...(p.maxCostUsd !== undefined ? { maxCostUsd: p.maxCostUsd } : {}) }
      // Soru ya da derinlik değişirse eski plan onayı geçersizdir.
      const replan = (p.question && p.question !== r.question) || (p.depth && p.depth !== r.depth)
      await rows(sql`UPDATE mercek_research SET title = ${p.title ?? r.title}, purpose = ${p.purpose ?? r.purpose}, question = ${p.question ?? r.question}, profile = ${p.profile ?? r.profile}, depth = ${p.depth ?? r.depth}, web_search = ${p.webSearch ?? r.web_search}, summary = ${p.summary ?? r.summary}, limits = ${j(limits)},
        plan_approved_at = CASE WHEN ${!!replan} THEN NULL ELSE plan_approved_at END, updated_at = now() WHERE id = ${rid}`)
      await audit({ actor: ctx.uid, action: 'research.update', type: 'research', id: rid, researchId: rid, detail: { fields: Object.keys(p), ...(p.maxCostUsd !== undefined ? { maxCostUsd: p.maxCostUsd } : {}) } })
      return { ok: true }
    },
  },
  { method: 'POST', path: 'research/:id/plan', need: 'mercek:research', run: async ({ params: [rid], ctx }) => { await researchable(rid); await startPlan(rid, ctx.uid); return { ok: true } } },
  {
    method: 'PUT', path: 'research/:id/plan', need: 'mercek:research',
    run: async ({ params: [rid], body, ctx }) => {
      const p = parse(planBody, body)
      await open(rid)
      await researchable(rid)
      await rows(sql`UPDATE mercek_research SET plan = ${j(p)}, plan_approved_by = NULL, plan_approved_at = NULL, updated_at = now() WHERE id = ${rid}`)
      await audit({ actor: ctx.uid, action: 'plan.edit', type: 'research', id: rid, researchId: rid })
      return { ok: true }
    },
  },
  {
    // Onay, ekranda görülen tahmini tutara verilir; tahmin arttıysa yeniden onay istenir.
    method: 'POST', path: 'research/:id/start', need: 'mercek:research',
    run: async ({ params: [rid], body, ctx }) => {
      const p = parse(z.object({ estimateUsd: usd(1_000), from: z.enum(['SEARCH', 'DOCS', 'ANALYZE', 'VERIFY']).optional() }).strict(), body)
      const r = await open(rid)
      await researchable(rid)
      if (!r.plan) throw fail('NO_PLAN', 409, 'Önce araştırma planı hazırlayın.')
      const e = await estimateOf(r)
      if (e.totalUsd > p.estimateUsd + 0.01) throw fail('ESTIMATE_CHANGED', 409, `Tahmini tutar değişti (${e.totalUsd} $). Yeniden onaylayın.`, { estimateUsd: e.totalUsd })
      await rows(sql`UPDATE mercek_research SET plan_approved_by = ${ctx.uid}, plan_approved_at = now() WHERE id = ${rid}`)
      await startResearch(rid, ctx.uid, (p.from as Step) ?? null)
      await audit({ actor: ctx.uid, action: 'plan.approve', type: 'research', id: rid, researchId: rid, detail: { estimateUsd: e.totalUsd } })
      return { ok: true }
    },
  },
  { method: 'POST', path: 'research/:id/stop', need: 'mercek:research', run: async ({ params: [rid], ctx }) => { await stopResearch(rid, ctx.uid); return { ok: true } } },
  {
    method: 'POST', path: 'research/:id/archive', need: 'mercek:research',
    run: async ({ params: [rid], body, ctx }) => {
      const { on } = parse(z.object({ on: z.boolean() }).strict(), body)
      const r = on
        ? await rows(sql`UPDATE mercek_research SET state_before_archive = state, state = 'ARCHIVED', updated_at = now() WHERE id = ${rid} AND state NOT IN ('ARCHIVED','RESEARCHING') RETURNING id`)
        : await rows(sql`UPDATE mercek_research SET state = COALESCE(state_before_archive, 'PAUSED'), updated_at = now() WHERE id = ${rid} AND state = 'ARCHIVED' RETURNING id`)
      if (!r.length) throw fail('BAD_TRANSITION', 409, on ? 'Süren araştırma arşivlenemez; önce durdurun.' : 'Araştırma arşivde değil.')
      await audit({ actor: ctx.uid, action: on ? 'research.archive' : 'research.restore', type: 'research', id: rid, researchId: rid })
      return { ok: true }
    },
  },
  { method: 'POST', path: 'research/:id/chat', need: 'mercek:research', run: async ({ params: [rid], body, ctx }) => { await researchable(rid); await startChat(rid, parse(z.object({ question: need(2_000) }).strict(), body).question, ctx.uid); return { ok: true } } },

  // ── Kaynaklar ──
  {
    // Yalnız editörün yazdığı sorgu gider; dosyanın sorusu, notu ve belgesi gönderilmez. Sonuç kaynak ya da kanıt sayılmaz.
    method: 'POST', path: 'research/:id/web', need: 'mercek:research',
    run: async ({ params: [rid], body, ctx }) => {
      const p = parse(z.object({ q: need(200), kind: z.enum(['web', 'iddia']) }).strict(), body)
      await open(rid)
      const o = { sensitivity: 'PUBLIC' as const, purpose: 'mercek-arama' }
      const r = p.kind === 'web' ? await webSearch(p.q, o) : await factCheck(p.q, o)
      if (!r.ok) throw fail(r.reason, 409, r.message)
      await audit({ actor: ctx.uid, action: 'source.search', type: 'research', id: rid, researchId: rid, detail: { kind: p.kind, provider: r.provider, results: r.value.length } })
      return { provider: r.provider, items: r.value.map((x) => ('claim' in x ? { title: x.claim, url: x.url, note: [x.rating, x.publisher].filter(Boolean).join(' · '), at: x.reviewedAt } : { title: x.title, url: x.url, note: x.snippet, at: x.publishedAt })) }
    },
  },
  {
    method: 'POST', path: 'research/:id/sources', need: 'mercek:research',
    run: async ({ params: [rid], body, ctx }) => {
      const p = parse(z.union([z.object({ url: webUrl }).strict(), z.object({ newsId: z.string().max(128).regex(/^[A-Za-z0-9_-]+$/) }).strict()]), body)
      await open(rid)
      if ('newsId' in p) { if (!(await addArchiveById(rid, p.newsId, ctx.uid))) throw fail('NOT_ADDED', 409, 'Haber bulunamadı ya da zaten dosyada.') } else {
        const r = await addUrlSource(rid, { url: p.url, origin: 'USER' }, ctx.uid)
        if (!r) throw fail('INVALID_URL', 400, 'Adres geçersiz.')
        if (!r.isNew) throw fail('EXISTS', 409, 'Bu kaynak zaten dosyada.')
      }
      await touch(rid)
      await audit({ actor: ctx.uid, action: 'source.add', type: 'research', id: rid, researchId: rid })
      return { ok: true }
    },
  },
  {
    method: 'POST', path: 'sources/:id/review', need: 'mercek:approve',
    run: async ({ params: [sid], body, ctx }) => {
      const p = parse(z.object({ verification: z.enum(['CONFIRMED', 'REJECTED', 'READ']), note: prose(300).default('') }).strict(), body)
      const s = await own('sources', sid)
      await rows(sql`UPDATE mercek_sources SET verification = ${p.verification}, verification_note = ${p.note || null} WHERE id = ${sid}`)
      // Reddedilen kaynağa dayanan, editörün ayrıca karara bağlamadığı iddialar yeniden hesaplanır.
      const map = new Map((await sourcesOf(s.research_id)).map((x) => [x.id, x]))
      for (const c of await claimsOf(s.research_id)) {
        if (!c.source_ids.includes(sid) || c.reviewed_by || !['VERIFIED', 'UNVERIFIED'].includes(c.status) || c.kind !== 'FACT') continue
        const ok = supported(c.source_ids, map)
        // Onay yalnız kanıtı yeterli iddiayı yükseltir; ret düşürür.
        if (ok !== (c.status === 'VERIFIED')) await rows(sql`UPDATE mercek_claims SET status = ${ok ? 'VERIFIED' : 'UNVERIFIED'} WHERE id = ${c.id} AND reviewed_by IS NULL`)
      }
      if (p.verification === 'REJECTED') await rows(sql`UPDATE mercek_links SET verified = false WHERE source_id = ${sid}`)
      await audit({ actor: ctx.uid, action: 'source.review', type: 'source', id: sid, researchId: s.research_id, detail: p })
      return { ok: true }
    },
  },
  // ── İddialar ──
  {
    method: 'POST', path: 'research/:id/claims', need: 'mercek:research',
    run: async ({ params: [rid], body, ctx }) => {
      const p = parse(z.object({ text: need(700), kind: z.enum(['FACT', 'CLAIM', 'OPINION']), main: z.boolean().default(false), sourceIds: z.array(id).max(30).default([]) }).strict(), body)
      await open(rid)
      await sourcesIn(rid, p.sourceIds)
      const cid = newId('mc')
      await rows(sql`INSERT INTO mercek_claims (id, research_id, text, kind, main, source_ids, origin) VALUES (${cid}, ${rid}, ${p.text}, ${p.kind}, ${p.main}, ${j(p.sourceIds)}, 'USER')`)
      await touch(rid)
      return { id: cid }
    },
  },
  {
    method: 'PATCH', path: 'claims/:id', need: 'mercek:approve',
    run: async ({ params: [cid], body, ctx }) => {
      const p = parse(z.object({ status: z.enum(['VERIFIED', 'UNVERIFIED', 'DISPUTED', 'REFUTED']), text: need(700), main: z.boolean(), note: prose(500), sourceIds: z.array(id).max(30) }).partial().strict(), body)
      const c = await own('claims', cid)
      if (p.sourceIds) await sourcesIn(c.research_id, p.sourceIds)
      const cur = (await claimsOf(c.research_id)).find((x) => x.id === cid)!
      const ids = p.sourceIds ?? cur.source_ids
      const status = p.status ?? (p.text && p.text !== cur.text ? 'UNVERIFIED' : cur.status)
      // Karar geri izlenebilir olmalı: gerekçesiz karar kaydedilmez.
      if (p.status && p.status !== 'UNVERIFIED' && p.status !== cur.status && !p.note?.trim()) throw fail('NEEDS_REASON', 400, 'Kararın gerekçesini yazın.')
      if (status === 'VERIFIED') {
        const map = new Map((await sourcesOf(c.research_id)).map((s) => [s.id, s]))
        if (!ids.some((x) => ['READ', 'QUOTE_OK', 'CONFIRMED'].includes(map.get(x)?.verification ?? ''))) throw fail('NEEDS_SOURCES', 409, 'Okunmuş kaynağı olmayan iddia doğrulanamaz.')
      }
      await rows(sql`UPDATE mercek_claims SET text = ${p.text ?? cur.text}, main = ${p.main ?? cur.main}, note = ${p.note ?? cur.note}, source_ids = ${j(ids)}, status = ${status}, reviewed_by = ${p.status ? ctx.uid : cur.reviewed_by}, reviewed_at = CASE WHEN ${!!p.status} THEN now() ELSE reviewed_at END WHERE id = ${cid}`)
      await audit({ actor: ctx.uid, action: 'claim.review', type: 'claim', id: cid, researchId: c.research_id, detail: { from: cur.status, to: status, ...(p.status && p.note ? { note: p.note } : {}) } })
      return { ok: true }
    },
  },
  // ── İlişki haritası ──
  {
    method: 'POST', path: 'research/:id/entities', need: 'mercek:research',
    run: async ({ params: [rid], body }) => {
      const p = parse(z.object({ type: z.enum(['PERSON', 'INSTITUTION', 'COMPANY', 'TENDER', 'EVENT', 'DOCUMENT', 'STATEMENT', 'OFFICE']), name: need(200), note: prose(400).default('') }).strict(), body)
      await open(rid)
      const eid = newId('me')
      const r = await rows(sql`INSERT INTO mercek_entities (id, research_id, type, name, name_key, note, origin) VALUES (${eid}, ${rid}, ${p.type}, ${p.name}, ${fold(p.name)}, ${p.note}, 'USER') ON CONFLICT (research_id, type, name_key) DO NOTHING RETURNING id`)
      if (!r.length) throw fail('EXISTS', 409, 'Bu kayıt haritada zaten var.')
      return { id: eid }
    },
  },
  {
    method: 'POST', path: 'research/:id/links', need: 'mercek:research',
    run: async ({ params: [rid], body }) => {
      const p = parse(z.object({ fromId: id, toId: id, label: need(160), sourceId: id.nullable().default(null) }).strict(), body)
      await open(rid)
      const have = new Set((await entitiesOf(rid)).map((e) => e.id))
      if (p.fromId === p.toId || !have.has(p.fromId) || !have.has(p.toId)) throw fail('INVALID_REQUEST', 400, 'Bu dosyadan iki farklı kayıt seçin.')
      if (p.sourceId) await sourcesIn(rid, [p.sourceId])
      await rows(sql`INSERT INTO mercek_links (id, research_id, from_id, to_id, label, source_id, origin) VALUES (${newId('ml')}, ${rid}, ${p.fromId}, ${p.toId}, ${p.label}, ${p.sourceId}, 'USER') ON CONFLICT (research_id, from_id, to_id, label) DO NOTHING`)
      return { ok: true }
    },
  },
  {
    method: 'PATCH', path: 'links/:id', need: 'mercek:approve',
    run: async ({ params: [lid], body, ctx }) => {
      const p = parse(z.object({ verified: z.boolean(), sourceId: id.optional() }).strict(), body)
      const l = await own('links', lid)
      if (p.sourceId) await sourcesIn(l.research_id, [p.sourceId])
      const cur = (await linksOf(l.research_id)).find((x) => x.id === lid)!
      const sid = p.sourceId ?? cur.source_id
      if (p.verified) {
        const s = (await sourcesOf(l.research_id)).find((x) => x.id === sid)
        if (!s || !['READ', 'QUOTE_OK', 'CONFIRMED'].includes(s.verification)) throw fail('NEEDS_SOURCES', 409, 'Okunmuş kaynağı olmayan bağlantı doğrulanamaz.')
      }
      await rows(sql`UPDATE mercek_links SET verified = ${p.verified}, source_id = ${sid}, reviewed_by = ${ctx.uid} WHERE id = ${lid}`)
      await audit({ actor: ctx.uid, action: 'link.review', type: 'link', id: lid, researchId: l.research_id, detail: { verified: p.verified } })
      return { ok: true }
    },
  },
  { method: 'POST', path: 'links/:id/remove', need: 'mercek:research', run: async ({ params: [lid], ctx }) => { const l = await own('links', lid); await rows(sql`DELETE FROM mercek_links WHERE id = ${lid}`); await audit({ actor: ctx.uid, action: 'link.remove', type: 'link', id: lid, researchId: l.research_id }); return { ok: true } } },
  // ── Kronoloji ──
  {
    method: 'POST', path: 'research/:id/events', need: 'mercek:research',
    run: async ({ params: [rid], body }) => {
      const p = parse(eventBody, body)
      await open(rid)
      if (p.sourceId) await sourcesIn(rid, [p.sourceId])
      await rows(sql`INSERT INTO mercek_events (id, research_id, date_text, date_sort, title, detail, source_id, origin) VALUES (${newId('mev')}, ${rid}, ${p.dateText}, ${validDate(p.date)}, ${p.title}, ${p.detail}, ${p.sourceId}, 'USER')`)
      return { ok: true }
    },
  },
  {
    method: 'PATCH', path: 'events/:id', need: 'mercek:research',
    run: async ({ params: [eid], body, ctx }) => {
      const p = parse(eventBody, body)
      const e = await own('events', eid)
      if (p.sourceId) await sourcesIn(e.research_id, [p.sourceId])
      await rows(sql`UPDATE mercek_events SET date_text = ${p.dateText}, date_sort = ${validDate(p.date)}, title = ${p.title}, detail = ${p.detail}, source_id = ${p.sourceId}, origin = 'USER' WHERE id = ${eid}`)
      await audit({ actor: ctx.uid, action: 'event.edit', type: 'event', id: eid, researchId: e.research_id })
      return { ok: true }
    },
  },
  { method: 'POST', path: 'events/:id/remove', need: 'mercek:research', run: async ({ params: [eid], ctx }) => { const e = await own('events', eid); await rows(sql`DELETE FROM mercek_events WHERE id = ${eid}`); await audit({ actor: ctx.uid, action: 'event.remove', type: 'event', id: eid, researchId: e.research_id }); return { ok: true } } },
  // ── Notlar ──
  {
    method: 'POST', path: 'research/:id/notes', need: 'mercek:research',
    run: async ({ params: [rid], body, ctx }) => {
      const p = parse(z.object({ kind: z.enum(['NOTE', 'OPEN_QUESTION', 'CONTRADICTION', 'COUNTERVIEW']), body: need(4_000), sourceIds: z.array(z.string().max(64)).max(20).default([]) }).strict(), body)
      await open(rid)
      await sourcesIn(rid, p.sourceIds)
      await rows(sql`INSERT INTO mercek_notes (id, research_id, kind, body, source_ids, origin, created_by) VALUES (${newId('mn')}, ${rid}, ${p.kind}, ${p.body}, ${j(p.sourceIds)}, 'USER', ${ctx.uid})`)
      await touch(rid)
      return { ok: true }
    },
  },
  { method: 'PATCH', path: 'notes/:id', need: 'mercek:research', run: async ({ params: [nid], body }) => { const p = parse(z.object({ resolved: z.boolean() }).strict(), body); await own('notes', nid); await rows(sql`UPDATE mercek_notes SET resolved = ${p.resolved} WHERE id = ${nid} AND kind NOT LIKE 'CHAT%'`); return { ok: true } } },
  // ── Belgeler ve arşiv ──
  {
    method: 'POST', path: 'research/:id/documents', need: 'mercek:research', raw: DOC_MAX_BYTES,
    run: async ({ params: [rid], body, ctx, request }) => {
      await open(rid)
      let name = 'belge'
      try { name = decodeURIComponent(request.headers.get('x-file-name') ?? 'belge') } catch { /* ad okunamadı */ }
      const n = await one<{ n: number }>(sql`SELECT count(*)::int AS n FROM mercek_documents WHERE research_id = ${rid}`)
      if ((n?.n ?? 0) >= 30) throw fail('TOO_MANY', 409, 'Bir dosyada en çok 30 belge olabilir.')
      const did = await saveDocument(rid, name, body as Buffer, ctx.uid)
      await touch(rid)
      await audit({ actor: ctx.uid, action: 'document.add', type: 'document', id: did, researchId: rid })
      return { id: did }
    },
  },
  {
    method: 'GET', path: 'documents', need: 'mercek:read',
    run: async () => ({ items: (await rows<Record<string, unknown>>(sql`SELECT d.id, d.name, d.mime, d.size, d.flags, d.status, d.analysis, d.created_at, r.id AS research_id, r.title, s.verification, s.id AS source_id FROM mercek_documents d JOIN mercek_research r ON r.id = d.research_id LEFT JOIN mercek_sources s ON s.document_id = d.id ORDER BY d.created_at DESC LIMIT 100`)).map((d) => ({ ...d, created_at: iso(d.created_at) })) }),
  },
  {
    method: 'GET', path: 'documents/:id/file', need: 'mercek:read',
    run: async ({ params: [did], ctx }) => {
      const d = await getDocument(did)
      await audit({ actor: ctx.uid, action: 'document.download', type: 'document', id: did, researchId: d.research_id })
      // Tarayıcıda açılmaz: her zaman ek olarak iner ve türü değiştirilemez.
      return new Response(new Uint8Array(await downloadDocument(d)), { headers: { 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(d.name)}`, 'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store', 'content-security-policy': "default-src 'none'; sandbox" } })
    },
  },
  {
    method: 'GET', path: 'archive', need: 'mercek:read',
    run: async ({ query }) => ({ items: (await searchArchive((query.get('q') ?? '').slice(0, 200), { limit: 20 })).map((h) => ({ id: h.id, title: h.title, summary: h.summary.slice(0, 240), publishedAt: h.publishedAt })) }),
  },
]
const eventBody = z.object({ dateText: need(60), date: day.nullable().default(null), title: need(240), detail: prose(800).default(''), sourceId: id.nullable().default(null) }).strict()
