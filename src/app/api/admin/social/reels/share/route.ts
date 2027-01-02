/**
 * GET  /api/admin/social/reels/share?newsId=&format=reel|video_story → accounts the
 *      signed-in user may use for this news video (same rules as the Post/Hikâye pickers).
 * POST /api/admin/social/reels/share { newsId, accountId, format? , force? } → build (or
 *      reuse) the news video and publish it to ONE account through the shared ledger
 *      (publishOneSocial mode 'reel' | 'video_story', trigger 'studio'). The client calls
 *      this once per selected account, so each account has its own time budget.
 * POST { newsId, prepare: true } → only build (or reuse) the video + cover first, so the
 *      per-account requests stay well inside the 100 s edge timeout (REELS-5).
 */
import { resolveTemplateId } from '@/lib/reels/reelTemplates'
import { createHash } from 'node:crypto'
import { parseVideoSignature } from '@/lib/reels/digestService'
import { requireActor } from '@/lib/social/accounts/connect/actorRoute'
import { json, readJsonBody } from '@/lib/social/accounts/connect/routeHelpers'
import type { VideoFormat } from '@/lib/social/accounts/capabilities'
import { manualTargetsForNews } from '@/lib/social/accounts/manualTargets'
import { publishOneSocial } from '@/lib/social/publishOneSocial'
import { isReelJobId, readReelJob, reelJobId, startReelJob, voiceTextTag } from '@/lib/reels/reelJobs'
import { runReelJobHandler } from '@/lib/reels/reelJobHandlers'
import { tidyVoiceText, voiceTextCeiling, voiceTextKind, voiceTextProblem } from '@/lib/reels/voiceTextRules'
import { parseVoiceAction, parseVoiceOptions } from '@/lib/reels/voiceEditor/options'
import { recordTemplateUse } from '@/lib/reels/templatePrefsStore'
import { after } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
// REELS-11: a reel from the story's own video (download + decode + encode) needs more than
// 300 s on one vCPU; Vercel Pro + Fluid allows 800 s. Photo reels still finish in ~1–2 min.
export const maxDuration = 800

const NEWS_RE = /^[A-Za-z0-9_-]{4,128}$/
/** Platforms that take the rendered news video (YouTube / Threads: reel only — manualTargetCheck refuses video_story). */
const VIDEO_PLATFORMS = new Set<string>(['instagram', 'facebook', 'youtube', 'threads'])
const fmtOf = (v: unknown): VideoFormat => (v === 'video_story' ? 'video_story' : 'reel')
/** KAYDIRMALI VİDEO GÖNDERİ: format 'carousel' → defterde Instagram «gönderi» biçimi */
const isCarousel = (v: unknown) => v === 'carousel'

export async function GET(request: Request) {
  const auth = await requireActor(request, { mutation: false })
  if ('response' in auth) return auth.response
  const url = new URL(request.url)
  // MÜZİK-SEÇİMİ (27.11.2026): hassas haber uyarısı kaldırıldı (kullanıcı kararı); eski istemciler için boş döner
  if (url.searchParams.get('notice') === '1') return json({ notice: null })
  // REELS-12: poll a background build / share (?job=…); only the user who started it
  const job = url.searchParams.get('job')
  if (job !== null) {
    if (!isReelJobId(job)) return json({ error: 'job geçersiz' }, 400)
    const j = await readReelJob(job)
    if (!j || j.by !== auth.actor.uid) return json({ error: 'İş bulunamadı' }, 404)
    return json({ job: { jobId: j.jobId, status: j.status, result: j.result, error: j.error, httpStatus: j.httpStatus } })
  }
  const newsId = url.searchParams.get('newsId') ?? ''
  if (!NEWS_RE.test(newsId)) return json({ error: 'newsId gerekli' }, 400)
  const carouselGet = isCarousel(url.searchParams.get('format'))
  const r = await manualTargetsForNews(auth.actor, newsId, [carouselGet ? 'post' : fmtOf(url.searchParams.get('format'))], Date.now(), { republish: url.searchParams.get('republish') === '1' })
  if (!r.ok) return json({ error: r.code, code: r.code }, r.status)
  return json({
    accounts: r.options
      .filter((o) => (carouselGet ? o.platform === 'instagram' : VIDEO_PLATFORMS.has(o.platform)))
      .map((o) => ({ accountId: o.accountId, platform: o.platform, displayName: o.displayName, username: o.username, selectable: o.selectable, reason: o.reason, matchReason: o.matchReason ?? null })),
  })
}

