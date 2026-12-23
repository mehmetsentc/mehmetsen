/**
 * Editörden kaynak habere dönüş — her editörde AYNI bağlantı (23 Ara 2026).
 * Yeni sekmede açılır: editördeki kaydedilmemiş çalışma kaybolmaz. Adres tek yerde durur; daha önce beş ekran
 * `/admin/news/<id>` adresine gidiyordu, o adreste sayfa yoktur (yalnız `/edit` vardır).
 */
import { ExternalLink } from 'lucide-react'
import { cn } from '@/lib/utils'

export const newsEditHref = (newsId: string): string => `/admin/news/${encodeURIComponent(newsId)}/edit`

/** Haber kimliği gerçek bir haber belgesi mi? (liste / kart / digest anahtarları haber değildir) */
export const isNewsDocId = (id: string | null | undefined): id is string => !!id && /^[A-Za-z0-9_-]{6,128}$/.test(id) && !/^(card_|list_|digest_|story_)/.test(id)

export function NewsContextLink({ newsId, label = 'Kaynak haberi aç', className }: { newsId: string | null | undefined; label?: string; className?: string }) {
  if (!isNewsDocId(newsId)) return null
  return (
    <a href={newsEditHref(newsId)} target="_blank" rel="noreferrer" data-news-context className={cn('st-link inline-flex shrink-0 items-center gap-1 text-[13px]', className)}>
      {label} <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
    </a>
  )
}
