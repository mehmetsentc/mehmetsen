/** Çizim servisinin imza doğrularken okuduğu açık anahtar. Gizli bilgi içermez. */
import { NextResponse } from 'next/server'
import { canSign, publicKey } from '@/lib/draw/sign'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export function GET() {
  if (!canSign()) return NextResponse.json({ error: 'Kapalı' }, { status: 404 })
  return NextResponse.json({ key: publicKey() }, { headers: { 'Cache-Control': 'public, max-age=300' } })
}
