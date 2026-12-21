import { notFound } from 'next/navigation'
import { ApiMerkezi } from '@/components/admin/apiMerkezi/ApiMerkezi'
import { isApiSection } from '@/components/admin/apiMerkezi/nav'
import { isApiCenterAdminEnabled } from '@/lib/apiCenter/flags'
import { FeatureOffNotice } from '@/components/admin/os/FeatureOffNotice'

export const dynamic = 'force-dynamic'

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params
  // UI-OS-1: kapalı bayrakta 404 yerine açıklama; geçersiz bölüm yine 404
  if (!isApiCenterAdminEnabled()) return <FeatureOffNotice title="API Merkezi" flag="API_CENTER_ADMIN_ENABLED" />
  if (!isApiSection(section)) notFound()
  return <ApiMerkezi section={section} />
}
