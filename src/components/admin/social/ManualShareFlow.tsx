'use client'

/**
 * Manual multi-account share flow (Görev 18 EK) — one implementation for the
 * news list popover (desktop), the mobile share sheet and the composer:
 *
 *   1. pick: ComposerTargetPicker (checkboxes, nothing preselected)
 *   2. confirm: news + format + every target account listed explicitly
 *   3. send: one request → server validates EVERY target, runs them in
 *      bounded sequential rounds; each account has its own ledger lock
 *   4. results: one row per target (platform · hesap · biçim · sonuç · güvenli
 *      neden · dış gönderi kimliği). Only definite failures can be retried, and
 *      only those the operator ticks. Uncertain results go to their own flow.
 */
import { ORIGINAL_HINT, ORIGINAL_OVERLAY_ID } from '@/lib/reels/originalOverlayRules'
import { VIDEO_STYLE_CHOICES } from '@/lib/reels/reelTemplates'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { CalendarClock, Loader2, RotateCcw, Send } from 'lucide-react'
import { epochToIstanbul, formatIstanbul, istanbulToEpoch, quickSlots, scheduleProblem } from '@/lib/social/scheduledShareModel'
import { auth } from '@/lib/firebase/auth'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { ShareFlowV2 } from '@/components/media-studio/views/reels/ShareFlowV2'
import { cn } from '@/lib/utils'
import type { CardAspect } from '@/lib/newsCards/newsCardDraw'
import { CARD_PLATFORM_REASON, type NewsCardTemplate } from '@/lib/newsCards/newsCardModel'
import { emptyRow, shareCardTo, type CardTarget } from '@/components/admin/mobile/cardShare'

export type PostStyle = 'klasik' | 'lacivert' | 'cerceve' | 'minimal' | 'dramatik'
const POST_STYLE_LABEL: Record<PostStyle, string> = { klasik: 'Klasik', lacivert: 'Lacivert', cerceve: 'Çerçeve', minimal: 'Minimal', dramatik: 'Dramatik' }
const POST_TEMPLATE: NewsCardTemplate = 'manset'
/** Stil, Manşet kartının temasıdır (newsCardDraw CARD_THEMES) */
export const POST_STYLE_THEME: Record<PostStyle, string> = { klasik: 'haber', lacivert: 'asayis', cerceve: 'cerceve', minimal: 'minimal', dramatik: 'dramatik' }
export const postCardRequest = (style: PostStyle, aspect: CardAspect) => ({ action: 'render', template: POST_TEMPLATE, aspect, signature: { mode: 'nahaber' }, edits: { theme: POST_STYLE_THEME[style] } })
const POST_ASPECTS: CardAspect[] = ['4:5', '9:16', '1:1']
import {
  describeTargetRow,
  isSafelyRetryable,
  OVERALL_HEADLINE,
  overallShareState,
  readJsonResponse,
  rowAsResult,
  unreadableResponseText,
  type ShareOverall,
  type TargetRowLike,
} from '@/lib/social/shareResultText'
import { showShareToast } from '@/lib/social/shareToast'
import toast from 'react-hot-toast'
import { reelsCall, runReelJob } from './reelsApi'
import { TemplateFrame, VideoFinalCheck } from './VideoFinalCheck'
import { useVoiceText, VoiceTextBox, VoiceTextSummary } from './VoiceTextStep'
import {
  ComposerTargetPicker,
  EMPTY_TARGETS,
  explicitTargets,
  platformsOf,
  selectedLabels,
  targetCount,
  type TargetOption,
  type TargetPlatform,
  type TargetSelection,
} from './ComposerTargetPicker'

export type ShareMode = 'post' | 'story' | 'reel' | 'video_story'

const MODE_TEXT: Record<ShareMode, string> = { post: 'Görselli gönderi', story: 'Hikâye', reel: 'Reels (haber videosu)', video_story: 'Video hikâye (haber videosu)' }

export type ManualShareResult = {
  ok: boolean
  status: number
  overall: ShareOverall | 'error'
  rows: TargetRowLike[]
  message: string | null
  /** HASSAS-VIDEO: hassas haber bilgi notu (paylaşımı durdurmaz) */
  notice?: string | null
}

const CODE_TEXT: Record<string, string> = {
  target_required: 'Paylaşım için en az bir bağlı hesap seçin',
  too_many_targets: 'Tek seferde en çok 20 hedef (platform başına 10) seçilebilir',
  forbidden: 'Seçilen hesaplardan biriyle paylaşım yetkiniz yok',
  outside_location: 'Seçilen hesaplardan biri bu haberin konumu için kapsam dışında',
  outside_category: 'Seçilen hesaplardan biri bu haberin kategorisi için kapsam dışında',
  reconnect_required: 'Seçilen hesaplardan biri yeniden bağlantı istiyor',
  format_unsupported: 'Seçilen hesaplardan biri bu biçimi desteklemiyor',
  format_not_allowed: 'Seçilen hesaplardan birinde bu biçim kapsamda kapalı',
  bad_origin: 'İstek kaynağı doğrulanamadı; sayfayı yenileyin',
  not_found: 'Hedef hesap bulunamadı',
}

/**
 * REELS-3: reels / video stories — the news video is built once (reused afterwards)
 * and published account by account (one request each, so each has its own budget).
 */
