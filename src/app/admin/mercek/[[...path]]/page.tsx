import { notFound } from 'next/navigation'
import { FeatureOffNotice } from '@/components/admin/os/FeatureOffNotice'
import { Mercek } from '@/components/admin/mercek/Mercek'
import { isMercekEnabled } from '@/lib/mercek/flags'
import { mercekSection } from '@/lib/mercek/nav'

export const dynamic = 'force-dynamic'

export default async function Page({ params }: { params: Promise<{ path?: string[] }> }) {
  const { path = [] } = await params
  if (!isMercekEnabled()) return <FeatureOffNotice title="NaHaber MERCEK" flag="MERCEK_ENABLED" />
  if (path[0] === 'arastirma' && path.length === 2 && /^[A-Za-z0-9_-]{1,64}$/.test(path[1]!)) return <Mercek section="arsiv" researchId={path[1]} />
  const s = path.length <= 1 ? mercekSection(path[0]) : null
  if (!s) notFound()
  return <Mercek section={s.id} />
}
