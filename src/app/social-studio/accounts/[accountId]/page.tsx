import { AccountDetail } from '@/components/social-studio/AccountDetail'

export default async function Page({ params }: { params: Promise<{ accountId: string }> }) {
  return <AccountDetail accountId={decodeURIComponent((await params).accountId)} />
}