type VideoSig = { mode: 'nahaber' | 'none' | 'custom'; name?: string; handle?: string }
async function sendVideoShare(input: { newsId: string; mode: 'reel' | 'video_story'; targets: TargetSelection; names: Map<string, string>; music?: 'on' | 'off'; signature?: VideoSig; lang?: string | null; style?: string | null; voiceText?: string | null; force?: boolean }, onProgress?: (done: number, total: number) => void): Promise<ManualShareResult> {
  // THREADS-VIDEO-1: Threads takes the reel as a video post (no video story).
  const list = (['instagram', 'facebook', ...(input.mode === 'reel' ? (['threads', 'youtube'] as const) : [])] as const).flatMap((p) => input.targets[p].map((id) => ({ platform: p, accountId: id })))
  if (list.length === 0) return { ok: false, status: 400, overall: 'error', rows: [], message: CODE_TEXT.target_required }
  const rows: TargetRowLike[] = []
  // REELS-5 / REELS-12: build (or reuse) the video + cover once, as a background job that is
  // polled — a video reel can take minutes and Cloudflare closes plain requests at 100 s.
  onProgress?.(0, list.length + 1)
  // KAYITLI VİDEO (Kaydedilenler): video hazır — hazırlama adımı yok, yeniden üretilmez
  let notice: string | null = null
  if (input.style !== 'kayitli') {
    const prep = await runReelJob('/api/admin/social/reels/share', { newsId: input.newsId, format: input.mode, prepare: true, ...(input.music ? { music: input.music } : {}), ...(input.signature ? { signature: input.signature } : {}), ...(input.lang ? { lang: input.lang } : {}), ...(input.style ? { style: input.style } : {}), ...(input.voiceText && input.style !== 'kayitli' ? { voiceText: input.voiceText } : {}) })
    if (!prep.ok) return { ok: false, status: prep.status ?? 500, overall: 'error', rows: [], message: `Video hazırlanamadı: ${prep.error}` }
    notice = (prep.job.result as { notice?: string | null } | null)?.notice ?? null
  }
  let i = 1
  for (const t of list) {
    onProgress?.(i++, list.length + 1)
    let row: TargetRowLike = { platform: t.platform, accountId: t.accountId, accountName: input.names.get(t.accountId) ?? null, format: input.mode, success: false, code: null, error: null, ledgerStatus: null, externalPostId: null }
    // MÜZİK (18 Ara 2026): seçim paylaşma adımına da gider; yoksa video seçimsiz yeniden üretiliyordu (müziksiz)
    const job = await runReelJob('/api/admin/social/reels/share', { newsId: input.newsId, accountId: t.accountId, format: input.mode, async: true, ...(input.force ? { force: true } : {}), ...(input.music && input.style !== 'kayitli' ? { music: input.music } : {}), ...(input.signature ? { signature: input.signature } : {}), ...(input.lang ? { lang: input.lang } : {}), ...(input.style ? { style: input.style } : {}), ...(input.voiceText && input.style !== 'kayitli' ? { voiceText: input.voiceText } : {}) })
    if (!job.ok) {
      // Yalnız açık ret (4xx) kesin hatadır. Kopan, süresi dolan ya da yarıda kalan iş yayımlamış olabilir: belirsiz
      const refused = !!job.status && job.status >= 400 && job.status < 500
      row = { ...row, error: job.error, ...(refused ? {} : { code: 'uncertain', ledgerStatus: 'uncertain' }) }
    } else {
      const d = job.job.result as { error?: string; code?: string; result?: { ok?: boolean; reason?: string; reel?: Record<string, { success?: boolean; error?: string; code?: string; platformId?: string; ledgerStatus?: string }> } } | null
      const r = d?.result?.reel?.[t.platform]
      const httpOk = (job.job.httpStatus ?? 200) < 400
      row = { ...row, success: !!r?.success, code: r?.code ?? d?.code ?? null, error: r?.error ?? d?.result?.reason ?? d?.error ?? (httpOk ? null : `HTTP ${job.job.httpStatus}`), ledgerStatus: r?.ledgerStatus ?? null, externalPostId: r?.platformId ?? null }
    }
    rows.push(row)
  }
  onProgress?.(list.length, list.length)
  const overall = overallShareState(rows.map(rowAsResult))
  return { ok: overall === 'published' || overall === 'partial', status: 200, overall, rows, message: null, notice }
}

export type ManualShareInput = { newsId: string; mode: ShareMode; targets: TargetSelection; extra?: Record<string, unknown>; names?: Map<string, string>; music?: 'on' | 'off'; signature?: VideoSig; lang?: string | null; style?: string | null; voiceText?: string | null; /** YENİDEN GÖNDER: yayımlanmış hesaplara ikinci kez gönder (defter kaydı aşılır) */ force?: boolean }

/** Biçimi almayan seçili hedefler (Threads hikâyesi gibi): gönderilmez ama sonuç listesinde nedeniyle görünür. */
export function unsupportedTargetRows(input: Pick<ManualShareInput, 'mode' | 'targets' | 'names'>): TargetRowLike[] {
  const off: TargetPlatform[] = input.mode === 'post' ? ['youtube'] : input.mode === 'reel' ? ['threads'] : ['threads', 'youtube']
  const what = input.mode === 'post' ? 'gönderi' : input.mode === 'reel' ? 'Reels' : input.mode === 'story' ? 'hikâye' : 'video hikâye'
  return off.flatMap((p) => (input.targets[p] ?? []).map((id) => ({ platform: p, accountId: id, accountName: input.names?.get(id) ?? null, format: input.mode, success: false, code: 'format_unsupported', error: `${p === 'threads' ? 'Threads' : 'YouTube'} hesabına buradan ${what} gönderilmez; bu hesap atlandı`, ledgerStatus: null, externalPostId: null })))
}

export async function sendManualShare(input: ManualShareInput, onProgress?: (done: number, total: number) => void): Promise<ManualShareResult> {
  const skipped = unsupportedTargetRows(input)
  if (!skipped.length) return sendSupported(input, onProgress)
  if (skipped.length === targetCount(input.targets)) return { ok: false, status: 200, overall: 'failed', rows: skipped, message: null }
  const r = await sendSupported(input, onProgress)
  if (!r.rows.length) return r
  const rows = [...r.rows, ...skipped]
  const overall = overallShareState(rows.map(rowAsResult))
  return { ...r, rows, overall, ok: overall === 'published' || overall === 'partial' }
}

/**
 * POST /api/admin/social/force-reshare with explicit targets.
 * REELS-5: several accounts are sent one request each — a single request for many
 * accounts outlived the 100 s edge timeout (HTTP 524) while the server kept publishing.
 */
async function sendSupported(input: ManualShareInput, onProgress?: (done: number, total: number) => void): Promise<ManualShareResult> {
  if (input.mode === 'reel' || input.mode === 'video_story') {
    return sendVideoShare({ newsId: input.newsId, mode: input.mode, targets: { ...input.targets, threads: [] }, names: input.names ?? new Map(), music: input.music, signature: input.signature, lang: input.lang, style: input.style, voiceText: input.voiceText, force: input.force }, onProgress)
  }
  // YouTube yalnız Reels (Shorts) yolundan gider; gönderi / hikâyede seçili kalsa bile gönderilmez.
  const sel: TargetSelection = input.mode === 'story' ? { ...input.targets, threads: [], youtube: [] } : { ...input.targets, youtube: [] }
  const count = targetCount(sel)
  if (count === 0) return { ok: false, status: 400, overall: 'error', rows: [], message: CODE_TEXT.target_required }
  if (count === 1) return sendManualShareBatch(input, sel)
  const singles = (['facebook', 'instagram', 'threads'] as const).flatMap((p) => sel[p].map((id) => ({ platform: p, accountId: id })))
  const rows: TargetRowLike[] = []
  const messages: string[] = []
  let i = 0
  for (const t of singles) {
    onProgress?.(i++, singles.length)
    const one: TargetSelection = { facebook: [], instagram: [], threads: [], youtube: [], [t.platform]: [t.accountId] }
    const r = await sendManualShareBatch(input, one)
    if (r.rows.length) rows.push(...r.rows)
    else {
      rows.push({ platform: t.platform, accountId: t.accountId, accountName: input.names?.get(t.accountId) ?? null, format: input.mode, success: false, code: null, error: r.message ?? `HTTP ${r.status}`, ledgerStatus: r.status === 0 || r.status >= 520 ? 'uncertain' : null, externalPostId: null })
      if (r.message) messages.push(r.message)
    }
  }
  onProgress?.(singles.length, singles.length)
  const overall = overallShareState(rows.map(rowAsResult))
  return { ok: overall === 'published' || overall === 'partial', status: 200, overall, rows, message: overall === 'failed' ? (messages[0] ?? null) : null }
}

