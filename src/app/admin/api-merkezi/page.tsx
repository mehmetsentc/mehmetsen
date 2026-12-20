import { notFound } from 'next/navigation'
import { ApiMerkezi } from '@/components/admin/apiMerkezi/ApiMerkezi'
import { isApiCenterAdminEnabled } from '@/lib/apiCenter/flags'

export const dynamic = 'force-dynamic'

export default function Page() {
  if (!isApiCenterAdminEnabled()) notFound()
  return <ApiMerkezi section="genel-bakis" />
}
