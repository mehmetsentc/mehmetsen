'use client'

/**
 * MOBILE-ADMIN-1 Faz 2 — 3-step mobile editor (create + light edit).
 *   1 · Fotoğraf + başlık   2 · Metin (spot + paragraflar)   3 · Yayın (kategori, şehir/ilçe,
 *   son dakika, önizleme, Taslak / Onaya gönder / Yayınla)
 * Uses the same APIs as the desktop editor (POST /api/admin/news, PUT /api/admin/news/[id]).
 * Slug, SEO title/description are filled by the server as before ("Gelişmiş" = desktop editor).
 * Edit mode never rewrites a body that holds images / headings / lists — that stays a
 * desktop-editor job (the text box is locked with a link).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { askConfirm } from '@/components/admin/ui/confirm'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Camera, Check, ChevronRight, ImagePlus, Loader2, MapPin, MoreHorizontal, Sparkles } from 'lucide-react'
import { auth } from '@/lib/firebase/auth'
import { storageService } from '@/services/storageService'
import { useCmsAuth } from '@/hooks/useCmsAuth'
import { getMobileCategoryLabel } from '@/lib/mobileAdminCategory'
import { filterProvincesByQuery, getCityCategoryName, getDistrictsForProvince, isTurkishProvinceSlug } from '@/constants/cities'
import { bodyToBlocks, imageProblem, isPlainParagraphBody } from '@/lib/mobileAdminRules'
import type { ArticleBlock } from '@/lib/articleBlocks'
import type { Post } from '@/types/post'
import { cn } from '@/lib/utils'
import { MobileCategorySheet } from './MobileCategorySheet'
import { emptyDraft, hasContent, readDraft, sourceUrlProblem, writeDraft, type Draft } from './editorDraft'
import { M_PRIMARY, M_SECONDARY, MSheet } from './mobileUi'

const TITLE_MAX = 70

function initialBody(post: { bodyBlocks?: ArticleBlock[]; content?: string }): string {
  const blocks = post.bodyBlocks ?? []
  if (blocks.length) return blocks.map((b) => (b.type === 'paragraph' ? b.text : '')).filter(Boolean).join('\n\n')
  return (post.content ?? '').replace(/<\/p>\s*<p[^>]*>/gi, '\n\n').replace(/<[^>]+>/g, '').trim()
}

function newRequestId(): string {
  try {
    return crypto.randomUUID()
  } catch {
    return `m-${Date.now()}-${Math.random().toString(36).slice(2)}`
  }
}

const LABEL = 'text-[13px] font-medium text-[rgb(var(--color-muted))]'
const FIELD = 'mt-1.5 w-full rounded-[10px] border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 text-[16px] text-[rgb(var(--color-text))] outline-none focus:ring-2 focus:ring-[rgb(var(--color-brand))]/30'

export function MobileEditor({ mode, post, breakingDefault = false }: { mode: 'create' | 'edit'; post?: Post | null; breakingDefault?: boolean }) {
  const router = useRouter()
  const { user, can } = useCmsAuth()
  const canPublish = can('news:publish')

  const original: Draft = useMemo(
    () =>
      post
        ? {
            title: post.title ?? '',
            spot: post.spot ?? '',
            body: initialBody(post),
            imageUrl: post.coverImageUrl ?? '',
            categoryId: post.categoryId ?? 'gundem',
            isBreaking: post.isBreaking === true,
            citySlug: post.citySlug ?? '',
            districtSlug: post.districtSlug ?? '',
          }
        : emptyDraft(breakingDefault),
    [post, breakingDefault]
  )
  // Edit: read the stored body blocks from the API (the list mapping can drop them for
  // queue drafts). Until they are known the text box stays locked — never risk wiping
  // images / headings by saving plain paragraphs over them.
  const [stored, setStored] = useState<{ blocks: ArticleBlock[] | null; content: string } | undefined>(undefined)
  useEffect(() => {
    if (mode !== 'edit' || !post) return
    let alive = true
    void (async () => {
      try {
        const token = (await auth.currentUser?.getIdToken()) ?? ''
        const res = await fetch(`/api/admin/news/${encodeURIComponent(post.id)}`, { headers: { Authorization: `Bearer ${token}` } })
        if (!res.ok) throw new Error(String(res.status))
        const body = (await res.json()) as { data?: { bodyBlocks?: unknown; content?: unknown; description?: unknown } }
        const blocks = Array.isArray(body.data?.bodyBlocks) ? (body.data!.bodyBlocks as ArticleBlock[]) : null
        const content = typeof body.data?.content === 'string' ? body.data.content : typeof body.data?.description === 'string' ? body.data.description : ''
        if (alive) setStored({ blocks, content })
      } catch {
        if (alive) setStored({ blocks: [{ id: 'x', type: 'divider' }], content: '' }) // unknown → locked
      }
    })()
    return () => {
      alive = false
    }
  }, [mode, post])
  const bodyLocked =
    mode === 'edit' && (!stored || !isPlainParagraphBody({ bodyBlocks: stored.blocks, content: stored.content }))

  const [d, setD] = useState<Draft>(original)
  const [restored, setRestored] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [savedAt, setSavedAt] = useState<'yaziliyor' | 'kayitli' | 'kapali' | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadPct, setUploadPct] = useState(0)
  const [failedImage, setFailedImage] = useState<File | null>(null)
  const [busy, setBusy] = useState<null | 'draft' | 'pending' | 'published' | 'save'>(null)
  const [error, setError] = useState<string | null>(null)
  const [catOpen, setCatOpen] = useState(false)
  const [cityQuery, setCityQuery] = useState('')
  const requestId = useRef(newRequestId())

  // create: restore the phone's unsent draft once, then autosave
  useEffect(() => {
    if (mode !== 'create') return
    const saved = readDraft()
    if (saved && hasContent(saved)) {
      setD({ ...emptyDraft(breakingDefault), ...saved })
      setRestored(true)
    }
    if (new URLSearchParams(window.location.search).get('kaynak')) window.setTimeout(() => document.getElementById('haber-kaynak')?.focus(), 300)
  }, [mode, breakingDefault])
  // Ham haber incelemesinde seçilen kategori ve il: alanlar dolu gelir, kaydedince habere yazılır
  useEffect(() => {
    if (mode !== 'edit') return
    const q = new URLSearchParams(window.location.search)
    const cat = q.get('kategori')
    const il = q.get('il')
    if (!cat && il === null) return
    setD((cur) => ({ ...cur, ...(cat ? { categoryId: cat } : {}), ...(il !== null && (!il || isTurkishProvinceSlug(il)) && il !== cur.citySlug ? { citySlug: il, districtSlug: '' } : {}) }))
  }, [mode])
  useEffect(() => {
    if (mode !== 'create') return
    if (hasContent(d)) setSavedAt('yaziliyor')
    const id = window.setTimeout(() => {
      const ok = writeDraft(hasContent(d) ? d : null)
      setSavedAt(hasContent(d) ? (ok ? 'kayitli' : 'kapali') : null)
    }, 400)
    return () => window.clearTimeout(id)
  }, [d, mode])

  useEffect(() => {
    if (!stored || bodyLocked) return
    const fromStored = initialBody({ bodyBlocks: stored.blocks ?? undefined, content: stored.content })
    if (fromStored && fromStored !== original.body) {
      original.body = fromStored
      setD((cur) => (cur.body === '' || cur.body === initialBody(post ?? {}) ? { ...cur, body: fromStored } : cur))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stored, bodyLocked])

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((cur) => ({ ...cur, [k]: v }))
  const districts = useMemo(() => (d.citySlug ? getDistrictsForProvince(d.citySlug) : []), [d.citySlug])
  const cityMatches = useMemo(() => (cityQuery.trim() ? filterProvincesByQuery(cityQuery, 6) : []), [cityQuery])

  async function onPickImage(file: File | null) {
    if (!file || !user) return
    const bad = imageProblem(file)
    setFailedImage(null)
    if (bad) return setError(bad)
    setUploading(true)
    setUploadPct(0)
    setError(null)
    try {
      const url = await storageService.uploadPostImage(file, user.uid, `mobile-${Date.now()}`, setUploadPct)
      set('imageUrl', url)
    } catch {
      // Dosya elde tutulur: bağlantı gelince yeniden seçmeden denenir
      setFailedImage(file)
    } finally {
      setUploading(false)
    }
  }

  function geoFields(x: Draft) {
    const district = districts.find((t) => t.slug === x.districtSlug)
    return {
      city: x.citySlug ? getCityCategoryName(x.citySlug) : '',
      citySlug: x.citySlug,
      district: district?.name ?? '',
      districtSlug: x.districtSlug,
    }
  }

  async function submit(action: 'draft' | 'pending' | 'published' | 'save') {
    if (!d.title.trim()) {
      setError('Başlık gerekli')
      document.getElementById('haber-baslik')?.focus()
      return
    }
    const badSource = mode === 'create' ? sourceUrlProblem(d.sourceUrl) : null
    if (badSource) {
      setError(badSource)
      return
    }
    if (action === 'published' && !canPublish) {
      setError('Doğrudan yayınlama yetkiniz yok — onaya gönderin')
      return
    }
    if (action === 'published' && !(await askConfirm('Haber şimdi yayınlanacak. Emin misiniz?', { ok: 'Yayınla' }))) return
    const current = auth.currentUser
    if (!current) {
      setError('Giriş gerekli')
      return
    }
    setBusy(action)
    setError(null)
    try {
      const token = await current.getIdToken()
      const blocks = bodyToBlocks(d.body)
      const firstPara = blocks[0]?.type === 'paragraph' ? blocks[0].text : ''
      let res: Response
      if (mode === 'create') {
        res = await fetch('/api/admin/news', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: d.title.trim(),
            spot: d.spot.trim(),
            summary: (d.spot.trim() || firstPara || d.title.trim()).slice(0, 280),
            ...(blocks.length ? { bodyBlocks: blocks } : { content: d.spot.trim() || d.title.trim() }),
            categoryId: d.categoryId,
            status: action === 'save' ? 'draft' : action,
            isBreaking: d.isBreaking,
            thumbnail: d.imageUrl || undefined,
            ...geoFields(d),
            ...(d.sourceUrl?.trim() ? { sourceUrl: d.sourceUrl.trim() } : {}),
            ...(d.sourceLabel?.trim() ? { sourceLabel: d.sourceLabel.trim() } : {}),
            ...(d.socialCaption?.trim() ? { socialCaption: d.socialCaption.trim() } : {}),
            ...(d.socialStorySummary?.trim() ? { socialStorySummary: d.socialStorySummary.trim() } : {}),
            createRequestId: requestId.current,
          }),
        })
      } else {
        // only what changed
        const patch: Record<string, unknown> = {}
        if (d.title !== original.title) patch.title = d.title.trim()
        if (d.spot !== original.spot) patch.spot = d.spot.trim()
        if (!bodyLocked && d.body !== original.body && blocks.length) patch.bodyBlocks = blocks
        if (d.imageUrl && d.imageUrl !== original.imageUrl) patch.thumbnail = d.imageUrl
        if (d.categoryId !== original.categoryId) patch.categoryId = d.categoryId
        if (d.isBreaking !== original.isBreaking) patch.isBreaking = d.isBreaking
        if (d.citySlug !== original.citySlug || d.districtSlug !== original.districtSlug) Object.assign(patch, geoFields(d))
        if (action !== 'save') patch.status = action
        if (Object.keys(patch).length === 0) {
          router.back()
          return
        }
        res = await fetch(`/api/admin/news/${encodeURIComponent(post!.id)}`, {
          method: 'PUT',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        })
      }
      const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string }
      if (!res.ok) throw new Error(data.error || 'Kayıt başarısız')
      if (mode === 'create') writeDraft(null)
      const status = action === 'save' ? (mode === 'edit' ? post?.status : 'draft') : action
      router.replace(`/admin/news?filter=${status === 'published' ? 'published' : status === 'pending' ? 'pending' : status === 'draft' ? 'draft' : 'all'}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'İşlem başarısız')
    } finally {
      setBusy(null)
    }
  }

  const titleLen = d.title.trim().length
  const titleHint =
    titleLen === 0 ? null : titleLen > TITLE_MAX ? 'Uzun — görselde sığmayabilir, 70 karakterin altında tutun' : titleLen < 25 ? 'Biraz kısa — haberi tam anlatıyor mu?' : null
  const fullHref = mode === 'edit' && post ? `/admin/news/${post.id}/edit?full=1` : `/admin/news/create?full=1`

  return (
    <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col">
      <header
        className="sticky top-0 z-20 border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]"
        style={{ paddingTop: 'max(0.25rem, env(safe-area-inset-top))' }}
      >
        <div className="flex h-14 items-center gap-1 px-1">
          <button type="button" onClick={() => router.back()} className="flex h-11 w-11 items-center justify-center rounded-[10px]" aria-label="Geri"><ArrowLeft className="h-5 w-5" /></button>
          <h1 className="min-w-0 flex-1 truncate text-[20px] font-semibold text-[rgb(var(--color-text))]">{mode === 'edit' ? 'Haberi düzenle' : d.isBreaking ? 'Son dakika haberi' : 'Manuel haber editörü'}</h1>
          <button type="button" onClick={() => setMenuOpen(true)} className="flex h-11 w-11 items-center justify-center rounded-[10px]" aria-label="Diğer işlemler"><MoreHorizontal className="h-5 w-5" /></button>
        </div>
      </header>

      <div className="flex-1 space-y-4 px-4 py-4 pb-44">
        {mode === 'create' && savedAt ? <p role="status" className={cn('text-[13px] font-medium', savedAt === 'kayitli' ? 'text-emerald-700 dark:text-[#39B98A]' : 'text-[rgb(var(--color-muted))]')}>{savedAt === 'yaziliyor' ? 'Taslak kaydediliyor' : savedAt === 'kayitli' ? 'Taslak bu telefonda kayıtlı' : 'Bu tarayıcı otomatik kayda izin vermiyor'}</p> : null}
        {restored ? (
          <div className="flex items-center justify-between rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
            <span>Gönderilmemiş taslağınız geri yüklendi.</span>
            <button
              type="button"
              className="font-bold underline"
              onClick={() => {
                writeDraft(null)
                setD(emptyDraft(breakingDefault))
                setRestored(false)
              }}
            >
              Temizle
            </button>
          </div>
        ) : null}

            <label className="block">
              <span className="text-[13px] font-medium text-[rgb(var(--color-muted))]">Başlık</span>
              <textarea
                id="haber-baslik"
                value={d.title}
                onChange={(e) => set('title', e.target.value)}
                rows={2}
                placeholder="Haberi doğru ve net anlatan başlık…"
                className="mt-1.5 w-full resize-none rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-3 text-[18px] font-semibold leading-snug text-[rgb(var(--color-text))] outline-none focus:ring-2 focus:ring-[rgb(var(--color-brand))]/30"
              />
              <span className="mt-1 flex justify-between gap-2 text-[11px]">
                <span className={titleLen > TITLE_MAX ? 'text-red-600' : 'text-amber-700 dark:text-[#EDB64F]'}>{titleHint}</span>
                <span className={cn('shrink-0', titleLen > TITLE_MAX ? 'font-bold text-red-600' : 'text-[rgb(var(--color-muted))]')}>
                  {titleLen} / {TITLE_MAX}
                </span>
              </span>
            </label>
            <label className="block">
              <span className="text-[13px] font-medium text-[rgb(var(--color-muted))]">Spot / kısa açıklama</span>
              <textarea
                value={d.spot}
                onChange={(e) => set('spot', e.target.value)}
                rows={3}
                placeholder="Kısa olay özeti"
                className="mt-1.5 w-full resize-none rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-3 text-[16px] leading-relaxed text-[rgb(var(--color-text))] outline-none focus:ring-2 focus:ring-[rgb(var(--color-brand))]/30"
              />
            </label>
            <label className="block">
              <span className="text-[13px] font-medium text-[rgb(var(--color-muted))]">Olay bilgileri / metin</span>
              {bodyLocked && mode === 'edit' && !stored ? (
                <p className="mt-1.5 flex items-center gap-2 rounded-xl border border-[rgb(var(--color-border))] p-4 text-sm text-[rgb(var(--color-muted))]">
                  <Loader2 className="h-4 w-4 animate-spin" /> Metin yükleniyor…
                </p>
              ) : bodyLocked ? (
                <div className="mt-1.5 rounded-xl border border-dashed border-[rgb(var(--color-border))] p-4 text-sm text-[rgb(var(--color-muted))]">
                  Bu haberin metninde görsel, ara başlık veya liste var; telefonda değiştirilirse bunlar kaybolur.{' '}
                  <Link href={fullHref} className="font-semibold text-[rgb(var(--color-brand))] underline">
                    Metni tam editörde düzenle
                  </Link>
                </div>
              ) : (
                <>
                  <textarea
                    value={d.body}
                    onChange={(e) => set('body', e.target.value)}
                    rows={8}
                    placeholder={'Ne oldu? Nerede? Ne zaman? Paragraflar arasında bir satır boşluk bırak.'}
                    className="mt-1.5 w-full rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-3 text-[16px] leading-relaxed text-[rgb(var(--color-text))] outline-none focus:ring-2 focus:ring-[rgb(var(--color-brand))]/30"
                  />
                  <span className="mt-1 block text-right text-[11px] text-[rgb(var(--color-muted))]">
                    {bodyToBlocks(d.body).length} paragraf · {d.body.trim() ? d.body.trim().split(/\s+/).length : 0} kelime
                  </span>
                </>
              )}
            </label>
            <div className="overflow-hidden rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
              {d.imageUrl ? (
                <div className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={d.imageUrl} alt="" className="aspect-video w-full object-cover" />
                  <button
                    type="button"
                    className="absolute right-2 top-2 rounded-lg bg-black/60 px-2.5 py-1.5 text-xs font-semibold text-white"
                    onClick={() => set('imageUrl', '')}
                  >
                    Değiştir
                  </button>
                </div>
              ) : (
                <div className="flex gap-2 p-3">
                  <label className="flex min-h-14 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[rgb(var(--color-surface))] text-sm font-semibold text-[rgb(var(--color-text))]">
                    <Camera className="h-5 w-5" />
                    Fotoğraf çek
                    <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { const f = e.target.files?.[0] ?? null; e.target.value = ''; void onPickImage(f) }} />
                  </label>
                  <label className="flex min-h-14 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[rgb(var(--color-surface))] text-sm font-semibold text-[rgb(var(--color-text))]">
                    <ImagePlus className="h-5 w-5" />
                    Galeriden seç
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0] ?? null; e.target.value = ''; void onPickImage(f) }} />
                  </label>
                </div>
              )}
              {uploading ? (
                <p role="status" className="flex items-center justify-center gap-2 pb-3 text-[14px] text-[rgb(var(--color-muted))]">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Fotoğraf yükleniyor, %{Math.round(uploadPct)}
                </p>
              ) : failedImage ? (
                <div role="alert" className="flex items-center gap-3 px-3 pb-3 text-[14px]">
                  <span className="min-w-0 flex-1 break-words">{failedImage.name} yüklenemedi. Yazdıkların duruyor.</span>
                  <button type="button" onClick={() => void onPickImage(failedImage)} className="min-h-11 shrink-0 rounded-[10px] bg-[rgb(var(--color-surface))] px-3 font-semibold">Yeniden dene</button>
                </div>
              ) : null}
            </div>
            {!d.imageUrl && !uploading ? (
              <p className="text-[11px] text-[rgb(var(--color-muted))]">Fotoğrafsız haber sosyal medyada görselle paylaşılamaz; marka arka planı kullanılır.</p>
            ) : null}

            <button
              type="button"
              onClick={() => setCatOpen(true)}
              className="flex min-h-14 w-full items-center justify-between rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-4 text-left"
            >
              <span>
                <span className="block text-[13px] font-medium text-[rgb(var(--color-muted))]">Kategori</span>
                <span className="text-sm font-semibold text-[rgb(var(--color-text))]">{getMobileCategoryLabel(d.categoryId) || 'Kategori seç'}</span>
              </span>
              <ChevronRight className="h-4 w-4 text-[rgb(var(--color-muted))]" />
            </button>

            <div className="rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] p-4">
              <p className="mb-2 flex items-center gap-1.5 text-[13px] font-medium text-[rgb(var(--color-muted))]">
                <MapPin className="h-3.5 w-3.5" /> Şehir / ilçe (yerel haber)
              </p>
              {d.citySlug ? (
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[rgb(var(--color-text))]">{getCityCategoryName(d.citySlug)}</span>
                  <button type="button" className="min-h-11 px-2 text-[14px] font-semibold text-[rgb(var(--text-link))]" onClick={() => setD((c) => ({ ...c, citySlug: '', districtSlug: '' }))}>
                    Kaldır
                  </button>
                </div>
              ) : (
                <>
                  <input
                    value={cityQuery}
                    onChange={(e) => setCityQuery(e.target.value)}
                    placeholder="İl ara (ör. Çanakkale)"
                    className="h-11 w-full rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-3 text-sm outline-none"
                  />
                  {cityMatches.length ? (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {cityMatches.map((c) => (
                        <button
                          key={c.slug}
                          type="button"
                          onClick={() => {
                            setD((cur) => ({ ...cur, citySlug: c.slug, districtSlug: '' }))
                            setCityQuery('')
                          }}
                          className="min-h-10 rounded-full border border-[rgb(var(--color-border))] px-3 text-sm font-medium"
                        >
                          {c.name}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </>
              )}
              {districts.length ? (
                <select
                  value={d.districtSlug}
                  onChange={(e) => set('districtSlug', e.target.value)}
                  className="mt-3 h-11 w-full rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-3 text-sm"
                >
                  <option value="">İlçe (isteğe bağlı)</option>
                  {districts.map((t) => (
                    <option key={t.slug} value={t.slug}>
                      {t.name}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>

            {mode === 'create' ? (
              <section className="space-y-3">
                <label className="block">
                  <span className={LABEL}>Kaynak bağlantısı</span>
                  <input id="haber-kaynak" type="url" inputMode="url" value={d.sourceUrl ?? ''} onChange={(e) => set('sourceUrl', e.target.value)} placeholder="https://" className={cn(FIELD, 'h-12')} />
                </label>
                <label className="block">
                  <span className={LABEL}>Kaynak notu</span>
                  <input value={d.sourceLabel ?? ''} onChange={(e) => set('sourceLabel', e.target.value)} placeholder="Kaynağı belirt" maxLength={120} className={cn(FIELD, 'h-12')} />
                </label>
              </section>
            ) : null}
            {mode === 'create' ? <Link href="/admin/ai/news" className={cn(M_SECONDARY, 'w-full')}><Sparkles className="h-4 w-4" aria-hidden /> AI ile haber taslağı hazırla</Link> : null}
            <Link href={fullHref} className="flex min-h-11 items-center text-[14px] font-medium text-[rgb(var(--text-link))]">Gelişmiş: SEO, galeri, yazar, yayın zamanı</Link>
            {d.title || d.imageUrl ? (
            <div>
              <p className="mb-2 text-[13px] font-medium text-[rgb(var(--color-muted))]">Önizleme</p>
              <div className="overflow-hidden rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))]">
                {d.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={d.imageUrl} alt="" className="aspect-video w-full object-cover" />
                ) : null}
                <div className="p-3.5">
                  <p className="text-[10px] font-bold uppercase text-[rgb(var(--color-brand))]">
                    {d.isBreaking ? 'Son dakika · ' : ''}
                    {getMobileCategoryLabel(d.categoryId)}
                    {d.citySlug ? ` · ${getCityCategoryName(d.citySlug)}` : ''}
                  </p>
                  <p className="mt-1 text-[17px] font-bold leading-snug text-[rgb(var(--color-text))]">{d.title || 'Başlık'}</p>
                  {d.spot ? <p className="mt-1.5 line-clamp-3 text-sm text-[rgb(var(--color-muted))]">{d.spot}</p> : null}
                </div>
              </div>
            </div>
            ) : null}

        {error ? <p role="alert" className="text-[14px] font-medium text-red-700 dark:text-red-300">{error}</p> : null}
      </div>

      <div
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 pt-2"
        style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
      >
        <div className="mx-auto flex max-w-2xl gap-2">
          {mode === 'edit' ? (
            <>
              <button
                type="button"
                disabled={!!busy}
                onClick={() => void submit('save')}
                className="flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[rgb(var(--color-brand))] text-sm font-bold text-white disabled:opacity-60"
              >
                {busy === 'save' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Kaydet
              </button>
              {post?.status !== 'published' && canPublish ? (
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => void submit('published')}
                  className="min-h-12 flex-1 rounded-xl bg-emerald-600 text-sm font-bold text-white disabled:opacity-60"
                >
                  Yayınla
                </button>
              ) : null}
            </>
          ) : (
            <button type="button" disabled={!!busy || uploading} onClick={() => void submit('pending')} className={cn(M_PRIMARY, 'w-full')}>{busy ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Kaydediliyor</> : 'İncelemeye gönder'}</button>
          )}
        </div>
      </div>

      {menuOpen ? (
        <MSheet title="Diğer işlemler" onClose={() => setMenuOpen(false)}>
          <div className="divide-y divide-[rgb(var(--color-border))] [&>*]:flex [&>*]:min-h-12 [&>*]:w-full [&>*]:items-center [&>*]:text-left [&>*]:text-[15px] [&>*]:font-medium">
            {mode === 'create' ? <button type="button" disabled={!!busy} onClick={() => { setMenuOpen(false); void submit('draft') }}>Taslak olarak kaydet</button> : null}
            {mode === 'create' && canPublish ? <button type="button" disabled={!!busy} onClick={() => { setMenuOpen(false); void submit('published') }}>Onaya göndermeden yayımla</button> : null}
            {mode === 'create' ? <Link href="/admin/olustur/medya">Fotoğraf, video ve yükleme</Link> : null}
            <Link href={fullHref}>Tam editör</Link>
          </div>
        </MSheet>
      ) : null}

      <MobileCategorySheet
        open={catOpen}
        onClose={() => setCatOpen(false)}
        categoryId={d.categoryId}
        onSelect={(id) => {
          setD((cur) => ({ ...cur, categoryId: id, isBreaking: id === 'son-dakika' }))
          setCatOpen(false)
        }}
      />
    </div>
  )
}