/** Kart işi sunucuda sürer: «yayımlandı» ancak iş bitip platform başarı dönünce yazılır. */
export async function sendPostCards(newsId: string, style: PostStyle, aspect: CardAspect, sel: TargetSelection, names: Map<string, string>, onProgress?: (done: number, total: number) => void): Promise<ManualShareResult> {
  const out = await reelsCall<{ key?: string }>('POST', `/api/admin/news/${newsId}/cards`, postCardRequest(style, aspect))
  if (!out.ok || !out.data.key) return { ok: false, status: out.ok ? 500 : out.status ?? 0, overall: 'error', rows: [], message: out.ok ? 'Kart üretilemedi' : out.error }
  const key = out.data.key
  const list = (['instagram', 'facebook', 'threads', 'youtube'] as const).flatMap((p) => sel[p].map((id): CardTarget => ({ accountId: id, platform: p, name: names.get(id) ?? null })))
  let done = 0
  onProgress?.(0, list.length)
  const rows = await Promise.all(list.map(async (t) => {
    const row: TargetRowLike = t.platform === 'instagram' || t.platform === 'facebook'
      ? await shareCardTo(newsId, key, POST_TEMPLATE, t, () => {})
      : { ...emptyRow(t), code: 'format_unsupported', error: CARD_PLATFORM_REASON }
    onProgress?.(++done, list.length)
    return row
  }))
  const overall = overallShareState(rows.map(rowAsResult))
  return { ok: overall === 'published' || overall === 'partial', status: 200, overall, rows, message: null }
}

async function sendManualShareBatch(input: { newsId: string; mode: ShareMode; extra?: Record<string, unknown>; force?: boolean }, sel: TargetSelection): Promise<ManualShareResult> {
  const token = (await auth.currentUser?.getIdToken()) ?? ''
  let res: Response
  try {
    res = await fetch('/api/admin/social/force-reshare', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ ...(input.extra ?? {}), ids: [input.newsId], mode: input.mode, manual: true, force: input.force === true, platforms: platformsOf(sel), targets: explicitTargets(sel) }),
    })
  } catch {
    return { ok: false, status: 0, overall: 'error', rows: [], message: unreadableResponseText(0) }
  }
  const parsed = await readJsonResponse<{ error?: string; code?: string; platform?: string; accountId?: string; targetResults?: TargetRowLike[]; results?: Array<{ reason?: string }> }>(res)
  if (!parsed.ok) return { ok: false, status: parsed.status, overall: 'error', rows: [], message: unreadableResponseText(parsed.status) }
  const d = parsed.data
  const rows = d.targetResults ?? []
  if (!res.ok && rows.length === 0) {
    const base = (d.code && CODE_TEXT[d.code]) ?? d.error ?? d.results?.[0]?.reason ?? 'Paylaşım başarısız'
    return { ok: false, status: res.status, overall: 'error', rows, message: d.accountId ? `${base} (${d.accountId})` : base }
  }
  const overall = overallShareState(rows.map(rowAsResult))
  return { ok: overall === 'published' || overall === 'partial', status: res.status, overall, rows, message: d.error ?? null }
}

export function TargetResultList({ rows, retry, onToggleRetry }: { rows: TargetRowLike[]; retry?: string[]; onToggleRetry?: (key: string) => void }) {
  return (
    <ul className="space-y-1 text-[11px]" aria-label="Hedef sonuçları">
      {rows.map((r) => {
        const key = `${r.accountId}__${r.format}`
        const can = isSafelyRetryable(r)
        return (
          <li
            key={key}
            className={cn(
              'rounded-md px-2 py-1',
              r.success || r.code === 'already_published' ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100'
                : r.ledgerStatus === 'uncertain' || r.code === 'uncertain_previous_attempt' || r.code === 'time_budget' || r.code === 'not_attempted_after_error' ? 'bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-100'
                  : 'bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-100',
            )}
          >
            <label className={cn('flex items-start gap-1.5', can && onToggleRetry && 'cursor-pointer')}>
              {can && onToggleRetry ? <input type="checkbox" className="mt-0.5" checked={!!retry?.includes(key)} onChange={() => onToggleRetry(key)} aria-label="Bu hedefi yeniden dene" /> : null}
              <span>{describeTargetRow(r)}</span>
            </label>
          </li>
        )
      })}
    </ul>
  )
}

