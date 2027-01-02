'use client'

/**
 * Post ve hikâye paylaşımı (telefon): şablon → düzenle ve gerçek görsel → son kontrol → hesaplar → yayın onayı → hesap bazında sonuç.
 * Çizim, yetki, tekrar koruması ve gönderim mevcut uçlardadır. Metin değişince eski görselin onayı düşer.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, CalendarClock, CheckCircle2, Loader2, Minus, Plus, Redo2, Send, Undo2, XCircle } from 'lucide-react'
import { ComposerTargetPicker, EMPTY_TARGETS, selectedLabels, targetCount, type TargetOption, type TargetSelection } from '@/components/admin/social/ComposerTargetPicker'
import { sendManualShare } from '@/components/admin/social/ManualShareFlow'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { CARD_FIELD, CardContentFields, cardFieldProblem, type CardContent } from '@/components/admin/news/CardContentFields'
import type { TextBox } from '@/lib/newsCards/newsCardDraw'
import type { NewsCardContent, NewsCardTemplate } from '@/lib/newsCards/newsCardModel'
import { CAPTION_MAX, CARD_THEME_CHOICES, cardTextWarnings } from '@/lib/newsCards/newsCardText'
import { epochToIstanbul, formatIstanbul, istanbulToEpoch, quickSlots, scheduleProblem } from '@/lib/social/scheduledShareModel'
import type { TargetRowLike } from '@/lib/social/shareResultText'
import { cn } from '@/lib/utils'
import { CardCanvas } from './CardCanvas'
import { emptyRow, shareCardTo, type CardTarget } from './cardShare'
import { FavoriteButton } from './FavoriteButton'
import { useFavorites } from './favorites'
import { dragFocus, outsideStorySafe, push, readStill, redo, startHistory, undo, writeStill, type History } from './stillDraft'
import { M_BAR, M_CARD, M_PRIMARY, M_SECONDARY, MInfo, MSheet, MSteps, mChip } from './mobileUi'

type Step = 'sablon' | 'duzen' | 'kontrol' | 'hesap' | 'onay' | 'sonuc'
type Tpl = { id: string; label: string; desc: string; blocked?: string | null; set?: boolean }
type Tool = 'metin' | 'gorsel' | 'renk' | 'aciklama'
type Group = 'oneri' | 'favori' | 'yerel' | 'hepsi'
type CardAccount = { accountId: string; displayName: string; selectable: boolean; reason: string | null }
type Info = { templates: Tpl[]; template: string; suggested: string; content: CardContent; sensitive: boolean; review?: boolean; images?: string[]; caption?: string; contents?: Record<string, NewsCardContent> }
type Meta = { width: number; height: number; bytes: number[]; digest: string; version: number; cut: string[] }
type Art = { key: string | null; urls: string[]; accounts: CardAccount[]; /** Sunucunun dosyadan ölçtüğü bilgiler */ meta: Meta | null; photoMissing?: boolean }
type Edit = { content: CardContent | null; story: { headline: string; summary: string } | null }
type Live = { target: CardTarget; state: 'bekliyor' | 'gonderiliyor'; row: TargetRowLike | null }
type Aspect = '4:5' | '1:1'
/** Haberin görselini kullanan kartlar; yalnız bunlarda görsel ve kadraj seçilir */
const WITH_PHOTO = new Set(['saglik-seti', 'hava', 'vefat', 'skor', 'manset'])
/** İl adını ya da yerel duyuruyu taşıyan kartlar */
const LOCAL = new Set(['hava', 'tarim-takvimi', 'vefat', 'manset'])
/** Hikâyenin NaHaber çizimi; kart şablonu değildir */
const THEME: Tpl = { id: 'tema', label: 'NaHaber hikâyesi', desc: 'Görsel, başlık ve özet' }
const CENTER = { x: 0.5, y: 0.5, zoom: 1 }
const SIZE: Record<Aspect | '9:16', string> = { '4:5': '1080 × 1350', '1:1': '1080 × 1080', '9:16': '1080 × 1920' }

