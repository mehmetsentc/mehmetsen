'use client'

import { useCallback, useRef, useState, useEffect, type RefObject } from 'react'
import { useDropzone } from 'react-dropzone'
import {
  Upload, Link2, X, Loader2,
  Image as ImageIcon, Video, Youtube, Star, Plus, Pencil, Crop, ArrowUp, ArrowDown,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { storageService } from '@/services/storageService'
import { auth } from '@/lib/firebase/auth'
import { importMediaFromUrl, scrapeVideoUrl } from '@/lib/adminVideoScrapeClient'
import { mediaLinkPatch, resolveMediaLink, type MediaLinkPatch } from '@/lib/adminMediaLink'
import { isEmbedPlayerUrl } from '@/lib/videoEmbed'
import { NewsMediaEditorButton } from './NewsMediaEditorButton'
import { NewsImageEditor } from './NewsImageEditor'
import { VideoTrimPanel } from './VideoTrimPanel'
import type { VideoTrim } from '@/lib/media/videoTrim'
import { MAX_NEWS_VIDEOS, uniqueVideoUrls } from '@/lib/adminNewsMedia'

/** Listedeki öğeyi `from` → `to` konumuna taşır (yeni dizi). */
function moveItem<T>(list: T[], from: number, to: number): T[] {
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item as T)
  return next
}

/** Haber videosu en çok 200 MB (storage.rules ile aynı); görseller 50 MB. */
const MAX_VIDEO_BYTES = 200 * 1024 * 1024
const MAX_IMAGE_BYTES = 50 * 1024 * 1024

/**
 * Video preview with CORS-error fallback.
 * External URLs (third-party news sites) may be blocked by the browser due to CORS.
 * In that case we show an "Dışarıda Aç" link instead of a broken player.
 */
function VideoPlayer({ src, videoRef, trim }: { src: string; videoRef?: RefObject<HTMLVideoElement | null>; trim?: VideoTrim | null }) {
  const [errored, setErrored] = useState(false)

  // Reset error state when the src changes
  useEffect(() => { setErrored(false) }, [src])

  if (errored) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-xl bg-black/80 px-4 py-8 text-center">
        <Video className="h-8 w-8 text-white/40" />
        <p className="text-xs text-white/60">
          Video bu önizlemede oynatılamıyor
          <br />
          <span className="text-white/40">(CORS / tarayıcı kısıtlaması)</span>
        </p>
        <a
          href={src}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 transition-colors"
        >
          ↗ Dışarıda Aç
        </a>
        <p className="text-[10px] text-white/30 max-w-xs break-all">{src}</p>
      </div>
    )
  }

  return (
    // eslint-disable-next-line jsx-a11y/media-has-caption
    <video
      ref={videoRef}
      src={src}
      controls
      crossOrigin="anonymous"
      className="max-h-48 w-full rounded-xl"
      onError={() => setErrored(true)}
      // kırpılmış bölüm önizlemesi: oynatma seçilen aralıkta kalır
      onPlay={(e) => {
        const v = e.currentTarget
        if (!trim) return
        const end = trim.endMs != null ? trim.endMs / 1000 : null
        if (v.currentTime < trim.startMs / 1000 || (end != null && v.currentTime >= end - 0.05)) v.currentTime = trim.startMs / 1000
      }}
      onTimeUpdate={(e) => {
        const v = e.currentTarget
        if (trim?.endMs != null && !v.paused && v.currentTime >= trim.endMs / 1000) v.pause()
      }}
    />
  )
}

function SafePreviewImage({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    setFailed(false)
  }, [src])
  if (failed) {
    return (
      <div className="flex max-h-48 min-h-24 items-center justify-center bg-black/5 px-3 py-6 text-center text-xs text-[rgb(var(--color-muted))]">
        Kaynak görsel yüklenemedi (kırık URL). Editör açık kalır.
      </div>
    )
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={className} onError={() => setFailed(true)} />
  )
}