export async function POST(request: Request) {
  const auth = await requireActor(request, { mutation: true })
  if ('response' in auth) return auth.response
  const body = await readJsonBody(request)
  const newsId = typeof body.newsId === 'string' ? body.newsId.trim() : ''
  const accountId = typeof body.accountId === 'string' ? body.accountId.trim() : ''
  const format = fmtOf(body.format)
  // İMZA: NaHaber (varsayılan) · imzasız · özel — NaHaber dışında ayrı video, NaHaber bağlantısız metin
  const signature = parseVideoSignature(body.signature)
  const sigTag = signature.mode === 'nahaber' ? [] : [`sig${createHash('sha1').update(JSON.stringify(signature)).digest('hex').slice(0, 8)}`]
  // DİL: Türkçe varsayılan; en / ru / de seçilirse video ve açıklama o dilde
  const lang = typeof body.lang === 'string' && /^(en|ru|de)$/.test(body.lang) ? body.lang : null
  // VİDEO TARZI (Aralık 2026): verilmezse / «auto» → AI medya editörü malzemeye göre seçer
  // ORİJİNAL VİDEO: haber videosu değiştirilmeden paylaşılır (render yok)
  // KAYITLI: Kaydedilenler'deki hazır video olduğu gibi paylaşılır (render yok, müzik/imza/dil yok)
  const style = typeof body.style === 'string' && (body.style === 'kart' || body.style === 'orijinal_video' || body.style === 'kayitli') ? body.style : resolveTemplateId(body.style)
  if (!NEWS_RE.test(newsId)) return json({ error: 'newsId gerekli' }, 400)
  // Tanınmayan biçim Reels'e, tanınmayan şablon «Otomatik»e çevrilip başka bir video üretilmesin
  if (body.format != null && body.format !== 'reel' && body.format !== 'video_story' && !isCarousel(body.format)) return json({ error: 'Bu biçim video olarak hazırlanamaz', code: 'format_mismatch' }, 400)
  if (typeof body.style === 'string' && body.style && body.style !== 'auto' && !style) return json({ error: 'Bu şablon video şablonu değil', code: 'template_mismatch' }, 400)
  if (isCarousel(body.format)) return carouselPost(auth.actor, body, newsId, accountId, signature, sigTag)
  // YENİDEN GÖNDER (28 Ara 2026): force → yayımlanmış hesap da hedef olabilir; defter kaydı force ile aşılır
  const r = await manualTargetsForNews(auth.actor, newsId, [format], Date.now(), { republish: body.force === true })
  if (!r.ok) return json({ error: r.code, code: r.code }, r.status)
  // MÜZİK (18 Ara 2026): editörün «Müzikli / Müziksiz» seçimi paylaşırken de geçerli (hazırlanan video yeniden kullanılır)
  const shareMusic = body.music === 'off' ? 'off' : body.music === 'on' ? 'on' : null
  // SESLENDİRME METNİ ADIMI: video üretilmeden önce okunacak metni hazırlar (video / ses üretilmez)
  if (body.draftText === true) return draftText(newsId, auth.actor.uid, style, body)
  const kind = voiceTextKind(style)
  const voiceText = kind !== 'none' && typeof body.voiceText === 'string' && body.voiceText.trim() ? tidyVoiceText(body.voiceText, kind) : null
  const badText = voiceText ? voiceTextProblem(voiceText, kind, voiceTextCeiling(kind)) : null
  if (badText) return json({ error: badText, code: 'voice_text' }, 400)
  if (body.prepare === true) {
    if (!r.options.some((o) => o.selectable && VIDEO_PLATFORMS.has(o.platform))) return json({ error: 'Bu haber için kullanılabilir hesap yok', code: 'not_found' }, 404)
    // REELS-12: build in the background; the client polls ?job= (a video reel can take minutes)
    const uid = auth.actor.uid
    // MÜZİK-SEÇİMİ: editör «Müzikli / Müziksiz» seçer (verilmezse eskisi gibi ayardaki müzik)
    const music = body.music === 'off' ? 'off' : body.music === 'on' ? 'on' : null
    const job = await startReelJob({
      jobId: reelJobId(['build', newsId, ...(music ? [music] : []), ...sigTag, ...(lang ? [lang] : []), ...(style ? [style] : []), ...voiceTextTag(voiceText)]),
      kind: 'build',
      newsId,
      by: uid,
      run: () => runReelJobHandler('reels.prepare', { newsId, uid, music, signature, lang, style, voiceText }),
      // FinOps 13 Dec 2026: imzalı / dilli / şablonlu video da Railway'de üretilebilir. reel-worker
      // artık production dalından her push'ta otomatik deploy oluyor (aynı kod), 'reels.prepare'
      // signature / lang / style argümanlarını zaten okuyor. Eskiden bu üç durumda iş hep Vercel'de
      // kalıyordu; stüdyo şablonu varsayılan seçtiği için neredeyse hiçbir iş Railway'e gitmiyordu.
      remote: {
        handler: 'reels.prepare',
        args: { newsId, uid, music, ...(sigTag.length ? { signature } : {}), ...(lang ? { lang } : {}), ...(style ? { style } : {}), ...(voiceText ? { voiceText } : {}) },
      },
    })
    return json({ job }, 202)
  }
  const target = r.options.find((o) => o.accountId === accountId)
  if (!target || !VIDEO_PLATFORMS.has(target.platform)) return json({ error: 'Bu hesap bu haber için kullanılamaz', code: 'not_found' }, 404)
  // Tek kimlik: süren işi arayan yer ile işi başlatan yer ayrışırsa ikinci «Paylaş» işi bulamaz
  const shareJobId = reelJobId(['share', newsId, target.accountId, format, ...(lang ? [lang] : []), ...(style ? [style] : [])])
  if (!target.selectable) {
    // REELS-JOIN (24 Kas): the same user pressed «Paylaş» again (double click, menu reopened)
    // while this account's publish is still running → follow that run instead of reporting
    // a false «Önceki deneme sürüyor» failure. Nothing is published twice (ledger lock).
    if (body.async === true && target.code === 'uncertain_previous_attempt') {
      const running = await readReelJob(shareJobId)
      if (running && running.status === 'running' && running.by === auth.actor.uid) {
        return json({ job: { jobId: running.jobId, status: running.status, result: null, error: null, httpStatus: null }, joined: true }, 202)
      }
    }
    return json({ error: target.reason ?? 'Hesap seçilemez', code: target.code }, 409)
  }
  // ŞABLON TERCİHİ (9 Ara): editörün seçtiği şablon kategori / il bazında kaydedilir (öneri motoru)
  if (style && style !== 'kayitli') after(() => recordTemplateUse(auth.actor.uid, newsId, style).catch(() => false))
  if (body.async === true) {
    // REELS-12: publish in the background (Instagram video processing alone can take ~2 min)
    const uid = auth.actor.uid
    // ÇİZİM SIRASI: iş 800 s'de kesilir; 30 s pay bırakılır
    const reelDeadlineAt = Date.now() + (maxDuration - 30) * 1000
    const job = await startReelJob({
      jobId: shareJobId,
      kind: 'share',
      newsId,
      by: uid,
      run: async () => {
        const result = await publishOneSocial(newsId, {
          mode: format,
          targets: { [target.platform]: target.accountId },
          manual: true,
          actorUid: uid,
          force: body.force === true,
          trigger: 'studio',
          reelDeadlineAt,
          ...(sigTag.length ? { reelSignature: signature } : {}),
          ...(lang ? { reelLang: lang } : {}),
          ...(style ? { reelTemplate: style } : {}),
          ...(shareMusic ? { reelMusic: shareMusic } : {}),
          ...(voiceText ? { reelVoiceText: voiceText } : {}),
        })
        return {
          result: { result, platform: target.platform, accountId: target.accountId, format },
          httpStatus: result.ok ? 200 : result.skipped ? 409 : 502,
        }
      },
    })
    return json({ job }, 202)
  }
  const result = await publishOneSocial(newsId, {
    mode: format,
    targets: { [target.platform]: target.accountId },
    manual: true,
    actorUid: auth.actor.uid,
    force: body.force === true,
    trigger: 'studio',
    ...(sigTag.length ? { reelSignature: signature } : {}),
    ...(lang ? { reelLang: lang } : {}),
    ...(style ? { reelTemplate: style } : {}),
    ...(shareMusic ? { reelMusic: shareMusic } : {}),
    ...(voiceText ? { reelVoiceText: voiceText } : {}),
  })
  return json({ result, platform: target.platform, accountId: target.accountId, format }, result.ok ? 200 : result.skipped ? 409 : 502)
}