export function MobileStillShare({ newsId, newsTitle, image, kind, earlier, onVideo, onExit, onFinished, onTitle }: { newsId: string; newsTitle: string; image: string | null; kind: 'post' | 'story'; /** Bu haberin aynı biçimde daha önce gittiği hesaplar */ earlier: string[]; /** Hikâyede «Video hikâye» sekmesi */ onVideo?: () => void; onExit: () => void; onFinished: () => void; /** Üst başlık adımın adını taşır */ onTitle: (t: string) => void }) {
  const isPost = kind === 'post'
  const steps: Step[] = ['sablon', 'duzen', 'kontrol', 'hesap', 'onay']
  const [step, setStep] = useState<Step>(steps[0]!)
  const [info, setInfo] = useState<Info | null>(null)
  const [tpl, setTpl] = useState(isPost ? '' : THEME.id)
  /** Gönderilen şey hazır kart mı; değilse hikâyenin NaHaber çizimi */
  const isCard = isPost || tpl !== THEME.id
  const [tool, setTool] = useState<Tool>('metin')
  const [caption, setCaption] = useState<string | null>(null)
  const [full, setFull] = useState(false)
  const [safe, setSafe] = useState(!isPost)
  const fav = useFavorites(kind)
  const lastUsed = useRef<string | undefined>(undefined)
  const [hist, setHist] = useState<History<Edit>>(() => startHistory({ content: null, story: null }))
  const { content, story } = hist.now
  const [aspect, setAspect] = useState<Aspect>('4:5')
  /** Telefonda saklanan yarım düzenleme; kullanıcı seçene kadar uygulanmaz */
  const [resume, setResume] = useState(() => readStill(newsId, kind))
  const touched = useRef(false)
  const [drawn, setDrawn] = useState<{ boxes: TextBox[]; photo: { w: number; h: number } | null } | null>(null)
  /** Editörün bakıp onayladığı dosyanın özeti; görsel değişince kendiliğinden düşer */
  const [okDigest, setOkDigest] = useState<string | null>(null)
  const [art, setArt] = useState<Art | null>(null)
  const [busy, setBusy] = useState(false)
  const [group, setGroup] = useState<Group>('oneri')
  const [error, setError] = useState<string | null>(null)
  const [targets, setTargets] = useState<TargetSelection>(EMPTY_TARGETS)
  const [options, setOptions] = useState<TargetOption[]>([])
  const [when, setWhen] = useState<'now' | 'plan'>('now')
  const first = epochToIstanbul(quickSlots(Date.now())[0]!.at)
  const [date, setDate] = useState(first.date)
  const [time, setTime] = useState(first.time)
  const [live, setLive] = useState<Live[] | null>(null)
  const [planned, setPlanned] = useState<string | null>(null)
  const sending = useRef(false)
  /** Geç gelen yanıt yeni seçimin üstüne yazmasın */
  const ticket = useRef(0)
  const cards = `/api/admin/news/${encodeURIComponent(newsId)}/cards`

  const loadTemplate = useCallback(async (t?: string) => {
    const mine = ++ticket.current
    setBusy(true)
    setError(null)
    setArt(null)
    const q = new URLSearchParams({ ...(t ? { template: t } : {}), ...(isPost ? {} : { format: 'story' }) }).toString()
    const r = await reelsCall<Info>('GET', `${cards}${q ? `?${q}` : ''}`)
    if (mine !== ticket.current) return
    setBusy(false)
    if (!r.ok) return setError(r.error)
    setInfo(r.data)
    setTpl(r.data.template)
    setHist((h) => startHistory({ content: r.data.content, story: h.now.story }))
    setTool('metin')
  }, [cards, isPost])

  const drawStory = useCallback(async (edits: { headline: string; summary: string } | null) => {
    const mine = ++ticket.current
    setBusy(true)
    setError(null)
    setArt(null)
    const r = await reelsCall<{ headline: string; summary: string; image: string | null; reason: string | null }>('POST', `/api/admin/news/${encodeURIComponent(newsId)}/story-preview`, edits ?? {})
    if (mine !== ticket.current) return
    setBusy(false)
    if (!r.ok) return setError(r.error)
    setHist((h) => (h.now.story ? h : startHistory({ content: h.now.content, story: { headline: r.data.headline, summary: r.data.summary } })))
    if (r.data.image) setArt({ key: null, urls: [r.data.image], accounts: [], meta: null })
    else setError(r.data.reason ?? 'Hikâye görseli çizilemedi.')
  }, [newsId])

  // Hikâyede kart şablonları ek seçenektir; okunamazsa (yetki, ağ) NaHaber çizimiyle devam edilir
  useEffect(() => {
    if (isPost) return
    let alive = true
    void reelsCall<Info>('GET', `${cards}?format=story`).then((r) => alive && r.ok && setInfo((c) => c ?? r.data))
    return () => {
      alive = false
    }
  }, [isPost, cards])
  useEffect(() => {
    window.scrollTo(0, 0)
    onTitle({ sablon: isPost ? 'Post şablonları' : 'Hikâye şablonları', duzen: isPost ? 'Post' : 'Hikâye', kontrol: 'Son kontrol', hesap: 'Hesap seçimi', onay: 'Son onay ve yayın planlama', sonuc: 'Üretim ve gönderim ilerlemesi' }[step])
  }, [step, isPost, onTitle])
  useEffect(() => {
    if (isPost) void loadTemplate()
    else void drawStory(null)
  }, [isPost, loadTemplate, drawStory])

  const drawCard = async (c = content, t = tpl, a = aspect) => {
    if (!c) return
    const mine = ++ticket.current
    setBusy(true)
    setError(null)
    setArt(null)
    const r = await reelsCall<{ key: string; urls: string[]; accounts: CardAccount[]; meta: Meta; photoMissing?: boolean }>('POST', cards, { action: 'render', template: t, aspect: isPost ? a : '9:16', signature: { mode: 'nahaber' }, edits: c, format: kind })
    if (mine !== ticket.current) return
    setBusy(false)
    if (!r.ok) return setError(r.error)
    setArt({ key: r.data.key, urls: r.data.urls, accounts: r.data.accounts, meta: r.data.meta ?? null, photoMissing: r.data.photoMissing })
  }
  /** Değişen metin yeni görsel ister; eski görselle gönderim yapılamaz. */
  const dropArt = () => {
    ticket.current++
    setBusy(false)
    setArt(null)
    setError(null)
  }
  const change = (next: Edit) => {
    touched.current = true
    setHist((h) => push(h, next, Date.now()))
    dropArt()
  }
  const edit = (p: Partial<CardContent>) => content && change({ content: { ...content, ...p }, story })
  const editStory = (p: Partial<{ headline: string; summary: string }>) => story && change({ content, story: { ...story, ...p } })
  const step2 = (go: typeof undo) => {
    setHist((h) => go(h))
    dropArt()
  }
  // Düzenleme telefonda saklanır; gönderim başlayınca silinir
  useEffect(() => {
    if (!touched.current) return
    const t = setTimeout(() => writeStill(newsId, kind, { tpl, aspect, content, story, caption }), 400)
    return () => clearTimeout(t)
  }, [newsId, kind, tpl, aspect, content, story, caption])
  const openDraft = () => {
    const d = resume
    if (!d) return
    setResume(null)
    ticket.current++
    touched.current = true
    const shape: Aspect = d.aspect === '1:1' ? '1:1' : '4:5'
    setAspect(shape)
    setCaption(d.caption)
    setHist(startHistory({ content: d.content, story: d.story }))
    setTpl(d.tpl)
    setStep('duzen')
    dropArt()
    // Kayıt eskimiş olabilir: uygunluğu sunucu çizerken yeniden denetler
    if (d.tpl === THEME.id) void drawStory(d.story)
    else void drawCard(d.content, d.tpl, shape)
  }
  const choose = (id: string) => {
    if (id === tpl) return
    if (id === THEME.id) {
      setTpl(id)
      dropArt()
      void drawStory(story)
    } else void loadTemplate(id)
  }

  const problem = isCard ? cardFieldProblem(tpl, content) : story && !story.headline.trim() ? 'Başlık yazın' : null
  const warnings = [...(isCard && content ? cardTextWarnings(content) : []), ...(art?.meta?.cut.length ? [`Karta sığmayıp kesilen yazı var: «${art.meta.cut[0]}»`] : []), ...(art?.photoMissing ? ['Haberin görseli indirilemedi; kart görselsiz çizildi.'] : [])]
  const overSafe = !isPost && isCard && drawn ? outsideStorySafe(drawn.boxes) : []
  const mark = art ? art.meta?.digest ?? art.urls[0]! : null
  const approved = !!mark && okDigest === mark
  const chosenTpl = tpl === THEME.id ? THEME : info?.templates.find((t) => t.id === tpl)
  const sentCaption = isPost && caption !== null && caption.trim() && caption.trim() !== (info?.caption ?? '').trim() ? caption.trim() : null
  const photos = info?.images ?? []
  const focus = content?.focus ?? CENTER
  const size = SIZE[isPost ? aspect : '9:16']
  const count = targetCount(targets)
  const labels = selectedLabels(targets, options)
  const planAt = istanbulToEpoch(date, time)
  const planErr = when === 'plan' ? scheduleProblem(planAt, Date.now()) : null
  // Post kartı yalnız Instagram ve Facebook'a gider; kaydırmalıyı alamayan hesap da burada elenir
  const fits = (o: TargetOption) => (isCard ? o.platform !== 'threads' && o.platform !== 'youtube' && (art?.accounts.find((a) => a.accountId === o.accountId)?.selectable ?? false) : o.platform === 'instagram' || o.platform === 'facebook')
  const unfit = isCard ? (art?.accounts.filter((a) => !a.selectable) ?? []) : []

  const list = (): CardTarget[] => (['instagram', 'facebook'] as const).flatMap((p) => targets[p].map((id) => {
    const o = options.find((x) => x.accountId === id)
    return { accountId: id, platform: p, name: o ? (o.username ? `${o.displayName} (@${o.username})` : o.displayName) : null }
  }))

  const publish = async () => {
    if (sending.current || !art || !count || !approved) return
    sending.current = true
    fav.markUsed(tpl)
    touched.current = false
    writeStill(newsId, kind, null)
    const all = list()
    setLive(all.map((target) => ({ target, state: 'bekliyor', row: null })))
    setStep('sonuc')
    const patch = (id: string, p: Partial<Live>) => setLive((cur) => cur?.map((l) => (l.target.accountId === id ? { ...l, ...p } : l)) ?? null)
    try {
      if (isCard) {
        await Promise.all(all.map(async (t) => patch(t.accountId, { row: await shareCardTo(newsId, art.key!, tpl, t, () => patch(t.accountId, { state: 'gonderiliyor' }), { format: kind, caption: sentCaption, digest: art.meta?.digest }) })))
      } else {
        for (const t of all) {
          patch(t.accountId, { state: 'gonderiliyor' })
          const r = await sendManualShare({ newsId, mode: 'story', targets: { ...EMPTY_TARGETS, [t.platform]: [t.accountId] }, names: new Map([[t.accountId, t.name ?? t.accountId]]), extra: { headline: story!.headline, storySummary: story!.summary } })
          const lost = r.status === 0 || r.status >= 500
          patch(t.accountId, { row: r.rows[0] ?? { ...emptyRow(t), format: 'story', error: r.message ?? 'Paylaşılamadı', ...(lost ? { code: 'uncertain', ledgerStatus: 'uncertain' } : {}) } })
        }
      }
    } finally {
      sending.current = false
      onFinished()
    }
  }

  const plan = async () => {
    if (sending.current || !planAt || planErr || !art || !approved) return
    sending.current = true
    setBusy(true)
    setError(null)
    const r = await reelsCall<{ created?: string[]; updated?: string[]; rejected?: Array<{ reason: string }> }>('POST', '/api/admin/social/scheduled-shares', { newsId, mode: kind, dueAt: planAt, accountIds: list().map((t) => t.accountId), ...(art.key ? { cardKey: art.key, cardFrames: art.urls.length, ...(sentCaption ? { caption: sentCaption } : {}) } : {}) })
    sending.current = false
    setBusy(false)
    if (!r.ok) return setError(r.error)
    const n = (r.data.created?.length ?? 0) + (r.data.updated?.length ?? 0)
    const no = r.data.rejected ?? []
    fav.markUsed(tpl)
    touched.current = false
    writeStill(newsId, kind, null)
    setPlanned(`${n} hesap için ${formatIstanbul(planAt)} saatine planlandı.${no.length ? ` ${no.length} hesap planlanamadı: ${no.map((x) => x.reason).join(', ')}` : ''}`)
    setStep('sonuc')
  }

  const at = steps.indexOf(step)
  const back = () => (at <= 0 ? onExit() : setStep(steps[at - 1]!))
  const picture = (small = false) => art ? (
    <div className={cn('flex gap-2', small ? '' : 'snap-x justify-center overflow-x-auto [&:has(img+img)]:justify-start')}>
      {(small ? art.urls.slice(0, 1) : art.urls).map((u, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={u} src={u} alt={`Yayımlanacak görsel${art.urls.length > 1 ? ` ${i + 1}` : ''}`} className={cn('rounded-lg border border-[rgb(var(--color-border))]', small ? 'h-24 w-auto' : 'max-h-[44dvh] w-auto max-w-full snap-center')} />
      ))}
    </div>
  ) : null
  const bar = (next: React.ReactNode) => (
    <div className={cn(M_BAR, 'flex gap-2')}>
      <button type="button" onClick={back} className={M_SECONDARY}>Geri</button>
      {next}
    </div>
  )
  const alert = error ? <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-[14px] text-red-800 dark:text-red-200">{error}</p> : null
  const STEP_AT: Record<Step, [number, string]> = { sablon: [2, isPost ? 'Post şablonu' : 'Hikâye şablonu'], duzen: [3, 'Düzenle ve önizle'], kontrol: [3, 'Son kontrol'], hesap: [4, 'Hesap seçimi'], onay: [4, 'Yayın onayı'], sonuc: [4, 'Sonuç'] }
  const head = <MSteps at={STEP_AT[step][0]} label={STEP_AT[step][1]} />

  if (step === 'sablon') {
    // Şablon kütüphanesinde son seçilen şablon en başta durur
    if (lastUsed.current === undefined && fav.recent.length) lastUsed.current = fav.recent[0]
    const rank = (id: string) => (id === lastUsed.current ? 2 : id === info?.suggested ? 1 : 0)
    const cardsOpen = info?.templates.filter((t) => !t.blocked && (isPost || !t.set)) ?? []
    const open = (isPost ? cardsOpen : [THEME, ...cardsOpen]).slice().sort((a, b) => rank(b.id) - rank(a.id) || Number(b.id === 'tema') - Number(a.id === 'tema'))
    const shut = info?.templates.filter((t) => t.blocked) ?? []
    const shown = open.filter((t, i) => (group === 'hepsi' ? true : group === 'favori' ? fav.favorites.includes(t.id) : group === 'yerel' ? LOCAL.has(t.id) : i < 4 || t.id === tpl))
    const shape = !isPost ? 'aspect-[9/16]' : aspect === '4:5' ? 'aspect-[4/5]' : 'aspect-square'
    return (
      <div className="space-y-4">
        {head}
        {isPost ? (
          <div role="radiogroup" aria-label="Oran" className="grid grid-cols-2 gap-2">
            {(['4:5', '1:1'] as const).map((a) => (
              <button key={a} type="button" role="radio" aria-checked={aspect === a} disabled={busy} onClick={() => { setAspect(a); dropArt() }} className={cn(mChip(aspect === a), 'px-2')}>
                {a} · {SIZE[a].replace(/ /g, '')}
              </button>
            ))}
          </div>
        ) : (
          <div role="group" aria-label="Hikâye türü" className="grid grid-cols-2 gap-2">
            <button type="button" aria-pressed className={cn(mChip(true), 'px-2')}>Fotoğraf hikâye</button>
            <button type="button" aria-pressed={false} onClick={onVideo} className={cn(mChip(false), 'px-2')}>Video hikâye</button>
          </div>
        )}
        {resume ? (
          <div className={cn(M_CARD, 'p-3')}>
            <p className="text-[15px] font-semibold">Yarım kalan düzenlemen var</p>
            <p className="mt-0.5 line-clamp-2 text-[13px] text-[rgb(var(--color-muted))]">{resume.content?.headline ?? resume.story?.headline}</p>
            <div className="mt-2 grid grid-cols-2 gap-2"><button type="button" onClick={openDraft} className={M_PRIMARY}>Devam et</button><button type="button" onClick={() => { writeStill(newsId, kind, null); setResume(null) }} className={M_SECONDARY}>Yeniden başla</button></div>
          </div>
        ) : null}
        {alert}
        {error && !info ? <button type="button" onClick={() => void (isPost ? loadTemplate() : drawStory(story))} className={M_SECONDARY}>Yeniden dene</button> : null}
        {isPost && !info && !error ? <p role="status" className="flex items-center gap-2 py-8 text-[15px] text-[rgb(var(--color-muted))]"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Şablonlar hazırlanıyor</p> : null}
        {open.length ? <div role="group" aria-label="Şablon süzgeci" className="grid grid-cols-4 gap-1.5">{([['oneri', 'Önerilen'], ['favori', 'Favoriler'], ['yerel', 'Yerel'], ['hepsi', 'Tümü']] as const).map(([v, l]) => <button key={v} type="button" aria-pressed={group === v} onClick={() => setGroup(v)} className={cn(mChip(group === v), 'px-1')}>{l}</button>)}</div> : null}
        {open.length && !shown.length ? <p className="py-6 text-center text-[14px] text-[rgb(var(--color-muted))]">{group === 'favori' ? 'Henüz favorin yok. Şablonun yıldızına dokununca burada, bu telefonda saklanır.' : 'Bu haber için uygun yerel şablon yok.'}</p> : null}
        <div role="radiogroup" aria-label={isPost ? 'Post şablonu' : 'Hikâye şablonu'} className="grid grid-cols-2 gap-2.5">
          {shown.map((t) => (
            <div key={t.id} className="relative min-w-0">
              <button type="button" role="radio" aria-checked={tpl === t.id} onClick={() => choose(t.id)} className={cn(M_CARD, 'block w-full min-w-0 overflow-hidden text-left', tpl === t.id && 'border-[rgb(var(--color-brand))] ring-1 ring-[rgb(var(--color-brand))]')}>
                <span aria-hidden className={cn('relative block w-full overflow-hidden bg-[#16324a]', shape)}>
                  {info?.contents?.[t.id] ? (
                    <CardCanvas tpl={t.id as NewsCardTemplate} content={t.id === tpl && content ? (content as NewsCardContent) : info.contents[t.id]!} aspect={isPost ? aspect : '9:16'} width={400} />
                  ) : (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {image ? <img src={image} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" /> : null}
                      <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
                      <span className="absolute inset-x-2 bottom-[14%] line-clamp-4 text-[13px] font-semibold uppercase leading-tight text-white">{t.id === THEME.id && story ? story.headline : newsTitle}</span>
                    </>
                  )}
                </span>
                <span className="block px-2.5 py-2"><span className="block truncate text-[14px] font-medium">{t.label}</span><span className="block truncate text-[12px] text-[rgb(var(--color-muted))]">{isPost && t.id === info?.suggested ? 'Bu haber için önerilen' : t.desc}</span></span>
              </button>
              <FavoriteButton on={fav.favorites.includes(t.id)} name={t.label} onToggle={() => fav.toggle(t.id)} className="absolute right-0 top-0" />
            </div>
          ))}
        </div>
        {shown.length ? <MInfo title="Haberinle önizleme">Küçük resimler bu haberin görseli ve metniyle çizilir. Yayımlanacak dosya sonraki adımda hazırlanır.</MInfo> : null}
        {shut.length ? (
          <details className={cn(M_CARD, 'px-3')}>
            <summary className="flex min-h-12 cursor-pointer items-center text-[14px] text-[rgb(var(--color-muted))]">{shut.length} şablon bu habere uygun değil</summary>
            <ul className="space-y-2 pb-3 text-[13px]">{shut.map((t) => <li key={t.id}><b>{t.label}:</b> {t.blocked}</li>)}</ul>
          </details>
        ) : null}
        {bar(<button type="button" disabled={isCard ? busy || !content : false} onClick={() => { setStep('duzen'); if (isCard && !art && !problem) void drawCard() }} className={cn(M_PRIMARY, 'min-w-0 flex-1')}>{isPost ? 'Seçili şablonla devam' : 'Seçili hikâye şablonuyla devam'}</button>)}
      </div>
    )
  }

  if (step === 'duzen') {
    return (
      <div className="space-y-4">
        {head}
        {info?.review || info?.sensitive ? <p role="note" className="rounded-lg bg-amber-500/10 px-3 py-2 text-[14px] text-amber-900 dark:text-amber-200">Hassas haber. Paylaşmadan önce başlığı ve metni bir editör okumalı.</p> : null}
        {art ? (
          <figure>
            {picture()}
            <figcaption className="mt-2 text-center text-[13px] text-[rgb(var(--color-muted))]">{size}{art.urls.length > 1 ? ` · ${art.urls.length} kare` : ''}. {isPost ? 'Hesaplara bu görsel gönderilir.' : 'Hikâye bu çizimle üretilir.'}</figcaption>
          </figure>
        ) : (
          isCard && content ? (
            <figure>
              <CropFrame active={tool === 'gorsel' && !!content.imageUrl && WITH_PHOTO.has(tpl)} focus={focus} photo={drawn?.photo ?? null} onFocus={(f) => edit({ focus: f })} style={{ maxWidth: `calc(44dvh * ${isPost ? (aspect === '4:5' ? 0.8 : 1) : 0.5625})` }}>
                <CardCanvas tpl={tpl as NewsCardTemplate} content={content as NewsCardContent} aspect={isPost ? aspect : '9:16'} width={720} label="Canlı önizleme" onDrawn={setDrawn} className="rounded-lg border border-[rgb(var(--color-border))]" />
              </CropFrame>
              <figcaption role="status" className="mt-2 text-center text-[13px] text-[rgb(var(--color-muted))]">{busy ? 'Yayımlanacak dosya hazırlanıyor' : tool === 'gorsel' ? 'Görseli parmağınla sürükle, iki parmakla yakınlaştır.' : 'Canlı önizleme. Yayımlanacak dosyayı aşağıdan hazırla.'}</figcaption>
            </figure>
          ) : <div role="status" className={cn(M_CARD, 'flex min-h-40 items-center justify-center gap-2 p-4 text-center text-[14px] text-[rgb(var(--color-muted))]')}>
            {busy ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Görsel çiziliyor</> : 'Görseli görmek için aşağıdan hazırla.'}
          </div>
        )}
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Geri al" disabled={!hist.past.length} onClick={() => step2(undo)} className={cn(M_SECONDARY, 'w-12 shrink-0 px-0')}><Undo2 className="h-5 w-5" aria-hidden /></button>
          <button type="button" aria-label="İleri al" disabled={!hist.future.length} onClick={() => step2(redo)} className={cn(M_SECONDARY, 'w-12 shrink-0 px-0')}><Redo2 className="h-5 w-5" aria-hidden /></button>
          <p className="min-w-0 text-[13px] text-[rgb(var(--color-muted))]">{hist.past.length ? 'Değişiklikler bu telefonda saklanıyor' : 'Henüz değişiklik yok'}</p>
        </div>
        <div role="group" aria-label="Düzenleme araçları" className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setStep('sablon')} className={cn(mChip(false), 'px-2.5')}>Şablon</button>
          {([['metin', 'Başlık', true], ['gorsel', 'Görsel', isCard && !!content?.imageUrl && WITH_PHOTO.has(tpl)], ['renk', 'Stil', isCard && tpl === 'manset'], ['aciklama', 'Açıklama', isPost]] as const).filter((x) => x[2]).map(([v, l]) => <button key={v} type="button" aria-pressed={tool === v} onClick={() => setTool(v)} className={cn(mChip(tool === v), 'px-2.5')}>{l}</button>)}
        </div>
        {alert}
        <div id="paylasim-metni" className="mobile-share-flow scroll-mt-16">
          <div className="space-y-3">
            {tool === 'metin' && isCard && content ? <CardContentFields tpl={tpl} content={content} set={edit} /> : null}
            {tool === 'gorsel' && content?.imageUrl ? (
              <>
                {photos.length > 1 ? (
                  <div role="radiogroup" aria-label="Haberin görselleri" className="grid grid-cols-4 gap-2">
                    {photos.map((u, i) => (
                      <button key={u} type="button" role="radio" aria-checked={content.imageUrl === u} aria-label={`${i + 1}. görsel`} onClick={() => content.imageUrl !== u && edit({ imageUrl: u, focus: undefined })} className={cn('overflow-hidden rounded-lg border-2', content.imageUrl === u ? 'border-[rgb(var(--color-brand))]' : 'border-transparent')}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={u} alt="" loading="lazy" className="aspect-square w-full object-cover" />
                      </button>
                    ))}
                  </div>
                ) : <p>Haberde tek görsel var. Yenisini haberi düzenleyerek eklersin.</p>}
                {([['x', 'Yatay konum', 0, 1], ['y', 'Dikey konum', 0, 1], ['zoom', 'Yakınlaştırma', 1, 3]] as const).map(([k, l, min, max]) => (
                  <label key={k} className="block"><span className="font-bold">{l}</span><input type="range" min={min} max={max} step={0.05} value={focus[k]} onChange={(e) => edit({ focus: { ...focus, [k]: Number(e.target.value) } })} className="block h-11 w-full accent-[rgb(var(--color-brand))]" /></label>
                ))}
                <div className="flex gap-2">
                  <button type="button" aria-label="Uzaklaştır" disabled={focus.zoom <= 1} onClick={() => edit({ focus: { ...focus, zoom: Math.max(1, focus.zoom - 0.25) } })} className={cn(M_SECONDARY, 'w-12 shrink-0 px-0')}><Minus className="h-5 w-5" aria-hidden /></button>
                  <button type="button" aria-label="Yakınlaştır" disabled={focus.zoom >= 3} onClick={() => edit({ focus: { ...focus, zoom: Math.min(3, focus.zoom + 0.25) } })} className={cn(M_SECONDARY, 'w-12 shrink-0 px-0')}><Plus className="h-5 w-5" aria-hidden /></button>
                  {content.focus ? <button type="button" onClick={() => edit({ focus: undefined })} className={M_SECONDARY}>Ortala</button> : null}
                </div>
              </>
            ) : null}
            {tool === 'renk' && content ? (
              <div role="radiogroup" aria-label="Kart stili" className="grid grid-cols-3 gap-2">
                {CARD_THEME_CHOICES.map((t) => <button key={t.id} type="button" role="radio" aria-checked={(content.theme ?? 'haber') === t.id} onClick={() => edit({ theme: t.id })} className={cn('flex min-h-12 items-center gap-2 rounded-[10px] border px-2 text-left', (content.theme ?? 'haber') === t.id ? 'border-[rgb(var(--color-brand))] font-semibold' : 'border-[rgb(var(--color-border))]')}><i aria-hidden className="h-5 w-5 shrink-0 rounded-full border border-white/30" style={{ background: t.color }} />{t.label}</button>)}
              </div>
            ) : null}
            {tool === 'aciklama' ? <CaptionField value={caption ?? info?.caption ?? ''} onChange={(v) => { touched.current = true; setCaption(v) }} /> : null}
            {tool === 'metin' && !isCard && story ? (
              <>
                <label className="block"><span className="font-bold">Başlık</span><textarea className={CARD_FIELD} rows={2} maxLength={160} value={story.headline} onChange={(e) => editStory({ headline: e.target.value })} /></label>
                <label className="block"><span className="font-bold">Özet</span><textarea className={CARD_FIELD} rows={3} maxLength={232} value={story.summary} onChange={(e) => editStory({ summary: e.target.value })} /></label>
              </>
            ) : null}
            <p className="text-[rgb(var(--color-muted))]">Buradaki değişiklik web sitesindeki haberi değiştirmez.</p>
          </div>
        </div>
        {problem || warnings.length ? <ul className="list-disc rounded-lg bg-amber-500/10 py-2 pl-7 pr-3 text-[14px] text-amber-900 dark:text-amber-200">{[problem, ...warnings].filter(Boolean).map((w) => <li key={w}>{w}</li>)}</ul> : null}
        {bar(art ? (
          <button type="button" onClick={() => setStep('kontrol')} className={cn(M_PRIMARY, 'min-w-0 flex-1')}>Önizle ve son kontrol</button>
        ) : (
          <button type="button" disabled={busy || !!problem || (isCard ? !content : !story && !error)} onClick={() => void (isCard ? drawCard() : drawStory(story))} className={cn(M_PRIMARY, 'min-w-0 flex-1')}>Görseli hazırla</button>
        ))}
      </div>
    )
  }

  if (step === 'kontrol') {
    return (
      <div className="space-y-4">
        {head}
        <div className="relative mx-auto w-fit">
          {picture()}
          {!isPost && safe && art ? <SafeArea /> : null}
        </div>
        <section className={cn(M_CARD, 'p-3')}>
          <h2 className="text-[17px] font-semibold">Kontrol listesi</h2>
          {!isPost && isCard && content ? <div hidden><CardCanvas tpl={tpl as NewsCardTemplate} content={content as NewsCardContent} aspect="9:16" width={270} onDrawn={setDrawn} /></div> : null}
          <ul className="mt-1.5 space-y-1.5 text-[14px]">
            {art ? <Measured key={mark} art={art} want={isPost ? aspect : '9:16'} /> : null}
            {isCard ? <li className={warnings.length ? 'text-amber-800 dark:text-[#EDB64F]' : 'text-emerald-700 dark:text-[#39B98A]'}>{warnings.length ? warnings.join(' ') : 'Yarım kalan ya da karta sığmayan yazı yok'}</li> : null}
            {!isPost && isCard && drawn ? <li className={overSafe.length ? 'text-amber-800 dark:text-[#EDB64F]' : 'text-emerald-700 dark:text-[#39B98A]'}>{overSafe.length ? `Güvenli alanın dışında yazı var: «${overSafe[0]!.text}». Uygulama düğmeleri kapatabilir.` : 'Yazıların tamamı güvenli alanda'}</li> : null}
            <li>{photos.length ? 'Görsel: haberin kendi görseli. Yayın hakkını sen doğrula.' : 'Haberde görsel yok'}</li>
            {isPost ? <li>Açıklama: {sentCaption ? 'senin yazdığın metin' : 'haberden hazırlanan metin'}</li> : null}
            <li className="text-[rgb(var(--color-muted))]">{isPost ? 'Yüz ve yazı yerleşimine sen bak.' : 'Kesikli çizgi uygulama düğmelerinin kapattığı alanı gösterir. Yüz çizginin içinde mi, sen bak.'}</li>
          </ul>
        </section>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setFull(true)} className={M_SECONDARY}>Tam ekran</button>
          {isPost ? <button type="button" onClick={() => { setTool('aciklama'); setStep('duzen') }} className={M_SECONDARY}>Açıklama</button> : <button type="button" aria-pressed={safe} onClick={() => setSafe(!safe)} className={M_SECONDARY}>{safe ? 'Alanı gizle' : 'Güvenli alan'}</button>}
        </div>
        <button type="button" onClick={back} className={cn(M_SECONDARY, 'w-full')}>Düzenlemeye geri dön</button>
        <label className={cn(M_CARD, 'flex min-h-14 items-center gap-3 px-3 py-2 text-[15px]')}>
          <input type="checkbox" checked={approved} disabled={!mark} onChange={(e) => setOkDigest(e.target.checked ? mark : null)} className="h-6 w-6 shrink-0 accent-[rgb(var(--color-brand))]" />
          <span>Bu dosyaya baktım, yayımlanmasını onaylıyorum<span className="block text-[13px] text-[rgb(var(--color-muted))]">Düzenlersen onay düşer.</span></span>
        </label>
        <div className={M_BAR}><button type="button" disabled={!approved} onClick={() => setStep('hesap')} className={cn(M_PRIMARY, 'w-full')}>Hesap seçimine devam</button></div>
        {full && art ? <MSheet title={`${isPost ? 'Post' : 'Hikâye'} · ${size}`} full onClose={() => setFull(false)}><div className="space-y-3 pt-3">{art.urls.map((u) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={u} src={u} alt="Yayımlanacak görsel, tam ekran" className="mx-auto max-h-[calc(100dvh-7rem)] w-auto max-w-full" />
        ))}</div></MSheet> : null}
      </div>
    )
  }

  if (step === 'hesap') {
    return (
      <div className="space-y-4">
        {head}
        <div className="mobile-share-flow"><div><ComposerTargetPicker newsId={newsId} mode={kind} value={targets} onChange={setTargets} onOptions={setOptions} include={fits} /></div></div>
        {isPost ? <p className="text-[13px] text-[rgb(var(--color-muted))]">Görsel kart Instagram ve Facebook&apos;a gönderilir. Threads bu kartı almıyor.</p> : null}
        {unfit.length ? <ul className="space-y-1 text-[13px] text-amber-800 dark:text-[#EDB64F]">{unfit.map((a) => <li key={a.accountId}>{a.displayName}: {a.reason}</li>)}</ul> : null}
        {bar(<button type="button" disabled={!count} onClick={() => setStep('onay')} className={cn(M_PRIMARY, 'min-w-0 flex-1')}>{count ? `${count} hesapla devam` : 'Hesap seç'}</button>)}
      </div>
    )
  }

  if (step === 'onay') {
    return (
      <div className="space-y-4">
        {head}
        <div className={cn(M_CARD, 'flex gap-3 p-3')}>
          <div className="shrink-0">{picture(true)}</div>
          <div className="min-w-0 text-[14px]">
            <p className="font-semibold">{isPost ? 'Post' : 'Hikâye'} · {size}</p>
            <p className="text-[rgb(var(--color-muted))]">{chosenTpl?.label}</p>
            <p className="mt-1 line-clamp-3">{newsTitle}</p>
          </div>
        </div>
        <section>
          <h3 className="text-[15px] font-semibold">{count} hesap</h3>
          <ul className="mt-1 space-y-1 text-[14px]">{labels.map((l) => <li key={l}>{l}</li>)}</ul>
        </section>
        {earlier.length ? <p role="note" className="rounded-lg bg-amber-500/10 px-3 py-2 text-[14px] text-amber-900 dark:text-amber-200">Bu haber {isPost ? 'post' : 'hikâye'} olarak daha önce paylaşıldı: {earlier.join(', ')}</p> : null}
        {isPost ? <details className={cn(M_CARD, 'mobile-share-flow px-3')}><summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 text-[15px] font-medium">Açıklama düzenle<span className="text-[13px] font-normal text-[rgb(var(--color-muted))]">{sentCaption ? 'Değiştirildi' : 'Haberden hazır'}</span></summary><div className="pb-3"><CaptionField value={caption ?? info?.caption ?? ''} onChange={(v) => { touched.current = true; setCaption(v) }} /></div></details> : null}
        <div role="radiogroup" aria-label="Ne zaman paylaşılsın" className="grid grid-cols-2 gap-2">
          {([['now', 'Şimdi paylaş'], ['plan', 'Planla']] as const).map(([v, l]) => (
            <button key={v} type="button" role="radio" aria-checked={when === v} onClick={() => setWhen(v)} className={cn('min-h-12 rounded-[10px] border text-[15px]', when === v ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand))]/15 font-semibold' : 'border-[rgb(var(--color-border))]')}>{l}</button>
          ))}
        </div>
        {when === 'plan' ? (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[13px]">Tarih<input type="date" value={date} min={epochToIstanbul(Date.now()).date} onChange={(e) => setDate(e.target.value)} className="mt-1 h-12 w-full rounded-[10px] border border-[rgb(var(--color-border))] bg-transparent px-3 text-[16px]" /></label>
              <label className="text-[13px]">Saat<input type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} className="mt-1 h-12 w-full rounded-[10px] border border-[rgb(var(--color-border))] bg-transparent px-3 text-[16px]" /></label>
            </div>
            <p className={cn('text-[13px]', planErr ? 'text-red-700 dark:text-red-300' : 'text-[rgb(var(--color-muted))]')}>{planErr ?? `${formatIstanbul(planAt!)}, Türkiye saati. Sonraki 5 dakika içinde paylaşılır.`}</p>
            {!isCard ? <p role="note" className="rounded-lg bg-amber-500/10 px-3 py-2 text-[14px] text-amber-900 dark:text-amber-200">Planlı hikâyenin metni saati gelince haberden yeniden hazırlanır. Burada yaptığın metin düzeltmesi kullanılmaz.</p> : null}
          </div>
        ) : null}
        <MInfo title={when === 'plan' ? 'Bu işlem sosyal yayın planlar' : 'Bu işlem sosyal yayın yapar'} tone="warn">Yalnız seçilen {count} hesaba, onayladığın çıktı gönderilir.</MInfo>
        {alert}
        {bar(when === 'plan' ? (
          <button type="button" disabled={busy || !!planErr} onClick={() => void plan()} className={cn(M_PRIMARY, 'min-w-0 flex-1')}>{busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <CalendarClock className="h-4 w-4" aria-hidden />} {count} hesap için planla</button>
        ) : (
          <button type="button" onClick={() => void publish()} className={cn(M_PRIMARY, 'min-w-0 flex-1')}><Send className="h-4 w-4" aria-hidden /> {count} hesaba paylaş</button>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {planned ? <p role="status" className="text-[15px]">{planned}</p> : null}
      {live ? <ShareProgress live={live} serverSide={isCard} onLeave={onExit} /> : null}
      <div className="grid gap-2">
        <Link href={planned ? '/admin/planlananlar' : '/admin/social/shares'} className={M_PRIMARY}>{planned ? 'Planlananları aç' : 'Paylaşım merkezine dön'}</Link>
        <button type="button" onClick={onExit} className={M_SECONDARY}>Habere dön</button>
      </div>
    </div>
  )
}

/** Dosyanın kendisinden ölçülen boyut; tarayıcıda açılan görselle sunucunun kaydı birlikte denetlenir. */
function Measured({ art, want }: { art: Art; want: Aspect | '9:16' }) {
  const [seen, setSeen] = useState<Array<{ w: number; h: number } | null> | null>(null)
  useEffect(() => {
    let alive = true
    void Promise.all(art.urls.map((u) => new Promise<{ w: number; h: number } | null>((done) => {
      const img = new Image()
      img.onload = () => done({ w: img.naturalWidth, h: img.naturalHeight })
      img.onerror = () => done(null)
      img.src = u
    }))).then((x) => alive && setSeen(x))
    return () => {
      alive = false
    }
  }, [art.urls])
  if (!seen) return <li role="status">Dosya ölçülüyor</li>
  const bad = seen.findIndex((x) => !x || `${x.w} × ${x.h}` !== SIZE[want])
  const first = seen[0]
  const kb = art.meta ? Math.round(art.meta.bytes.reduce((a, b) => a + b, 0) / 1024) : 0
  if (bad >= 0) return <li className="text-red-700 dark:text-red-300">{seen[bad] ? `Boyut beklenen gibi değil: ${seen[bad]!.w} × ${seen[bad]!.h}. Görseli yeniden hazırla.` : 'Dosya açılamadı. Görseli yeniden hazırla.'}</li>
  return <li className="text-emerald-700 dark:text-[#39B98A]">Ölçülen boyut: {first!.w} × {first!.h}{seen.length > 1 ? `, ${seen.length} kare` : ''} · JPEG{kb ? ` · ${kb} KB` : ''}</li>
}

/** Görsel aracı açıkken önizleme parmakla sürüklenir ve iki parmakla yakınlaştırılır; düğme ve sürgüler aynı değeri değiştirir. */
function CropFrame({ active, focus, photo, onFocus, style, children }: { active: boolean; focus: { x: number; y: number; zoom: number }; photo: { w: number; h: number } | null; onFocus: (f: { x: number; y: number; zoom: number }) => void; style?: React.CSSProperties; children: React.ReactNode }) {
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const gap = () => {
    const [a, b] = [...fingers.current.values()]
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }
  const lift = (e: React.PointerEvent) => void fingers.current.delete(e.pointerId)
  return (
    <div
      className={cn('relative mx-auto w-full', active && 'cursor-grab touch-none rounded-lg ring-2 ring-[rgb(var(--color-brand))]')}
      style={style}
      onPointerDown={(e) => {
        if (!active) return
        e.currentTarget.setPointerCapture(e.pointerId)
        fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      }}
      onPointerMove={(e) => {
        const was = fingers.current.get(e.pointerId)
        if (!active || !was || !photo) return
        const before = gap()
        fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (fingers.current.size === 2) {
          const now = gap()
          if (before > 0) onFocus({ ...focus, zoom: Math.min(3, Math.max(1, (focus.zoom * now) / before)) })
        } else {
          const box = e.currentTarget.getBoundingClientRect()
          onFocus(dragFocus(focus, e.clientX - was.x, e.clientY - was.y, { w: box.width, h: box.height }, photo))
        }
      }}
      onPointerUp={lift}
      onPointerCancel={lift}
    >
      {children}
    </div>
  )
}

function CaptionField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="font-bold">Açıklama</span>
      <textarea className={CARD_FIELD} rows={8} maxLength={CAPTION_MAX} value={value} onChange={(e) => onChange(e.target.value)} />
      <span className="mt-1 block text-[rgb(var(--color-muted))]">{value.length} / {CAPTION_MAX}. Bütün seçili hesaplara bu metin gider. Boş bırakırsan haberden hazırlanır.</span>
    </label>
  )
}

