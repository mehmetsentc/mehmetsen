import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { StudioShell } from '@/components/social-studio/StudioShell'
import { isWorkspacesEnabled } from '@/lib/social/workspace/flags'

/**
 * Müşteri Social Studio — CMS'den bağımsız (Faz 03). Bayrak kapalıyken yol yoktur
 * (404). Bayrak istek anında okunur; sayfa önbelleğe alınmaz.
 * Yetki burada değil, her API isteğinde sunucuda denetlenir.
 */
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Social Studio', robots: { index: false, follow: false } }

export default function SocialStudioLayout({ children }: { children: React.ReactNode }) {
  if (!isWorkspacesEnabled()) notFound()
  return <StudioShell>{children}</StudioShell>
}