/** Adres tarayıcıda görsel olarak açılıyor mu (en çok 6 sn)? */
function loadsAsImage(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new window.Image()
    const done = (ok: boolean) => { clearTimeout(timer); resolve(ok) }
    const timer = setTimeout(() => done(false), 6000)
    img.onload = () => done(img.naturalWidth > 1)
    img.onerror = () => done(false)
    img.src = url
  })
}

export interface AdditionalImageItem {
  url: string
  caption?: string
  alt?: string
  filename?: string
}

interface EditMediaSectionProps {
  postId: string
  userId: string
  thumbnail: string
  thumbnailCaption: string
  /** ÇOKLU VİDEO (27 Ara 2026): sıralı videolar; ilki ana video (kırpma yalnız ona) */
  videoUrls: string[]
  additionalImages: AdditionalImageItem[]
  articleTitle?: string
  articleContent?: string
  articleSummary?: string
  onThumbnailChange: (url: string) => void
  onThumbnailCaptionChange: (caption: string) => void
  onVideoUrlsChange: (urls: string[]) => void
  /** ÇOKLU VİDEO: reelde fotoğraflar video sahnelerinin arasına girsin mi */
  mixPhotos: boolean
  onMixPhotosChange: (v: boolean) => void
  /** HABER VİDEOSU KIRPMA: video oluşturulurken kullanılacak bölüm */
  videoTrim?: VideoTrim | null
  onVideoTrimChange?: (t: VideoTrim | null) => void
  onAdditionalImagesChange: (items: AdditionalImageItem[]) => void
  /** uploading durumunu dışarıya bildir (kaydet butonunu disable etmek için) */
  onUploadingChange?: (uploading: boolean) => void
  /** «Kaydet»e basılınca çağrılır: kutuda bekleyen bağlantıyı ekler; bağlantı yoksa null, eklenemezse hata. */
  pendingLinkRef?: RefObject<(() => Promise<MediaLinkPatch | null>) | null>
}