/** Hikâyede Instagram ve Facebook düğmelerinin kapattığı üst ve alt pay (1920 pikselde 250 ve 340). */
function SafeArea() {
  return <div aria-hidden className="pointer-events-none absolute inset-x-[5.5%] bottom-[17.7%] top-[13%] rounded border-2 border-dashed border-white/80 shadow-[0_0_0_1px_rgba(0,0,0,.4)]" />
}

/** Hesap bazında gerçek durum. Yüzde, sonucu kesinleşen hesabın toplam hesaba oranıdır; hesap içi yüzdeyi platform vermez. */
export function ShareProgress({ live, serverSide, onLeave }: { live: Live[]; /** Gönderim sunucudaki işte mi sürüyor */ serverSide: boolean; onLeave: () => void }) {
  const left = live.filter((l) => !l.row).length
  const waiting = live.some((l) => !l.row && l.state === 'bekliyor')
  const canLeave = serverSide && !waiting
  const pct = Math.round(((live.length - left) / Math.max(1, live.length)) * 100)
  const sent = live.filter((l) => l.row?.success || l.row?.code === 'already_published').length
  return (
    <section aria-live="polite">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[17px] font-semibold">{left ? `${left} hesap sürüyor` : 'Gönderim bitti'}</h2>
        <span className="text-[15px] font-semibold tabular-nums">%{pct}</span>
      </div>
      <div role="progressbar" aria-label="Sonucu belli olan hesaplar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="mt-2 h-2 overflow-hidden rounded-full bg-[rgb(var(--color-surface))]"><div className="h-full rounded-full bg-[rgb(var(--color-brand))]" style={{ width: `${pct}%` }} /></div>
      <p className="mt-2 text-[14px] text-[rgb(var(--color-muted))]">{left ? (canLeave ? 'Bu ekrandan çıkabilirsin; gönderim sunucuda sürer.' : 'Bütün hesaplar başlayana kadar bu ekranda kal.') : `${live.length} hesabın ${sent} tanesinde yayımlandı.`}</p>
      {left && canLeave ? <button type="button" onClick={onLeave} className={cn(M_SECONDARY, 'mt-3 w-full')}>Çık, çalışmaya devam et</button> : null}
      <ul className="mt-3 space-y-2">
        {live.map(({ target, state, row }) => {
          const ok = row?.success || row?.code === 'already_published'
          const unsure = row && !ok && (row.ledgerStatus === 'uncertain' || row.code === 'uncertain' || row.code === 'uncertain_previous_attempt' || row.code === 'in_progress')
          const Icon = !row ? Loader2 : ok ? CheckCircle2 : unsure ? AlertTriangle : XCircle
          return (
            <li key={target.accountId} className={cn(M_CARD, 'flex gap-3 p-3')}>
              <Icon aria-hidden className={cn('mt-0.5 h-5 w-5 shrink-0', !row ? 'animate-spin text-[rgb(var(--text-link))]' : ok ? 'text-emerald-600 dark:text-[#39B98A]' : unsure ? 'text-amber-600 dark:text-[#EDB64F]' : 'text-red-600 dark:text-red-400')} />
              <div className="min-w-0">
                <p className="break-words text-[15px] font-medium">{target.platform === 'instagram' ? 'Instagram' : 'Facebook'} · {target.name ?? target.accountId}</p>
                <p className="text-[13px] text-[rgb(var(--color-muted))]">{!row ? (state === 'bekliyor' ? 'Sırada' : 'Gönderiliyor') : row.code === 'already_published' ? 'Daha önce yayımlanmış' : ok ? 'Yayımlandı' : row.code === 'in_progress' ? 'Bu hesaba gönderim zaten sürüyor.' : unsure ? 'Sonuç belirsiz. Yeniden gönderilmedi; platformda kontrol et.' : row.error}</p>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