/**
 * Okunacak / ekrana yazılacak metin. Seste yapılan sözcük değişiklikleri (nötr dil, parti tam adı, yaş) burada
 * uygulanır: editör tam olarak okunacak sözcükleri görür ve onayladıktan sonra metne dokunulmaz.
 */
async function draftText(newsId: string, uid: string, style: string | null, body: Record<string, unknown>) {
  if (voiceTextKind(style) === 'none') return json({ text: '', kind: 'none', source: 'rules' })
  // NAHABER VOICE EDITOR: seçenekler ve metin işlemi (daha kısa, daha doğal…)
  const voiceEditor = parseVoiceOptions(body.voiceOptions)
  const actionId = parseVoiceAction(body.voiceAction)
  const actionText = typeof body.actionText === 'string' ? tidyVoiceText(body.actionText, 'spoken').slice(0, 4000) : ''
  if (actionId && actionText.length < 25) return json({ error: 'Düzenlenecek metin çok kısa' }, 400)
  try {
    const [{ buildReelForNews }, { approvalDraft }] = await Promise.all([import('@/lib/reels/reelService'), import('@/lib/reels/approvalDraft')])
    const b = await buildReelForNews(newsId, { by: uid, dryRun: true, voiceEditor, ...(actionId ? { voiceAction: { id: actionId, text: actionText } } : {}), ...(style ? { template: style } : {}) })
    const kind = voiceTextKind(b.template ?? style)
    const text = b.voiceText ?? ''
    return json({ text: kind === 'intro' ? text : approvalDraft(text, voiceEditor.limit, b.voiceSource?.title), kind, source: b.editor ?? 'rules', ref: b.voiceSource ?? null, voice: b.voice ?? null, prompt: b.voicePrompt ?? null })
  } catch (err) {
    console.error('[reels] metin hazırlanamadı', newsId, err instanceof Error ? err.message : err)
    if (err instanceof Error && err.name === 'VoiceActionError') return json({ error: err.message, code: 'voice_action' }, 422)
    return json({ error: 'Metin hazırlanamadı. Yeniden deneyin.' }, 500)
  }
}

