/**
 * AI STÜDYO (kendi GPU sunucumuz)
 *   GET  /api/admin/ai-studio → GPU durumu, işler (+ çıktı bağlantıları), bakiye
 *   POST /api/admin/ai-studio { action: 'job', type, text, … }   → iş oluştur, GPU kapalıysa aç
 *                              { action: 'gpu-start' | 'gpu-stop' | 'keep-warm' }
 *                              { action: 'cancel', id }
 *                              { action: 'film-plan' | 'long-plan' | 'lyrics' | 'sunum-plan' | 'skec-plan', … } → AI metin planı (önizleme / düzeltme için)
 *                              { action: 'cast-save' | 'cast-delete' } → skeç karakter kütüphanesi
 *   KÜTÜPHANE                  { action: 'rename', id, title } · { action: 'delete', ids[] } · { action: 'retry', id }
 *                              { action: 'to-project', id, index } → Medya Merkezi projesi (düzenle / paylaş)
 *                              { action: 'to-music', id, index, name? } → Müzik deposu (haber videolarında kullanılır)
 *   GET ?limit=1–300 (varsayılan 150)
 *   ÜCRETLİ İŞ                 { action: 'quote', type, …, paid: { provider, model } } → toplam tutar; 'job' ve 'retry' onaylanan tutarı ister
 *   KİRALIK KART (Vast.ai)    { action: 'card-offers', kind, maxUsd } → ilanlar (kart açmaz) · { action: 'card-rent', kind, offerId, usdPerHr, maxUsd, idleMinutes, closeAfterJob }
 *                              { action: 'card-stop', kind } · { action: 'card-set', kind, idleMinutes?, closeAfterJob? } · iş: { action: 'job', …, place: 'kart' }
 *   STOK ARŞİVİ               { action: 'stock-search', q, kind, orientation } · { action: 'stock-add', kind, id } → Medya Merkezi projesi
 * Bütün işler, ücretsiz motor açıksa (API_GATEWAY_MEDIA_ENABLED) GPU'ya hiç gitmez.
 * Yalnız sosyal hesap / medya yöneticileri.
 */
import { after } from 'next/server'
import { json, readJsonBody, requireAccountManager } from '@/lib/social/accounts/connect/routeHelpers'
import { AI_LIMITS, AVATAR_PRESETS, MUSIC_LANGS, cleanJobTitle, isAiJobId, isNewsId, type MusicLang, type NewsAiBroll, parseJobRequest, estimateSeconds, isLiveJob, isVideoPath, type AiJobInput, type AiJobType } from '@/lib/aiStudio/model'
import { planBroll, planFilm, planLong, planSkec, planSunum, writeLyrics } from '@/lib/aiStudio/filmPlan'
import { PRESENTATION_LIMITS, SKEC_CAST_PRESETS, parseCast, parseCastMember, type SunumPlan } from '@/lib/aiStudio/presentation'
import { getBalance, runpodConfigured } from '@/lib/aiStudio/runpod'
import {
  cancelJob,
  createJob,
  getJob,
  ensureGpu,
  gpuWatchdog,
  keepWarm,
  listJobs,
  getVoice,
  listVoices,
  shutdownGpu,
  siteBase,
  withUrls,
  DEFAULT_PRESENTER_URL,
  presetImageUrl,
  getGpuLog,
  newsMediaForSunum,
  listSkecCast,
  saveSkecCast,
  deleteSkecCast,
  renameJob,
  deleteJobs,
  retryJob,
  jobOutput,
  copyOutputToProject,
  auditShare,
  readUrl,
} from '@/lib/aiStudio/store'

import { downloadStock, engineStatus, mediaEngineOn, searchStock } from '@/lib/apiCenter/media'
import { ApiCenterError } from '@/lib/apiCenter/types'
import { freeCapacity, freeEstimate, freeUnsupported, providerProblem, serviceKind } from '@/lib/aiStudio/freeCapacity'
import { paidKind, usdText } from '@/lib/aiStudio/paid'
import { NO_SERVICE, advanceApiJob, checkedImage, createApiJob, isDueApiJob, isPlayableMp4, quoteJob, runDueApiJobs } from '@/lib/aiStudio/apiEngine'
import { CardError, cardOffers, cardView, closeCard, createCardJob, publicBase, rentCard, setCard, tendOpenCards } from '@/lib/aiStudio/card'
import { CARDS, isCardKind } from '@/lib/aiStudio/cardRules'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