export function EditMediaSection({
  postId,
  userId,
  thumbnail,
  thumbnailCaption,
  videoUrls,
  additionalImages,
  articleTitle = '',
  articleContent = '',
  articleSummary = '',
  onThumbnailChange,
  onThumbnailCaptionChange,
  onVideoUrlsChange,
  mixPhotos,
  onMixPhotosChange,
  videoTrim = null,
  onVideoTrimChange,
  onAdditionalImagesChange,
  onUploadingChange,
  pendingLinkRef,
}: EditMediaSectionProps) {
  const videoUrl = videoUrls[0] ?? ''
  const videoElRef = useRef<HTMLVideoElement | null>(null)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [seoGeneratingUrl, setSeoGeneratingUrl] = useState<string | null>(null)
  /** 'replace' = ana görseli değiştir, 'additional' = ek görsel ekle, null = kapalı */
  const [uploadMode, setUploadMode] = useState<'replace' | 'additional' | null>(null)
  const [linkInput, setLinkInput] = useState('')
  const [linkLoading, setLinkLoading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  /** GÖRSEL DÜZENLEYİCİ (9 Ara): hangi görsel açık — kapak ya da ek görsel sırası */
  const [editing, setEditing] = useState<{ target: 'cover' } | { target: 'extra'; index: number } | null>(null)

  // Yükleme / görsel yazısı saniyeler sürer: bitince eski listeyi değil GÜNCEL listeyi değiştiririz,
  // yoksa arada eklenen görsel silinirdi.
  const latest = useRef({ thumbnail, additionalImages, videoUrls })
  useEffect(() => { latest.current = { thumbnail, additionalImages, videoUrls } }, [thumbnail, additionalImages, videoUrls])
  /** ÇOKLU VİDEO: listeye ekle / sırala; en çok MAX_NEWS_VIDEOS, aynı adres bir kez */
  const changeVideos = useCallback(
    (fn: (cur: string[]) => string[]) => {
      const next = uniqueVideoUrls(fn(latest.current.videoUrls))
      latest.current = { ...latest.current, videoUrls: next }
      onVideoUrlsChange(next)
    },
    [onVideoUrlsChange]
  )
  const changeExtras = useCallback(
    (fn: (cur: AdditionalImageItem[]) => AdditionalImageItem[]) => {
      const next = fn(latest.current.additionalImages)
      latest.current = { ...latest.current, additionalImages: next }
      onAdditionalImagesChange(next)
    },
    [onAdditionalImagesChange]
  )
  const changeCover = useCallback(
    (url: string) => {
      latest.current = { ...latest.current, thumbnail: url }
      onThumbnailChange(url)
    },
    [onThumbnailChange]
  )

  const setUploadingState = (v: boolean) => {
    setUploading(v)
    onUploadingChange?.(v)
  }

  const generateImageSeo = useCallback(
    async (
      imageUrl: string,
      target: 'thumbnail' | 'additional'
    ) => {
      if (!imageUrl.trim()) return
      setSeoGeneratingUrl(imageUrl)
      try {
        const token = await auth.currentUser?.getIdToken()
        if (!token) return

        const res = await fetch('/api/admin/news/ai-image-seo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            imageUrl,
            title: articleTitle,
            content: articleContent,
            summary: articleSummary,
          }),
        })
        const data = await res.json() as { caption?: string; error?: string }
        if (!res.ok || !data.caption?.trim()) return

        // JSON fragment gelirse temizle
        let caption = data.caption.trim()
        if (caption.startsWith('{')) {
          try {
            const obj = JSON.parse(caption) as Record<string, unknown>
            if (typeof obj.caption === 'string') caption = obj.caption.trim()
          } catch {
            const m = caption.match(/"caption"\s*:\s*"((?:[^"\\]|\\.)*?)(?:"|$)/)
            if (m?.[1]?.trim()) caption = m[1].trim()
          }
        }
        if (!caption) return
        if (target === 'thumbnail') {
          if (latest.current.thumbnail !== imageUrl) return
          onThumbnailCaptionChange(caption)
        } else {
          changeExtras((cur) =>
            cur.map((img) =>
              img.url === imageUrl && !img.caption?.trim() ? { ...img, caption } : img
            )
          )
        }
        toast.success('Görsel SEO açıklaması yazıldı')
      } catch {
        // Sessizce geç — kullanıcı manuel yazabilir
      } finally {
        setSeoGeneratingUrl((current) => (current === imageUrl ? null : current))
      }
    },
    [
      articleContent,
      articleSummary,
      articleTitle,
      changeExtras,
      onThumbnailCaptionChange,
    ]
  )

  const handleFiles = useCallback(
    async (files: File[], mode: 'replace' | 'additional') => {
      if (files.length === 0) return
      const selected = files.slice(0, 6)
      const invalid = selected.some(
        (file) => !file.type.startsWith('video/') && !file.type.startsWith('image/')
      )
      if (invalid) {
        toast.error('Sadece görsel (JPG, PNG, WebP, GIF) veya video (MP4, WebM) desteklenir')
        return
      }
      if (selected.some((file) => file.size > (file.type.startsWith('video/') ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES))) {
        toast.error('Maksimum dosya boyutu: video 200 MB, görsel 50 MB')
        return
      }
      // ÇOKLU VİDEO (27 Ara 2026): video + görsel karışık seçilebilir; videolar sırayla listeye eklenir
      const videoFiles = selected.filter((file) => file.type.startsWith('video/'))
      const imageFiles = selected.filter((file) => !file.type.startsWith('video/'))
      const room = Math.max(0, MAX_NEWS_VIDEOS - latest.current.videoUrls.length)
      if (videoFiles.length > room) toast.error(`En çok ${MAX_NEWS_VIDEOS} video eklenebilir; ${videoFiles.length - room} video atlandı`)
      const videosToUpload = videoFiles.slice(0, room)
      const total = videosToUpload.length + imageFiles.length
      if (!total) return

      setUploadingState(true)
      setProgress(0)
      try {
        let done = 0
        for (const file of videosToUpload) {
          const url = await storageService.uploadPostVideo(file, userId, postId, (fp) => setProgress(((done + fp / 100) / total) * 100))
          changeVideos((cur) => [...cur, url])
          done += 1
        }
        if (videosToUpload.length) toast.success(videosToUpload.length === 1 ? 'Video eklendi' : `${videosToUpload.length} video eklendi`)
        if (imageFiles.length) {
          const uploaded: string[] = []
          for (let index = 0; index < imageFiles.length; index += 1) {
            const url = await storageService.uploadPostImage(
              imageFiles[index],
              userId,
              postId,
              (fileProgress) =>
                setProgress(((done + index + fileProgress / 100) / total) * 100)
            )
            uploaded.push(url)
          }
          const useFirstAsCover = mode === 'replace' || !thumbnail
          const coverUrl = useFirstAsCover ? uploaded[0] : ''
          if (coverUrl) {
            changeCover(coverUrl)
            void generateImageSeo(coverUrl, 'thumbnail')
          }
          const extraUrls = useFirstAsCover ? uploaded.slice(1) : uploaded
          if (extraUrls.length > 0) {
            changeExtras((cur) => [
              ...cur,
              ...extraUrls.map((url) => ({ url, caption: '' })),
            ])
          }
          toast.success(`${uploaded.length} görsel yüklendi`)
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Yükleme başarısız')
      } finally {
        setUploadingState(false)
        setProgress(0)
        setUploadMode(null)
      }
    },
    [postId, userId, thumbnail, changeCover, changeVideos, changeExtras, generateImageSeo]
  )

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: (accepted) => {
      if (uploadMode) void handleFiles(accepted, uploadMode)
    },
    accept: {
      'image/*': ['.jpg', '.jpeg', '.png', '.gif', '.webp'],
      'video/*': ['.mp4', '.webm'],
    },
    maxFiles: 6,
    disabled: uploading || !uploadMode,
    noClick: true,
  })

  const triggerUpload = (mode: 'replace' | 'additional') => {
    setUploadMode(mode)
    // Küçük timeout: state güncellenince fileInput'u tetikle
    setTimeout(() => fileInputRef.current?.click(), 50)
  }

  /** Kutudaki bağlantıyı ekler ve değişen alanları döndürür; eklenemezse hata fırlatır. */
  const addLink = async (withSeo: boolean): Promise<MediaLinkPatch | null> => {
    const url = linkInput.trim()
    if (!url) return null
    setLinkLoading(true)
    onUploadingChange?.(true)
    try {
      const link = await resolveMediaLink(url, {
        importMedia: importMediaFromUrl,
        scrapeVideo: (u) => scrapeVideoUrl(u, { download: true }),
        loadsAsImage,
      })
      const patch = mediaLinkPatch(latest.current, link)
      if (patch.videoUrl) {
        const v = patch.videoUrl
        changeVideos((cur) => [...cur, v])
      }
      if (patch.thumbnail) changeCover(patch.thumbnail)
      if (patch.additionalImages) changeExtras(() => patch.additionalImages!)
      setLinkInput('')
      if (link.type === 'video') toast.success(link.fromPage ? 'Sayfadan video alındı' : 'Video eklendi')
      else if (patch.thumbnail) toast.success('Ana görsel eklendi')
      else if (patch.additionalImages) toast.success('Ek görsel eklendi')
      else toast('Bu görsel zaten ekli')
      if (withSeo && link.type === 'image' && (patch.thumbnail || patch.additionalImages)) {
        void generateImageSeo(link.url, patch.thumbnail ? 'thumbnail' : 'additional')
      }
      return patch
    } finally {
      setLinkLoading(false)
      onUploadingChange?.(false)
    }
  }

  const handleLinkAdd = async () => {
    try {
      await addLink(true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Medya yüklenemedi')
    }
  }

  useEffect(() => {
    if (pendingLinkRef) pendingLinkRef.current = () => addLink(false)
  })

  /** Ek görseli ana görsel yap — mevcut thumbnail ek görseller listesine taşınır */
  const makeMain = (index: number) => {
    const item = additionalImages[index]
    const newAdditional = additionalImages.filter((_, i) => i !== index)
    if (thumbnail) {
      newAdditional.unshift({ url: thumbnail, caption: '' })
    }
    onThumbnailChange(item.url)
    onAdditionalImagesChange(newAdditional)
    toast.success('Ana görsel değiştirildi')
  }

  const removeAdditional = (index: number) => {
    onAdditionalImagesChange(additionalImages.filter((_, i) => i !== index))
  }

  const updateCaption = (index: number, caption: string) => {
    const updated = additionalImages.map((img, i) => i === index ? { ...img, caption } : img)
    onAdditionalImagesChange(updated)
  }

  const isYouTube = isEmbedPlayerUrl(videoUrl)

  const editingSrc = editing ? (editing.target === 'cover' ? thumbnail : additionalImages[editing.index]?.url ?? '') : ''
  const uploadEdited = (file: File) => storageService.uploadPostImage(file, userId, postId, () => {})
  const applyEdited = (url: string) => {
    if (!editing) return
    if (editing.target === 'cover') onThumbnailChange(url)
    else onAdditionalImagesChange(additionalImages.map((img, i) => (i === editing.index ? { ...img, url } : img)))
  }
  const editBtnCls =
    'flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-600 transition-colors disabled:opacity-50'

  return (
    <div className="space-y-4">
      {editing && editingSrc ? (
        <NewsImageEditor src={editingSrc} upload={uploadEdited} onApply={applyEdited} onClose={() => setEditing(null)} />
      ) : null}
      {postId ? (
        // HABER MEDYASI DÜZENLEYİCİ: formun en üstünde (9 Ara — önce video bölümünün altında kalıyordu)
        <NewsMediaEditorButton
          postId={postId}
          videoUrl={videoUrl}
          mediaCount={videoUrls.filter((u) => !isEmbedPlayerUrl(u)).length + (thumbnail ? 1 : 0) + additionalImages.length}
          // medya düzenleyici ana videoyu (1.) değiştirir / geri alır; diğer videolar yerinde kalır
          onVideoUrlChange={(url) => changeVideos((cur) => (url ? [url, ...cur.slice(1)] : cur.slice(1)))}
        />
      ) : null}
      {/* ── Dosya input (gizli) ────────────────────────────── */}
      <input
        ref={fileInputRef}
        type="file"
        multiple={uploadMode === 'additional'}
        accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm"
        className="hidden"
        onChange={(e) => {
          if (uploadMode) void handleFiles(Array.from(e.target.files ?? []), uploadMode)
          e.target.value = ''
        }}
      />

      {/* ── Ana Görsel ──────────────────────────────────────── */}
      <div>
        <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[rgb(var(--color-muted))]">
          <Star className="h-3.5 w-3.5 text-amber-500" />
          Ana Görsel (Kapak)
        </p>

        {thumbnail ? (
          <>
            <div className="relative overflow-hidden rounded-xl border border-[rgb(var(--color-border))]">
              <SafePreviewImage
                src={thumbnail}
                alt="Kapak görseli"
                className="max-h-48 w-full rounded-xl object-cover"
              />
              <div className="absolute right-2 top-2 flex gap-1.5">
                <button type="button" onClick={() => setEditing({ target: 'cover' })} disabled={uploading} className={editBtnCls} title="Kırp, döndür, renk ayarı">
                  <Crop className="h-3 w-3" />
                  Düzenle
                </button>
                <button
                  type="button"
                  onClick={() => triggerUpload('replace')}
                  disabled={uploading}
                  className="flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[rgb(var(--color-surface))] transition-colors disabled:opacity-50"
                  title="Ana görseli değiştir"
                >
                  <Pencil className="h-3 w-3" />
                  Değiştir
                </button>
                <button
                  type="button"
                  onClick={() => onThumbnailChange('')}
                  disabled={uploading}
                  className="rounded-full bg-black/60 p-1.5 text-white hover:bg-red-600 transition-colors disabled:opacity-50"
                  title="Ana görseli kaldır"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="absolute left-2 top-2">
                <span className="flex items-center gap-1 rounded-full bg-amber-700 px-2 py-0.5 text-[10px] font-bold text-white">
                  <Star className="h-2.5 w-2.5" /> Ana Görsel
                </span>
              </div>
            </div>
            <div className="mt-2 px-1">
              <div className="relative">
                <input
                  type="text"
                  value={thumbnailCaption}
                  onChange={(e) => onThumbnailCaptionChange(e.target.value)}
                  placeholder="SEO görsel açıklaması"
                  className="w-full rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-1.5 pr-9 text-xs text-[rgb(var(--color-text))] placeholder:text-[rgb(var(--color-muted))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--color-brand))]"
                />
                {seoGeneratingUrl === thumbnail && (
                  <Loader2 className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-[rgb(var(--color-text))]" />
                )}
              </div>
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={() => triggerUpload('replace')}
            disabled={uploading}
            className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] py-8 text-sm font-semibold text-[rgb(var(--color-muted))] hover:border-blue-400 hover:text-blue-500 transition-colors disabled:opacity-50"
          >
            <ImageIcon className="h-5 w-5" />
            Ana görsel yükle
          </button>
        )}
      </div>

      {/* ── Ek Görseller ────────────────────────────────────── */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[rgb(var(--color-muted))]">
            <ImageIcon className="h-3.5 w-3.5" />
            Ek Görseller
            {additionalImages.length > 0 && (
              <span className="ml-1 rounded-full bg-[rgb(var(--color-surface))] px-1.5 py-0.5 text-[10px] font-bold text-[rgb(var(--color-text))]">
                {additionalImages.length}
              </span>
            )}
          </p>
          <button
            type="button"
            onClick={() => triggerUpload('additional')}
            disabled={uploading}
            className="flex items-center gap-1.5 rounded-lg bg-[rgb(var(--color-brand))] px-3 py-1.5 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Ek görsel ekle
          </button>
        </div>

        {/* Yükleniyor durumu */}
        {uploading && (
          <div className="mb-3 flex flex-col items-center gap-2 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4">
            <Loader2 className="h-6 w-6 animate-spin text-[rgb(var(--color-text))]" />
            <p className="text-sm font-medium text-[rgb(var(--color-text))]">
              Yükleniyor… %{Math.round(progress)}
            </p>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[rgb(var(--color-border))]">
              <div
                className="h-full rounded-full bg-blue-500 transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Sürükle & bırak alanı (drag active göstergesi) */}
        <div
          {...getRootProps()}
          className={`${isDragActive && uploadMode ? 'block' : 'hidden'} rounded-xl border-2 border-dashed border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-5 text-center`}
        >
          <input {...getInputProps()} />
          <div className="flex flex-col items-center gap-2 text-[rgb(var(--color-text))]">
            <Upload className="h-8 w-8" />
            <p className="font-semibold">Dosyayı buraya bırakın...</p>
          </div>
        </div>

        {/* Ek görseller listesi */}
        {additionalImages.length > 0 ? (
          <div className="space-y-3">
            {additionalImages.map((img, index) => (
              <div
                key={`${img.url}-${index}`}
                className="overflow-hidden rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))]"
              >
                <div className="relative">
                  <SafePreviewImage
                    src={img.url}
                    alt={`Ek görsel ${index + 1}`}
                    className="max-h-40 w-full object-cover"
                  />
                  <div className="absolute right-2 top-2 flex gap-1.5">
                    <button type="button" onClick={() => setEditing({ target: 'extra', index })} disabled={uploading} className={editBtnCls} title="Kırp, döndür, renk ayarı">
                      <Crop className="h-3 w-3" />
                      Düzenle
                    </button>
                    <button
                      type="button"
                      onClick={() => makeMain(index)}
                      className="flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-500 transition-colors"
                      title="Ana görsel olarak işaretle"
                    >
                      <Star className="h-3 w-3" />
                      Ana yap
                    </button>
                    <button
                      type="button"
                      onClick={() => removeAdditional(index)}
                      className="rounded-full bg-black/60 p-1.5 text-white hover:bg-red-600 transition-colors"
                      title="Görseli kaldır"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="absolute left-2 top-2">
                    <span className="rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">
                      #{index + 1}
                    </span>
                  </div>
                </div>
                {/* Görsel açıklaması */}
                <div className="px-3 py-2">
                  <div className="relative">
                    <input
                      type="text"
                      value={img.caption ?? ''}
                      onChange={(e) => updateCaption(index, e.target.value)}
                      placeholder="SEO görsel açıklaması"
                      className="w-full rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-1.5 pr-9 text-xs text-[rgb(var(--color-text))] placeholder:text-[rgb(var(--color-muted))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--color-brand))]"
                    />
                    {seoGeneratingUrl === img.url && (
                      <Loader2 className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-[rgb(var(--color-text))]" />
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="py-3 text-center text-xs text-[rgb(var(--color-muted))]">
            Henüz ek görsel yok — paragraflar arasına yerleştirilecek görseller için &quot;Ek görsel ekle&quot; butonunu kullanın
          </p>
        )}
      </div>

      {/* ── Video ─── ÇOKLU VİDEO (27 Ara 2026): en çok 4 video, sıra = reeldeki sıra, ilki ana video */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[rgb(var(--color-muted))]">
            <Video className="h-3.5 w-3.5" />
            Video
            {videoUrls.length > 0 && (
              <span className="ml-1 rounded-full bg-[rgb(var(--color-surface))] px-1.5 py-0.5 text-[10px] font-bold text-[rgb(var(--color-text))]">
                {videoUrls.length}/{MAX_NEWS_VIDEOS}
              </span>
            )}
          </p>
          {videoUrls.length > 1 && (
            <span className="text-[11px] text-[rgb(var(--color-muted))]" title="Sahne tarzlarında (AI önerisi, Sosyal Haber, Altyazılı, Sahadan…) bütün videolar kullanılır; «Orijinal Video» tarzları yalnız ana videoyu kullanır.">Reelde bu sırayla, geçişlerle birleşir · kırpma yalnız ana videoda</span>
          )}
        </div>

        {videoUrls.map((url, index) => {
          const yt = isEmbedPlayerUrl(url)
          const main = index === 0
          return (
            <div key={url} className="relative mb-3 overflow-hidden rounded-xl border border-[rgb(var(--color-border))]" data-testid="video-card">
              {yt ? (
                <div className="aspect-video w-full">
                  <iframe
                    src={url.includes('?') ? `${url}&rel=0` : `${url}?rel=0&modestbranding=1`}
                    title={`Video önizleme ${index + 1}`}
                    className="h-full w-full border-0"
                    allow="autoplay; encrypted-media; fullscreen"
                    allowFullScreen
                  />
                </div>
              ) : (
                <VideoPlayer src={url} videoRef={main ? videoElRef : undefined} trim={main ? videoTrim : null} />
              )}
              <div className="absolute right-2 top-2 flex gap-1.5">
                {index > 0 && (
                  <button type="button" onClick={() => changeVideos((cur) => moveItem(cur, index, index - 1))} className={editBtnCls} title="Yukarı taşı">
                    <ArrowUp className="h-3 w-3" />
                  </button>
                )}
                {index < videoUrls.length - 1 && (
                  <button type="button" onClick={() => changeVideos((cur) => moveItem(cur, index, index + 1))} className={editBtnCls} title="Aşağı taşı">
                    <ArrowDown className="h-3 w-3" />
                  </button>
                )}
                {!main && (
                  <button type="button" onClick={() => changeVideos((cur) => moveItem(cur, index, 0))} className={editBtnCls} title="Ana video yap">
                    <Star className="h-3 w-3" /> Ana yap
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => changeVideos((cur) => cur.filter((_, i) => i !== index))}
                  className="rounded-full bg-black/60 p-1.5 text-white hover:bg-red-600 transition-colors"
                  title="Videoyu kaldır"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="absolute left-2 top-2">
                <span className="flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">
                  #{index + 1}
                  {main ? ' · Ana video' : ''}
                  {yt ? <><Youtube className="ml-1 h-3 w-3 text-red-400" /> YouTube</> : null}
                </span>
              </div>
            </div>
          )
        })}

        {videoUrl && !isYouTube && onVideoTrimChange && (
          <VideoTrimPanel key={videoUrl} videoRef={videoElRef} value={videoTrim} onChange={onVideoTrimChange} />
        )}

        <button
          type="button"
          onClick={() => triggerUpload('additional')}
          disabled={uploading || videoUrls.length >= MAX_NEWS_VIDEOS}
          className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] py-4 text-sm font-semibold text-[rgb(var(--color-muted))] hover:border-blue-400 hover:text-blue-500 transition-colors disabled:opacity-50"
        >
          <Video className="h-4 w-4" />
          {videoUrls.length >= MAX_NEWS_VIDEOS ? `En çok ${MAX_NEWS_VIDEOS} video` : videoUrls.length ? 'Video ekle (MP4 / WebM)' : 'Video yükle (MP4 / WebM)'}
        </button>

        {videoUrls.length > 0 && (
          <label className="mb-3 flex cursor-pointer items-start gap-2 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-3">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 accent-[rgb(var(--color-brand))]"
              checked={mixPhotos}
              onChange={(e) => onMixPhotosChange(e.target.checked)}
            />
            <span className="text-xs">
              <span className="font-semibold text-[rgb(var(--color-text))]">Videolarla birlikte fotoğrafları da kullan</span>
              <span className="block text-[rgb(var(--color-muted))]">Kapalıyken video varsa reel yalnız videolardan kurulur; açıkken fotoğraflar videoların arasına kısa sahneler olarak girer.</span>
            </span>
          </label>
        )}

        {/* URL / YouTube linki */}
        <div className="rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-3">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[rgb(var(--color-text))]">
            <Link2 className="h-3.5 w-3.5 text-[rgb(var(--color-muted))]" />
            URL&apos;den görsel / video scrap
            <span className="font-normal text-[rgb(var(--color-muted))]">
              · Görsel, YouTube, haber sayfası veya video
            </span>
          </p>
          <div className="flex gap-2">
            <input
              type="url"
              value={linkInput}
              onChange={(e) => setLinkInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void handleLinkAdd() } }}
              disabled={linkLoading}
              placeholder="Görsel, YouTube veya haber sayfası URL yapıştır…"
              className="flex-1 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-2 text-sm text-[rgb(var(--color-text))] placeholder:text-[rgb(var(--color-muted))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--color-brand))] disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => void handleLinkAdd()}
              disabled={!linkInput.trim() || linkLoading}
              className="flex shrink-0 items-center gap-1.5 rounded-lg bg-[rgb(var(--color-brand))] px-3 py-2 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50 transition-colors"
            >
              {linkLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Ekle'}
            </button>
          </div>
          <p className="mt-1.5 text-[10px] text-[rgb(var(--color-muted))]">
            Görsel CDN / Google thumbnail · YouTube / Vimeo · Sayfadan video · MP4 Storage&apos;a kopyalanır
          </p>
        </div>
      </div>
    </div>
  )
}
