import { dispatch } from '@/lib/apiCenter/admin/dispatch'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 150

type Ctx = { params: Promise<{ path: string[] }> }
const handle = async (request: Request, { params }: Ctx) => dispatch(request, (await params).path)

export { handle as GET, handle as POST, handle as PATCH, handle as PUT }
