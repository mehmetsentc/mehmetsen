import 'server-only'

/**
 * FinOps (25 Nov 2026): the heavy reel / video jobs as NAMED handlers with JSON args.
 *
 * A job can then run where the owner flag says (reelJobOwner.ts): in the Vercel function
 * that started it (as before) or on the Railway reel worker (scripts/worker/reel-worker.ts).
 * The routes call these same handlers for the local run, so there is one source of truth.
 *
 * A handler reloads its project from storage. If the project changed after the job was
 * queued (different render key), it stops instead of rendering stale content under the
 * old key; the studio shows the error and the user starts the render again.
 */
import { writeSocialAudit } from '@/lib/social/accounts/audit'

export type ReelJobOut = { result: unknown; httpStatus?: number }

type Args = Record<string, unknown>
const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/** Options buildReelForNews accepts from the studio (all JSON-safe). */
export type ReelBuildOpts = {
  force?: boolean
  dryRun?: boolean
  voice?: string | null
  rate?: number | null
  personaId?: string | null
  intro?: string | null
  outro?: string | null
  music?: string | null
  voiceText?: string | null
  cover?: string | null
  layout?: string | null
  template?: string | null
  videoItemId?: string | null
  by?: string
}

export const REEL_JOB_HANDLERS = {
  /** Reels studio «Oluştur» (POST /api/admin/social/reels/render, async). */
  'reels.render': async (a: Args): Promise<ReelJobOut> => {
    const { buildReelForNews } = await import('@/lib/reels/reelService')
    const opts = (a.opts ?? {}) as ReelBuildOpts
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { result: { result: await buildReelForNews(str(a.newsId), opts as any) } }
  },

  /** Günün Öne Çıkanları (POST /api/admin/social/reels/digest, async). */
  'reels.digest': async (a: Args): Promise<ReelJobOut> => {
    const { buildDigest } = await import('@/lib/reels/digestService')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { result: { digest: await buildDigest((a.opts ?? {}) as any) } }
  },

  /** Share flow «prepare» (POST /api/admin/social/reels/share { prepare: true }). */
  'reels.prepare': async (a: Args): Promise<ReelJobOut> => {
    const newsId = str(a.newsId)
    const uid = str(a.uid)
    // MÜZİK-SEÇİMİ: editörün onay ekranındaki seçimi; hassas haber bilgi notu kaldırıldı (kullanıcı kararı)
    const musicChoice = a.music === 'off' ? 'off' : a.music === 'on' ? 'on' : null
    const { buildReelForNews } = await import('@/lib/reels/reelService')
    const { parseVideoSignature } = await import('@/lib/reels/digestService')
    const signature = parseVideoSignature(a.signature)
    const lang = typeof a.lang === 'string' && /^(en|ru|de)$/.test(a.lang) ? a.lang : null
    const style = typeof a.style === 'string' && /^[a-z_]{3,24}$/.test(a.style) ? a.style : null
    // onay ekranında görülen / düzeltilen metin: aynen okunur
    const voiceText = str(a.voiceText) || null
    const b = await buildReelForNews(newsId, { by: uid, musicChoice, ...(signature.mode !== 'nahaber' ? { signature } : {}), ...(lang ? { lang } : {}), ...(style ? { template: style } : {}), ...(voiceText ? { voiceText } : {}) })
    return { result: { prepared: true, url: b.url, coverUrl: b.coverUrl ?? null, reused: b.reused, notice: b.note ?? null, music: musicChoice } }
  },

  /** KAYDIRMALI VİDEO GÖNDERİ: kareleri hazırla (POST /api/admin/social/reels/share { format: 'carousel', prepare: true }). */
  'reels.carousel': async (a: Args): Promise<ReelJobOut> => {
    const newsId = str(a.newsId)
    const { buildVideoCarouselForNews } = await import('@/lib/reels/reelService')
    const { parseVideoSignature } = await import('@/lib/reels/digestService')
    const r = await buildVideoCarouselForNews(newsId, { by: str(a.uid), ...(a.signature ? { signature: parseVideoSignature(a.signature) } : {}) })
    return { result: { slides: r.slides, reused: r.reused, notice: r.note }, httpStatus: 200 }
  },
  /** TikTok dialog «Video oluştur» and the social automation worker. */
  'reels.buildAndRecord': async (a: Args): Promise<ReelJobOut> => {
    const { buildAndRecordReel } = await import('@/lib/social/tiktokService')
    return buildAndRecordReel(str(a.newsId), str(a.uid), str(a.voiceText) || null)
  },

  /** Medya stüdyosu: one clip. */
  'media.render': async (a: Args): Promise<ReelJobOut> => {
    const id = str(a.id)
    const uid = str(a.uid)
    const [{ getProject, setClipRendered }, { clipRenderKey, sourceLabelFor }, { renderClip }] = await Promise.all([
      import('@/lib/media/mediaStore'),
      import('@/lib/media/mediaProject'),
      import('@/lib/media/mediaRender'),
    ])
    const p = await getProject(id)
    const clip = p?.clips.find((c) => c.id === a.clipId)
    if (!p || !clip) throw new Error('Bölüm bulunamadı')
    const label = sourceLabelFor(p.rights)
    const renderKey = clipRenderKey(p.videoItemId, clip, label)
    if (renderKey !== a.renderKey) throw new Error('Bölüm değişti; videoyu yeniden oluşturun')
    try {
      const out = await renderClip({ projectId: id, clipId: clip.id, renderKey, videoItemId: p.videoItemId, startMs: clip.startMs, endMs: clip.endMs, cuts: clip.cuts, sourceFileUrl: p.sourceKind === 'news' ? (p.sourceFileUrl ?? null) : null, title: clip.title, sourceLabel: label, options: clip.options })
      const stored = await setClipRendered(id, clip.id, renderKey, out, Date.now())
      await writeSocialAudit({ actorId: uid, action: 'media.clip.render', entityType: 'mediaProject', entityId: id, meta: { clipId: clip.id, seconds: out.seconds, reused: out.reused, stored } })
      return { result: { ...out, stored } }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Video üretilemedi'
      await setClipRendered(id, clip.id, renderKey, { error: message }, Date.now()).catch(() => undefined)
      throw err
    }
  },

  /** KURGU: export an edit project. */
  'edit.render': async (a: Args): Promise<ReelJobOut> => {
    const id = str(a.id)
    const key = str(a.key)
    const uid = str(a.uid)
    const [{ getEditProject, setEditRendered }, { renderKeyFor }, { renderEditProject }] = await Promise.all([
      import('@/lib/edit/editStore'),
      import('@/lib/edit/editProject'),
      import('@/lib/edit/editRender'),
    ])
    const p = await getEditProject(id)
    if (!p) throw new Error('Proje bulunamadı')
    if (renderKeyFor(p) !== key) throw new Error('Proje değişti; videoyu yeniden oluşturun')
    try {
      const out = await renderEditProject(p, key, undefined, { crf: 18 })
      const stored = await setEditRendered(id, key, out, Date.now())
      await writeSocialAudit({ actorId: uid, action: 'video.edit.render', entityType: 'editProject', entityId: id, meta: { seconds: out.seconds, reused: out.reused, stored, clips: p.clips.length } })
      return { result: { ...out, stored } }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Video üretilemedi'
      await setEditRendered(id, key, { error: message }, Date.now()).catch(() => undefined)
      throw err
    }
  },

  /** REKLAM STÜDYOSU: ad video. */
  'ad.render': async (a: Args): Promise<ReelJobOut> => {
    const id = str(a.id)
    const key = str(a.key)
    const uid = str(a.uid)
    const [{ getAd, setAdRendered }, { adRenderKey, compileAd, duckUnderVoice }, { renderEditProject }, { drawAdOverlay }] = await Promise.all([
      import('@/lib/adStudio/adStore'),
      import('@/lib/adStudio/adModel'),
      import('@/lib/edit/editRender'),
      import('@/lib/adStudio/adText'),
    ])
    const ad = await getAd(id)
    if (!ad) throw new Error('Reklam bulunamadı')
    if (adRenderKey(ad) !== key) throw new Error('Reklam değişti; videoyu yeniden oluşturun')
    const { project, overlays } = compileAd(ad)
    try {
      const out = await renderEditProject(project, key, undefined, {
        fitSource: true,
        // reklam: yeniden kodlamada kayıp az olsun (CRF 21 → 17, aynı hız, ~%75 daha yüksek bit hızı)
        crf: 17,
        duckUnderVoice: duckUnderVoice(ad),
        drawText: async (t, W, H, file, root) => {
          const o = overlays.get(t.id)
          if (!o) throw new Error('Reklam katmanı bulunamadı')
          await drawAdOverlay(o, W, H, file, root)
        },
      })
      const stored = await setAdRendered(id, key, out, Date.now())
      await writeSocialAudit({ actorId: uid, action: 'ads.render', entityType: 'adProject', entityId: id, meta: { seconds: out.seconds, reused: out.reused, stored, look: ad.look, kind: ad.kind, voice: ad.voiceOn ? ad.voiceId : null } })
      return { result: { ...out, stored } }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Reklam videosu üretilemedi'
      await setAdRendered(id, key, { error: message }, Date.now()).catch(() => undefined)
      throw err
    }
  },

  /** LİSTE STÜDYOSU: tek parça (giriş / bir sıra / kapanış). */
  'list.segment': async (a: Args): Promise<ReelJobOut> => {
    const id = str(a.id)
    const seg = str(a.seg)
    const key = str(a.key)
    const uid = str(a.uid)
    const [S, M, { renderEditProject }, { drawListOverlay }] = await Promise.all([
      import('@/lib/listStudio/listStore'),
      import('@/lib/listStudio/listModel'),
      import('@/lib/edit/editRender'),
      import('@/lib/listStudio/listText'),
    ])
    const l = await S.getList(id)
    if (!l) throw new Error('Liste bulunamadı')
    const segId = seg as ReturnType<typeof M.segmentIds>[number]
    if (!M.segmentIds(l).includes(segId)) throw new Error('Parça bulunamadı')
    if (M.segmentKey(l, segId) !== key) throw new Error('Liste değişti; videoyu yeniden oluşturun')
    const names = M.compileSegment(l, segId, (n) => n)?.sfx.map((x) => x.name) ?? []
    const sfx = await S.ensureSfx(names)
    const c = M.compileSegment(l, segId, (n) => sfx.get(n) ?? null)
    if (!c) throw new Error('Parça derlenemedi (klip eksik)')
    const out = await renderEditProject(c.project, key, undefined, {
      crf: 18,
      duckUnderVoice: c.duck,
      drawText: async (t, W, H, file, root) => {
        const o = c.overlays.get(t.id)
        if (!o) throw new Error('Liste katmanı bulunamadı')
        await drawListOverlay(o, W, H, file, root)
      },
    })
    const stored = await S.setSegmentRendered(id, segId, key, { url: out.outputUrl, seconds: out.seconds })
    return { result: { seg, key, url: out.outputUrl, seconds: out.seconds, reused: out.reused, stored } }
  },

  /** ETKİNLİK: bütün video tek KURGU projesi olarak (bölümler arası gerçek geçişlerle). */
  'list.whole': async (a: Args): Promise<ReelJobOut> => {
    const id = str(a.id)
    const key = str(a.key)
    const uid = str(a.uid)
    const [S, M, { renderEditProject }, { drawListOverlay }] = await Promise.all([
      import('@/lib/listStudio/listStore'),
      import('@/lib/listStudio/listModel'),
      import('@/lib/edit/editRender'),
      import('@/lib/listStudio/listText'),
    ])
    const l = await S.getList(id)
    if (!l) throw new Error('Proje bulunamadı')
    if (!M.wholeEligible(l) || M.wholeRenderKey(l) !== key) throw new Error('Proje değişti; videoyu yeniden oluşturun')
    try {
      const names = M.compileWhole(l, (n) => n)?.sfx.map((x) => x.name) ?? []
      const sfx = await S.ensureSfx(names)
      const c = M.compileWhole(l, (n) => sfx.get(n) ?? null)
      if (!c) throw new Error('Video derlenemedi (medya eksik)')
      // tek parça etkinlik videosu (≤ 150 sn) tek ffmpeg geçişinde kodlanır: «veryfast» 80 sn'lik videoda
      // 10 dk sınırını aşıyordu (canlı: «zaman aşımı»). superfast ~2 kat hızlı; kalite CRF 19 ile korunur.
      const out = await renderEditProject(c.project, key, undefined, {
        crf: 19,
        preset: 'superfast',
        fitSource: true,
        duckUnderVoice: c.duck,
        drawText: async (t, W, H, file, root) => {
          const o = c.overlays.get(t.id)
          if (!o) throw new Error('Katman bulunamadı')
          await drawListOverlay(o, W, H, file, root)
        },
      })
      const stored = await S.setListRendered(id, key, { outputUrl: out.outputUrl, coverUrl: out.coverUrl, seconds: out.seconds }, Date.now())
      await S.listAudit(uid, 'lists.render', l, { seconds: out.seconds, whole: true, reused: out.reused, stored })
      return { result: { outputUrl: out.outputUrl, coverUrl: out.coverUrl, seconds: out.seconds, reused: out.reused, stored } }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Video üretilemedi'
      await S.setListRendered(id, key, { error: message }, Date.now()).catch(() => undefined)
      throw err
    }
  },

  /** ETKİNLİK: kart şablonu → JPEG kareler (tek kare ya da kaydırmalı set). */
  'list.cards': async (a: Args): Promise<ReelJobOut> => {
    const id = str(a.id)
    const key = str(a.key)
    const uid = str(a.uid)
    const [S, M] = await Promise.all([import('@/lib/listStudio/listStore'), import('@/lib/listStudio/listModel')])
    const l = await S.getList(id)
    if (!l) throw new Error('Proje bulunamadı')
    if (M.cardsKey(l) !== key) throw new Error('Proje değişti; kartları yeniden üretin')
    try {
      const urls = await S.renderCardsAndStore(l, key)
      const stored = await S.setCardsRendered(id, key, { urls }, Date.now())
      await S.listAudit(uid, 'lists.render', l, { cards: urls.length, template: l.template, stored })
      return { result: { urls, stored } }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Kartlar üretilemedi'
      await S.setCardsRendered(id, key, { error: message }, Date.now()).catch(() => undefined)
      throw err
    }
  },

  /** LİSTE STÜDYOSU: hazır parçaları tek MP4'te birleştirir (yeniden kodlamadan). */
  'list.concat': async (a: Args): Promise<ReelJobOut> => {
    const id = str(a.id)
    const key = str(a.key)
    const uid = str(a.uid)
    const [S, M] = await Promise.all([import('@/lib/listStudio/listStore'), import('@/lib/listStudio/listModel')])
    const l = await S.getList(id)
    if (!l) throw new Error('Liste bulunamadı')
    if (M.listRenderKey(l) !== key) throw new Error('Liste değişti; videoyu yeniden oluşturun')
    const ids = M.segmentIds(l)
    const missing = M.segmentsToRender(l)
    if (missing.length) throw new Error(`${missing.length} parça henüz hazır değil`)
    try {
      const out = await S.concatSegments(l, key, ids.map((s) => l.segments[s]!.url))
      const seconds = out.seconds || Math.round(M.listTotalMs(l) / 100) / 10
      const stored = await S.setListRendered(id, key, { ...out, seconds }, Date.now())
      await S.listAudit(uid, 'lists.render', l, { seconds, parts: ids.length, reused: out.reused, stored })
      return { result: { ...out, seconds, stored } }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Liste videosu birleştirilemedi'
      await S.setListRendered(id, key, { error: message }, Date.now()).catch(() => undefined)
      throw err
    }
  },

  /** Konu → Video, 1-minute video in one job. */
  'story.render': async (a: Args): Promise<ReelJobOut> => {
    const id = str(a.id)
    const uid = str(a.uid)
    const [R, { getStory }] = await Promise.all([import('@/lib/story/storyRender'), import('@/lib/story/storyStore')])
    const p = await getStory(id)
    const out = await R.renderAndStore(id)
    await writeSocialAudit({ actorId: uid, action: 'story.render', entityType: 'storyProject', entityId: id, meta: { seconds: out.seconds, reused: out.reused, stored: out.stored, voice: out.voiceEngine, scenes: p?.scenes.length ?? 0 } })
    return { result: { ...out, project: await getStory(id) } }
  },

  /** Konu → Video, long video: narration + part plan. */
  'story.prepare': async (a: Args): Promise<ReelJobOut> => {
    const id = str(a.id)
    const R = await import('@/lib/story/storyRender')
    try {
      const plan = await R.prepareLongRender(id)
      return { result: { phase: 'prepare', parts: plan.ranges.length } }
    } catch (err) {
      await R.failRender(id, err)
      throw err
    }
  },

  /** Konu → Video, long video: one part. */
  'story.part': async (a: Args): Promise<ReelJobOut> => {
    const id = str(a.id)
    const R = await import('@/lib/story/storyRender')
    try {
      return { result: await R.renderLongPart(id, num(a.part)) }
    } catch (err) {
      await R.failRender(id, err)
      throw err
    }
  },

  /** Konu → Video, long video: join the parts. */
  'story.finish': async (a: Args): Promise<ReelJobOut> => {
    const id = str(a.id)
    const uid = str(a.uid)
    const [R, { getStory }] = await Promise.all([import('@/lib/story/storyRender'), import('@/lib/story/storyStore')])
    const p = await getStory(id)
    try {
      const out = await R.finishLongRender(id)
      await writeSocialAudit({ actorId: uid, action: 'story.render', entityType: 'storyProject', entityId: id, meta: { seconds: out.seconds, stored: out.stored, voice: out.voiceEngine, scenes: p?.scenes.length ?? 0, parts: num(a.parts), format: p?.format, targetMin: p?.targetMin } })
      return { result: { ...out, project: await getStory(id) } }
    } catch (err) {
      await R.failRender(id, err)
      throw err
    }
  },
} as const

export type ReelJobHandlerName = keyof typeof REEL_JOB_HANDLERS

export function isReelJobHandlerName(v: unknown): v is ReelJobHandlerName {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(REEL_JOB_HANDLERS, v)
}

export async function runReelJobHandler(name: ReelJobHandlerName, args: Args): Promise<ReelJobOut> {
  return REEL_JOB_HANDLERS[name](args)
}
