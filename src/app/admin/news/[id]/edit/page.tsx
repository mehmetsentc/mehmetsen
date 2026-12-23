'use client'

import { Suspense, useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import { ReelTemplateGallery } from '@/components/admin/social/ReelTemplateGallery'
import { getCategoryLabel } from '@/lib/newsMapper'
import { Clapperboard, Loader2 } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { AdminNewsEditor } from '@/components/admin/AdminNewsEditor'
import { ArticleInsightsPanel } from '@/components/admin/ArticleInsightsPanel'
import { adminNewsService } from '@/services/adminNewsService'
import type { Post } from '@/types/post'
import { MobileEditor } from '@/components/admin/mobile/MobileEditor'
import { useIsMobileAdminViewport } from '@/hooks/useIsMobileAdminViewport'

function AdminNewsEditInner() {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()
  const params = useSearchParams()
  const isMobile = useIsMobileAdminViewport()
  const [post, setPost] = useState<Post | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [gallery, setGallery] = useState(false)

  useEffect(() => {
    if (!id) return
    let live = true
    setLoading(true)
    setFailed(false)
    adminNewsService
      .getById(id)
      .then((p) => live && setPost(p))
      .catch((err) => {
        console.error(err)
        if (live) setFailed(true)
      })
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
  }, [id, attempt])

  if (loading || isMobile === null) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
      </div>
    )
  }

  // Okuma hatası «haber yok» demek değildir: ayrı gösterilir ve yeniden denenebilir.
  if (failed) {
    return (
      <div className="flex flex-col items-center gap-3 p-8 text-center" role="alert">
        <p className="font-semibold">Haber okunamadı</p>
        <p className="text-sm text-[rgb(var(--color-muted))]">Haber silinmedi; bağlantı ya da yetki sorunu olabilir.</p>
        <button type="button" onClick={() => setAttempt((n) => n + 1)} className="rounded-lg border border-[rgb(var(--color-border))] px-4 py-2 text-sm font-semibold">Yeniden dene</button>
      </div>
    )
  }

  if (!post || !user) {
    return (
      <div className="p-8 text-center text-[rgb(var(--color-muted))]">Haber bulunamadı</div>
    )
  }

  // MOBILE-ADMIN-1: phones / tablets edit in the 3-step editor; «Tam editör» (?full=1) = desktop editor.
  if (isMobile && params.get('full') !== '1') {
    return <MobileEditor mode="edit" post={post} />
  }

  return (
    <div className="p-0 md:p-6 lg:p-8">
      <ArticleInsightsPanel articleId={post.id} />
      {post.status === 'published' ? (
        <div className="mb-3 flex justify-end px-4 md:px-0">
          <button
            type="button"
            onClick={() => setGallery(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-[rgb(var(--color-border))] px-3 py-1.5 text-sm font-semibold"
          >
            <Clapperboard className="h-4 w-4" /> Reels oluştur
          </button>
          {gallery ? (
            <ReelTemplateGallery
              onClose={() => setGallery(false)}
              news={{
                id: post.id,
                title: post.title ?? '',
                imageUrl: post.coverImageUrl || (post.mediaItems ?? []).find((m) => m.type === 'image')?.url || null,
                category: post.categoryId ? getCategoryLabel(post.categoryId) : null,
                videos: (post.mediaItems ?? []).filter((m) => m.type === 'video').length,
                photos: (post.mediaItems ?? []).filter((m) => m.type === 'image').length,
                categoryId: post.categoryId ?? null,
                breaking: !!post.isBreaking,
                summary: post.summary ?? null,
                city: post.city ?? null,
              }}
            />
          ) : null}
        </div>
      ) : null}
      <AdminNewsEditor
        mode="edit"
        variant="page"
        post={post}
        userId={user.uid}
        username={user.username}
      />
    </div>
  )
}

export default function AdminNewsEditPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-24">
          <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
        </div>
      }
    >
      <AdminNewsEditInner />
    </Suspense>
  )
}