export function ManualShareFlow({
  newsId,
  newsTitle,
  mode,
  onClose,
  onFinished,
  compact = false,
  initialStyle,
  hideStyle = false,
  initialTargets,
  targetsLocked = false,
  closeOnSend = false,
  savedVideo = false,
  initialVoiceText = null,
  requireConfirm = false,
  previewFirst = false,
}: {
  newsId: string
  newsTitle: string
  mode: ShareMode
  onClose: () => void
  onFinished?: (r: ManualShareResult) => void
  compact?: boolean
  /** ŞABLON GALERİSİ: galeride seçilen video tarzı ('auto' | 'kart' | ReelTemplateId) */
  initialStyle?: string
  /** tarz galeride seçildiyse buradaki seçim kutusu gizlenir */
  hideStyle?: boolean
  /** REELS akışı: önceki adımda onaylanan hesaplar ön seçili gelir */
  initialTargets?: TargetSelection
  /**
   * REELS akışı: hesaplar önceki adımda onaylandı — liste özet olarak görünür («Değiştir» ile açılır),
   * «Tek tuşla tümüne gönder» gösterilmez (onaylanmayan hesaplara gitmesin).
   */
  targetsLocked?: boolean
  /**
   * Gönderim başlayınca pencere kapanır; iş sağ alttaki Üretimler panelinde (haber başlığıyla) izlenir,
   * bitince bildirim gelir. Gönderim döngüsü sayfa açık kaldıkça arka planda sürer.
   */
  closeOnSend?: boolean
  /**
   * KAYDEDİLENLER: kayıtlı video olduğu gibi paylaşılır — müzik, imza, dil, tarz seçimi yok,
   * video yeniden üretilmez (sunucuda style «kayitli»).
   */
  savedVideo?: boolean
  /** Reels Stüdyosu: orada onaylanıp okunan metin; burada yeniden yazdırılmaz */
  initialVoiceText?: string | null
  /** Telefon: son onay adımı atlanamaz, «Tek tuşla tümüne gönder» gösterilmez */
  requireConfirm?: boolean
  /** Telefon: video önce gerçekten üretilir ve izlenir; hesap seçimi ve gönderim ondan sonra açılır */
  previewFirst?: boolean
}) {
  const { active: shell } = useStudioShell()
  const [stage, setStage] = useState<'prepare' | 'pick' | 'text' | 'confirm' | 'sending' | 'result'>(previewFirst ? 'prepare' : 'pick')
  const [editTargets, setEditTargets] = useState(false)
  const showSummary = targetsLocked && !editTargets
  const [targets, setTargets] = useState<TargetSelection>(initialTargets ?? EMPTY_TARGETS)
  // YENİDEN GÖNDER (28 Ara 2026): hatalı video düzeltildiyse daha önce paylaşılan hesaplara ikinci kez gönderilir
  const [republish, setRepublish] = useState(false)
  const [postStyle, setPostStyle] = useState<PostStyle>('klasik')
  const [postAspect, setPostAspect] = useState<CardAspect>('4:5')
  const [options, setOptions] = useState<TargetOption[]>([])
  const [result, setResult] = useState<ManualShareResult | null>(null)
  const [retry, setRetry] = useState<string[]>([])
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  // MÜZİK-SEÇİMİ (27.11.2026): otomatik «ağır haber» uyarısı kaldırıldı; müzikli / müziksiz kararı editörün
  const [music, setMusic] = useState<'on' | 'off'>('on')
  // İMZA: NaHaber (varsayılan) · imzasız · özel ad — NaHaber dışında ayrı video ve NaHaber bağlantısız metin
  const [sig, setSig] = useState<{ mode: 'nahaber' | 'none' | 'custom'; name: string; handle: string }>({ mode: 'nahaber', name: '', handle: '' })
  const isVideo = mode === 'reel' || mode === 'video_story'
  // DİL: varsayılan Türkçe; başka dil seçilirse video, seslendirme ve açıklama o dile çevrilir
  const [lang, setLang] = useState<'tr' | 'en' | 'ru' | 'de'>('tr')
  // VİDEO TARZI: «Otomatik» = AI medya editörü haberin video / fotoğraflarına göre seçer
  const [style, setStyle] = useState<string>(initialStyle ?? 'auto')
  // PLANLA: «Hemen paylaş» ya da ileri bir tarih/saat (Türkiye saati)
  const [when, setWhen] = useState<'now' | 'plan'>('now')
  const [planDate, setPlanDate] = useState(() => epochToIstanbul(quickSlots(Date.now())[0]!.at).date)
  const [planTime, setPlanTime] = useState(() => epochToIstanbul(quickSlots(Date.now())[0]!.at).time)
  const [planned, setPlanned] = useState<{ at: number; count: number; rejected: string[] } | null>(null)
  const planAt = istanbulToEpoch(planDate, planTime)
  // Planlı video NaHaber imzasıyla Türkçe üretilir; telefonda izlenen video başka olacaksa plan kapalıdır
  const planErr = when !== 'plan' ? null : previewFirst && (lang !== 'tr' || sig.mode !== 'nahaber') ? 'Planlama yalnız Türkçe ve özel imzasız videoda var. Şimdi paylaşabilirsin.' : scheduleProblem(planAt, Date.now())
  // SESLENDİRME METNİ: hesaplar önceden onaylandıysa ilk ekranda, değilse hesap seçiminden sonra ayrı adımda
  const vt = useVoiceText({ newsId, style, active: isVideo && !savedVideo && (targetsLocked || previewFirst || stage === 'text'), initial: initialVoiceText })
  const hasText = isVideo && !savedVideo && vt.needed
  const textStage = previewFirst ? ('prepare' as const) : targetsLocked ? ('pick' as const) : ('text' as const)
  const toConfirm = () => setStage(hasText && !targetsLocked && !previewFirst ? 'text' : 'confirm')
  const effective: TargetSelection = mode === 'post' || mode === 'reel' ? targets : { ...targets, threads: [] }
  const count = targetCount(effective)
  const labels = selectedLabels(effective, options)
  // TEK TUŞ (3 Ara 2026): uygun bütün hesaplar, varsayılan ayarlarla (NaHaber imzası, müzik açık), onaysız
  const allEligible: TargetSelection = { facebook: [], instagram: [], threads: [], youtube: [] }
  for (const o of options) if (o.selectable && (mode === 'post' || mode === 'reel' || o.platform !== 'threads')) allEligible[o.platform].push(o.accountId)
  const eligibleCount = targetCount(allEligible)

  /** Videoyu belirleyen seçimler: hazırlama ve gönderim aynı değerleri kullanır, böylece izlenen video gönderilir. */
  const videoChoice = { music, ...(sig.mode !== 'nahaber' ? { signature: sig } : {}), ...(lang !== 'tr' ? { lang } : {}), ...(style !== 'auto' ? { style } : {}), ...(vt.approved ? { voiceText: vt.approved } : {}) }
  const choiceKey = JSON.stringify(videoChoice)
  const [prepared, setPrepared] = useState<{ key: string; url: string; coverUrl: string | null; notice: string | null } | null>(null)
  const [preparing, setPreparing] = useState(false)
  const [prepareError, setPrepareError] = useState<string | null>(null)
  /** Telefon: hazır video önce «Son kontrol»de izlenir; düzenlemeye dönünce seçenekler yeniden açılır */
  const [editing, setEditing] = useState(false)
  /** «İzledim» onayı yalnız o dosya içindir; video yeniden üretilince düşer */
  const [checkedUrl, setCheckedUrl] = useState<string | null>(null)
  /** Seçim ya da metin değiştiyse eski videonun onayı düşer */
  const ready = prepared?.key === choiceKey ? prepared : null
  const topRef = useRef<HTMLDivElement>(null)
  const readyUrl = ready?.url
  // Telefon: yeni adım ve hazır olan video kendiliğinden görünür alana gelir
  useEffect(() => {
    if (previewFirst && stage !== 'prepare') topRef.current?.scrollIntoView({ block: 'start' })
  }, [previewFirst, stage, readyUrl])
  const prepareVideo = async () => {
    setPreparing(true)
    setPrepareError(null)
    setEditing(false)
    setCheckedUrl(null)
    const r = await runReelJob('/api/admin/social/reels/share', { newsId, format: mode, prepare: true, ...videoChoice })
    setPreparing(false)
    if (!r.ok) return setPrepareError(`Video hazırlanamadı: ${r.error}`)
    const out = r.job.result as { url?: string; coverUrl?: string | null; notice?: string | null } | null
    if (!out?.url) return setPrepareError('Video hazırlandı ama adresi okunamadı. Yeniden dene.')
    setPrepared({ key: choiceKey, url: out.url, coverUrl: out.coverUrl ?? null, notice: out.notice ?? null })
  }

  // a double click must never start a second publish run (it would hit the first run's
  // ledger lock and show a false «Önceki deneme sürüyor» failure)
  const sendingRef = useRef(false)
  const send = async (sel: TargetSelection) => {
    if (previewFirst && !ready) return setStage('prepare')
    if (sendingRef.current) return
    sendingRef.current = true
    setStage('sending')
    if (closeOnSend) {
      toast.success('Paylaşım başladı — ilerleme sağ altta, «Üretimler»de', { duration: 3500 })
      onClose()
    }
    const names = new Map(options.map((o) => [o.accountId, o.username ? `${o.displayName} (@${o.username})` : o.displayName]))
    let r: ManualShareResult
    try {
      if (mode === 'post') {
        r = await sendPostCards(newsId, postStyle, postAspect, sel, names, (done, total) => setProgress({ done, total }))
      } else {
        r = await sendManualShare({ newsId, mode, targets: sel, names, ...(republish ? { force: true } : {}), ...(isVideo ? (savedVideo ? { style: 'kayitli' } : videoChoice) : {}) }, (done, total) => setProgress({ done, total }))
      }
    } finally {
      sendingRef.current = false
    }
    setProgress(null)
    setResult(r)
    setRetry([])
    setStage('result')
    const lines = r.rows.map(describeTargetRow)
    if (r.overall === 'error') showShareToast('failed', [r.message ?? 'Paylaşım başarısız'])
    else showShareToast(r.overall, lines)
    onFinished?.(r)
  }

  /**
   * PLANLA: video / kart ŞİMDİ hazırlanır, paylaşım seçilen saatte (5 dk içinde) kuyruktaki çalışan tarafından yapılır.
   * Planlı videoda NaHaber imzası ve Türkçe kullanılır (saatinde kayıtlı video gönderilir).
   */
  const plan = async (sel: TargetSelection) => {
    if (sendingRef.current || !planAt || planErr) return
    if (previewFirst && !ready) return setStage('prepare')
    sendingRef.current = true
    setStage('sending')
    try {
      const accountIds = (['instagram', 'facebook', 'threads', 'youtube'] as const).flatMap((p) => sel[p])
      let cardKey: string | null = null
      let cardFrames = 1
      if (isVideo && !savedVideo) {
        const prep = await runReelJob('/api/admin/social/reels/share', { newsId, format: mode, prepare: true, music, ...(style !== 'auto' ? { style } : {}), ...(vt.approved ? { voiceText: vt.approved } : {}) })
        if (!prep.ok) throw new Error(`Video hazırlanamadı: ${prep.error}`)
      }
      if (mode === 'post') {
        const token = (await auth.currentUser?.getIdToken()) ?? ''
        const rr = await fetch(`/api/admin/news/${newsId}/cards`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(postCardRequest(postStyle, postAspect)) })
        const rd = (await rr.json().catch(() => ({}))) as { key?: string; urls?: string[]; error?: string }
        if (!rr.ok || !rd.key) throw new Error(rd.error ?? 'Kart üretilemedi')
        cardKey = rd.key
        cardFrames = Array.isArray(rd.urls) ? Math.max(1, rd.urls.length) : 1
      }
      const token = (await auth.currentUser?.getIdToken()) ?? ''
      const res = await fetch('/api/admin/social/scheduled-shares', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ newsId, mode, dueAt: planAt, accountIds, ...(cardKey ? { cardKey, cardFrames } : {}) }) })
      const d = (await res.json().catch(() => ({}))) as { created?: string[]; updated?: string[]; rejected?: Array<{ reason: string }>; error?: string }
      if (!res.ok) throw new Error(d.error ?? 'Planlanamadı')
      const n = (d.created?.length ?? 0) + (d.updated?.length ?? 0)
      setPlanned({ at: planAt, count: n, rejected: (d.rejected ?? []).map((x) => x.reason) })
      toast.success(`${n} hesap için planlandı · ${formatIstanbul(planAt)}`)
      setStage('result')
    } catch (e) {
      toast.error((e as Error).message)
      setStage('confirm')
    } finally {
      sendingRef.current = false
    }
  }

  const retrySelection = (): TargetSelection => {
    const sel: TargetSelection = { facebook: [], instagram: [], threads: [], youtube: [] }
    for (const row of result?.rows ?? []) {
      if (retry.includes(`${row.accountId}__${row.format}`) && isSafelyRetryable(row)) sel[row.platform as TargetPlatform].push(row.accountId)
    }
    return sel
  }

  if (shell && !previewFirst)
    return (
      <ShareFlowV2
        c={{
          stage: stage === 'prepare' ? 'pick' : stage, setStage, onClose, title: newsTitle, modeText: mode === 'post' ? `${MODE_TEXT[mode]} · ${POST_STYLE_LABEL[postStyle]} · ${postAspect}` : MODE_TEXT[mode], isVideo, savedVideo, count, labels,
          picker: <ComposerTargetPicker newsId={newsId} mode={mode} republish={republish} value={targets} onChange={setTargets} onOptions={setOptions} />,
          republish: { on: republish, set: setRepublish },
          post: mode === 'post' ? { styles: (Object.keys(POST_STYLE_LABEL) as PostStyle[]).map((id) => ({ id, label: POST_STYLE_LABEL[id] })), style: postStyle, setStyle: (v) => setPostStyle(v as PostStyle), aspects: POST_ASPECTS, aspect: postAspect, setAspect: (v) => setPostAspect(v as CardAspect) } : null,
          text: hasText ? { box: <VoiceTextBox vt={vt} lang={lang} />, summary: <VoiceTextSummary vt={vt} onEdit={() => setStage(textStage)} />, blocked: !!vt.problem, inline: targetsLocked, next: toConfirm, back: () => setStage(textStage) } : null,
          summary: showSummary ? { loading: !options.length, edit: () => setEditTargets(true) } : null,
          styles: isVideo && !hideStyle && !savedVideo ? VIDEO_STYLE_CHOICES.map((x) => ({ id: x.id, label: x.label })) : null, style, setStyle, lang, setLang,
          eligible: eligibleCount, sendAll: targetsLocked ? null : () => void send(allEligible), music, setMusic, sig, setSig, when, setWhen,
          date: planDate, minDate: epochToIstanbul(Date.now()).date, setDate: setPlanDate, time: planTime, setTime: setPlanTime,
          slots: quickSlots(Date.now()).map((q) => ({ label: q.label, pick: () => { const v = epochToIstanbul(q.at); setPlanDate(v.date); setPlanTime(v.time) } })),
          planErr, planText: planAt ? `${formatIstanbul(planAt)}, Türkiye saati. ${isVideo ? 'Video şimdi NaHaber imzasıyla Türkçe hazırlanır, saatinde gönderilir.' : mode === 'post' ? 'Kart şimdi üretilir, saatinde gönderilir.' : 'Seçilen saatten sonraki 5 dakika içinde paylaşılır.'}` : '',
          confirm: () => void (when === 'plan' ? plan(effective) : send(effective)),
          sendingText: when === 'plan'
            ? isVideo ? 'Video hazırlanıyor ve plan kaydediliyor. Video 1–4 dakika sürebilir.' : mode === 'post' ? 'Kart üretiliyor ve plan kaydediliyor.' : 'Plan kaydediliyor.'
            : isVideo ? `Video hazırlanıyor ve ${progress ? `${Math.min(progress.done + 1, progress.total)}/${progress.total}` : count} hesaba gönderiliyor. Hesap başına 30–90 saniye sürebilir.` : `${count} hedefe sırayla gönderiliyor.`,
          planned: planned ? { text: formatIstanbul(planned.at), count: planned.count, rejected: planned.rejected } : null,
          result: result ? {
            tone: result.overall === 'published' ? 'neutral' : result.overall === 'partial' || result.overall === 'uncertain' ? 'warn' : 'err',
            headline: (result.overall === 'error' ? result.message : OVERALL_HEADLINE[result.overall]) ?? 'Paylaşım başarısız', notice: result.notice ?? null,
            rows: result.rows.length ? <TargetResultList rows={result.rows} retry={retry} onToggleRetry={(k) => setRetry((cur) => (cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]))} /> : null,
            uncertain: result.rows.some((r) => r.ledgerStatus === 'uncertain' || r.code === 'uncertain_previous_attempt'), retryable: result.rows.some(isSafelyRetryable),
          } : null,
          retryCount: retry.length, retry: () => void send(retrySelection()),
        }}
      />
    )

  const videoOptions = (
    <>
      {isVideo && !savedVideo && style !== ORIGINAL_OVERLAY_ID && (
        <div role="radiogroup" aria-label="Videoda müzik" className="flex flex-wrap items-center gap-2">
          <p className="w-20 shrink-0 text-[rgb(var(--color-muted))]">Videoda müzik:</p>
          <div className="inline-flex rounded-lg border border-[rgb(var(--color-border))] p-0.5">
            {(['on', 'off'] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={music === v}
                onClick={() => setMusic(v)}
                className={cn('rounded-md px-3 py-1 font-semibold transition-colors', music === v ? 'bg-[rgb(var(--color-text))] text-[rgb(var(--color-bg))]' : 'text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]')}
              >
                {v === 'on' ? 'Müzikli' : 'Müziksiz'}
              </button>
            ))}
          </div>
        </div>
      )}
      {isVideo && !savedVideo && (
        <div role="radiogroup" aria-label="Videoda imza" className="flex flex-wrap items-center gap-2">
          <p className="w-20 shrink-0 text-[rgb(var(--color-muted))]">İmza:</p>
          <div className="inline-flex rounded-lg border border-[rgb(var(--color-border))] p-0.5">
            {([['nahaber', 'Filigransız'], ['custom', 'Özel imza']] as const).map(([v, l]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={sig.mode === v}
                onClick={() => setSig((c) => ({ ...c, mode: v }))}
                className={cn('rounded-md px-3 py-1 font-semibold transition-colors', sig.mode === v ? 'bg-[rgb(var(--color-text))] text-[rgb(var(--color-bg))]' : 'text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]')}
              >
                {l}
              </button>
            ))}
          </div>
          {sig.mode === 'custom' ? (
            <div className="flex w-full gap-1.5 pl-[88px]">
              <input value={sig.name} maxLength={40} onChange={(e) => setSig((c) => ({ ...c, name: e.target.value }))} placeholder="Ad" className="min-w-0 flex-1 rounded-lg border border-[rgb(var(--color-border))] bg-transparent px-2 py-1" />
              <input value={sig.handle} maxLength={31} onChange={(e) => setSig((c) => ({ ...c, handle: e.target.value }))} placeholder="@kullanici" className="min-w-0 flex-1 rounded-lg border border-[rgb(var(--color-border))] bg-transparent px-2 py-1" />
            </div>
          ) : null}
          {sig.mode !== 'nahaber' ? <p className="text-[10px] text-[rgb(var(--color-muted))]">Yazdığınız ad videoda görünür; ayrı video üretilir.</p> : null}
        </div>
      )}
    </>
  )
  const langBox = isVideo && !savedVideo ? (
    <div className="flex items-center gap-1" role="radiogroup" aria-label="Video dili">
      <span className="text-[rgb(var(--color-muted))]">Dil:</span>
      {([['tr', 'Türkçe'], ['en', 'English'], ['ru', 'Русский'], ['de', 'Deutsch']] as const).map(([k, l]) => (
        <button key={k} type="button" role="radio" aria-checked={lang === k} onClick={() => setLang(k)} className={cn('rounded-md border px-2 py-1 font-semibold', lang === k ? 'border-red-600 bg-red-600/10 text-red-700 dark:text-red-300' : 'border-[rgb(var(--color-border))]')}>
          {l}
        </button>
      ))}
    </div>
  ) : null

  return (
    <div ref={topRef} className="space-y-2 text-xs">
      {stage === 'prepare' && (
        <div className="space-y-3">
          {ready && !editing ? null : (
            <>
              {mode === 'video_story' && !savedVideo ? <TemplateFrame newsId={newsId} style={style} /> : null}
              {hasText ? <VoiceTextBox vt={vt} lang={lang} styleFirst /> : null}
              {langBox}
              {videoOptions}
              {isVideo && style === ORIGINAL_OVERLAY_ID ? <p className="text-[rgb(var(--color-muted))]">{ORIGINAL_HINT}</p> : null}
            </>
          )}
          {ready && !editing ? null : savedVideo ? null : <Link href={`/admin/video?news=${encodeURIComponent(newsId)}${mode === 'video_story' ? '&bicim=video_story' : ''}`} className="flex min-h-12 items-center justify-between rounded-xl border border-[rgb(var(--color-border))] px-3 font-semibold">Sahne sahne kendim düzenleyeceğim <span className="font-normal text-[rgb(var(--color-muted))]">Hızlı kurgu</span></Link>}
          {preparing ? <p role="status" className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Video üretiliyor. 1–4 dakika sürebilir; çıkarsan iş sunucuda sürer.</p> : null}
          {prepareError ? <p role="alert" className="text-red-700 dark:text-red-300">{prepareError}</p> : null}
          {ready && !editing ? (
            <>
              <VideoFinalCheck
                url={ready.url}
                poster={ready.coverUrl}
                format={mode === 'video_story' ? 'video_story' : 'reel'}
                notes={[`${hasText ? (vt.kind === 'spoken' ? 'Seslendirme onayladığın metinden okundu.' : 'Ekranda onayladığın metin var.') : 'Bu şablonda seslendirme yok.'} ${music === 'on' ? 'Müzik açık.' : 'Müzik kapalı.'}`]}
                ok={checkedUrl === ready.url}
                setOk={(v) => setCheckedUrl(v ? ready.url : null)}
              />
              {ready.notice ? <p>{ready.notice}</p> : null}
            </>
          ) : null}
          <div className="flex gap-2">
            <button type="button" onClick={ready && !editing ? () => setEditing(true) : onClose} className="rounded-lg border border-[rgb(var(--color-border))] px-3 font-semibold text-[rgb(var(--color-muted))]">{ready && !editing ? 'Düzenlemeye dön' : 'Vazgeç'}</button>
            {ready ? (
              <button type="button" disabled={!editing && checkedUrl !== ready.url} onClick={() => (editing ? setEditing(false) : setStage('pick'))} className="disabled:opacity-40 min-h-12 flex-1 rounded-lg bg-red-600 px-4 font-bold text-white max-lg:bg-[rgb(var(--color-brand))]">{editing ? 'Hazır videoya dön' : 'Hesap seçimine devam'}</button>
            ) : (
              <button type="button" disabled={preparing || (hasText && !!vt.problem)} onClick={() => void prepareVideo()} className="flex-1 rounded-lg bg-red-600 px-4 font-bold text-white max-lg:bg-[rgb(var(--color-brand))] min-h-12 disabled:opacity-40">{hasText ? 'Metni onayla ve videoyu hazırla' : 'Videoyu hazırla'}</button>
            )}
          </div>
        </div>
      )}
      {stage === 'pick' && (
        <>
          {showSummary ? (
            <section className="rounded-xl border border-[rgb(var(--color-border))] p-3" aria-label="Paylaşılacak hesaplar">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[rgb(var(--color-muted))]">Paylaşılacak hesaplar · {count}</p>
                <button type="button" onClick={() => setEditTargets(true)} className="text-[11px] font-semibold text-[rgb(var(--text-link))] hover:underline">
                  Değiştir
                </button>
              </div>
              {labels.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {labels.map((l) => (
                    <span key={l} className="rounded-full bg-[rgb(var(--color-surface))] px-2.5 py-1 text-[11px] font-semibold text-[rgb(var(--color-text))]">
                      {l}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-[rgb(var(--color-muted))]">{options.length ? 'Hesap seçilmedi.' : 'Hesaplar yükleniyor…'}</p>
              )}
            </section>
          ) : null}
          {/* özet görünürken de yüklü kalır: hesap adları ve uygunluk buradan gelir */}
          {!showSummary ? (
            <label className="flex items-start gap-2 text-[11px]">
              <input type="checkbox" className="mt-0.5" checked={republish} onChange={(e) => setRepublish(e.target.checked)} />
              <span><span className="font-semibold">Daha önce paylaşılan hesaplara yeniden gönder</span> — hatalı video düzeltildiğinde; yayımlanmış hesaplar da seçilebilir olur, sonucu belirsiz olanlar yine engellidir.</span>
            </label>
          ) : null}
          <div className={cn('overflow-auto', compact ? 'max-h-80' : 'max-h-[55vh]', showSummary && 'hidden')}>
            <ComposerTargetPicker newsId={newsId} mode={mode} republish={republish} value={targets} onChange={setTargets} onOptions={setOptions} include={previewFirst ? (o) => o.platform !== 'threads' : undefined} />
          </div>
          {mode === 'post' && (
            <div className="space-y-1.5 rounded-lg border border-white/10 bg-white/5 p-2.5">
              <p className="text-[10px] font-bold uppercase tracking-widest text-[rgb(var(--color-muted))]">Kart stili</p>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(POST_STYLE_LABEL) as PostStyle[]).map((s) => (
                  <button key={s} type="button" onClick={() => setPostStyle(s)}
                    className={cn('rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors', postStyle === s ? 'border-red-500 bg-red-600/15 text-red-400' : 'border-[rgb(var(--color-border))] text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]')}>
                    {POST_STYLE_LABEL[s]}
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5">
                {POST_ASPECTS.map((a) => (
                  <button key={a} type="button" onClick={() => setPostAspect(a)}
                    className={cn('flex-1 rounded-md border py-1 text-[11px] font-semibold transition-colors', postAspect === a ? 'border-blue-500 bg-blue-600/15 text-blue-400' : 'border-[rgb(var(--color-border))] text-[rgb(var(--color-muted))]')}>
                    {a}
                  </button>
                ))}
              </div>
            </div>
          )}
          {isVideo && savedVideo ? (
            <p className="rounded-md bg-emerald-500/10 px-2 py-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Kayıtlı video hazırlandığı gibi paylaşılır — yeniden üretilmez, müzik / imza / dil değişmez.</p>
          ) : null}
          {isVideo && !hideStyle && !savedVideo ? (
            <label className="flex items-center gap-1.5">
              <span className="shrink-0 text-[rgb(var(--color-muted))]">Video tarzı:</span>
              <select value={style} onChange={(e) => setStyle(e.target.value)} className="min-w-0 flex-1 rounded-md border border-[rgb(var(--color-border))] bg-transparent px-2 py-1 font-semibold">
                {VIDEO_STYLE_CHOICES.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </label>
          ) : null}
          {isVideo && style === ORIGINAL_OVERLAY_ID && !hideStyle && !savedVideo ? <p className="text-[10px] text-[rgb(var(--color-muted))]">{ORIGINAL_HINT}</p> : null}
          {isVideo && style === 'auto' && !hideStyle && !savedVideo ? (
            <p className="text-[10px] text-[rgb(var(--color-muted))]">Otomatik: haberde video varsa orijinal sesiyle altyazılı, 3+ fotoğraf / video varsa müzikli altyazılı montaj, az malzemede seslendirmeli kategori kartı. Bütün videolar ve fotoğraflar kullanılır.</p>
          ) : null}
          {previewFirst ? null : langBox}
          {hasText && targetsLocked ? <VoiceTextBox vt={vt} lang={lang} /> : null}
          {eligibleCount > 0 && !targetsLocked && !requireConfirm ? (
            <button
              type="button"
              onClick={() => void send(allEligible)}
              className="flex items-center gap-1 rounded-lg border border-red-300 px-3 py-1.5 font-bold text-red-700 hover:bg-red-50 dark:border-red-500/40 dark:text-red-300 dark:hover:bg-red-500/10"
              title="Uygun bütün hesaplara varsayılan ayarlarla hemen gönderir"
            >
              Tek tuşla tümüne gönder ({eligibleCount} hesap{isVideo && lang !== 'tr' ? ` · ${lang.toUpperCase()}` : ''})
            </button>
          ) : null}
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              disabled={count === 0 || (hasText && targetsLocked && !!vt.problem)}
              onClick={toConfirm}
              className="flex items-center gap-1 rounded-lg bg-red-600 px-4 py-1.5 font-bold text-white max-lg:bg-[rgb(var(--color-brand))] hover:bg-red-500 disabled:opacity-40"
            >
              {count === 0 ? 'Hesap seçin' : targetsLocked ? `${hasText ? 'Metni onayla' : 'Paylaşıma geç'} — ${count} hesap` : `Devam — ${count} hedef`}
            </button>
            <button type="button" onClick={previewFirst ? () => setStage('prepare') : onClose} className="rounded-lg border border-[rgb(var(--color-border))] px-2 py-1.5 font-bold text-[rgb(var(--color-muted))]">
              {previewFirst ? 'Geri' : 'Vazgeç'}
            </button>
          </div>
        </>
      )}

      {stage === 'text' && (
        <div className="space-y-2">
          <VoiceTextBox vt={vt} lang={lang} />
          <div className="flex justify-end gap-1.5">
            <button type="button" onClick={() => setStage('pick')} className="rounded-lg border border-[rgb(var(--color-border))] px-3 py-1.5 font-semibold text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]">
              Geri
            </button>
            <button type="button" disabled={!!vt.problem} onClick={() => setStage('confirm')} className="rounded-lg bg-red-600 px-4 py-1.5 font-bold text-white max-lg:bg-[rgb(var(--color-brand))] hover:bg-red-500 disabled:opacity-40">
              Metni onayla
            </button>
          </div>
        </div>
      )}

      {stage === 'confirm' && (
        <div className="space-y-2" aria-label="Yayın onayı">
          <p className="font-bold text-[rgb(var(--color-text))]">Yayın onayı</p>
          <p>
            <span className="text-[rgb(var(--color-muted))]">Haber:</span> <b>{newsTitle}</b>
          </p>
          <p>
            <span className="text-[rgb(var(--color-muted))]">Biçim:</span> <b>{MODE_TEXT[mode]}</b>
          </p>
          {mode === 'post' && (
            <p>
              <span className="text-[rgb(var(--color-muted))]">Kart:</span> <b>{POST_STYLE_LABEL[postStyle]}</b> · <b>{postAspect}</b>
            </p>
          )}
          <div>
            <p className="text-[rgb(var(--color-muted))]">Hedef hesaplar ({count}):</p>
            <ul className="list-disc pl-4 font-semibold">
              {labels.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </div>
          {hasText ? <VoiceTextSummary vt={vt} onEdit={() => setStage(textStage)} /> : null}
          {isVideo && !savedVideo && style === ORIGINAL_OVERLAY_ID ? <p className="text-[rgb(var(--color-muted))]">{ORIGINAL_HINT}</p> : null}
          {previewFirst ? null : videoOptions}
          {/* NE ZAMAN: hemen ya da planla */}
          <div className="space-y-2 rounded-lg border border-[rgb(var(--color-border))] p-2">
            <div role="radiogroup" aria-label="Ne zaman paylaşılsın" className="inline-flex rounded-lg border border-[rgb(var(--color-border))] p-0.5">
              {([['now', 'Hemen paylaş'], ['plan', 'Planla']] as const).map(([v, l]) => (
                <button key={v} type="button" role="radio" aria-checked={when === v} onClick={() => setWhen(v)} className={cn('flex items-center gap-1 rounded-md px-3 py-1 font-semibold transition-colors', when === v ? 'bg-[rgb(var(--color-text))] text-[rgb(var(--color-bg))]' : 'text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]')}>
                  {v === 'plan' ? <CalendarClock className="h-3 w-3" aria-hidden /> : <Send className="h-3 w-3" aria-hidden />} {l}
                </button>
              ))}
            </div>
            {when === 'plan' ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-end gap-2">
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[10px] font-semibold text-[rgb(var(--color-muted))]">Tarih</span>
                    <input type="date" value={planDate} min={epochToIstanbul(Date.now()).date} onChange={(e) => setPlanDate(e.target.value)} className="rounded-md border border-[rgb(var(--color-border))] bg-transparent px-2 py-1" />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[10px] font-semibold text-[rgb(var(--color-muted))]">Saat</span>
                    <input type="time" step={300} value={planTime} onChange={(e) => setPlanTime(e.target.value)} className="rounded-md border border-[rgb(var(--color-border))] bg-transparent px-2 py-1" />
                  </label>
                  <span className="pb-1 text-[10px] text-[rgb(var(--color-muted))]">Türkiye saati</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {quickSlots(Date.now()).map((q) => (
                    <button key={q.label} type="button" onClick={() => { const v = epochToIstanbul(q.at); setPlanDate(v.date); setPlanTime(v.time) }} className="rounded-full border border-[rgb(var(--color-border))] px-2 py-0.5 text-[11px] font-semibold hover:border-red-500/60">
                      {q.label}
                    </button>
                  ))}
                </div>
                <p className={cn('text-[11px] font-semibold', planErr ? 'text-red-600' : 'text-emerald-700 dark:text-emerald-300')}>
                  {planErr ?? `${formatIstanbul(planAt!)} · seçilen saatten sonraki 5 dakika içinde paylaşılır${previewFirst ? '. Haberin o saatteki kayıtlı videosu gider; arada yeni video üretilirse yenisi gönderilir' : ''}`}
                </p>
                {isVideo ? <p className="text-[10px] text-[rgb(var(--color-muted))]">Video şimdi hazırlanır ve kaydedilir; saatinde hazır video gönderilir (NaHaber imzası, Türkçe).</p> : null}
                {mode === 'post' ? <p className="text-[10px] text-[rgb(var(--color-muted))]">Kart şimdi üretilir; saatinde aynı kart gönderilir.</p> : null}
              </div>
            ) : null}
          </div>
          <p className="text-[11px] text-[rgb(var(--color-muted))]">Her hesap ayrı yayımlanır; bir hesabın hatası diğerlerini etkilemez. Bu haber bir hesapta zaten yayımlandıysa o hesaba tekrar gönderilmez.</p>
          <div className="flex justify-end gap-1.5">
            <button type="button" onClick={() => setStage(hasText && !previewFirst ? textStage : 'pick')} className="rounded-lg border border-[rgb(var(--color-border))] px-3 py-1.5 font-semibold text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))]">
              Geri
            </button>
            {when === 'plan' ? (
              <button type="button" disabled={!!planErr} onClick={() => void plan(effective)} className="flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-1.5 font-bold text-white max-lg:bg-[rgb(var(--color-brand))] hover:bg-red-500 disabled:opacity-50">
                <CalendarClock className="h-3 w-3" aria-hidden /> {`${count} hesap için planla`}
              </button>
            ) : (
              <button type="button" onClick={() => void send(effective)} className="flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-1.5 font-bold text-white max-lg:bg-[rgb(var(--color-brand))] hover:bg-red-500">
                <Send className="h-3 w-3" aria-hidden /> {`${count} hesapta paylaş`}
              </button>
            )}
          </div>
        </div>
      )}

      {stage === 'sending' && previewFirst && progress && when === 'now' ? (
        <div>
          <div role="progressbar" aria-label="Biten adımlar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((progress.done / progress.total) * 100)} className="h-2 overflow-hidden rounded-full bg-[rgb(var(--color-surface))]"><div className="h-full bg-[rgb(var(--color-brand))]" style={{ width: `${(progress.done / progress.total) * 100}%` }} /></div>
          <p className="mt-1 tabular-nums">%{Math.round((progress.done / progress.total) * 100)}. Bütün hesaplar bitene kadar bu ekranda kal.</p>
        </div>
      ) : null}
      {stage === 'sending' && (
        <p className="flex items-center gap-1.5 text-[rgb(var(--color-muted))]">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />{' '}
          {when === 'plan'
            ? isVideo ? 'Video hazırlanıyor ve plan kaydediliyor (video 1–4 dk sürebilir)…' : mode === 'post' ? 'Kart üretiliyor ve plan kaydediliyor…' : 'Plan kaydediliyor…'
            : mode === 'reel' || mode === 'video_story'
            ? `Haber videosu hazırlanıyor ve ${progress ? `${Math.min(progress.done + 1, progress.total)}/${progress.total}` : count} hesaba gönderiliyor (hesap başına ~30–90 sn)…`
            : `${count} hedefe sırayla gönderiliyor…`}
        </p>
      )}

      {stage === 'result' && planned && (
        <div className="space-y-2" aria-label="Plan sonucu">
          <p className="font-bold text-emerald-700 dark:text-emerald-300">{planned.count} hesap için planlandı</p>
          <p className="text-[12px]"><CalendarClock className="mr-1 inline h-3.5 w-3.5" aria-hidden />{formatIstanbul(planned.at)} (Türkiye saati)</p>
          {planned.rejected.length ? <p className="text-[11px] text-amber-700 dark:text-amber-300">Planlanmayan: {planned.rejected.join(' · ')}</p> : null}
          <div className="flex gap-1.5">
            <Link href="/admin/planlananlar" className="flex flex-1 items-center justify-center rounded-lg border border-[rgb(var(--color-border))] px-2.5 py-1.5 font-bold">Planlananlar</Link>
            <button type="button" onClick={onClose} className="rounded-lg border border-[rgb(var(--color-border))] px-2 py-1.5 font-bold text-[rgb(var(--color-muted))]">Kapat</button>
          </div>
        </div>
      )}

      {stage === 'result' && result && (
        <div className="space-y-2" aria-label="Paylaşım sonucu">
          <p className={cn('font-bold', result.overall === 'published' ? 'text-emerald-700 dark:text-emerald-300' : result.overall === 'partial' || result.overall === 'uncertain' ? 'text-amber-700 dark:text-amber-300' : 'text-red-700 dark:text-red-300')}>
            {result.overall === 'error' ? result.message : OVERALL_HEADLINE[result.overall]}
          </p>
          {result.notice ? <p className="rounded-md bg-amber-500/10 px-2 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-200">{result.notice}</p> : null}
          {result.rows.length > 0 && (
            <TargetResultList rows={result.rows} retry={retry} onToggleRetry={(k) => setRetry((cur) => (cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]))} />
          )}
          {result.rows.some((r) => r.ledgerStatus === 'uncertain' || r.code === 'uncertain_previous_attempt') && (
            <p className="text-[11px] text-amber-800 dark:text-amber-200">
              Belirsiz sonuçlar otomatik tekrar edilmez:{' '}
              <Link href="/admin/social/shares" className="font-semibold underline">
                Paylaşımlar → Sonucu belirsiz paylaşımlar
              </Link>
            </p>
          )}
          <div className="flex gap-1.5">
            {result.rows.some(isSafelyRetryable) && (
              <button
                type="button"
                disabled={retry.length === 0}
                onClick={() => void send(retrySelection())}
                className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-blue-600 px-2.5 py-1.5 font-bold text-blue-700 disabled:opacity-40 dark:text-blue-300"
              >
                <RotateCcw className="h-3 w-3" aria-hidden /> Seçilen başarısız hedefleri yeniden dene ({retry.length})
              </button>
            )}
            <button type="button" onClick={onClose} className="rounded-lg border border-[rgb(var(--color-border))] px-2 py-1.5 font-bold text-[rgb(var(--color-muted))]">
              Kapat
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
