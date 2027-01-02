import { auth } from '@/lib/firebase/auth'
import { formatWord, type ShareStatus } from '@/lib/social/shareStatus'

/** Kart satırı için kısa özet: «Paylaşıldı: Reels 2, Gönderi 1». Kayıt yoksa null. */
export function shareSummary(s: ShareStatus | undefined): string | null {
  if (!s?.shared.length) return null
  const by = new Map<string, number>()
  for (const e of s.shared) by.set(e.format, (by.get(e.format) ?? 0) + 1)
  return `Paylaşıldı: ${[...by].map(([f, n]) => `${formatWord(f)} ${n}`).join(', ')}`
}

/** Paylaşım durumu; okunamazsa null (ekranda «paylaşılmadı» denmez). */
export async function fetchShareStatus(ids: string[]): Promise<Record<string, ShareStatus> | null> {
  try {
    const token = (await auth.currentUser?.getIdToken()) ?? ''
    const res = await fetch('/api/admin/news/share-status', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ ids }) })
    if (!res.ok) return null
    return ((await res.json()) as { status?: Record<string, ShareStatus> }).status ?? null
  } catch {
    return null
  }
}
