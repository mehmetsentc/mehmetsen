import { notFound } from 'next/navigation'
import { ApiMerkezi } from '@/components/admin/apiMerkezi/ApiMerkezi'
import { isApiSection } from '@/components/admin/apiMerkezi/nav'
import { isApiCenterAdminEnabled } from '@/lib/apiCenter/flags'

export const dynamic = 'force-dynamic'

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params
  if (!isApiCenterAdminEnabled() || !isApiSection(section)) notFound()
  return <ApiMerkezi section={section} />
}
