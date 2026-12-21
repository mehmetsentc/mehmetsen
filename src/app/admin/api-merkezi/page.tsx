import { ApiMerkezi } from '@/components/admin/apiMerkezi/ApiMerkezi'
import { isApiCenterAdminEnabled } from '@/lib/apiCenter/flags'
import { FeatureOffNotice } from '@/components/admin/os/FeatureOffNotice'

export const dynamic = 'force-dynamic'

export default function Page() {
  // UI-OS-1: menü (derleme zamanı NEXT_PUBLIC_ bayrağı) ile sunucu bayrağı ayrışırsa 404 yerine açıklama
  if (!isApiCenterAdminEnabled()) return <FeatureOffNotice title="API Merkezi" flag="API_CENTER_ADMIN_ENABLED" />
  return <ApiMerkezi section="genel-bakis" />
}