/** Ücretsiz motor açıkken bütün işler ona gider; yapılamıyorsa neden döner (ücretli GPU'ya sessizce geçilmez). */
async function apiEngineFor(type: AiJobType, input: AiJobInput = { text: '' }): Promise<{ on: boolean; error?: string }> {
  if (!mediaEngineOn()) return input.paid ? { on: true, error: 'AI servisleri kapalı; ücretli iş gönderilemez.' } : type === 'yazi' ? { on: true, error: 'Yazıya dökme için API motoru açık olmalı.' } : { on: false }
  const no = freeUnsupported(type, input)
  if (no) return { on: true, error: no }
  const status = await engineStatus()
  const c = freeCapacity(status, type, input.sourcePath ? isVideoPath(input.sourcePath) : undefined, { sfx: input.musicKind === 'efekt', paid: input.paid ? paidKind(type, input) : null })
  const picked = input.paid ? null : providerProblem(status, serviceKind(type, { sourceIsVideo: isVideoPath(input.sourcePath ?? ''), sfx: input.musicKind === 'efekt' }), input.provider)
  if (picked) return { on: true, error: picked }
  if (!c || c.ready) return { on: true }
  return { on: true, error: `${NO_SERVICE} Eksik: ${c.missing.join(', ')}.` }
}
/** Onaylanan tutar bugünkü fiyata yetiyor mu? Yetmiyorsa yeni tutar gösterilir, iş açılmaz. */
async function paidApproval(type: AiJobType, input: AiJobInput): Promise<Response | null> {
  if (!input.paid) return null
  const r = await quoteJob(type, input, input.paid)
  if (!r.ok) return json({ error: r.error, code: 'paid' }, 409)
  if (r.usd > input.paid.maxUsd + 1e-6) return json({ error: `Tutar değişti: ${usdText(r.usd)}. Yeniden onaylayın.`, code: 'price_changed', usd: r.usd }, 409)
  return null
}
const cardProblem = (e: unknown): Response => {
  if (e instanceof CardError) return json({ error: e.message, code: e.code, ...e.extra }, e.status)
  console.error('[ai-studio] kart', e instanceof Error ? e.message : 'hata')
  return json({ error: 'Kart işlemi tamamlanamadı; durumu yenileyip denetleyin.', code: 'card' }, 500)
}
const runLater = (ids: string[]) => after(async () => { for (const id of ids) await advanceApiJob(id) })

export async function GET(request: Request) {
  const auth = await requireAccountManager(request, { mutation: false })
  if ('response' in auth) return auth.response
  const configured = runpodConfigured()
  const presenterUrl = DEFAULT_PRESENTER_URL
  const limit = Number(new URL(request.url).searchParams.get('limit')) || 150
  const [wd, jobs, balance, voices, gpuLog, cast] = await Promise.all([
    configured ? gpuWatchdog().catch((e) => ({ gpu: null, stopped: null, error: (e as Error).message })) : Promise.resolve(null),
    listJobs(limit),
    configured ? getBalance() : Promise.resolve(null),
    listVoices().catch(() => []),
    getGpuLog().catch(() => null),
    listSkecCast().catch(() => []),
  ])
  // Açık stüdyo ekranı bekleyen işleri de ilerletir; zamanlayıcının 5 dakikası beklenmez.
  if (mediaEngineOn() && jobs.some((j) => isDueApiJob(j))) after(() => runDueApiJobs(3).then(() => undefined))
  // AVATAR GALERİSİ: hazır özgün sunucular + Karakter Stüdyosu'nda onaylı, resmi olan karakterler
  const chars = await import('@/lib/characters/characterStore')
    .then((m) => m.listCharacters({ status: 'onayli' }))
    .catch(() => [])
  const card = await cardView().catch(() => null)
  if (card && Object.values(card.cards).some((c) => c.status !== 'kapali')) after(() => tendOpenCards())
  return json({
    configured,
    card,
    freeEngine: await engineStatus().catch(() => null),
    gpu: wd && 'gpu' in wd ? wd.gpu : null,
    stopped: wd?.stopped ?? null,
    jobs: await withUrls(jobs),
    balance,
    presenterUrl,
    gpuLog,
    avatars: await Promise.all(AVATAR_PRESETS.map(async (p) => ({ id: p.id, name: p.name, look: p.look, gender: p.gender, url: await presetImageUrl(p.id, 12 * 60).catch(() => '') }))),
    characters: chars
      .filter((c) => c.image)
      .slice(0, 60)
      .map((c) => ({ id: c.id, name: c.name, role: c.role, path: c.image!.path, url: c.image!.url })),
    voices: voices.filter((v) => v.status === 'onayli').map((v) => ({ id: v.id, name: v.name, gender: v.gender })),
    // ÇİZGİ SKEÇ karakter kütüphanesi: hazır özgün karakterler + editörün ekledikleri
    skecCast: [...SKEC_CAST_PRESETS.map((c) => ({ ...c, preset: true })), ...cast.map((c) => ({ ...c, preset: false }))],
  })
}

