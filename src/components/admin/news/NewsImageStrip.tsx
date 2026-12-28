'use client'

/**
 * HABER LİSTESİ — satırdaki görsel önizlemesi: haberin tüm görselleri kendi sırasında (kapak önce),
 * kaydırmalı (ok düğmeleri, dokunmatikte kaydırma, «2/5» sayacı). Kalem düğmesi görsel düzenleme
 * penceresini açar: sil, değiştir, sırala, kapak yap, yeni görsel ekle (dosya ya da https adresi).
 * Kayıt düzenleyicinin kullandığı `PUT /api/admin/news/{id}` ile; tarayıcı onay penceresi yok —
 * silme iki adımlı düğmeyle.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import toast from 'react-hot-toast'
import { ChevronLeft, ChevronRight, ImageOff, ImagePlus, Link2, Loader2, Pencil, RefreshCw, Star, Trash2, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { auth } from '@/lib/firebase/auth'
import { storageService } from '@/services/storageService'
import type { Post } from '@/types/post'
import {
  MAX_NEWS_IMAGES,
  addImages,
  canRemoveImage,
  imagesPayload,
  isHttpImageUrl,
  makeCover,
  moveImage,
  newsImagesOf,
  newsVideoUrlOf,
  postPatchFromImages,
  removeImage,
  replaceImage,
  sameImageList,
  type NewsImage,
} from '@/lib/news/newsImageEdit'

type StripPost = Pick<Post, 'id' | 'title' | 'coverImageUrl' | 'mediaItems'> & {
  imageCaption?: string | null
  imageAlt?: string | null
  additionalImages?: Array<{ url: string; caption?: string; alt?: string; filename?: string }>
}

/** Satırdaki kaydırmalı küçük önizleme. */
export function NewsImageStrip({
  post,
  editable,
  onSaved,
  className,
}: {
  post: StripPost
  /** düzenleme yetkisi / kaynağı uygun mu (haber kuyruğu öğeleri düzenlenmez) */
  editable: boolean
  onSaved?: (patch: Partial<Post> & Record<string, unknown>) => void
  className?: string
}) {
  const images = useMemo(() => newsImagesOf(post), [post])
  const [idx, setIdx] = useState(0)
  const [editing, setEditing] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (idx >= images.length) setIdx(0)
  }, [images.length, idx])

  const go = (i: number) => {
    const el = scroller.current
    if (!el) return
    const n = Math.max(0, Math.min(images.length - 1, i))
    el.scrollTo({ left: n * el.clientWidth, behavior: 'smooth' })
    setIdx(n)
  }

  if (!images.length && !editable) return null

  return (
    <div className={cn('group/strip relative h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-[rgb(var(--color-surface))]', className)}>
      {images.length ? (
        <div
          ref={scroller}
          onScroll={(e) => {
            const el = e.currentTarget
            if (el.clientWidth) setIdx(Math.round(el.scrollLeft / el.clientWidth))
          }}
          className="flex h-full w-full snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {images.map((img, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={img.url}
              src={img.url}
              alt={img.alt || img.caption || ''}
              loading={i === 0 ? 'eager' : 'lazy'}
              className="h-full w-full shrink-0 snap-start object-cover"
            />
          ))}
        </div>
      ) : (
        <button type="button" onClick={() => setEditing(true)} className="flex h-full w-full flex-col items-center justify-center gap-0.5 text-[9px] font-semibold text-[rgb(var(--color-muted))]" title="Görsel ekle">
          <ImageOff className="h-4 w-4" /> Görsel yok
        </button>
      )}

      {images.length > 1 && (
        <>
          <span className="pointer-events-none absolute bottom-0.5 right-0.5 rounded bg-black/65 px-1 text-[9px] font-bold tabular-nums text-white">
            {idx + 1}/{images.length}
          </span>
          {idx > 0 && (
            <button type="button" aria-label="Önceki görsel" onClick={() => go(idx - 1)} className="absolute left-0 top-1/2 flex h-6 w-4 -translate-y-1/2 items-center justify-center rounded-r bg-black/55 text-white opacity-0 transition-opacity focus:opacity-100 group-hover/strip:opacity-100">
              <ChevronLeft className="h-3 w-3" />
            </button>
          )}
          {idx < images.length - 1 && (
            <button type="button" aria-label="Sonraki görsel" onClick={() => go(idx + 1)} className="absolute right-0 top-1/2 flex h-6 w-4 -translate-y-1/2 items-center justify-center rounded-l bg-black/55 text-white opacity-0 transition-opacity focus:opacity-100 group-hover/strip:opacity-100">
              <ChevronRight className="h-3 w-3" />
            </button>
          )}
        </>
      )}

      {editable && images.length > 0 && (
        <button
          type="button"
          aria-label="Görselleri düzenle"
          title="Görselleri düzenle (sil, değiştir, ekle)"
          onClick={() => setEditing(true)}
          className="absolute left-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded bg-black/60 text-white opacity-0 transition-opacity focus:opacity-100 group-hover/strip:opacity-100"
        >
          <Pencil className="h-3 w-3" />
        </button>
      )}

      {editing && (
        <NewsImagesEditor
          post={post}
          initial={images}
          startAt={idx}
          onClose={() => setEditing(false)}
          onSaved={(patch) => {
            onSaved?.(patch)
            setEditing(false)
            setIdx(0)
          }}
        />
      )}
    </div>
  )
}