/**
 * KAYDIRMALI VİDEO GÖNDERİ (18 Ara 2026): { format: 'carousel', prepare: true } kareleri hazırlar (arka plan işi);
 * { format: 'carousel', accountId, async: true } tek Instagram hesabına gönderir (defter: «gönderi»).
 */
async function carouselPost(actor: Parameters<typeof manualTargetsForNews>[0], body: Record<string, unknown>, newsId: string, accountId: string, signature: ReturnType<typeof parseVideoSignature>, sigTag: string[]) {
  const r = await manualTargetsForNews(actor, newsId, ['post'], Date.now())
  if (!r.ok) return json({ error: r.code, code: r.code }, r.status)
  const uid = actor.uid
  if (body.prepare === true) {
    if (!r.options.some((o) => o.selectable && o.platform === 'instagram')) return json({ error: 'Bu haber için kullanılabilir Instagram hesabı yok', code: 'not_found' }, 404)
    const job = await startReelJob({
      jobId: reelJobId(['carousel', newsId, ...sigTag]),
      kind: 'build',
      newsId,
      by: uid,
      run: () => runReelJobHandler('reels.carousel', { newsId, uid, ...(sigTag.length ? { signature } : {}) }),
      remote: { handler: 'reels.carousel', args: { newsId, uid, ...(sigTag.length ? { signature } : {}) } },
    })
    return json({ job }, 202)
  }
  const target = r.options.find((o) => o.accountId === accountId)
  if (!target || target.platform !== 'instagram') return json({ error: 'Kaydırmalı video gönderi yalnız Instagram hesaplarına gönderilir', code: 'not_found' }, 404)
  if (!target.selectable) return json({ error: target.reason ?? 'Hesap seçilemez', code: target.code }, 409)
  const reelDeadlineAt = Date.now() + (maxDuration - 30) * 1000
  const run = async () => {
    const { publishVideoCarouselOne } = await import('@/lib/social/reelPublish')
    const result = await publishVideoCarouselOne(newsId, {
      targets: { instagram: target.accountId },
      manual: true,
      actorUid: uid,
      force: body.force === true,
      trigger: 'studio',
      reelDeadlineAt,
      ...(sigTag.length ? { reelSignature: signature } : {}),
    })
    return { result: { result, platform: target.platform, accountId: target.accountId, format: 'carousel' }, httpStatus: result.ok ? 200 : result.skipped ? 409 : 502 }
  }
  if (body.async !== true) {
    const o = await run()
    return json(o.result, o.httpStatus)
  }
  const job = await startReelJob({ jobId: reelJobId(['share', newsId, target.accountId, 'carousel']), kind: 'share', newsId, by: uid, run })
  return json({ job }, 202)
}
