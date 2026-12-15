/** POST { token } — davet kabulü (doğrulanmış e-posta eşleşmeli, tek kullanım). */
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export { POST } from '@/app/api/admin/social/workspaces/invitations/accept/route'