async function uploadFiles(files: File[], postId: string, onProgress: (p: number) => void): Promise<string[]> {
  const user = auth.currentUser
  if (!user) throw new Error('Giriş gerekli')
  const urls: string[] = []
  for (let i = 0; i < files.length; i++) {
    const f = files[i]!
    if (!f.type.startsWith('image/')) throw new Error(`${f.name}: yalnız görsel dosyası yüklenebilir`)
    if (f.size > 15 * 1024 * 1024) throw new Error(`${f.name}: 15 MB'tan büyük`)
    urls.push(await storageService.uploadPostImage(f, user.uid, postId, (p) => onProgress(((i + p / 100) / files.length) * 100)))
  }
  return urls
}

function NewsImagesEditor({
  post,
  initial,
  startAt,
  onClose,
  onSaved,
}: {
  post: StripPost
  initial: NewsImage[]
  startAt: number
  onClose: () => void
  onSaved: (patch: Partial<Post> & Record<string, unknown>) => void
}) {
  const [list, setList] = useState<NewsImage[]>(initial)
  const [active, setActive] = useState(Math.min(startAt, Math.max(0, initial.length - 1)))
  const [busy, setBusy] = useState<null | 'upload' | 'save'>(null)
  const [progress, setProgress] = useState(0)
  const [armedDelete, setArmedDelete] = useState<number | null>(null)
  const [urlText, setUrlText] = useState('')
  const addInput = useRef<HTMLInputElement>(null)
  const replaceInput = useRef<HTMLInputElement>(null)
  const replaceAt = useRef<number>(0)
  // ÇOKLU VİDEO (27 Ara 2026): kayıttaki bütün videolar sırasıyla korunur (ilki eski videoUrl)
  const videoUrls = useMemo(() => (post.mediaItems ?? []).filter((m) => m.type === 'video').map((m) => m.url), [post])
  const videoUrl = useMemo(() => videoUrls[0] ?? newsVideoUrlOf(post), [post, videoUrls])
  const dirty = !sameImageList(list, initial)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose()
      if (e.key === 'ArrowLeft') setActive((a) => Math.max(0, a - 1))
      if (e.key === 'ArrowRight') setActive((a) => Math.min(list.length - 1, a + 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, list.length, onClose])

  useEffect(() => {
    if (active >= list.length) setActive(Math.max(0, list.length - 1))
  }, [active, list.length])

  const run = async (kind: 'upload', fn: () => Promise<void>) => {
    setBusy(kind)
    setProgress(0)
    try {
      await fn()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Yükleme başarısız')
    } finally {
      setBusy(null)
    }
  }

  const onAddFiles = (files: File[]) =>
    run('upload', async () => {
      const room = MAX_NEWS_IMAGES - list.length
      if (room <= 0) throw new Error(`En çok ${MAX_NEWS_IMAGES} görsel`)
      const urls = await uploadFiles(files.slice(0, room), post.id, setProgress)
      setList((l) => {
        const next = addImages(l, urls)
        setActive(next.length - 1)
        return next
      })
      toast.success(urls.length > 1 ? `${urls.length} görsel eklendi` : 'Görsel eklendi')
    })

  const onReplaceFile = (file: File, i: number) =>
    run('upload', async () => {
      const [url] = await uploadFiles([file], post.id, setProgress)
      setList((l) => replaceImage(l, i, url!))
      setActive(i)
    })

  const addUrl = () => {
    const u = urlText.trim()
    if (!isHttpImageUrl(u)) {
      toast.error('Geçerli bir https görsel adresi girin')
      return
    }
    setList((l) => {
      const next = addImages(l, [u])
      if (next.length === l.length) toast.error('Bu görsel zaten listede')
      else setActive(next.length - 1)
      return next
    })
    setUrlText('')
  }

  const save = async () => {
    if (!list.length) return
    setBusy('save')
    try {
      const token = await auth.currentUser?.getIdToken()
      if (!token) throw new Error('Giriş gerekli')
      const res = await fetch(`/api/admin/news/${encodeURIComponent(post.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ...imagesPayload(list, videoUrl), videoUrls: videoUrls.length ? videoUrls : videoUrl ? [videoUrl] : [] }),
      })
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(err.error ?? `Kayıt başarısız (${res.status})`)
      }
      toast.success('Görseller kaydedildi')
      onSaved(postPatchFromImages(list, videoUrls.length ? videoUrls : videoUrl, post.mediaItems))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Kayıt başarısız')
    } finally {
      setBusy(null)
    }
  }

  const cur = list[active]

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 p-4" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Haber görselleri" className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-[rgb(var(--color-card))] text-[rgb(var(--color-text))] shadow-2xl">
        <header className="flex items-start gap-3 border-b border-[rgb(var(--color-border))] px-4 py-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-bold">Haber görselleri · {list.length}</h2>
            <p className="truncate text-xs text-[rgb(var(--color-muted))]">{post.title}</p>
          </div>
          <button type="button" onClick={onClose} disabled={!!busy} aria-label="Kapat" className="rounded-lg p-1 hover:bg-[rgb(var(--color-surface))]">
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="space-y-3 overflow-y-auto p-4">
          {/* büyük önizleme */}
          <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
            {cur ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={cur.url} alt={cur.alt || cur.caption || ''} className="h-full w-full object-contain" />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-white/70">Görsel yok — aşağıdan ekleyin</div>
            )}
            {active === 0 && cur && <span className="absolute left-2 top-2 rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-black">KAPAK</span>}
            {list.length > 1 && (
              <>
                <button type="button" aria-label="Önceki" disabled={active === 0} onClick={() => setActive(active - 1)} className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-1.5 text-white disabled:opacity-30">
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button type="button" aria-label="Sonraki" disabled={active === list.length - 1} onClick={() => setActive(active + 1)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-1.5 text-white disabled:opacity-30">
                  <ChevronRight className="h-4 w-4" />
                </button>
                <span className="absolute bottom-2 right-2 rounded bg-black/65 px-1.5 text-[11px] font-bold tabular-nums text-white">
                  {active + 1}/{list.length}
                </span>
              </>
            )}
          </div>

          {/* seçili görselin işlemleri */}
          {cur && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button type="button" disabled={!!busy} onClick={() => { replaceAt.current = active; replaceInput.current?.click() }} className="inline-flex items-center gap-1 rounded-lg border border-[rgb(var(--color-border))] px-2.5 py-1.5 font-semibold disabled:opacity-50">
                <RefreshCw className="h-3.5 w-3.5" /> Değiştir
              </button>
              <button type="button" disabled={!!busy || active === 0} onClick={() => { setList((l) => makeCover(l, active)); setActive(0) }} className="inline-flex items-center gap-1 rounded-lg border border-[rgb(var(--color-border))] px-2.5 py-1.5 font-semibold disabled:opacity-40">
                <Star className="h-3.5 w-3.5" /> Kapak yap
              </button>
              <button type="button" disabled={!!busy || active === 0} onClick={() => { setList((l) => moveImage(l, active, -1)); setActive(active - 1) }} className="rounded-lg border border-[rgb(var(--color-border))] px-2 py-1.5 font-semibold disabled:opacity-40" aria-label="Öne al">
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button type="button" disabled={!!busy || active === list.length - 1} onClick={() => { setList((l) => moveImage(l, active, 1)); setActive(active + 1) }} className="rounded-lg border border-[rgb(var(--color-border))] px-2 py-1.5 font-semibold disabled:opacity-40" aria-label="Arkaya al">
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <span className="flex-1" />
              {canRemoveImage(list) ? (
                armedDelete === active ? (
                  <span className="inline-flex items-center gap-1">
                    <span className="text-red-600">Silinsin mi?</span>
                    <button type="button" onClick={() => { setList((l) => removeImage(l, active)); setArmedDelete(null) }} className="rounded-lg bg-red-600 px-2.5 py-1.5 font-bold text-white">Evet, sil</button>
                    <button type="button" onClick={() => setArmedDelete(null)} className="rounded-lg border border-[rgb(var(--color-border))] px-2.5 py-1.5 font-semibold">Vazgeç</button>
                  </span>
                ) : (
                  <button type="button" disabled={!!busy} onClick={() => setArmedDelete(active)} className="inline-flex items-center gap-1 rounded-lg border border-red-300 px-2.5 py-1.5 font-semibold text-red-600 disabled:opacity-50">
                    <Trash2 className="h-3.5 w-3.5" /> Sil
                  </button>
                )
              ) : (
                <span className="text-[11px] text-[rgb(var(--color-muted))]">Son görsel silinemez — değiştirebilirsiniz</span>
              )}
            </div>
          )}

          {/* sıralı küçük resimler */}
          <ol className="flex gap-2 overflow-x-auto pb-1">
            {list.map((img, i) => (
              <li key={img.url} className="shrink-0">
                <button
                  type="button"
                  onClick={() => { setActive(i); setArmedDelete(null) }}
                  className={cn('relative block h-16 w-24 overflow-hidden rounded-lg border-2', i === active ? 'border-[#0a1a33] dark:border-white' : 'border-transparent opacity-80 hover:opacity-100')}
                  aria-label={`${i + 1}. görsel${i === 0 ? ' (kapak)' : ''}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                  <span className="absolute left-0.5 top-0.5 rounded bg-black/65 px-1 text-[9px] font-bold text-white">{i === 0 ? 'Kapak' : i + 1}</span>
                </button>
              </li>
            ))}
            <li className="shrink-0">
              <button type="button" disabled={!!busy || list.length >= MAX_NEWS_IMAGES} onClick={() => addInput.current?.click()} className="flex h-16 w-24 flex-col items-center justify-center gap-0.5 rounded-lg border-2 border-dashed border-[rgb(var(--color-border))] text-[10px] font-semibold text-[rgb(var(--color-muted))] hover:text-[rgb(var(--color-text))] disabled:opacity-40">
                <ImagePlus className="h-4 w-4" /> Görsel ekle
              </button>
            </li>
          </ol>

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Link2 className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[rgb(var(--color-muted))]" />
              <input
                value={urlText}
                onChange={(e) => setUrlText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addUrl()}
                placeholder="ya da görsel adresi yapıştırın (https://…)"
                className="h-8 w-full rounded-lg border border-[rgb(var(--color-border))] bg-transparent pl-7 pr-2 text-xs"
              />
            </div>
            <button type="button" onClick={addUrl} disabled={!urlText.trim()} className="h-8 rounded-lg border border-[rgb(var(--color-border))] px-3 text-xs font-semibold disabled:opacity-40">
              Ekle
            </button>
          </div>

          {busy === 'upload' && (
            <div className="flex items-center gap-2 text-xs text-[rgb(var(--color-muted))]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Yükleniyor… %{Math.round(progress)}
            </div>
          )}

          <input ref={addInput} type="file" accept="image/*" multiple hidden onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) void onAddFiles(f) }} />
          <input ref={replaceInput} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void onReplaceFile(f, replaceAt.current) }} />
        </div>

        <footer className="flex items-center gap-2 border-t border-[rgb(var(--color-border))] px-4 py-3">
          <p className="flex-1 text-[11px] text-[rgb(var(--color-muted))]">İlk görsel kapaktır. Değişiklik «Kaydet» ile habere yazılır{videoUrl ? '; haberin videosu korunur' : ''}.</p>
          <button type="button" onClick={onClose} disabled={!!busy} className="rounded-lg border border-[rgb(var(--color-border))] px-3 py-1.5 text-xs font-semibold">
            Vazgeç
          </button>
          <button type="button" onClick={() => void save()} disabled={!dirty || !!busy || !list.length} className="inline-flex items-center gap-1 rounded-lg bg-[#0a1a33] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40 dark:bg-white dark:text-black">
            {busy === 'save' && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Kaydet
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  )
}
