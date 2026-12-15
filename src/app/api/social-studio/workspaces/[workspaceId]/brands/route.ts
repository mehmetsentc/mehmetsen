/**
 * Aynı çalışma alanı koruması (requireWorkspace). İşleyici yönetim yoluyla ortaktır:
 * o yol da CMS rolü istemez; ikinci bir yetki kopyası tutulmaz.
 */
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export { GET, POST, PATCH } from '@/app/api/admin/social/workspaces/[workspaceId]/brands/route'