/** Spikerli sunum: haber (varsa) + spiker adı + kategori etiketi / rengi. */
async function sunumContext(input: { text: string; newsId?: string | null; presetId?: string | null }, presenterName: unknown) {
  const preset = AVATAR_PRESETS.find((p) => p.id === input.presetId)
  const name = (preset?.name ?? (typeof presenterName === 'string' ? presenterName.replace(/\s+/g, ' ').trim().slice(0, 40) : '')) || 'NaHaber'
  if (!input.newsId) return { name, photoCount: 0, news: { headline: input.text.slice(0, 200), summary: input.text, body: '' }, tag: 'Gündem', accent: '#e31b23' }
  const m = await newsMediaForSunum(input.newsId)
  if (!m.news) throw new Error('Haber bulunamadı')
  const { categoryLook, LOOK_LABEL, lookIdFor } = await import('@/lib/reels/categoryLook')
  const look = categoryLook({ categoryId: m.news.categoryId, breaking: m.news.breaking })
  return { name, photoCount: m.urls.length, news: m.news, tag: look.chipText ?? LOOK_LABEL[lookIdFor(m.news.categoryId)], accent: look.accent }
}

export async function POST(request: Request) {
  const auth = await requireAccountManager(request, { mutation: true })
  if ('response' in auth) return auth.response
  const body = await readJsonBody(request)
  const action = body.action

  if (action === 'quote') {
    const p = parseJobRequest({ ...body, paid: { ...(body.paid as object), maxUsd: 1000 } })
    if (!p.ok) return json({ error: p.error, code: 'invalid' }, 400)
    const r = await quoteJob(p.type, p.input, p.input.paid!)
    return r.ok ? json({ usd: r.usd, calls: r.calls }) : json({ error: r.error, code: 'paid' }, 409)
  }
  if (action === 'job') {
    const p = parseJobRequest(body)
    if (!p.ok) return json({ error: p.error, code: 'invalid' }, 400)
    // Plan yazılmadan önce sorulur: üretilemeyecek iş için metin modeli çalışmaz.
    const onCard = p.input.place === 'kart'
    const free = onCard ? { on: false } : await apiEngineFor(p.type, p.input)
    if (free.error) return json({ error: free.error, code: 'no_service' }, 409)
    if (p.input.voiceId) {
      const v = await getVoice(p.input.voiceId)
      if (!v || v.status !== 'onayli') return json({ error: 'Bu ses henüz onaylanmadı (Seslendirme Stüdyosu → Ses klonlama)', code: 'invalid' }, 400)
    }
    if (onCard) {
      try {
        return json({ job: await createCardJob(auth.ctx.uid, p.type, p.input), card: true, gpuError: null })
      } catch (e) {
        return cardProblem(e)
      }
    }
    // FİLM: sahne planı yoksa AI çıkarır (editör önce «Sahne planı» ile görüp düzeltebilir)
    if (p.type === 'film' && !p.input.scenes) {
      try {
        const plan = await planFilm(p.input.text, { character: p.input.character })
        p.input.scenes = plan.scenes
        p.input.character = plan.character || p.input.character
      } catch (e) {
        return json({ error: (e as Error).message, code: 'plan' }, 422)
      }
    }
    // UZUN VİDEO: bölüm planı yoksa AI yazar
    if (p.type === 'uzun' && !p.input.longPlan) {
      try {
        p.input.longPlan = await planLong(p.input.text, p.input.minutes ?? 8, { look: p.input.look })
      } catch (e) {
        return json({ error: (e as Error).message, code: 'plan' }, 422)
      }
    }
    // SPİKERLİ SUNUM: plan yoksa AI yazar; plan varsa haber fotoğraf sayısına göre yeniden doğrulanır
    if (p.type === 'sunum') {
      try {
        const ctx = await sunumContext(p.input, body.presenterName)
        if (ctx.news && p.input.newsId) p.input.text = ctx.news.headline.slice(0, PRESENTATION_LIMITS.sunumTopic) || p.input.text
        const fix = (pl: SunumPlan): SunumPlan => ({ ...pl, name: ctx.name, tag: ctx.tag, accent: ctx.accent })
        if (p.input.sunumPlan) {
          const { parseSunumPlan } = await import('@/lib/aiStudio/presentation')
          const again = parseSunumPlan(p.input.sunumPlan, ctx.photoCount)
          if (!again) return json({ error: 'Sunum planı boş', code: 'invalid' }, 400)
          p.input.sunumPlan = fix(again)
        } else {
          p.input.sunumPlan = fix(await planSunum(ctx.news, { photoCount: ctx.photoCount, name: ctx.name, tag: ctx.tag, accent: ctx.accent }))
        }
      } catch (e) {
        return json({ error: (e as Error).message, code: 'plan' }, 422)
      }
    }
    if (p.type === 'skec') {
      for (const c of p.input.cast ?? []) {
        if (!c.voiceId) continue
        const v = await getVoice(c.voiceId)
        if (!v || v.status !== 'onayli') return json({ error: `${c.name}: seçilen ses henüz onaylanmadı`, code: 'invalid' }, 400)
      }
      if (!p.input.skecPlan) {
        try {
          p.input.skecPlan = await planSkec(p.input.text, p.input.cast ?? [])
        } catch (e) {
          return json({ error: (e as Error).message, code: 'plan' }, 422)
        }
      }
    }
    if (p.type === 'ceviri' && p.input.videoItemId) {
      const { libraryVideoForReel } = await import('@/lib/reels/libraryVideo')
      const lv = await libraryVideoForReel(p.input.videoItemId!)
      if ('error' in lv) return json({ error: lv.error, code: 'invalid' }, 400)
    }
    if (free.on) {
      const stop = await paidApproval(p.type, p.input)
      if (stop) return stop
      const job = await createApiJob(auth.ctx.uid, p.type, p.input)
      runLater([job.id])
      return json({ job: { ...job, api: undefined }, free: !p.input.paid, paidUsd: p.input.paid?.maxUsd ?? null, estimateSec: freeEstimate(p.type, p.input), gpuError: null })
    }
    const job = await createJob(auth.ctx.uid, p.type, p.input)
    let gpuError: string | null = null
    try {
      await ensureGpu(siteBase(request))
    } catch (e) {
      gpuError = (e as Error).message
    }
    return json({ job, estimateSec: estimateSeconds(p.type, p.input), gpuError })
  }
  if (action === 'film-plan') {
    const story = typeof body.text === 'string' ? body.text.replace(/\s+/g, ' ').trim() : ''
    if (story.length < 10) return json({ error: 'Filmin hikâyesini yazın', code: 'invalid' }, 400)
    try {
      const n = Number(body.scenes)
      return json(await planFilm(story, { character: typeof body.character === 'string' ? body.character : null, scenes: Number.isFinite(n) && n > 0 ? n : undefined }))
    } catch (e) {
      return json({ error: (e as Error).message, code: 'plan' }, 422)
    }
  }
  if (action === 'long-plan') {
    const topic = typeof body.text === 'string' ? body.text.replace(/\s+/g, ' ').trim().slice(0, AI_LIMITS.longTopic) : ''
    if (topic.length < 10) return json({ error: 'Videonun konusunu yazın', code: 'invalid' }, 400)
    try {
      return json({ plan: await planLong(topic, Number(body.minutes) || 8, { look: body.look === 'illustrasyon' ? 'illustrasyon' : 'gercekci' }) })
    } catch (e) {
      return json({ error: (e as Error).message, code: 'plan' }, 422)
    }
  }
  if (action === 'sunum-plan') {
    const p = parseJobRequest({ ...body, type: 'sunum', sunumPlan: undefined })
    if (!p.ok) return json({ error: p.error, code: 'invalid' }, 400)
    try {
      const ctx = await sunumContext(p.input, body.presenterName)
      const plan = await planSunum(ctx.news, { photoCount: ctx.photoCount, name: ctx.name, tag: ctx.tag, accent: ctx.accent })
      return json({ plan, photoCount: ctx.photoCount, headline: ctx.news.headline })
    } catch (e) {
      return json({ error: (e as Error).message, code: 'plan' }, 422)
    }
  }
  if (action === 'skec-plan') {
    const idea = typeof body.text === 'string' ? body.text.replace(/\s+/g, ' ').trim() : ''
    if (idea.length < 10) return json({ error: 'Skeçin fikrini yazın', code: 'invalid' }, 400)
    const cast = parseCast(body.cast)
    if (!cast) return json({ error: 'En az 2 karakter seçin', code: 'invalid' }, 400)
    try {
      return json({ plan: await planSkec(idea, cast) })
    } catch (e) {
      return json({ error: (e as Error).message, code: 'plan' }, 422)
    }
  }
  if (action === 'cast-save') {
    const c = parseCastMember({ ...(body.cast as object), seed: Number((body.cast as { seed?: unknown })?.seed) || Math.floor(Math.random() * 1_000_000_000) + 1 })
    if (!c) return json({ error: 'Karakterin adını ve görünüşünü (en az birkaç kelime, İngilizce daha iyi) yazın', code: 'invalid' }, 400)
    return json({ cast: await saveSkecCast(c, auth.ctx.uid) })
  }
  if (action === 'cast-delete') {
    const ok = await deleteSkecCast(typeof body.id === 'string' ? body.id : '')
    return ok ? json({ ok: true }) : json({ error: 'Hazır karakterler silinemez', code: 'invalid' }, 400)
  }
  if (action === 'lyrics') {
    const style = typeof body.text === 'string' ? body.text.trim() : ''
    if (style.length < 3) return json({ error: 'Önce müziğin tarzını yazın', code: 'invalid' }, 400)
    const lang: MusicLang = typeof body.musicLang === 'string' && body.musicLang in MUSIC_LANGS ? (body.musicLang as MusicLang) : 'tr'
    try {
      return json({ lyrics: await writeLyrics(style, typeof body.idea === 'string' ? body.idea : '', lang, Number(body.duration) || 60) })
    } catch (e) {
      return json({ error: (e as Error).message, code: 'plan' }, 422)
    }
  }
  // HABERE AI GÖRÜNTÜ (b-roll): haberin konusuna göre temsili klipler üret / listele / kaldır
  if (action === 'broll' || action === 'broll-state' || action === 'broll-remove') {
    const newsId = body.newsId
    if (!isNewsId(newsId)) return json({ error: 'Haber seçilmedi', code: 'invalid' }, 400)
    const { getAdminFirestore } = await import('@/lib/firebase/admin')
    const { Collections } = await import('@/lib/firebase/collections')
    const ref = getAdminFirestore().collection(Collections.NEWS).doc(newsId)
    const snap = await ref.get()
    if (!snap.exists) return json({ error: 'Haber bulunamadı', code: 'invalid' }, 404)
    const d = snap.data() as Record<string, unknown>
    const clips = (Array.isArray(d.aiBroll) ? d.aiBroll : []) as NewsAiBroll[]
    if (action === 'broll-remove') {
      const path = typeof body.path === 'string' ? body.path : ''
      await ref.update({ aiBroll: clips.filter((c) => c.path !== path) })
      return json({ ok: true })
    }
    const { reelSourceFromDoc } = await import('@/lib/reels/reelService')
    const { avoidIncidentFootage } = await import('@/lib/social/sensitiveNews')
    const src = reelSourceFromDoc(d)
    const sensitive = avoidIncidentFootage({ title: src.headline, summary: src.summary })
    if (action === 'broll') {
      // HASSAS HABER (10 Ara 2026): engel yok, karar editörün (eskiden 400 dönüyordu)
      const free = await apiEngineFor('video')
      if (free.error) return json({ error: free.error, code: 'no_service' }, 409)
      const n = Math.max(1, Math.min(3, Number(body.count) || 2))
      let shots: string[]
      try {
        shots = await planBroll({ headline: src.headline, summary: src.summary, category: src.category, place: src.place }, n)
      } catch (e) {
        return json({ error: (e as Error).message, code: 'plan' }, 422)
      }
      const jobs = []
      for (const text of shots) {
        const p = parseJobRequest({ type: 'video', text, videoSize: 'dikey', videoQuality: 'hizli', newsId })
        if (p.ok) jobs.push(await (free.on ? createApiJob : createJob)(auth.ctx.uid, p.type, p.input))
      }
      if (free.on) {
        runLater(jobs.map((j) => j.id))
        return json({ jobs: jobs.map((j) => ({ ...j, api: undefined })), free: true, gpuError: null, estimateSec: jobs.length * 180 })
      }
      let gpuError: string | null = null
      try {
        await ensureGpu(siteBase(request))
      } catch (e) {
        gpuError = (e as Error).message
      }
      return json({ jobs, gpuError, estimateSec: jobs.length * estimateSeconds('video', { text: '', videoQuality: 'hizli' }) })
    }
    // durum: bağlı klipler + bu haber için süren işler
    const [urls, recent] = await Promise.all([Promise.all(clips.map((c) => readUrl(c.path, 120).catch(() => ''))), listJobs(40)])
    if (mediaEngineOn() && recent.some((j) => isDueApiJob(j))) after(() => runDueApiJobs(3).then(() => undefined))
    return json({
      sensitive,
      clips: clips.map((c, i) => ({ ...c, url: urls[i] })),
      jobs: recent.filter((j) => j.input.newsId === newsId && (isLiveJob(j.status) || j.status === 'hata')).map((j) => ({ id: j.id, status: j.status, progress: j.progress, message: j.message, error: j.error, text: j.input.text })),
    })
  }
  // ───── KİRALIK KART ─────
  if (typeof action === 'string' && action.startsWith('card-')) {
    const kind = body.kind
    if (!isCardKind(kind)) return json({ error: 'Geçersiz kart türü', code: 'invalid' }, 400)
    try {
      if (action === 'card-offers') return json(await cardOffers(kind, body.maxUsd))
      if (action === 'card-rent') await rentCard(auth.ctx.uid, publicBase(request), { kind, offerId: body.offerId, usdPerHr: body.usdPerHr, maxUsd: body.maxUsd, idleMinutes: body.idleMinutes, closeAfterJob: body.closeAfterJob })
      else if (action === 'card-stop') return json({ closed: await closeCard(kind, 'Elle kapatıldı'), name: CARDS[kind].name })
      else if (action === 'card-set') await setCard(kind, body)
      else return json({ error: 'Bilinmeyen işlem', code: 'invalid' }, 400)
      return json({ ok: true })
    } catch (e) {
      return cardProblem(e)
    }
  }
  if (action === 'gpu-start') {
    try {
      const gpu = await ensureGpu(siteBase(request))
      await keepWarm()
      return json({ gpu })
    } catch (e) {
      return json({ error: (e as Error).message, code: 'gpu' }, 500)
    }
  }
  if (action === 'gpu-stop') {
    try {
      await shutdownGpu('elle')
      return json({ ok: true })
    } catch (e) {
      return json({ error: (e as Error).message, code: 'gpu' }, 500)
    }
  }
  if (action === 'keep-warm') {
    await keepWarm()
    return json({ ok: true })
  }
  // ───── KÜTÜPHANE ─────
  if (action === 'rename') {
    if (!isAiJobId(body.id)) return json({ error: 'Geçersiz iş', code: 'invalid' }, 400)
    const title = cleanJobTitle(body.title)
    return (await renameJob(auth.ctx.uid, body.id, title)) ? json({ ok: true, title }) : json({ error: 'İş bulunamadı', code: 'not_found' }, 404)
  }
  if (action === 'delete') {
    const ids = Array.isArray(body.ids) ? [...new Set(body.ids.filter(isAiJobId))] : []
    if (!ids.length || ids.length > 200) return json({ error: '1–200 iş seçilmeli', code: 'invalid' }, 400)
    return json(await deleteJobs(auth.ctx.uid, ids))
  }
  if (action === 'retry') {
    if (!isAiJobId(body.id)) return json({ error: 'Geçersiz iş', code: 'invalid' }, 400)
    const old = await getJob(body.id)
    if (old?.input.place === 'kart') {
      try {
        const r = await retryJob(auth.ctx.uid, body.id, createCardJob)
        return 'id' in r ? json({ job: r, card: true, gpuError: null }) : json({ error: r.error, code: 'invalid' }, 409)
      } catch (e) {
        return cardProblem(e)
      }
    }
    const free = old ? await apiEngineFor(old.type, old.input) : { on: false }
    if (free.error) return json({ error: free.error, code: 'no_service' }, 409)
    if (old?.input.paid) {
      // Yeniden denemek yeni harcamadır: aynı tutar bir kez daha onaylanır.
      if (Number(body.approveUsd) !== old.input.paid.maxUsd) return json({ error: `Bu iş ücretli: en çok ${usdText(old.input.paid.maxUsd)}. Yeniden onaylayın.`, code: 'paid_approval', usd: old.input.paid.maxUsd }, 409)
      const stop = await paidApproval(old.type, old.input)
      if (stop) return stop
    }
    const r = free.on ? await retryJob(auth.ctx.uid, body.id, createApiJob) : await retryJob(auth.ctx.uid, body.id)
    if (!('id' in r)) return json({ error: r.error, code: 'invalid' }, 409)
    if (free.on) {
      runLater([r.id])
      return json({ job: { ...r, api: undefined }, free: true, gpuError: null })
    }
    let gpuError: string | null = null
    try {
      await ensureGpu(siteBase(request))
    } catch (e) {
      gpuError = (e as Error).message
    }
    return json({ job: r, gpuError })
  }
  if (action === 'to-project' || action === 'to-music') {
    if (!isAiJobId(body.id)) return json({ error: 'Geçersiz iş', code: 'invalid' }, 400)
    const index = Math.max(0, Math.min(20, Math.round(Number(body.index) || 0)))
    const o = await jobOutput(body.id, index)
    if ('error' in o) return json({ error: o.error, code: 'invalid' }, 409)
    const name = (cleanJobTitle(body.name) ?? o.job.title ?? `${o.job.input.text}`.slice(0, 60)) || 'AI Stüdyo'
    if (action === 'to-music') {
      if (o.kind !== 'audio') return json({ error: 'Yalnız ses çıktısı müzik deposuna eklenir', code: 'invalid' }, 400)
      const { addTrackFromServerUrl } = await import('@/lib/reels/musicLibrary')
      const r = await addTrackFromServerUrl(auth.ctx.uid, await readUrl(o.path, 15), { name: name.slice(0, 60), categories: ['tum'] }, Date.now(), {
        kind: o.job.input.musicKind ?? 'muzik', provider: (o.job.made ?? o.job.api?.made)?.provider ?? 'NaHaber üretim sunucusu', model: (o.job.made ?? o.job.api?.made)?.model ?? 'bilinmiyor', commercialUse: (o.job.made ?? o.job.api?.made)?.license ?? 'UNKNOWN', generatedAt: o.job.finishedAt ?? o.job.createdAt, jobId: o.job.id,
      })
      if (!r.ok) return json({ error: r.message, code: 'music' }, r.status)
      await auditShare(auth.ctx.uid, body.id, 'music')
      return json({ track: { id: r.track.id, name: r.track.name } })
    }
    if (o.kind !== 'video' && o.kind !== 'image') return json({ error: 'Yalnız video ve görsel projeye eklenir', code: 'invalid' }, 400)
    const { createEditProject, addAssets } = await import('@/lib/edit/editStore')
    const now = Date.now()
    const p = await createEditProject(auth.ctx.uid, { aspect: 'original', title: `AI · ${name}`.slice(0, 80) }, now)
    if (!p.ok) return json({ error: p.message, code: p.code }, p.status)
    const url = await copyOutputToProject(auth.ctx.uid, p.value.id, o.path, o.kind)
    const a = await addAssets(auth.ctx.uid, p.value.id, { kind: 'upload', type: o.kind, url, name: name.slice(0, 80), credit: { kind: 'yapay-zeka', source: [(o.job.made ?? o.job.api?.made)?.provider, (o.job.made ?? o.job.api?.made)?.model].filter(Boolean).join(' · ') || 'NaHaber AI Stüdyo' } }, now)
    if (!a.ok) return json({ error: a.message, code: a.code }, a.status)
    await auditShare(auth.ctx.uid, body.id, 'project')
    return json({ projectId: p.value.id })
  }
  if (action === 'stock-search' || action === 'stock-add') {
    const kind = body.kind === 'video' ? 'video' : 'image'
    const source = typeof body.source === 'string' && /^[a-z0-9-]{2,40}$/.test(body.source) ? body.source : undefined
    try {
      if (action === 'stock-search') {
        const q = typeof body.q === 'string' ? body.q.replace(/\s+/g, ' ').trim().slice(0, 100) : ''
        if (q.length < 2) return json({ error: 'Aranacak sözcüğü yazın', code: 'invalid' }, 400)
        const orientation = body.orientation === 'vertical' || body.orientation === 'horizontal' ? body.orientation : 'all'
        return json({ items: await searchStock({ q, kind, orientation, source }) })
      }
      const id = typeof body.id === 'string' && /^\d{1,12}$/.test(body.id) ? body.id : null
      if (!id) return json({ error: 'Geçersiz dosya', code: 'invalid' }, 400)
      const { item, bytes } = await downloadStock(kind, id, source)
      const file = kind === 'image' ? await checkedImage(bytes) : isPlayableMp4(bytes) ? bytes : null
      if (!file) return json({ error: 'Dosya bozuk geldi; başka bir sonuç seçin.', code: 'invalid' }, 502)
      const { createEditProject, addAssets } = await import('@/lib/edit/editStore')
      const now = Date.now()
      const name = item.attribution.slice(0, 80)
      const p = await createEditProject(auth.ctx.uid, { aspect: 'original', title: `Stok · ${item.tags || id}`.slice(0, 80) }, now)
      if (!p.ok) return json({ error: p.message, code: p.code }, p.status)
      const url = await copyOutputToProject(auth.ctx.uid, p.value.id, { bytes: file, contentType: kind === 'video' ? 'video/mp4' : 'image/jpeg' }, kind)
      const a = await addAssets(auth.ctx.uid, p.value.id, { kind: 'upload', type: kind, url, name, credit: { kind: 'arsiv', source: item.pageUrl, author: item.author, license: item.license, licenseUrl: item.licenseUrl, attribution: item.attribution } }, now)
      if (!a.ok) return json({ error: a.message, code: a.code }, a.status)
      return json({ projectId: p.value.id })
    } catch (e) {
      if (e instanceof ApiCenterError) return json({ error: e.message, code: e.code }, e.httpStatus)
      throw e
    }
  }
  if (action === 'cancel') {
    if (!isAiJobId(body.id)) return json({ error: 'Geçersiz iş', code: 'invalid' }, 400)
    return json({ ok: await cancelJob(body.id) })
  }
  return json({ error: 'Bilinmeyen işlem', code: 'invalid' }, 400)
}
